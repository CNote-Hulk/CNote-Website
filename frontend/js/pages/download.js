/**
 * Download page (/download, 2026-12-16) — the current CNote OS release for the PS2.
 * /api/downloads/cnote returns latest.json from the R2 bucket cnote-mods (see backend/routes/downloads.js).
 */
import { I18nModule } from '../modules/i18n.js?v=20261216b';
import { API_BASE_URL } from '../config.js';

function formatSize(bytes) {
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

async function load() {
    const status = document.getElementById('download-status');
    try {
        const res = await fetch(`${API_BASE_URL}/downloads/cnote`);
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || res.status);
        const r = data.release;

        document.getElementById('download-name').textContent = r.file;
        document.getElementById('download-meta').textContent =
            `${I18nModule.t('download_version')} ${r.version} · ${formatSize(r.size)} · ${r.date}`;
        document.getElementById('download-md5').textContent = r.md5;
        document.getElementById('download-sha256').textContent = r.sha256;
        const btn = document.getElementById('download-btn');
        btn.href = r.url;
        btn.setAttribute('download', r.file);

        status.hidden = true;
        document.getElementById('download-body').hidden = false;
    } catch (err) {
        console.error('[download]', err);
        status.textContent = I18nModule.t('download_unavailable');
    }
}

load();
