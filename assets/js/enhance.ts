// Mejoras progresivas de la home: aparición al hacer scroll, enlace activo
// del menú. Sin JS todo queda visible.

import { setupScenes } from './scenes.mts';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function setupReveal(): void {
    const items = document.querySelectorAll<HTMLElement>('.reveal');
    if (!('IntersectionObserver' in window) || reduceMotion) {
        items.forEach((el) => el.classList.add('is-visible'));
        return;
    }
    const io = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    io.unobserve(entry.target);
                }
            });
        },
        { rootMargin: '0px 0px -10% 0px', threshold: 0.1 },
    );
    items.forEach((el) => io.observe(el));
}

function setupActiveNav(): void {
    const links = document.querySelectorAll<HTMLAnchorElement>('[data-nav]');
    if (links.length === 0 || !('IntersectionObserver' in window)) return;

    const setActive = (id: string | null) => {
        links.forEach((link) => {
            const active = link.dataset.nav === id;
            link.classList.toggle('text-brasa', active);
            if (active) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        });
    };

    const sections = Array.from(links)
        .map((link) => document.getElementById(link.dataset.nav ?? ''))
        .filter((el): el is HTMLElement => el !== null);

    const io = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) setActive(entry.target.id);
            });
        },
        { rootMargin: '-45% 0px -50% 0px' },
    );
    sections.forEach((s) => io.observe(s));
}

// Marca el enlace del menú que corresponde a la página actual.
function setupActivePage(): void {
    document.querySelectorAll<HTMLAnchorElement>('[data-page]').forEach((link) => {
        if (window.location.pathname.startsWith(link.dataset.page ?? '\0')) {
            link.classList.add('text-brasa');
            link.setAttribute('aria-current', 'page');
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    setupActivePage();
    setupReveal();
    setupActiveNav();
    setupScenes();
});
