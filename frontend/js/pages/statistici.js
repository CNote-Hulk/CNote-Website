/**
 * Statistics Page Script (statistici.html)
 * Displays personal progress dashboard:
 * achievements, console visits, friends, favorites, owned consoles.
 * Quiz / lesson / course stats are in working — shown as 🚧.
 */
import { AuthModule } from '../modules/auth.js?v=20261005';
import { AchievementsModule } from '../modules/achievements.js';
import { I18nModule } from '../modules/i18n.js?v=20261214';
import { shareOrCopy } from '../utils/share.js';
import { certT, certName } from '../modules/cert-i18n.js?v=20261214b';


// Texts of the learning cards. Their labels used translation keys that mean something else ("Quizzes Completed" for an
// average score, "Courses Completed" for courses in progress, "Perfect Quizzes" for this week's lessons, "Lessons
// Visited" for completed courses), so they are set here, in the six site languages, and re-applied on a language change.
const CARD_TEXT = {
    en: { quiz: 'Avg Quiz Score', quizSub: 'average quiz score', inProgress: 'Courses In Progress', inProgressSub: 'active courses', week: 'This Week', weekSub: 'lessons completed', finishedSub: 'finished courses', lessonsSub: 'of {n} lessons' },
    ro: { quiz: 'Scor mediu la quiz-uri', quizSub: 'scor mediu la quiz-uri', inProgress: 'Cursuri în desfășurare', inProgressSub: 'cursuri active', week: 'Săptămâna asta', weekSub: 'lecții terminate', finishedSub: 'cursuri terminate', lessonsSub: 'din {n} lecții' },
    de: { quiz: 'Ø Quiz-Ergebnis', quizSub: 'durchschnittliches Quiz-Ergebnis', inProgress: 'Laufende Kurse', inProgressSub: 'aktive Kurse', week: 'Diese Woche', weekSub: 'abgeschlossene Lektionen', finishedSub: 'abgeschlossene Kurse', lessonsSub: 'von {n} Lektionen' },
    es: { quiz: 'Puntuación media de quiz', quizSub: 'puntuación media de quiz', inProgress: 'Cursos en curso', inProgressSub: 'cursos activos', week: 'Esta semana', weekSub: 'lecciones completadas', finishedSub: 'cursos terminados', lessonsSub: 'de {n} lecciones' },
    fr: { quiz: 'Score moyen aux quiz', quizSub: 'score moyen aux quiz', inProgress: 'Cours en cours', inProgressSub: 'cours actifs', week: 'Cette semaine', weekSub: 'leçons terminées', finishedSub: 'cours terminés', lessonsSub: 'sur {n} leçons' },
    it: { quiz: 'Punteggio medio dei quiz', quizSub: 'punteggio medio dei quiz', inProgress: 'Corsi in corso', inProgressSub: 'corsi attivi', week: 'Questa settimana', weekSub: 'lezioni completate', finishedSub: 'corsi completati', lessonsSub: 'su {n} lezioni' },
};
const cardState = { totalLessons: 0, certificates: [] };

// (Defined before the bootstrap below: renderStats() starts running right at the top of this module, so these constants
// must already exist when it first calls applyCardTexts().)
let user = AuthModule.getCurrentUser();
if (!user) {
    AuthModule.autoLogin().then(u => {
        if (u && u.id) {
            user = u;
            renderStats();
        } else {
            window.location.href = 'login.html';
        }
    });
} else {
    renderStats();
}

/** Build auth headers with JWT token */
function authHeaders() {
    const token = localStorage.getItem('cn_token');
    return token ? { 'Authorization': 'Bearer ' + token } : {};
}

/** GET /api/consoles/visited — unique console pages visited */
async function getVisitedConsolesCount() {
    try {
        const resp = await fetch('/api/consoles/visited', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return 0;
        const data = await resp.json();
        return Array.isArray(data.consoles) ? data.consoles.length : 0;
    } catch {
        return 0;
    }
}

/** GET /api/friends — number of accepted friends */
async function getFriendsCount() {
    try {
        const resp = await fetch('/api/friends', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return 0;
        const data = await resp.json();
        return Array.isArray(data.friends) ? data.friends.length : 0;
    } catch {
        return 0;
    }
}

/** GET /api/favorites — number of favorited consoles */
async function getFavoritesCount() {
    try {
        const resp = await fetch('/api/favorites', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return 0;
        const data = await resp.json();
        return Array.isArray(data.favorites) ? data.favorites.length : 0;
    } catch {
        return 0;
    }
}

/** GET /api/owned-consoles — number of owned consoles */
async function getOwnedCount() {
    try {
        const resp = await fetch('/api/owned-consoles', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return 0;
        const data = await resp.json();
        return Array.isArray(data.consoles) ? data.consoles.length : 0;
    } catch {
        return 0;
    }
}

/** GET /api/user/stats — lesson/course learning statistics */
async function getLearningStats() {
    try {
        const resp = await fetch('/api/user/stats', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return null;
        return resp.json();
    } catch {
        return null;
    }
}

/** GET /api/courses/starter-guide/progress — real lesson totals + last lesson */
async function getCourseProgress() {
    try {
        const resp = await fetch('/api/courses/starter-guide/progress', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return null;
        return resp.json();
    } catch {
        return null;
    }
}

function applyCardTexts() {
    const lang = localStorage.getItem('cnote_lang') || 'en';
    const T = CARD_TEXT[lang] || CARD_TEXT.en;
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    document.querySelectorAll('[data-sd-sec]').forEach((el) => { el.textContent = certT('sec_' + el.dataset.sdSec, lang); });
    set('stat-quiz-label', T.quiz);
    set('stat-quiz-sub', T.quizSub);
    set('stat-courses-label', T.inProgress);
    set('stat-courses-sub', T.inProgressSub);
    set('stat-week-label', T.week);
    set('stat-week-sub', T.weekSub);
    set('stat-lessons-sub', T.lessonsSub.replace('{n}', cardState.totalLessons));
    set('stat-lessons-visited-sub', cardState.certificates.length
        ? certT('cert_stat_sub', lang, { earned: cardState.certificates.filter((c) => c.completed).length, total: cardState.certificates.length })
        : T.finishedSub);
}
window.addEventListener('cn:language-changed', applyCardTexts);

/** GET /api/user/certificates — every certificate (earned and locked) with done/total lessons */
async function getCertificates() {
    try {
        const resp = await fetch('/api/user/certificates', { headers: authHeaders(), credentials: 'include' });
        if (!resp.ok) return [];
        const data = await resp.json();
        return data.certificates || [];
    } catch {
        return [];
    }
}

/** Certificates still to earn go on top of the Next Goals list: the two closest to done, with a progress bar */
function renderCertificateGoals(certs) {
    const container = document.getElementById('next-goals');
    if (!container || !certs.length) return;
    const lang = localStorage.getItem('cnote_lang') || 'en';
    const open = certs.filter((c) => !c.completed && c.total > 0)
        .sort((a, b) => (b.done / b.total) - (a.done / a.total))
        .slice(0, 2);
    if (!open.length) return;
    const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const allDone = container.querySelector('.next-goal-all-done');
    if (allDone) allDone.remove();
    container.insertAdjacentHTML('afterbegin', open.map((c) => {
        const pct = Math.round((c.done / c.total) * 100);
        return `
        <div class="next-goal-item">
            <div class="next-goal-item__icon-wrap"><span class="next-goal-item__icon">🎓</span></div>
            <div class="next-goal-item__body">
                <div class="next-goal-item__name">${esc(certName(c.course_title, c.part, lang))}</div>
                <div class="next-goal-item__desc">${esc(certT('cert_goal_desc', lang, { done: c.done, total: c.total }))}</div>
                <span class="cert-goal-bar"><span style="width:${pct}%"></span></span>
            </div>
            <span class="next-goal-item__lock" aria-hidden="true">🔒</span>
        </div>`;
    }).join(''));
}

/** Render next achievement goals (up to 6 locked badges) */
function renderGoals(badges) {
    const container = document.getElementById('next-goals');
    if (!container) return;
    const locked = badges.filter((b) => !b.earned).slice(0, 6);
    if (!locked.length) {
        container.innerHTML = `<div class="next-goal-all-done"><span>✅</span><strong>${I18nModule.t('ach_all_unlocked')}</strong></div>`;
        return;
    }
    container.innerHTML = locked.map((b) => `
        <div class="next-goal-item">
            <div class="next-goal-item__icon-wrap">
                <span class="next-goal-item__icon">${b.emoji || b.icon || '🏅'}</span>
            </div>
            <div class="next-goal-item__body">
                <div class="next-goal-item__name">${b.label || b.name}</div>
                <div class="next-goal-item__desc">${b.description || ''}</div>
            </div>
            <span class="next-goal-item__lock" aria-hidden="true">🔒</span>
        </div>
    `).join('');
}

/** Render all achievements grouped by category */
function renderAchievementsPanel(allBadges) {
    const container = document.getElementById('stat-achievements-panel');
    if (!container) return;
    const CATS = window.GAMIFICATION_DATA?.CATEGORIES || [];
    if (!CATS.length || !allBadges.length) { container.hidden = true; return; }
    container.hidden = false;
    const grouped = {};
    allBadges.forEach(b => {
        const cat = b.category || 'other';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(b);
    });
    const sectionsHtml = CATS.map(cat => {
        const items = grouped[cat.id] || [];
        if (!items.length) return '';
        const earnedCount = items.filter(b => b.earned).length;
        const cards = items.map(b => {
            const earnedDate = b.earned && b.earned_at
                ? new Date(b.earned_at).toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' })
                : '';
            return `<div class="achievement-card ${b.earned ? 'achievement-card--unlocked' : 'achievement-card--locked'}">
                <span class="achievement-card__icon">${b.emoji || b.icon || '🏅'}</span>
                <strong class="achievement-card__name">${b.label || b.name}</strong>
                <span class="achievement-card__desc">${b.description || ''}</span>
                <span class="achievement-card__status">${b.earned ? `${I18nModule.t('ach_earned')}${earnedDate ? ' ' + earnedDate : ''}` : I18nModule.t('ach_locked')}</span>
                ${b.earned ? `<button type="button" class="achievement-card__share-btn" data-name="${escapeAttr(b.label || b.name)}" data-emoji="${escapeAttr(b.emoji || b.icon || '🏆')}" title="${I18nModule.t('share_achievement_btn')}">🔗</button>` : ''}
            </div>`;
        }).join('');
        return `<div class="ach-category">
            <div class="ach-category__header">
                <span class="ach-category__icon">${cat.icon}</span>
                <span class="ach-category__label">${I18nModule.t('ach_cat_' + cat.id)}</span>
                <span class="ach-category__count">${earnedCount}/${items.length}</span>
            </div>
            <div class="ach-category__grid">${cards}</div>
        </div>`;
    }).join('');
    const grid = container.querySelector('.statsd-ach-grid');
    grid.innerHTML = sectionsHtml;

    if (!grid.dataset.shareWired) {
        grid.dataset.shareWired = '1';
        grid.addEventListener('click', async (e) => {
            const btn = e.target.closest('.achievement-card__share-btn');
            if (!btn) return;
            const result = await shareOrCopy({
                title: `${btn.dataset.emoji} ${btn.dataset.name}`,
                text: I18nModule.t('share_achievement_text').replace('{name}', btn.dataset.name),
                url: `${location.origin}/user/${encodeURIComponent(user.username)}`,
            });
            if (result === 'copied') {
                const original = btn.textContent;
                btn.textContent = '✓';
                setTimeout(() => { btn.textContent = original; }, 1500);
            }
        });
    }
}

function escapeAttr(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Compute all stats and update DOM */
async function renderStats() {
    // Update username in greeting
    const usernameEl = document.getElementById('statsd-username');
    if (usernameEl) usernameEl.textContent = user.username || 'User';

    // Days on platform
    const createdAt = new Date(user.created_at);
    const daysMember = Math.max(1, Math.floor((Date.now() - createdAt) / (1000 * 60 * 60 * 24)) + 1);
    document.getElementById('stat-days-member').textContent = String(daysMember);

    applyCardTexts(); // right away, so the labels are never shown in the wrong language while the data loads
    // Fetch all server data in parallel
    const [visitedConsoles, friendsCount, favoritesCount, ownedCount, learningStats, courseProgress, certificates] = await Promise.all([
        getVisitedConsolesCount(),
        getFriendsCount(),
        getFavoritesCount(),
        getOwnedCount(),
        getLearningStats(),
        getCourseProgress(),
        getCertificates(),
    ]);

    // Consoles visited
    document.getElementById('stat-consoles-visited').textContent = String(visitedConsoles);

    // Friends
    document.getElementById('stat-friends').textContent = String(friendsCount);

    // Favorite consoles
    document.getElementById('stat-favorites').textContent = String(favoritesCount);

    // Owned consoles
    document.getElementById('stat-owned').textContent = String(ownedCount);

    // Learning stats (lessons, quiz, courses)
    if (learningStats && learningStats.success) {
        const total = learningStats.lessons_completed_total || 0;
        const thisWeek = learningStats.lessons_completed_this_week || 0;
        const avgScore = learningStats.average_quiz_score || 0;
        const inProgress = learningStats.courses_in_progress || 0;
        const coursesCompleted = learningStats.courses_completed || 0;

        // Real total from course progress API (fallback to learningStats if unavailable)
        // Lessons available across ALL published courses (the server sums them); the Starter Guide's own total is only a fallback
        const totalLessons = learningStats.total_lessons > 0
            ? learningStats.total_lessons
            : (courseProgress && courseProgress.total_lessons > 0 ? courseProgress.total_lessons : 0);
        const pct = totalLessons > 0 ? Math.min(100, Math.round((total / totalLessons) * 100)) : 0;

        const completedEl = document.getElementById('stat-lessons-completed');
        const subEl = document.getElementById('stat-lessons-sub');
        const fillEl = document.getElementById('stat-lessons-fill');
        if (completedEl) completedEl.textContent = String(total);
        cardState.totalLessons = totalLessons;
        if (fillEl) setTimeout(() => { fillEl.style.width = pct + '%'; }, 80);

        // Quiz average score
        const quizEl = document.getElementById('stat-quiz-attempts');
        const quizSubEl = document.getElementById('stat-quiz-sub');
        if (quizEl) quizEl.textContent = avgScore > 0 ? avgScore + '%' : '—';

        // Courses in progress
        const coursesEl = document.getElementById('stat-courses-completed');
        if (coursesEl) coursesEl.textContent = String(inProgress);

        // This week
        const weekEl = document.getElementById('stat-perfect-lessons');
        if (weekEl) weekEl.textContent = String(thisWeek);

        // Courses completed
        const completedCoursesEl = document.getElementById('stat-lessons-visited');
        if (completedCoursesEl) completedCoursesEl.textContent = String(coursesCompleted);
        cardState.certificates = certificates;

        // Continue learning link — prefer last_lesson_id from course progress (has slug context)
        const lastLessonId = learningStats.last_lesson_id
            || (courseProgress && courseProgress.last_lesson_id);
        const courseSlug = learningStats.last_lesson_course_slug || 'starter-guide';
        const ctaBtn = document.getElementById('statsd-continue-btn');
        if (ctaBtn && lastLessonId) {
            ctaBtn.href = `lesson.html?id=${lastLessonId}&slug=${courseSlug}`;
        } else if (ctaBtn && totalLessons > 0) {
            ctaBtn.href = 'course.html?slug=starter-guide';
        }
    }

    // Achievements — fetch from backend and display
    let allBadges = [];
    let earnedBadges = 0;
    let achievementsPct = 0;
    try {
        const resp = await fetch('/api/achievements', { headers: authHeaders(), credentials: 'include' });
        if (resp.ok) {
            const data = await resp.json();
            allBadges = AchievementsModule.getAllBadges(data.achievements);
            earnedBadges = allBadges.filter((b) => b.earned).length;
            achievementsPct = allBadges.length > 0 ? Math.round((earnedBadges / allBadges.length) * 100) : 0;
        }
    } catch (err) {
        // fallback: empty badges
    }

    document.getElementById('stat-achievements-earned').textContent = String(earnedBadges);
    document.getElementById('stat-achievements-sub').textContent = `of ${allBadges.length} badges (${achievementsPct}%)`;

    // Notificări pentru badge-uri noi (dacă backend-ul trimite awardedIds separat, adaptează aici)
    // AchievementsModule.showUnlockNotifications(awardedIds, allBadges); // dacă ai awardedIds

    renderGoals(allBadges);
    renderCertificateGoals(certificates);
    applyCardTexts();
    renderAchievementsPanel(allBadges);

    // Level — fetch from API (XP-based: Newcomer → Legend)
    let level = AchievementsModule.computeLevel(null);
    try {
        const lvlResp = await fetch('/api/me/level', { headers: authHeaders(), credentials: 'include' });
        if (lvlResp.ok) {
            const lvlData = await lvlResp.json();
            if (lvlData.success) level = AchievementsModule.computeLevel(lvlData);
        }
    } catch { /* keep default */ }

    document.getElementById('stat-level').textContent = `${level.emoji} ${level.name}`;
    document.getElementById('stat-level-sub').textContent = level.sub;
    const emojiEl = document.getElementById('stats-level-emoji');
    if (emojiEl) emojiEl.textContent = level.emoji;

    const shareLevelBtn = document.getElementById('share-level-btn');
    if (shareLevelBtn) {
        shareLevelBtn.onclick = async () => {
            const result = await shareOrCopy({
                title: `${level.emoji} ${level.name}`,
                text: I18nModule.t('share_level_text').replace('{level}', level.name),
                url: `${location.origin}/user/${encodeURIComponent(user.username)}`,
            });
            if (result === 'copied') {
                const original = shareLevelBtn.textContent;
                shareLevelBtn.textContent = '✓ ' + I18nModule.t('share_link_copied');
                setTimeout(() => { shareLevelBtn.textContent = original; }, 1800);
            }
        };
    }

    // Progress bar to next level
    const levelBarWrap = document.getElementById('stat-level-bar-wrap');
    const levelBarFill = document.getElementById('stat-level-bar-fill');
    const levelBarLabel = document.getElementById('stat-level-bar-label');
    if (levelBarWrap) {
        levelBarWrap.style.display = 'block';
        if (!level.isMaxLevel && level.nextLevel) {
            setTimeout(() => { if (levelBarFill) levelBarFill.style.width = level.progressPercent + '%'; }, 80);
            const nextName = I18nModule.t('level_name_' + level.nextLevel.level) || level.nextLevel.name;
            if (levelBarLabel) levelBarLabel.textContent = `${level.xp} / ${level.xpForNext} XP — ${level.progressPercent}% ${I18nModule.t('level_towards')} ${level.nextLevel.emoji} ${nextName}`;
        } else {
            if (levelBarFill) levelBarFill.style.width = '100%';
            if (levelBarLabel) levelBarLabel.textContent = I18nModule.t('level_max_reached');
        }
    }

    // Save level to localStorage so it's available in other pages without refetching
    localStorage.setItem('cn_user_level', JSON.stringify({ name: level.name, emoji: level.emoji }));

}

/** Render the all-levels expandable panel */
function renderLevelsPanel(currentLevel) {
    const list = document.getElementById('levels-list');
    if (!list) return;

    if (!AchievementsModule.LEVELS || !AchievementsModule.LEVELS.length) {
        list.innerHTML = '<div class="level-row level-row--error">Levels data unavailable.</div>';
        return;
    }

    const currentIdx = AchievementsModule.LEVELS.findIndex(l => l.name === currentLevel.name);

    list.innerHTML = AchievementsModule.LEVELS.map((lvl, idx) => {
        const isCurrent = idx === currentIdx;
        const isPast    = idx < currentIdx;

        let statusIcon, statusClass;
        if (isPast)         { statusIcon = '✓';       statusClass = 'level-row--done'; }
        else if (isCurrent) { statusIcon = lvl.emoji; statusClass = 'level-row--current'; }
        else                { statusIcon = '🔒';      statusClass = 'level-row--locked'; }

        const translatedName = I18nModule.t('level_name_' + lvl.level) || lvl.name;
        const desc = lvl.xpRequired === 0
            ? I18nModule.t('level_starting')
            : I18nModule.t('level_requires_xp').replace('{xp}', lvl.xpRequired.toLocaleString());

        let barHtml = '';
        if (isCurrent && currentLevel.nextLevel) {
            barHtml = `
                <div class="level-row__bar"><div class="level-row__bar-fill" style="width:${currentLevel.progressPercent}%"></div></div>
                <span class="level-row__bar-label">${currentLevel.xp} / ${currentLevel.xpForNext} XP — ${currentLevel.progressPercent}% ${I18nModule.t('level_towards')} ${currentLevel.nextLevel.emoji} ${I18nModule.t('level_name_' + currentLevel.nextLevel.level) || currentLevel.nextLevel.name}</span>`;
        } else if (isPast) {
            barHtml = `<div class="level-row__bar"><div class="level-row__bar-fill" style="width:100%"></div></div>`;
        }

        return `
            <div class="level-row ${statusClass}">
                <div class="level-row__status">${statusIcon}</div>
                <div class="level-row__info">
                    <div class="level-row__header">
                        <strong class="level-row__name">${lvl.emoji} ${translatedName}</strong>
                    </div>
                    ${desc ? `<div class="level-row__desc">${desc}</div>` : ''}
                    ${barHtml}
                </div>
            </div>`;
    }).join('');
}

// Re-fetch consoles visited when another tab triggers a visit event
window.addEventListener('storage', (e) => {
    if (e.key === 'cn_console_visited_event') {
        getVisitedConsolesCount().then((count) => {
            const el = document.getElementById('stat-consoles-visited');
            if (el) el.textContent = String(count);
        });
    }
});

// ── Populate header date ─────────────────────────────────────
function initHeaderDate() {
    const d = new Date();
    const dayEl = document.getElementById('statsd-day');
    const wdEl  = document.getElementById('statsd-weekday');
    const moEl  = document.getElementById('statsd-month');
    if (dayEl) dayEl.textContent = d.getDate();
    if (wdEl)  wdEl.textContent  = d.toLocaleDateString('en', { weekday: 'long' });
    if (moEl)  moEl.textContent  = d.toLocaleDateString('en', { month: 'long' });
}
initHeaderDate();

// ── Best-effort username from localStorage ───────────────────
function initHeaderUsername() {
    try {
        for (const key of ['cn_user', 'cnote_user', 'user']) {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const u = JSON.parse(raw);
            const name = u.username || u.displayName || u.name || '';
            if (name) {
                const el = document.getElementById('statsd-username');
                if (el) el.textContent = name;
                break;
            }
        }
    } catch { /* ignore */ }
}
initHeaderUsername();

// ── Progress ring — observe fill width and update SVG arc ────
function initProgressRing() {
    const fill = document.getElementById('stat-lessons-fill');
    const arc  = document.getElementById('stats-ring-arc');
    const pct  = document.getElementById('stat-lessons-pct');
    if (!fill || !arc) return;
    const CIRC = 263.9; // 2π × 42
    function update() {
        const w = parseFloat(fill.style.width) || 0;
        arc.style.strokeDashoffset = CIRC * (1 - w / 100);
        if (pct) pct.textContent = Math.round(w) + '%';
    }
    new MutationObserver(update).observe(fill, { attributes: true, attributeFilter: ['style'] });
    update();
}
initProgressRing();

// Level emoji is set directly in renderStats from the API response; no observer needed.
