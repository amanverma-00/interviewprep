import { StreamClient } from '@stream-io/node-sdk';

export const callType = 'mentorship';
export const hostRole = 'mentorship_host';
export const studentRole = 'call_member';
const disallowed = /(^\*$|create-call|update-call|join-ended-call|end-call|recording|transcription)/;

type Participant = { id: string; name: string };
type VideoBooking = { _id: unknown; bookingId?: string };

class StreamVideoService {
    private client?: StreamClient;

    isConfigured() {
        return Boolean(process.env.STREAM_API_KEY?.trim() && process.env.STREAM_API_SECRET?.trim());
    }

    callPath(booking: VideoBooking) {
        return `/bookings/${encodeURIComponent(booking.bookingId || String(booking._id))}/video`;
    }

    private getClient() {
        if (!this.isConfigured()) throw new Error('Stream Video credentials are missing');
        return this.client ??= new StreamClient(process.env.STREAM_API_KEY!.trim(),
            process.env.STREAM_API_SECRET!.trim(), { timeout: 6000 });
    }

    private callId(booking: VideoBooking) {
        return `booking-${String(booking._id)}`;
    }

    private callUser(booking: VideoBooking, participant: Participant): Participant {
        // A user token issued for a different booking must not grant access to this room.
        return { ...participant, id: `${participant.id}-${String(booking._id)}` };
    }

    async assertPrivateCallType() {
        const { grants = {} } = await this.getClient().video.getCallType({ name: callType });
        const hasUnsafeGrants = Object.entries(grants).some(([role, permissions]) => {
            if (role === 'admin') return false;
            const isParticipant = role === hostRole || role === studentRole;
            return permissions.some(permission => disallowed.test(permission) ||
                (!isParticipant && /^(join-call|join-backstage|read-call)(-|$)/.test(permission)));
        });
        const participantPermissions = ['read-call', 'join-call', 'send-audio', 'send-video'];
        if (hasUnsafeGrants || ![hostRole, studentRole].every(role =>
            participantPermissions.every(permission => grants[role]?.includes(permission)))) {
            throw new Error('Stream mentorship call type must restrict viewing and joining to its assigned members');
        }
    }

    async provision(booking: VideoBooking, mentor: Participant, student: Participant) {
        const client = this.getClient();
        await this.assertPrivateCallType();
        const host = this.callUser(booking, mentor);
        const guest = this.callUser(booking, student);
        await client.upsertUsers([
            { ...host, role: 'user' },
            { ...guest, role: 'user' }
        ]);
        await client.video.call(callType, this.callId(booking)).getOrCreate({
            data: {
                created_by_id: host.id,
                settings_override: {
                    audio: { default_device: 'speaker', mic_default_on: false },
                    video: { enabled: true, camera_default_on: false, target_resolution: { width: 1280, height: 720 } },
                    recording: { mode: 'disabled' },
                    transcription: { mode: 'disabled', closed_caption_mode: 'disabled' }
                },
                members: [
                    { user_id: host.id, role: hostRole },
                    { user_id: guest.id, role: studentRole }
                ]
            }
        });
    }

    async credentials(booking: VideoBooking, user: Participant, expiresBy: number) {
        const client = this.getClient();
        await this.assertPrivateCallType();
        const exp = Math.min(Math.floor(expiresBy / 1000), Math.floor(Date.now() / 1000) + 300);
        if (exp <= Math.floor(Date.now() / 1000)) return undefined;
        const participant = this.callUser(booking, user);
        return {
            apiKey: client.apiKey, callType, callId: this.callId(booking), user: participant,
            token: client.generateUserToken({ user_id: participant.id, exp })
        };
    }

    async end(booking: VideoBooking) {
        const call = this.getClient().video.call(callType, this.callId(booking));
        const { call: current } = await call.get();
        if (!current.ended_at) await call.end();
    }
}

export default new StreamVideoService();
