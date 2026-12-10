/* ─────────────────────────────────────────
   Cover tint (2026-12-10) — the banner above the avatar (.up-cover on user-profile.html) takes
   its colours from the profile background (game artwork): a 135° gradient through the
   picture's main colours (paletteFromPixels). No background,
   a picture that will not load, or one that is almost colourless → the banner keeps the
   default gradient from user-profile.css.

   Reads pixels from a small IGDB size (images.igdb.com sends
   Access-Control-Allow-Origin: *), so the canvas is not tainted.
   ───────────────────────────────────────── */

// The picture is shrunk to SAMPLE_W px wide, keeping its shape. Smaller samples average the
// colours into beige (tested on Zelda BOTW: 48 px → tan, 96 px → the gold of the picture).
const SAMPLE_W = 96;
const K = 6; // colour groups

/** A small, whole-picture size of the same IGDB image: t_1080p → t_screenshot_med (569 × 320). */
function sampleUrl(url) {
    return /^https:\/\/images\.igdb\.com\//.test(url) ? url.replace(/\/t_[a-z0-9_]+\//, '/t_screenshot_med/') : url;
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
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const css = (c) => `rgb(${c.map(Math.round).join(', ')})`;

/**
 * (2026-12-10, Andrei: "în culorile fundalului, de ex albastru, galben, alb") The picture's own
 * main colours, not a dark → light ramp: the pixels are grouped (k-means, K groups), the groups
 * that cover a fair part of the picture are ranked by size × colourfulness (near-black ones
 * weigh less), and up to three clearly different ones are kept, dark to light. Zelda BOTW →
 * sky blue, gold, cream. null when the picture has fewer than two usable colours.
 */
export function paletteFromPixels(data) {
    const px = [];
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        px.push([data[i], data[i + 1], data[i + 2]]);
    }
    if (px.length < 32) return null;
    const sorted = [...px].sort((a, b) => lum(a) - lum(b));
    let cent = Array.from({ length: K }, (_, i) => sorted[Math.floor((i + 0.5) * sorted.length / K)].slice());
    let groups = [];
    for (let it = 0; it < 10; it++) {
        groups = cent.map(() => []);
        for (const p of px) {
            let best = 0;
            for (let k = 1; k < K; k++) if (dist(p, cent[k]) < dist(p, cent[best])) best = k;
            groups[best].push(p);
        }
        cent = groups.map((g, k) => g.length
            ? [0, 1, 2].map(i => g.reduce((s, p) => s + p[i], 0) / g.length) : cent[k]);
    }
    const clusters = cent.map((c, k) => {
        const share = groups[k].length / px.length;
        return { c, share, score: share * (0.1 + 2 * sat(c)) * (lum(c) < 40 ? 0.4 : 1) };
    }).filter(d => d.share >= 0.06).sort((a, b) => b.score - a.score);
    const pick = [];
    for (const d of clusters) {
        if (pick.every(p => dist(p.c, d.c) > 60)) pick.push(d);
        if (pick.length === 3) break;
    }
    if (pick.length < 2) return null;
    return pick.sort((a, b) => lum(a.c) - lum(b.c)).map(d => d.c);
}

/** Tints `el` (the cover) from background `bg` ({ url }); restores the default when bg is empty. */
export async function tintCover(el, bg) {
    if (!el) return;
    el.style.background = '';
    if (!bg || !bg.url) return;
    try {
        const img = await loadImage(sampleUrl(bg.url));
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
