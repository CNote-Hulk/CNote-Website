/* ─────────────────────────────────────────
   Last game played (2026-12-10) — a card inside the profile card on profil.html and
   user-profile.html: the game's box art, "Last played", the title, the console and the date.
   Comes from GET /api/users/:username → user.last_game (backend routes/users.js): the newest
   game CNote started on one of the user's linked PS2s (CNote Games writes it to the memory
   card, CNote Link reports it — routes/devices.js); cover_url / catalogue_title are the games
   catalogue's match for its title. null (nothing played, or stats hidden) hides the card.
   Everything goes in with textContent / properties: the title comes from a file name.
   ───────────────────────────────────────── */
import { I18nModule } from './i18n.js?v=20261210c';

const t = (key) => I18nModule.t(key);

function ensureCss() {
    if (document.querySelector('link[data-cn-last-game]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/css/components/last-game.css?v=20261210';
    link.dataset.cnLastGame = '1';
    document.head.appendChild(link);
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function consoleLabel(c) {
    if (!c) return '';
    const platform = !c.platform || c.platform.toLowerCase() === 'ps2' ? 'PS2' : c.platform;
    const model = c.name || c.model || '';
    return model ? `${platform} ${model}` : platform;
}

/** Fills `el` (the .last-game-card container) with the user's last game, or hides it. */
export function renderLastGame(box, lastGame) {
    if (!box) return;
    if (!lastGame || !(lastGame.title || lastGame.serial)) {
        box.hidden = true;
        return;
    }
    ensureCss();
    box.className = 'last-game-card';
    const cover = el('div', 'last-game-card__cover');
    if (lastGame.cover_url) {
        const img = document.createElement('img');
        img.src = lastGame.cover_url;
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => { img.remove(); cover.textContent = '🕹️'; };
        cover.appendChild(img);
    } else {
        cover.textContent = '🕹️';
    }
    const text = el('div', 'last-game-card__text');
    text.appendChild(el('span', 'last-game-card__label', t('up_last_played')));
    text.appendChild(el('span', 'last-game-card__title', lastGame.catalogue_title || lastGame.title || lastGame.serial));
    const meta = [consoleLabel(lastGame.console)];
    if (lastGame.played_at) {
        meta.push(new Date(lastGame.played_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }));
    }
    text.appendChild(el('span', 'last-game-card__meta', meta.filter(Boolean).join(' · ')));
    box.replaceChildren(cover, text);
    box.title = [lastGame.title, lastGame.serial].filter(Boolean).join(' — ');
    box.hidden = false;
}
