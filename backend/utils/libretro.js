/* Fallback source for libretro box scans.
   covers are stored as "libretro:<System>/Named_Boxarts/<file>.png" and served from
   thumbnails.libretro.com. That host is generated from the libretro-thumbnails GitHub
   organisation and can lag behind it: some scans exist in the GitHub repo but 404 on the host
   (e.g. Crash Bandicoot: The Wrath of Cortex, PS2, 2026-12-18). Each system is its own repo,
   named like the folder with spaces turned into underscores. */

const GITHUB_RAW = 'https://raw.githubusercontent.com/libretro-thumbnails';

// "libretro:Sony - PlayStation 2/Named_Boxarts/X.png"
//   -> https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation_2/master/Named_Boxarts/X.png
// Returns null for keys that are not libretro scans or have no path below the system folder.
function githubFallbackUrlFor(key) {
	if (typeof key !== 'string' || !key.startsWith('libretro:')) return null;
	const parts = key.slice('libretro:'.length).split('/');
	if (parts.length < 2 || !parts[0] || parts.slice(1).some((p) => !p)) return null;
	const repo = parts[0].replace(/ /g, '_');
	return `${GITHUB_RAW}/${encodeURIComponent(repo)}/master/${parts.slice(1).map(encodeURIComponent).join('/')}`;
}

module.exports = { githubFallbackUrlFor };
