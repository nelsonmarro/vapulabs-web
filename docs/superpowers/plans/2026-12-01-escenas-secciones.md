# Escenas de las secciones: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Animar Verith, Servicios, IA, Proyectos, Proceso y Contacto con los momentos de la creación aprobados en la especificación, de forma suave, ligera y sin ocultar contenido si algo falla.

**Architecture:** Un módulo de geometría pura (`scene-math.mts`, con pruebas `node --test`) calcula desplazamientos y progresos. Un módulo de ejecución (`scenes.mts`, importado por `enhance.ts`) marca `html.scenes`, mide justo antes de reproducir y añade `is-on` a cada `[data-scene]` una sola vez al entrar en vista. `[data-days]` sigue el scroll solo mientras está visible. Toda la animación es CSS (transiciones y keyframes sobre `transform` y `opacity`), en un bloque sin capa al final de `input.css` para que gane a las utilidades de Tailwind.

**Tech Stack:** Go + templ v0.3.977, Tailwind v4 (CSS), Vite (cada `assets/js/*.ts` es una entrada; los `.mts` se empaquetan dentro de quien los importa), TypeScript estricto, `node --test` (Node 24) y Playwright por MCP para verificar en el navegador.

**Spec:** `docs/superpowers/specs/2026-12-01-animacion-creacion-design.md`

## Global Constraints

- Momentos aprobados (tabla de la especificación): Verith «La luz revela: barrido de luz, del plano de líneas a la captura real»; Servicios «Separación: un bloque se divide en cuatro tarjetas»; IA «Aliento: un pulso enciende los patrones»; Proyectos «Lo creado: la segunda captura emerge de la primera»; Proceso «Los días de la obra: línea de luz ligada al scroll»; Filosofía y FAQ «Descanso: sin animación»; Contacto «El toque: dos puntos de luz que se unen al enviar con éxito».
- Tono corporativo: sin figuras religiosas ni versículos, sin violencia, sin mazos ni golpes, sin historia personal. Nada de DentalWare. Las facturas solo aparecen en la sección de Verith.
- Colores solo con los tokens existentes (`--brasa`, `--brasa-rgb`, `--red-rgb`, `--light-rgb`, `--halo-rgb`, `--surface`, `--fg-subtle`…); ningún hexadecimal nuevo. Texto con contraste mínimo 4,5:1 en claro y oscuro.
- Solo se animan `transform` y `opacity`. Excepciones permitidas y pequeñas: el color de cinco etiquetas de IA y de cuatro números de Proceso, y el trazo del visto de Contacto. Nada se mueve con `left`/`top` (cuenta como cambio de diseño).
- Sin JS, o si `main.js` no carga, todo se ve en su estado final: los estados iniciales solo aplican bajo `html.scenes`, clase que añade el propio script.
- Con `prefers-reduced-motion: reduce` todo aparece en su estado final, sin transiciones.
- Cada escena se reproduce una sola vez. En reposo no hay animaciones vivas (`document.getAnimations().length === 0`) ni `requestAnimationFrame` pendientes.
- Fluidez: 0 cuadros de más de 33 ms al recorrer la home con CPU ×4. CLS total de la home por debajo de 0,01.
- Textos en español, en minúscula de oración, sin relleno.
- Validar cada escena con la skill frontend-design (capturas oscuro, claro y móvil) antes de cerrar su tarea.
- Nada se publica: sin push, sin PR y sin deploy hasta el visto bueno de Nelson. Commits en `feat/animacion-creacion`, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Cómo compilar y servir (todas las tareas)

```bash
cd /home/nelson/workspace/github/nelsonmarro/vapulabs-web
S=/tmp/claude-1000/-home-nelson-workspace-github-nelsonmarro-vapulabs-web/9bea9ed5-0602-4d7b-8dab-9d85e05a9915/scratchpad
npm run build:css && npm run build:js && templ generate && go build -o bin/server ./cmd/web
pkill -f 'bin/server -port 3055' ; (nohup bin/server -port 3055 > "$S/srv.log" 2>&1 &) ; sleep 1
curl -s -o /dev/null -w '%{http_code}\n' localhost:3055/
```

Esperado: `200`.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `assets/js/scene-math.mts` (nuevo) | Geometría pura: `gatherOffsets`, `flipFrom`, `scrollProgress`, `dayFills` |
| `tests/scenes.test.mts` (nuevo) | Pruebas de la geometría |
| `assets/js/scenes.mts` (nuevo) | Ejecución en el DOM: `setupScenes()` |
| `assets/js/enhance.ts` | Llama a `setupScenes()` |
| `assets/css/input.css` | Bloque «Escenas» sin capa, al final |
| `templates/components/products/products.templ` | Barrido y plano de Verith |
| `templates/components/products/plans.templ` (nuevo) | Plano de líneas de Verith |
| `templates/components/services/services.templ` | Separación |
| `templates/components/ai/ai.templ` | Pulso |
| `templates/components/portfolio/portfolio.templ` | Emerger |
| `templates/components/process/process.templ` | Días |
| `templates/components/contact/contact.templ` | El toque |

---

### Task 1: Geometría pura de las escenas

**Files:**
- Create: `assets/js/scene-math.mts`
- Test: `tests/scenes.test.mts`

**Interfaces:**
- Produces:
  - `type Box = { x: number; y: number; w: number; h: number }`
  - `type Shift = { dx: number; dy: number }`
  - `gatherOffsets(cards: Box[], gapX: number, gapY: number): Shift[]`: desplazamiento que cierra todos los huecos de una cuadrícula, centrado.
  - `flipFrom(from: Box, to: Box): { dx: number; dy: number; s: number }`: con `transform-origin: 0 0`, `translate(dx,dy) scale(s)` lleva `to` exactamente sobre `from`.
  - `scrollProgress(top: number, height: number, vh: number): number`: 0 cuando el borde superior está en el 85 % de la ventana, 1 cuando el inferior llega al 55 %.
  - `dayFills(p: number, n: number): number[]`: relleno de cada día, en orden.

- [ ] **Step 1: Write the failing test**

`tests/scenes.test.mts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL in `tests/scenes.test.mts` with `Cannot find module '.../assets/js/scene-math.mts'`. The 10 tests in `timeline.test.mts` still pass.

- [ ] **Step 3: Write minimal implementation**

`assets/js/scene-math.mts`:

```ts
// Geometría de las escenas de las secciones. Funciones puras: se prueban sin navegador.

export type Box = { x: number; y: number; w: number; h: number };
export type Shift = { dx: number; dy: number };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Posición de cada valor entre los valores distintos (a menos de 2 px cuentan como iguales).
function ranks(values: number[]): { index: number[]; count: number } {
    const keys: number[] = [];
    for (const v of [...values].sort((a, b) => a - b)) {
        if (keys.length === 0 || v - keys[keys.length - 1] > 2) keys.push(v);
    }
    return { index: values.map((v) => keys.filter((k) => k < v - 2).length), count: keys.length };
}

// Desplaza cada tarjeta para cerrar todos los huecos: juntas forman un solo bloque centrado.
export function gatherOffsets(cards: Box[], gapX: number, gapY: number): Shift[] {
    const cols = ranks(cards.map((c) => c.x));
    const rows = ranks(cards.map((c) => c.y));
    return cards.map((_, i) => ({
        dx: ((cols.count - 1) / 2 - cols.index[i]) * gapX,
        dy: ((rows.count - 1) / 2 - rows.index[i]) * gapY,
    }));
}

// Con origen arriba a la izquierda, translate(dx, dy) scale(s) pone `to` sobre `from`.
export function flipFrom(from: Box, to: Box): { dx: number; dy: number; s: number } {
    return { dx: from.x - to.x, dy: from.y - to.y, s: from.w / to.w };
}

// 0 cuando el borde superior entra al 85 % de la ventana; 1 cuando el inferior llega al 55 %.
export function scrollProgress(top: number, height: number, vh: number): number {
    return clamp01((0.85 * vh - top) / (0.3 * vh + height));
}

// Cada día se llena después del anterior.
export function dayFills(p: number, n: number): number[] {
    return Array.from({ length: n }, (_, i) => clamp01(p * n - i));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS, 16 tests (10 + 6), 0 failures.

- [ ] **Step 5: Commit**

```bash
git add assets/js/scene-math.mts tests/scenes.test.mts
git commit -m "feat: geometría pura de las escenas de las secciones

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Motor de escenas y barrido de luz de Verith

**Files:**
- Create: `assets/js/scenes.mts`
- Create: `templates/components/products/plans.templ`
- Modify: `assets/js/enhance.ts` (import y llamada en `DOMContentLoaded`)
- Modify: `templates/components/products/products.templ` (el `<img>` de `ProductShowcase`)
- Modify: `assets/css/input.css` (bloque «Escenas» al final del archivo, fuera de cualquier `@layer`)

**Interfaces:**
- Consumes: `Box`, `gatherOffsets`, `flipFrom`, `scrollProgress`, `dayFills` de Task 1.
- Produces:
  - `setupScenes(): void`, exportada desde `assets/js/scenes.mts`.
  - Contrato DOM para las tareas siguientes:
    - `[data-scene="sweep"|"split"|"pulse"|"emerge"]` recibe `is-on` una vez al entrar en vista (borde superior por encima del 75 % de la ventana).
    - Antes de `is-on` se ejecuta `prepare[tipo]` si existe.
    - `split` escribe `--dx` y `--dy` en cada `[data-card]`.
    - `emerge` escribe `--dx`, `--dy` y `--s` en `[data-emerge]`, medidos desde `[data-emerge-from]`.
    - `[data-days]` escribe `--f` (0–1) y alterna `is-lit` en cada `li` hijo.
    - `html.scenes` existe solo si el script corrió.

- [ ] **Step 1: Write the runtime**

`assets/js/scenes.mts`:

```ts
// Escenas de las secciones: cada [data-scene] se reproduce una vez al entrar en vista y
// [data-days] sigue el scroll. Sin este script no se oculta nada: los estados iniciales
// solo aplican bajo html.scenes.
import { type Box, dayFills, flipFrom, gatherOffsets, scrollProgress } from './scene-math.mts';

// Caja de maquetación (ignora transformaciones) relativa al offsetParent.
const box = (el: HTMLElement): Box => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
const px = (v: string) => parseFloat(v) || 0;

// Medidas tomadas justo antes de reproducir, con fuentes y tamaño ya asentados.
const prepare: Record<string, (scene: HTMLElement) => void> = {
    split(scene) {
        const cards = Array.from(scene.querySelectorAll<HTMLElement>('[data-card]'));
        const style = getComputedStyle(scene);
        gatherOffsets(cards.map(box), px(style.columnGap), px(style.rowGap)).forEach(({ dx, dy }, i) => {
            cards[i].style.setProperty('--dx', `${dx}px`);
            cards[i].style.setProperty('--dy', `${dy}px`);
        });
    },
    emerge(scene) {
        const from = scene.querySelector<HTMLElement>('[data-emerge-from]');
        const to = scene.querySelector<HTMLElement>('[data-emerge]');
        if (!from || !to || to.offsetWidth === 0) return;
        // Nace en el centro de la primera, al 60 %: se lee como un brote, no como dos capturas superpuestas.
        const a = box(from);
        const seed = { x: a.x + a.w * 0.2, y: a.y + a.h * 0.2, w: a.w * 0.6, h: a.h * 0.6 };
        const { dx, dy, s } = flipFrom(seed, box(to));
        to.style.setProperty('--dx', `${dx}px`);
        to.style.setProperty('--dy', `${dy}px`);
        to.style.setProperty('--s', s.toFixed(4));
    },
};

const kind = (scene: HTMLElement) => prepare[scene.dataset.scene ?? ''];

function play(scene: HTMLElement): void {
    kind(scene)?.(scene);
    void scene.offsetWidth; // fija el punto de partida antes de que empiece la transición
    scene.classList.add('is-on');
}

function lightDays(list: HTMLElement, p: number, last: number[]): void {
    const items = list.querySelectorAll<HTMLElement>(':scope > li');
    dayFills(p, items.length).forEach((f, i) => {
        if (Math.abs(f - (last[i] ?? -1)) < 0.002) return;
        last[i] = f;
        items[i].style.setProperty('--f', f.toFixed(4));
        items[i].classList.toggle('is-lit', f > 0.999);
    });
}

// Escucha el scroll solo mientras la lista está en pantalla; al salir se asienta una vez más.
function followScroll(list: HTMLElement): void {
    const last: number[] = [];
    let queued = false;
    const update = () => {
        queued = false;
        const r = list.getBoundingClientRect();
        lightDays(list, scrollProgress(r.top, r.height, window.innerHeight), last);
    };
    const onScroll = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(update);
    };
    new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) window.addEventListener('scroll', onScroll, { passive: true });
        else window.removeEventListener('scroll', onScroll);
        onScroll();
    }).observe(list);
    window.addEventListener('resize', onScroll);
}

export function setupScenes(): void {
    const scenes = Array.from(document.querySelectorAll<HTMLElement>('[data-scene]'));
    const days = Array.from(document.querySelectorAll<HTMLElement>('[data-days]'));
    if (scenes.length === 0 && days.length === 0) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window);
    document.documentElement.classList.add('scenes');
    if (still) {
        scenes.forEach((s) => s.classList.add('is-on'));
        days.forEach((d) => lightDays(d, 1, []));
        return;
    }

    scenes.forEach((s) => kind(s)?.(s));
    const io = new IntersectionObserver(
        (entries) => {
            for (const e of entries) {
                if (!e.isIntersecting) continue;
                io.unobserve(e.target);
                play(e.target as HTMLElement);
            }
        },
        { rootMargin: '0px 0px -25% 0px' },
    );
    scenes.forEach((s) => io.observe(s));

    let timer = 0;
    window.addEventListener('resize', () => {
        clearTimeout(timer);
        timer = window.setTimeout(() => scenes.forEach((s) => s.classList.contains('is-on') || kind(s)?.(s)), 150);
    });

    days.forEach(followScroll);
}
```

`assets/js/enhance.ts`: add at the top, below the header comment:

```ts
import { setupScenes } from './scenes.mts';
```

and in the `DOMContentLoaded` listener, after `setupActiveNav();`:

```ts
    setupScenes();
```

- [ ] **Step 2: Write the Verith plan**

`templates/components/products/plans.templ`. Its coordinates match the 2556 × 1540 capture `static/img/accountableholo/pestana_summary_modo_obscuro.png`:

```templ
package products

// Planos de línea por producto: solo los productos con plano tienen barrido de luz.
func planFor(slug string) templ.Component {
	if slug == "verith" {
		return verithPlan()
	}
	return nil
}

// Plano de la pantalla de resumen de Verith, alineado con su captura (2556 × 1540).
templ verithPlan() {
	<svg viewBox="0 0 2556 1540" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
		<rect x="12" y="20" width="2528" height="1505" rx="14"></rect>
		<path d="M12 72H2540M425 72V1525"></path>
		<rect x="22" y="153" width="398" height="60" rx="4" fill="currentColor" fill-opacity=".08"></rect>
		<path d="M22 278H420M22 342H420M22 407H420M22 472H420"></path>
		<g stroke-opacity=".45">
			<path d="M72 183H300M72 247H230M72 312H165M72 376H160M72 441H170M72 506H270"></path>
			<path d="M452 112H660M1153 112H1350M458 268H620M1158 268H1300M1856 268H1960"></path>
			<path d="M690 340H885M1390 340H1580M2100 340H2270M845 430H1080M1880 430H2150M1950 1143H2080"></path>
			<path d="M458 1240H925M470 1320H612M2270 1320H2508M470 1483H655M2270 1483H2508"></path>
		</g>
		<rect x="442" y="146" width="691" height="59" rx="4"></rect>
		<rect x="1143" y="146" width="687" height="59" rx="4"></rect>
		<rect x="1842" y="146" width="691" height="59" rx="4" fill="currentColor" fill-opacity=".12"></rect>
		<rect x="443" y="228" width="687" height="142" rx="4"></rect>
		<rect x="1143" y="228" width="687" height="142" rx="4"></rect>
		<rect x="1842" y="228" width="691" height="142" rx="4"></rect>
		<rect x="602" y="544" width="721" height="481"></rect>
		<path d="M735 570H1300M735 630H1300M735 690H1300M735 750H1300M735 810H1300M735 870H1300" stroke-opacity=".3"></path>
		<path d="M730 928H1300"></path>
		<rect x="742" y="667" width="270" height="261" fill="currentColor" fill-opacity=".1"></rect>
		<rect x="1018" y="798" width="270" height="130" fill="currentColor" fill-opacity=".1"></rect>
		<rect x="1612" y="502" width="800" height="565"></rect>
		<circle cx="2014" cy="770" r="200"></circle>
		<path d="M2014 770V570M2014 770L2203 707M2014 770L2167 893M2014 770L1993 969M2014 770L1846 880"></path>
		<rect x="443" y="1200" width="2090" height="325" rx="4"></rect>
		<rect x="457" y="1355" width="2063" height="17" rx="8" fill="currentColor" fill-opacity=".2"></rect>
	</svg>
}
```

- [ ] **Step 3: Wrap the capture**

In `ProductShowcase` (`templates/components/products/products.templ`), replace the `<img … />` element with:

```templ
			<div
				class="sweep relative overflow-hidden rounded-xl"
				if planFor(p.Slug) != nil {
					data-scene="sweep"
				}
			>
				<img
					src={ p.Image }
					alt={ p.ImageAlt }
					loading="lazy"
					class="w-full rounded-xl transition-transform duration-700 group-hover:scale-[1.02]"
				/>
				if planFor(p.Slug) != nil {
					<div class="sweep-cover" aria-hidden="true"><div class="sweep-plan">@planFor(p.Slug)</div></div>
					<span class="sweep-beam" aria-hidden="true"></span>
				}
			</div>
```

- [ ] **Step 4: Add the CSS**

Append to the end of `assets/css/input.css`, outside any `@layer`:

```css
/* Escenas de las secciones. Sin capa a propósito: deben ganar a las utilidades de Tailwind.
   Los estados iniciales solo aplican bajo html.scenes, que añade scenes.mts. */

/* Verith: la luz revela la captura sobre su plano. */
.sweep-cover,
.sweep-beam {
    display: none;
}

.scenes .sweep-cover {
    display: block;
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--surface);
}

.sweep-plan {
    position: absolute;
    inset: 0;
    color: rgb(var(--brasa-rgb));
    background-image:
        linear-gradient(rgba(var(--brasa-rgb), 0.07) 1px, transparent 1px),
        linear-gradient(90deg, rgba(var(--brasa-rgb), 0.07) 1px, transparent 1px);
    background-size: 24px 24px;
}

.sweep-plan svg {
    width: 100%;
    height: 100%;
    opacity: 0.7;
}

.sweep-plan svg * {
    vector-effect: non-scaling-stroke;
}

.scenes .sweep-beam {
    display: block;
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
}

.sweep-beam::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 2px;
    background: rgb(var(--light-rgb));
    box-shadow: 0 0 18px 5px rgba(var(--halo-rgb), 0.55);
}

.scenes [data-scene='sweep'].is-on .sweep-cover {
    transform: translateX(101%);
    transition: transform 1.6s cubic-bezier(0.65, 0, 0.35, 1) 0.15s;
}

.scenes [data-scene='sweep'].is-on .sweep-plan {
    transform: translateX(-101%);
    transition: transform 1.6s cubic-bezier(0.65, 0, 0.35, 1) 0.15s;
}

.scenes [data-scene='sweep'].is-on .sweep-beam {
    transform: translateX(100%);
    transition: transform 1.6s cubic-bezier(0.65, 0, 0.35, 1) 0.15s;
    animation: sweep-beam 1.6s linear 0.15s backwards;
}

@keyframes sweep-beam {
    0% { opacity: 0; }
    8% { opacity: 1; }
    85% { opacity: 1; }
    100% { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
    .scenes [data-scene] *,
    .scenes [data-scene] *::before,
    .scenes [data-scene] *::after,
    .scenes [data-days] * {
        transition: none !important;
        animation: none !important;
    }
}
```

The `!important` inside the reduced-motion rule is intentional. It is the only way to override the transitions and animations above when the preference changes in the middle of a visit.

- [ ] **Step 5: Type-check, build and serve**

Run: `npx tsc --noEmit -p . && npm test`, then the build and serve block from «Cómo compilar y servir».
Expected: no type errors, 16 tests pass, `200`.

- [ ] **Step 6: Verify in the browser**

With Playwright MCP `browser_run_code_unsafe` at 1440 × 900:

```js
async (page) => {
  await page.goto('http://localhost:3055/');
  const s = page.locator('[data-scene="sweep"]');
  const before = await s.evaluate((el) => ({ on: el.classList.contains('is-on'), scenes: document.documentElement.classList.contains('scenes') }));
  await s.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  const mid = await page.locator('.sweep-cover').evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(1200);
  const end = await s.evaluate((el) => ({ on: el.classList.contains('is-on'), live: document.getAnimations().length }));
  return { before, mid, end };
}
```

Expected: `before.on === false` and `before.scenes === true`. `mid` is a matrix with an x translation between 0 and the width. `end.on === true` and `end.live === 0`.

Take screenshots of the capture area at about 0.9 s (halfway) and at the end, in the dark theme, the light theme (`localStorage.setItem('theme','light')`, then reload) and at 390 × 844. Check that the plan lines line up with the real capture: the sidebar, the three cards, both charts and the budget bar.

Then verify these cases:

- **No JS** (`javaScriptEnabled: false` in a new context): the capture is visible and `.sweep-cover` has `display: none`.
- **Reduced motion** (`page.emulateMedia({ reducedMotion: 'reduce' })`): the capture is visible without a sweep.
- **`/productos`:** the same sweep plays.

- [ ] **Step 7: Validate with frontend-design**

Invoke `frontend-design:frontend-design` and critique the screenshots against these questions:

- Does it read as «the light reveals what was planned»?
- Is the beam restrained, with no off-palette glow?
- Is the plan legible but discreet in light mode?
- Does anything look like a generic loading effect?

Fix whatever does not pass, then rebuild and capture again.

- [ ] **Step 8: Commit**

```bash
git add assets/js/scenes.mts assets/js/enhance.ts templates/components/products/plans.templ templates/components/products/plans_templ.go templates/components/products/products.templ templates/components/products/products_templ.go assets/css/input.css
git commit -m "feat: motor de escenas y barrido de luz sobre el plano de Verith

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Servicios, un bloque que se separa

**Files:**
- Modify: `templates/components/services/services.templ:48-50`
- Modify: `assets/css/input.css` (append to the «Escenas» block)

**Interfaces:**
- Consumes: `prepare.split` from Task 2. It writes `--dx`/`--dy` in each `[data-card]`; the cards' `offsetParent` must be the grid, so the grid must be `relative`.

- [ ] **Step 1: Mark the grid and the cards**

In `services.templ`:
- Replace `<div class="grid md:grid-cols-2 gap-6">` with `<div data-scene="split" class="relative grid md:grid-cols-2 gap-6">`.
- Replace the `<article …>` class with: `data-card class="group relative flex flex-col p-8 rounded-2xl bg-surface/70 border border-fg/10 hover:border-marro-red/50 transition-colors"`.
- Wrap the card's content in `<div data-card-body class="flex flex-col flex-1">…</div>`. It fades as a single block: fading each child separately, or animating the radius, produced 19–29 slow frames with CPU ×4/×6.

This removes `reveal` and `backdrop-blur-sm`. A blur over a solid background changes nothing visually, and it makes every frame that moves the card more expensive.

- [ ] **Step 2: Add the CSS**

```css
/* Servicios: un solo bloque que la luz separa en cuatro.
   Solo transform y opacity: el radio no cambia y cada tarjeta funde su contenido de una vez. */
[data-card]::after {
    content: '';
    position: absolute;
    inset: -1px;
    border-radius: inherit;
    border: 1px solid rgb(var(--brasa-rgb));
    box-shadow: 0 0 22px rgba(var(--red-rgb), 0.35);
    opacity: 0;
    pointer-events: none;
}

.scenes [data-scene='split'] [data-card] {
    transform: translate(var(--dx, 0px), var(--dy, 0px));
}

.scenes [data-scene='split'] [data-card]::after {
    opacity: 1;
}

.scenes [data-scene='split'] [data-card-body] {
    opacity: 0;
}

.scenes [data-scene='split'].is-on [data-card] {
    transform: none;
    transition:
        transform 1.05s cubic-bezier(0.16, 1, 0.3, 1) 0.2s,
        border-color 0.2s;
}

.scenes [data-scene='split'].is-on [data-card]::after {
    opacity: 0;
    transition: opacity 0.9s ease 0.55s;
}

.scenes [data-scene='split'].is-on [data-card-body] {
    opacity: 1;
    transition: opacity 0.6s ease-out calc(0.55s + var(--k, 0) * 0.08s);
}

[data-card]:nth-child(2) { --k: 1; }
[data-card]:nth-child(3) { --k: 2; }
[data-card]:nth-child(4) { --k: 3; }
```

- [ ] **Step 3: Build, serve and verify**

Run the build and serve block. Then use `browser_run_code_unsafe`:

```js
async (page) => {
  await page.goto('http://localhost:3055/#servicios');
  await page.waitForTimeout(150);
  const g = page.locator('[data-scene="split"]');
  const gathered = await g.evaluate((el) => {
    const r = [...el.querySelectorAll('[data-card]')].map((c) => c.getBoundingClientRect());
    return { on: el.classList.contains('is-on'), gapX: r[1].left - r[0].right, gapY: r[2].top - r[0].bottom };
  });
  await page.waitForTimeout(2000);
  const done = await g.evaluate((el) => ({ on: el.classList.contains('is-on'), live: document.getAnimations().length,
    tf: [...el.querySelectorAll('[data-card]')].map((c) => getComputedStyle(c).transform) }));
  return { gathered, done };
}
```

Expected: at 150 ms `gapX` and `gapY` are close to 0, or the scene is already playing and they are under 24. In `done`, every `tf` is `none` and `live === 0`.

If landing directly on `#servicios` triggers playback before the measurement, check the initial gathered state by navigating to `/` and scrolling with `page.mouse.wheel` until the grid sits at 80–95 % of the viewport.

Take screenshots of the gathered, mid-split and final states at 1440 (2 × 2) and at 390 (one column). Also check:

- In one column the four cards gather vertically into a single block.
- Card hover still changes the border.
- Without JS and with reduced motion, the cards appear in place.
- The grid does not change height: compare `getBoundingClientRect().height` before and after.

- [ ] **Step 4: Validate with frontend-design**

Critique these points:

- Does the gathered block read as one piece with seams of light, or as four overlapping cards?
- Do the inner corners leave visible holes?
- Is the separation calm, or does it bounce?

Adjust the gathered radius, the seam intensity or the timings until it passes.

- [ ] **Step 5: Commit**

```bash
git add templates/components/services/services.templ templates/components/services/services_templ.go assets/css/input.css
git commit -m "feat: servicios nacen de un solo bloque que se separa en cuatro

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: IA, un pulso que enciende los patrones

**Files:**
- Modify: `templates/components/ai/ai.templ:30-35`
- Modify: `assets/css/input.css` (append to the «Escenas» block)

**Interfaces:**
- Consumes: Task 2's trigger. `pulse` needs no `prepare`.

- [ ] **Step 1: Mark the list**

In `ai.templ`:
- The `<ul class="grid sm:grid-cols-2 …">` gets `data-scene="pulse"`.
- Each `<li>` changes to `class={ "pulse-cell bg-bg p-7", templ.KV("sm:col-span-2", i == len(patterns)-1) }`. This removes `reveal`: the content is always visible and the pulse only adds light.
- The name `<p>` changes to `class="pulse-name font-mono text-[11px] uppercase tracking-widest text-brasa mb-3"`.

- [ ] **Step 2: Add the CSS**

```css
/* IA: un aliento recorre los patrones y los enciende en orden. */
.pulse-cell {
    position: relative;
    isolation: isolate;
}

.pulse-cell::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: radial-gradient(120% 100% at 0% 0%, rgba(var(--red-rgb), 0.22), transparent 62%);
    opacity: 0;
    pointer-events: none;
}

.pulse-cell:nth-child(2) { --i: 1; }
.pulse-cell:nth-child(3) { --i: 2; }
.pulse-cell:nth-child(4) { --i: 3; }
.pulse-cell:nth-child(5) { --i: 4; }
.pulse-cell:nth-child(6) { --i: 5; }

.scenes [data-scene='pulse'] .pulse-name {
    color: var(--fg-subtle);
}

.scenes [data-scene='pulse'].is-on .pulse-name {
    color: var(--brasa);
    transition: color 0.5s ease calc(0.3s + var(--i, 0) * 0.18s);
}

.scenes [data-scene='pulse'].is-on .pulse-cell::before {
    animation: pulse-breath 1.5s ease-in-out calc(var(--i, 0) * 0.18s) backwards;
}

@keyframes pulse-breath {
    0% { opacity: 0; }
    35% { opacity: 1; }
    100% { opacity: 0; }
}
```

- [ ] **Step 3: Build, serve and verify**

Run the build. Scroll to `#ia`, wait 2.5 s, then evaluate:

```js
() => ({
  on: document.querySelector('[data-scene="pulse"]').classList.contains('is-on'),
  colors: [...document.querySelectorAll('.pulse-name')].map((p) => getComputedStyle(p).color),
  brasa: getComputedStyle(document.documentElement).getPropertyValue('--brasa').trim(),
  live: document.getAnimations().length,
})
```

Expected: `on === true`, every color equals `--brasa` in `rgb(...)` form, and `live === 0`.

Take screenshots at about 0.5 s and 1 s (wave halfway) and at the end, dark and light. Check contrast: `--fg-subtle` against `--bg` is at least 4.5:1 in both themes, and the final text keeps the same contrast it has today.

- [ ] **Step 4: Validate with frontend-design**

Critique these points:

- Does the wave read as breath, traveling in reading order?
- Is the glow subtle in the light theme, without pink?
- Does it compete with the hero?

Adjust the intensity or the stagger until it passes.

- [ ] **Step 5: Commit**

```bash
git add templates/components/ai/ai.templ templates/components/ai/ai_templ.go assets/css/input.css
git commit -m "feat: un pulso enciende los patrones de IA en orden

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Proyectos, la segunda captura emerge de la primera

**Files:**
- Modify: `templates/components/portfolio/portfolio.templ:38-45`
- Modify: `assets/css/input.css` (append to the «Escenas» block)

**Interfaces:**
- Consumes: `prepare.emerge` from Task 2. Both images share the container `relative` as `offsetParent`; when the second one is hidden (`offsetWidth === 0`, below `sm`), nothing is prepared.

- [ ] **Step 1: Mark the images**

In `ProjectCase`:
- The image container gets `data-scene="emerge"`, keeping its classes.
- The first `<img>` gets `data-emerge-from`.
- The second `<img>` gets `data-emerge`.

- [ ] **Step 2: Add the CSS**

```css
/* Proyectos: la segunda captura se desprende de la primera. */
.scenes [data-scene='emerge'] [data-emerge] {
    opacity: 0;
    transform-origin: 0 0;
    transform: translate(var(--dx, 0px), var(--dy, 0px)) scale(var(--s, 1));
}

.scenes [data-scene='emerge'].is-on [data-emerge] {
    opacity: 1;
    transform: none;
    transition:
        transform 1.3s cubic-bezier(0.16, 1, 0.3, 1) 0.1s,
        opacity 0.35s ease-out 0.1s;
}
```

- [ ] **Step 3: Build, serve and verify**

Run the build. At 1440, place the scene at 85 % of the viewport. That is still before the trigger at 75 %, and `prepare` already ran at setup. Measure, then let it play:

```js
async (page) => {
  await page.goto('http://localhost:3055/');
  await page.evaluate(() => { const el = document.querySelector('[data-scene="emerge"]'); scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.85); });
  await page.waitForTimeout(100);
  const s = page.locator('[data-scene="emerge"]').first();
  const waiting = await s.evaluate((el) => !el.classList.contains('is-on'));
  const start = await s.evaluate((el) => {
    const a = el.querySelector('[data-emerge-from]').getBoundingClientRect();
    const b = el.querySelector('[data-emerge]').getBoundingClientRect();
    return { dx: b.left - a.left, dy: b.top - a.top, dw: b.width - a.width };
  });
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(1700);
  const end = await s.evaluate((el) => ({ tf: getComputedStyle(el.querySelector('[data-emerge]')).transform, live: document.getAnimations().length }));
  return { waiting, start, end };
}
```

Expected: `waiting === true`, and before playback the second capture measures 60 % of the first and is centered on it (`|dx - 0.2·w|` and `|dw + 0.4·w|` under 2 px). At the end `tf === 'none'` and `live === 0`.

Repeat on `/proyectos` (alternating `flip`) and at 390 px, where there is no second image, no errors and the first image is visible. Take screenshots halfway and at the end.

- [ ] **Step 4: Validate with frontend-design**

Critique these points:

- Does it read as «the second is born from the first», or as a generic zoom?
- Does the shadow grow with the separation?
- Is there a jump at the start?

Adjust until it passes.

- [ ] **Step 5: Commit**

```bash
git add templates/components/portfolio/portfolio.templ templates/components/portfolio/portfolio_templ.go assets/css/input.css
git commit -m "feat: la segunda captura del proyecto emerge de la primera

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Proceso, los días de la obra con el scroll

**Files:**
- Modify: `templates/components/process/process.templ:24-31`
- Modify: `assets/css/input.css` (append to the «Escenas» block)

**Interfaces:**
- Consumes: `followScroll` and `lightDays` from Task 2. They write `--f` and `is-lit` in each `li` child of `[data-days]`.

- [ ] **Step 1: Mark the list**

In `process.templ`:
- The `<ol …>` gets `data-days`.
- Each `<li>` changes to `class="reveal relative bg-bg p-8 flex flex-col"` and starts with `<span class="day-line" aria-hidden="true"></span>`.
- The number `<span>` changes to `class="day-num font-mono text-sm text-brasa mb-8"`.

- [ ] **Step 2: Add the CSS**

```css
/* Proceso: una línea de luz recorre los días al ritmo del scroll. */
.day-line {
    display: none;
}

.scenes .day-line {
    display: block;
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(90deg, rgb(var(--red-rgb)), rgb(var(--brasa-rgb)));
    box-shadow: 0 0 12px rgba(var(--red-rgb), 0.5);
    transform: scaleX(var(--f, 0));
    transform-origin: left;
}

.scenes [data-days] .day-num {
    color: var(--fg-subtle);
    transition: color 0.4s ease;
}

.scenes [data-days] .is-lit .day-num {
    color: var(--brasa);
}
/* La punta de la luz: viaja con el borde (solo transform) y se apaga en cada extremo. */
.scenes [data-days] > li::after {
    content: '';
    position: absolute;
    top: -4px;
    left: -5px;
    width: 100%;
    height: 10px;
    background: radial-gradient(circle at 5px 50%, rgb(var(--light-rgb)) 0 2.5px, rgba(var(--halo-rgb), 0.55) 3.5px, transparent 9px) no-repeat;
    transform: translateX(calc(var(--f, 0) * 100%));
    opacity: min(1, calc(var(--f, 0) * (1 - var(--f, 0)) * 14));
    pointer-events: none;
}
```

- [ ] **Step 3: Build, serve and verify**

Run the build. Then:

```js
async (page) => {
  await page.goto('http://localhost:3055/');
  const read = () => page.evaluate(() => [...document.querySelectorAll('[data-days] > li')].map((li) => +getComputedStyle(li).getPropertyValue('--f') || 0));
  const top = await page.evaluate(() => document.querySelector('[data-days]').getBoundingClientRect().top + scrollY);
  const out = [];
  for (const k of [0.95, 0.75, 0.6, 0.45, 0.2]) {
    await page.evaluate(([t, kk]) => scrollTo(0, t - innerHeight * kk), [top, k]);
    await page.waitForTimeout(120);
    out.push(await read());
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
  const away = await read();
  return { out, away };
}
```

Expected:

- The rows of `out` grow monotonically in reading order: they start at `[0,0,0,0]` and end at `[1,1,1,1]`.
- `away` is all 0. Leaving upward resets it, because it follows the scroll in both directions.
- When the list is off screen there are no scroll listeners: scroll 20 times with `page.mouse.wheel` in the hero and confirm that no `--f` writes happen.

Take screenshots at 1440 (4 columns), at 768 (2 × 2) and at 390 (one column), dark and light. With reduced motion, all four lines are full and the numbers are lit.

- [ ] **Step 4: Validate with frontend-design**

Critique these points:

- Does the line read as «day after day of work»?
- In 2 × 2 and one column, is the order still clear?
- Does the glow cut against the `overflow-hidden` of the `ol`?

Adjust until it passes.

- [ ] **Step 5: Commit**

```bash
git add templates/components/process/process.templ templates/components/process/process_templ.go assets/css/input.css
git commit -m "feat: una línea de luz recorre los días del proceso con el scroll

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Contacto, el toque al enviar con éxito

**Files:**
- Modify: `templates/components/contact/contact.templ` (`ContactSuccess`)
- Modify: `assets/css/input.css` (append to the «Escenas» block)

**Interfaces:**
- Consumes: nothing from the runtime. The fragment arrives from the server (Datastar replaces `#contact-form-content`) and the CSS animation starts on insertion. It needs no `html.scenes`, because it only exists after a successful send, which requires JS.

- [ ] **Step 1: Replace the success icon and copy**

In `ContactSuccess`, replace the `<div class="h-20 w-20 …">…</div>`, the `<h3>` and the `<p>` that follows with:

```templ
		<div class="touch" aria-hidden="true">
			<span class="touch-dot touch-dot-a"></span>
			<span class="touch-dot touch-dot-b"></span>
			<span class="touch-ring glow-red">
				<svg class="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path class="touch-check" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
				</svg>
			</span>
		</div>
		<div class="touch-copy">
			<h3 class="text-2xl font-bold text-fg mb-2">Mensaje recibido</h3>
			<p class="text-fg-muted">Gracias por escribirnos. Te respondemos en menos de 24 horas hábiles.</p>
		</div>
```

On the same WhatsApp link in that fragment, add `rel="noopener"` next to `target="_blank"`.

- [ ] **Step 2: Add the CSS**

```css
/* Contacto: dos puntos de luz se unen y el mensaje queda recibido. */
.touch {
    position: relative;
    width: 5rem;
    height: 5rem;
    margin: 0 auto 1.5rem;
}

.touch-ring {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 9999px;
    background: rgba(var(--red-rgb), 0.1);
    color: var(--brasa);
}

.touch-dot {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 0.625rem;
    height: 0.625rem;
    margin: -0.3125rem;
    border-radius: 9999px;
    background: rgb(var(--light-rgb));
    box-shadow: 0 0 14px 3px rgba(var(--halo-rgb), 0.6);
    opacity: 0;
}

@media (prefers-reduced-motion: no-preference) {
    .touch-dot-a { animation: touch-a 0.75s cubic-bezier(0.55, 0, 0.75, 0.2) backwards; }
    .touch-dot-b { animation: touch-b 0.75s cubic-bezier(0.55, 0, 0.75, 0.2) backwards; }
    .touch-ring { animation: touch-ring 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.66s backwards; }
    .touch-check { stroke-dasharray: 20; animation: touch-check 0.4s ease-out 1.05s backwards; }
    .touch-copy { animation: fade-in-up 0.6s ease-out 0.9s backwards; }
}

@keyframes touch-a {
    0% { opacity: 0; transform: translateX(-6rem); }
    25% { opacity: 1; }
    88% { opacity: 1; transform: none; }
    100% { opacity: 0; transform: scale(2.6); }
}

@keyframes touch-b {
    0% { opacity: 0; transform: translateX(6rem); }
    25% { opacity: 1; }
    88% { opacity: 1; transform: none; }
    100% { opacity: 0; transform: scale(2.6); }
}

@keyframes touch-ring {
    from { opacity: 0; transform: scale(0.4); }
    to { opacity: 1; transform: none; }
}

@keyframes touch-check {
    from { stroke-dashoffset: 20; }
    to { stroke-dashoffset: 0; }
}
```

- [ ] **Step 3: Build, serve and verify without sending email**

Do not send a real form: that would send an email to Nelson. Render the fragment with a temporary Go test that is **not committed**, `internal/web/handlers/zz_preview_test.go`:

```go
package handlers

import (
	"context"
	"os"
	"testing"

	"github.com/nelsonmarro/vapulabs-web/templates/components/contact"
)

func TestPreviewSuccess(t *testing.T) {
	out := os.Getenv("OUT")
	if out == "" {
		t.Skip("OUT no definido")
	}
	f, err := os.Create(out)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := contact.ContactSuccess().Render(context.Background(), f); err != nil {
		t.Fatal(err)
	}
}
```

```bash
OUT="$S/success.html" go test ./internal/web/handlers -run TestPreviewSuccess -count=1; rm internal/web/handlers/zz_preview_test.go; cat "$S/success.html"
```

Inject it the way Datastar would. Paste the contents of `success.html` as the literal `HTML`:

```js
async (page) => {
  const HTML = `…contenido de success.html…`;
  await page.goto('http://localhost:3055/#contacto');
  await page.evaluate((h) => { document.getElementById('contact-form-content').innerHTML = h; }, HTML);
}
```

In the same step, `internal/web/handlers/contact_test.go:27` expects `"¡Mensaje Recibido!"`: change it to `"Mensaje recibido"`, and add the file to that task's commit.

Take screenshots at 0.3 s (dots on their way), 0.7 s (the touch), 1.2 s and the end, dark and light. Expected: at the end `document.getAnimations().length === 0` and the check is fully drawn. With reduced motion the final state appears immediately.

Run `go test ./...`: `contact_test.go` must pass with the new text.

- [ ] **Step 4: Validate with frontend-design**

Critique these points:

- Does the meeting of the two points read as «we connected», with no religious connotation?
- Is the light theme legible?
- Does the copy match «Respondemos en menos de 24 h hábiles»?

Adjust until it passes.

- [ ] **Step 5: Commit**

```bash
git add templates/components/contact/contact.templ templates/components/contact/contact_templ.go assets/css/input.css internal/web/handlers/contact_test.go
git commit -m "feat: dos puntos de luz se unen al recibir un mensaje de contacto

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Fluidez, casos límite y cierre

**Files:**
- Modify: `docs/superpowers/specs/2026-12-01-animacion-creacion-design.md` (sección «Orden» y notas de implementación)

- [ ] **Step 1: Measure smoothness across the whole home**

With `browser_run_code_unsafe` at 1440 × 900, run this measurement. Repeat it with CPU ×1, CPU ×4 and at 390 × 844 with CPU ×6:

```js
async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto('http://localhost:3055/');
  await page.waitForTimeout(12000); // el hero termina su presentación
  await page.evaluate(() => {
    window.__f = []; window.__cls = 0; let last = performance.now();
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: false });
    const tick = (t) => { window.__f.push(t - last); last = t; if (window.__run) requestAnimationFrame(tick); };
    window.__run = true; requestAnimationFrame(tick);
  });
  const h = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 100) { await page.mouse.wheel(0, 100); await page.waitForTimeout(40); }
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => { window.__run = false; const f = window.__f.slice(1).sort((a, b) => a - b);
    return { frames: f.length, slow: f.filter((x) => x > 33).length, p99: f[Math.floor(f.length * 0.99)], max: f[f.length - 1], cls: window.__cls, live: document.getAnimations().length,
      played: [...document.querySelectorAll('[data-scene]')].every((s) => s.classList.contains('is-on')) }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return r;
}
```

Expected: `slow === 0` in all three configurations, `cls < 0.01`, `live === 0` and `played === true`.

First check the load with `uptime`. If it is above 4 because of other sessions, wait or note it, and report the measurement honestly.

If there are slow frames, record a trace with `performance_start_trace` / `performance_stop_trace` (chrome-devtools MCP) and find the cause before touching anything. Use superpowers:systematic-debugging.

- [ ] **Step 2: Cover the edge cases**

Check each case and record whether it passes or fails:

1. **No JS:** home, `/productos` and `/proyectos` show everything (captures, cards, patterns, days with full numbers in brasa).
2. **Reduced motion:** final states with no transitions, and `getAnimations()` empty.
3. **Arriving through `/#contacto`:** scrolling up, each scene plays as it enters from above, with no jumps.
4. **Resize from 1440 to 390** before reaching Servicios: when it arrives it gathers into a single column, and there are no huge offsets.
5. **Theme change** in the middle of the Verith sweep: no jump.
6. **Fast scroll to the bottom and back up:** each scene played once, and the days follow the scroll in both directions.
7. **Console:** no errors on any page.
8. **Mobile at 390:** no horizontal overflow (`document.documentElement.scrollWidth === innerWidth`).
9. **Hero:** it is unchanged. Its 10 tests still pass, and Task 8 shows no slow frames during its presentation.

- [ ] **Step 3: Run the full suite**

Run: `npx tsc --noEmit -p . && npm test && go vet ./... && go test ./...`
Expected: all green. That means 16 JS tests and the Go suite.

- [ ] **Step 4: Update the spec**

In `docs/superpowers/specs/2026-12-01-animacion-creacion-design.md`, replace the «Orden» section with:

```markdown
## Orden

1. Hero, color y tipografía: aprobado por Nelson el 2026-12-01.
2. Secciones: plan en `docs/superpowers/plans/2026-12-01-escenas-secciones.md`. Cada escena se reproduce una vez al
   entrar en vista (Proceso sigue el scroll), solo con `transform` y `opacity`, y sin JS todo queda en su estado final.
3. Nada se publica sin el visto bueno de Nelson.
```

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/specs/2026-12-01-animacion-creacion-design.md
git commit -m "docs: estado de las escenas de las secciones

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 6: Report to Nelson, without publishing**

Leave the server running on `http://localhost:3055` and give him a short summary in Spanish covering:

- What he will see in each section.
- What changed after the frontend-design review.
- The measurements, honest, including load from other sessions if there was any.
- The edge cases, passed and failed.
- The limits: untested on Safari, Firefox and a real phone.

Ask for his verdict. No push, PR or deploy without his OK.
