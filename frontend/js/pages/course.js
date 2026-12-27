import { AuthModule } from '../modules/auth.js?v=20261005';
import { API_BASE_URL } from '../config.js';
import { certT, partLabel, certDate } from '../modules/cert-i18n.js?v=20261227a';
import { isPeriodicCourse, initPeriodicTable } from '../modules/periodic-table.js?v=20261227';

const params = new URLSearchParams(window.location.search);
const slug = params.get('slug');

if (!slug) window.location.href = 'invata.html';

// Access control: non-starter courses require login
const _token = localStorage.getItem('cn_token');
if (slug !== 'starter-guide' && !_token) {
    window.location.href = 'login.html';
}

let completedIds = new Set();
let lessonScores = {};
let allLessons = [];
// Every lesson in the syllabus, including not-yet-written ones (allLessons holds only the openable ones)
let totalLessonCount = 0;

function esc(str) {
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getCurrentLang() {
    return localStorage.getItem('cnote_lang') || 'en';
}

async function fetchCourse() {
    const headers = {};
    if (_token) headers['Authorization'] = 'Bearer ' + _token;
    const lang = getCurrentLang();
    const res = await fetch(`${API_BASE_URL}/courses/${encodeURIComponent(slug)}?lang=${encodeURIComponent(lang)}&upcoming=1`, { headers });
    if (!res.ok) { window.location.href = 'invata.html'; return null; }
    const data = await res.json();
    return data.course;
}

async function fetchProgress() {
    if (!_token) return null;
    try {
        const res = await fetch(`${API_BASE_URL}/courses/${encodeURIComponent(slug)}/progress`, {
            headers: { 'Authorization': 'Bearer ' + _token },
            cache: 'no-store'
        });
        if (!res.ok) return null;
        return res.json();
    } catch { return null; }
}

function getUsername() {
    const user = AuthModule.getCurrentUser();
    return user ? user.username : null;
}

function closePopover() {
    document.querySelectorAll('.crs-popover').forEach(p => p.remove());
    document.removeEventListener('click', _popoverOutsideHandler, true);
}

let _popoverOutsideHandler = null;

function openPopover(anchor, html) {
    closePopover();
    const pop = document.createElement('div');
    pop.className = 'crs-popover';
    pop.innerHTML = html;
    pop.querySelector('.crs-popover__close')?.addEventListener('click', closePopover);

    const wrap = anchor.closest('.crs-hero-actions');
    if (wrap) {
        wrap.style.position = 'relative';
        wrap.appendChild(pop);
    } else {
        anchor.parentElement.style.position = 'relative';
        anchor.parentElement.appendChild(pop);
    }

    requestAnimationFrame(() => pop.classList.add('crs-popover--visible'));

    _popoverOutsideHandler = e => {
        if (!pop.contains(e.target) && e.target !== anchor) closePopover();
    };
    setTimeout(() => document.addEventListener('click', _popoverOutsideHandler, true), 0);
}

// Certificate strings follow the site language (cnote_lang); see modules/cert-i18n.js.
function ct(key, vars) { return certT(key, getCurrentLang(), vars); }

function showIncompleteModal(anchor, completed, total, kind) {
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    openPopover(anchor, `
        <div class="crs-popover__icon">🔒</div>
        <h3 class="crs-popover__title">${esc(ct('cert_locked_title'))}</h3>
        <p class="crs-popover__text">${esc(ct(kind === 'part' ? 'cert_locked_part' : 'cert_locked_course'))}</p>
        <div class="crs-popover__prog-header">
            <span>${esc(ct('cert_progress'))}</span><span>${pct}%</span>
        </div>
        <div class="crs-popover__track"><div class="crs-popover__fill" style="width:${pct}%"></div></div>
        <p class="crs-popover__sub">${esc(ct('cert_lessons_done', { done: completed, total }))}</p>
        <button class="crs-popover__close" aria-label="${esc(ct('cert_close'))}">✕</button>
    `);
}

// cert = { title, iso, count } - title is what the certificate says was completed, iso the real completion time
// (null -> today), count the number of lessons it covers.
function showCertificateModal(anchor, cert) {
    const userName = getUsername() || 'Learner';
    const dateStr = certDate(cert.iso, getCurrentLang());

    openPopover(anchor, `
        <button class="crs-popover__close" aria-label="${esc(ct('cert_close'))}">✕</button>
        <div class="crs-cert__deco crs-cert__deco--tl"></div>
        <div class="crs-cert__deco crs-cert__deco--br"></div>
        <div class="crs-cert__top">
            <div class="crs-cert__logo-wrap">
                <span class="crs-cert__logo-icon">📜</span>
                <span class="crs-cert__logo-text">Console Notebook</span>
            </div>
            <p class="crs-cert__subtitle">${esc(ct('cert_of_completion'))}</p>
        </div>
        <div class="crs-cert__divider"></div>
        <div class="crs-cert__body">
            <p class="crs-cert__awarded-to">${esc(ct('cert_certifies'))}</p>
            <h2 class="crs-cert__name">${esc(userName)}</h2>
            <p class="crs-cert__completed-text">${esc(ct('cert_completed_text'))}</p>
            <h3 class="crs-cert__course">${esc(cert.title)}</h3>
            <div class="crs-cert__rank-wrap">
                <div class="crs-cert__rank">
                    <span class="crs-cert__rank-label">${esc(ct('cert_rank_label'))}</span>
                    <span class="crs-cert__rank-value">Adept</span>
                </div>
            </div>
        </div>
        <div class="crs-cert__divider"></div>
        <div class="crs-cert__footer">
            <div class="crs-cert__date-block">
                <span class="crs-cert__footer-label">${esc(ct('cert_date'))}</span>
                <span class="crs-cert__footer-val">${esc(dateStr)}</span>
            </div>
            <div class="crs-cert__lessons-block">
                <span class="crs-cert__footer-label">${esc(ct('cert_completed_label'))}</span>
                <span class="crs-cert__footer-val">${esc(ct('cert_lessons_count', { n: cert.count }))}</span>
            </div>
            <div class="crs-cert__sig-block">
                <div class="crs-cert__sig-line"></div>
                <span class="crs-cert__footer-label">Console Notebook</span>
            </div>
        </div>
    `);
}

// Courses split into parts (modules.part, e.g. 'basics' / 'deep-dive') get a menu with one certificate per part plus
// one for the whole course; a locked entry shows how far along the learner is.
function certificateEntries(course, progress, total, completed) {
    const lang = getCurrentLang();
    const entries = (progress.parts || []).map(p => ({
        title: partLabel(p.part, lang),
        certTitle: `${course.title} — ${partLabel(p.part, lang)}`,
        done: p.done, total: p.total, unlocked: !!p.completed, iso: p.completed_at, count: p.total
    }));
    entries.push({
        title: ct('cert_whole_course'), certTitle: course.title,
        done: completed, total, unlocked: !!progress.course_completed, iso: progress.course_completed_at, count: completed
    });
    return entries;
}

function showCertificatesMenu(anchor, course, progress, total, completed) {
    const entries = certificateEntries(course, progress, total, completed);
    const rows = entries.map((e, i) => {
        if (e.unlocked) {
            return `<button type="button" class="crs-certmenu__row crs-certmenu__row--open" data-i="${i}">
                <span class="crs-certmenu__icon">🎓</span>
                <span class="crs-certmenu__name">${esc(e.title)}</span>
                <span class="crs-certmenu__action">${esc(ct('cert_menu_view'))}</span>
            </button>`;
        }
        const pct = e.total > 0 ? Math.round((e.done / e.total) * 100) : 0;
        return `<div class="crs-certmenu__row crs-certmenu__row--locked">
            <span class="crs-certmenu__icon">🔒</span>
            <span class="crs-certmenu__name">${esc(e.title)}</span>
            <span class="crs-certmenu__count">${e.done}/${e.total}</span>
            <span class="crs-certmenu__bar"><span class="crs-certmenu__fill" style="width:${pct}%"></span></span>
        </div>`;
    }).join('');

    openPopover(anchor, `
        <button class="crs-popover__close" aria-label="${esc(ct('cert_close'))}">✕</button>
        <h3 class="crs-popover__title">${esc(ct('cert_menu_title'))}</h3>
        <div class="crs-certmenu">${rows}</div>
    `);
    document.querySelectorAll('.crs-certmenu__row--open').forEach(btn => {
        btn.addEventListener('click', ev => {
            ev.stopPropagation();
            const e = entries[Number(btn.dataset.i)];
            showCertificateModal(anchor, { title: e.certTitle, iso: e.iso, count: e.count });
        });
    });
}

function renderHeader(course, progress) {
    document.title = `${course.title} — Console Notebook`;
    document.querySelector('.crs-icon').textContent = course.icon || '📚';
    document.querySelector('.crs-title').textContent = course.title;
    document.querySelector('.crs-description').textContent = course.description || '';
    document.querySelector('.crs-badge').textContent = course.difficulty || '';

    // Canonical/og tags were entirely static (bare template URL, no ?slug=, and meta
    // description was never updated per-course at all) — found + fixed alongside the same
    // gap on article.html/console-model.html/lesson.html.
    const desc = course.description || course.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', desc);
    const courseUrl = `${location.origin}${location.pathname}?slug=${encodeURIComponent(slug)}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', courseUrl);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', courseUrl);
}

function renderHeroStats(course, progress) {
    const inner = document.querySelector('.crs-hero__inner');
    if (!inner) return;

    const total = totalLessonCount;
    const completedArr = progress ? (progress.completed_lesson_ids || []) : [];
    const completed = completedArr.length;
    const chapters = (course.modules || []).length;
    const totalMins = total * 5;
    const timeStr = totalMins >= 60 ? `~${Math.round(totalMins / 60)}h` : `~${totalMins}m`;

    const statsEl = document.createElement('div');
    statsEl.className = 'crs-hero-stats';
    statsEl.innerHTML = `
        <div class="crs-hero-stat"><span class="crs-hero-stat-val">${completed}</span><span class="crs-hero-stat-label">Completed</span></div>
        <div class="crs-hero-stat"><span class="crs-hero-stat-val">${total}</span><span class="crs-hero-stat-label">Lessons</span></div>
        <div class="crs-hero-stat"><span class="crs-hero-stat-val">${timeStr}</span><span class="crs-hero-stat-label">Total Time</span></div>
        <div class="crs-hero-stat"><span class="crs-hero-stat-val">${chapters}</span><span class="crs-hero-stat-label">Chapters</span></div>
    `;

    const lastId = progress && progress.last_lesson_id;
    const isCourseCompleted = progress && progress.course_completed;
    let resumeHref = '#';
    let resumeLabel = '▶ Start Course';
    if (allLessons.length > 0) {
        if (isCourseCompleted) {
            resumeLabel = '✓ Completed';
        } else if (lastId) {
            resumeHref = `lesson.html?id=${lastId}&slug=${encodeURIComponent(slug)}`;
            resumeLabel = '▶ Resume Course';
        } else {
            resumeHref = `lesson.html?id=${allLessons[0].id}&slug=${encodeURIComponent(slug)}`;
        }
    }

    const hasParts = !!(progress && Array.isArray(progress.parts) && progress.parts.length > 0);
    const btnsEl = document.createElement('div');
    btnsEl.className = 'crs-hero-actions';
    btnsEl.innerHTML = `
        <a href="${resumeHref}" class="crs-hero-btn crs-hero-btn--primary">${resumeLabel}</a>
        <button type="button" class="crs-hero-btn crs-hero-btn--outline" id="crs-cert-btn">${esc(hasParts ? ct('cert_btn_list') : ct('cert_btn_view'))}</button>
    `;

    const body = inner.querySelector('.crs-hero__body');
    if (body) {
        body.after(btnsEl);
        btnsEl.after(statsEl);
    }

    const certBtn = btnsEl.querySelector('#crs-cert-btn');
    if (certBtn) {
        certBtn.addEventListener('click', e => {
            e.stopPropagation();
            if (hasParts) {
                showCertificatesMenu(certBtn, course, progress, total, completed);
            } else if (isCourseCompleted) {
                showCertificateModal(certBtn, { title: course.title, iso: progress.course_completed_at, count: completed });
            } else {
                showIncompleteModal(certBtn, completed, total, 'course');
            }
        });
    }

    // Populate hero progress card (right column)
    const progressCard = document.getElementById('crs-hero-progress');
    if (progressCard) {
        const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
        const stepsHTML = (course.modules || []).map((mod, i) => {
            const modLessons = mod.lessons || [];
            const doneMod = modLessons.filter(l => completedIds.has(Number(l.id))).length;
            const isDone = doneMod === modLessons.length && modLessons.length > 0;
            const isActive = doneMod > 0 && !isDone;
            const dotClass = isDone ? 'crs-hero-step-dot--done' : isActive ? 'crs-hero-step-dot--active' : '';
            return `<div class="crs-hero-progress-step">
                <div class="crs-hero-step-dot ${dotClass}">${isDone ? '✓' : i + 1}</div>
                <span>${esc(mod.title)}</span>
            </div>`;
        }).join('');

        progressCard.innerHTML = `
            <div class="crs-hero-progress-card">
                <div class="crs-hero-progress-card__header">
                    <span class="crs-hero-progress-card__label">Your Progress</span>
                    <span class="crs-hero-progress-card__pct">${pct}%</span>
                </div>
                <div class="crs-hero-progress-card__track">
                    <div class="crs-hero-progress-card__fill" style="width:0%"></div>
                </div>
                <div class="crs-hero-progress-steps">${stepsHTML}</div>
            </div>
        `;
        requestAnimationFrame(() => {
            const fill = progressCard.querySelector('.crs-hero-progress-card__fill');
            if (fill) fill.style.width = pct + '%';
        });
    }
}

function buildCourseLayout(course, progress) {
    const container = document.querySelector('.crs-container');
    if (!container) return;

    const main = document.createElement('div');
    main.className = 'crs-main';
    while (container.firstChild) main.appendChild(container.firstChild);
    container.appendChild(main);

    const total = totalLessonCount;
    const completedArr = progress ? (progress.completed_lesson_ids || []) : [];
    const completed = completedArr.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    const lastId = progress && progress.last_lesson_id;
    const isCourseCompleted = progress && progress.course_completed;
    let resumeHref = allLessons.length > 0 ? `lesson.html?id=${allLessons[0].id}&slug=${encodeURIComponent(slug)}` : '#';
    let resumeLabel = 'Start Course';
    if (lastId && !isCourseCompleted) {
        resumeHref = `lesson.html?id=${lastId}&slug=${encodeURIComponent(slug)}`;
        resumeLabel = 'Resume Course';
    } else if (isCourseCompleted) {
        resumeLabel = 'Review Course';
    }

    const learnPoints = Array.isArray(course.learn_points) ? course.learn_points : [];
    const learnHTML = learnPoints.length > 0
        ? learnPoints.map(pt => `<li class="crs-sb-learn__item"><span class="crs-sb-learn__check">✓</span><span>${esc(pt)}</span></li>`).join('')
        : '';

    const instructor = course.instructor;
    const instrName = instructor ? esc(instructor.username) : 'CNote';
    const instrBio = instructor && instructor.bio ? `<p class="crs-sb-instructor__bio">${esc(instructor.bio)}</p>` : '';
    const instrAvatarHTML = instructor && instructor.avatar
        ? `<img src="${esc(instructor.avatar)}" alt="${instrName}" class="crs-sb-instructor__avatar-img">`
        : `<div class="crs-sb-instructor__avatar">${instrName.charAt(0).toUpperCase()}</div>`;
    const instrProfileHref = instructor ? `user-profile.html?username=${encodeURIComponent(instructor.username)}` : null;

    let friendBtnHTML = '';
    if (instructor && _token) {
        const st = instructor.friend_status;
        if (st === 'none') {
            friendBtnHTML = `<button class="crs-sb-friend-btn" data-instructor-id="${instructor.id}" data-action="add">+ Add Friend</button>`;
        } else if (st === 'pending_sent') {
            friendBtnHTML = `<button class="crs-sb-friend-btn crs-sb-friend-btn--pending" disabled>Request Sent</button>`;
        } else if (st === 'friends') {
            friendBtnHTML = `<span class="crs-sb-friend-label">✓ Friends</span>`;
        }
    } else if (instructor && !_token) {
        friendBtnHTML = `<a href="login.html" class="crs-sb-friend-btn">+ Add Friend</a>`;
    }

    const sidebar = document.createElement('aside');
    sidebar.className = 'crs-sidebar';
    sidebar.innerHTML = `
        <div class="crs-sb-progress">
            <span class="crs-sb-label">Progress</span>
            <span class="crs-sb-progress__pct">${pct}%</span>
            <p class="crs-sb-progress__meta">${completed} of ${total} completed</p>
            <div class="crs-sb-progress__track"><div class="crs-sb-progress__fill" id="crs-sb-fill" style="width:0%"></div></div>
            <a href="${resumeHref}" class="crs-sb-progress__btn">${resumeLabel}</a>
        </div>
        <div class="crs-sb-instructor">
            <span class="crs-sb-label">Creator</span>
            ${instrProfileHref
                ? `<a href="${instrProfileHref}" class="crs-sb-instructor__body crs-sb-instructor__body--link">`
                : `<div class="crs-sb-instructor__body">`}
                ${instrAvatarHTML}
                <div class="crs-sb-instructor__info">
                    <p class="crs-sb-instructor__name">${instrName}</p>
                    <p class="crs-sb-instructor__role">Console Notebook</p>
                </div>
            ${instrProfileHref ? `</a>` : `</div>`}
            ${instrBio}
            ${friendBtnHTML}
        </div>
        ${learnHTML ? `<div class="crs-sb-learn"><span class="crs-sb-label">What You'll Learn</span><ul class="crs-sb-learn__list">${learnHTML}</ul></div>` : ''}
    `;

    // Add Friend button handler
    const friendBtn = sidebar.querySelector('.crs-sb-friend-btn[data-action="add"]');
    if (friendBtn) {
        friendBtn.addEventListener('click', async () => {
            friendBtn.disabled = true;
            friendBtn.textContent = '…';
            try {
                const res = await fetch(`${API_BASE_URL}/friends/request/${friendBtn.dataset.instructorId}`, {
                    method: 'POST',
                    headers: { 'Authorization': 'Bearer ' + _token }
                });
                const data = await res.json();
                if (res.ok) {
                    friendBtn.textContent = data.status === 'friends' ? '✓ Friends' : 'Request Sent';
                    friendBtn.classList.add('crs-sb-friend-btn--pending');
                } else {
                    friendBtn.textContent = data.error || 'Error';
                    setTimeout(() => { friendBtn.textContent = '+ Add Friend'; friendBtn.disabled = false; }, 2000);
                }
            } catch {
                friendBtn.textContent = '+ Add Friend';
                friendBtn.disabled = false;
            }
        });
    }

    container.appendChild(sidebar);

    requestAnimationFrame(() => {
        const sbFill = document.getElementById('crs-sb-fill');
        if (sbFill) sbFill.style.width = pct + '%';
    });
}

function buildLessonIcon(state) {
    if (state === 'done') {
        return `<span class="crs-lesson-icon crs-lesson-icon--done" aria-label="Completed">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges" data-px="59"><path d="M10 18H8v-2h2v2Zm-2-2H6v-2h2v2Zm4-2v2h-2v-2h2Zm-6 0H4v-2h2v2Zm8 0h-2v-2h2v2Zm2-2h-2v-2h2v2Zm2-2h-2V8h2v2Zm2-2h-2V6h2v2Z"/></svg>
        </span>`;
    }
    if (state === 'next') {
        return `<span class="crs-lesson-icon crs-lesson-icon--next" aria-label="Up next">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges" data-px="84"><path d="M16 13v-2h-2v2h2Zm-2-2V9h-2v2h2Zm0 4v-2h-2v2h2Zm-2-6V7h-2v2h2Zm0 8v-2h-2v2h2ZM10 7V5H8v2h2Zm0 12v-2H8v2h2Z"/></svg>
        </span>`;
    }
    if (state === 'locked') {
        return `<span class="crs-lesson-icon crs-lesson-icon--locked" aria-label="Locked">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges" data-px="90"><path d="M5 8h14v2H5zm0 12h14v2H5zM3 10h2v10H3zm16 0h2v10h-2zM7 4h2v4H7zm2-2h6v2H9zm6 2h2v4h-2z"/></svg>
        </span>`;
    }
    return `<span class="crs-lesson-icon crs-lesson-icon--open" aria-label="Not started">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges" data-px="91"><path d="M6 2h12v2H6zm0 18h12v2H6zM2 6h2v12H2zm18 0h2v12h-2zm-2-2h2v2h-2zm0 14h2v2h-2zM4 4h2v2H4zm0 14h2v2H4z"/></svg>
    </span>`;
}

function renderModules(course) {
    const list = document.querySelector('.crs-module-list');
    list.innerHTML = '';
    allLessons = [];
    totalLessonCount = 0;

    (course.modules || []).forEach(mod => {
        totalLessonCount += (mod.lessons || []).length;
        (mod.lessons || []).filter(l => l.available !== false).forEach(l => allLessons.push(l));
    });

    const nextLesson = allLessons.find(l => !completedIds.has(Number(l.id)));
    const nextId = nextLesson ? Number(nextLesson.id) : null;
    const isGuest = !_token;

    (course.modules || []).forEach((mod, modIdx) => {
        const shownLessons = mod.lessons || [];
        const lessons = shownLessons.filter(l => l.available !== false);
        const soonCount = shownLessons.length - lessons.length;
        const isModFree = isGuest ? (modIdx === 0) : true;
        const doneInMod = lessons.filter(l => completedIds.has(Number(l.id))).length;
        const isModDone = doneInMod === lessons.length && lessons.length > 0;

        const section = document.createElement('div');
        section.className = 'crs-section';

        // Section header
        const badgeHTML = isGuest
            ? `<span class="crs-module-badge ${isModFree ? 'crs-module-badge--free' : 'crs-module-badge--pro'}">${isModFree ? 'FREE' : 'PRO'}</span>`
            : '';
        section.innerHTML = `
            <div class="crs-section-header">
                <span class="crs-section-num${isModDone ? ' crs-section-num--done' : ''}">${isModDone ? '✓' : modIdx + 1}</span>
                <div class="crs-section-info">
                    <h2 class="crs-section-title">${esc(mod.title)}</h2>
                    <span class="crs-section-meta">${doneInMod}/${lessons.length} lessons${soonCount ? ` · ${soonCount} coming soon` : ''}</span>
                </div>
                ${badgeHTML}
            </div>
            <div class="crs-lessons-grid"></div>
        `;

        const grid = section.querySelector('.crs-lessons-grid');

        shownLessons.forEach((lesson, lessonIdx) => {
            if (lesson.available === false) {
                const soon = document.createElement('div');
                soon.className = 'crs-lesson-card crs-lesson-card--soon';
                soon.setAttribute('aria-disabled', 'true');
                soon.innerHTML = `
                <div class="crs-lesson-card__top">
                    <div class="crs-lesson-card__num">${String(lessonIdx + 1).padStart(2, '0')}.</div>
                </div>
                <span class="crs-lesson-card__badge">${esc(mod.title)}</span>
                <div class="crs-lesson-card__title">${esc(lesson.title)}</div>
                <div class="crs-lesson-card__action">Coming soon</div>
            `;
                grid.appendChild(soon);
                return;
            }
            const done = completedIds.has(Number(lesson.id));
            const isNext = Number(lesson.id) === nextId;
            const isProLocked = isGuest && !isModFree;

            const card = document.createElement('a');
            card.className = 'crs-lesson-card'
                + (done ? ' crs-lesson-card--done' : '')
                + (isNext ? ' crs-lesson-card--next' : '')
                + (isProLocked ? ' crs-lesson-card--locked' : '');

            card.href = isProLocked
                ? 'login.html'
                : `lesson.html?id=${lesson.id}&slug=${encodeURIComponent(slug)}`;

            const numStr = String(lessonIdx + 1).padStart(2, '0') + '.';
            const score = done ? lessonScores[lesson.id] : null;

            let actionHTML;
            if (done) {
                actionHTML = `<span class="crs-lesson-card__check">✓ Completed</span>`;
            } else if (isProLocked) {
                actionHTML = `<span>🔒 PRO</span>`;
            } else {
                actionHTML = `Check lesson <span class="crs-lesson-card__arrow">›</span>`;
            }

            const scoreHTML = (score != null && score > 0)
                ? `<span class="crs-lesson-card__score${score >= 80 ? ' crs-lesson-card__score--high' : score >= 50 ? ' crs-lesson-card__score--mid' : ' crs-lesson-card__score--low'}">${score}%</span>`
                : '';

            card.innerHTML = `
                <div class="crs-lesson-card__top">
                    <div class="crs-lesson-card__num">${numStr}</div>
                    ${scoreHTML}
                </div>
                <span class="crs-lesson-card__badge">${esc(mod.title)}</span>
                <div class="crs-lesson-card__title">${esc(lesson.title)}</div>
                <div class="crs-lesson-card__action">${actionHTML}</div>
            `;
            grid.appendChild(card);
        });

        list.appendChild(section);
    });
}

function initTabs() {
    const btns = document.querySelectorAll('.crs-tab-btn');
    const panels = document.querySelectorAll('.crs-tab-panel');
    btns.forEach(btn => {
        btn.addEventListener('click', () => {
            btns.forEach(b => b.classList.remove('active'));
            panels.forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.target).classList.add('active');
        });
    });
}

async function init() {
    initTabs();

    // Scroll progress bar
    const sp = document.getElementById('crs-sp');
    if (sp) {
        window.addEventListener('scroll', () => {
            const h = document.documentElement;
            const pct = h.scrollTop / (h.scrollHeight - h.clientHeight) || 0;
            sp.style.transform = `scaleX(${pct})`;
        }, { passive: true });
    }

    const [course, progress] = await Promise.all([fetchCourse(), fetchProgress()]);
    if (!course) return;
    if (isPeriodicCourse(slug)) initPeriodicTable();

    if (progress && progress.completed_lesson_ids) {
        completedIds = new Set(progress.completed_lesson_ids.map(Number));
    }
    if (progress && progress.quiz_scores) {
        lessonScores = progress.quiz_scores;
    }

    // renderModules first — populates allLessons
    renderModules(course);
    renderHeader(course, progress);
    renderHeroStats(course, progress);
    buildCourseLayout(course, progress);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

window.addEventListener('cn:language-changed', async () => {
    const course = await fetchCourse();
    if (!course) return;
    renderModules(course);
    renderHeader(course, null);
});
