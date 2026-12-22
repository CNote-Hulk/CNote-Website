'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const express = require('express');
const { installMockDb } = require('./helpers/mockDb');

const JWT_SECRET = 'test-secret-for-media';
let user;
installMockDb(async (sql) => ({ rows: /FROM users WHERE id = \$1/.test(sql) ? [user] : [] }));
const routes = require('../routes/media-login');

const verifier = crypto.randomBytes(32).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

async function withServer(fn) {
    user = { id: 7, username: 'andrei', role: 'user', email_verified: true, username_chosen: true };
    const app = express();
    app.set('JWT_SECRET', JWT_SECRET);
    app.use(express.json());
    app.use('/api/media', routes);
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const post = (path, body, token) => fetch(`http://127.0.0.1:${server.address().port}/api/media${path}`, {
        method: 'POST', body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    try { await fn(post, jwt.sign({ userId: 7 }, JWT_SECRET)); } finally { await new Promise((r) => server.close(r)); }
}
const codeOf = async (res) => (await res.json()).redirect.split('code=')[1];

test('a code gives the identity once, only with the right verifier', () => withServer(async (post, token) => {
    const code = await codeOf(await post('/authorize', { challenge, to: 'app' }, token));
    const ok = await post('/token', { code, verifier });
    assert.equal(ok.status, 200);
    assert.deepEqual((await ok.json()).user, { id: 7, username: 'andrei', admin: false });
    assert.equal((await post('/token', { code, verifier })).status, 400);

    const second = await codeOf(await post('/authorize', { challenge, to: 'app' }, token));
    const wrong = crypto.randomBytes(32).toString('base64url');
    assert.equal((await post('/token', { code: second, verifier: wrong })).status, 400);
    assert.equal((await post('/token', { code: second, verifier })).status, 400);
}));

test('an expired code is refused', () => withServer(async (post, token) => {
    const code = await codeOf(await post('/authorize', { challenge, to: 'app' }, token));
    routes._test.codes.get(code).expires = Date.now() - 1;
    assert.equal((await post('/token', { code, verifier })).status, 400);
}));

test('codes go only to known addresses and only for complete accounts', () => withServer(async (post, token) => {
    assert.equal((await post('/authorize', { challenge, to: 'app' })).status, 401);
    for (const to of ['https://evil.example/', 'constructor', undefined]) {
        assert.equal((await post('/authorize', { challenge, to }, token)).status, 400);
    }
    assert.equal((await post('/authorize', { challenge: 'short', to: 'app' }, token)).status, 400);
    user.username_chosen = false;
    assert.equal((await post('/authorize', { challenge, to: 'app' }, token)).status, 403);
    user.username_chosen = true; user.email_verified = false;
    assert.equal((await post('/authorize', { challenge, to: 'app' }, token)).status, 403);
}));

test('the token given between password and 2FA code is not a session', () => withServer(async (post) => {
    const half = jwt.sign({ userId: 7, twoFactorPending: true }, JWT_SECRET);
    assert.equal((await post('/authorize', { challenge, to: 'app' }, half)).status, 401);
}));
