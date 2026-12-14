/**
 * Learn Page Script (invata.html)
 * Fetches real course progress from the API for logged-in users
 * and updates course card progress bars.
 */
import { AuthModule } from '../modules/auth.js?v=20261005';
import { API_BASE_URL } from '../config.js';
import { I18nModule } from '../modules/i18n.js?v=20261214d';

function tr(key) {
    I18nModule.lang = I18nModule.getStoredLang();
    return I18nModule.t(key);
}

async function initCourseCardsProgress() {
    const user = AuthModule.getCurrentUser();
    if (!user) return;

    const token = localStorage.getItem('cn_token');
    if (!token) return;

    const cards = document.querySelectorAll('[data-course-slug]');
    if (!cards.length) return;

    await Promise.all([...cards].map(async (card) => {
        const slug = card.dataset.courseSlug;
        if (!slug) return;

        try {
            const res = await fetch(`${API_BASE_URL}/courses/${encodeURIComponent(slug)}/progress`, {
                headers: { 'Authorization': 'Bearer ' + token }
            });
            if (!res.ok) return;
            const data = await res.json();

            const completed = (data.completed_lesson_ids || []).length;
            const total     = data.total_lessons || 0;
            const pct       = total > 0 ? Math.round((completed / total) * 100) : 0;

            const wrap  = card.querySelector('[data-course-progress-wrap]');
            const fill  = card.querySelector('[data-course-progress-fill]');
            const label = card.querySelector('[data-course-progress-label]');
            const cta   = card.querySelector('[data-course-cta]');

            if (fill)  setTimeout(() => { fill.style.width = pct + '%'; }, 80);
            if (label) label.textContent = `${completed} / ${total} (${pct}%)`;
            if (wrap && completed > 0) wrap.style.display = 'block';

            // Change button text if user has already started
            if (cta && completed > 0) {
                // Own the label from here on: drop data-i18n so a later language apply() can't reset it,
                // and keep it in sync on language change (see the listener below).
                cta.removeAttribute('data-i18n');
                cta.dataset.ctaKey = data.course_completed ? 'learn_course_review_btn' : 'learn_course_continue_btn';
                cta.textContent = tr(cta.dataset.ctaKey);
                if (data.last_lesson_id) {
                    cta.href = `lesson.html?id=${data.last_lesson_id}&slug=${encodeURIComponent(slug)}`;
                }
            }
        } catch { /* network error — ignore */ }
    }));
}

window.addEventListener('cn:language-changed', () => {
    document.querySelectorAll('[data-cta-key]').forEach(el => { el.textContent = tr(el.dataset.ctaKey); });
});

/* ── Private "Facultate" courses (2026-12-14) ──
   GET /api/courses only returns a private course to its owner, so for everyone else this section never appears.
   The heading is a tiny local map (not i18n.js) so no cache-bust cascade over the i18n importers is needed. */
const FACULTATE_LABEL = { en: 'University', ro: 'Facultate', es: 'Universidad', fr: 'Université', it: 'Università', de: 'Universität' };

function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function renderPrivateCourses() {
    const token = localStorage.getItem('cn_token');
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE_URL}/courses`, { headers: { 'Authorization': 'Bearer ' + token } });
        if (!res.ok) return;
        const courses = ((await res.json()).courses || []).filter(c => c.category === 'facultate');
        if (!courses.length) return;
        const lang = I18nModule.getStoredLang();
        const anchor = document.getElementById('curs');
        if (!anchor) return;
        const section = document.createElement('section');
        section.className = 'section';
        section.id = 'facultate';
        section.innerHTML = `<div class="container">
            <h2 class="section-title">🎓 ${escHtml(FACULTATE_LABEL[lang] || FACULTATE_LABEL.en)}</h2>
            <div class="cards-grid">${courses.map(c => `
                <div class="card" style="text-align: center;" data-course-slug="${escHtml(c.slug)}">
                    <h3>${escHtml(c.icon || '📐')} ${escHtml(c.title)}</h3>
                    <p>${escHtml(c.description)}</p>
                    <div class="course-progress" data-course-progress-wrap style="margin-top: 1rem; display: none; text-align: left;">
                        <div class="course-progress__meta" style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                            <span data-course-progress-label style="font-size:0.78rem;font-weight:600;color:var(--accent-color)"></span>
                        </div>
                        <div style="height:4px;background:rgba(var(--accent-rgb),0.12);border-radius:2px;overflow:hidden;">
                            <div data-course-progress-fill style="width:0%;height:100%;background:var(--accent-color);border-radius:2px;transition:width 0.5s ease;"></div>
                        </div>
                    </div>
                    <div class="course-cta-group">
                        <a href="course.html?slug=${encodeURIComponent(c.slug)}" class="hero-button" data-course-cta>▶</a>
                    </div>
                </div>`).join('')}</div></div>`;
        anchor.after(section);
    } catch { /* ignore: the section is optional */ }
}

async function initLearnPage() {
    await renderPrivateCourses();
    await initCourseCardsProgress();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLearnPage);
} else {
    initLearnPage();
}
