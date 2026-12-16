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

function testedLine(code) {
	return TESTED[code]
		? `Tested on a real ${code}: yes.`
		: `Tested on a real ${code}: not yet. Expected to work the same as the tested models, not confirmed.`;
}

function verifiedOn(code) {
	if (TESTED[code]) {
		return `Tested hands-on on a real ${TESTED[code]}: install, CNote Home, Games from USB and from disc, the in-game menu, CNote Link.`;
	}
	const list = Object.values(TESTED).join(' and ');
	return `CNote is tested hands-on on a real ${list}. ${code} is not tested on real hardware yet: CNote picks the install method from the console's BIOS, so it is expected to work the same way, but it is not confirmed. If something goes wrong, tell us on the forum with your model and BIOS version (shown in the installer).`;
}

function memoryCardGuide(code, fam, line) {
	const consoleName = line === 'PS2' ? 'PS2 Fat' : 'PS2 Slim';
	const title = `Installing CNote OS on a memory card — ${consoleName} ${code}`;

	if (fam === 'proto') {
		return {
			title,
			intro: `In development. ${code} is one of the first PS2 models (BIOS 1.00/1.01), which needs its own install method. CNote does not install on it yet. This page will be updated when it does.`,
			steps: [step('In development', `The memory card install for ${code} is not ready yet. Every other PS2 model from SCPH-18000 onwards is supported.`)],
		};
	}

	const boots = fam === 'slim90'
		? `On a ${code} made from about 2008 (BIOS 2.30) CNote starts when you open the memory card in the PS2 Browser: turn the console on, go to Browser → the memory card with CNote, and CNote Home opens by itself. On an earlier ${code} (BIOS 2.20) CNote starts straight away when you turn the console on. The installer picks the right method for your BIOS by itself.`
		: `Turn the console on with the card in either slot: CNote Home opens by itself, instead of the PS2 Browser.`;

	const network = fam === 'fat'
		? 'Needs the official Network Adaptor in the expansion bay and a network cable to your router.'
		: 'Uses the console\'s built-in network port; plug a cable from it to your router.';

	const steps = [
		step('What you get',
			`CNote OS is our own system for the PS2, installed on a memory card. One program does it all: CNote Home, CNote Games (PS2 games from USB sticks, from discs and from a shared folder on your computer), File Manager, CNote Link (connects the console to your CNote account) and an in-game menu. No FreeMcBoot, OPL or uLaunchELF needed.`),
		step('What you need',
			`- A ${consoleName} ${code}.\n- A PS2 memory card (8 MB) with about 6.5 MB free: CNote takes most of the card, about 1.5 MB stays free for saves. Back up your saves first if the card is full, or use a card just for CNote.\n- A USB stick, formatted as exFAT.\n- CNOTE.ELF, from ${DOWNLOAD_URL}.\n- One way to start CNOTE.ELF the first time (next step).`),
		step('How to start CNOTE.ELF the first time',
			`A PS2 that is not modded cannot start a program from a USB stick by itself, so CNOTE.ELF needs a way in, only once:\n\n- Another PS2 that already has CNote. Run CNOTE.ELF there, pick "Install for other console" and prepare your card for this model (step 6). Then move the card to this console.\n- This console already has FreeMcBoot. Start CNOTE.ELF from uLaunchELF / wLaunchELF on the USB stick (mass:/CNOTE.ELF). CNote installs over FreeMcBoot.`
			+ (freeDvdBoot(code, fam)
				? `\n- FreeDVDBoot also works on many ${code} consoles (it depends on the DVD Player version). We don't cover it here; look it up yourself if you want to use it.`
				: '')),
		step('Prepare the USB stick',
			`1. Format the stick as exFAT.\n2. Copy CNOTE.ELF to the root of the stick.\n3. For games: make a folder DVD (DVD games) and a folder CD (CD games) and put the .iso files in them. Games larger than 4 GB work on exFAT.`),
		step('Run the installer',
			`Start CNOTE.ELF. The installer shows both memory card slots and what is on each card (CNote installed, free space). Pick the card with the D-pad and press X, then INSTALL → YES, INSTALL. Don't turn off the console or remove the card while it writes. If the card already has a system update (FreeMcBoot), it is replaced.`),
		step('Optional: prepare a card for another console',
			`In the installer, the third row ("FOR: This console") → X → pick the model the card is for (SCPH-9000x BIOS 2.30, Slim SCPH-7xxxx / early 9000x, Fat SCPH-5000x, Fat SCPH-18000 / 3000x-3900x). Then install as usual and put the card in that console.`),
		step('Start CNote', boots),
		step('CNote Home',
			`From Home you reach Games, File Manager, CNote Link and Settings. Move with the D-pad, X to open, O to go back.`),
		step('Play games',
			`Open Games. Switch tabs at the top with L1/R1:\n- USB: the games from the stick's DVD and CD folders. Two sticks at once work too.\n- DISC: the PS2 disc in the drive.\n- NET: games from a shared folder on your computer (next step).\nPick a game and press X.`),
		step('In-game menu',
			`While playing, press START + SELECT together: Resume, Restart game, Exit to CNote Home, Power off.`),
		step('Optional: games from your computer (NET)',
			`${network}\n\nOn the computer: share a folder (for example PS2) with DVD and CD folders inside, the .iso files in them. Windows 10/11: folder → Properties → Sharing → Advanced Sharing; use a local account with a password. Linux: a Samba share.\n\nOn the USB stick, create CNOTE/SMB.TXT:\n\nserver=192.168.1.10\nshare=PS2\nuser=yourname\npassword=yourpassword\n\nserver is your computer's IP address (ipconfig on Windows). Then open Games → NET.`),
		step('CNote Link',
			`Open CNote Link from Home: it shows a 6-character code. In the CNote app, Settings → Connected consoles, enter the code. The console then shows up in your account with its model and BIOS, and your last played game.`),
		step('Removing CNote',
			`Run CNOTE.ELF, pick the card, UNINSTALL → YES, UNINSTALL. This removes CNote and the BOOT, APPS and SYS-CONF folders from the card. Your game saves stay.`),
		step('Verified on', verifiedOn(code)),
	];

	return {
		title,
		intro: `${testedLine(code)}\n\nInstall CNote OS on a memory card for the ${consoleName} ${code}: one program from a USB stick, no modchip, no third-party tools. Download: ${DOWNLOAD_URL}.`,
		steps,
	};
}

function hddGuide(code) {
	return {
		title: `CNote OS for the internal HDD — PS2 Fat ${code}`,
		intro: `In development. CNote OS will also install on an internal hard drive, with the console starting straight into CNote from the drive and games stored on it. Not available yet; for now use the memory card install.`,
		steps: [
			step('In development',
				`The HDD version of CNote OS is being built and tested. It will need the official Network Adaptor in the expansion bay and an IDE hard drive (or a SATA drive with an adaptor). This page will get the full steps when it is ready.`),
		],
	};
}

function guidesFor(code, line) {
	const fam = family(code, line);
	const out = [{ flash_type: MC, ...memoryCardGuide(code, fam, line) }];
	if (fam === 'fat') out.push({ flash_type: HDD, ...hddGuide(code) });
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
			for (const g of guidesFor(m.code, m.console)) {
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
		const fresh = models.flatMap(m => guidesFor(m.code, m.console).map(g => ({ code: m.code, ...g })));
		console.log(`${models.length} PS2 models. Old guides to delete: ${old.length} (+ ${oldTr[0].n} translations). New guides: ${fresh.length} (${fresh.filter(g => g.flash_type === MC).length} memory card, ${fresh.filter(g => g.flash_type === HDD).length} HDD).`);
		if (!args.includes('--apply')) {
			console.log('Dry run. Add --apply to write.');
			return;
		}

		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			await client.query(`DELETE FROM console_mod_tutorials WHERE model_code = ANY($1)`, [codes]);
			for (const g of fresh) {
				await client.query(
					`INSERT INTO console_mod_tutorials (model_code, flash_type, firmware_version, title, intro, steps, updated_at)
					 VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
					[g.code, g.flash_type, g.firmware_version, g.title, g.intro, JSON.stringify(g.steps)]);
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
