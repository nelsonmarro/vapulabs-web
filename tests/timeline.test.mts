import assert from 'node:assert/strict';
import test from 'node:test';
import { DURATION, HANDOFF, MORPH, MORPH_END, type Flight, type Mote, breathAt, moteAt, lightAt, morphAt, pixelRatio } from '../assets/js/timeline.mts';

const light = { x: 900, y: 400 };
const motes: Mote[] = Array.from({ length: 200 }, (_, i) => ({
    x0: (i * 137) % 1440, y0: (i * 89) % 880, tx: 700 + (i % 40) * 12, ty: 250 + Math.floor(i / 40) * 40,
    depth: (i % 10) / 10, seed: i * 1.7, order: i / 200, swirl: i % 2 ? 1 : -1,
}));

test('every mote reaches its exact place before the handoff', () => {
    for (const m of motes) {
        const s = moteAt(m, HANDOFF, light);
        assert.ok(Math.hypot(s.x - m.tx, s.y - m.ty) < 0.01, `off by ${Math.hypot(s.x - m.tx, s.y - m.ty)}`);
        assert.ok(Math.abs(s.scale - 1) < 1e-6 && Math.abs(s.rot) < 1e-6);
        assert.ok(s.heat < 1e-6 && s.born > 1 - 1e-6);
    }
});

test('motion has no jumps: position, scale and alpha are continuous', () => {
    const dt = 1 / 240;
    for (const m of motes) {
        let p = moteAt(m, 0, light);
        for (let t = dt; t <= DURATION; t += dt) {
            const s = moteAt(m, t, light);
            assert.ok(Math.hypot(s.x - p.x, s.y - p.y) < 24, `jump at ${t.toFixed(3)}`);
            assert.ok(Math.abs(s.scale - p.scale) < 0.05 && Math.abs(s.alpha - p.alpha) < 0.06, `pop at ${t.toFixed(3)}`);
            p = s;
        }
    }
});

test('motion is smooth: no sudden change of velocity', () => {
    const dt = 1 / 120;
    for (const m of motes) {
        let a = moteAt(m, 0, light), b = moteAt(m, dt, light);
        for (let t = 2 * dt; t <= HANDOFF; t += dt) {
            const c = moteAt(m, t, light);
            const accel = Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y) / (dt * dt);
            assert.ok(accel < 16000, `accel ${accel.toFixed(0)} at ${t.toFixed(2)}`);
            a = b; b = c;
        }
    }
});

test('nothing is lit before the light, and it settles at the end', () => {
    assert.equal(lightAt(0).glow, 0);
    assert.ok(lightAt(1.9).glow > 0.8);
    const rest = lightAt(DURATION);
    assert.ok(rest.glow > 0 && rest.glow < 0.6 && rest.flare === 0 && rest.ring === 0 && rest.core === 0);
});

test('the whole sequence stays under six seconds', () => assert.ok(DURATION < 6));

test('canvas resolution is capped on large or dense screens', () => {
    assert.equal(pixelRatio(390, 1200, 3), 2);
    const r = pixelRatio(3840, 1600, 2);
    assert.ok(3840 * 1600 * r * r <= 3.6e6 && r >= 0.75 * 0.99);
    assert.equal(pixelRatio(1440, 880, 1), 1);
});

const rest = (i: number): Flight => ({
    ...motes[i], x0: motes[i].tx, y0: motes[i].ty, tx: 720 + (i * 53) % 400, ty: 240 + (i * 31) % 420,
    vx: 0, vy: 0, s0: 1, r0: 0, a0: 0, h0: 0, w0: i % 4 ? 1 : 0, w1: i % 5 ? 1 : 0.5,
});
const flights = motes.map((_, i) => rest(i));

test('a morph starts where it was and ends exactly in its new place', () => {
    for (const m of flights) {
        const a = morphAt(m, 0, light), b = morphAt(m, MORPH, light);
        assert.ok(Math.hypot(a.x - m.x0, a.y - m.y0) < 1e-6 && a.alpha === 0 && a.scale === 1);
        assert.ok(Math.hypot(b.x - m.tx, b.y - m.ty) < 0.01);
        assert.ok(Math.abs(b.scale - 1) < 1e-6 && Math.abs(b.rot) < 1e-6 && b.heat < 1e-6 && b.born > 1 - 1e-6);
        assert.ok(Math.abs(b.alpha - m.w1) < 1e-6);
    }
});

test('a morph is smooth and keeps every character visible on the way', () => {
    const dt = 1 / 240;
    for (const m of flights) {
        let a = morphAt(m, 0, light), b = morphAt(m, dt, light);
        for (let t = 2 * dt; t <= MORPH_END; t += dt) {
            const c = morphAt(m, t, light);
            assert.ok(Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y) / (dt * dt) < 16000, `accel at ${t.toFixed(2)}`);
            assert.ok(Math.abs(c.alpha - b.alpha) < 0.06 && Math.abs(c.scale - b.scale) < 0.05, `pop at ${t.toFixed(2)}`);
            if (m.w0 === 1 && m.w1 === 1 && t > 0.2) assert.ok(c.alpha > 0.99);
            a = b; b = c;
        }
    }
});

test('interrupting a morph never jumps: place, speed, size, heat and alpha continue', () => {
    const e = 1 / 1000;
    for (const at of [0.2, 0.5, 0.85, 1.2, 1.6]) for (const m of flights) {
        const p = morphAt(m, at - e, light), s = morphAt(m, at, light);
        const next: Flight = { ...m, x0: s.x, y0: s.y, vx: (s.x - p.x) / e, vy: (s.y - p.y) / e, s0: s.scale, r0: s.rot, a0: s.alpha, h0: s.heat, w0: s.alpha, tx: m.y0 + 400, ty: m.x0 - 300 };
        const a = morphAt(next, 0, light), b = morphAt(next, e, light);
        assert.ok(Math.hypot(a.x - s.x, a.y - s.y) < 1e-6);
        assert.ok(Math.hypot((b.x - a.x) / e - next.vx, (b.y - a.y) / e - next.vy) < 30, 'speed jump');
        for (const k of ['scale', 'rot', 'alpha', 'heat'] as const) assert.ok(Math.abs(a[k] - s[k]) < 1e-6, k);
    }
});

test('the light breathes once per morph and returns to rest', () => {
    const still = lightAt(DURATION);
    for (const t of [0, MORPH_END]) for (const k of ['glow', 'ring', 'core', 'flare', 'radius'] as const) assert.ok(Math.abs(breathAt(t)[k] - still[k]) < 1e-6, `${k} at ${t}`);
    assert.ok(breathAt(MORPH * 0.4).glow > still.glow + 0.2);
});
