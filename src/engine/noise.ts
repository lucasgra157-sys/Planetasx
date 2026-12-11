export const TAU = Math.PI * 2;

export const clamp = (v: number, a: number, b: number) =>
  v < a ? a : v > b ? b : v;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hexRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

export const mixHex = (a: string, b: string, t: number) => {
  const A = hexRgb(a);
  const B = hexRgb(b);
  return (
    'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',') + ')'
  );
};

export interface Noise3D {
  n3: (x: number, y: number, z: number) => number;
  fbm: (x: number, y: number, z: number, octaves: number) => number;
  seed: number;
}

const noiseCache: Record<number, Noise3D> = {};

export function getNoise(seed: number): Noise3D {
  if (noiseCache[seed]) return noiseCache[seed];
  const r = mulberry32(seed * 977 + 13);
  const base: number[] = [];
  for (let i = 0; i < 256; i++) base.push(i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const v = new Float32Array(256);
  for (let i = 0; i < 256; i++) v[i] = r();

  function n3(x: number, y: number, z: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = x - xi;
    const yf = y - yi;
    const zf = z - zi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const w = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const s = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const X = xi & 255;
    const Y = yi & 255;
    const Z = zi & 255;
    const A = p[X] + Y;
    const B = p[X + 1] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;
    const a0 = v[p[AA]] + (v[p[AA + 1]] - v[p[AA]]) * s;
    const a1 = v[p[AB]] + (v[p[AB + 1]] - v[p[AB]]) * s;
    const b0 = v[p[BA]] + (v[p[BA + 1]] - v[p[BA]]) * s;
    const b1 = v[p[BB]] + (v[p[BB + 1]] - v[p[BB]]) * s;
    const c0 = a0 + (a1 - a0) * w;
    const c1 = b0 + (b1 - b0) * w;
    return c0 + (c1 - c0) * u;
  }

  function fbm(x: number, y: number, z: number, octaves: number): number {
    let sum = 0;
    let amp = 0.5;
    let total = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * n3(x, y, z);
      total += amp;
      x *= 2.03;
      y *= 2.03;
      z *= 2.03;
      amp *= 0.5;
    }
    return sum / total;
  }

  return (noiseCache[seed] = { n3, fbm, seed });
}
