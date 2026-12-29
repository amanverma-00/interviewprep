import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { StreamClient, StreamError } from '@stream-io/node-sdk';
import streamVideo, { callType, hostRole, studentRole } from '../services/streamVideoService';

dotenv.config({ quiet: true });

const memberPermissions = ['read-call', 'join-call', 'send-audio', 'send-video', 'screenshare'];
const hostPermissions = [...memberPermissions, 'mute-users', 'block-user'];

async function configure(client: StreamClient) {
    const [{ roles }, { call_types }] = await Promise.all([client.listRoles(), client.video.listCallTypes()]);
    if (!roles.some(role => role.name === hostRole)) await client.createRole({ name: hostRole });

    // Explicitly clear defaults and grants inherited from an earlier configuration.
    const emptyRoles = new Set(['user', 'guest', 'anonymous',
        ...Object.keys(call_types.default?.grants ?? {}),
        ...Object.keys(call_types[callType]?.grants ?? {})]);
    emptyRoles.delete('admin');
    const grants = {
        ...Object.fromEntries(Array.from(emptyRoles, role => [role, []])),
        [studentRole]: memberPermissions, [hostRole]: hostPermissions
    };
    const request = {
        name: callType, grants,
        settings: {
            backstage: { enabled: false },
            recording: { mode: 'disabled' as const },
            transcription: { mode: 'disabled' as const, closed_caption_mode: 'disabled' as const }
        }
    };
    if (call_types[callType]) await client.video.updateCallType(request);
    else await client.video.createCallType(request);
}

async function smoke(client: StreamClient) {
    const run = randomUUID();
    const booking = { _id: `smoke-${run}` };
    const host = { id: 'host', name: 'Graphora smoke test host' };
    const student = { id: 'student', name: 'Graphora smoke test student' };
    const outsiderId = `outsider-smoke-${run}`;
    const userIds = [`host-${booking._id}`, `student-${booking._id}`, outsiderId];
    const callId = `booking-${booking._id}`;
    const expires = Date.now() + 5 * 60_000;
    const call = client.video.call(callType, callId);
    let passed = false;
    try {
        await streamVideo.provision(booking, host, student);
        await client.upsertUsers([{ id: outsiderId, role: 'user' }]);
        const callUrl = new URL(`/api/v2/video/call/${callType}/${callId}`, 'https://video.stream-io-api.com');
        callUrl.searchParams.set('api_key', client.apiKey);
        const read = (token: string) => fetch(callUrl, {
            headers: { Authorization: token, 'stream-auth-type': 'jwt' },
            signal: AbortSignal.timeout(10_000)
        });
        for (const participant of [host, student]) {
            const access = await streamVideo.credentials(booking, participant, expires);
            if (!access) throw new Error('The smoke call token expired during setup.');
            const response = await read(access.token);
            if (!response.ok) throw new Error(`Stream rejected a booked participant (HTTP ${response.status}).`);
            const result = await response.json() as { own_capabilities?: string[] };
            if (!result.own_capabilities?.includes('join-call')) {
                throw new Error('A booked participant is missing Stream’s join capability.');
            }
        }
        const outsider = await read(client.generateUserToken({ user_id: outsiderId, validity_in_seconds: 60 }));
        if (![403, 404].includes(outsider.status)) {
            throw new Error(`Expected Stream to deny the outsider. Received HTTP ${outsider.status}.`);
        }
        await streamVideo.end(booking);
        if (!(await call.get()).call.ended_at) throw new Error('Stream did not mark the test call ended.');
        passed = true;
    } finally {
        const cleanup = await Promise.allSettled([
            call.delete({ hard: true }).catch((error: unknown) => {
                if (!(error instanceof StreamError) || error.metadata.responseCode !== 404) throw error;
            }),
            client.deleteUsers({ user_ids: userIds, user: 'hard' })
        ]);
        if (cleanup.some(result => result.status === 'rejected')) {
            console.warn(`Some temporary Stream data may need cleanup. Test call ID is ${callId}.`);
        }
    }
    if (passed) console.log('Stream verified both participants, denied an outsider, and ended the temporary call.');
}

async function main() {
    const key = process.env.STREAM_API_KEY?.trim();
    const secret = process.env.STREAM_API_SECRET?.trim();
    if (!key || !secret) throw new Error('Add STREAM_API_KEY and STREAM_API_SECRET from a dedicated Stream app to backend/.env.');

    const client = new StreamClient(key, secret, { timeout: 6000 });
    if (process.argv.includes('--apply')) await configure(client);
    await streamVideo.assertPrivateCallType();
    console.log('Stream confirmed the private mentorship call type.');
    if (process.argv.includes('--smoke')) await smoke(client);
}

main().catch((error: unknown) => {
    // The provider's raw errors can contain request details. Report only the status.
    if (error instanceof StreamError) {
        console.error(`Stream API request failed (HTTP ${error.metadata.responseCode ?? 'unknown'}). Check the credentials and call type in the Stream dashboard.`);
    } else {
        console.error(error instanceof Error ? error.message : 'Stream setup failed.');
    }
    process.exitCode = 1;
});
