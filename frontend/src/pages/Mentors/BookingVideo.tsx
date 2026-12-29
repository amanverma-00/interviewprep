import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import {
    CallingState, DeviceSettings, SpeakerLayout, StreamCall, StreamTheme, StreamVideo, StreamVideoClient,
    ToggleAudioPublishingButton, ScreenShareButton, ToggleVideoPublishingButton, useCall, useCallStateHooks, VideoPreview
} from '@stream-io/video-react-sdk';
import type { Call } from '@stream-io/video-react-sdk';
import '@stream-io/video-react-sdk/dist/css/styles.css';
import './BookingVideo.css';

type Ready = {
    state: 'ready';
    apiKey: string;
    callType: string;
    callId: string;
    token: string;
    user: { id: string; name: string };
    canComplete: boolean;
};
type Access = Ready | { state: 'waiting'; canStart: boolean };

async function requestAccess(bookingId: string, signal?: AbortSignal): Promise<Access> {
    const { data } = await axios.post<{ data: Access }>(`/api/bookings/${bookingId}/video/join`, {}, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        signal, timeout: 15_000
    });
    return data.data;
}

const errorMessage = (error: unknown, fallback: string) =>
    axios.isAxiosError(error) ? error.response?.data?.message || fallback : fallback;

function CallPanel({ canComplete, bookingId }: { canComplete: boolean; bookingId: string }) {
    const call = useCall();
    const { useCallCallingState } = useCallStateHooks();
    const callingState = useCallCallingState();
    const navigate = useNavigate();
    const [joined, setJoined] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const back = `/bookings/${bookingId}`;

    const join = async () => {
        if (!call) return;
        setBusy(true);
        setError('');
        try {
            await call.join({ create: false });
            setJoined(true);
        } catch {
            setError('Couldn’t join the call. Check your connection and try again.');
        } finally {
            setBusy(false);
        }
    };

    const complete = async () => {
        setBusy(true);
        setError('');
        try {
            await axios.put(`/api/bookings/${bookingId}/complete`, {}, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                timeout: 15_000
            });
            navigate(back);
        } catch (error) {
            setError(errorMessage(error, 'Couldn’t end the session. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const showMeeting = joined && callingState !== CallingState.LEFT;
    return <>
        {showMeeting ? (
            <div className="bv-stage">
                {callingState !== CallingState.JOINED && <p role="status">Connecting to the call…</p>}
                <SpeakerLayout participantsBarPosition="bottom" />
            </div>
        ) : (!joined ? (
            <div className="bv-preview"><VideoPreview /></div>
        ) : <p role="status">You’ve left the call.</p>)}
        {error && <p role="alert">{error}</p>}
        <div className="bv-controls">
            {(showMeeting || !joined) && <>
                <ToggleAudioPublishingButton onError={() => setError('Check your browser’s microphone permission and try again.')} />
                <ToggleVideoPublishingButton onError={() => setError('Check your browser’s camera permission and try again.')} />
                <DeviceSettings />
            </>}
            {showMeeting && <ScreenShareButton onError={() => setError('Couldn’t share your screen. Try again.')} />}
            {!joined && <button type="button" className="bv-primary" disabled={busy} onClick={join}>Join call</button>}
            <Link className="bv-button" to={back}>{showMeeting ? 'Leave call' : 'Back to booking'}</Link>
            {canComplete && showMeeting && <button type="button" className="bv-danger" disabled={busy} onClick={complete}>End session for everyone</button>}
        </div>
    </>;
}

export default function BookingVideo() {
    const { bookingId = '' } = useParams<{ bookingId: string }>();
    const [access, setAccess] = useState<Access>();
    const [error, setError] = useState('');
    const [needsLogin, setNeedsLogin] = useState(false);
    const [busy, setBusy] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [session, setSession] = useState<{ client: StreamVideoClient; call: Call }>();
    const activeSession = useRef<typeof session>(undefined);
    const token = localStorage.getItem('token');

    const handleAccessError = useCallback((error: unknown) => {
        if (axios.isAxiosError(error) && error.response?.status === 401) setNeedsLogin(true);
        else setError(errorMessage(error, 'Couldn’t load the video session.'));
    }, []);

    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();
        let timer: number | undefined;
        const load = async () => {
            try {
                const state = await requestAccess(bookingId, controller.signal);
                if (controller.signal.aborted) return;
                setAccess(state);
                if (state.state === 'waiting') timer = window.setTimeout(load, 15000);
            } catch (error) {
                if (!controller.signal.aborted) handleAccessError(error);
            }
        };
        void load();
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [bookingId, token, refresh, handleAccessError]);

    useEffect(() => () => {
        const current = activeSession.current;
        activeSession.current = undefined;
        if (current) {
            void current.call.leave().catch(() => undefined)
                .finally(() => current.client.disconnectUser()).catch(() => undefined);
        }
    }, []);

    const start = async () => {
        setBusy(true);
        setError('');
        try {
            await axios.put(`/api/bookings/${bookingId}/start`, {}, {
                headers: { Authorization: `Bearer ${token}` }, timeout: 30_000
            });
            setRefresh(value => value + 1);
        } catch (error) {
            handleAccessError(error);
        } finally {
            setBusy(false);
        }
    };

    const openPreview = async () => {
        if (access?.state !== 'ready' || activeSession.current) return;
        setBusy(true);
        setError('');
        const client = new StreamVideoClient({
            apiKey: access.apiKey, user: access.user,
            tokenProvider: async () => {
                const state = await requestAccess(bookingId);
                if (state.state !== 'ready') throw new Error('Session access is unavailable');
                return state.token;
            }
        });
        const nextSession = { client, call: client.call(access.callType, access.callId) };
        activeSession.current = nextSession;
        try {
            await nextSession.call.get();
            if (activeSession.current === nextSession) setSession(nextSession);
        } catch (error) {
            if (activeSession.current !== nextSession) return;
            activeSession.current = undefined;
            await client.disconnectUser().catch(() => undefined);
            handleAccessError(error);
        } finally {
            setBusy(false);
        }
    };

    if (!token || needsLogin) {
        return <Navigate replace to={`/login?returnTo=${encodeURIComponent(`/bookings/${bookingId}/video`)}`} />;
    }

    return (
        <main className="bv-page">
            <header className="bv-header"><h1>Mentorship call</h1><span>{bookingId}</span></header>
            {session && access?.state === 'ready' ? (
                <StreamVideo client={session.client}>
                    <StreamCall call={session.call}>
                        <StreamTheme><CallPanel bookingId={bookingId} canComplete={access.canComplete} /></StreamTheme>
                    </StreamCall>
                </StreamVideo>
            ) : (
                <section className="bv-lobby">
                    {error && <p role="alert">{error}</p>}
                    {!access && !error && <p role="status">Checking access…</p>}
                    {access?.state === 'waiting' && <>
                        <p role="status">{access.canStart ? 'You can start the session now.' : 'The session hasn’t started yet.'}</p>
                        {access.canStart && <button className="bv-primary" disabled={busy} onClick={start}>Start session</button>}
                    </>}
                    {access?.state === 'ready' && <button className="bv-primary" disabled={busy} onClick={openPreview}>Set up camera and microphone</button>}
                    {error && <button className="bv-button" onClick={() => { setError(''); setRefresh(value => value + 1); }}>Try again</button>}
                    <Link className="bv-button" to={`/bookings/${bookingId}`}>Back to booking</Link>
                </section>
            )}
        </main>
    );
}
