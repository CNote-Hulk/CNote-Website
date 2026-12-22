/* ─────────────────────────────────────────
   FILE: media-login.js
   DESCRIPTION: "Continue with CNote" for CNote Media (repo CNote-Hulk/CNote-Media), the private
   streaming service. An authorization-code flow with a proof key (PKCE, S256):
     1. the media server opens /html/pages/media-login.html?challenge=…&to=…;
     2. the signed-in user presses Continue: POST /authorize returns a fixed address with a code;
     3. the media server trades the code and its secret verifier for the identity: POST /token.
   A code lives two minutes, works once and never leaves memory (one replica). The media server
   learns only id, username and whether the account is an administrator; it decides who gets in.
   ───────────────────────────────────────── */
/* ── REQUIRED IMPORTS — DO NOT REMOVE ──────
   If you add a new package:
     1. require() it here
     2. Add it to package.json dependencies
   ────────────────────────────────────────── */
const express = require('express');
const crypto = require('crypto');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

const CODE_TTL_MS = 2 * 60 * 1000;
const MAX_CODES = 1000;
// Only these addresses ever receive a code.
const DESTINATIONS = {
    home: 'http://192.168.1.131/#/signin/',
    away: 'https://media.consolenotebook.com/#/signin/',
    app: 'cnotemedia://signin?code=',
};
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

const codes = new Map();

function sweep(now = Date.now()) {
    for (const [code, entry] of codes) if (entry.expires <= now) codes.delete(code);
}

/** POST /api/media/authorize — body { challenge, to }; answers { redirect }. */
router.post('/authorize', authRequired, (req, res) => {
    const { challenge, to } = req.body || {};
    if (typeof challenge !== 'string' || !TOKEN_SHAPE.test(challenge) || !Object.hasOwn(DESTINATIONS, String(to))) {
        return res.status(400).json({ success: false, error: 'This sign-in link is not valid. Start again from CNote Media.' });
    }
    if (!req.user.email_verified && !req.user.google_id) {
        return res.status(403).json({ success: false, error: 'email_not_verified' });
    }
    if (!req.user.username_chosen) {
        return res.status(403).json({ success: false, error: 'username_not_chosen' });
    }
    sweep();
    if (codes.size >= MAX_CODES) return res.status(503).json({ success: false, error: 'Try again in a minute.', retryable: true });
    const code = crypto.randomBytes(32).toString('base64url');
    codes.set(code, {
        challenge,
        expires: Date.now() + CODE_TTL_MS,
        user: { id: req.user.id, username: req.user.username, admin: req.user.role === 'admin' },
    });
    return res.json({ success: true, redirect: DESTINATIONS[to] + code });
});

/** POST /api/media/token — called by the media server: { code, verifier } → { user }. */
router.post('/token', (req, res) => {
    const { code, verifier } = req.body || {};
    const refused = () => res.status(400).json({ success: false, error: 'invalid_code' });
    if (typeof code !== 'string' || typeof verifier !== 'string' || !TOKEN_SHAPE.test(verifier)) return refused();
    const entry = codes.get(code);
    codes.delete(code); // One attempt only, even with a wrong verifier.
    if (!entry || entry.expires <= Date.now()) return refused();
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(challenge), Buffer.from(entry.challenge))) return refused();
    return res.json({ success: true, user: entry.user });
});

router._test = { codes };

module.exports = router;
