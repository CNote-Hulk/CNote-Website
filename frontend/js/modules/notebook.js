/**
 * My Space notebooks on the website (2026-12-10, Andrei: "să apară și pe site notebook-ul cu
 * consolele la my space").
 *
 * The same notebooks as the app (ui/console/detail/MySpaceNotebook.kt in CNote-Application):
 * every console row of the person's collection on this console page is a notebook. On the shelf
 * you see its leather cover; clicking it opens the notebook: cover, title page (console picture +
 * fun fact), the bundle page (what is packed with it, notes, release / model / storage / colour),
 * then one page per photo of the console and of every piece packed with it.
 *
 * The pictures are Andrei's pixel-art notebook template, the same crops the app uses
 * (/images/notebook/). Read-only, like the rest of My Space: everything user-supplied goes in
 * with textContent / element properties, never markup.
 */
import { I18nModule } from './i18n.js?v=20261210c';

const CSS_HREF = '/css/components/notebook.css?v=20261210';
const STORAGE_NONE = 'Fără HDD'; // ConsoleStorage.NONE in the app, stored as is

const t = (key, fallback) => {
    const value = I18nModule && typeof I18nModule.t === 'function' ? I18nModule.t(key) : null;
    return value && value !== key ? value : fallback;
};

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function ensureCss() {
    if (document.querySelector('link[data-cn-notebook]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = CSS_HREF;
    link.dataset.cnNotebook = '1';
    document.head.appendChild(link);
}

function roman(n) {
    let s = '';
    for (const [v, r] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; }
    return s;
}

const genLine = (c) => (c && c.generation ? `Gen ${roman(Number(c.generation))} · ${c.release}` : 'CNote');
const storageLabel = (v) => (v === STORAGE_NONE ? t('inventory_storage_none', 'No HDD') : v);

function imageUrl(path) {
    if (!path) return null;
    return /^https?:\/\//i.test(path) ? path : '/' + String(path).replace(/^\/+/, '');
}

/** A fun fact from the console's history, as the app picks it: Market Impact (else Launch), the sentence with the most money / big counts. */
function funFact(c) {
    const html = c && c.history;
    if (!html) return null;
    const section = (title) => {
        const i = html.indexOf(`<strong>${title}</strong>`);
        if (i < 0) return null;
        const start = i + title.length + 17;
        let end = html.indexOf('<strong>', start);
        if (end < 0) end = html.length;
        return html.substring(start, end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    };
    const text = section('Market Impact') || section('Launch');
    if (!text) return null;
    const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z‘“"'])/).map(s => s.trim()).filter(s => s.length > 30);
    const score = (s) => {
        const noYears = s.replace(/\b(19|20)\d{2}\b/g, '');
        return (noYears.match(/\d/g) || []).length + (/[$€¥]/.test(s) ? 4 : 0)
            + ((s.match(/\b(million|billion|thousand)\b/gi) || []).length * 2);
    };
    let best = null;
    sentences.forEach(s => { if (!best || score(s) > score(best)) best = s; });
    if (!best) return null;
    return best.length <= 190 ? best : best.slice(0, 186).replace(/\s+\S*$/, '') + '…';
}

// ── Cover ────────────────────────────────────────────────

function coverFace(item, c, index, count) {
    const face = el('div', 'nb-cover');
    face.appendChild(el('div', 'nb-cover__gen', genLine(c).toUpperCase()));
    const mid = el('div', 'nb-cover__mid');
    mid.appendChild(el('div', 'nb-cover__name', item.name));
    mid.appendChild(el('div', 'nb-cover__rule'));
    if (item.model) mid.appendChild(el('div', 'nb-cover__model', item.model.toUpperCase()));
    if (item.edition) mid.appendChild(el('div', 'nb-cover__edition', '★ ' + item.edition));
    face.appendChild(mid);
    face.appendChild(el('div', 'nb-cover__foot', count > 1 ? `${index} / ${count}` : 'CNote'));
    return face;
}

/** Binding + page at the template's proportions. */
function bound(onCover, pageNode) {
    const book = el('div', 'nb-bound' + (onCover ? ' nb-bound--cover' : ''));
    book.appendChild(el('div', 'nb-spine'));
    const holder = el('div', 'nb-page-holder');
    holder.appendChild(pageNode);
    book.appendChild(holder);
    return book;
}

// ── Pages ────────────────────────────────────────────────

function header(page, of, left) {
    const row = el('div', 'nb-head');
    row.appendChild(left);
    row.appendChild(el('span', 'nb-label', `${t('notebook_page', 'Page')} ${page} / ${of}`.toUpperCase()));
    return row;
}

function paper(margin) {
    return el('div', 'nb-paper ' + (margin ? 'nb-paper--margin' : 'nb-paper--plain'));
}

function titlePage(item, page, of, c, fact) {
    const p = paper(false);
    p.appendChild(header(page, of, el('span', 'nb-label', genLine(c).toUpperCase())));
    p.appendChild(el('h3', 'nb-title', item.name));
    if (item.edition) p.appendChild(el('p', 'nb-edition', item.edition));
    const src = imageUrl(c && c.image);
    if (src) {
        const img = el('img', 'nb-console');
        img.src = src;
        img.alt = (c && c.name) || '';
        img.loading = 'lazy';
        p.appendChild(img);
    } else {
        p.appendChild(el('div', 'nb-grow'));
    }
    if (fact) {
        const box = el('div', 'nb-fact');
        const head = el('div', 'nb-fact__head');
        head.appendChild(el('span', 'nb-label', ('★ ' + t('notebook_fun_fact', 'Fun fact')).toUpperCase()));
        head.appendChild(el('span', 'nb-fact__line'));
        box.appendChild(head);
        box.appendChild(el('p', 'nb-fact__text', fact));
        p.appendChild(box);
    }
    return p;
}

function bundlePage(item, page, of, c, bundle) {
    const p = paper(true);
    p.appendChild(header(page, of, el('span', 'nb-badge', 'CN')));
    p.appendChild(el('h3', 'nb-title', t('notebook_bundle', 'The bundle')));
    p.appendChild(el('div', 'nb-goldrule'));
    const list = el('div', 'nb-list');
    list.appendChild(el('p', 'nb-body', '• ' + item.name + (item.model ? ` (${item.model})` : '')));
    if (!bundle.length) list.appendChild(el('p', 'nb-body nb-body--soft', t('notebook_bundle_empty', 'Just the console.')));
    bundle.forEach(b => {
        const detail = [b.model && !b.name.includes(b.model) ? b.model : null,
                        b.storage ? storageLabel(b.storage) : null, b.color].filter(Boolean).join(' · ');
        list.appendChild(el('p', 'nb-body nb-body--soft',
            `• ${b.quantity > 1 ? b.quantity + ' × ' : ''}${b.name}${detail ? ' · ' + detail : ''}`));
    });
    if (item.notes) list.appendChild(el('p', 'nb-body nb-body--soft nb-body--notes', item.notes));
    p.appendChild(list);
    const stats = [
        c && c.release ? [String(c.release), t('notebook_released', 'Released')] : null,
        item.model ? [item.model, t('notebook_model', 'Model')] : null,
        item.storage ? [storageLabel(item.storage), t('notebook_storage', 'Storage')] : null,
        item.color ? [item.color, t('notebook_color', 'Colour')] : null,
    ].filter(Boolean).slice(-3);
    const row = el('div', 'nb-stats');
    stats.forEach(([v, l]) => {
        const col = el('div', 'nb-stat');
        col.appendChild(el('div', 'nb-stat__v', v));
        col.appendChild(el('div', 'nb-label nb-label--small', l.toUpperCase()));
        row.appendChild(col);
    });
    p.appendChild(row);
    return p;
}

function photoPage(page, of, ph) {
    const p = paper(true);
    p.appendChild(header(page, of, el('span', 'nb-label', `${t('notebook_photo', 'Photo')} ${ph.n} / ${ph.of}`.toUpperCase())));
    p.appendChild(el('h3', 'nb-title nb-title--small', ph.title));
    const print = el('div', 'nb-print');
    const img = el('img');
    img.src = ph.url;
    img.alt = '';
    img.loading = 'lazy';
    print.appendChild(img);
    p.appendChild(print);
    return p;
}

// ── The open notebook ────────────────────────────────────

function openNotebook(item, index, count, c, bundle) {
    const pages = [{ kind: 'cover' }, { kind: 'title' }, { kind: 'bundle' }];
    [item, ...bundle].forEach(piece => (piece.photos || []).forEach((ph, i) => {
        if (ph && ph.url) pages.push({ kind: 'photo', url: ph.url, n: i + 1, of: piece.photos.length, title: piece.name });
    }));
    const fact = funFact(c);
    const of = pages.length - 1;
    let current = 0;

    const overlay = el('div', 'nb-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', item.name);
    const box = el('div', 'nb-dialog');
    const top = el('div', 'nb-dialog__top');
    const counter = el('span', 'nb-label nb-label--light');
    const close = el('button', 'nb-close', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', t('notebook_close', 'Close'));
    top.appendChild(counter);
    top.appendChild(close);
    const stage = el('div', 'nb-stage');
    const nav = el('div', 'nb-nav');
    const prev = el('button', 'nb-nav__btn', '‹');
    const next = el('button', 'nb-nav__btn', '›');
    prev.type = next.type = 'button';
    nav.appendChild(prev);
    nav.appendChild(next);
    box.appendChild(top);
    box.appendChild(stage);
    box.appendChild(nav);
    overlay.appendChild(box);

    const build = (i) => {
        const pg = pages[i];
        if (pg.kind === 'cover') return coverFace(item, c, index, count);
        if (pg.kind === 'title') return titlePage(item, i, of, c, fact);
        if (pg.kind === 'bundle') return bundlePage(item, i, of, c, bundle);
        return photoPage(i, of, pg);
    };

    const show = (i, dir) => {
        current = Math.max(0, Math.min(pages.length - 1, i));
        const book = bound(current === 0, build(current));
        if (dir) book.classList.add(dir > 0 ? 'nb-turn-next' : 'nb-turn-prev');
        stage.replaceChildren(book);
        counter.textContent = current === 0 ? '' : `${current} / ${of}`;
        prev.disabled = current === 0;
        next.disabled = current === pages.length - 1;
    };
    const go = (d) => { if (pages[current + d]) show(current + d, d); };

    const onKey = (e) => {
        if (e.key === 'Escape') done();
        else if (e.key === 'ArrowRight') go(1);
        else if (e.key === 'ArrowLeft') go(-1);
    };
    const done = () => {
        document.removeEventListener('keydown', onKey);
        document.body.style.overflow = '';
        overlay.remove();
    };
    close.addEventListener('click', done);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) done(); });
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    // A click on the page itself turns it: right half forward, left half back.
    stage.addEventListener('click', (e) => {
        const r = stage.getBoundingClientRect();
        go(e.clientX - r.left > r.width / 2 ? 1 : -1);
    });
    let x0 = null;
    stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0;
        x0 = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    });
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    document.body.appendChild(overlay);
    show(0, 0);
    close.focus();
}

// ── Shelf ────────────────────────────────────────────────

/**
 * The shelf block for My Space: covers of the notebooks of console `consoleId` in `items` (the
 * person's whole collection), or the "not in the collection" line. `own` picks the wording.
 */
export function notebookShelf(items, consoleId, consoleInfo, own) {
    ensureCss();
    const block = el('div', 'myspace-block');
    block.appendChild(el('h3', 'myspace-subtitle', t('my_space_notebooks_title', 'MY NOTEBOOKS')));
    const all = Array.isArray(items) ? items : [];
    const notebooks = all.filter(i => i.category === 'consola' && i.console_id === consoleId);
    if (!notebooks.length) {
        block.appendChild(el('p', 'myspace-note', own
            ? t('my_space_no_notebooks', 'Not in your collection yet. Add it in Personal → Collection.')
            : t('my_space_no_notebooks_other', 'Not in their collection.')));
        return block;
    }
    const shelf = el('div', 'nb-shelf');
    notebooks.forEach((item, i) => {
        const btn = el('button', 'nb-shelf__item');
        btn.type = 'button';
        btn.setAttribute('aria-label', item.name);
        btn.appendChild(bound(true, coverFace(item, consoleInfo, i + 1, notebooks.length)));
        btn.addEventListener('click', () => openNotebook(item, i + 1, notebooks.length, consoleInfo,
            all.filter(b => b.attached_to === item.id)));
        shelf.appendChild(btn);
    });
    block.appendChild(shelf);
    return block;
}
