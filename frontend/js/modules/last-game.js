/* ─────────────────────────────────────────
   Last game played (2026-12-10) — the pill under the level badge on profil.html and
   user-profile.html. Comes from GET /api/users/:username → user.last_game (backend
   routes/users.js): the newest game CNote started on one of the user's linked PS2s
   (CNote Games writes it to the memory card, CNote Link reports it — routes/devices.js).
   null (nothing played, or stats hidden) leaves the pill hidden.
   ───────────────────────────────────────── */
import { I18nModule } from './i18n.js?v=20261210c';

const t = (key) => I18nModule.t(key);

function consoleLabel(c) {
    if (!c) return '';
    const platform = !c.platform || c.platform.toLowerCase() === 'ps2' ? 'PS2' : c.platform;
    const model = c.name || c.model || '';
    return model ? `${platform} ${model}` : platform;
}

/** Fills `el` (a .profile-level-badge span) with the user's last game, or hides it. */
export function renderLastGame(el, lastGame) {
    if (!el) return;
    if (!lastGame || !(lastGame.title || lastGame.serial)) {
        el.hidden = true;
        return;
    }
    const parts = [lastGame.title || lastGame.serial, consoleLabel(lastGame.console)];
    if (lastGame.played_at) {
        parts.push(new Date(lastGame.played_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }));
    }
    el.textContent = `🕹️ ${t('up_last_played')}: ${parts.filter(Boolean).join(' · ')}`;
    el.title = lastGame.serial || '';
    el.hidden = false;
}
