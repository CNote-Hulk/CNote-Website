/* ─────────────────────────────────────────
   FILE: downloads.js
   DESCRIPTION: /api/downloads — what the /download page offers.
   (2026-12-16) The files live in the R2 bucket `cnote-mods` (Andrei's
   personal Cloudflare account, public r2.dev); each product has a
   latest.json there, written by the release script in
   CNote-PS2-ModdingTool (Scripts/publish_release.py). Read server-side
   so the page needs no CORS on the bucket, cached for 5 minutes.
   ───────────────────────────────────────── */
const express = require('express');

const router = express.Router();

const MODS_PUBLIC_URL = process.env.MODS_PUBLIC_URL || 'https://pub-8748c0218fe2432ab13e493e7ba59bf7.r2.dev';
const PRODUCTS = { cnote: 'cnote/latest.json' };
const TTL_MS = 5 * 60 * 1000;
const cache = new Map();

async function latest(product) {
	const hit = cache.get(product);
	if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
	const res = await fetch(`${MODS_PUBLIC_URL}/${PRODUCTS[product]}`, { headers: { 'User-Agent': 'consolenotebook-site' } });
	if (!res.ok) throw new Error(`latest.json: HTTP ${res.status}`);
	const raw = await res.json();
	// Only the fields the page shows, and only a download link on the mods bucket.
	const data = {
		version: String(raw.version || ''),
		file: String(raw.file || ''),
		url: String(raw.url || ''),
		size: Number(raw.size) || 0,
		md5: String(raw.md5 || ''),
		sha256: String(raw.sha256 || ''),
		date: String(raw.date || ''),
	};
	if (!data.url.startsWith(`${MODS_PUBLIC_URL}/`)) throw new Error('latest.json: unexpected url');
	cache.set(product, { at: Date.now(), data });
	return data;
}

// GET /api/downloads/:product — public.
router.get('/:product', async (req, res) => {
	const product = String(req.params.product || '');
	if (!PRODUCTS[product]) return res.status(404).json({ success: false, error: 'Unknown download.' });
	try {
		res.json({ success: true, release: await latest(product) });
	} catch (err) {
		console.error('[downloads]', err.message);
		res.status(503).json({ success: false, error: 'Download unavailable right now.' });
	}
});

module.exports = router;
