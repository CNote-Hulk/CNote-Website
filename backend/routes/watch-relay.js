/* ─────────────────────────────────────────
   FILE: watch-relay.js
   DESCRIPTION: Encrypted state relay for Claude-Watch (Galaxy Watch -> tablet
   Claude Code sessions anytime). Stores only opaque AES-256-GCM ciphertext
   blobs in memory per channel with zero DB tables and zero plaintext access.
   ───────────────────────────────────────── */
/* ── REQUIRED IMPORTS — DO NOT REMOVE ──────
   If you add a new package:
     1. require() it here
     2. Add it to package.json dependencies
   ────────────────────────────────────────── */
const express = require('express');
const crypto = require('crypto');

const router = express.Router();

const CHANNEL_RE = /^[0-9a-f]{32}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const TAG_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_CHANNELS = 16;
const TTL_MS = 2 * 60 * 60 * 1000;

const channels = new Map();

function sha256Hex(value) {
	return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function safeEqHex(a, b) {
	if (!HEX64_RE.test(a) || !HEX64_RE.test(b)) return false;
	return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function pruneExpired() {
	const cutoff = Date.now() - TTL_MS;
	for (const [k, entry] of channels.entries()) {
		if (entry.updatedAt < cutoff) channels.delete(k);
	}
}

setInterval(pruneExpired, 10 * 60 * 1000).unref();

const rawBody = express.raw({ type: 'application/octet-stream', limit: '256kb' });

// PUT /api/watch-relay/:channel/state — host pushes latest encrypted snapshot.
router.put('/:channel/state', rawBody, (req, res) => {
	const channel = String(req.params.channel || '').toLowerCase();
	if (!CHANNEL_RE.test(channel)) {
		return res.status(400).json({ success: false, error: 'Invalid channel.' });
	}
	const hostToken = String(req.get('X-Host-Token') || '').toLowerCase();
	const clientHash = String(req.get('X-Client-Hash') || '').toLowerCase();
	if (!HEX64_RE.test(hostToken) || !HEX64_RE.test(clientHash)) {
		return res.status(400).json({ success: false, error: 'Invalid auth headers.' });
	}
	if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
		return res.status(400).json({ success: false, error: 'Empty payload.' });
	}

	const hostHash = sha256Hex(hostToken);
	const existing = channels.get(channel);
	if (existing && !safeEqHex(hostHash, existing.hostHash)) {
		return res.status(403).json({ success: false, error: 'Forbidden.' });
	}

	if (!existing && channels.size >= MAX_CHANNELS) {
		pruneExpired();
		if (channels.size >= MAX_CHANNELS) {
			let oldestKey = null;
			let oldestTs = Infinity;
			for (const [k, v] of channels.entries()) {
				if (v.updatedAt < oldestTs) { oldestTs = v.updatedAt; oldestKey = k; }
			}
			if (oldestKey) channels.delete(oldestKey);
		}
	}

	const rawTag = String(req.get('X-State-Tag') || '').trim();
	const etag = TAG_RE.test(rawTag)
		? rawTag
		: sha256Hex(req.body).slice(0, 16);

	channels.set(channel, {
		body: Buffer.from(req.body),
		etag,
		hostHash,
		clientHash,
		updatedAt: Date.now(),
	});

	res.json({ ok: true, etag });
});

// GET /api/watch-relay/:channel/state — watch polls latest encrypted snapshot.
router.get('/:channel/state', (req, res) => {
	const channel = String(req.params.channel || '').toLowerCase();
	if (!CHANNEL_RE.test(channel)) {
		return res.status(400).json({ success: false, error: 'Invalid channel.' });
	}
	const clientToken = String(req.get('X-Client-Token') || '').toLowerCase();
	if (!HEX64_RE.test(clientToken)) {
		return res.status(401).json({ success: false, error: 'Missing client token.' });
	}

	const entry = channels.get(channel);
	if (!entry || (Date.now() - entry.updatedAt) > TTL_MS) {
		if (entry) channels.delete(channel);
		return res.status(404).json({ success: false, error: 'Channel not active.' });
	}

	if (!safeEqHex(sha256Hex(clientToken), entry.clientHash)) {
		return res.status(403).json({ success: false, error: 'Forbidden.' });
	}

	const ifNoneMatch = String(req.get('If-None-Match') || '').replace(/^"|"$/g, '').trim();
	if (ifNoneMatch && ifNoneMatch === entry.etag) {
		res.set('ETag', entry.etag);
		res.set('Cache-Control', 'no-store');
		return res.status(304).end();
	}

	res.set('Content-Type', 'application/octet-stream');
	res.set('ETag', entry.etag);
	res.set('Cache-Control', 'no-store');
	res.send(entry.body);
});

module.exports = router;
