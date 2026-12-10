/* ─────────────────────────────────────────
   Cover tint (2026-12-10) — the banner above the avatar (.up-cover on user-profile.html) takes
   its colours from the profile background (game artwork): the same 135° four-stop gradient
   as the default, built from the picture's own dark / middle / light tones. No background,
   a picture that will not load, or one that is almost colourless → the banner keeps the
   default gradient from user-profile.css.

   Reads pixels from a small IGDB thumbnail (images.igdb.com sends
   Access-Control-Allow-Origin: *), so the canvas is not tainted.
   ───────────────────────────────────────── */

const SAMPLE = 32; // the picture is shrunk to SAMPLE × SAMPLE before reading it

/** The smallest IGDB size of the same picture: t_1080p → t_thumb (90 × 90). */
function thumbUrl(url) {
    return /^https:\/\/images\.igdb\.com\//.test(url) ? url.replace(/\/t_[a-z0-9_]+\//, '/t_thumb/') : url;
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
const avg = (px) => px.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map(v => Math.round(v / px.length));
const mix = (c, t, k) => c.map((v, i) => Math.round(v + (t[i] - v) * k));
const css = (c) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

/** Four stops (dark → light) from the picture, or null when it has no usable colour. */
export function paletteFromPixels(data) {
    const px = [];
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        px.push([data[i], data[i + 1], data[i + 2]]);
    }
    if (px.length < 16) return null;
    px.sort((a, b) => lum(a) - lum(b));
    const band = (from, to) => px.slice(Math.floor(px.length * from), Math.max(Math.floor(px.length * from) + 1, Math.floor(px.length * to)));
    // the middle tones carry the picture's colour: of those, the more saturated half
    const mids = band(0.35, 0.8).sort((a, b) => sat(b) - sat(a));
    const vivid = avg(mids.slice(0, Math.max(1, mids.length >> 1)));
    if (sat(vivid) < 0.12) return null; // grey artwork: the default looks better
    const dark = mix(avg(band(0.05, 0.25)), [0, 0, 0], 0.55);   // deep shade, like #1a120a
    const light = mix(avg(band(0.8, 0.98)), [255, 255, 255], 0.25);
    return [dark, mix(dark, vivid, 0.75), vivid, light];
}

/** Tints `el` (the cover) from background `bg` ({ url }); restores the default when bg is empty. */
export async function tintCover(el, bg) {
    if (!el) return;
    el.style.background = '';
    if (!bg || !bg.url) return;
    try {
        const img = await loadImage(thumbUrl(bg.url));
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SAMPLE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        const stops = paletteFromPixels(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
        if (!stops) return;
        el.style.background = `linear-gradient(135deg, ${css(stops[0])} 0%, ${css(stops[1])} 35%, ${css(stops[2])} 68%, ${css(stops[3])} 100%)`;
    } catch {
        /* CORS / network: the default gradient stays */
    }
}
