/* ─────────────────────────────────────────
   FILE: cnote-ps2-guides.js
   DESCRIPTION: The PS2 modding guides on the model pages, rewritten
   around CNote OS (2026-12-16, Andrei: "we only cover our own CNote").

   Every PS2 / PS2 Slim model gets:
     - MEMORY CARD / CNote OS — install CNote on a memory card;
     - HDD / CNote OS — only on the Fat models with an expansion bay,
       marked "In development".
   The old third-party write-ups (FreeMcBoot / OpenTuna / FreeHdBoot +
   OPL) are deleted for those models. FreeDVDBoot is only mentioned, in
   one line, on the models it is known to work on.

   Usage:
     node scripts/cnote-ps2-guides.js --show SCPH-90004   # print one model's guides
     node scripts/cnote-ps2-guides.js                     # dry run: what would change
     node scripts/cnote-ps2-guides.js --apply             # write to the database
   ───────────────────────────────────────── */
require('dotenv').config();
const { Pool } = require('pg');

const DOWNLOAD_URL = 'https://consolenotebook.com/download';
const VERSION = 'CNote OS 0.1';
const MC = 'MEMORY CARD';
const HDD = 'HDD';

// Model families. Codes come from the site's own model list (console_models).
const PROTO = ['SCPH-10000', 'SCPH-15000'];            // BIOS 1.00/1.01, PCMCIA slot — not supported yet
const PCMCIA = ['SCPH-18000'];                          // BIOS 1.20, PCMCIA slot — no expansion bay
const TESTED = { 'SCPH-90004': 'SCPH-90004 (PS2 Slim, BIOS 2.30)', 'SCPH-30004R': 'SCPH-30004 R (PS2 Fat)' };
// FreeDVDBoot: the models the site already listed as confirmed (all Slims; on the Fat line only these
// three, by DVD Player firmware). Mentioned only — users look it up themselves.
const FREEDVDBOOT_FAT = ['SCPH-30000', 'SCPH-30001R', 'SCPH-30004R'];

function family(code, line) {
	if (PROTO.includes(code)) return 'proto';
	if (PCMCIA.includes(code)) return 'pcmcia';
	if (line === 'PS2') return 'fat';
	if (/^SCPH-9000/.test(code)) return 'slim90';
	return 'slim';
}

function freeDvdBoot(code, fam) {
	return fam === 'slim' || fam === 'slim90' || FREEDVDBOOT_FAT.includes(code);
}

function step(heading, description) {
	return { heading, description, image_url: '' };
}

const TEXT = require('./cnote-ps2-guides.i18n');
const LANGS = ['ro', 'es', 'fr', 'it', 'de']; // translations; English is the canonical row

function memoryCardGuide(code, fam, line, L) {
	const p = { code, consoleName: line === 'PS2' ? L.consoleFat : L.consoleSlim, url: DOWNLOAD_URL };
	const title = L.mcTitle(p);
	if (fam === 'proto') {
		return { title, intro: L.protoIntro(p), steps: [step(L.inDev, L.protoStep(p))] };
	}
	const tested = Object.values(TESTED).join(` ${L.and} `);
	const steps = [
		step(L.hWhat, L.dWhat),
		step(L.hNeed, L.dNeed(p)),
		step(L.hFirst, L.dFirst + (freeDvdBoot(code, fam) ? L.dFirstDvd(p) : '')),
		step(L.hStick, L.dStick),
		step(L.hRun, L.dRun),
		step(L.hOther, L.dOther),
		step(L.hStart, fam === 'slim90' ? L.dStart90(p) : L.dStart),
		step(L.hHome, L.dHome),
		step(L.hPlay, L.dPlay),
		step(L.hMenu, L.dMenu),
		step(L.hNet, L.dNet({ ...p, network: fam === 'fat' ? L.netFat : L.netSlim })),
		step(L.hLink, L.dLink),
		step(L.hRemove, L.dRemove),
		step(L.hVerified, TESTED[code] ? L.verifiedYes({ ...p, tested: TESTED[code] }) : L.verifiedNo({ ...p, tested })),
	];
	const testedLine = TESTED[code] ? L.testedYes(p) : L.testedNo(p);
	return { title, intro: `${testedLine}\n\n${L.mcIntro(p)}`, steps };
}

function hddGuide(code, L) {
	return { title: L.hddTitle({ code }), intro: L.hddIntro, steps: [step(L.inDev, L.hddStep)] };
}

function guidesFor(code, line, lang = 'en') {
	const L = TEXT[lang];
	const fam = family(code, line);
	const out = [{ flash_type: MC, ...memoryCardGuide(code, fam, line, L) }];
	if (fam === 'fat') out.push({ flash_type: HDD, ...hddGuide(code, L) });
	return out.map(g => ({ ...g, firmware_version: VERSION }));
}

async function main() {
	const args = process.argv.slice(2);
	const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
	try {
		const { rows: models } = await pool.query(
			`SELECT code, console FROM console_models WHERE console IN ('PS2', 'PS2 Slim') ORDER BY code`);

		const show = args.indexOf('--show');
		if (show >= 0) {
			const code = args[show + 1];
			const m = models.find(r => r.code === code);
			if (!m) throw new Error(`no PS2 model ${code}`);
			const li = args.indexOf('--lang');
			for (const g of guidesFor(m.code, m.console, li >= 0 ? args[li + 1] : 'en')) {
				console.log(`\n=== ${g.flash_type} | ${g.firmware_version}\n# ${g.title}\n\n${g.intro}\n`);
				g.steps.forEach((s, i) => console.log(`## ${i + 1}. ${s.heading}\n${s.description}\n`));
			}
			return;
		}

		const codes = models.map(r => r.code);
		const { rows: old } = await pool.query(
			`SELECT model_code, flash_type, firmware_version FROM console_mod_tutorials WHERE model_code = ANY($1) ORDER BY model_code`, [codes]);
		const { rows: oldTr } = await pool.query(
			`SELECT count(*)::int AS n FROM console_mod_tutorials_translations t JOIN console_mod_tutorials m ON m.id = t.tutorial_id WHERE m.model_code = ANY($1)`, [codes]);
		const fresh = models.flatMap(m => guidesFor(m.code, m.console).map(g => ({ code: m.code, console: m.console, ...g })));
		console.log(`${models.length} PS2 models. Old guides to delete: ${old.length} (+ ${oldTr[0].n} translations). New guides: ${fresh.length} + ${fresh.length * LANGS.length} translations (${fresh.filter(g => g.flash_type === MC).length} memory card, ${fresh.filter(g => g.flash_type === HDD).length} HDD).`);
		if (!args.includes('--apply')) {
			console.log('Dry run. Add --apply to write.');
			return;
		}

		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			await client.query(`DELETE FROM console_mod_tutorials WHERE model_code = ANY($1)`, [codes]);
			for (const g of fresh) {
				const { rows: [row] } = await client.query(
					`INSERT INTO console_mod_tutorials (model_code, flash_type, firmware_version, title, intro, steps, updated_at)
					 VALUES ($1, $2, $3, $4, $5, $6, NOW()) RETURNING id`,
					[g.code, g.flash_type, g.firmware_version, g.title, g.intro, JSON.stringify(g.steps)]);
				for (const lang of LANGS) {
					const t = guidesFor(g.code, g.console, lang).find(x => x.flash_type === g.flash_type);
					await client.query(
						`INSERT INTO console_mod_tutorials_translations (tutorial_id, lang, title, intro, steps, updated_at)
						 VALUES ($1, $2, $3, $4, $5, NOW())`,
						[row.id, lang, t.title, t.intro, JSON.stringify(t.steps)]);
				}
			}
			await client.query('COMMIT');
			console.log('Written.');
		} catch (err) {
			await client.query('ROLLBACK');
			throw err;
		} finally {
			client.release();
		}
	} finally {
		await pool.end();
	}
}

main().catch(err => { console.error(err.message); process.exit(1); });
