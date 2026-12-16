/**
 * Progress panel statistics (home.html, panel #progress) — what used to be the statistics page.
 * (2026-12-14: statistici.html was folded into Progress; same data, same endpoints.)
 *
 * Loaded by home.html next to home.js. It does nothing until the Progress panel is opened, and then
 * fetches in small waves: every request holds a database connection of its own and the pool is small.
 * home.js owns the level card and the Top contributors / Quick start blocks of the same panel.
 */
import { AuthModule } from './auth.js?v=20261005';
import { AchievementsModule } from './achievements.js';
import { I18nModule } from './i18n.js?v=20261216b';
import { shareOrCopy } from '../utils/share.js';
import { certT, certName } from './cert-i18n.js?v=20261216b';

// Labels of the learning cards (set here, in the six site languages, because the shared i18n keys of the old page
// named other things: "Quizzes Completed" for an average score, "Courses Completed" for courses in progress...).
const CARD_TEXT = {
    en: { quiz: 'Avg Quiz Score', inProgress: 'Courses In Progress', week: 'This Week', done: 'Courses Completed' },
    ro: { quiz: 'Scor mediu la quiz-uri', inProgress: 'Cursuri în desfășurare', week: 'Săptămâna asta', done: 'Cursuri terminate' },
    de: { quiz: 'Ø Quiz-Ergebnis', inProgress: 'Laufende Kurse', week: 'Diese Woche', done: 'Abgeschlossene Kurse' },
    es: { quiz: 'Puntuación media de quiz', inProgress: 'Cursos en curso', week: 'Esta semana', done: 'Cursos terminados' },
    fr: { quiz: 'Score moyen aux quiz', inProgress: 'Cours en cours', week: 'Cette semaine', done: 'Cours terminés' },
    it: { quiz: 'Punteggio medio dei quiz', inProgress: 'Corsi in corso', week: 'Questa settimana', done: 'Corsi completati' },
};

const state = { total: 0, certificates: [], courses: [] };
const $ = (id) => document.getElementById(id);
const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
const lang = () => localStorage.getItem('cnote_lang') || 'en';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function authHeaders() {
    const token = localStorage.getItem('cn_token');
    return token ? { Authorization: 'Bearer ' + token } : {};
}
async function getJson(url) {
    try {
        const r = await fetch(url, { headers: authHeaders(), credentials: 'include' });
        return r.ok ? await r.json() : null;
    } catch { return null; }
}

function applyTexts() {
    const L = lang();
    const T = CARD_TEXT[L] || CARD_TEXT.en;
    document.querySelectorAll('[data-sd-sec]').forEach((el) => { el.textContent = certT('sec_' + el.dataset.sdSec, L); });
    // Labels shared with the site's other pages carry a leading emoji; the cards here have their own icon
    document.querySelectorAll('[data-ps-t]').forEach((el) => {
        el.textContent = String(I18nModule.t(el.dataset.psT) || el.textContent).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '');
    });
    setText('ps-quiz-label', T.quiz);
    setText('ps-inprog-label', T.inProgress);
    setText('ps-week-label', T.week);
    setText('ps-done-label', T.done);
    setText('ps-certs-title', certT('cert_profile_title', L));
    if (state.total > 0) setText('ps-total-sub', certT('prog_of', L, { n: state.total }));
    renderCourses();
    renderCerts();
}
window.addEventListener('cn:language-changed', applyTexts);

// ── Lessons ──────────────────────────────────────────────────────────────────
function setRing(pct) {
    const arc = $('ps-total-arc');
    if (arc) {
        const C = 2 * Math.PI * 42;
        arc.style.strokeDasharray = C;
        setTimeout(() => { arc.style.strokeDashoffset = C * (1 - pct / 100); }, 80);
    }
    setText('ps-total-pct', pct + '%');
    const fill = $('ps-total-fill');
    if (fill) setTimeout(() => { fill.style.width = pct + '%'; }, 80);
}

function renderCourses() {
    const box = $('ps-courses');
    if (!box) return;
    const L = lang();
    box.innerHTML = state.courses.map((c) => {
        const pct = c.total > 0 ? Math.round((c.done / c.total) * 100) : 0;
        const href = (!c.complete && c.lastId) ? `lesson.html?id=${c.lastId}&slug=${c.slug}` : `course.html?slug=${c.slug}`;
        const label = c.complete ? '✓ ' + certT('prog_review', L) : c.done > 0 ? '▶ ' + certT('prog_continue', L) : '▶ ' + certT('prog_start', L);
        return `<div class="ps-course">
            <div class="ps-course__body">
                <strong class="ps-course__title">${esc(c.title)}</strong>
                <div class="progress-bar"><div class="progress-bar__fill" style="width:${pct}%"></div></div>
                <span class="ps-course__meta">${c.done} / ${c.total}</span>
            </div>
            <a class="ps-course__btn${c.complete ? ' ps-course__btn--ghost' : ''}" href="${href}">${label}</a>
        </div>`;
    }).join('');
}

function renderCerts() {
    const box = $('ps-certs');
    const wrap = $('ps-certs-wrap');
    if (!box) return;
    if (wrap) wrap.hidden = !state.certificates.length;
    const L = lang();
    const earned = state.certificates.filter((c) => c.completed).length;
    setText('ps-certs-sub', certT('cert_stat_sub', L, { earned, total: state.certificates.length }));
    box.innerHTML = state.certificates.map((c) => `
        <div class="ps-cert${c.completed ? ' ps-cert--done' : ''}">
            <span class="ps-cert__icon" aria-hidden="true">${c.completed ? '🎓' : '🔒'}</span>
            <span><strong>${esc(certName(c.course_title, c.part, L))}</strong><small>${c.done} / ${c.total}</small></span>
        </div>`).join('');
}

// ── Next goals: the two closest certificates, then up to six locked achievements ──
function renderGoals(badges, certs) {
    const box = $('ps-goals');
    if (!box) return;
    const L = lang();
    const open = certs.filter((c) => !c.completed && c.total > 0)
        .sort((a, b) => (b.done / b.total) - (a.done / a.total)).slice(0, 2);
    const locked = badges.filter((b) => !b.earned).slice(0, 6);
    if (!open.length && !locked.length) {
        box.innerHTML = `<div class="next-goal-all-done"><span>✅</span><strong>${esc(I18nModule.t('ach_all_unlocked'))}</strong></div>`;
        return;
    }
    const certHtml = open.map((c) => {
        const pct = Math.round((c.done / c.total) * 100);
        return `<div class="next-goal-item">
            <div class="next-goal-item__icon-wrap"><span class="next-goal-item__icon">🎓</span></div>
            <div class="next-goal-item__body">
                <div class="next-goal-item__name">${esc(certName(c.course_title, c.part, L))}</div>
                <div class="next-goal-item__desc">${esc(certT('cert_goal_desc', L, { done: c.done, total: c.total }))}</div>
                <span class="cert-goal-bar"><span style="width:${pct}%"></span></span>
            </div>
            <span class="next-goal-item__lock" aria-hidden="true">🔒</span>
        </div>`;
    }).join('');
    const badgeHtml = locked.map((b) => `<div class="next-goal-item">
            <div class="next-goal-item__icon-wrap"><span class="next-goal-item__icon">${esc(b.emoji || b.icon || '🏅')}</span></div>
            <div class="next-goal-item__body">
                <div class="next-goal-item__name">${esc(b.label || b.name)}</div>
                <div class="next-goal-item__desc">${esc(b.description || '')}</div>
            </div>
            <span class="next-goal-item__lock" aria-hidden="true">🔒</span>
        </div>`).join('');
    box.innerHTML = certHtml + badgeHtml;
}

// ── Share the level ──────────────────────────────────────────────────────────
function wireShare(user, level) {
    const btn = $('ps-share-level');
    if (!btn || !level) return;
    btn.hidden = false;
    btn.onclick = async () => {
        const result = await shareOrCopy({
            title: `${level.emoji} ${level.name}`,
            text: I18nModule.t('share_level_text').replace('{level}', level.name),
            url: `${location.origin}/user/${encodeURIComponent(user.username)}`,
        });
        if (result === 'copied') {
            const original = btn.textContent;
            btn.textContent = '✓ ' + I18nModule.t('share_link_copied');
            setTimeout(() => { btn.textContent = original; }, 1800);
        }
    };
}

async function run(user) {
    applyTexts();
    const days = Math.max(1, Math.floor((Date.now() - new Date(user.created_at)) / 86400000) + 1);
    setText('ps-days', String(days));

    // wave 1: learning
    const [stats, certs] = await Promise.all([getJson('/api/user/stats'), getJson('/api/user/certificates')]);
    state.certificates = (certs && certs.certificates) || [];
    const starter = await getJson('/api/courses/starter-guide/progress');
    const eng = await getJson('/api/courses/console-engineering/progress');
    const mk = (res, slug, fallback) => ({
        slug, title: (res && res.course_title) || fallback,
        total: (res && res.total_lessons) || 0, done: res && res.completed_lesson_ids ? res.completed_lesson_ids.length : 0,
        lastId: res && res.last_lesson_id, complete: !!(res && res.course_completed),
    });
    state.courses = [mk(starter, 'starter-guide', 'Console Starter Guide'), mk(eng, 'console-engineering', 'Console Engineering')]
        .filter((c) => c.total > 0);
    if (stats && stats.success) {
        const done = stats.lessons_completed_total || 0;
        state.total = stats.total_lessons > 0 ? stats.total_lessons : state.courses.reduce((n, c) => n + c.total, 0);
        setText('ps-total-num', String(done));
        setRing(state.total > 0 ? Math.min(100, Math.round((done / state.total) * 100)) : 0);
        setText('ps-quiz', stats.average_quiz_score > 0 ? stats.average_quiz_score + '%' : '—');
        setText('ps-week', String(stats.lessons_completed_this_week || 0));
        setText('ps-inprog', String(stats.courses_in_progress || 0));
        setText('ps-done', String(stats.courses_completed || 0));
    }
    applyTexts();

    // wave 2: community and collection
    const [visited, friends] = await Promise.all([getJson('/api/consoles/visited'), getJson('/api/friends')]);
    const [favorites, owned] = await Promise.all([getJson('/api/favorites'), getJson('/api/owned-consoles')]);
    setText('ps-visited', String(visited && Array.isArray(visited.consoles) ? visited.consoles.length : 0));
    setText('ps-friends', String(friends && Array.isArray(friends.friends) ? friends.friends.length : 0));
    setText('ps-fav', String(favorites && Array.isArray(favorites.favorites) ? favorites.favorites.length : 0));
    setText('ps-owned', String(owned && Array.isArray(owned.consoles) ? owned.consoles.length : 0));

    // wave 3: achievements and level
    const ach = await getJson('/api/achievements');
    const badges = ach ? AchievementsModule.getAllBadges(ach.achievements) : [];
    const earned = badges.filter((b) => b.earned).length;
    setText('ps-ach', badges.length ? `${earned}/${badges.length}` : String(earned));
    const achFill = $('ps-ach-fill');
    if (achFill) setTimeout(() => { achFill.style.width = (badges.length ? Math.round((earned / badges.length) * 100) : 0) + '%'; }, 80);
    renderGoals(badges, state.certificates);
    const lvlRes = await getJson('/api/me/level');
    if (lvlRes && lvlRes.success) wireShare(user, AchievementsModule.computeLevel(lvlRes));
}

let started = false;
function maybeStart() {
    if (started || location.hash !== '#progress' || !$('ps-root')) return;
    const user = AuthModule.getCurrentUser();
    if (!user) return;
    started = true;
    run(user);
}
maybeStart();
window.addEventListener('hashchange', maybeStart);
