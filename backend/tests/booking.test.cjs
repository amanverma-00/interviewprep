// Run npm run test:booking in backend with mongod available on PATH.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

process.env.JWT_KEY = randomUUID();
const mail = [];
require('nodemailer').createTransport = () => ({
    verify: callback => callback(null),
    sendMail: async message => {
        mail.push(message);
        return { messageId: 'test' };
    }
});
const polar = require('../dist/services/polarService').default;
const stream = require('../dist/services/streamVideoService').default;
polar.getCheckout = async () => ({ status: 'succeeded' });
polar.getOrderByCheckoutId = async () => ({ id: 'test-order' });
polar.refundOrder = async () => ({ id: 'test-refund' });
const Booking = require('../dist/models/booking').default;
const User = require('../dist/models/user').default;
const Mentor = require('../dist/models/mentor').default;
const student = new mongoose.Types.ObjectId();
const teacher = new mongoose.Types.ObjectId();
const mentor = new mongoose.Types.ObjectId();
let server, db, child, base;

before(async () => {
    db = fs.mkdtempSync(path.join(os.tmpdir(), 'booking-test-'));
    const port = 32000 + Math.floor(Math.random() * 9000);
    child = spawn('mongod', ['--port', String(port), '--bind_ip', '127.0.0.1',
        '--dbpath', db, '--logpath', path.join(db, 'mongo.log'), '--wiredTigerCacheSizeGB', '0.25'],
        { windowsHide: true, stdio: 'ignore' });
    await once(child, 'spawn');
    await mongoose.connect('mongodb://127.0.0.1:' + port + '/test_' + randomUUID(),
        { serverSelectionTimeoutMS: 10000 });
    await User.collection.insertMany([
        { _id: student, username: 'learner', name: 'Learner', email: 's@example.invalid', isActive: true },
        { _id: teacher, username: 'teacher', name: 'Teacher', email: 'm@example.invalid', isActive: true, mentorProfile: mentor }
    ]);
    await Mentor.collection.insertOne({ _id: mentor, user: teacher, isActive: true, applicationStatus: 'approved' });
    const app = express();
    app.post('/api/payments/webhook', express.raw({ type: 'application/json' }),
        require('../dist/controller/paymentController').handleWebhook);
    app.use(express.json());
    app.use('/api/auth', require('../dist/routes/userAuth').default);
    app.use('/api/bookings', require('../dist/routes/bookingRoutes').default);
    app.use('/api/payments', require('../dist/routes/paymentRoutes').default);
    app.use('/api/chat', require('../dist/routes/chatRoutes').default);
    app.use('/api/mentors', require('../dist/routes/mentorRoutes').default);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
    process.env.FRONTEND_URL = base;
});

after(async () => {
    server?.close();
    await mongoose.disconnect();
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
        const closed = once(child, 'close');
        child.kill();
        await closed;
    }
    if (db) fs.rmSync(db, { recursive: true, force: true, maxRetries: 3 });
});

async function request(id, method, route, expected, body) {
    const response = await fetch(base + '/api/' + route, {
        method,
        headers: { Authorization: 'Bearer ' + jwt.sign({ id }, process.env.JWT_KEY),
            'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, expected, method + ' ' + route + ' ' + result.message);
    return result.data;
}

async function requestWithToken(token, method, route, expected, body) {
    const response = await fetch(base + '/api/' + route, {
        method,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, expected, method + ' ' + route + ' ' + result.message);
    return result.data;
}

function fixture(fields = {}) {
    return Booking.create({
        bookingId: 'BK-' + randomUUID().slice(0, 8).toUpperCase(),
        student, mentor, scheduledAt: new Date(Date.now() + 300000), duration: 30,
        status: 'confirmed', payment: { amount: 500, status: 'paid' }, ...fields
    });
}

test('signup, email verification, login and mentor application work through approval', async () => {
    const suffix = randomUUID().slice(0, 8);
    const email = `mentor-${suffix}@example.invalid`;
    const signup = await fetch(base + '/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: 'New Mentor', username: 'mentor' + suffix, email,
            password: 'Test-password-123!', passwordConfirm: 'Test-password-123!'
        })
    });
    assert.equal(signup.status, 201);
    const pendingUser = await User.findOne({ email }).select('+otp +otpExpiry');
    assert.ok(pendingUser?.otp);
    const verification = await fetch(base + '/api/auth/verify-otp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: pendingUser.otp })
    });
    assert.equal(verification.status, 200);
    const verified = await verification.json();
    assert.equal(verified.success, true);

    const loginResponse = await fetch(base + '/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername: email, password: 'Test-password-123!' })
    });
    assert.equal(loginResponse.status, 200);
    const loggedIn = await loginResponse.json();
    assert.equal(loggedIn.success, true);
    assert.ok(loggedIn.token);

    const statusUrl = 'mentors/application-status';
    await requestWithToken('', 'GET', statusUrl, 401);
    assert.equal((await requestWithToken(loggedIn.token, 'GET', statusUrl, 200)).application, null);
    const application = {
        headline: 'Senior engineer helping with interviews',
        bio: 'I have spent several years building production software and want to help engineers prepare for technical interviews.',
        expertise: ['Backend', 'System Design'],
        sessionTopics: ['System Design', 'Mock Interview'],
        languages: ['English', 'Hindi'],
        experience: { years: 6, currentCompany: 'Example Co', currentRole: 'Senior Engineer', pastCompanies: [] },
        availability: [{ dayOfWeek: 1, slots: [{ start: '09:00', end: '17:00' }] }],
        timezone: 'Asia/Kolkata', pricing: { thirtyMin: 500, sixtyMin: 900, currency: 'INR' },
        linkedinUrl: 'https://www.linkedin.com/in/new-mentor'
    };
    await requestWithToken(loggedIn.token, 'POST', 'mentors/apply', 400, { ...application, bio: 'Too short' });
    const submitted = await requestWithToken(loggedIn.token, 'POST', 'mentors/apply', 201, application);
    assert.equal(submitted.mentor.applicationStatus, 'pending');
    const current = await requestWithToken(loggedIn.token, 'GET', statusUrl, 200);
    assert.equal(current.application.status, 'pending');
    assert.equal(current.application.headline, application.headline);
    await requestWithToken(loggedIn.token, 'POST', 'mentors/apply', 409, application);
    await requestWithToken(loggedIn.token, 'GET', 'mentors/me', 403);

    const linkedUser = await User.findOne({ email });
    assert.equal(String(linkedUser.mentorProfile), String(submitted.mentor._id));
    await Mentor.updateOne({ _id: submitted.mentor._id }, {
        $set: { applicationStatus: 'approved', verified: true, verifiedAt: new Date(), isAcceptingBookings: true }
    });
    assert.equal((await requestWithToken(loggedIn.token, 'GET', statusUrl, 200)).application.status, 'approved');
    await requestWithToken(loggedIn.token, 'GET', 'mentors/me', 200);
});

for (const field of ['bookingId', '_id']) {
    test(field + ' supports booking detail', async () => {
        const booking = await fixture();
        const url = 'bookings/' + booking[field];
        const result = await request(student, 'GET', url, 200);
        assert.equal(result.booking._id, String(booking._id));
    });

    test(field + ' supports cancellation', async () => {
        const booking = await fixture();
        await request(student, 'PUT', 'bookings/' + booking[field] + '/cancel', 200, { reason: 'Unavailable' });
        assert.equal((await Booking.findById(booking._id)).status, 'cancelled');
    });
}

test('missing and malformed booking IDs', async () => {
    await request(student, 'GET', 'bookings/BK-ZZZZZZZZ', 404);
    await request(student, 'GET', 'bookings/invalid', 400);
});

test('Stream provisions one room, authorizes both participants, and ends the room on completion', async t => {
    const calls = new Map();
    const moderator = 'mentorship_host';
    const participantPermissions = ['read-call', 'join-call', 'send-audio', 'send-video'];
    const privateGrants = {
        call_member: participantPermissions, [moderator]: participantPermissions, user: [], guest: [], anonymous: []
    };
    let grants = privateGrants;
    let unavailable = false;
    const userTokens = [];
    t.mock.method(stream, 'getClient', () => ({
        apiKey: 'public-test-key',
        upsertUsers: async () => undefined,
        generateUserToken: payload => { userTokens.push(payload); return 'test-token'; },
        video: {
            getCallType: async () => ({ grants }),
            call: (type, id) => ({
                getOrCreate: async ({ data }) => {
                    assert.equal(type, 'mentorship');
                    if (!calls.has(id)) calls.set(id, { ...data, ended_at: null });
                },
                get: async () => ({ call: calls.get(id) }),
                end: async () => {
                    if (unavailable) throw new Error('Simulated Stream outage');
                    calls.get(id).ended_at = new Date();
                }
            })
        }
    }));
    const booking = await fixture();
    const path = 'bookings/' + booking.bookingId;
    const join = path + '/video/join';
    assert.deepEqual(await request(student, 'POST', join, 202, {}), { state: 'waiting', canStart: false });
    assert.equal((await request(teacher, 'POST', join, 202, {})).canStart, true);
    assert.equal((await request(student, 'GET', path, 200)).booking.videoPath, `/bookings/${booking.bookingId}/video`);
    const outsider = new mongoose.Types.ObjectId();
    await User.collection.insertOne({ _id: outsider, username: 'outsider', email: 'other@example.invalid', isActive: true });
    t.after(() => User.deleteOne({ _id: outsider }));
    await request(outsider, 'POST', join, 403, {});
    await request(student, 'PUT', path + '/start', 403, {});
    grants = { ...privateGrants, guest: ['join-call'] };
    await request(teacher, 'PUT', path + '/start', 503, {});
    assert.equal((await Booking.findById(booking._id)).status, 'confirmed');
    grants = privateGrants;

    await Promise.all([request(teacher, 'PUT', path + '/start', 200, {}),
        request(teacher, 'PUT', path + '/start', 200, {})]);
    await request(teacher, 'PUT', path + '/notes', 200, { content: 'Practice' });
    assert.equal(calls.size, 1);
    const callId = 'booking-' + booking._id;
    assert.deepEqual(calls.get(callId).members, [
        { user_id: `${teacher}-${booking._id}`, role: moderator },
        { user_id: `${student}-${booking._id}`, role: 'call_member' }
    ]);
    const learner = await request(student, 'POST', join, 200, {});
    const host = await request(teacher, 'POST', join, 200, {});
    assert.equal(learner.callId, callId);
    assert.equal(host.callId, callId);
    assert.equal(learner.canComplete, false);
    assert.equal(host.canComplete, true);
    assert.deepEqual(userTokens.map(entry => entry.user_id), [`${student}-${booking._id}`, `${teacher}-${booking._id}`]);
    assert.ok(userTokens.every(entry => entry.exp <= Math.floor(Date.now() / 1000) + 300));
    await request(outsider, 'POST', join, 403, {});
    await request(student, 'PUT', path + '/cancel', 409, { reason: 'Call already active' });
    unavailable = true;
    await request(teacher, 'PUT', path + '/complete', 503, {});
    assert.equal((await Booking.findById(booking._id)).status, 'in_progress');
    unavailable = false;
    await request(teacher, 'PUT', path + '/complete', 200, {});
    assert.ok(calls.get(callId).ended_at);
    await request(student, 'POST', path + '/review', 201, { rating: 5 });
    await request(student, 'POST', path + '/review', 409, { rating: 5 });
    const completed = await Booking.findById(booking._id);
    assert.equal(completed.sessionNotes.content, 'Practice');
    assert.equal(completed.studentFeedback.rating, 5);
    await request(student, 'POST', join, 410, {});
});

test('Stream rejects joining unpaid, cancelled and expired sessions', async () => {
    const cases = [
        { status: 'in_progress', payment: { amount: 500, status: 'pending' } },
        { status: 'cancelled' },
        { status: 'in_progress', scheduledAt: new Date(Date.now() - 60 * 60_000) }
    ];
    for (const fields of cases) {
        const booking = await fixture(fields);
        await request(student, 'POST', 'bookings/' + booking.bookingId + '/video/join', 410, {});
    }
    const future = await fixture({ scheduledAt: new Date(Date.now() + 60 * 60_000) });
    assert.equal((await request(teacher, 'POST', 'bookings/' + future.bookingId + '/video/join', 202, {})).canStart, false);
    await request(teacher, 'PUT', 'bookings/' + future.bookingId + '/start', 400, {});
});

test('booking checkout requires configured Stream credentials before payment', async () => {
    await request(student, 'POST', 'bookings', 503, {
        mentorId: String(mentor), scheduledAt: new Date(Date.now() + 3600000).toISOString(),
        duration: 30, type: 'video'
    });
});

test('mentor reviews accept slugs and return an empty list', async () => {
    await Mentor.updateOne({ _id: mentor }, { $set: { slug: 'test-mentor' } });
    const result = await request(student, 'GET', 'mentors/test-mentor/reviews?limit=5', 200);
    assert.equal(result.pagination.total, result.reviews.length);
});

test('a mentor whose user was deleted is unavailable', async () => {
    const orphan = await Mentor.create({
        user: new mongoose.Types.ObjectId(), slug: 'orphan-mentor', applicationStatus: 'approved',
        verified: true, isAcceptingBookings: true, isActive: true
    });
    const list = await request(student, 'GET', 'mentors?limit=12', 200);
    assert.equal(list.mentors.some(item => item.slug === 'orphan-mentor'), false);
    await request(student, 'GET', 'mentors/orphan-mentor', 404);
    const reviews = await request(student, 'GET', 'mentors/orphan-mentor/reviews?limit=5', 200);
    assert.deepEqual(reviews.reviews, []);
    await Mentor.deleteOne({ _id: orphan._id });
});

test('booking detail includes the mentor identity for chat', async () => {
    const booking = await fixture();
    const result = await request(student, 'GET', 'bookings/' + booking.bookingId, 200);
    assert.equal(result.booking.mentor.user.name, 'Teacher');
    assert.equal(result.booking.mentor.user._id, String(teacher));
    assert.equal(result.booking.mentor.user.email, undefined);
});

test('both participants open the same mentor conversation', async () => {
    const booking = await fixture();
    const open = async (viewer, participantId) => {
        const result = await request(viewer, 'POST', 'chat/conversations', 200,
            { type: 'mentor', participantId, bookingId: booking._id });
        return result.conversation._id;
    };
    assert.equal(await open(student, teacher), await open(teacher, student));
});

test('dashboard counts future confirmed bookings beyond the first page', async () => {
    const stats = async () => (await request(teacher, 'GET', 'mentors/dashboard/stats', 200)).stats;
    const initial = await stats();
    await fixture({ status: 'pending' });
    await fixture({ scheduledAt: new Date(Date.now() - 60000) });
    await Promise.all(Array.from({ length: 26 }, () => fixture()));
    const updated = await stats();
    assert.equal(updated.upcomingCount, initial.upcomingCount + 26);
    assert.equal(updated.totalSessions, initial.totalSessions);
});

test('production build includes every email template', () => {
    const templates = path.resolve(__dirname, '../emails');
    for (const name of fs.readdirSync(templates)) {
        assert.deepEqual(fs.readFileSync(path.resolve(__dirname, '../dist/emails', name)),
            fs.readFileSync(path.join(templates, name)));
    }
});

test('verification sends both confirmations and one student receipt even on retry', async () => {
    const checkoutId = randomUUID();
    const booking = await fixture({ status: 'pending', topic: 'System design', agenda: 'Queues & retries',
        payment: { amount: 500, status: 'pending', polarCheckoutId: checkoutId } });
    const start = mail.length;
    for (let attempt = 0; attempt < 2; attempt++) {
        await request(student, 'POST', 'payments/verify', 200, { checkoutId });
    }
    const saved = await Booking.findById(booking._id);
    assert.equal(mail.length, start + 3);
    const confirmations = mail.slice(start).filter(message => message.subject.includes('Session confirmed'));
    assert.equal(confirmations.length, 2);
    for (const message of confirmations) {
        assert.ok(message.html.includes('href="' + base + '/bookings/' + booking.bookingId + '"'));
        assert.ok(message.text.includes(base + '/bookings/' + booking.bookingId));
        assert.match(message.html, /System design/);
        assert.match(message.html, /Queues &amp; retries/);
        assert.match(message.html, /30 minutes/);
        assert.match(message.html, /Asia\/Kolkata/);
        assert.ok(message.html.includes(base + '/bookings/' + booking.bookingId));
    }
    assert.match(confirmations.find(m => m.to === 's@example.invalid').html, /Hi Learner,/);
    assert.match(confirmations.find(m => m.to === 'm@example.invalid').html, /Hi Teacher,/);
    assert.equal(mail.slice(start).find(m => m.html.includes('INR 500')).to, 's@example.invalid');
});

test('a reminder and confirmation use the authenticated Graphora booking page', async () => {
    const service = require('../dist/services/mentorEmailService').default;
    const details = { scheduledAt: new Date(), mentorName: 'Teacher', bookingId: 'BK-12345678' };
    await service.sendBookingReminder({ ...details, recipientEmail: 's@example.invalid',
        recipientName: 'Learner', partnerName: 'Teacher', partnerRole: 'Mentor',
        minutesUntil: 15, meetingLink: base + '/bookings/' + details.bookingId });
    assert.ok(mail.at(-1).html.includes('href="' + base + '/bookings/' + details.bookingId + '"'));
    await service.sendBookingConfirmed({ ...details, recipientEmail: 's@example.invalid', recipientRole: 'student',
        studentName: 'Learner', duration: 30, timezone: 'Asia/Kolkata' });
    assert.doesNotMatch(mail.at(-1).html, /Join Video Call/);
    assert.ok(mail.at(-1).html.includes(base + '/bookings/' + details.bookingId));
});

test('detail identifies each participant by their role on the booking', async () => {
    const booking = await fixture();
    const url = 'bookings/' + booking.bookingId;
    assert.equal((await request(student, 'GET', url, 200)).viewerRole, 'student');
    assert.equal((await request(teacher, 'GET', url, 200)).viewerRole, 'mentor');
});

test('a mentor booking as a learner has the student view', async () => {
    const other = new mongoose.Types.ObjectId();
    await Mentor.collection.insertOne({ _id: other, user: student, slug: 'other-mentor' });
    const booking = await fixture({ student: teacher, mentor: other });
    const result = await request(teacher, 'GET', 'bookings/' + booking.bookingId, 200);
    assert.equal(result.viewerRole, 'student');
});

test('paid webhook uses private mentor address and timezone once across retries and verification', async t => {
    await Mentor.updateOne({ _id: mentor }, { email: ' Sessions@Example.Invalid ', timezone: 'America/New_York' });
    t.after(() => Mentor.updateOne({ _id: mentor }, { $unset: { email: 1, timezone: 1 } }));
    assert.equal((await Mentor.findById(mentor)).email, undefined);
    const checkoutId = randomUUID();
    const booking = await fixture({ status: 'pending', scheduledAt: new Date('2027-01-12T17:00:00Z'),
        payment: { amount: 500, status: 'pending', polarCheckoutId: checkoutId } });
    t.mock.method(polar, 'verifyAndParseWebhook', async () => ({
        type: 'order.paid', data: { id: 'order', checkout_id: checkoutId }
    }));
    const start = mail.length;
    await request(student, 'POST', 'payments/webhook', 200, {});
    await request(student, 'POST', 'payments/webhook', 200, {});
    await request(student, 'POST', 'payments/verify', 200, { checkoutId });
    const messages = mail.slice(start);
    assert.equal(messages.length, 3);
    const email = messages.find(m => m.to === 'sessions@example.invalid');
    assert.match(email.html, /12:00.*America\/New_York/);
    assert.match(email.html, /Learner/);
    assert.ok(email.html.includes(base + '/bookings/' + booking.bookingId));
    assert.equal(messages.filter(m => m.to === 's@example.invalid').length, 2);
});

test('a failed student confirmation does not block the mentor or receipt', async t => {
    const service = require('../dist/services/mentorEmailService').default;
    const send = service.sendBookingConfirmed.bind(service);
    t.mock.method(service, 'sendBookingConfirmed', async params => {
        if (params.recipientRole === 'student') throw new Error('Simulated delivery failure');
        return send(params);
    });
    const checkoutId = randomUUID();
    await fixture({ status: 'pending', payment: { amount: 500, status: 'pending', polarCheckoutId: checkoutId } });
    const start = mail.length;
    const result = await request(student, 'POST', 'payments/verify', 200, { checkoutId });
    assert.equal(result.confirmed, true);
    const messages = mail.slice(start);
    assert.equal(messages.length, 2);
    assert.match(messages.find(m => m.to === 'm@example.invalid').html, /Join Video Call/);
    assert.match(messages.find(m => m.to === 's@example.invalid').html, /INR 500/);
    const booking = await Booking.findOne({ 'payment.polarCheckoutId': checkoutId });
    assert.equal(booking.emailDelivery.studentSentAt, undefined);
    assert.ok(booking.emailDelivery.studentError);
    assert.ok(booking.emailDelivery.mentorSentAt);
    t.mock.restoreAll();
    await request(student, 'POST', 'payments/verify', 200, { checkoutId });
    assert.ok((await Booking.findById(booking._id)).emailDelivery.studentSentAt);
    assert.equal(mail.length - start, 3);
});

test('reminders go to both participants only for confirmed sessions with a link', async () => {
    const scheduledAt = new Date(Date.now() + 15 * 60000);
    await fixture({ scheduledAt });
    await fixture({ scheduledAt, status: 'pending' });
    await fixture({ scheduledAt, status: 'completed' });
    const start = mail.length;
    const reminders = require('../dist/services/reminderService').default;
    await reminders.processReminders();
    await reminders.processReminders();
    const messages = mail.slice(start);
    assert.equal(messages.length, 2);
    assert.match(messages.find(m => m.to === 'm@example.invalid').html, /with <strong>Learner/);
    assert.match(messages.find(m => m.to === 's@example.invalid').html, /with <strong>Teacher/);
});

for (const status of ['pending', 'confirmed']) {
    test('fully discounted checkout with a ' + status + ' booking', async t => {
        const checkoutId = randomUUID();
        t.mock.method(polar, 'getCheckout', async () => ({
            status: 'succeeded', total_amount: 0, discount_amount: 50000
        }));
        const { Conversation } = require('../dist/models/message');
        await Conversation.deleteMany({ participants: student });
        const booking = await fixture({
            status, payment: { amount: 500, status: status === 'confirmed' ? 'paid' : 'pending',
                polarCheckoutId: checkoutId },
            platformFee: 75, mentorPayout: { status: 'pending', amount: 425 }
        });
        const start = mail.length;
        for (let attempt = 0; attempt < 2; attempt++) {
            const result = await request(student, 'POST', 'payments/verify', 200,
                { checkoutId, bookingId: booking.bookingId });
            assert.equal(result.confirmed, true);
            assert.equal(result.booking.payment.amount, 0);
        }
        const saved = await Booking.findById(booking._id);
        const confirmations = mail.slice(start).filter(message => message.subject.includes('Session confirmed'));
        assert.equal(confirmations.length, 2);
        assert.ok(confirmations.every(message => message.html.includes(base + '/bookings/' + booking.bookingId)));
        assert.equal(saved.platformFee, 0);
        assert.equal(saved.mentorPayout.amount, 0);
        assert.equal(await Conversation.countDocuments({ booking: booking._id }), 1);
        assert.equal(mail.length - start, status === 'confirmed' ? 2 : 3);
        assert.ok(saved.emailDelivery.studentSentAt);
        assert.ok(saved.emailDelivery.mentorSentAt);
    });
}
