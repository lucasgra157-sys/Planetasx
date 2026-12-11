import { CharacterDef, StyleId } from '../types/studio';
import {
  TAU,
  clamp,
  getNoise,
  hexRgb,
  lerp,
  mulberry32,
  Noise3D,
  smooth,
} from './noise';

export const TW = 512;
export const TH = 256;
export const TN = TW * TH;

const SX = new Float32Array(TN);
const SY = new Float32Array(TN);
const SZ = new Float32Array(TN);
const LAT = new Float32Array(TN);
const LON = new Float32Array(TN);

for (let j = 0; j < TH; j++) {
  for (let i = 0; i < TW; i++) {
    const lon = ((i + 0.5) / TW) * TAU;
    const lat = (0.5 - (j + 0.5) / TH) * Math.PI;
    const cl = Math.cos(lat);
    const k = j * TW + i;
    SX[k] = cl * Math.cos(lon);
    SY[k] = Math.sin(lat);
    SZ[k] = cl * Math.sin(lon);
    LAT[k] = lat;
    LON[k] = lon;
  }
}

export interface BaseTexture {
  R: Float32Array;
  G: Float32Array;
  B: Float32Array;
  A: Float32Array | null;
}

export interface CompiledTexture {
  w: number;
  h: number;
  px: Uint32Array;
  cloud: Uint32Array | null;
  shimmer?: boolean;
}

export interface StyleRenderConfig {
  shade: number;
  post: number;
  limb: number;
  ink: string;
  edge: string;
}

export const STYLE_CONFIGS: Record<StyleId, StyleRenderConfig> = {
  real: { shade: 1, post: 0, limb: 0.4, ink: '#1b1826', edge: '#fffdf5' },
  crayon: { shade: 0.55, post: 0, limb: 0, ink: '#1b1826', edge: '#fffdf5' },
  aqua: { shade: 0.5, post: 0, limb: 0.12, ink: '#2a2540', edge: '#ffffff' },
  pixel: { shade: 0.85, post: 4, limb: 0, ink: '#14121e', edge: '#ffffff' },
  neon: { shade: 0.22, post: 0, limb: 0, ink: '#ffffff', edge: '#ffffff' },
  mosaic: { shade: 0.8, post: 0, limb: 0.2, ink: '#1d1a28', edge: '#fffdf5' },
  dots: { shade: 0.5, post: 0, limb: 0, ink: '#1b1826', edge: '#fffdf5' },
  rainbow: { shade: 0.32, post: 0, limb: 0.08, ink: '#1e1b2e', edge: '#ffffff' },
  glitter: { shade: 0.36, post: 0, limb: 0.1, ink: '#1e1b2e', edge: '#ffffff' },
  popart: { shade: 0.45, post: 3, limb: 0, ink: '#111111', edge: '#ffffff' },
  candy: { shade: 0.28, post: 0, limb: 0.06, ink: '#2c1738', edge: '#ffffff' },
  tiedye: { shade: 0.34, post: 0, limb: 0.08, ink: '#1e1b2e', edge: '#ffffff' },
};

function makeRamp(stops: Array<[number, string]>): Uint8Array {
  const lut = new Uint8Array(768);
  const cs = stops.map((s) => [s[0], ...hexRgb(s[1])]);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = cs[0];
    let b = cs[cs.length - 1];
    for (let s = 0; s < cs.length - 1; s++) {
      if (t >= cs[s][0] && t <= cs[s + 1][0]) {
        a = cs[s];
        b = cs[s + 1];
        break;
      }
    }
    const f = b[0] === a[0] ? 0 : clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f;
  }
  return lut;
}

function put(T: BaseTexture, k: number, l: Uint8Array, t: number) {
  const i = (((t < 0 ? 0 : t > 1 ? 1 : t) * 255) | 0) * 3;
  T.R[k] = l[i];
  T.G[k] = l[i + 1];
  T.B[k] = l[i + 2];
}

function mixc(T: BaseTexture, k: number, r: number, g: number, b: number, a: number) {
  T.R[k] += (r - T.R[k]) * a;
  T.G[k] += (g - T.G[k]) * a;
  T.B[k] += (b - T.B[k]) * a;
}

function paintCanvas(T: BaseTexture, fn: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = TW;
  cv.height = TH;
  const c = cv.getContext('2d', { willReadFrequently: true });
  if (!c) return;
  const id = c.createImageData(TW, TH);
  const d = id.data;
  for (let k = 0; k < TN; k++) {
    d[k * 4] = T.R[k];
    d[k * 4 + 1] = T.G[k];
    d[k * 4 + 2] = T.B[k];
    d[k * 4 + 3] = 255;
  }
  c.putImageData(id, 0, 0);
  fn(c);
  const o = c.getImageData(0, 0, TW, TH).data;
  for (let k = 0; k < TN; k++) {
    T.R[k] = o[k * 4];
    T.G[k] = o[k * 4 + 1];
    T.B[k] = o[k * 4 + 2];
  }
}

function crater(c: CanvasRenderingContext2D, x: number, y: number, rad: number, sx: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(sx, 1);
  const g = c.createRadialGradient(-rad * 0.15, -rad * 0.15, rad * 0.1, 0, 0, rad);
  g.addColorStop(0, `rgba(25,25,32,${0.3 * s})`);
  g.addColorStop(0.75, `rgba(25,25,32,${0.38 * s})`);
  g.addColorStop(1, `rgba(25,25,32,${0.05 * s})`);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, rad, 0, TAU);
  c.fill();
  c.lineWidth = Math.max(1, rad * 0.16);
  c.strokeStyle = `rgba(255,255,255,${0.34 * s})`;
  c.beginPath();
  c.arc(0, 0, rad * 0.98, Math.PI * 0.85, Math.PI * 1.75);
  c.stroke();
  c.strokeStyle = `rgba(0,0,0,${0.22 * s})`;
  c.beginPath();
  c.arc(0, 0, rad * 0.98, -Math.PI * 0.15, Math.PI * 0.75);
  c.stroke();
  c.restore();
}

function craters(c: CanvasRenderingContext2D, seed: number, count: number, minR: number, maxR: number, s: number) {
  const r = mulberry32(seed * 7 + 1);
  for (let i = 0; i < count; i++) {
    const rad = minR + (maxR - minR) * Math.pow(r(), 2.4);
    const x = r() * TW;
    const y = TH * (0.5 + (r() - 0.5) * 0.76);
    const lat = (0.5 - y / TH) * Math.PI;
    const sx = 1 / Math.max(0.4, Math.cos(lat));
    for (const dx of [-TW, 0, TW]) {
      if (x + dx + rad * sx < 0 || x + dx - rad * sx > TW) continue;
      crater(c, x + dx, y, rad, sx, s);
    }
  }
}

function blob(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col0: string, col1: string) {
  const g = c.createRadialGradient(x, y, 1, x, y, Math.max(rx, ry));
  g.addColorStop(0, col0);
  g.addColorStop(1, col1);
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  c.translate(-x, -y);
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, rx, 0, TAU);
  c.fill();
  c.restore();
}

const GEN: Record<string, (T: BaseTexture, N: Noise3D, p: CharacterDef) => void> = {
  lua(T, N, p) {
    const rp = makeRamp([[0, '#55555c'], [0.45, '#9a9aa1'], [0.8, '#c9c9ce'], [1, '#e8e8ea']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const f = N.fbm(x * 3.4, y * 3.4, z * 3.4, 5);
      const m = smooth(0.5, 0.62, N.fbm(x * 1.4 + 7, y * 1.4, z * 1.4, 3));
      put(T, k, rp, (f - 0.5) * 1.7 + 0.56 - m * 0.2);
    }
    paintCanvas(T, (c) => craters(c, p.seed, 70, 5, 30, 1));
  },
  mercurio(T, N, p) {
    const rp = makeRamp([[0, '#4f4a47'], [0.5, '#8d857d'], [1, '#d1c9bf']]);
    for (let k = 0; k < TN; k++) {
      const f = N.fbm(SX[k] * 3.6, SY[k] * 3.6, SZ[k] * 3.6, 5);
      put(T, k, rp, (f - 0.5) * 1.7 + 0.5);
    }
    paintCanvas(T, (c) => craters(c, p.seed, 150, 3, 26, 1.1));
  },
  venus(T, N) {
    const rp = makeRamp([[0, '#a85a22'], [0.3, '#d9944a'], [0.6, '#f3cf86'], [0.85, '#fff0c4'], [1, '#fff9e6']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const w = N.fbm(x * 1.6, y * 1.6, z * 1.6, 3);
      const f = N.fbm(x * 2.4 + w * 2.8, y * 4.2 + w * 1.6, z * 2.4 + w * 2.8, 5);
      put(T, k, rp, (f - 0.5) * 1.5 + 0.5);
    }
  },
  terra(T, N) {
    const sea = makeRamp([[0, '#0a2766'], [0.55, '#1d5fc0'], [0.9, '#3aa0e0'], [1, '#7fd6ee']]);
    const land = makeRamp([[0, '#2f8a3c'], [0.35, '#6dbb4f'], [0.6, '#c4c06a'], [0.82, '#a07a4c'], [1, '#f2efe8']]);
    T.A = new Float32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const h = N.fbm(x * 1.9 + 3, y * 1.9, z * 1.9, 5);
      const dry = N.fbm(x * 2.6, y * 2.6 + 9, z * 2.6, 3);
      if (h < 0.5) {
        put(T, k, sea, smooth(0.22, 0.5, h));
      } else {
        put(T, k, land, clamp(((h - 0.5) / 0.22) * 0.55 + dry * 0.4 + Math.abs(y) * 0.25, 0, 1));
        if (h < 0.515) mixc(T, k, 150, 224, 232, 0.55);
      }
      mixc(T, k, 245, 248, 252, smooth(1.05, 1.3, Math.abs(LAT[k]) + (N.fbm(x * 4, y * 4, z * 4, 3) - 0.5) * 0.5));
      T.A[k] = smooth(0.52, 0.74, N.fbm(x * 3 + 20, y * 4.6, z * 3, 5)) * 0.92;
    }
  },
  marte(T, N, p) {
    const rp = makeRamp([[0, '#6e2a18'], [0.4, '#b4532a'], [0.75, '#d98c52'], [1, '#f0b983']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const f = N.fbm(x * 2.8, y * 2.8, z * 2.8, 5);
      const d = smooth(0.5, 0.64, N.fbm(x * 1.5 + 5, y * 1.5, z * 1.5, 3));
      put(T, k, rp, (f - 0.5) * 1.5 + 0.55 - d * 0.3);
      mixc(T, k, 246, 240, 236, smooth(1.22, 1.42, Math.abs(LAT[k]) + (N.fbm(x * 5, y * 5, z * 5, 2) - 0.5) * 0.2));
    }
    paintCanvas(T, (c) => craters(c, p.seed, 26, 3, 16, 0.8));
  },
  jupiter(T, N) {
    const rp = makeRamp([[0, '#7c4a30'], [0.22, '#b9794a'], [0.45, '#e8cfa8'], [0.62, '#f6ecd8'], [0.8, '#cf9566'], [1, '#8e5738']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const w = N.fbm(x * 2.2, y * 5, z * 2.2, 4) - 0.5;
      const b = Math.sin(LAT[k] * 8.5 + w * 3.4) * 0.5 + 0.5;
      const fine = N.fbm(x * 5, y * 26, z * 5, 3);
      put(T, k, rp, b * 0.72 + (fine - 0.5) * 0.5 + 0.12);
    }
    paintCanvas(T, (c) => {
      const y = TH * 0.6146;
      blob(c, 0.3 * TW, y, 48, 28, 'rgba(194,74,42,.95)', 'rgba(225,130,70,0)');
      c.strokeStyle = 'rgba(248,228,198,.65)';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(0.3 * TW, y, 36, 20, 0, 0, TAU);
      c.stroke();
    });
  },
  saturno(T, N) {
    const rp = makeRamp([[0, '#a98a54'], [0.5, '#d6bd86'], [1, '#f1e3bd']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const w = N.fbm(x * 2, y * 4, z * 2, 3) - 0.5;
      put(T, k, rp, Math.sin(LAT[k] * 10 + w * 1.4) * 0.22 + 0.5 + (N.fbm(x * 5, y * 22, z * 5, 3) - 0.5) * 0.25);
    }
  },
  urano(T, N) {
    const rp = makeRamp([[0, '#6cc3cf'], [0.5, '#9fe3ea'], [1, '#d2f7f8']]);
    for (let k = 0; k < TN; k++) {
      put(T, k, rp, 0.5 + (N.fbm(SX[k] * 1.5, SY[k] * 3, SZ[k] * 1.5, 3) - 0.5) * 0.5 + Math.sin(LAT[k] * 5) * 0.06);
    }
  },
  netuno(T, N) {
    const rp = makeRamp([[0, '#14318f'], [0.5, '#2b5bd0'], [1, '#5b93f5']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const w = N.fbm(x * 2, y * 4, z * 2, 3) - 0.5;
      put(T, k, rp, 0.45 + Math.sin(LAT[k] * 6 + w * 2) * 0.18 + (N.fbm(x * 3, y * 8, z * 3, 4) - 0.5) * 0.5);
      mixc(T, k, 240, 248, 255, smooth(0.63, 0.8, N.fbm(x * 2.5, y * 14, z * 2.5, 3)) * 0.7);
    }
    paintCanvas(T, (c) => {
      blob(c, 0.62 * TW, TH * 0.589, 40, 21, 'rgba(8,20,80,.8)', 'rgba(8,20,80,0)');
      blob(c, 0.66 * TW, TH * 0.55, 22, 6, 'rgba(255,255,255,.7)', 'rgba(255,255,255,0)');
    });
  },
  sol(T, N) {
    const rp = makeRamp([[0, '#c93a08'], [0.3, '#f26a12'], [0.6, '#ffa626'], [0.82, '#ffd54a'], [1, '#fff4a8']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const a = N.fbm(x * 5, y * 5, z * 5, 4);
      const g = 1 - Math.abs(a * 2 - 1);
      const b = N.fbm(x * 13 + 4, y * 13, z * 13, 3);
      put(T, k, rp, g * 0.55 + b * 0.5 + 0.05);
      mixc(T, k, 120, 24, 6, smooth(0.7, 0.76, N.fbm(x * 2.4 + 2, y * 2.4, z * 2.4, 3)) * 0.65);
    }
  },
  plutao(T, N) {
    const rp = makeRamp([[0, '#6a4d3b'], [0.5, '#a1815f'], [1, '#e6d2b4']]);
    for (let k = 0; k < TN; k++) {
      put(T, k, rp, (N.fbm(SX[k] * 3.2, SY[k] * 3.2, SZ[k] * 3.2, 5) - 0.5) * 1.5 + 0.5);
    }
    paintCanvas(T, (c) => {
      blob(c, 60, 150, 36, 19, 'rgba(60,36,28,.6)', 'rgba(60,36,28,0)');
      c.save();
      c.translate(128, 138);
      c.shadowColor = 'rgba(255,240,220,.8)';
      c.shadowBlur = 10;
      c.fillStyle = 'rgba(248,238,220,.9)';
      c.beginPath();
      c.moveTo(0, 24);
      c.bezierCurveTo(-52, -6, -34, -48, -6, -28);
      c.bezierCurveTo(-2, -25, 0, -22, 0, -18);
      c.bezierCurveTo(0, -22, 2, -25, 6, -28);
      c.bezierCurveTo(34, -48, 52, -6, 0, 24);
      c.fill();
      c.restore();
    });
  },
  // 5 New vibrant friendly characters
  estrela(T, N) {
    const rp = makeRamp([[0, '#ff8800'], [0.35, '#ffc300'], [0.7, '#ffe66d'], [1, '#fffbe6']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const f = N.fbm(x * 4, y * 4, z * 4, 4);
      const sp = Math.sin(LON[k] * 5 + LAT[k] * 3) * 0.14;
      put(T, k, rp, clamp(f * 0.9 + sp + 0.15, 0, 1));
    }
  },
  cometa(T, N) {
    const rp = makeRamp([[0, '#0284c7'], [0.35, '#22d3ee'], [0.75, '#a5f3fc'], [1, '#ffffff']]);
    T.A = new Float32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const swirl = N.fbm(x * 3 + y * 2, y * 5, z * 3, 4);
      put(T, k, rp, clamp((swirl - 0.5) * 1.4 + 0.55, 0, 1));
      T.A[k] = smooth(0.55, 0.8, N.fbm(x * 4 + 8, y * 4, z * 4, 3)) * 0.6;
    }
  },
  nuvem(T, N) {
    const rp = makeRamp([[0, '#fbcfe8'], [0.4, '#e0f2fe'], [0.75, '#f8fafc'], [1, '#ffffff']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const puff = N.fbm(x * 2.8, y * 2.8, z * 2.8, 4);
      put(T, k, rp, clamp(puff * 1.15 + 0.1, 0, 1));
    }
    paintCanvas(T, (c) => {
      blob(c, 0.25 * TW, TH * 0.45, 52, 24, 'rgba(244,114,182,0.45)', 'rgba(244,114,182,0)');
      blob(c, 0.75 * TW, TH * 0.58, 58, 28, 'rgba(56,189,248,0.45)', 'rgba(56,189,248,0)');
    });
  },
  foguete(T, N) {
    const rp = makeRamp([[0, '#dc2626'], [0.45, '#f87171'], [0.55, '#f8fafc'], [0.85, '#e2e8f0'], [1, '#38bdf8']]);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const stripe = Math.sin(LAT[k] * 4 + 0.5) * 0.5 + 0.5;
      const n = N.fbm(x * 3, y * 3, z * 3, 3) * 0.2;
      put(T, k, rp, clamp(stripe * 0.8 + n, 0, 1));
    }
    paintCanvas(T, (c) => {
      c.fillStyle = '#fbbf24';
      c.fillRect(0, TH * 0.47, TW, TH * 0.07);
      c.fillStyle = '#0284c7';
      c.beginPath();
      c.arc(TW * 0.25, TH * 0.5, 28, 0, TAU);
      c.fill();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 6;
      c.stroke();
    });
  },
  asteroide(T, N, p) {
    const rp = makeRamp([[0, '#b45309'], [0.4, '#f59e0b'], [0.75, '#fcd34d'], [1, '#fef3c7']]);
    for (let k = 0; k < TN; k++) {
      const f = N.fbm(SX[k] * 4.2, SY[k] * 4.2, SZ[k] * 4.2, 5);
      put(T, k, rp, clamp((f - 0.5) * 1.6 + 0.55, 0, 1));
    }
    paintCanvas(T, (c) => craters(c, p.seed, 42, 6, 22, 0.75));
  },
};

const baseCache: Record<string, BaseTexture> = {};
function getBase(p: CharacterDef): BaseTexture {
  if (baseCache[p.id]) return baseCache[p.id];
  const T: BaseTexture = {
    R: new Float32Array(TN),
    G: new Float32Array(TN),
    B: new Float32Array(TN),
    A: null,
  };
  const gen = GEN[p.id] || GEN.terra;
  gen(T, getNoise(p.seed), p);
  return (baseCache[p.id] = T);
}

function lumOf(T: { R: Float32Array; G: Float32Array; B: Float32Array }) {
  const L = new Float32Array(TN);
  for (let k = 0; k < TN; k++) L[k] = T.R[k] * 0.3 + T.G[k] * 0.59 + T.B[k] * 0.11;
  return L;
}

function blur(src: Float32Array, w: number, h: number, r: number) {
  const a = new Float32Array(w * h);
  const b = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[row + (((i % w) + w) % w)];
    for (let x = 0; x < w; x++) {
      a[row + x] = s / n;
      s += src[row + ((x + r + 1) % w)] - src[row + ((((x - r) % w) + w) % w)];
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += a[clamp(y + i, 0, h - 1) * w + x];
      b[y * w + x] = s / n;
    }
  }
  return b;
}

const vorCache: Record<string, { id: Int32Array; edge: Float32Array; n: number }> = {};
function voronoi(w: number, h: number, cols: number, rows: number, seed: number) {
  const key = [w, h, cols, rows, seed].join();
  if (vorCache[key]) return vorCache[key];
  const r = mulberry32(seed);
  const sx = new Float32Array(cols * rows);
  const sy = new Float32Array(cols * rows);
  const cw = w / cols;
  const ch = h / rows;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      sx[gy * cols + gx] = (gx + 0.12 + 0.76 * r()) * cw;
      sy[gy * cols + gx] = (gy + 0.12 + 0.76 * r()) * ch;
    }
  }
  const id = new Int32Array(w * h);
  const edge = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx0 = Math.floor(x / cw);
      const gy0 = Math.floor(y / ch);
      let best = 1e9;
      let second = 1e9;
      let bi = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const gy = gy0 + dy;
        if (gy < 0 || gy >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          let gx = gx0 + dx;
          let wr = 0;
          if (gx < 0) {
            gx += cols;
            wr = -w;
          } else if (gx >= cols) {
            gx -= cols;
            wr = w;
          }
          const ci = gy * cols + gx;
          const px = sx[ci] + wr;
          const py = sy[ci];
          const d = (x - px) * (x - px) + (y - py) * (y - py);
          if (d < best) {
            second = best;
            best = d;
            bi = ci;
          } else if (d < second) {
            second = d;
          }
        }
      }
      id[y * w + x] = bi;
      edge[y * w + x] = Math.sqrt(second) - Math.sqrt(best);
    }
  }
  return (vorCache[key] = { id, edge, n: cols * rows });
}

const px32 = (r: number, g: number, b: number, a: number) =>
  ((a << 24) | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 1) + 1) % 1;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(h + 1 / 3) * 255, hue2rgb(h) * 255, hue2rgb(h - 1 / 3) * 255];
}

const STYLE_FN: Record<StyleId, (T: BaseTexture, p: CharacterDef) => CompiledTexture> = {
  real(T) {
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) px[k] = px32(T.R[k] | 0, T.G[k] | 0, T.B[k] | 0, 255);
    let cloud: Uint32Array | null = null;
    if (T.A) {
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) cloud[k] = px32(250, 252, 255, (T.A[k] * 255) | 0);
    }
    return { w: TW, h: TH, px, cloud };
  },
  crayon(T, p) {
    const N = getNoise(p.seed + 3);
    const r = mulberry32(p.seed + 11);
    const px = new Uint32Array(TN);
    const hat = new Float32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = k % TW;
      const y = (k / TW) | 0;
      const h1 = Math.sin((x * 0.75 + y * 0.55) * 1.35 + N.n3(x * 0.03, y * 0.03, 1.3) * 7) * 0.5 + 0.5;
      const h2 = Math.sin((x * 0.7 - y * 0.8) * 0.9 + N.n3(x * 0.02, y * 0.02, 4.1) * 6) * 0.5 + 0.5;
      const h = h1 * 0.75 + h2 * 0.25;
      hat[k] = h;
      const m = 0.82 + 0.26 * h;
      const grain = r() > 0.975 ? 0.3 : 0;
      const q = 7;
      const c = [T.R[k], T.G[k], T.B[k]];
      const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      for (let i = 0; i < 3; i++) {
        let v = lerp(c[i], (Math.round((c[i] / 255) * q) / q) * 255, 0.55);
        v = l + (v - l) * 1.15;
        v = v * m * 1.12;
        v = lerp(v, 255, grain);
        c[i] = v;
      }
      px[k] = px32(c[0] | 0, c[1] | 0, c[2] | 0, 255);
    }
    let cloud: Uint32Array | null = null;
    if (T.A) {
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) {
        const a = smooth(0.36, 0.58, T.A[k]) * (0.7 + 0.3 * hat[k]) * (r() > 0.06 ? 1 : 0.6);
        cloud[k] = px32(255, 252, 244, (a * 255) | 0);
      }
    }
    return { w: TW, h: TH, px, cloud };
  },
  aqua(T, p) {
    const N = getNoise(p.seed + 5);
    const L = lumOf(T);
    const Ls = blur(L, TW, TH, 2);
    const Lb = blur(L, TW, TH, 9);
    const R = blur(blur(T.R, TW, TH, 4), TW, TH, 2);
    const G = blur(blur(T.G, TW, TH, 4), TW, TH, 2);
    const B = blur(blur(T.B, TW, TH, 4), TW, TH, 2);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const e = clamp(Math.abs(Ls[k] - Lb[k]) / 34, 0, 1);
      const g = N.fbm(SX[k] * 18, SY[k] * 18, SZ[k] * 18, 3);
      const wash = 0.94 + 0.12 * N.fbm(SX[k] * 2 + 9, SY[k] * 2, SZ[k] * 2, 2);
      const m = (0.88 + 0.24 * g) * (1 - 0.3 * e) * wash;
      const c = [R[k], G[k], B[k]];
      for (let i = 0; i < 3; i++) c[i] = (c[i] * 0.86 + 255 * 0.14) * m;
      px[k] = px32(c[0] | 0, c[1] | 0, c[2] | 0, 255);
    }
    let cloud: Uint32Array | null = null;
    if (T.A) {
      const A = blur(T.A, TW, TH, 5);
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) cloud[k] = px32(245, 250, 255, (clamp(A[k] * 0.8, 0, 1) * 255) | 0);
    }
    return { w: TW, h: TH, px, cloud };
  },
  pixel(T) {
    const w = 128;
    const h = 64;
    const b = 4;
    const px = new Uint32Array(w * h);
    const L = 7;
    const cloud = T.A ? new Uint32Array(w * h) : null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, bl = 0, a = 0;
        for (let j = 0; j < b; j++) {
          for (let i = 0; i < b; i++) {
            const k = (y * b + j) * TW + x * b + i;
            r += T.R[k];
            g += T.G[k];
            bl += T.B[k];
            if (T.A) a += T.A[k];
          }
        }
        const n = b * b;
        const d = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 34;
        const c = [r / n, g / n, bl / n];
        for (let i = 0; i < 3; i++) c[i] = (Math.round((clamp(c[i] + d, 0, 255) / 255) * (L - 1)) / (L - 1)) * 255;
        px[y * w + x] = px32(c[0] | 0, c[1] | 0, c[2] | 0, 255);
        if (cloud) {
          const av = a / n + (d / 255) * 0.5;
          cloud[y * w + x] = av > 0.62 ? px32(255, 255, 255, 255) : av > 0.4 ? px32(210, 225, 245, 255) : 0;
        }
      }
    }
    return { w, h, px, cloud };
  },
  neon(T, p) {
    const L = blur(lumOf(T), TW, TH, 1);
    const nc = hexRgb(p.neon);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = k % TW;
      const y = (k / TW) | 0;
      const l = L[k] / 255;
      const gx = L[y * TW + ((x + 1) % TW)] - L[y * TW + ((x + TW - 1) % TW)];
      const gy = L[Math.min(TH - 1, y + 1) * TW + x] - L[Math.max(0, y - 1) * TW + x];
      const g = (Math.sqrt(gx * gx + gy * gy) / 255) * 12;
      const f = (l * 7) % 1;
      const line = smooth(0, 0.07, f) * (1 - smooth(0.09, 0.18, f));
      const glow = clamp(line * 1.1 + g, 0, 1);
      const cm = Math.max(T.R[k], T.G[k], T.B[k]) + 1;
      const c = [T.R[k], T.G[k], T.B[k]];
      for (let i = 0; i < 3; i++) {
        const hc = lerp((c[i] * 255) / cm, nc[i], 0.55);
        c[i] = c[i] * 0.1 + hc * glow * 1.05 + [6, 4, 26][i];
      }
      px[k] = px32(c[0] | 0, c[1] | 0, c[2] | 0, 255);
    }
    let cloud: Uint32Array | null = null;
    if (T.A) {
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) {
        const a = T.A[k];
        const f = (a * 5) % 1;
        const line = smooth(0, 0.08, f) * (1 - smooth(0.1, 0.2, f));
        cloud[k] = px32(190, 255, 250, a > 0.12 ? (clamp(line * 0.95 + (a > 0.7 ? 0.25 : 0), 0, 1) * 255) | 0 : 0);
      }
    }
    return { w: TW, h: TH, px, cloud };
  },
  mosaic(T, p) {
    const v = voronoi(TW, TH, 22, 11, p.seed + 7);
    const n = v.n;
    const sr = new Float64Array(n);
    const sg = new Float64Array(n);
    const sb = new Float64Array(n);
    const sa = new Float64Array(n);
    const cnt = new Float64Array(n);
    for (let k = 0; k < TN; k++) {
      const i = v.id[k];
      sr[i] += T.R[k];
      sg[i] += T.G[k];
      sb[i] += T.B[k];
      if (T.A) sa[i] += T.A[k];
      cnt[i]++;
    }
    const jit = new Float32Array(n);
    const r = mulberry32(p.seed + 19);
    for (let i = 0; i < n; i++) jit[i] = 0.9 + 0.2 * r();
    const px = new Uint32Array(TN);
    const cloud = T.A ? new Uint32Array(TN) : null;
    for (let k = 0; k < TN; k++) {
      const i = v.id[k];
      const c = cnt[i] || 1;
      const e = v.edge[k];
      const lead = 1 - smooth(1, 3.2, e);
      const bev = smooth(3, 9, e) * 10;
      const m = jit[i];
      const cc = [sr[i] / c, sg[i] / c, sb[i] / c];
      const lc = [28, 24, 40];
      for (let j = 0; j < 3; j++) cc[j] = lerp(cc[j] * m + bev, lc[j], lead * 0.88);
      px[k] = px32(cc[0] | 0, cc[1] | 0, cc[2] | 0, 255);
      if (cloud) {
        const a = sa[i] / c;
        cloud[k] = px32(250, 252, 255, a > 0.4 ? (lead > 0.5 ? 200 : 235) : 0);
      }
    }
    return { w: TW, h: TH, px, cloud };
  },
  dots(T) {
    const R = blur(T.R, TW, TH, 3);
    const G = blur(T.G, TW, TH, 3);
    const B = blur(T.B, TW, TH, 3);
    const L = lumOf({ R, G, B });
    const A = T.A ? blur(T.A, TW, TH, 3) : null;
    const pitch = TW / 48;
    const pyh = pitch * 0.866;
    const paper = [250, 241, 220];
    const px = new Uint32Array(TN);
    const cloud = A ? new Uint32Array(TN) : null;
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const r0 = Math.round(y / pyh);
        let bd = 1e9, bx = 0, by = 0;
        for (let rr = r0 - 1; rr <= r0 + 1; rr++) {
          const odd = rr & 1;
          const ci = Math.round(x / pitch - 0.5 * odd);
          const cx = (ci + 0.5 * odd) * pitch;
          const cy = rr * pyh;
          const d = Math.hypot(x - cx, y - cy);
          if (d < bd) {
            bd = d;
            bx = cx;
            by = cy;
          }
        }
        const sk = clamp(Math.round(by), 0, TH - 1) * TW + (((Math.round(bx) % TW) + TW) % TW);
        const dark = 1 - L[sk] / 255;
        const rad = pitch * 0.64 * Math.sqrt(clamp(0.22 + dark * 1.1, 0, 1));
        const cov = 1 - smooth(rad - 0.9, rad + 0.9, bd);
        const l = L[sk];
        const k = y * TW + x;
        const c = [R[sk], G[sk], B[sk]];
        for (let i = 0; i < 3; i++) {
          const ink = clamp(l + (c[i] - l) * 1.4, 0, 255) * 0.9;
          c[i] = lerp(paper[i] * 0.97, ink, cov);
        }
        px[k] = px32(c[0] | 0, c[1] | 0, c[2] | 0, 255);
        if (cloud && A) {
          const ar = pitch * 0.6 * Math.sqrt(clamp(A[sk] * 1.1, 0, 1));
          const ac = 1 - smooth(ar - 0.9, ar + 0.9, bd);
          cloud[k] = px32(255, 255, 255, ((A[sk] > 0.1 ? ac * 0.95 : 0) * 255) | 0);
        }
      }
    }
    return { w: TW, h: TH, px, cloud };
  },
  // 5 NEW VIBRANT KIDS TEXTURES
  rainbow(T, p) {
    const N = getNoise(p.seed + 31);
    const L = lumOf(T);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const wave = N.fbm(x * 2.4, y * 2.4, z * 2.4, 3) * 0.45;
      const hue = LAT[k] / Math.PI + 0.5 + wave + Math.sin(LON[k] * 2) * 0.08;
      const [rr, gg, bb] = hslToRgb(hue, 0.92, 0.58);
      const detail = 0.72 + (L[k] / 255) * 0.35;
      px[k] = px32(
        lerp(T.R[k], rr, 0.72) * detail,
        lerp(T.G[k], gg, 0.72) * detail,
        lerp(T.B[k], bb, 0.72) * detail,
        255
      );
    }
    let cloud: Uint32Array | null = null;
    if (T.A) {
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) cloud[k] = px32(255, 250, 255, (T.A[k] * 230) | 0);
    }
    return { w: TW, h: TH, px, cloud };
  },
  glitter(T, p) {
    const r = mulberry32(p.seed + 99);
    const N = getNoise(p.seed + 41);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = k % TW;
      const y = (k / TW) | 0;
      const cell = (((x >> 1) * 73856093) ^ ((y >> 1) * 19349663) ^ p.seed) >>> 0;
      const spark = (cell % 97) / 97;
      const foil = N.n3(SX[k] * 9, SY[k] * 9, SZ[k] * 9);
      const l = (T.R[k] * 0.3 + T.G[k] * 0.59 + T.B[k] * 0.11) / 255;
      // Boost saturation for jewel-tone sparkle
      let rr = clamp(l + (T.R[k] - l * 255) * 1.45, 0, 255);
      let gg = clamp(l + (T.G[k] - l * 255) * 1.45, 0, 255);
      let bb = clamp(l + (T.B[k] - l * 255) * 1.45, 0, 255);
      if (spark > 0.89 || r() > 0.985) {
        const boost = spark > 0.95 ? 0.9 : 0.65;
        rr = lerp(rr, 255, boost);
        gg = lerp(gg, 252, boost);
        bb = lerp(bb, 235, boost);
      } else {
        const tint = 0.85 + foil * 0.35;
        rr *= tint;
        gg *= tint;
        bb *= tint;
      }
      px[k] = px32(rr | 0, gg | 0, bb | 0, 255);
    }
    let cloud: Uint32Array | null = null;
    if (T.A) {
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) cloud[k] = px32(255, 255, 255, (T.A[k] * 240) | 0);
    }
    return { w: TW, h: TH, px, cloud };
  },
  popart(T) {
    const L = blur(lumOf(T), TW, TH, 2);
    const R = blur(T.R, TW, TH, 2);
    const G = blur(T.G, TW, TH, 2);
    const B = blur(T.B, TW, TH, 2);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = k % TW;
      const y = (k / TW) | 0;
      const gx = L[y * TW + ((x + 1) % TW)] - L[y * TW + ((x + TW - 1) % TW)];
      const gy = L[Math.min(TH - 1, y + 1) * TW + x] - L[Math.max(0, y - 1) * TW + x];
      const edge = Math.sqrt(gx * gx + gy * gy);
      if (edge > 22) {
        px[k] = px32(20, 18, 32, 255);
        continue;
      }
      // Posterize to bold comic colors
      const lum = L[k];
      const q = (v: number) => Math.round((v / 255) * 2) * 127;
      let rr = q(clamp(lum + (R[k] - lum) * 1.8, 0, 255));
      let gg = q(clamp(lum + (G[k] - lum) * 1.8, 0, 255));
      let bb = q(clamp(lum + (B[k] - lum) * 1.8, 0, 255));
      // Subtle comic halftone dots in midtones
      if (((x % 6) < 2) && ((y % 6) < 2) && lum < 170) {
        rr = lerp(rr, 255, 0.25);
        gg = lerp(gg, 240, 0.25);
        bb = lerp(bb, 60, 0.25);
      }
      px[k] = px32(rr | 0, gg | 0, bb | 0, 255);
    }
    return { w: TW, h: TH, px, cloud: null };
  },
  candy(T, p) {
    const N = getNoise(p.seed + 53);
    const L = lumOf(T);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const swirl = Math.sin(LON[k] * 3 + LAT[k] * 5 + N.fbm(x * 3, y * 3, z * 3, 3) * 4) * 0.5 + 0.5;
      const c1 = [255, 110, 185]; // bubblegum pink
      const c2 = [80, 235, 220]; // mint cyan
      const c3 = [255, 225, 90]; // lemon drop
      let rr = lerp(c1[0], c2[0], swirl);
      let gg = lerp(c1[1], c2[1], swirl);
      let bb = lerp(c1[2], c2[2], swirl);
      if (swirl > 0.65) {
        const t = smooth(0.65, 1, swirl);
        rr = lerp(rr, c3[0], t * 0.8);
        gg = lerp(gg, c3[1], t * 0.8);
        bb = lerp(bb, c3[2], t * 0.8);
      }
      const shade = 0.78 + (L[k] / 255) * 0.28;
      px[k] = px32(
        lerp(rr, T.R[k], 0.35) * shade,
        lerp(gg, T.G[k], 0.35) * shade,
        lerp(bb, T.B[k], 0.35) * shade,
        255
      );
    }
    let cloud: Uint32Array | null = null;
    if (T.A) {
      cloud = new Uint32Array(TN);
      for (let k = 0; k < TN; k++) cloud[k] = px32(255, 240, 250, (T.A[k] * 210) | 0);
    }
    return { w: TW, h: TH, px, cloud };
  },
  tiedye(T, p) {
    const N = getNoise(p.seed + 77);
    const L = lumOf(T);
    const px = new Uint32Array(TN);
    for (let k = 0; k < TN; k++) {
      const x = SX[k], y = SY[k], z = SZ[k];
      const f1 = N.fbm(x * 2.5, y * 2.5, z * 2.5, 4);
      const ring = Math.sin(Math.hypot(x - 0.5, y) * 14 + f1 * 8) * 0.5 + 0.5;
      const hue = (f1 * 1.4 + ring * 0.55) % 1;
      const [rr, gg, bb] = hslToRgb(hue, 0.95, 0.56);
      const val = 0.82 + (L[k] / 255) * 0.25;
      px[k] = px32(
        lerp(rr, T.R[k], 0.22) * val,
        lerp(gg, T.G[k], 0.22) * val,
        lerp(bb, T.B[k], 0.22) * val,
        255
      );
    }
    return { w: TW, h: TH, px, cloud: null };
  },
};

const texCache: Record<string, CompiledTexture> = {};
const lastTex: Record<string, CompiledTexture> = {};

export function makeTex(p: CharacterDef, style: StyleId): CompiledTexture {
  const key = p.id + '|' + style;
  if (texCache[key]) return texCache[key];
  const t = STYLE_FN[style](getBase(p), p);
  t.shimmer = p.id === 'sol' || p.id === 'estrela';
  return (lastTex[p.id] = texCache[key] = t);
}

export function peekTexture(p: CharacterDef, style: StyleId): CompiledTexture | null {
  return texCache[p.id + '|' + style] || lastTex[p.id] || null;
}

export function hasTexture(p: CharacterDef, style: StyleId): boolean {
  return Boolean(texCache[p.id + '|' + style]);
}

interface TextureJob {
  p: CharacterDef;
  style: StyleId;
  key: string;
}

const queue: TextureJob[] = [];
let working = false;
let onTextureReadyCallback: ((p: CharacterDef, style: StyleId) => void) | null = null;

export function setTextureReadyCallback(cb: (p: CharacterDef, style: StyleId) => void) {
  onTextureReadyCallback = cb;
}

function stepQueue() {
  const j = queue.shift();
  if (!j) {
    working = false;
    return;
  }
  makeTex(j.p, j.style);
  onTextureReadyCallback?.(j.p, j.style);
  setTimeout(stepQueue, 8);
}

export function requestTexture(p: CharacterDef, style: StyleId, front = false) {
  const key = p.id + '|' + style;
  if (texCache[key] || queue.some((q) => q.key === key)) return;
  const job: TextureJob = { p, style, key };
  if (front) queue.unshift(job);
  else queue.push(job);
  if (!working) {
    working = true;
    setTimeout(stepQueue, 0);
  }
}

export function getPendingCountForStyle(style: StyleId): number {
  return queue.filter((q) => q.style === style).length;
}

interface SphereLUT {
  n: number;
  pos: Int32Array;
  U: Float32Array;
  V: Float32Array;
  S: Float32Array;
}

interface SphereSurface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
  u32: Uint32Array;
}

const LUTS: Record<string, SphereLUT> = {};
const SRS: Record<number, SphereSurface> = {};

function getLUT(res: number, tilt: number): SphereLUT {
  const key = res + ':' + tilt;
  if (LUTS[key]) return LUTS[key];
  const pos: number[] = [];
  const U: number[] = [];
  const V: number[] = [];
  const S: number[] = [];
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const L = [-0.5, -0.55, 0.67];
  const ln = Math.hypot(L[0], L[1], L[2]);
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const nx = ((x + 0.5) / res) * 2 - 1;
      const ny = ((y + 0.5) / res) * 2 - 1;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const z = Math.sqrt(1 - d);
      const rx = nx * ct + ny * st;
      const ry = -nx * st + ny * ct;
      const lat = Math.asin(clamp(-ry, -1, 1));
      const lon = Math.atan2(rx, z);
      const lam = Math.max(0, (nx * L[0] + ny * L[1] + z * L[2]) / ln);
      pos.push(y * res + x);
      U.push(lon / TAU);
      V.push(0.5 - lat / Math.PI);
      S.push(0.36 + 0.64 * Math.pow(lam, 0.85));
    }
  }
  return (LUTS[key] = {
    n: pos.length,
    pos: Int32Array.from(pos),
    U: Float32Array.from(U),
    V: Float32Array.from(V),
    S: Float32Array.from(S),
  });
}

function getSR(res: number): SphereSurface {
  if (SRS[res]) return SRS[res];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = res;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(res, res);
  return (SRS[res] = { canvas, ctx, img, u32: new Uint32Array(img.data.buffer) });
}

export function renderSphere(
  res: number,
  p: CharacterDef,
  tex: CompiledTexture,
  rot: number,
  cfg: StyleRenderConfig
): HTMLCanvasElement {
  const lut = getLUT(res, p.tilt);
  const sr = getSR(res);
  const u32 = sr.u32;
  const n = lut.n;
  const pos = lut.pos;
  const U = lut.U;
  const V = lut.V;
  const S = lut.S;
  const w = tex.w;
  const h = tex.h;
  const px = tex.px;
  const cl = tex.cloud;
  const kS = cfg.shade;
  const post = cfg.post;
  const rc = rot * 1.32 + 0.21;

  for (let i = 0; i < n; i++) {
    let fr = U[i] - rot;
    fr -= Math.floor(fr);
    const tx = (fr * w) | 0;
    const ty = Math.min(h - 1, (V[i] * h) | 0);
    const c = px[ty * w + tx];
    let r = c & 255;
    let g = (c >> 8) & 255;
    let b = (c >> 16) & 255;

    if (tex.shimmer) {
      let f2 = 1 - U[i] + rot * 1.9 + 0.37;
      f2 -= Math.floor(f2);
      const c2 = px[(h - 1 - ty) * w + ((f2 * w) | 0)];
      r = r * 0.58 + (c2 & 255) * 0.42;
      g = g * 0.58 + ((c2 >> 8) & 255) * 0.42;
      b = b * 0.58 + ((c2 >> 16) & 255) * 0.42;
    }
    if (cl) {
      let f3 = U[i] - rc;
      f3 -= Math.floor(f3);
      const c3 = cl[ty * w + ((f3 * w) | 0)];
      const a = c3 >>> 24;
      if (a) {
        const af = a / 255;
        r += ((c3 & 255) - r) * af;
        g += (((c3 >> 8) & 255) - g) * af;
        b += (((c3 >> 16) & 255) - b) * af;
      }
    }
    let s = 1 - kS * (1 - S[i]);
    if (post) s = Math.floor(s * post + 0.5) / post;
    u32[pos[i]] = (255 << 24) | ((b * s) << 16) | ((g * s) << 8) | (r * s);
  }
  sr.ctx.putImageData(sr.img, 0, 0);
  return sr.canvas;
}
