/**
 * Single article detail page — dynamic via ?slug=..., like console-model.html.
 * Admin sees Edit/Delete buttons (reusing the same modal markup as articles.js).
 */
import { AuthModule } from '../modules/auth.js?v=20261005';
import { I18nModule } from '../modules/i18n.js?v=20261228k';
import { API_BASE_URL } from '../config.js';
import { ARTICLE_CATEGORIES, categoryLabel, categoryBadgeHtml, fillCategorySelect, mountConsolePicker, loadConsoleNames } from '../modules/article-meta.js?v=20261126j';
import { confirmModal } from '../utils/confirm-modal.js';

async function api(method, path, body) {
    const token = localStorage.getItem('cn_token');
    const opts = { method, credentials: 'include', headers: {} };
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    if (body) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
    }
    const res = await fetch(API_BASE_URL + path, opts);
    return res.json();
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = String(str ?? '');
    return div.innerHTML;
}

function isAdmin() {
    return AuthModule.getCurrentUser()?.role === 'admin';
}

function showToast(msg, type) {
    const el = document.createElement('div');
    el.className = 'hub-toast' + (type === 'error' ? ' hub-toast--error' : type === 'success' ? ' hub-toast--success' : '');
    el.textContent = msg;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('hub-toast--visible'));
    setTimeout(() => {
        el.classList.remove('hub-toast--visible');
        el.addEventListener('transitionend', () => el.remove(), { once: true });
    }, 3000);
}

function formatDate(iso) {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

const slug = new URLSearchParams(location.search).get('slug');
let article = null;

const loadingEl = document.getElementById('article-loading');
const notfoundEl = document.getElementById('article-notfound');
const viewEl = document.getElementById('article-view');

async function loadArticle() {
    if (!slug) { loadingEl.hidden = true; notfoundEl.hidden = false; return; }
    try {
        const res = await api('GET', `/articles/${encodeURIComponent(slug)}`);
        if (!res.success) { loadingEl.hidden = true; notfoundEl.hidden = false; return; }
        article = res.article;
        renderArticle();
        renderMore();
    } catch (err) {
        console.error('Article load error:', err);
        loadingEl.hidden = true;
        notfoundEl.hidden = false;
    }
}

// Left sidebar, like a lesson's course nav: every article grouped by category,
// the open one marked; the search box filters in the browser.
async function renderMore() {
    const list = document.getElementById('article-nav-list');
    const search = document.getElementById('article-more-search');
    if (!list) return;
    let all = [];
    try {
        const res = await api('GET', '/articles?limit=50');
        if (res.success) all = res.articles || [];
    } catch (_) { /* leave the list empty */ }

    function draw() {
        const q = search.value.trim().toLowerCase();
        const shown = all.filter(a => !q || `${a.title} ${a.excerpt || ''}`.toLowerCase().includes(q));
        const groups = ARTICLE_CATEGORIES.map(c => ({ c, items: shown.filter(a => a.category === c.id) })).filter(g => g.items.length);
        list.innerHTML = groups.length ? groups.map(g => `
            <div class="lsn-cnav-section">
                <div class="lsn-cnav-section__header">${escapeHtml(categoryLabel(g.c.id))}</div>
                ${g.items.map(a => `
                <a href="article.html?slug=${encodeURIComponent(a.slug)}" class="lsn-cnav-lesson${a.slug === article.slug ? ' lsn-cnav-lesson--active' : ''}">
                    <span class="lsn-cnav-check${a.slug === article.slug ? ' lsn-cnav-check--active' : ''}"></span>
                    <span class="lsn-cnav-label">${escapeHtml(a.title)}</span>
                </a>`).join('')}
            </div>`).join('') : `<div class="lsn-cnav-section__header">${escapeHtml(I18nModule.t('articles_more_empty'))}</div>`;
    }
    draw();
    search.addEventListener('input', draw);
}

function renderArticle() {
    loadingEl.hidden = true;
    viewEl.hidden = false;

    document.getElementById('article-doc-title').textContent = `${article.title} — Console Notebook`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', article.excerpt || article.title);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', `${article.title} — Console Notebook`);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', article.excerpt || article.title);
    if (article.cover_image_url) document.querySelector('meta[property="og:image"]')?.setAttribute('content', article.cover_image_url);
    // Canonical/og:url were missing entirely (static fallback pointed at the bare template
    // URL with no ?slug=, same class of gap as console-model.html/course.html/lesson.html —
    // fixed here alongside the audit that found it).
    const articleUrl = `${location.origin}${location.pathname}?slug=${encodeURIComponent(slug)}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', articleUrl);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', articleUrl);

    const cover = document.getElementById('article-cover');
    if (article.cover_image_url) {
        cover.src = article.cover_image_url;
        cover.alt = article.title;
        cover.hidden = false;
    }

    document.getElementById('article-title').textContent = article.title;
    document.getElementById('article-author').textContent = article.author_name;
    document.getElementById('article-date').textContent = formatDate(article.created_at);
    document.getElementById('article-views').textContent = `${article.views} ${I18nModule.t('articles_views_label') || 'views'}`;
    document.getElementById('article-content').innerHTML = article.content_html;
    // The key-facts box floats right inside the text: put it before the lead paragraph so the text wraps around it.
    const contentEl = document.getElementById('article-content');
    const factsEl = contentEl.querySelector('.art-facts');
    const leadEl = contentEl.querySelector(':scope > h2:first-child ~ p');
    if (factsEl && leadEl) leadEl.before(factsEl);
    // A small box-art cover goes to the start of its chapter, on the left, so it never hangs alone under the text.
    contentEl.querySelectorAll('.art-fig--box').forEach(fig => {
        let h = fig.previousElementSibling;
        while (h && h.tagName !== 'H2') h = h.previousElementSibling;
        if (h) h.after(fig);
    });
    renderSidebar();

    // Category pill above the title; a speculation also says plainly it is unconfirmed.
    const catEl = document.getElementById('article-category');
    catEl.innerHTML = categoryBadgeHtml(article.category) + (article.category === 'speculations'
        ? `<span class="article-view__unconfirmed">${escapeHtml(I18nModule.t('articles_speculation_note') || 'Rumour — not confirmed')}</span>` : '');
    renderConsoleLinks();

    if (isAdmin()) {
        document.getElementById('article-admin-actions').hidden = false;
        if (!article.published) {
            const badge = document.createElement('span');
            badge.className = 'article-view__draft-badge';
            badge.textContent = I18nModule.t('articles_draft_badge') || 'Draft';
            document.getElementById('article-title').after(badge);
        }
    }
}

// Left sidebar cards: chapters (the content's h2s), author, reading progress.
function renderSidebar() {
    const content = document.getElementById('article-content');
    const tocList = document.getElementById('lsn-toc-list');
    const headings = [...content.querySelectorAll('h2')];
    tocList.innerHTML = '';
    headings.forEach((h, i) => {
        h.id = `chapter-${i + 1}`;
        const item = document.createElement('div');
        item.className = 'lsn-toc-item';
        item.innerHTML = `<a href="#${h.id}">${escapeHtml(h.textContent)}</a>`;
        tocList.append(item);
    });
    document.getElementById('lsn-sb-toc').hidden = !headings.length;
    if (!tocScrollBound) {
        tocScrollBound = true;
        window.addEventListener('scroll', () => {
            const hs = [...document.querySelectorAll('#article-content h2')];
            let active = 0;
            hs.forEach((h, i) => { if (h.getBoundingClientRect().top < 140) active = i; });
            document.querySelectorAll('#lsn-toc-list .lsn-toc-item').forEach((t, i) => t.classList.toggle('active', i === active));
            const fill = document.getElementById('lsn-scroll-fill');
            const pct = document.getElementById('lsn-scroll-pct');
            const max = document.documentElement.scrollHeight - window.innerHeight;
            const p = max > 0 ? Math.min(100, Math.round(window.scrollY / max * 100)) : 0;
            fill.style.width = p + '%';
            pct.textContent = p + '%';
        }, { passive: true });
    }
    const name = escapeHtml(article.author_name || '');
    document.getElementById('lsn-sb-author').innerHTML = `
        <div class="lsn-sb-section-label">${escapeHtml(I18nModule.t('articles_created_by'))}</div>
        <div class="lsn-sb-author__card">
            <div class="lsn-sb-author__avatar">${name.charAt(0).toUpperCase()}</div>
            <div class="lsn-sb-author__info">
                <span class="lsn-sb-author__name">${name}</span>
                <span class="lsn-sb-author__desc">${escapeHtml(formatDate(article.created_at))}</span>
            </div>
        </div>`;
}
let tocScrollBound = false;

async function renderConsoleLinks() {
    const el = document.getElementById('article-consoles');
    const ids = article.consoles || [];
    if (!ids.length) { el.hidden = true; el.innerHTML = ''; return; }
    const names = new Map((await loadConsoleNames()).map(c => [c.id, c.name]));
    el.innerHTML = `<span class="article-view__consoles-label">${escapeHtml(I18nModule.t('articles_about_consoles') || 'Consoles in this article')}</span>`
        + ids.map(id => `<a class="article-console-chip" href="consoles/${encodeURIComponent(id)}.html">${escapeHtml(names.get(id) || id)}</a>`).join('');
    el.hidden = false;
}

window.addEventListener('cn:language-changed', () => { if (article) renderArticle(); });

loadArticle();

// ── Admin: edit/delete ──────────────────────────────────────────────
const overlay = document.getElementById('article-modal-overlay');
const form = document.getElementById('article-form');
const titleInput = document.getElementById('article-title-input');
const excerptInput = document.getElementById('article-excerpt-input');
const contentInput = document.getElementById('article-content-input');
const publishedInput = document.getElementById('article-published-input');
const coverInput = document.getElementById('article-cover-input');
const coverPreview = document.getElementById('article-cover-preview');
const coverStatus = document.getElementById('article-cover-status');
const categoryInput = document.getElementById('article-category-input');
let coverImageKey = null;
let consolePicker = null;

async function openModal() {
    fillCategorySelect(categoryInput, article.category);
    if (!consolePicker) consolePicker = await mountConsolePicker(document.getElementById('article-consoles-picker'));
    consolePicker.set(article.consoles || []);
    titleInput.value = article.title;
    excerptInput.value = article.excerpt || '';
    contentInput.value = article.content_html;
    publishedInput.checked = article.published;
    coverImageKey = null;
    if (article.cover_image_url) {
        coverPreview.src = article.cover_image_url;
        coverPreview.hidden = false;
    } else {
        coverPreview.hidden = true;
    }
    coverStatus.textContent = '';
    overlay.hidden = false;
}
function closeModal() { overlay.hidden = true; }

document.getElementById('article-edit-btn').addEventListener('click', openModal);
document.getElementById('article-modal-close').addEventListener('click', closeModal);
document.getElementById('article-form-cancel').addEventListener('click', closeModal);
overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

coverInput.addEventListener('change', async () => {
    const file = coverInput.files[0];
    if (!file) return;
    coverPreview.src = URL.createObjectURL(file);
    coverPreview.hidden = false;
    coverStatus.textContent = I18nModule.t('articles_uploading') || 'Uploading…';
    try {
        const presign = await api('POST', '/uploads/presign', { kind: 'article', contentType: file.type, fileSize: file.size });
        if (!presign.success) throw new Error(presign.error || 'Presign failed');
        const putRes = await fetch(presign.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
        if (!putRes.ok) throw new Error('Upload failed');
        coverImageKey = presign.key;
        coverStatus.textContent = '';
    } catch (err) {
        console.error('Cover upload failed:', err);
        coverImageKey = null;
        coverStatus.textContent = I18nModule.t('articles_upload_error') || 'Upload failed — try again.';
    }
});

form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('article-form-submit');
    btn.disabled = true;
    try {
        const body = {
            title: titleInput.value.trim(),
            excerpt: excerptInput.value.trim(),
            content_html: contentInput.value,
            published: publishedInput.checked,
            category: categoryInput.value,
            consoles: consolePicker ? consolePicker.get() : [],
        };
        if (coverImageKey) body.cover_image_key = coverImageKey;
        const res = await api('PUT', `/articles/${article.id}`, body);
        if (res.success) {
            article = res.article;
            if (article.slug !== slug) {
                window.location.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
                return;
            }
            renderArticle();
            closeModal();
            showToast(I18nModule.t('articles_saved') || 'Article saved.', 'success');
        } else {
            showToast(res.error || I18nModule.t('articles_save_error') || 'Could not save article.', 'error');
        }
    } catch (err) {
        console.error('Article save failed:', err);
        showToast(I18nModule.t('articles_save_error') || 'Could not save article.', 'error');
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('article-delete-btn').addEventListener('click', async () => {
    const ok = await confirmModal(I18nModule.t('articles_delete_confirm') || 'Delete this article? This cannot be undone.', { ok: I18nModule.t('articles_delete') || 'Delete' });
    if (!ok) return;
    try {
        const res = await api('DELETE', `/articles/${article.id}`);
        if (res.success) {
            window.location.href = 'articles.html';
        } else {
            showToast(res.error || I18nModule.t('articles_save_error') || 'Could not delete article.', 'error');
        }
    } catch (err) {
        console.error('Article delete failed:', err);
        showToast(I18nModule.t('articles_save_error') || 'Could not delete article.', 'error');
    }
});
