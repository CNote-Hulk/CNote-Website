/* ─────────────────────────────────────────
   FILE: discordPlay.js
   DESCRIPTION: CNote Play → the Discord server's #game-nights channel (2026-12-02).
   Posts through a channel webhook (env DISCORD_PLAY_WEBHOOK; nothing happens without it):
     - a game night starts (the emulator opened a session),
     - the results of each batch the emulator sends (fights, races, arcade runs),
     - the night's summary when a session ends (owner ends it, or the next game closes it).
   English only, like the server. Names come from players, so mentions are disabled and
   Discord markdown in them is escaped. Fire-and-forget: a Discord outage never touches play.js.
   ───────────────────────────────────────── */

const SITE = process.env.PUBLIC_SITE_URL || 'https://consolenotebook.com';
const WHITE = 0xFFFFFF;
const GOLD = 0xE8C25A;

const sessionUrl = (slug) => `${SITE}/html/pages/community.html#retro/session/${encodeURIComponent(slug)}`;
const md = (s) => String(s ?? '').replace(/([\\*_~`|>#\[\]()@])/g, '\\$1');

async function send(payload) {
    const url = process.env.DISCORD_PLAY_WEBHOOK;
    if (!url) return;
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'CNote Play', allowed_mentions: { parse: [] }, ...payload }),
        });
        if (!res.ok) console.error('[discordPlay] webhook', res.status);
    } catch (err) {
        console.error('[discordPlay] webhook:', err.message);
    }
}

/** A game started in the emulator and opened a new session. */
function sessionStarted({ host, game, slug }) {
    return send({
        embeds: [{
            color: WHITE,
            author: { name: 'GAME NIGHT · LIVE' },
            title: `🎮 ${host} started ${game}`.slice(0, 250),
            url: sessionUrl(slug),
            description: 'Watch the fight live, with the scoreboard, on CNote → Community → Retro Gaming.',
        }],
    });
}

/** One finished match as a line, or '' for kinds that are not worth a post. */
function resultLine(kind, data, p1Name, p2Name) {
    const d = data || {};
    const n1 = md(p1Name || 'P1');
    const n2 = d.vs_cpu ? 'CPU' : md(p2Name || 'P2');
    const ch = (c) => (c ? ` *(${md(c)})*` : '');
    if ((kind === 'fight' || kind === 'race') && (d.winner === 1 || d.winner === 2)) {
        const score = Array.isArray(d.rounds) ? `${d.rounds[0]}–${d.rounds[1]}` : '🏁';
        const left = `${d.winner === 1 ? '**' + n1 + '**' : n1}${ch(d.p1_char)}`;
        const right = `${d.winner === 2 ? '**' + n2 + '**' : n2}${ch(d.p2_char)}`;
        return `${kind === 'race' ? '🏎️' : '⚔️'} ${left}  \`${score}\`  ${right}`;
    }
    if (kind === 'arcade_run') {
        const who = md((d.player === 2 ? p2Name : p1Name) || 'P1');
        return d.cleared
            ? `🏆 **${who}** cleared Arcade${ch(d.char)}!`
            : `🕹️ **${who}** reached fight ${d.reached}/8 in Arcade${ch(d.char)}`;
    }
    if (kind === 'race' && d.position) return `🏎️ **${md(p1Name || 'P1')}** finished #${d.position}`;
    return '';
}

/** New results from one batch the emulator sent; [items] = [{kind, data, p1_name, p2_name, game, slug}]. */
function results(items) {
    const lines = items.map((e) => resultLine(e.kind, e.data, e.p1_name, e.p2_name)).filter(Boolean);
    if (!lines.length) return Promise.resolve();
    const last = items[items.length - 1];
    let text = lines.slice(-10).join('\n');
    if (last.slug) text += `\n-# ${md(last.game || '')} · [scoreboard](<${sessionUrl(last.slug)}>)`;
    return send({ content: text.slice(0, 1900) });
}

/** A session ended: matches, the night's leader, the best arcade run. [boards] from buildBoards(). */
function sessionEnded({ title, slug, total, boards }) {
    if (!total) return Promise.resolve();
    const b = boards || {};
    const lead = (b.versus && b.versus[0]) || (b.races && b.races[0]) || (b.vs_cpu && b.vs_cpu[0]);
    const arc = b.arcade && b.arcade[0];
    const fields = [{ name: 'Matches', value: String(total), inline: true }];
    if (lead) fields.push({ name: 'Leader', value: `${md(lead.name)} · ${lead.wins}W ${lead.losses}L`, inline: true });
    if (arc) fields.push({ name: 'Furthest in Arcade', value: `${md(arc.name)} · ${arc.cleared ? 'cleared 🏆' : `fight ${arc.reached}/8`}`, inline: true });
    return send({
        embeds: [{ color: GOLD, author: { name: 'GAME NIGHT · ENDED' }, title: `🏁 ${title}`.slice(0, 250), url: sessionUrl(slug), fields }],
    });
}

module.exports = { sessionStarted, results, sessionEnded, resultLine };
