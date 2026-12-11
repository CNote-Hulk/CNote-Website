/* ─────────────────────────────────────────
   FILE: users.js
   DESCRIPTION: Public user profiles, user search, console
   list loading (with caching), and owned console management.
   ───────────────────────────────────────── */
/* ── REQUIRED IMPORTS — DO NOT REMOVE ──────
   If you add a new package:
     1. require() it here
     2. Add it to package.json dependencies
   ────────────────────────────────────────── */
const express = require('express');
const path = require('path');
const fs = require('fs');
const pool = require('../db');
const { authRequired, authOptional } = require('../middleware/auth');
const { getLevelFromXP } = require('../utils/gamification');
const { publicUrlForKey, deleteAttachment } = require('../utils/objectStorage');
const { parseVariant, variantOfGroup } = require('../utils/consoleVariants');
const { syncOwned, addConsole, removeConsole } = require('./collection');
const { toPublic: profileBackgroundOf, mobileOf: profileBackgroundMobileOf } = require('./profileBackground');

const router = express.Router();

// (2026-12-10) The box art of the last game played, from the games catalogue. The title comes
// from the game's file name on the stick ("Need for Speed - Most Wanted [Black Edition]"), not
// from the catalogue ("Need for Speed: Most Wanted"), so it is matched by trigram similarity on
// the console's shelf, after dropping tags in brackets. Cached per title: it never changes.
const LAST_GAME_CONSOLE = { ps2: 'playstation-2' };
const lastGameCoverCache = new Map();
function cleanGameTitle(t) {
    return String(t || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+-\s+/g, ': ')
        .replace(/\s+/g, ' ').trim();
}
// A catalogue key can point at a scan the upstream host no longer has (2026-12-11: Crash Bandicoot:
// The Wrath of Cortex, libretro "(Europe) (...) (v1.03).png" -> 404, while its Greatest Hits and
// Platinum rows load). Upstream keys are checked before use; ours (already mirrored) are trusted.
async function coverLoads(key) {
    const games = require('./games');
    if (!games.isUpstream(key)) return true;
    try {
        const r = await fetch(games.upstreamUrlFor(key), { method: 'HEAD', signal: AbortSignal.timeout(5000) });
        return r.ok;
    } catch {
        return false;
    }
}
async function lastGameCover(platform, title) {
    const consoleId = LAST_GAME_CONSOLE[platform || 'ps2'];
    const clean = cleanGameTitle(title);
    if (!consoleId || clean.length < 2) return null;
    const key = consoleId + '|' + clean.toLowerCase();
    if (lastGameCoverCache.has(key)) return lastGameCoverCache.get(key);
    // The best few, so a re-release ("(Greatest Hits)", "(Platinum)") can lend its box when the
    // closest row's cover is broken. The title shown stays the closest row's.
    const { rows } = await pool.query(
        `SELECT g.id, g.title, gp.cover_key, similarity(g.title, $2) AS s
           FROM games g JOIN game_platforms gp ON gp.game_id = g.id
          WHERE gp.console_id = $1 AND g.title % $2
          ORDER BY s DESC, (gp.cover_key IS NULL) LIMIT 5`,
        [consoleId, clean]);
    if (!rows.length || rows[0].s < 0.45) {
        // The file name often carries a brand the catalogue leaves out ("Disney/Pixar Cars" vs
        // "Cars", 2026-12-11): the catalogue title found whole, as words, inside ours. Longest first,
        // so "Cars Race-O-Rama" would still beat "Cars"; re-releases ("Cars (Platinum)") count as
        // the same title, after it, to lend a box when its own is broken. s passes the check below.
        const r2 = await pool.query(
            `SELECT g.id, g.title, gp.cover_key, 1 AS s
               FROM games g JOIN game_platforms gp ON gp.game_id = g.id
              WHERE gp.console_id = $1 AND length(g.title) >= 4
                AND strict_word_similarity(regexp_replace(g.title, '\\s*\\(.*\\)$', ''), $2) >= 0.9
              ORDER BY strict_word_similarity(regexp_replace(g.title, '\\s*\\(.*\\)$', ''), $2) DESC,
                       length(regexp_replace(g.title, '\\s*\\(.*\\)$', '')) DESC,
                       (g.title LIKE '%(%'), (gp.cover_key IS NULL) LIMIT 5`,
            [consoleId, clean]);
        if (r2.rows.length) rows.splice(0, rows.length, ...r2.rows);
    }
    let hit = null;
    for (const r of rows) {
        if (r.s < 0.45) break;
        if (!r.cover_key || !(await coverLoads(r.cover_key))) continue;
        hit = { game_id: r.id, title: rows[0].title,
                cover_url: require('./games').coverUrlFor(r.cover_key, r.id, consoleId) };
        break;
    }
    if (lastGameCoverCache.size > 500) lastGameCoverCache.clear();
    lastGameCoverCache.set(key, hit);
    return hit;
}

// GET /api/users/count — Return total active user count (for community card)
router.get('/active-count', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT COUNT(DISTINCT user_id) 
            FROM user_sessions 
            WHERE is_active = true 
            AND last_activity > NOW() - INTERVAL '5 minutes'
        `);
        res.json({ success: true, count: parseInt(result.rows[0].count) });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// GET /api/users/search — Search users by partial username match
router.get('/users/search', authRequired, async (req, res) => {
    try {
        const query = (req.query.q || '').trim();
        if (query.length < 2) {
            return res.json({ success: true, users: [] });
        }

        // Sanitize: keep only letters, numbers, underscores, dots, hyphens, spaces
        const safeQuery = query.replace(/[^\p{L}\p{N}_.\- ]/gu, '').trim();
        if (safeQuery.length < 2) {
            return res.json({ success: true, users: [] });
        }

        const result = await pool.query(
            `SELECT id, username, avatar, bio
             FROM users
             WHERE LOWER(username) LIKE LOWER($1)
             AND id != $2
             ORDER BY username ASC
             LIMIT 20`,
            [`%${safeQuery}%`, req.user.id]
        );

        res.json({
            success: true,
            users: result.rows.map(u => ({
                id: u.id,
                username: u.username,
                avatar: u.avatar || '',
                bio: (u.bio || '').substring(0, 80)
            }))
        });
    } catch (err) {
        console.error('User search error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// GET /api/users/:username — Public user profile with favorites, owned consoles, friend count
router.get('/users/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const result = await pool.query(
            `SELECT id, username, email, bio, avatar, favorite_consoles, owned_consoles, role, created_at, profile_background, profile_background_game, profile_background_focus, profile_background_mobile, profile_background_mobile_game, profile_background_mobile_focus,
                    social_discord, social_twitter, social_youtube, social_instagram,
                    show_email, show_stats, show_friends, show_social_links, xp
             FROM users WHERE LOWER(username) = LOWER($1)`,
            [username]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Utilizatorul nu a fost gasit.' });
        }

        const user = result.rows[0];

        // Ranked, not just listed: the order is the user's own, dragged into place, and the
        // first entry is what the profile card shows. NULLS LAST so a row that predates the
        // column falls in behind the ranked ones instead of jumping to the top.
        const favResult = await pool.query(
            'SELECT console_id FROM user_favorites WHERE user_id = $1 ORDER BY position NULLS LAST, id',
            [user.id]);
        const ownedResult = await pool.query(
            'SELECT console_id FROM user_owned_consoles WHERE user_id = $1 ORDER BY position NULLS LAST, id',
            [user.id]);
        const variantResult = await pool.query(
            'SELECT variant FROM user_owned_variants WHERE user_id = $1 ORDER BY created_at', [user.id]);
        const friendCount = await pool.query(
            'SELECT COUNT(*) AS count FROM friends WHERE user1_id = $1 OR user2_id = $1',
            [user.id]
        );
        // (2026-12-10) Last game played on one of the user's linked consoles (CNote on the PS2
        // memory card writes it, CNote Link reports it with the heartbeat — routes/devices.js).
        // Shown with the stats, so show_stats = false hides it too.
        let lastGame = null;
        if (user.show_stats !== false) {
            try {
                const lg = await pool.query(
                    `SELECT last_game_serial, last_game_title, last_game_at, platform, model, region, name
                       FROM connected_consoles
                      WHERE user_id = $1 AND token_hash IS NOT NULL AND last_game_serial <> ''
                      ORDER BY last_game_at DESC NULLS LAST LIMIT 1`,
                    [user.id]);
                const r = lg.rows && lg.rows[0];
                if (r) {
                    lastGame = {
                        serial: r.last_game_serial,
                        title: r.last_game_title || '',
                        played_at: r.last_game_at,
                        console: { platform: r.platform || 'ps2', model: r.model || '', region: r.region || '', name: r.name || '' },
                        cover_url: null,
                        catalogue_title: null,
                    };
                    try {
                        const cover = await lastGameCover(r.platform, r.last_game_title);
                        if (cover) { lastGame.cover_url = cover.cover_url; lastGame.catalogue_title = cover.title; }
                    } catch (e) {
                        console.error('Last game cover:', e.message); // the card falls back to a plain one
                    }
                }
            } catch (e) {
                console.error('User profile last game:', e.message); // the profile still loads
            }
        }
        res.json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                email: user.show_email === true ? (user.email || '') : '',
                show_email: user.show_email === true,
                bio: user.bio || '',
                avatar: user.avatar || '',
                favorite_consoles: user.favorite_consoles || '',
                owned_consoles: user.owned_consoles || '',
                favorite_console_ids: favResult.rows.map(r => r.console_id),
                owned_console_ids: ownedResult.rows.map(r => r.console_id),
                // (2026-11-26) the lines owned: "playstation-2|PS2 Slim" (utils/consoleVariants.js)
                owned_variants: variantResult.rows.map(r => r.variant),
                // (2026-11-26) full-page background of the profile: game artwork, or null
                profile_background: profileBackgroundOf(user),
                // portrait slot for phones; null = use profile_background there too
                profile_background_mobile: profileBackgroundMobileOf(user),
                friend_count: user.show_friends !== false ? parseInt(friendCount.rows[0].count) : null,
                role: user.role || 'user',
                created_at: user.created_at,
                social_discord: user.show_social_links !== false ? (user.social_discord || '') : '',
                social_twitter: user.show_social_links !== false ? (user.social_twitter || '') : '',
                social_youtube: user.show_social_links !== false ? (user.social_youtube || '') : '',
                social_instagram: user.show_social_links !== false ? (user.social_instagram || '') : '',
                show_stats: user.show_stats !== false,
                show_friends: user.show_friends !== false,
                show_social_links: user.show_social_links !== false,
                level: user.show_stats !== false ? getLevelFromXP(user.xp) : null,
                last_game: lastGame
            }
        });
    } catch (err) {
        console.error('User profile error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// GET /api/users/id/:id — Minimal user profile by numeric ID
router.get('/users/id/:id', async (req, res) => {
    try {
        const userId = parseInt(req.params.id, 10);
        const result = await pool.query(
            `SELECT id, username, bio, avatar, favorite_consoles, owned_consoles, created_at
             FROM users WHERE id = $1`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Utilizatorul nu a fost gasit.' });
        }

        const user = result.rows[0];
        res.json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                bio: user.bio || '',
                avatar: user.avatar || '',
                created_at: user.created_at
            }
        });
    } catch (err) {
        console.error('User profile by ID error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// GET /api/users/:username/friends — Public friends list for a user
router.get('/users/:username/friends', async (req, res) => {
    try {
        const { username } = req.params;
        const userResult = await pool.query('SELECT id FROM users WHERE LOWER(username) = LOWER($1)', [username]);

        if (userResult.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Utilizatorul nu a fost gasit.' });
        }

        const userId = userResult.rows[0].id;
        const result = await pool.query(
            `SELECT u.id, u.username, u.avatar
             FROM friends f
             JOIN users u ON (
                (f.user1_id = $1 AND u.id = f.user2_id) OR
                (f.user2_id = $1 AND u.id = f.user1_id)
             )
             ORDER BY f.created_at DESC`,
            [userId]
        );

        res.json({ success: true, friends: result.rows });
    } catch (err) {
        console.error('User friends error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

let _cachedConsoleList = null; // In-memory cache for console list

/**
 * loadConsoleList
 * @description Loads and parses consoles-en.json from the frontend data folder.
 *              Tries multiple candidate paths and strips UTF-8 BOM if present.
 * @returns {Array|null}
 */
function loadConsoleList() {
    const candidates = [
        path.join(__dirname, '..', '..', 'frontend', 'js', 'data', 'consoles-en.json'),
        path.resolve(__dirname, '..', '..', 'frontend', 'js', 'data', 'consoles-en.json'),
        path.resolve(process.cwd(), 'frontend', 'js', 'data', 'consoles-en.json')
    ];
    for (const p of candidates) {
        try {
            if (fs.existsSync(p)) {
                let raw = fs.readFileSync(p, 'utf8');
                // Strip UTF-8 BOM if present
                if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
                const parsed = JSON.parse(raw);
                const data = Array.isArray(parsed)
                    ? parsed
                    : (Array.isArray(parsed?.consoles) ? parsed.consoles : []);

                return data
                    .map(c => ({
                        id: String(c?.id || '').trim(),
                        name: String(c?.name || c?.nume || '').trim()
                    }))
                    .filter(c => c.id && c.name)
                    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
            }
        } catch (err) {
            console.error('Console list parse error at', p, err.message);
        }
    }
    console.warn('consoles-en.json not found. Tried:', candidates.join(', '));
    return [];
}

// GET /api/consoles/list — Return full console list (cached after first load)
router.get('/consoles/list', async (req, res) => {
    try {
        if (!_cachedConsoleList) {
            _cachedConsoleList = loadConsoleList();
        }
        res.json({ success: true, consoles: _cachedConsoleList });
    } catch (err) {
        console.error('Console list error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// GET /api/owned-consoles — Get current user’s owned console IDs
router.get('/owned-consoles', authRequired, async (req, res) => {
    try {
        const result = await pool.query('SELECT console_id FROM user_owned_consoles WHERE user_id = $1', [req.user.id]);
        const variants = await pool.query('SELECT variant FROM user_owned_variants WHERE user_id = $1 ORDER BY created_at', [req.user.id]);
        // variants (2026-11-26): which line of each console - "playstation-2|PS2 Slim".
        res.json({ success: true, consoles: result.rows.map(r => r.console_id), variants: variants.rows.map(r => r.variant) });
    } catch (err) {
        console.error('Owned consoles GET error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// `users.owned_consoles` (CSV), user_owned_consoles / _variants / _models are all rebuilt from the
// collection by routes/collection.js syncOwned() (2026-11-27) - one writer, so they cannot drift.

/** The line a console_models code belongs to, as a variant key (null if unknown). */
async function variantOfModel(consoleId, code) {
    const { rows } = await pool.query('SELECT console FROM console_models WHERE code = $1 LIMIT 1', [code]);
    return rows.length ? variantOfGroup(consoleId, rows[0].console) : null;
}

// ── My Space ────────────────────────────────────────────
// The per-user half of a console page: do I own it, is it a favourite, which hardware revision is
// mine, and my own photos of it. Readable for any user (the website shows it read-only on a public
// profile); writable only by the owner, and only from the app - the website has no editor for it.

// GET /api/my-space/:consoleId — optionally ?userId= to read someone else's, read-only
//
// authOptional, not nothing: the route stays public so a profile page can show someone's My Space
// without a session, but it has to decode a token when one IS sent. Without it req.user was never
// populated, so the app - which asks about its own space and sends no userId - got a 400 every
// time and fell back to empty defaults. Owned consoles looked unticked and saved models looked
// lost, while the database had both all along.
router.get('/my-space/:consoleId', authOptional, async (req, res) => {
    const consoleId = String(req.params.consoleId || '').trim();
    const userId = parseInt(req.query.userId, 10) || (req.user && req.user.id);
    if (!consoleId) return res.status(400).json({ success: false, error: 'Console invalid.' });
    if (!userId) return res.status(400).json({ success: false, error: 'User necunoscut.' });

    try {
        const [owned, favourite, models, photos, note] = await Promise.all([
            pool.query('SELECT 1 FROM user_owned_consoles WHERE user_id = $1 AND console_id = $2',
                [userId, consoleId]),
            pool.query('SELECT 1 FROM user_favorites WHERE user_id = $1 AND console_id = $2',
                [userId, consoleId]),
            pool.query('SELECT model_code FROM user_owned_models WHERE user_id = $1 AND console_id = $2 ORDER BY created_at',
                [userId, consoleId]),
            pool.query('SELECT id, image_key FROM user_console_photos WHERE user_id = $1 AND console_id = $2 ORDER BY created_at',
                [userId, consoleId]),
            pool.query('SELECT note FROM user_console_notes WHERE user_id = $1 AND console_id = $2',
                [userId, consoleId]),
        ]);
        res.json({
            success: true,
            owned: owned.rowCount > 0,
            favourite: favourite.rowCount > 0,
            modelCodes: models.rows.map(r => r.model_code),
            photos: photos.rows.map(r => ({ id: r.id, url: publicUrlForKey(r.image_key) })),
            note: (note.rows[0] && note.rows[0].note) || '',
        });
    } catch (err) {
        console.error('My space GET error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// POST /api/my-space/:consoleId/photos — your own photos of your own console.
//
// Takes the storage key, not the bytes: the client already uploaded straight to R2 through the
// presigned-URL flow (POST /api/uploads/presign, kind "myspace"), so the file never passes through
// this process. All that is left is recording that it belongs to this user and this console.
router.post('/my-space/:consoleId/photos', authRequired, async (req, res) => {
	const consoleId = String(req.params.consoleId || '').trim();
	const key = String(req.body.key || '').trim();
	if (!consoleId) return res.status(400).json({ success: false, error: 'Console invalid.' });
	// Pinned to the prefix the presign route hands out, and to this user's own id inside it. Without
	// that check a client could file any object in the bucket - someone else's avatar, a listing
	// photo - as a photo of their console.
	if (!key.startsWith(`my-space/photo/${req.user.id}/`)) {
		return res.status(400).json({ success: false, error: 'Cheie invalida.' });
	}

	try {
		// A shelf, not an album: a cap keeps one console's page from becoming an unbounded feed.
		const count = await pool.query(
			'SELECT COUNT(*)::int AS n FROM user_console_photos WHERE user_id = $1 AND console_id = $2',
			[req.user.id, consoleId]
		);
		if (count.rows[0].n >= 12) {
			return res.status(400).json({ success: false, error: 'Maxim 12 poze pentru o consola.' });
		}
		const row = await pool.query(
			'INSERT INTO user_console_photos (user_id, console_id, image_key) VALUES ($1, $2, $3) RETURNING id, image_key',
			[req.user.id, consoleId, key]
		);
		res.json({
			success: true,
			photo: { id: row.rows[0].id, url: publicUrlForKey(row.rows[0].image_key) },
		});
	} catch (err) {
		console.error('My space photo POST error:', err);
		res.status(500).json({ success: false, error: 'Internal error.' });
	}
});

// DELETE /api/my-space/photos/:id — removes the row AND the object behind it.
//
// The WHERE clause carries user_id, so the id alone is not enough to delete someone else's photo.
router.delete('/my-space/photos/:id', authRequired, async (req, res) => {
	const id = parseInt(req.params.id, 10);
	if (!id) return res.status(400).json({ success: false, error: 'Poza invalida.' });
	try {
		const row = await pool.query(
			'DELETE FROM user_console_photos WHERE id = $1 AND user_id = $2 RETURNING image_key',
			[id, req.user.id]
		);
		if (!row.rowCount) return res.status(404).json({ success: false, error: 'Poza nu exista.' });
		// Best effort: the row is gone either way, and a stranded object is a smaller problem than
		// a 500 on an operation the user already saw succeed.
		deleteAttachment(row.rows[0].image_key).catch(() => {});
		res.json({ success: true });
	} catch (err) {
		console.error('My space photo DELETE error:', err);
		res.status(500).json({ success: false, error: 'Internal error.' });
	}
});

// PUT /api/my-space/order — drag-to-rank one of the two collections.
//
// The whole list arrives at once, unlike the per-field writes elsewhere in My Space: a reorder
// IS the whole list, there is no smaller unit of it, and sending "console X moved to 3" would
// still need every other row rewritten to mean anything.
//
// Ids are matched against what the user already has rather than inserted, so a list containing
// something they do not own reorders nothing instead of silently granting it.
router.put('/my-space/order', authRequired, async (req, res) => {
	const list = String(req.body.list || '').trim();
	const ids = Array.isArray(req.body.consoleIds) ? req.body.consoleIds : null;
	const table = list === 'owned' ? 'user_owned_consoles'
		: list === 'favourite' ? 'user_favorites' : null;
	if (!table) return res.status(400).json({ success: false, error: 'Lista invalida.' });
	if (!ids) return res.status(400).json({ success: false, error: 'Ordine invalida.' });

	try {
		const clean = ids.map(id => String(id).trim()).filter(Boolean);
		await pool.query(
			`UPDATE ${table} t SET position = v.pos
			   FROM (SELECT * FROM UNNEST($2::text[], $3::int[]) AS u(console_id, pos)) v
			  WHERE t.user_id = $1 AND t.console_id = v.console_id`,
			[req.user.id, clean, clean.map((_, i) => i)]
		);
		res.json({ success: true });
	} catch (err) {
		console.error('My space order error:', err);
		res.status(500).json({ success: false, error: 'Internal error.' });
	}
});

// PUT /api/my-space/:consoleId — owned / favourite / which revision. App-only by design.
router.put('/my-space/:consoleId', authRequired, async (req, res) => {
    const consoleId = String(req.params.consoleId || '').trim();
    if (!consoleId) return res.status(400).json({ success: false, error: 'Console invalid.' });
    const { owned, favourite, modelCode, modelOwned, note } = req.body;

    try {
        // (2026-11-27) Ownership lives in the collection (routes/collection.js): ticking adds a
        // console row there, unticking removes that console's rows; syncOwned() below rebuilds
        // user_owned_consoles / _variants / _models from it.
        if (typeof owned === 'boolean') {
            if (owned) await addConsole(req.user.id, consoleId);
            else await removeConsole(req.user.id, consoleId);
        }
        if (typeof favourite === 'boolean') {
            if (favourite) {
                await pool.query(
                    'INSERT INTO user_favorites (user_id, console_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
                    [req.user.id, consoleId]
                );
            } else {
                await pool.query('DELETE FROM user_favorites WHERE user_id = $1 AND console_id = $2',
                    [req.user.id, consoleId]);
            }
        }
        // One revision at a time, as a toggle: the client sends the chip that was tapped and
        // whether it is now on, so two devices editing different revisions cannot overwrite each
        // other the way sending the whole list would.
        if (modelCode) {
            const code = String(modelCode).trim();
            if (code && modelOwned === false) {
                await pool.query(
                    'DELETE FROM user_owned_models WHERE user_id = $1 AND console_id = $2 AND model_code = $3',
                    [req.user.id, consoleId, code]
                );
                // The collection row naming that revision forgets it too, or the sync would bring it back.
                await pool.query(
                    "UPDATE user_collection_items SET model = NULL, updated_at = NOW() WHERE user_id = $1 AND category = 'consola' AND console_id = $2 AND model = $3",
                    [req.user.id, consoleId, code]);
            } else if (code) {
                await pool.query(
                    'INSERT INTO user_owned_models (user_id, console_id, model_code) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
                    [req.user.id, consoleId, code]
                );
                // Owning a revision means owning that console, of its line (SCPH-90004 -> PS2 Slim):
                // the collection gets (or fills in) a console row for it.
                const v = await variantOfModel(consoleId, code);
                await addConsole(req.user.id, consoleId, v, code);
            }
        }
        // Present-or-absent, like every other field here: omitting it leaves what is stored
        // alone, and an explicit empty string is how you clear it. Upsert rather than
        // insert-then-update, so the first note and the hundredth take the same path.
        if (typeof note === 'string') {
            const trimmed = note.trim().slice(0, 2000);
            if (trimmed) {
                await pool.query(
                    `INSERT INTO user_console_notes (user_id, console_id, note, updated_at)
                     VALUES ($1, $2, $3, now())
                     ON CONFLICT (user_id, console_id)
                     DO UPDATE SET note = EXCLUDED.note, updated_at = now()`,
                    [req.user.id, consoleId, trimmed]
                );
            } else {
                await pool.query('DELETE FROM user_console_notes WHERE user_id = $1 AND console_id = $2',
                    [req.user.id, consoleId]);
            }
        }

        // Revisions only mean anything while you own the console; dropping ownership clears them
        // rather than leaving orphans that reappear if you ever tick it again.
        if (owned === false) {
            await pool.query('DELETE FROM user_owned_models WHERE user_id = $1 AND console_id = $2',
                [req.user.id, consoleId]);
            await pool.query('DELETE FROM user_owned_variants WHERE user_id = $1 AND console_id = $2',
                [req.user.id, consoleId]);
        }
        if (typeof owned === 'boolean' || modelCode) await syncOwned(req.user.id, req.app.get('io'));
        res.json({ success: true });
    } catch (err) {
        console.error('My space PUT error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

// PUT /api/owned-consoles — Replace the user’s entire owned-consoles list
// (2026-11-27) Kept for older clients (the site's Settings picker and the app's "Owned consoles"
// screen are gone; the collection replaced them). It edits the collection: consoles no longer in
// the list lose their console rows, new ones get a row (of the line given in `variants`, else the
// base line), and syncOwned() rebuilds the rest. Accessories and the ranking are untouched.
router.put('/owned-consoles', authRequired, async (req, res) => {
    try {
        const variantList = Array.isArray(req.body.variants)
            ? req.body.variants.map(parseVariant).filter(Boolean) : null;
        let consoles = req.body.consoles;
        if (variantList) {
            consoles = [...new Set([...(Array.isArray(consoles) ? consoles : []), ...variantList.map(v => v.consoleId)])];
        }
        if (!Array.isArray(consoles)) {
            return res.status(400).json({ success: false, error: 'Format invalid.' });
        }
        const wanted = [...new Set(consoles.map(c => String(c || '').trim()).filter(c => /^[a-z0-9-]{1,40}$/.test(c)))];

        const { rows } = await pool.query(
            "SELECT DISTINCT console_id FROM user_collection_items WHERE user_id = $1 AND category = 'consola' AND console_id IS NOT NULL",
            [req.user.id]);
        const have = new Set(rows.map(r => r.console_id));
        for (const c of have) if (!wanted.includes(c)) await removeConsole(req.user.id, c);
        for (const c of wanted) {
            if (have.has(c)) continue;
            const v = variantList && variantList.find(x => x.consoleId === c);
            await addConsole(req.user.id, c, v ? v.key : null);
        }
        await syncOwned(req.user.id, req.app.get('io'));
        res.json({ success: true });
    } catch (err) {
        console.error('Owned consoles PUT error:', err);
        res.status(500).json({ success: false, error: 'Internal error.' });
    }
});

module.exports = router;
