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
const Submission = require('../dist/models/submission').default;
const User = require('../dist/models/user').default;
const author = new mongoose.Types.ObjectId();
const other = new mongoose.Types.ObjectId();
const problem = new mongoose.Types.ObjectId();
const acceptedAt = new Date(Date.now() - 60 * 60 * 1000);
let server, database, mongod, base;

before(async () => {
    database = fs.mkdtempSync(path.join(os.tmpdir(), 'activity-test-'));
    const port = 34000 + Math.floor(Math.random() * 5000);
    mongod = spawn('mongod', ['--port', String(port), '--bind_ip', '127.0.0.1',
        '--dbpath', database, '--logpath', path.join(database, 'mongo.log'), '--wiredTigerCacheSizeGB', '0.25'],
        { windowsHide: true, stdio: 'ignore' });
    await once(mongod, 'spawn');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/test_${randomUUID()}`, { serverSelectionTimeoutMS: 10000 });
    await User.collection.insertMany([
        { _id: author, username: 'author', name: 'Author', email: 'a@example.invalid', isActive: true },
        { _id: other, username: 'other', name: 'Other', email: 'o@example.invalid', isActive: true }
    ]);
    await Submission.collection.insertMany([
        { user: author, problem, status: 'Accepted', createdAt: acceptedAt },
        { user: author, problem, status: 'Accepted', createdAt: acceptedAt },
        { user: author, problem, status: 'Wrong Answer', createdAt: acceptedAt },
        { user: other, problem, status: 'Accepted', createdAt: acceptedAt },
        { user: author, problem, status: 'Accepted', createdAt: new Date('2020-01-01T00:00:00Z') }
    ]);
    const app = express();
    app.use('/api/submit', require('../dist/routes/submit').default);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    server?.close();
    await mongoose.disconnect();
    if (mongod?.pid && mongod.exitCode === null && mongod.signalCode === null) {
        const closed = once(mongod, 'close');
        mongod.kill();
        await closed;
    }
    if (database) fs.rmSync(database, { recursive: true, force: true, maxRetries: 3 });
});

test('activity counts accepted submissions from the signed-in user only', async () => {
    const token = jwt.sign({ id: author.toString() }, process.env.JWT_KEY);
    const response = await fetch(`${base}/api/submit/activity?timezone=UTC`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.data.days, [{ date: acceptedAt.toISOString().slice(0, 10), count: 2 }]);
});

test('activity requires a valid timezone and authentication', async () => {
    const token = jwt.sign({ id: author.toString() }, process.env.JWT_KEY);
    const invalid = await fetch(`${base}/api/submit/activity?timezone=invalid-zone`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(invalid.status, 400);
    const anonymous = await fetch(`${base}/api/submit/activity`);
    assert.equal(anonymous.status, 401);
});
