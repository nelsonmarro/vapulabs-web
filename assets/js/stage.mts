// Escenario WebGL: la luz en un triángulo y todas las motas en un solo dibujo.
// Posiciones y tamaños en píxeles CSS.

export const STATIC = 13; // u, v de partida; u, v de llegada; tamaños; r, g, b de partida y de llegada; tipo
export const LIVE = 7; // x, y, escala, giro, alfa, calor, nacido

const LIGHT_VS = `#version 300 es
out vec2 p; void main(){ p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); p.y = 1. - p.y; }`;

const LIGHT_FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform vec2 size, at; uniform vec3 red, halo, hot; uniform float glow, reach, core, flare, flareW, ring, ringR, dark;
float noise(vec2 c){ return fract(52.9829189 * fract(dot(c, vec2(.06711056, .00583715)))); }
void main(){
  vec2 d = p * size - at; float r = length(d);
  float k = max(0., 1. - r / max(reach, 1.));
  float a = glow * mix(.2, .62, dark) * k * k * (3. - 2. * k) * (.35 + .65 * k);
  a = max(0., a + (noise(gl_FragCoord.xy) - .5) / 160. * step(.0001, a));
  vec4 c = vec4(mix(red, halo, k * k * k) * a, a);
  float f = flare * smoothstep(1., 0., abs(d.x) / max(flareW, 1.)) * exp(-d.y * d.y / (18. + 60. * flare));
  float n = core * (exp(-r * r / 90.) + .45 * exp(-r / 26.));
  float w = 10. + 46. * (1. - ring); float q = ring * .2 * exp(-pow((r - ringR) / w, 2.));
  float s = min(1., f * .9 + n + q);
  o = c + vec4(hot * s, s * (1. - dark));
}`;

// Cada mota pasa de un carácter a otro en la GPU: dos celdas del atlas y una mezcla.
const MOTE_VS = `#version 300 es
layout(location=0) in vec4 cells; layout(location=1) in vec2 sizes; layout(location=2) in vec3 from; layout(location=5) in vec4 into;
layout(location=3) in vec4 pos; layout(location=4) in vec3 mood;
uniform vec2 size; uniform float cell; out vec4 uv; out vec3 tint; out vec3 m; flat out float speck;
void main(){
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 c = (q - .5) * mix(sizes.x, sizes.y, mood.z) * pos.z; float s = sin(pos.w), k = cos(pos.w);
  vec2 at = pos.xy + vec2(c.x * k - c.y * s, c.x * s + c.y * k);
  gl_Position = vec4(at / size * 2. - 1., 0., 1.); gl_Position.y = -gl_Position.y;
  uv = cells + (q * cell).xyxy; tint = mix(from, into.rgb, mood.z); m = mood; speck = into.a;
}`;

const MOTE_FS = `#version 300 es
precision mediump float; in vec4 uv; in vec3 tint; in vec3 m; flat in float speck; out vec4 o;
uniform sampler2D atlas; uniform vec3 hot, lit; uniform float dark;
void main(){
  float a = mix(texture(atlas, uv.xy).a, texture(atlas, uv.zw).a, m.z) * m.x;
  if (speck > .5) { o = vec4(lit * a, a * (1. - dark)); return; }
  o = vec4(mix(tint, hot, m.y * mix(1., .6, m.z)) * a, a);
}`;

export type Light = { x: number; y: number; glow: number; reach: number; core: number; flare: number; flareW: number; ring: number; ringR: number };
export type Palette = { red: number[]; halo: number[]; hot: number[]; lit: number[]; dark: boolean };

export function createStage(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;

    const build = (vs: string, fs: string) => {
        const p = gl.createProgram()!;
        for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
            const s = gl.createShader(type)!;
            gl.shaderSource(s, src);
            gl.compileShader(s);
            gl.attachShader(p, s);
        }
        gl.linkProgram(p);
        return p;
    };
    const lightP = build(LIGHT_VS, LIGHT_FS), moteP = build(MOTE_VS, MOTE_FS);
    if (!gl.getProgramParameter(lightP, gl.LINK_STATUS) || !gl.getProgramParameter(moteP, gl.LINK_STATUS)) return null;

    const uniforms = (p: WebGLProgram) => {
        const at: Record<string, WebGLUniformLocation | null> = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
            const { name } = gl.getActiveUniform(p, i)!;
            at[name] = gl.getUniformLocation(p, name);
        }
        return at;
    };
    const L = uniforms(lightP), M = uniforms(moteP);

    const empty = gl.createVertexArray(), vao = gl.createVertexArray();
    const fixed = gl.createBuffer(), live = gl.createBuffer();
    gl.bindVertexArray(vao);
    const attr = (buffer: WebGLBuffer | null, stride: number, parts: [number, number, number][]) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const [loc, n, offset] of parts) {
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, offset * 4);
            gl.vertexAttribDivisor(loc, 1);
        }
    };
    attr(fixed, STATIC, [[0, 4, 0], [1, 2, 4], [2, 3, 6], [5, 4, 9]]);
    attr(live, LIVE, [[3, 4, 0], [4, 3, 4]]);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let W = 1, H = 1, count = 0, size = 0, pal: Palette;

    return {
        resize(w: number, h: number, ratio: number) {
            W = w; H = h;
            canvas.width = Math.max(1, Math.round(w * ratio));
            canvas.height = Math.max(1, Math.round(h * ratio));
            gl.viewport(0, 0, canvas.width, canvas.height);
        },
        load(atlas: HTMLCanvasElement, cell: number, n: number, palette: Palette) {
            pal = palette;
            count = n;
            size = cell;
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
            gl.bufferData(gl.ARRAY_BUFFER, count * STATIC * 4, gl.DYNAMIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, live);
            gl.bufferData(gl.ARRAY_BUFFER, count * LIVE * 4, gl.DYNAMIC_DRAW);
        },
        /** Qué carácter es cada mota y en cuál se convierte. Se sube una vez por vuelo. */
        looks(data: Float32Array) {
            // Búfer nuevo en cada subida: no se espera a que la GPU suelte el anterior.
            gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        },
        draw(l: Light, state: Float32Array) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            const dark = pal.dark ? 1 : 0;

            if (l.glow + l.core + l.flare > 0.001) {
                gl.useProgram(lightP);
                gl.bindVertexArray(empty);
                gl.uniform2f(L.size, W, H);
                gl.uniform2f(L.at, l.x, l.y);
                gl.uniform3fv(L.red, pal.red);
                gl.uniform3fv(L.halo, pal.halo);
                gl.uniform3fv(L.hot, pal.lit);
                for (const k of ['glow', 'reach', 'core', 'flare', 'flareW', 'ring', 'ringR'] as const) gl.uniform1f(L[k], l[k]);
                gl.uniform1f(L.dark, dark);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }

            if (count) {
                gl.useProgram(moteP);
                gl.bindVertexArray(vao);
                gl.bindBuffer(gl.ARRAY_BUFFER, live);
                gl.bufferData(gl.ARRAY_BUFFER, state, gl.STREAM_DRAW);
                gl.uniform2f(M.size, W, H);
                gl.uniform1f(M.cell, size);
                gl.uniform3fv(M.hot, pal.hot);
                gl.uniform3fv(M.lit, pal.lit);
                gl.uniform1f(M.dark, dark);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
            }
        },
    };
}
