/* Regression tests for utils/libretro.js — the GitHub fallback for libretro box scans. */
const test = require('node:test');
const assert = require('node:assert');
const { githubFallbackUrlFor } = require('../utils/libretro');

test('maps a libretro key to the system repo on GitHub', () => {
    const key = 'libretro:Sony - PlayStation 2/Named_Boxarts/Crash Bandicoot - The Wrath of Cortex (Europe) (En,Fr,De,Es,It,Nl) (v1.03).png';
    assert.strictEqual(
        githubFallbackUrlFor(key),
        'https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation_2/master/Named_Boxarts/Crash%20Bandicoot%20-%20The%20Wrath%20of%20Cortex%20(Europe)%20(En%2CFr%2CDe%2CEs%2CIt%2CNl)%20(v1.03).png'
    );
});

test('returns null for other providers and malformed keys', () => {
    assert.strictEqual(githubFallbackUrlFor('igdb:co1234'), null);
    assert.strictEqual(githubFallbackUrlFor('tgdb:73199-1.jpg'), null);
    assert.strictEqual(githubFallbackUrlFor('game-covers/playstation-2/1.png'), null);
    assert.strictEqual(githubFallbackUrlFor('libretro:Sony - PlayStation 2'), null);
    assert.strictEqual(githubFallbackUrlFor('libretro:Sony - PlayStation 2//x.png'), null);
    assert.strictEqual(githubFallbackUrlFor(null), null);
});
