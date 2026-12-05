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
