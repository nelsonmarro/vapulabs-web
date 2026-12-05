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
