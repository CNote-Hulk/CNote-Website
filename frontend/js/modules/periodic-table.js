// Floating periodic table for the chemistry and materials-science courses.
// An edge tab (draggable up/down, position remembered) opens a bottom sheet with the
// table; tapping an element shows its atomic mass = molar mass in g/mol.
import { I18nModule } from './i18n.js?v=20261227b';
import { ELEMENTS } from '../data/periodic-elements.js?v=20261227';

const COURSES = ['chimie-generala', 'stiinta-materialelor'];
const POS_KEY = 'cnote-ptw-top';
const CATS = ['alkali', 'alkaline', 'transition', 'post', 'metalloid', 'nonmetal', 'halogen', 'noble', 'lanthanide', 'actinide'];
// The Facultate courses are Romanian-only, so the table is always Romanian.
const t = k => I18nModule.tIn('ro', k);

let tab = null;
let sheet = null;
let selectedZ = 26;

export function isPeriodicCourse(slug) {
    return COURSES.includes(slug);
}

function elName(e) {
    return e.ro;
}

function fmtMass(e) {
    const txt = e.massText.replace('.', ',');
    return e.radioactive ? `[${txt}]` : txt;
}

function ensureCss() {
    if (document.getElementById('ptw-css')) return;
    const link = document.createElement('link');
    link.id = 'ptw-css';
    link.rel = 'stylesheet';
    link.href = new URL('../../css/components/periodic-table.css?v=20261228', import.meta.url).href;
    document.head.appendChild(link);
}

function buildGrid() {
    const grid = document.createElement('div');
    grid.className = 'ptw-grid';
    const cell = e => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ptw-el';
        b.dataset.z = e.z;
        b.dataset.cat = e.category;
        b.style.gridRow = e.row;
        b.style.gridColumn = e.col;
        b.innerHTML = `<span class="ptw-el__z">${e.z}</span><span class="ptw-el__s">${e.symbol}</span><span class="ptw-el__m">${fmtMass(e)}</span>`;
        b.addEventListener('click', () => select(e.z));
        return b;
    };
    ELEMENTS.forEach(e => grid.appendChild(cell(e)));
    const gap = document.createElement('div');
    gap.className = 'ptw-gap';
    gap.style.gridRow = 8;
    grid.appendChild(gap);
    return grid;
}

function select(z) {
    selectedZ = z;
    const e = ELEMENTS[z - 1];
    sheet.querySelectorAll('.ptw-el').forEach(b => b.classList.toggle('is-selected', Number(b.dataset.z) === z));
    const d = sheet.querySelector('.ptw-detail');
    d.innerHTML = '';
    const sym = document.createElement('div');
    sym.className = 'ptw-detail__sym';
    sym.append(e.symbol);
    const small = document.createElement('small');
    small.textContent = `${t('periodic_number')} ${e.z}`;
    sym.appendChild(small);
    const info = document.createElement('div');
    const name = document.createElement('p'); name.className = 'ptw-detail__name'; name.textContent = elName(e);
    const cat = document.createElement('p'); cat.className = 'ptw-detail__cat';
    cat.textContent = `${t('periodic_cat_' + e.category)} · ${t('periodic_period')} ${e.row > 8 ? (e.row === 9 ? 6 : 7) : e.row}`;
    const mass = document.createElement('p'); mass.className = 'ptw-detail__mass';
    mass.textContent = `M = ${fmtMass(e)} g/mol`;
    const note = document.createElement('p'); note.className = 'ptw-detail__note';
    note.textContent = e.radioactive ? t('periodic_note_radioactive') : t('periodic_note_mass');
    info.append(name, cat, mass, note);
    d.append(sym, info);
}

function applySearch(q) {
    q = q.trim().toLowerCase();
    sheet.querySelectorAll('.ptw-el').forEach(b => {
        const e = ELEMENTS[b.dataset.z - 1];
        const hit = !q || e.symbol.toLowerCase() === q || e.ro.toLowerCase().includes(q) || e.en.toLowerCase().includes(q) || String(e.z) === q;
        b.classList.toggle('is-dim', !hit);
    });
    const first = q && ELEMENTS.find(e => e.symbol.toLowerCase() === q || e.ro.toLowerCase().startsWith(q) || e.en.toLowerCase().startsWith(q) || String(e.z) === q);
    if (first) select(first.z);
}

function renderStatic() {
    sheet.querySelector('.ptw-title').textContent = t('periodic_title');
    sheet.querySelector('.ptw-hint').textContent = t('periodic_hint');
    sheet.querySelector('.ptw-search').placeholder = t('periodic_search');
    sheet.querySelector('.ptw-close').textContent = t('periodic_close');
    sheet.querySelector('.ptw-legend').innerHTML = CATS.map(c => `<span><i class="ptw-el" data-cat="${c}"></i>${t('periodic_cat_' + c)}</span>`).join('');
    tab.setAttribute('aria-label', t('periodic_btn'));
    tab.querySelector('.ptw-tab__lbl').textContent = t('periodic_tab');
}

function setOpen(open) {
    sheet.classList.toggle('is-open', open);
    sheet.setAttribute('aria-hidden', String(!open));
    tab.hidden = open;
    if (open) select(selectedZ);
}

function clampTop(y) {
    return Math.max(70, Math.min(window.innerHeight - tab.offsetHeight - 10, y));
}

function setupDrag() {
    const saved = parseFloat(localStorage.getItem(POS_KEY));
    tab.style.top = clampTop(Number.isFinite(saved) ? saved : window.innerHeight * 0.45) + 'px';
    let startY = 0, startTop = 0, moved = false, dragging = false;
    tab.addEventListener('pointerdown', ev => {
        dragging = true; moved = false; startY = ev.clientY; startTop = tab.offsetTop;
        tab.setPointerCapture(ev.pointerId);
    });
    tab.addEventListener('pointermove', ev => {
        if (!dragging) return;
        const dy = ev.clientY - startY;
        if (Math.abs(dy) > 6) moved = true;
        if (moved) tab.style.top = clampTop(startTop + dy) + 'px';
    });
    const end = () => {
        if (!dragging) return;
        dragging = false;
        if (moved) localStorage.setItem(POS_KEY, String(tab.offsetTop));
        else setOpen(true);
    };
    tab.addEventListener('pointerup', end);
    tab.addEventListener('pointercancel', () => { dragging = false; });
    tab.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setOpen(true); } });
    window.addEventListener('resize', () => { tab.style.top = clampTop(tab.offsetTop) + 'px'; });
}

export function initPeriodicTable() {
    if (tab) return;
    ensureCss();

    tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'ptw-tab';
    tab.innerHTML = '<svg class="ptw-tab__ico" viewBox="0 0 24 12" width="26" height="13" fill="currentColor" aria-hidden="true"><rect x="0" y="0" width="2.4" height="2.4" rx=".5"/><rect x="21" y="0" width="2.4" height="2.4" rx=".5"/><rect x="0" y="3" width="2.4" height="2.4" rx=".5"/><rect x="3" y="3" width="2.4" height="2.4" rx=".5"/><rect x="18" y="3" width="2.4" height="2.4" rx=".5"/><rect x="21" y="3" width="2.4" height="2.4" rx=".5"/><rect x="0" y="6" width="2.4" height="2.4" rx=".5"/><rect x="3" y="6" width="2.4" height="2.4" rx=".5"/><rect x="9" y="6" width="2.4" height="2.4" rx=".5"/><rect x="12" y="6" width="2.4" height="2.4" rx=".5"/><rect x="15" y="6" width="2.4" height="2.4" rx=".5"/><rect x="18" y="6" width="2.4" height="2.4" rx=".5"/><rect x="21" y="6" width="2.4" height="2.4" rx=".5"/><rect x="0" y="9" width="2.4" height="2.4" rx=".5"/><rect x="3" y="9" width="2.4" height="2.4" rx=".5"/><rect x="9" y="9" width="2.4" height="2.4" rx=".5"/><rect x="12" y="9" width="2.4" height="2.4" rx=".5"/><rect x="15" y="9" width="2.4" height="2.4" rx=".5"/><rect x="18" y="9" width="2.4" height="2.4" rx=".5"/><rect x="21" y="9" width="2.4" height="2.4" rx=".5"/></svg><span class="ptw-tab__lbl"></span>';

    sheet = document.createElement('section');
    sheet.className = 'ptw-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-hidden', 'true');
    sheet.innerHTML = `
        <div class="ptw-head">
            <h2 class="ptw-title"></h2>
            <input class="ptw-search" type="search" autocomplete="off">
            <button type="button" class="ptw-close"></button>
            <p class="ptw-hint"></p>
        </div>
        <div class="ptw-body"><div class="ptw-detail"></div><div class="ptw-legend"></div></div>`;
    const body = sheet.querySelector('.ptw-body');
    body.insertBefore(buildGrid(), body.querySelector('.ptw-legend'));
    sheet.querySelector('.ptw-close').addEventListener('click', () => setOpen(false));
    sheet.querySelector('.ptw-search').addEventListener('input', ev => applySearch(ev.target.value));
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && sheet.classList.contains('is-open')) setOpen(false); });

    document.body.append(tab, sheet);
    setupDrag();
    renderStatic();
    select(selectedZ);
    window.addEventListener('cn:language-changed', () => { renderStatic(); select(selectedZ); sheet.querySelectorAll('.ptw-el__m').forEach(m => { const b = m.closest('.ptw-el'); if (b) m.textContent = fmtMass(ELEMENTS[b.dataset.z - 1]); }); });
}
