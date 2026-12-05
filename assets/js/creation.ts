// Hero «Del caos al orden»: cada mota es un carácter real del sistema que se crea.
// Los mismos caracteres se reordenan en otro sistema cuando el visitante lo elige.
// El bucle solo corre durante un vuelo; en reposo no consume cuadros.
import { createStage, LIVE, STATIC, type Palette } from './stage.mts';
import { ALIVE, DURATION, HANDOFF, MORPH, MORPH_END, type Flight, breathAt, lightAt, moteAt, morphAt, newState, pixelRatio } from './timeline.mts';

/** Lugar de una mota en un sistema: qué carácter es, dónde va y cuánto se ve. */
type Place = { x: number; y: number; cell: number; px: number; color: number[]; weight: number; order: number };
type Grain = Flight & { cx: number; cy: number; dim: number; cell: number; px: number; color: number[] };
type Speck = { x: number; y: number; ox: number; oy: number; vx: number; vy: number; r: number; a: number };
type Mode = 'create' | 'morph' | 'rest';

const ATLAS = 1024;
const CELL = 64;
const COLS = ATLAS / CELL;
const WAIT = 0.5; // segundos de vacío antes de esperar a que se vea el escenario
const HOLD = 2600; // pausa entre sistemas durante la presentación
const DOT = 0; // la primera celda es el punto de luz
const EDGE = 0.55; // presencia de las motas que solo dibujan el contorno
const PAD = 1.8; // celda del atlas respecto al tamaño de letra

const hero = document.getElementById('creation');
const canvas = hero?.querySelector<HTMLCanvasElement>('canvas');
const box$ = hero?.querySelector<HTMLElement>('[data-forms]');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

if (hero && canvas && box$) {
    hero.classList.add('is-live');
    const forms = [...hero.querySelectorAll<HTMLElement>('[data-form]')];
    const tabs = [...hero.querySelectorAll<HTMLElement>('[role="tab"]')];
    const show = (to: number) => {
        forms.forEach((f, i) => f.classList.toggle('is-shown', i === to));
        tabs.forEach((t, i) => {
            t.setAttribute('aria-selected', String(i === to));
            t.tabIndex = i === to ? 0 : -1;
        });
    };
    const stage = still.matches ? null : createStage(canvas);
    // Sin movimiento o sin WebGL las opciones cambian el sistema al instante.
    let pick = show;
    if (stage) pick = start(hero, canvas, box$, forms, stage, show);
    else hero.classList.add('is-lit', 'is-formed', 'is-alive');

    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => pick(i));
        tab.addEventListener('keydown', (e) => {
            const n = tabs.length;
            const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
            if (to === undefined) return;
            e.preventDefault();
            tabs[to].focus();
            pick(to);
        });
    });
}

function start(
    root: HTMLElement, cv: HTMLCanvasElement, target: HTMLElement, forms: HTMLElement[],
    stage: NonNullable<ReturnType<typeof createStage>>, show: (to: number) => void,
): (to: number) => void {
    let W = 0, H = 0, quality = 1, copyRight = 0;
    let places: Place[][] = [], grains: Grain[] = [], specks: Speck[] = [];
    let state = new Float32Array(0), looks = new Float32Array(0);
    let cold: number[] = [];
    const tint = [0, 0, 0];
    const light = { x: 0, y: 0 }, scratch = newState(), before = newState();
    let frame = 0, clock = 0, dust = 0, last = 0, mode: Mode = 'create', current = 0;
    let visible = true, seen = false, shown = '', dead = false;
    let touring = true, held = false, tour = 0;
    let slow = 0, sampled = 0, guard = 0;
    let beam = lightAt(0), beamFrom = beam;
    const pointer = { x: -1e4, y: -1e4 };
    const button = root.querySelector<HTMLElement>('[data-replay]');

    const rand = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
    const mix = (a: number, b: number, k: number) => a + (b - a) * k;
    const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };

    function fit() {
        const box = cv.getBoundingClientRect();
        W = box.width; H = box.height;
        stage.resize(W, H, pixelRatio(W, H, window.devicePixelRatio || 1) * quality);
    }

    /** Lee los sistemas una sola vez y prepara el atlas y los datos de la GPU. */
    function build() {
        const css = getComputedStyle(root);
        const rgb = (name: string) => css.getPropertyValue(name).split(',').map((v) => Number(v) / 255);
        const palette: Palette = {
            red: rgb('--red-rgb'), halo: rgb('--halo-rgb'), lit: rgb('--light-rgb'), hot: rgb('--hot-rgb'),
            dark: document.documentElement.dataset.theme !== 'light',
        };
        const brasa = rgb('--brasa-rgb');
        cold = rgb('--cold-rgb');

        const box = cv.getBoundingClientRect(), c = target.getBoundingClientRect();
        const copy = root.querySelector('[data-copy]')!.getBoundingClientRect();
        light.x = c.left - box.left + c.width / 2;
        light.y = c.top - box.top + c.height * 0.46;
        // Con el texto encima (móvil) el destello puede ocupar todo el ancho.
        copyRight = copy.right - box.left < light.x ? copy.right - box.left : -W;

        const atlas = document.createElement('canvas');
        atlas.width = atlas.height = ATLAS;
        const a = atlas.getContext('2d')!;
        const cells = new Map<string, number>();
        const dot = a.createRadialGradient(CELL / 2, CELL / 2, 0, CELL / 2, CELL / 2, CELL / 2);
        dot.addColorStop(0, '#fff'); dot.addColorStop(0.25, 'rgba(255,255,255,.6)'); dot.addColorStop(1, 'rgba(255,255,255,0)');
        a.fillStyle = dot;
        a.fillRect(0, 0, CELL, CELL);
        a.textAlign = 'center';
        a.textBaseline = 'middle';
        a.fillStyle = '#fff';

        /** Celda del atlas para un carácter, dibujado siempre a la misma altura. */
        const cell = (ch: string, weight: string, family: string): number => {
            const key = ch + weight + family;
            let at = cells.get(key);
            if (at === undefined) {
                at = cells.size + 1;
                if (at >= COLS * COLS) return DOT;
                cells.set(key, at);
                a.font = `${weight} ${CELL / PAD}px ${family}`;
                a.fillText(ch, (at % COLS + 0.5) * CELL, (Math.floor(at / COLS) + 0.5) * CELL);
            }
            return at;
        };

        const range = document.createRange();
        const top = c.top - box.top, extra = W < 640 ? 110 : 240;
        const letters = forms.map((form) => {
            const styles = new Map<Element, { weight: string; family: string; px: number; color: number[] }>();
            const walker = document.createTreeWalker(form, NodeFilter.SHOW_TEXT);
            const out: Place[] = [];
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                const el = n.parentElement!, text = n.nodeValue!;
                if (!text.trim() || el.closest('[data-still]')) continue;
                let st = styles.get(el);
                if (!st) {
                    const s = getComputedStyle(el);
                    const name = [...el.classList].find((k) => /^text-(fg|brasa|white)/.test(k)) ?? 'text-fg';
                    st = { weight: s.fontWeight, family: s.fontFamily, px: parseFloat(s.fontSize), color: rgb(`--${name.slice(5)}-rgb`) };
                    styles.set(el, st);
                }
                for (let k = 0; k < text.length; k++) {
                    if (!text[k].trim()) continue;
                    range.setStart(n, k);
                    range.setEnd(n, k + 1);
                    const r = range.getBoundingClientRect();
                    const y = r.top - box.top + r.height / 2, i = out.length;
                    out.push({
                        x: r.left - box.left + r.width / 2, y, weight: 1, px: st.px, color: st.color,
                        cell: cell(text[k], st.weight, st.family),
                        order: Math.min(1, Math.max(0, (y - top) / c.height) * 0.72 + rand(i + 1200) * 0.28),
                    });
                }
            }
            // De arriba abajo, para que los vuelos entre sistemas sean cortos.
            return out.sort((p, q) => p.y - q.y || p.x - q.x);
        });

        // Las motas que sobran dibujan el contorno de cada sistema.
        const n = Math.max(...letters.map((l) => l.length)) + extra;
        const mono = getComputedStyle(root.querySelector('.font-mono')!);
        places = letters.map((list, f) => {
            const edges = [forms[f], ...forms[f].querySelectorAll<HTMLElement>('[data-edge]')].slice(1).map((el) => el.getBoundingClientRect());
            const around = edges.reduce((s, r) => s + 2 * (r.width + r.height), 0), m = n - list.length;
            const ring: Place[] = [];
            for (let k = 0; k < m; k++) {
                let at = (k / m) * around, e = 0;
                while (e < edges.length - 1 && at > 2 * (edges[e].width + edges[e].height)) { at -= 2 * (edges[e].width + edges[e].height); e++; }
                const r = edges[e], x = r.left - box.left, y = r.top - box.top, w = r.width, h = r.height;
                const [px, py] = at < w ? [x + at, y] : at < w + h ? [x + w, y + at - w]
                    : at < 2 * w + h ? [x + w - (at - w - h), y + h] : [x, y + h - (at - 2 * w - h)];
                ring.push({
                    x: px, y: py, weight: EDGE, px: 12, color: brasa, order: rand(k + 6500) * 0.7,
                    cell: cell('0123456789{}/=<>;'[Math.floor(rand(k + 5000) * 17)], mono.fontWeight, mono.fontFamily),
                });
            }
            return [...list, ...ring.sort((p, q) => p.y - q.y)];
        });

        grains = places[current].map((p, i) => {
            const x0 = rand(i + 300) * W, y0 = rand(i + 600) * H;
            const X = x0 + box.left, Y = y0 + box.top;
            // Detrás del texto se atenúan, para no estorbar la lectura.
            const over = X > copy.left - 30 && X < copy.right + 20 && Y > copy.top - 30 && Y < copy.bottom + 30;
            return {
                x0, y0, cx: x0, cy: y0, tx: p.x, ty: p.y, depth: rand(i) * (p.weight < 1 ? 0.8 : 1), seed: rand(i + 900) * 40,
                order: p.order, swirl: rand(i + 1500) > 0.5 ? 1 : -1, dim: over ? 0.3 : 1,
                vx: 0, vy: 0, s0: 1, r0: 0, a0: 0, h0: 0, w0: 0, w1: p.weight, cell: p.cell, px: p.px, color: p.color,
            };
        });

        specks = Array.from({ length: W < 640 ? 26 : 64 }, (_, k) => {
            const ang = rand(k + 2000) * Math.PI * 2, far = 0.62 + rand(k + 2300) * 0.5;
            return {
                x: light.x + Math.cos(ang) * c.width * far * 0.78, y: light.y + Math.sin(ang) * c.height * far * 0.72,
                ox: 0, oy: 0, vx: 0, vy: 0, r: 2 + rand(k + 2600) * 5, a: 0.25 + rand(k + 2900) * 0.6,
            };
        });

        const total = grains.length + specks.length;
        looks = new Float32Array(total * STATIC);
        state = new Float32Array(total * LIVE);
        for (let i = 0; i < grains.length; i++) dress(i, grains[i].cell, grains[i].px, cold);
        for (let k = 0; k < specks.length; k++) {
            const o = (grains.length + k) * STATIC, d = specks[k].r * 2;
            looks[o + 4] = looks[o + 5] = d;
            looks[o + 12] = 1;
        }
        stage.load(atlas, CELL / ATLAS, total, palette);
        stage.looks(looks);
    }

    /** De qué carácter, tamaño y color parte la mota, y en cuál se convierte. */
    function dress(i: number, cell: number, size: number, color: number[]) {
        const g = grains[i], o = i * STATIC, uv = CELL / ATLAS;
        looks[o] = (cell % COLS) * uv; looks[o + 1] = Math.floor(cell / COLS) * uv;
        looks[o + 2] = (g.cell % COLS) * uv; looks[o + 3] = Math.floor(g.cell / COLS) * uv;
        looks[o + 4] = size * PAD; looks[o + 5] = g.px * PAD;
        for (let k = 0; k < 3; k++) { looks[o + 6 + k] = color[k]; looks[o + 9 + k] = g.color[k]; }
        looks[o + 12] = 0;
    }

    const end = () => (mode === 'create' ? DURATION : MORPH_END);

    /** Estado de una mota en el instante t del vuelo en curso. */
    function at(g: Grain, t: number, out: ReturnType<typeof newState>) {
        if (mode === 'create') {
            g.x0 = g.cx; g.y0 = g.cy;
            moteAt(g, t, light, out);
            out.alpha *= mix(g.dim, 1, out.born) * mix(1, g.w1, out.born);
        } else morphAt(g, t, light, out);
        // Al terminar, el texto real sustituye a las motas sin salto.
        const land = mode === 'create' ? HANDOFF : MORPH;
        if (t > land) out.alpha *= Math.max(0, 1 - (t - land) / 0.4);
    }

    function draw() {
        let o = 0;
        for (let i = 0; i < grains.length; i++, o += LIVE) {
            if (mode === 'rest') { state[o + 4] = 0; continue; }
            const s = scratch;
            at(grains[i], clock, s);
            state[o] = s.x; state[o + 1] = s.y; state[o + 2] = s.scale; state[o + 3] = s.rot;
            state[o + 4] = s.alpha; state[o + 5] = s.heat; state[o + 6] = s.born;
        }
        // Polvo de luz que queda alrededor de lo creado.
        const born = Math.min(1, Math.max(0, (dust - 2.6) / 1.8)), e = 1 - Math.pow(1 - born, 3);
        for (let i = 0; i < specks.length; i++, o += LIVE) {
            const p = specks[i];
            state[o] = light.x + (p.x - light.x) * e + p.ox;
            state[o + 1] = light.y + (p.y - light.y) * e + p.oy;
            state[o + 2] = 1; state[o + 3] = 0; state[o + 4] = p.a * born * 0.75;
        }
        // La luz también continúa desde donde estaba si se interrumpe un vuelo.
        const to = mode === 'create' ? lightAt(clock) : mode === 'morph' ? breathAt(clock) : lightAt(DURATION);
        const k = mode === 'rest' ? 1 : ease(clock / 0.35);
        beam = {
            glow: mix(beamFrom.glow, to.glow, k), core: mix(beamFrom.core, to.core, k), flare: mix(beamFrom.flare, to.flare, k),
            radius: mix(beamFrom.radius, to.radius, k), ring: to.ring * k, ringRadius: to.ringRadius,
        };
        stage.draw({
            x: light.x, y: light.y, glow: beam.glow, core: beam.core, flare: beam.flare, ring: beam.ring,
            reach: Math.max(420, Math.min(W * 0.5, 720)) * beam.radius,
            flareW: Math.min(W * 0.7, Math.max(light.x - copyRight + 40, 260)) * beam.flare,
            ringR: beam.ringRadius * Math.min(W, 1100) * 0.42,
        }, state);
    }

    /** El polvo se aparta del cursor y vuelve. Devuelve si aún se mueve. */
    function settle(dt: number): boolean {
        let moving = false;
        for (const p of specks) {
            const dx = p.x + p.ox - pointer.x, dy = p.y + p.oy - pointer.y, d = Math.hypot(dx, dy);
            if (d < 110 && d > 0.01) {
                const f = (1 - d / 110) * 1500 * dt;
                p.vx += (dx / d) * f;
                p.vy += (dy / d) * f;
            }
            const damp = Math.exp(-7 * dt);
            p.vx = (p.vx - p.ox * 46 * dt) * damp;
            p.vy = (p.vy - p.oy * 46 * dt) * damp;
            p.ox += p.vx * dt;
            p.oy += p.vy * dt;
            if (Math.abs(p.vx) + Math.abs(p.vy) > 0.8) moving = true;
        }
        return moving;
    }

    /** Solo toca el DOM cuando cambia de acto. */
    function marks() {
        const create = mode === 'create', land = create ? HANDOFF : MORPH;
        const lit = !create || clock > 1.1, formed = mode === 'rest' || clock >= land - 0.05;
        const alive = mode === 'rest' || clock >= land + (ALIVE - HANDOFF) - 0.1;
        const now = (lit ? 'is-lit ' : '') + (formed ? 'is-formed ' : '') + (alive ? 'is-alive ' : '')
            + (mode === 'rest' && !touring ? 'is-done ' : '') + (touring ? 'is-touring' : '');
        if (now === shown) return;
        shown = now;
        for (const k of ['is-lit', 'is-formed', 'is-alive', 'is-done', 'is-touring']) root.classList.toggle(k, now.includes(k));
        if (button) button.textContent = touring ? 'Detener' : 'Ver de nuevo';
    }

    function rest() {
        mode = 'rest';
        dust = DURATION;
        slow = sampled = 0;
        if (current === 0 && toured) touring = false;
        marks();
        draw();
        beamFrom = beam;
        plan();
    }

    let toured = false;

    /** Siguiente sistema de la presentación, solo si alguien lo está viendo. */
    function plan() {
        clearTimeout(tour);
        if (!touring || mode !== 'rest' || !visible || held || document.hidden || dead) return;
        tour = window.setTimeout(() => {
            toured = true;
            morph((current + 1) % forms.length);
        }, HOLD);
    }

    /** Todas las motas parten de donde están, con la velocidad que llevan. */
    function morph(to: number) {
        if (dead) { current = to; show(to); return; }
        if (to === current) { marks(); return; }
        const e = 1 / 240, resting = mode === 'rest', from = places[current], into = places[to];
        for (let i = 0; i < grains.length; i++) {
            const g = grains[i], p = into[i], s = scratch;
            if (resting) {
                s.x = from[i].x; s.y = from[i].y; s.scale = 1; s.rot = 0; s.alpha = 0; s.heat = 0; s.born = 1;
                g.vx = g.vy = 0;
                g.w0 = from[i].weight < 1 ? 0 : 1;
            } else {
                at(g, Math.max(0, clock - e), before);
                at(g, clock, s);
                g.vx = (s.x - before.x) / e;
                g.vy = (s.y - before.y) / e;
                g.w0 = s.alpha;
            }
            const o = i * STATIC, k = s.born, half = k > 0.5 ? 2 : 0;
            const u = looks[o + half], v = looks[o + half + 1], size = mix(looks[o + 4], looks[o + 5], k) / PAD;
            for (let c = 0; c < 3; c++) tint[c] = mix(looks[o + 6 + c], looks[o + 9 + c], k);
            g.x0 = s.x; g.y0 = s.y; g.s0 = s.scale; g.r0 = s.rot; g.a0 = s.alpha; g.h0 = s.heat;
            g.tx = p.x; g.ty = p.y; g.order = p.order; g.w1 = p.weight; g.cell = p.cell; g.px = p.px; g.color = p.color;
            dress(i, 0, size, tint);
            looks[o] = u; looks[o + 1] = v;
        }
        stage.looks(looks);
        mode = 'morph';
        beamFrom = beam;
        current = to;
        clock = last = sampled = slow = 0;
        show(to);
        marks();
        arm();
        wake();
    }

    function halt() {
        touring = false;
        clearTimeout(tour);
    }

    /** Si el equipo no sigue el ritmo: menos resolución; si no basta, el final. */
    function watch(ms: number) {
        if (clock < 0.15) return;
        sampled++;
        if (ms > 30) slow++;
        if (sampled < 24) return;
        if (slow > 16) {
            if (quality > 0.5) { quality *= 0.7; fit(); }
            else if (slow > 20) { halt(); rest(); }
        }
        sampled = slow = 0;
    }

    function tick(now: number) {
        frame = 0;
        const ms = last ? now - last : 16;
        last = now;
        const dt = Math.min(ms, 50) / 1000;
        if (mode === 'rest') {
            const moving = settle(dt);
            draw();
            if (moving) wake(); else last = 0;
            return;
        }
        clock += dt;
        dust = mode === 'create' ? clock : Math.min(DURATION, dust + dt);
        // En móvil el escenario queda más abajo: el vacío espera a que se vea.
        if (!seen && clock >= WAIT) {
            clock = WAIT;
            last = 0;
            draw();
            return;
        }
        if (mode === 'morph') settle(dt);
        watch(ms);
        if ((mode as Mode) === 'rest') return;
        if (clock >= end()) { last = 0; rest(); return; }
        marks();
        draw();
        wake();
    }

    /** Seguro: si el navegador deja de entregar cuadros, el sistema se completa. */
    function arm() {
        clearTimeout(guard);
        guard = window.setTimeout(() => {
            if (mode === 'rest' || !seen || dead) return;
            if (!visible || document.hidden) { arm(); return; }
            pause();
            rest();
        }, (end() + 5) * 1000);
    }

    function wake() {
        if (!frame && W && visible && !document.hidden && !dead) frame = requestAnimationFrame(tick);
    }

    function pause() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
    }

    button?.addEventListener('click', () => {
        if (touring) { halt(); marks(); return; }
        pause();
        current = 0;
        show(0);
        touring = true;
        toured = false;
        mode = 'create';
        clock = sampled = slow = dust = 0;
        beamFrom = beam;
        build();
        marks();
        arm();
        wake();
    });

    const see = () => { if (visible && !document.hidden) { if (mode !== 'rest') wake(); plan(); } else { pause(); clearTimeout(tour); } };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; see(); }).observe(root);
    document.addEventListener('visibilitychange', see);

    new IntersectionObserver(([e], io) => {
        if (!e.isIntersecting) return;
        seen = true;
        io.disconnect();
        arm();
        wake();
    }, { threshold: 0.4 }).observe(target);

    // Con el cursor encima o el foco dentro, la presentación espera.
    const hold = (on: boolean) => { held = on; plan(); };
    target.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold(true); });
    target.addEventListener('pointerleave', () => hold(false));

    still.addEventListener('change', () => { if (still.matches) { pause(); halt(); if (W) rest(); } });
    cv.addEventListener('webglcontextlost', () => { pause(); halt(); dead = true; mode = 'rest'; marks(); cv.hidden = true; });

    let resized = 0;
    /** Cambió el tamaño o el tema: se vuelve a medir; un vuelo a medias se completa. */
    const remake = () => {
        build();
        if (mode === 'create') draw(); else { pause(); rest(); }
    };
    new ResizeObserver(() => {
        if (!W) return;
        clearTimeout(resized);
        resized = window.setTimeout(() => {
            const box = cv.getBoundingClientRect();
            if (dead || (Math.abs(box.width - W) < 1 && Math.abs(box.height - H) < 1)) return;
            fit(); remake();
        }, 120);
    }).observe(root);

    new MutationObserver(() => { if (W && !dead) remake(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    if (window.matchMedia('(hover: hover)').matches) {
        root.addEventListener('pointermove', (e) => {
            const box = cv.getBoundingClientRect();
            pointer.x = e.clientX - box.left;
            pointer.y = e.clientY - box.top;
            if (mode === 'rest') wake();
        }, { passive: true });
        root.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1e4; if (mode === 'rest') wake(); });
    }

    // Se mide con la fuente definitiva (máximo 1,2 s) y en un hueco libre del hilo.
    const fonts = Promise.all(['600 16px Ysabeau', '400 16px Geist', '400 16px "Geist Mono"'].map((f) => document.fonts.load(f)));
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 60));
    Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))])
        .then(() => idle(() => { fit(); build(); marks(); wake(); }, { timeout: 500 }));

    return (to) => {
        halt();
        if (!W) { current = to; show(to); return; }
        morph(to);
    };
}
