import assert from 'node:assert/strict';
import test from 'node:test';
import { type Box, dayFills, flipFrom, gatherOffsets, scrollProgress } from '../assets/js/scene-math.mts';

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

test('a 2×2 grid closes its gaps and stays centred', () => {
    const cards: Box[] = [
        { x: 0, y: 0, w: 500, h: 300 }, { x: 524, y: 0, w: 500, h: 300 },
        { x: 0, y: 324, w: 500, h: 300 }, { x: 524, y: 324, w: 500, h: 300 },
    ];
    const s = gatherOffsets(cards, 24, 24);
    assert.deepEqual(s, [{ dx: 12, dy: 12 }, { dx: -12, dy: 12 }, { dx: 12, dy: -12 }, { dx: -12, dy: -12 }]);
    assert.ok(near(cards[0].x + cards[0].w + s[0].dx, cards[1].x + s[1].dx));
    assert.ok(near(cards[0].y + cards[0].h + s[0].dy, cards[2].y + s[2].dy));
});

test('a single column of uneven cards closes every gap', () => {
    const hs = [280, 320, 300, 340];
    let y = 0;
    const cards: Box[] = hs.map((h) => { const b = { x: 0, y, w: 400, h }; y += h + 24; return b; });
    const s = gatherOffsets(cards, 24, 24);
    assert.deepEqual(s.map((v) => v.dy), [36, 12, -12, -36]);
    assert.ok(s.every((v) => v.dx === 0));
    for (let i = 0; i < 3; i++) assert.ok(near(cards[i].y + cards[i].h + s[i].dy, cards[i + 1].y + s[i + 1].dy));
});

test('sub-pixel differences count as the same column', () => {
    const s = gatherOffsets([{ x: 0.4, y: 0, w: 10, h: 10 }, { x: 0.6, y: 34, w: 10, h: 10 }], 24, 24);
    assert.ok(s.every((v) => v.dx === 0));
});

test('flipFrom lands the second box exactly on the first', () => {
    const from = { x: 0, y: 0, w: 800, h: 506 };
    const to = { x: 376, y: 300, w: 464, h: 293 };
    const { dx, dy, s } = flipFrom(from, to);
    assert.ok(near(to.x + dx, from.x) && near(to.y + dy, from.y));
    assert.ok(near(to.w * s, from.w));
});

test('scroll progress runs from 0 to 1 and never leaves that range', () => {
    const vh = 900, h = 300;
    assert.equal(scrollProgress(vh, h, vh), 0);
    assert.equal(scrollProgress(0.85 * vh, h, vh), 0);
    assert.ok(near(scrollProgress(0.55 * vh - h, h, vh), 1));
    assert.equal(scrollProgress(-5000, h, vh), 1);
    let last = -1;
    for (let top = vh; top > -h; top -= 7) {
        const p = scrollProgress(top, h, vh);
        assert.ok(p >= last && p >= 0 && p <= 1);
        last = p;
    }
});

test('days fill one after another and add up to the progress', () => {
    assert.deepEqual(dayFills(0, 4), [0, 0, 0, 0]);
    assert.deepEqual(dayFills(1, 4), [1, 1, 1, 1]);
    assert.deepEqual(dayFills(0.5, 4), [1, 1, 0, 0]);
    const f = dayFills(0.6, 4);
    assert.ok(near(f.reduce((a, b) => a + b, 0), 2.4) && near(f[2], 0.4));
});
