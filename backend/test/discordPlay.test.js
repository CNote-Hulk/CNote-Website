const test = require('node:test');
const assert = require('node:assert');
const { resultLine } = require('../services/discordPlay');

test('fight: winner bold, score, fighters', () => {
    const l = resultLine('fight', { winner: 2, rounds: [1, 2], p1_char: 'Cage', p2_char: 'Jax' }, 'AndreiHulk07', 'Gigi');
    assert.strictEqual(l, '⚔️ AndreiHulk07 *(Cage)*  `1–2`  **Gigi** *(Jax)*');
});

test('vs CPU names the CPU', () => {
    assert.match(resultLine('fight', { winner: 1, rounds: [2, 0], vs_cpu: true }, 'Andrei', 'x'), /\*\*Andrei\*\*.*CPU/);
});

test('arcade run: reached and cleared', () => {
    assert.strictEqual(resultLine('arcade_run', { player: 1, reached: 6, char: 'Kai' }, 'Andrei', ''), '🕹️ **Andrei** reached fight 6/8 in Arcade *(Kai)*');
    assert.match(resultLine('arcade_run', { cleared: true }, 'Andrei', ''), /cleared Arcade/);
});

test('player names cannot inject markdown or mentions', () => {
    const l = resultLine('fight', { winner: 1 }, '@everyone **x**', 'P2');
    assert.ok(l.includes('\\@everyone \\*\\*x\\*\\*'));
});

test('unknown kinds post nothing', () => {
    assert.strictEqual(resultLine('score', {}, 'a', 'b'), '');
});
