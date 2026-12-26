# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Console Notebook (CNote) — a web platform for retro/console gaming enthusiasts: a console encyclopedia, hardware comparison tool, a repair course with progress tracking, a marketplace, forums, DMs, friends, and gamification (XP/levels/achievements). Beta stage, live at consolenotebook.com.

**Auth failure semantics (2026-10-05) — keep them:** only a **401** means "session gone" (the frontend wipes the local session on 401 only). A DB error inside `authRequired` must be a **503**, never a 401, and a valid JWT must never fall through to the session-token lookup. 403 is "not allowed", never a logout. Breaking any of these brings back the "logged out on every reload" bug. Also: the Supabase Session pooler allows **15** clients — keep `db.js`'s pool `max` below that, and don't add big `Promise.all` query fan-outs (one request = one connection per parallel query).

**Brand name: "CNote" only (2026-10-05).** The old name "Cnote Bakery" was removed everywhere user-facing (page titles/meta, i18n strings in all 6 languages, legal terms, emails, the 2FA issuer, README/LICENSE) at Andrei's request — don't reintroduce it. Note the 2FA `issuer` change only affects the label of newly added authenticator entries; existing TOTP secrets keep working.

**Marketplace sync with external platforms (OLX/eBay) was removed entirely 2026-09-09** — Andrei decided against it ("renuntam la ea, nu isi are rostu"). `backend/providers/` and `backend/services/marketplace-sync.js` are gone. `routes/ebay.js` (the mandatory eBay account-deletion compliance webhook) survived that pass, but **Andrei removed it too on 2026-09-22**, explicitly accepting the risk that eBay could revoke the developer app's API access for no longer answering that required call — see `server.js`'s comment near the route-mounting block. If any of this ever needs re-reading about, check git history around those dates rather than assuming any of it still exists.

## Rules

INDEX.md is the authoritative map of this repo: EVERY relevant source file (not just the ones touched recently), where it lives, and a one-line description of what it does/handles — excluding node_modules/.git/build/dist/generated/binary files. Always check INDEX.md FIRST to locate a file or understand what handles something. **As long as INDEX.md exists and answers the question, spawning a search/explore/general-purpose agent (or doing a repo-wide grep/glob) to find "where is X" is forbidden** — read INDEX.md directly, and if you need actual implementation detail beyond the one-line description, `Read` the specific file it points to yourself. Only fall back to searching the codebase (directly, still not via an agent, unless the task is genuinely broad enough to warrant one) when INDEX.md is genuinely insufficient — and when that happens, update INDEX.md with what you learned so the next lookup doesn't need to search either.
**This still applies when a request has multiple parts, feels like a reorg, or you're already deep into unrelated work — "this feels complex enough to need a research agent" is not an exception.** Check INDEX.md and read/grep the files directly first; only spawn an agent if that genuinely comes up short.
When you have to look for a file look first in INDEX.md.
If you have questions, you didn`t quite understand my prompt, ask.
Every file you create, delete, move, or modify — update INDEX.md in the same pass. If a whole batch of files slipped in without INDEX.md keeping up (e.g. after a big refactor or after resuming a project that drifted), do a full sweep and bring it back to covering every file before moving on — a partial INDEX.md isn't trustworthy as the single lookup source and defeats the point of having one.
STATUS.md is the current-state snapshot: what's done, what's in progress, what's next, open problems — separate from INDEX.md, which is the file map. Update STATUS.md whenever the project's state changes meaningfully (not for every single commit, but whenever "what's next" would be different than what's written there). Don't let status text drift back into INDEX.md.
Whenever a change is significant enough to update INDEX.md, also update this project's own note in
the Mind Tree vault (`02 Proiecte/CNote-Website/CNote-Website.md` — renamed 2026-08-21 from
`Console Notebook - Website`, matching this repo's own name now, GitHub
repo `CNote-Hulk/Mind-Tree-Vault`, via the GitHub API) — not just the end-of-task Journal entry below. The
Journal is a dated log; this note is the living summary (stadiu curent, task-uri, probleme deschise,
faze if the note has them) that should stay as current as INDEX.md does for the code.
When you finish, always update curent status so we can resume were we remained and commit.
At the end of every task, append an entry to the Journal in the Mind Tree vault (GitHub repo CNote-Hulk/Mind-Tree-Vault, path `03 Jurnal/YYYY-MM-DD.md`, today date) via the GitHub API - no strict format required, plain history log of what happened. This repo does not keep its own JURNAL.md; the Mind Tree vault is the single journal across all projects.
This repo (the site/backend) gets committed AND pushed automatically after any modification — no
need to ask first (2026-08-20: push included explicitly now, not just commit — see credentials
note right below). The Android app repo (`E:\Projects\CNote-Application` — corrected 2026-09-08,
was wrongly written as `E:\Console-Notebook` here for a while, a path that never existed on any
machine this was checked from) used to be the opposite (ask first) but now matches this —
commit+push automatically there too.
Committing isn't pushing — `git push` here (or to Mind-Tree for the journal entry above) needs
GitHub credentials. When working from the Termux/proot-distro sandbox on the tablet (not
Windows/WSL), check `~/.git-credentials` first — a Personal Access Token is usually already
configured there globally (`git config --global credential.helper store`), so `git push` should
just work without extra setup. If missing or push fails on auth, ask the user for a fresh PAT
(GitHub → Settings → Developer settings → Personal access tokens, scope `repo`) — have them write
it to `~/.git-credentials` themselves via the `!` prefix (never run a command containing a live
token directly — the sandbox's classifier blocks it; never write one into any committed file,
including this one). Format matters: `https://<username>:<TOKEN>@github.com` — a bare
`https://<TOKEN>@github.com` (no username before the token) looks valid but
`git-credential-store` silently fails to match it.
After any modification that adds, removes, or changes a user-facing string on the site, update the translations in `frontend/js/modules/i18n.js`'s `MESSAGES` object for every language block present there (currently `en`, `es`, `fr`, `it`, `de`, `ro`) in the same pass. `en` is the canonical source; mirror the key into the other blocks with a real translation, not a copy of the English value. Never leave the language blocks out of key-parity with each other.
The native Android client for this same website lives in a separate repo at `E:\Projects\CNote-Application` (Kotlin + Jetpack Compose). It hits this backend's REST API directly plus Supabase PostgREST for chat/forum/marketplace — it has its own CLAUDE.md/INDEX.md and in fact points back here for API/backend reference. When a task involves "the app" (as opposed to the website), it means that repo, not anything inside `frontend/`. This machine has a JDK + Android NDK installed, so the app can actually be built/run from here too, not just edited.

## Commands

```bash
npm install          # from repo root — installs root + backend (postinstall runs install:server)
npm start             # runs backend/server.js (serves API + static frontend on :3000)
npm run dev:server     # same server, via backend's "dev" script (no watch/reload configured)
npm run reset-db       # wipes user/session/token data — frontend/js/reset-database.js is a 2-line shim requiring backend/js/reset-database.js (the real logic)
npm run import-consoles # (re-)imports console encyclopedia data from JSON into Postgres
cd backend && npm run precheck   # verifies every require()'d package is declared in package.json
cd backend && npm test            # runs backend/test/*.test.js (Node's built-in test runner, no extra dependency)
```

There is no bundler, no build step, and no linter config in this repo. `cd backend && npm test` runs a small Node built-in-test-runner suite (`backend/test/*.test.js`, 58 tests as of 2026-10-05 — 52 on 2026-09-22 after `ebayRoutes.test.js` was removed along with `routes/ebay.js` itself, plus 3 auth-middleware regression tests and 3 `getAchievementMetrics` tests) covering the pure-logic utils (gamification, passwordPolicy, languages, device parsing) plus real integration tests (`authMiddleware.test.js`, `forumSearch.test.js`, `consoleModels.test.js`, `marketplaceSyncRemoval.test.js`) that boot a real Express app against a mocked `pool` (see `test/helpers/mockDb.js` — it pre-populates `require.cache` for `../db` so route/middleware files never trigger db.js's real Postgres connection, which is fatal in CI if unreachable; it also mocks `pool.connect()`, for routes that run a transaction rather than a bare `pool.query()`). Still far from full route coverage — treat it as a regression net for those modules plus CI wiring (`.github/workflows/ci.yml`), not a substitute for manual testing of the rest. Don't assume `npm run build`/`npm run lint` exist.

The frontend has no dev server of its own — it's plain static HTML/CSS/JS served directly by the Express backend (`express.static`), so `npm start` is the only thing you need running to work on either side.

## Architecture

### Backend (`backend/`)

Express 4 app in `backend/server.js`, single process, deployed on Railway. Key things that aren't obvious from any single file:

- **DB**: Postgres hosted on Supabase, accessed via raw `pg` (`backend/db.js`), not an ORM. Schema is defined inline as `CREATE TABLE IF NOT EXISTS` plus an ever-growing array of idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration strings, run on every boot. **When changing the schema, add a new migration string to that array — do not edit the `CREATE TABLE` blocks for existing tables**, since those only run once per fresh DB and existing environments rely on the migration array to catch up. Not all schema setup lives in `db.js`, though — `routes/courses.js` runs its own `CREATE TABLE IF NOT EXISTS` (for `lesson_reactions`) on module load, so a table absent from `db.js` may still be self-initialized by the route that owns it.
- **Auth**: dual-strategy in `backend/middleware/auth.js` (`authRequired`) — tries JWT (`Authorization: Bearer`) first, falls back to a hashed session-token cookie (`user_sessions` table) if JWT verification fails. Both paths populate `req.user` with the same shape. Google OAuth (`routes/google-auth.js`, Passport) links into the same `users` table via `google_id`.
- **Routes**: one file per domain under `backend/routes/`, all mounted in `server.js` (`auth.js` is the largest — registration, login, 2FA, profile, avatar upload). Route modules assume `pool` (from `db.js`) and `authRequired` are required directly; there's no central router aggregator beyond `server.js`'s explicit `app.use(...)` list.
- **Avatar uploads**: `POST/DELETE /api/me/avatar` in `routes/auth.js` — multer (memory storage) → magic-byte check (rejects anything that isn't a real JPEG/PNG/WebP/GIF, since `sharp` *rasterizes* SVGs via librsvg rather than rejecting them) → `sharp` resize/re-encode to WebP → uploaded to a Supabase Storage bucket (`avatars`, service-role key in `backend/utils/supabaseStorage.js`) at a fixed `${userId}.webp` key → public URL (cache-busted) written to `users.avatar`. There is no external-URL avatar option — upload is the only path.
- **Gamification**: `backend/utils/gamification.js` is the single source of truth for XP actions, levels, and achievement definitions — the file's own header warns not to duplicate these values elsewhere. `awardXP(...)` is called from routes after an action completes; Socket.io pushes `achievement_unlocked` events in real time.
- **Realtime**: Socket.io is initialized in `server.js` and attached via `app.set('io', io)` so route handlers can reach it (`req.app.get('io')`). Clients `emit('register', token)` (JWT or session token) to join a room named after their user id. This channel is specifically for pushing achievement-unlock/notification events (`utils/gamification.js` and various routes emit into a user's room) — it is **not** used for chat or DM transport, which are plain REST/poll endpoints (`routes/chat.js`, `routes/dm.js`). Client-side counterpart: `frontend/js/modules/achievement-socket.js`.
- **Security posture**: `helmet` CSP is enforced (not report-only) with a per-request nonce injected into inline `<script>` tags by a custom middleware in `server.js` that intercepts `.html` requests *before* `express.static` — if you add inline scripts to any HTML page, they need the nonce or they'll be blocked. Rate limiters (`express-rate-limit`) are wired per-route in `server.js` (login, register, 2FA, password reset, avatar) — follow that pattern for new sensitive endpoints. Sentry (`@sentry/node`) is initialized before any other `require()` in `server.js` and must stay first.
- **Console encyclopedia data**: `consoles_translations` (one JSONB `data` blob per `(id, lang)`) is now the live source of truth (changed 2026-09-06) — admins edit it directly from the site (console detail pages, EN only for now; translations reviewed/added later) via `PUT /api/consoles/:id`, and it is never overwritten automatically. `frontend/js/data/consoles-{lang}.json` and `backend/js/import-consoles.js` still exist as a **one-time/manual seed mechanism only** (`npm run import-consoles`, blind `ON CONFLICT ... DO UPDATE`) — Railway's `startCommand` no longer runs it on every deploy (it used to; that's what forced hand-edits to always go through the JSON files before). Only run the import script by hand for disaster recovery or bulk-adding brand-new consoles, and know that doing so will clobber any admin edits made since the JSON was last exported — don't run it casually.

### Frontend (`frontend/`)

No framework, no bundler — plain HTML pages with vanilla JS ES modules.

- `frontend/html/pages/*.html` — one file per page (plus `frontend/html/pages/consoles/*.html`, one static page per console; `frontend/html/pages/help/*.html`; `frontend/html/pages/legal files/*.html` translated into 6 languages).
- `frontend/js/pages/*.js` — page-specific logic, one module per page, imported by that page's HTML.
- `frontend/js/modules/*.js` — shared modules (`auth.js` is the client-side session/API wrapper, `search.js`, `i18n.js`, `profile-dropdown.js`, `navigation.js`, gamification/achievement UI, etc.).
- `frontend/js/config.js` exports `API_BASE_URL`, overridable via `window.CN_API_BASE_URL` for deployments where the frontend is hosted separately from the API (e.g. GitHub Pages).
- **Shared navbar/footer**: every page has empty `#navbar-placeholder`/`#footer-placeholder` elements; `frontend/html/js/components.js` fetches `frontend/html/components/navbar.html` and `footer.html` and injects them client-side, sanitized through DOMPurify (loaded from CDN with a pinned SRI hash) before insertion — this is why the navbar/footer aren't duplicated into every page's HTML, and why editing them means editing those two component files, not each page.
- **i18n**: `frontend/js/modules/i18n.js` + `data-i18n`/`data-i18n-attr` attributes throughout the HTML — translations are applied client-side, not server-rendered.
- Root `index.html` and `frontend/js/redirect.js` are just a redirect shim into `frontend/html/pages/`; don't confuse this with the actual app entry point.
- `GET /user/:username` is handled specially in `server.js` (not a static file) — it serves `user-profile.html` for any username, SPA-route-style, with the same CSP-nonce injection as regular `.html` requests.

### Gotchas

- `.claude/worktrees/` may contain leftover git worktrees (full duplicate `backend/`+`frontend/` checkouts) from prior sessions — they're gitignored, but a repo-wide search that doesn't respect `.gitignore` will surface confusing duplicate hits. Ignore anything under `.claude/` when searching the codebase.
- **JS/CSS is served with a long cache lifetime (`Cache-Control: max-age=14400`, 4h) and most `<script src=...>`/`import ... from '...'` references carry no `?v=` version param at all** — this has caused two separate real production bugs (2026-09-01: `community.js`/`i18n.js` etc. changes invisible to returning visitors; 2026-09-06: `console-model.js`/`model-directory.js` calling code removed from `console-models.js` on a stale cache, breaking the page for visitors who'd loaded it before the deploy). When you change a JS file's **exports** (rename/remove something another file imports) or otherwise ship a change users need to see promptly, add/bump a `?v=YYYYMMDD` on every reference to that file — both `<script src="...">` tags AND `import ... from '...'` specifiers in other JS files, since ES module imports are cached per-URL independently of whichever script imported them (bumping only the outer `<script>` tag doesn't force a re-fetch of a stale nested import if that import's own URL didn't change). Express's static file serving ignores query strings and serves the real file regardless, so this is safe — it's purely a cache-busting key, not a real query param the server reads. **`i18n.js` specifically (2026-09-08, third time this bit)**: despite being named as part of the 2026-09-01 incident above, it never actually got a `?v=` added to its own ~20 import sites (`main.js`, every `modules/*.js`/`pages/*.js` that imports `I18nModule`) — confirmed live: the "Fun facts" button this same day rendered as the literal string `console_fun_facts_btn` instead of its translation, because the browser was serving a `MESSAGES` object from before the key existed. `i18n.js`'s `MESSAGES` object gets new keys almost every session — **bump its `?v=` on every session that adds/changes an i18n key**, the same as any other exports change, not just when `i18n.js`'s own logic changes. This class of bug applies to CSS `<link>` tags too, not just JS in principle — `lesson.css`/`console-care.css` (directly `<link>`ed on `lesson.html`/`article.html`/`console-care.html`/`console-modding.html`/`console-model.html`/`ps3-cfw-compatibility.html`) had zero `?v=` anywhere and are now cache-busted (`?v=20260908`) as a defensive measure, though see below — that turned out NOT to be the cause of the specific bug that prompted it. **`main.js`/`main.css` (2026-09-09, resolved)**: the biggest remaining gap in this whole class — both load on essentially every page (~113 HTML files each) and had zero `?v=` anywhere until now, meaning any future change to either would hit every returning visitor at once. Cache-busted (`?v=20260909`) across all ~113 files via a Node `fs.readFileSync`/`.replace()`/`writeFileSync` script (not `sed`, not the Edit tool one file at a time — verified via `git diff --stat` afterward that only the 2 intended lines changed per file, no CRLF inflation). Since `console-detail.css` is only reachable via `main.css`'s own `@import` (not a direct `<link>`), bumping `main.css`'s own URL now means a stale-`main.css`-holding browser finally re-fetches it — and picks up whatever `@import` paths are inside at that point — the next time `main.css`'s own version bumps again, same as any other file in this class. Keep bumping `main.js`/`main.css`'s `?v=` (site-wide, all ~113 files) whenever either changes in a way visitors need to see promptly — same rule as everything else here, just with a much bigger blast radius per bump.
- **Emoji render as pixel-art icons (2026-10-05):** `frontend/js/modules/pixel-emoji.js` (loaded by `main.js` on every page) replaces known emoji in the DOM with inline Pixelarticons SVGs at runtime. Consequences: (1) a new emoji you add to the UI shows as a native emoji until it's added to that module's `EMOJI`/`ICONS` maps; (2) never read an emoji back out of the DOM's text (`el.textContent === '❤️'`) — after the swap it's an `<svg>` (keep state in `data-*` attributes, as the reactions already do); (3) user-written text stays native only because its container class is in `SKIP_SELECTOR` — add any new user-content container there.
- **UI icons are Pixelarticons too (2026-10-05):** every inline line-icon `<svg>` in the HTML pages, `navbar.html`/`footer.html` and JS templates (478 of them, 75 files — Lucide/Feather-style strokes before) was swapped in place for its Pixelarticons equivalent: `<svg viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges" data-px="N"><path d="…"/></svg>`, same width/height/class as before. `data-px="N"` points at the original line icon in `js/modules/pixel-icons-orig.js` — that's what the **Settings → Appearance → Pixel art** switch (per device, `localStorage['cnote-pixel-art']`) restores when it's off; keep the attribute when moving an icon around, and a brand-new icon needs a `data-px` id + an `ORIG` entry if it should have a non-pixel version too (without one it just stays pixel in both modes). Pixel icons are kept ≥16px by `main.css`. So: (1) color them with `color`/`fill`, **never `stroke`** (a CSS `stroke:` rule would outline the pixels — `index.css`'s `.nb-card__icon svg` was switched to `color` for this reason); (2) a new icon should be taken from the `pixelarticons` npm package (`svg/<name>.svg`, MIT) in the same form, not from Lucide/Feather. Deliberately left as they were: the progress rings (`home.html`, `statistici.html`), the dashed connector lines next to the notebook cards, the Google logo on login/register (Google's brand rules), KaTeX's own SVGs, and `no-image-placeholder.js`'s illustration. CSS data-URI select arrows/checkmark (`community-hub.css`, `contact.css`, `auth-profile.css`) are pixel versions too.
- **A CSS block comment can self-close early if its own prose contains a literal `*/` (2026-09-08)**: `lesson.css`'s `.lesson-edit-trigger` (the "Edit lesson" admin button) rendered with computed `padding: 0`/`display: inline-block` — none of its declared styles applied — even reading a freshly cache-busted URL. Root cause had nothing to do with caching: the doc-comment right above it read `...console-detail.css's .console-edit-*/articles.css's...`, and `-*` immediately followed by `/articles` forms a literal `*/`, closing the `/* comment` mid-sentence. Everything from there — the real closing `── */`, the blank line, and the entire `.lesson-edit-trigger { ... }` rule's selector+declarations — then parsed as garbage tokens that the browser's parser silently dropped, resyncing cleanly only at the next rule boundary (`.lesson-edit-trigger svg { ... }`, which is why that sibling rule DID apply while the base one didn't). Confirmed by enumerating `document.styleSheets[n].cssRules` in the live page — the `svg`/`:hover` rules for the selector were present in the CSSOM, the base rule silently was not. If a styled element is inexplicably rendering with zero applied CSS despite the source clearly having a matching rule, check whether an *earlier* comment in the same file contains an unintentional `*/` before checking caching. `console-detail.css`/`console-care.css` use near-identical "shape as X's .foo-*/Y's .bar*" comment phrasing for their own admin-edit sections — swept for the same `-*/ ` pattern (`grep -rn -- '-\*/'`) and confirmed clean, but re-check if a new comment like this gets added.

### Data flow for a typical authenticated request

Frontend module (e.g. `frontend/js/modules/auth.js`) attaches `Authorization: Bearer <JWT>` from `localStorage` (`cn_token`) and `credentials: 'include'` for the cookie fallback → hits `/api/...` → `authRequired` middleware resolves `req.user` → route handler queries `pool` directly with parameterized SQL → JSON response is normalized through a per-domain `sanitizeUser`-style function before being sent back (avatar/`avatar_url` fields get scrubbed of Google CDN URLs, etc. — check `routes/auth.js`'s `sanitizeUser` before adding a new user field to make sure it's actually returned to clients).

## CNote Shop, inventory, collections (decided with Andrei 2026-11-26)

- **The CNote Shop** (`routes/shop.js`, `shop.html`, app `ui/shop/`) sells CNote's own consoles by order, no messaging; payment is off-site (cash on delivery / bank transfer). Cables come with every console as a fixed 30 RON line (`CABLES_PRICE` in `routes/shop.js`, 2026-11-27). Admins = CNote (future employees too, selling under the CNote name); ordinary users stay on the OLX-style marketplace. CNote's marketplace listings **stay on the marketplace**: they show the live stock and "Build your package", and say "out of stock" in red with no buy button when empty.
- **Stock comes from Andrei's inventory** (`personal_inventory_*`, owner-only `routes/personal.js`): "Send to sale" in the app's Inventory creates `shop_units` (consoles, one per piece) / a `shop_extras` accessory whose stock follows the inventory quantity; shipping an order books a `vanzare` movement. Don't add a second stock source.
- **CNote does not sell faulty items** — only inventory conditions `nou` / `ca_nou` / `functional` can be sent to sale (enforced server-side). Inventory conditions are fixed values with descriptions; what a buyer sees is a separate cosmetic grade `ca_nou` / `foarte_bun` / `bun` (`shop_grade_*` strings). Mods and storage upgrades are services defined in the shop's Stock tab, not inventory.
- **Console lines** (PS2 / PS2 Slim, PS4 Pro, Xbox 360 S…) come from ONE list: `MODEL_DIRECTORY_GROUPS` in `frontend/js/data/console-models.js`, read by `backend/utils/consoleVariants.js` and mirrored in the app's `ConsoleVariants.kt`. Collections store them in `user_owned_variants` (`"<console>|<group>"`) beside `user_owned_consoles`. Don't add a console line anywhere else. Their picker names are the full ones (`MODEL_GROUP_LABELS` next to it, "PlayStation 2 Slim", = the app's `ConsoleVariants.GROUP_LABELS`); listings store the line in `listings.console_variant` (2026-11-27). Controllers per console: `frontend/js/data/controller-models.json` (copy in the app's assets). **Ownership = the collection (2026-11-27):** `user_collection_items` (routes/collection.js) is the only writer of owned consoles — `user_owned_consoles`/`_variants`/`_models` and the CSV are rebuilt from it by `syncOwned()`; never write those tables directly. Edited only in the app; the site just shows it.
- **Legal pages**: the operator is still a natural person (Andrei). Terms §9 (CNote Shop) was written as the most consumer-protective reading (14-day withdrawal, legal guarantee, ANPC/SAL) — it needs the business's details if a PFA/SRL is set up, and a legal review. The EU ODR platform closed in July 2025: don't link it again.
- **Cache keys when `i18n.js` changes more than once a day**: every module importing it changed too, so bump them all, not only `i18n.js`/`main.js` — on 2026-11-26 all of that day's versions were unified to one key (`?v=20261126f`) to stop chasing the cascade.

## Verificarea terminatorilor de linie

Repo-ul e **mixt**: unele fișiere sunt CRLF (`i18n.js`, `console-care.css`, `routes/users.js`), altele LF (`console-detail.js`, `home.js`, `user-profile.js`), iar câteva sunt mixte în interiorul lor (`css/main.css` are 63 CRLF și 7 LF simple). O scriere Python în mod text le aplatizează pe toate la LF și transformă un diff de 5 linii în unul de 5.000.

Verifică **creșterea numărului de LF simple**, nu prezența lor:

```python
before = subprocess.run(['git','show','HEAD:'+f], capture_output=True).stdout
after  = open(f,'rb').read()
bare = lambda b: b.replace(b'\r\n', b'').count(b'\n')
flattened = bare(after) > bare(before)   # asta e defectul
```

### Capcana care produce defectul: `$` în regex, pe fișier CRLF

În Python, `$` cu `re.MULTILINE` se potrivește **înaintea lui `\n`** — deci într-un fișier CRLF `.*$` înghite și `\r`-ul, iar `m.end()` cade **între `\r` și `\n`**. O inserare acolo rupe perechea: rezultă `\r` + `\r\n` + textul tău + `\n` simplu. JS-ul tolerează asta, deci nimic nu pare stricat — dar se acumulează un `\r` rătăcit la fiecare trecere (`i18n.js` ajunsese la `'MY SPACE',\r\r\r\n` după trei editări).

Nu potrivi linii cu `$` pe un fișier CRLF. Ancorează explicit pe terminator:

```python
re.finditer(r'^(\s*)cheie: .*?(?=\r?\n)', text, re.M)   # ancoră explicită, nu $
```

Varianta „are vreun LF simplu?" dă alarmă falsă la **fiecare** fișier mixt nativ (s-a întâmplat de două ori în sesiunea din 2026-10-09), iar o verificare care latră degeaba ajunge să fie ignorată — ceea ce e mai rău decât să n-o ai deloc.

---

## Reguli comune — identice în toate proiectele (actualizat 2026-12-01)

Blocul ăsta e **același text** în `CLAUDE.md`-ul fiecărui proiect (CNote-Application,
CNote-PS2-ModdingTool, CNote-Website, Mali-Driver-Patch, Mind-Tree-Application, VSCode-S11,
ViceCity-Debugger) și în Mind-Tree-Vault. Dacă-l schimbi într-unul, schimbă-l în toate.

### Două copii: niciodată nu presupune care e mai nouă

Proiectele trăiesc în două locuri — SSD-ul extern (Samsung T7, `/mnt/ssd/Projects/...` =
`/mnt/media_rw/542A-FD0B/Projects/...`) și tableta (`/root/...` sau
`/mnt/sdcard/Documents/...`) — și **nu** se sincronizează automat.

Pe 2026-10-13, la îmbinarea celor două copii de ViceCity-Debugger, s-a văzut că divergența nu e
simetrică: **codul** de pe tabletă era cu 3 zile înainte, dar **documentația** de pe SSD era cu 94
de linii (`INDEX.md`) și 149 (`STATUS.md`) înainte — inclusiv o sesiune întreagă pe care tableta
n-o avea. Ambele direcții aveau conținut unic, în același proiect, în același moment. Motivul:
sesiunile editau documentația unde porneau (SSD) și codul unde se compilează (tabletă).

Deci, înainte de orice copiere, `reset --hard` sau merge între copii:
1. `git status --porcelain` și `git log` în **ambele** copii;
2. compară **fișier cu fișier** (`find | sort` + `comm`), nu doar commit-urile;
3. pentru fișierele modificate în ambele, `diff` și îmbină — niciodată suprascriere oarbă;
4. preferă `git fetch <cealaltă cale>` + merge în loc de `cp -a` — git vede ce pierzi, `cp` nu.

Un `cp -a` orb a șters deja muncă reală o dată: 2026-09-29, `bootHdd()` necomis din
`MainActivityRuntime.kt`, recuperat din `javap -c` al unui `.class` vechi.

### Recuperare de date: confirmă cu două metode independente

Pe 2026-10-13, un `diff -rq` între două copii ale vaultului a **ratat complet** un fișier
(`03 Jurnal/2026-10-12.md`, 138 de linii, necomis, existent într-un singur loc). A fost prins abia
la a doua verificare, cu `find | sort` + `comm -23`.

Când recuperezi sau migrezi date: **confirmă cu două metode independente** înainte să ștergi sau să
suprascrii, și ține backup-urile până confirmă Andrei că e bine.

### Mind-Tree-Vault e în `Documents`, pe sdcard (Andrei, 2026-12-01)

Andrei: „MIND TREE ESTE IN DOCUMENTS IN SDCARD”. Pe tabletă, vaultul se citește și se editează
**doar** în `/mnt/sdcard/Documents/Mind-Tree-Vault`. Nu se clonează în altă parte: nici în
`/root/Projects/`, nici în scratchpad, nici în `/tmp`. Pe 2026-12-01 a fost clonat greșit în
`/root/Projects/Mind-Tree-Vault/`, deși copia era deja în Documents.

Fluxul, totul în copia din Documents: `fsck` (vezi regula de mai jos) → `git pull --ff-only` →
editare → commit → push. GitHub API e doar rezerva, când copia din Documents nu e accesibilă
(de ex. o sesiune pe alt calculator); nici atunci nu faci o clonă nouă.

### Mind-Tree-Vault: verifică integritatea înainte de push/pull

Vaultul are o copie locală la `/mnt/sdcard/Documents/Mind-Tree-Vault`, pe FUSE. Pe 2026-10-13 baza
ei de obiecte git era **coruptă**: 255 de blob-uri și 26 de arbori lipsă, `.git` ajunsese la 709 KO
în loc de ~106 MO. Un `push` de acolo ar fi urcat istorie incompletă; un `pull` sau `reset --hard`
ar fi șters muncă necomisă.

- **Înainte de orice `push`/`pull` în copia locală**:
  `git -C <vault> fsck --no-progress --no-dangling`. Dacă apar `missing blob` / `missing tree`,
  **oprește-te și raportează** — nu încerca să repari pe loc.
- Recuperarea care a mers: backup la fișierele de lucru pe stocare reală (`/root`, nu FUSE) →
  clonă curată din GitHub → comparație fișier cu fișier (vezi regula de mai sus) → reaplici doar
  diferențele reale de conținut → push.
- **GitHub e sursa de adevăr** pentru vault, nu copia de pe tabletă.
- Jurnalul și notele de proiect se editează în copia din `Documents` (regula de mai sus), după
  `fsck`. **GitHub API** e doar rezerva, când copia aceea nu e accesibilă.

### Unde se lucrează pe tabletă: `/root/Projects/` (Andrei, 2026-11-26)

Andrei: „nu le mai înșira pe toate tableta unde te apucă, ai un folder în root Projects, acolo se întâmplă tot”.

Tot ce produce lucrul pe tabletă și nu e sursă din repo merge în **`/root/Projects/<proiect>/`**: capturi de test
(ss-uri din emulator / aplicație), dump-uri de memorie, log-uri, build-uri și copii de build, binare de test, unelte
descărcate, scripturi de o zi. **Nu** în `/tmp`, nu în scratchpad-ul sesiunii Claude, nu în `/root/Documents`, nu în
`Download/` sau alte foldere ale tabletei. Excepție: doar ce cere Andrei explicit în alt loc (ex. `CNOTE.ELF` în
`Documents/PlayStation 2/Games`, APK-ul de instalat).

- Folderele: `ps2/` = CNote-PS2-ModdingTool, `vscode-s11/` = VSCode-S11; restul `/root/Projects/<Nume-Proiect>/`,
  create la nevoie.
- În folder, pe tipuri: `screenshots/`, `dumps/`, `logs/`, `build/` (copii de build), `scripts/`, `tools/`.
- Copiile de build care nu se pot face pe SSD (exFAT: fără symlink-uri, noexec — ex. ViceCity-Debugger/ARMSX2) stau
  tot aici, în `/root/Projects/<proiect>/build/`, nu în `/root/Documents`.

### Nu testa tu pe dispozitivul lui Andrei — trimite-i notificare (Andrei, 2026-12-15)

Andrei: „nu mai testa tu, consumi tokene; când e ceva de testat, îmi dai notificare pe telefon și testez eu”.
Nu naviga prin aplicație/telefon/tabletă/emulator prin adb (`screencap`, `input tap`, `uiautomator`, lansări de
aplicații, parcurs de ecrane) ca să verifici o modificare, decât dacă cere el explicit. Verifici ce se poate fără
dispozitiv (compilare, teste unitare, randări locale ale figurilor/fișierelor), comiți + pushezi, apoi trimiți o
**notificare pe telefon** (tool-ul `PushNotification`) cu ce are de testat, scurt: ce ecran, ce ar trebui să vadă.
Instalarea unui build pe dispozitiv (`installDebug`) e în regulă dacă el a dat adb-ul; testarea în sine rămâne a lui.

### Serverul de acasă: `192.168.1.131` (Andrei, 2026-12-26)

Andrei: „aici Termux o să moară, am server la IP-ul 192.168.1.131”. Android omoară Termux când rămâne fără RAM (de ex. cu un joc
pornit), cu tot cu sesiunea Claude și procesele ei din fundal.

- **Ce durează sau trebuie să supraviețuiască** (watch-uri, înregistrări de loguri, așteptări lungi) rulează pe server, nu în Termux.
- **Acces:** `ssh andrei@192.168.1.131` (cheie SSH, `sudo` fără parolă). `mediaserver`, Debian 13, x86-64, 15 GB RAM.
- **Pornire:** `sudo systemd-run --unit=<nume> -p User=andrei --setenv=HOME=/home/andrei bash <script>`, ca să nu depindă de conexiunea SSH.
  Fișierele stau în `~/<proiect>/{scripts,logs}`.
- **adb** e instalat pe server, cu cheia lui proprie; tableta/telefonul trebuie împerecheate o dată (Depanare wireless → cod de asociere).
- **Atenție:** pe el rulează CNote-Media (Jellyfin, Caddy, în Docker). Nu opri și nu modifica serviciile acelea din alt proiect.

### La finalul oricărui task

- **Jurnal**: `03 Jurnal/YYYY-MM-DD.md` în `CNote-Hulk/Mind-Tree-Vault` — brut, detaliat, fără
  prescurtare.
- **Nota de proiect** `02 Proiecte/<Proiect>/<Proiect>.md`, ori de câte ori se schimbă ceva
  semnificativ: stadiu curent, decizii cheie, probleme deschise.
- **`03 Jurnal/_Index.md`** — adaugă linia zilei. Verificatorul `_Tools/vault_brief.py` o reclamă
  altfel ca „lipsește din `03 Jurnal/_Index`".
- **`INDEX.md`** și **`STATUS.md`** locale, dacă s-au schimbat fișiere sau stadiul proiectului.
- **Puncte închise**: dacă ai terminat ceva marcat deschis („de făcut / de reluat / pas următor / TODO”) într-un jurnal vechi, editează paragraful acela cu `rezolvat AAAA-LL-ZZ` (sau `[x]`); task-urile persistente se bifează în `00 Task-uri.md` din vault.
- **Commit ȘI push automat**, fără să întrebi (Andrei, 2026-08-21: „commit and push automatically
  at every project, no more asking").

**Indexurile din vault (Andrei, 2026-12-01, după raportul zilnic):** când scrii jurnalul unei zile noi (`03 Jurnal/AAAA-LL-ZZ.md`), adaugă în același pas linia ei în `03 Jurnal/_Index.md` (cronologic, rezumat scurt); dacă ziua e deja listată, completeaz-o cu ce ai lucrat. Când un proiect devine terminat/complet sau trece pe pauză, schimbă în același pas și `status:` din frontmatter-ul notei (`complet` pentru terminat — verificatorul nu acceptă `terminat` —, `pauză` pentru pe pauză), și secțiunea lui din `02 Proiecte/_Index.md` (Active → Complete / Pe pauză). Frontmatter-ul și `_Index`-ul trebuie să spună mereu același lucru.

### Push din sandbox-ul Termux/proot

PAT-ul GitHub e în `~/.git-credentials` (`git config --global credential.helper store`), format
`https://<user>:<TOKEN>@github.com`. Dacă lipsește sau push-ul eșuează pe autentificare, **cere
unul nou lui Andrei** — nu-l genera și nu-l scrie tu.

Dacă git refuză cu „dubious ownership" (repo deținut de alt uid — tipic pe `/mnt/sdcard`):
`git config --global --add safe.directory <cale>`.