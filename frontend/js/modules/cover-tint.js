/* ─────────────────────────────────────────
   Cover tint (2026-12-10) — the banner above the avatar (.up-cover on user-profile.html) takes
   its colours from the profile background (game artwork): a 135° gradient through the
   picture's main colours (paletteFromPixels). No background,
   a picture that will not load, or one that is almost colourless → the banner keeps the
   default gradient from user-profile.css.

   Reads pixels from the background picture itself (images.igdb.com sends
   Access-Control-Allow-Origin: *), so the canvas is not tainted.
   ───────────────────────────────────────── */

import { API_BASE_URL } from '../config.js';

// The picture is shrunk to SAMPLE_W px wide, keeping its shape. Smaller samples average the
// colours into beige (tested on Zelda BOTW: 48 px → tan, 96 px → the gold of the picture).
const SAMPLE_W = 96;

/**
 * Where the pixels can be read from. IGDB sends Access-Control-Allow-Origin: *, so its picture
 * is read as is (already in the cache). TheGamesDB sends no CORS header - its canvas would be
 * tainted - so its small size comes through our own API (routes/profileBackground.js).
 */
function readableUrl(bg) {
    if (/^tgdb:/.test(bg.imageId || '') || /^https:\/\/cdn\.thegamesdb\.net\//.test(bg.url || '')) {
        return bg.imageId ? `${API_BASE_URL}/profile-background/thumb?id=${encodeURIComponent(bg.imageId)}` : null;
    }
    return bg.url;
}

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
    });
}

const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
const css = (c) => `rgb(${c.map(Math.round).join(', ')})`;

/** Hue 0-360 of an RGB colour. */
function hue([r, g, b]) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
}
const avg = (list) => [0, 1, 2].map(i => list.reduce((s, p) => s + p[i], 0) / list.length);

/**
 * (2026-12-10, Andrei: "în culorile fundalului, de ex albastru, galben, alb"; then, on a Stardew
 * Valley background that came out only orange: "ar putea să ia și verde") The picture's own
 * colours, grouped by HUE, not by RGB distance: by RGB, a big orange area split into several
 * oranges and pushed the green out. Colourful pixels go into 12 hue slices of 30°; slices with at
 * least 3 % of the picture count, the biggest first, skipping a slice next to one already taken
 * (orange-red beside orange is one colour) and near-black averages; up to three, each the average
 * of its more saturated half. A light (near-white) part of ≥ 3 % is added as the last stop.
 * Sorted dark → light. Stardew → green, orange; Zelda BOTW → blue, gold, cream.
 * null when fewer than two colours come out (a grey picture keeps the default banner).
 */
export function paletteFromPixels(data) {
    const slices = Array.from({ length: 12 }, () => []);
    const light = [];
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        n++;
        const p = [data[i], data[i + 1], data[i + 2]];
        if (sat(p) < 0.2 || Math.max(...p) < 40) {
            if (lum(p) > 200) light.push(p);
            continue;
        }
        slices[Math.floor(hue(p) / 30) % 12].push(p);
    }
    if (n < 32) return null;
    const cand = [];
    slices.forEach((list, i) => {
        if (list.length / n < 0.03) return;
        const vivid = [...list].sort((a, b) => sat(b) - sat(a)).slice(0, Math.max(1, list.length >> 1));
        const c = avg(vivid);
        if (lum(c) < 45) return;
        cand.push({ i, share: list.length / n, c });
    });
    cand.sort((a, b) => b.share - a.share);
    const pick = [];
    for (const d of cand) {
        if (pick.every(p => { const g = Math.abs(p.i - d.i); return Math.min(g, 12 - g) >= 2; })) pick.push(d);
        if (pick.length === 3) break;
    }
    const out = pick.map(d => d.c);
    if (light.length / n >= 0.03) out.push(avg(light));
    if (out.length < 2) return null;
    return out.sort((a, b) => lum(a) - lum(b));
}

/** Tints `el` (the cover) from background `bg` ({ url }); restores the default when bg is empty. */
export async function tintCover(el, bg) {
    if (!el) return;
    el.style.background = '';
    if (!bg || !bg.url) return;
    try {
        const src = readableUrl(bg);
        if (!src) return;
        const img = await loadImage(src);;
        const canvas = document.createElement('canvas');
        const h = Math.max(8, Math.round(SAMPLE_W * img.naturalHeight / Math.max(1, img.naturalWidth)));
        canvas.width = SAMPLE_W;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, SAMPLE_W, h);
        const stops = paletteFromPixels(ctx.getImageData(0, 0, SAMPLE_W, h).data);
        if (!stops) return;
        el.style.background = `linear-gradient(135deg, ${stops.map(css).join(', ')})`;
    } catch {
        /* CORS / network: the default gradient stays */
    }
}
