import { ScenarioId, StyleId } from '../types/studio';
import { TAU, lerp, mulberry32 } from './noise';

const staticBgCache: Record<string, HTMLCanvasElement> = {};

function crayonArc(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string,
  lw: number,
  seed: number,
  a0: number,
  a1: number
) {
  const rnd = mulberry32(seed);
  c.lineCap = 'round';
  c.strokeStyle = col;
  for (let pass = 0; pass < 3; pass++) {
    c.globalAlpha = 0.5;
    c.lineWidth = lw * (0.55 + 0.25 * pass);
    c.beginPath();
    const n = 44;
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0, a1, i / n);
      const j = (rnd() - 0.5) * lw * 0.35;
      if (i === 0) c.moveTo(cx + Math.cos(a) * (r + j), cy + Math.sin(a) * (r + j));
      else c.lineTo(cx + Math.cos(a) * (r + j), cy + Math.sin(a) * (r + j));
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

function buildStaticBackdrop(
  scenario: ScenarioId,
  styleId: StyleId,
  w: number,
  h: number,
  dpr: number,
  ff: number
): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w * dpr));
  cv.height = Math.max(1, Math.ceil(h * dpr));
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);

  const ft = h * ff;
  const rnd = mulberry32(101 + scenario.length * 37);

  if (scenario === 'space') {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#090b28');
    g.addColorStop(0.55, '#191447');
    g.addColorStop(1, '#2b1b5e');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    // Colorful nebulas
    const nebs: Array<[number, number, number, string]> = [
      [w * 0.22, h * 0.3, w * 0.28, 'rgba(236, 72, 153, 0.22)'],
      [w * 0.78, h * 0.25, w * 0.32, 'rgba(56, 189, 248, 0.22)'],
      [w * 0.5, h * 0.55, w * 0.35, 'rgba(139, 92, 246, 0.20)'],
    ];
    for (const [nx, ny, nr, col] of nebs) {
      const ng = c.createRadialGradient(nx, ny, 4, nx, ny, nr);
      ng.addColorStop(0, col);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ng;
      c.beginPath();
      c.arc(nx, ny, nr, 0, TAU);
      c.fill();
    }

    // Moon surface / cratered stage floor
    const fg = c.createLinearGradient(0, ft, 0, h);
    fg.addColorStop(0, '#4338ca');
    fg.addColorStop(1, '#1e1b4b');
    c.fillStyle = fg;
    c.beginPath();
    c.moveTo(0, ft + 12);
    c.quadraticCurveTo(w * 0.5, ft - 22, w, ft + 12);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    c.fill();
    c.strokeStyle = '#818cf8';
    c.lineWidth = 3;
    c.stroke();

    // Cute craters on space floor
    for (let i = 0; i < 6; i++) {
      const cx = w * (0.1 + i * 0.16);
      const cy = ft + (h - ft) * (0.35 + (i % 2) * 0.28);
      const rx = w * 0.045;
      c.fillStyle = 'rgba(15, 12, 46, 0.45)';
      c.beginPath();
      c.ellipse(cx, cy, rx, rx * 0.35, 0, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(165, 180, 252, 0.45)';
      c.lineWidth = 2;
      c.stroke();
    }
    return cv;
  }

  if (scenario === 'candy_clouds') {
    const g = c.createLinearGradient(0, 0, 0, ft + 20);
    g.addColorStop(0, '#38bdf8');
    g.addColorStop(0.55, '#bae6fd');
    g.addColorStop(1, '#fbcfe8');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    // Giant rainbow arc across sky
    const cols = ['#ff4d6d', '#ff9f1c', '#ffd23f', '#5ec27a', '#3a86ff', '#a855f7'];
    const R0 = Math.min(w * 0.44, ft * 0.85);
    const cx = w * 0.5;
    const cy = ft * 1.05;
    cols.forEach((col, i) => {
      c.strokeStyle = col;
      c.lineWidth = Math.max(8, R0 * 0.085);
      c.globalAlpha = 0.72;
      c.beginPath();
      c.arc(cx, cy, R0 - i * R0 * 0.085, Math.PI, TAU);
      c.stroke();
    });
    c.globalAlpha = 1;

    // Fluffy cloud floor
    c.fillStyle = '#fff5fa';
    c.fillRect(0, ft, w, h - ft);
    const puffs = 10;
    for (let i = 0; i <= puffs; i++) {
      const px = (i / puffs) * w;
      const pr = Math.max(30, w / (puffs * 1.3));
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(px, ft + 8, pr, 0, TAU);
      c.fill();
      c.strokeStyle = '#f472b6';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(px, ft + 8, pr, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
    }
    const fg = c.createLinearGradient(0, ft + 10, 0, h);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(1, '#fbcfe8');
    c.fillStyle = fg;
    c.fillRect(0, ft + 10, w, h - ft);
    return cv;
  }

  if (scenario === 'underwater') {
    const g = c.createLinearGradient(0, 0, 0, ft);
    g.addColorStop(0, '#22d3ee');
    g.addColorStop(0.6, '#0284c7');
    g.addColorStop(1, '#0369a1');
    c.fillStyle = g;
    c.fillRect(0, 0, w, ft + 20);

    // Sunbeams from surface
    c.save();
    for (let i = 0; i < 5; i++) {
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.beginPath();
      const x0 = w * (0.1 + i * 0.2);
      c.moveTo(x0, 0);
      c.lineTo(x0 + w * 0.09, 0);
      c.lineTo(x0 + w * 0.18, ft);
      c.lineTo(x0 - w * 0.04, ft);
      c.closePath();
      c.fill();
    }
    c.restore();

    // Sandy ocean floor
    const fg = c.createLinearGradient(0, ft, 0, h);
    fg.addColorStop(0, '#fde047');
    fg.addColorStop(1, '#eab308');
    c.fillStyle = fg;
    c.beginPath();
    c.moveTo(0, ft + 10);
    c.quadraticCurveTo(w * 0.25, ft - 14, w * 0.5, ft + 4);
    c.quadraticCurveTo(w * 0.75, ft + 20, w, ft + 2);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    c.fill();
    c.strokeStyle = '#ca8a04';
    c.lineWidth = 3;
    c.stroke();

    // Paper-cutout colorful corals
    const corals: Array<[number, string, number]> = [
      [0.08, '#fb7185', 1],
      [0.16, '#a78bfa', 0.7],
      [0.86, '#f472b6', 0.9],
      [0.93, '#fb923c', 1.1],
    ];
    for (const [rx, col, sc] of corals) {
      const bx = w * rx;
      const by = ft + 10;
      const r = Math.min(w, h) * 0.055 * sc;
      c.fillStyle = col;
      c.strokeStyle = '#1e1b2e';
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect(bx - r * 0.3, by - r * 2.1, r * 0.6, r * 2.1, r * 0.3);
      c.fill();
      c.stroke();
      c.beginPath();
      c.roundRect(bx - r * 0.85, by - r * 1.5, r * 0.5, r * 1.1, r * 0.25);
      c.fill();
      c.stroke();
    }
    return cv;
  }

  if (scenario === 'garden') {
    const sky = c.createLinearGradient(0, 0, 0, ft);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(1, '#bae6fd');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, ft + 30);

    // Smiling sun in corner
    const sx = w * 0.12;
    const sy = ft * 0.22;
    const sr = Math.min(w, h) * 0.055;
    c.fillStyle = '#facc15';
    c.strokeStyle = '#1e1b2e';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(sx, sy, sr, 0, TAU);
    c.fill();
    c.stroke();

    // Distant green hill
    c.fillStyle = '#86efac';
    c.beginPath();
    c.moveTo(0, ft);
    c.quadraticCurveTo(w * 0.35, ft - h * 0.12, w * 0.72, ft - h * 0.03);
    c.quadraticCurveTo(w * 0.88, ft - h * 0.08, w, ft);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    c.fill();

    // Foreground vibrant grass stage
    const fg = c.createLinearGradient(0, ft, 0, h);
    fg.addColorStop(0, '#4ade80');
    fg.addColorStop(1, '#16a34a');
    c.fillStyle = fg;
    c.beginPath();
    c.moveTo(0, ft + 6);
    c.quadraticCurveTo(w * 0.5, ft - 16, w, ft + 6);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    c.fill();
    c.strokeStyle = '#14532d';
    c.lineWidth = 2.5;
    c.stroke();

    // Paper flowers on edges
    const flowers: Array<[number, number, string]> = [
      [0.07, ft + 18, '#ec4899'],
      [0.14, ft + 28, '#f59e0b'],
      [0.88, ft + 24, '#a855f7'],
      [0.94, ft + 16, '#ef4444'],
    ];
    for (const [fx, fy, col] of flowers) {
      const px = w * fx;
      const fr = Math.min(w, h) * 0.024;
      c.strokeStyle = '#15803d';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(px, fy);
      c.lineTo(px, fy - fr * 2.2);
      c.stroke();
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * TAU;
        c.fillStyle = col;
        c.beginPath();
        c.arc(px + Math.cos(a) * fr * 0.9, fy - fr * 2.2 + Math.sin(a) * fr * 0.9, fr * 0.65, 0, TAU);
        c.fill();
      }
      c.fillStyle = '#fde047';
      c.beginPath();
      c.arc(px, fy - fr * 2.2, fr * 0.5, 0, TAU);
      c.fill();
    }
    return cv;
  }

  if (scenario === 'disco') {
    const g = c.createLinearGradient(0, 0, 0, ft);
    g.addColorStop(0, '#0c0622');
    g.addColorStop(1, '#2e1065');
    c.fillStyle = g;
    c.fillRect(0, 0, w, ft + 2);

    // Perspective neon stage floor
    const fg = c.createLinearGradient(0, ft, 0, h);
    fg.addColorStop(0, '#3b0764');
    fg.addColorStop(1, '#090518');
    c.fillStyle = fg;
    c.fillRect(0, ft, w, h - ft);

    c.strokeStyle = '#f472b6';
    c.shadowColor = '#f472b6';
    c.shadowBlur = 8;
    c.lineWidth = 1.6;
    for (let i = -14; i <= 14; i++) {
      c.beginPath();
      c.moveTo(w / 2 + i * w * 0.025, ft);
      c.lineTo(w / 2 + i * w * 0.13, h);
      c.stroke();
    }
    for (let i = 1; i < 7; i++) {
      const y = ft + (h - ft) * Math.pow(i / 7, 1.6);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.shadowBlur = 0;
    c.strokeStyle = '#22d3ee';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, ft);
    c.lineTo(w, ft);
    c.stroke();
    return cv;
  }

  // Default: 'room' (Quarto Mágico — classic craft room upgraded)
  const neon = styleId === 'neon';
  const wallTop = neon ? '#0c0a24' : styleId === 'pixel' ? '#9fd6ff' : '#fff3d6';
  const wallBot = neon ? '#1d1348' : styleId === 'pixel' ? '#e3f4ff' : '#ffe0a8';
  const floorTop = neon ? '#150f36' : styleId === 'pixel' ? '#7bc043' : '#d9964f';
  const floorBot = neon ? '#0a0820' : styleId === 'pixel' ? '#4f9a2f' : '#b87238';

  const g = c.createLinearGradient(0, 0, 0, ft);
  g.addColorStop(0, wallTop);
  g.addColorStop(1, wallBot);
  c.fillStyle = g;
  c.fillRect(0, 0, w, ft + 2);

  if (styleId === 'dots') {
    c.fillStyle = 'rgba(239,71,111,.16)';
    const pt = 22;
    for (let y = 0; y < ft; y += pt) {
      for (let x = ((y / pt) & 1) * (pt / 2); x < w; x += pt) {
        c.beginPath();
        c.arc(x, y, pt * 0.3 * (1 - (y / ft) * 0.5), 0, TAU);
        c.fill();
      }
    }
  }

  // Crayon rainbow & sun on wall
  const cols = ['#ef476f', '#ff9f1c', '#ffd23f', '#5ec27a', '#3a86ff', '#8e5bd4'];
  const R0 = Math.min(w * 0.3, ft * 0.55);
  const cx = w * 0.8;
  const cy = ft * 0.97;
  if (neon) c.shadowBlur = 14;
  cols.forEach((col, i) => {
    if (neon) c.shadowColor = col;
    crayonArc(c, cx, cy, R0 - i * R0 * 0.085, col, R0 * 0.07, i + 3, Math.PI, TAU);
  });
  c.shadowBlur = 0;

  const sx = w * 0.09;
  const sy = ft * 0.17;
  const sr = Math.min(w, h) * 0.045;
  c.fillStyle = '#ffd84a';
  c.beginPath();
  c.arc(sx, sy, sr, 0, TAU);
  c.fill();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    crayonArc(c, sx, sy, sr * 1.5, '#ffb21a', sr * 0.16, i + 40, a - 0.1, a + 0.1);
  }

  const fg = c.createLinearGradient(0, ft, 0, h);
  fg.addColorStop(0, floorTop);
  fg.addColorStop(1, floorBot);
  c.fillStyle = fg;
  c.fillRect(0, ft, w, h - ft);

  if (styleId === 'pixel') {
    for (let i = 0; i < 160; i++) {
      c.fillStyle = rnd() > 0.5 ? '#9bd35a' : '#3f8526';
      c.fillRect(rnd() * w, ft + rnd() * (h - ft), 3, 6);
    }
  } else {
    c.strokeStyle = 'rgba(60,30,10,.28)';
    c.lineWidth = 1.5;
    const ph = (h - ft) / 3;
    for (let i = 0; i <= 3; i++) {
      c.beginPath();
      c.moveTo(0, ft + i * ph);
      c.lineTo(w, ft + i * ph);
      c.stroke();
    }
    for (let i = 0; i < 3; i++) {
      for (let x = (i * 97) % 160; x < w; x += 170 + i * 30) {
        c.beginPath();
        c.moveTo(x, ft + i * ph);
        c.lineTo(x, ft + (i + 1) * ph);
        c.stroke();
      }
    }
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(0, ft, w, 3);
  }

  return cv;
}

function drawCuteCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, TAU);
  ctx.arc(-24, 6, 20, 0, TAU);
  ctx.arc(24, 6, 20, 0, TAU);
  ctx.arc(0, 10, 22, 0, TAU);
  ctx.fill();
  // tiny happy eyes on cloud
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(-7, 2, 2.2, 0, TAU);
  ctx.arc(7, 2, 2.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 4, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

export function drawScenario(
  ctx: CanvasRenderingContext2D,
  scenario: ScenarioId,
  styleId: StyleId,
  w: number,
  h: number,
  dpr: number,
  ff: number,
  time: number
) {
  const key = `${scenario}|${styleId}|${Math.round(w)}|${Math.round(h)}|${dpr}|${ff.toFixed(2)}`;
  if (!staticBgCache[key]) {
    // Limit cache size
    const keys = Object.keys(staticBgCache);
    if (keys.length > 16) delete staticBgCache[keys[0]];
    staticBgCache[key] = buildStaticBackdrop(scenario, styleId, w, h, dpr, ff);
  }
  ctx.drawImage(staticBgCache[key], 0, 0, w, h);

  const ft = h * ff;

  // Dynamic animated background layer per scenario!
  if (scenario === 'space') {
    for (let i = 0; i < 24; i++) {
      const sx = w * ((i * 0.173 + 0.04) % 1);
      const sy = ft * (0.08 + ((i * 0.29) % 0.82));
      const pulse = 0.45 + 0.55 * Math.sin(time * 2.5 + i * 1.4);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#a5f3fc' : '#ffffff';
      const r = 2 + (i % 3) * 1.8;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  } else if (scenario === 'candy_clouds' || scenario === 'garden') {
    for (let i = 0; i < 4; i++) {
      const speed = 14 + i * 5;
      const cx = ((w * (0.15 + i * 0.28) + time * speed) % (w + 160)) - 80;
      const cy = ft * (0.16 + (i % 2) * 0.14) + Math.sin(time * 1.2 + i) * 6;
      drawCuteCloud(ctx, cx, cy, (0.75 + (i % 2) * 0.25) * Math.min(w, h) / 700);
    }
    if (scenario === 'garden') {
      // Fluttering paper butterflies
      for (let i = 0; i < 3; i++) {
        const bx = w * (0.2 + i * 0.3) + Math.sin(time * 1.4 + i * 2) * 45;
        const by = ft * (0.45 + (i % 2) * 0.15) + Math.cos(time * 2.2 + i) * 18;
        const flap = 0.4 + 0.6 * Math.abs(Math.sin(time * 9 + i));
        ctx.save();
        ctx.translate(bx, by);
        ctx.fillStyle = i === 0 ? '#f472b6' : i === 1 ? '#facc15' : '#a855f7';
        ctx.beginPath();
        ctx.ellipse(-6 * flap, 0, 7 * flap, 10, -0.3, 0, TAU);
        ctx.ellipse(6 * flap, 0, 7 * flap, 10, 0.3, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (scenario === 'underwater') {
    // Rising sparkling bubbles
    for (let i = 0; i < 16; i++) {
      const bx = w * ((i * 0.19 + 0.05) % 1) + Math.sin(time * 2 + i) * 10;
      const by = ft - ((time * (28 + (i % 4) * 10) + i * 55) % (ft + 40));
      const br = 4 + (i % 4) * 3.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (scenario === 'disco') {
    // Sweeping colorful spotlights
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const originX = w * (0.2 + i * 0.3);
      const sway = Math.sin(time * 1.8 + i * 2.1) * (w * 0.18);
      const beamG = ctx.createLinearGradient(originX, 0, originX + sway, ft);
      const col = i === 0 ? '236,72,153' : i === 1 ? '34,211,238' : '250,204,21';
      beamG.addColorStop(0, `rgba(${col}, 0.38)`);
      beamG.addColorStop(1, `rgba(${col}, 0.0)`);
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(originX - 10, 0);
      ctx.lineTo(originX + 10, 0);
      ctx.lineTo(originX + sway + w * 0.12, ft + 20);
      ctx.lineTo(originX + sway - w * 0.12, ft + 20);
      ctx.closePath();
      ctx.fill();
    }
    // Twinkling disco ball at top center
    const dbR = Math.min(w, h) * 0.045;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, dbR * 1.1);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(w / 2, dbR * 1.6, dbR, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let s = 0; s < 5; s++) {
      const a = time * 2 + s * 1.3;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * dbR * 0.55, dbR * 1.6 + Math.sin(a * 0.7) * dbR * 0.55, 2.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
