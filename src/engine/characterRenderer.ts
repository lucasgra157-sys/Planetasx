import {
  CharSimState,
  CharacterDef,
  MoodId,
  StyleId,
} from '../types/studio';
import { TAU, clamp, lerp, mixHex } from './noise';
import {
  CompiledTexture,
  STYLE_CONFIGS,
  renderSphere,
} from './textures';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  rot: number;
  vr: number;
  color: string;
  kind: 'star' | 'confetti' | 'note' | 'heart';
}

export interface StageLayoutItem {
  i: number;
  x: number;
  gy: number;
  R: number;
  res: number;
}

const MOODS: Record<
  MoodId,
  {
    cover?: number;
    tilt?: number;
    pupil?: number;
    mouth: 'flat' | 'smile' | 'smirk' | 'o' | 'grin';
    blush?: number;
    glasses?: boolean;
    small?: boolean;
    zzz?: boolean;
    big?: number;
    sparkle?: boolean;
  }
> = {
  grumpy: { cover: 0.36, tilt: 0.36, pupil: 0.125, mouth: 'flat' },
  happy: { cover: 0, tilt: 0, pupil: 0.14, mouth: 'smile' },
  shy: { cover: 0.14, tilt: -0.18, pupil: 0.13, mouth: 'smile', blush: 1.3 },
  cool: { glasses: true, mouth: 'smirk' },
  sleepy: { cover: 0.55, tilt: -0.08, pupil: 0.12, mouth: 'o', small: true, zzz: true },
  surprised: { cover: 0, tilt: 0, pupil: 0.09, big: 1.12, mouth: 'o' },
  determined: { cover: 0.3, tilt: 0.24, pupil: 0.13, mouth: 'grin' },
  proud: { cover: 0.22, tilt: 0.04, pupil: 0.13, mouth: 'smile' },
  excited: { cover: 0, tilt: 0, pupil: 0.145, big: 1.1, mouth: 'grin', sparkle: true, blush: 1.2 },
};

function starPath(ctx: CanvasRenderingContext2D, r: number, inner: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
}

export function drawParticle(ctx: CanvasRenderingContext2D, q: Particle, pixelMode: boolean) {
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.rotate(q.rot);
  ctx.globalAlpha = clamp(1 - q.life / q.max, 0, 1);

  if (q.kind === 'confetti') {
    ctx.fillStyle = q.color;
    ctx.strokeStyle = '#1e1b2e';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-q.r * 0.7, -q.r * 0.4, q.r * 1.4, q.r * 0.8);
    ctx.strokeRect(-q.r * 0.7, -q.r * 0.4, q.r * 1.4, q.r * 0.8);
  } else if (q.kind === 'note') {
    ctx.fillStyle = q.color;
    ctx.strokeStyle = '#1e1b2e';
    ctx.lineWidth = 2;
    ctx.font = `700 ${Math.round(q.r * 2.2)}px Fredoka, sans-serif`;
    ctx.strokeText('♪', -q.r * 0.6, q.r * 0.6);
    ctx.fillText('♪', -q.r * 0.6, q.r * 0.6);
  } else if (q.kind === 'heart') {
    const s = q.r * 0.9;
    ctx.fillStyle = q.color;
    ctx.strokeStyle = '#1e1b2e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.6);
    ctx.bezierCurveTo(-s * 1.2, -s * 0.2, -s * 0.7, -s * 1.1, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.2, -s * 0.2, 0, s * 0.6);
    ctx.fill();
    ctx.stroke();
  } else {
    const r = q.r * (pixelMode ? 1.5 : 1);
    starPath(ctx, r, 0.5, 0);
    ctx.fillStyle = q.color;
    ctx.strokeStyle = '#1e1b2e';
    ctx.lineWidth = 1.8;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function piece(
  ctx: CanvasRenderingContext2D,
  pathFn: () => void,
  fill: string | null,
  u: number,
  styleId: StyleId,
  planetNeon: string | null,
  minLw = 0
) {
  const cfg = STYLE_CONFIGS[styleId];
  const ow = Math.max(2.6 * u, minLw);
  const ww = Math.max(2.4 * u, minLw * 0.8);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const neon = styleId === 'neon' ? planetNeon : null;
  pathFn();
  if (neon) {
    ctx.save();
    ctx.shadowColor = neon;
    ctx.shadowBlur = 12 * u;
    ctx.strokeStyle = neon;
    ctx.lineWidth = 2 * ow;
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.strokeStyle = cfg.edge;
    ctx.lineWidth = 2 * (ow + ww);
    ctx.stroke();
    pathFn();
    ctx.strokeStyle = cfg.ink;
    ctx.lineWidth = 2 * ow;
    ctx.stroke();
  }
  if (fill) {
    pathFn();
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function thickLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w: number,
  col: string,
  u: number,
  styleId: StyleId,
  planetNeon: string | null,
  minLw = 0
) {
  const cfg = STYLE_CONFIGS[styleId];
  const ow = Math.max(2.6 * u, minLw);
  const ww = Math.max(2.4 * u, minLw * 0.8);
  const neon = styleId === 'neon' ? planetNeon : null;
  ctx.lineCap = 'round';
  const ln = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  };
  if (!neon) {
    ln();
    ctx.strokeStyle = cfg.edge;
    ctx.lineWidth = w + 2 * (ow + ww);
    ctx.stroke();
  }
  ln();
  ctx.strokeStyle = neon || cfg.ink;
  ctx.lineWidth = w + 2 * ow;
  ctx.stroke();
  ln();
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.stroke();
}

export function foamStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  u: number,
  styleId: StyleId
) {
  ctx.save();
  ctx.translate(x, y);
  piece(
    ctx,
    () => starPath(ctx, r, 0.5, rot),
    styleId === 'neon' ? '#ffe14a' : '#ffd23f',
    u,
    styleId,
    '#ffe14a'
  );
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.22, -r * 0.3, r * 0.12, r * 0.2, 0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  side: number,
  ex: number,
  ey: number,
  rx: number,
  ry: number,
  cover: number,
  tilt: number,
  pr: number,
  lx: number,
  ly: number,
  R: number,
  sparkle?: boolean
) {
  const ly0 = ey - ry + cover * 2 * ry;
  const rot = tilt * (side < 0 ? 1 : -1);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(ex, ey, rx, ry, 0, 0, TAU);
  ctx.clip();
  ctx.translate(ex, ly0);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.rect(-rx * 3, 0, rx * 6, ry * 4);
  ctx.clip();
  ctx.rotate(-rot);
  ctx.translate(-ex, -ly0);

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(ex, ey, rx, ry, 0, 0, TAU);
  ctx.fill();

  const px = ex + lx * (rx - pr * R) * 0.85;
  const py = ey + ly * (ry - pr * R) * 0.85 + ry * 0.05;
  ctx.fillStyle = '#0d0b14';
  ctx.beginPath();
  ctx.arc(px, py, pr * R, 0, TAU);
  ctx.fill();

  // Highlights (extra star sparkle when excited!)
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(px - pr * R * 0.3, py - pr * R * 0.35, pr * R * 0.32, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px + pr * R * 0.35, py + pr * R * 0.4, pr * R * 0.16, 0, TAU);
  ctx.fill();

  if (sparkle) {
    ctx.save();
    ctx.translate(px - pr * R * 0.2, py - pr * R * 0.2);
    ctx.fillStyle = '#fef08a';
    starPath(ctx, pr * R * 0.36, 0.35, 0.2);
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = '#0d0b14';
  ctx.lineWidth = 0.07 * R;
  ctx.beginPath();
  ctx.ellipse(ex, ey, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(ex, ly0);
  ctx.rotate(rot);
  ctx.strokeStyle = '#0d0b14';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.07 * R;
  ctx.beginPath();
  ctx.moveTo(-rx * 1.08, 0);
  ctx.lineTo(rx * 1.08, 0);
  ctx.stroke();
  ctx.restore();
}

export function drawFace(
  ctx: CanvasRenderingContext2D,
  p: CharacterDef,
  S: CharSimState,
  R: number,
  cy: number,
  t: number
) {
  const m = MOODS[p.mood] || MOODS.happy;
  ctx.fillStyle = '#ff8fc0';
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      sd * 0.52 * R,
      cy + 0.2 * R,
      0.125 * R * (m.blush || 1),
      0.11 * R * (m.blush || 1),
      0,
      0,
      TAU
    );
    ctx.fill();
  }

  const rx = 0.2 * R * (m.big || 1);
  const ry = 0.215 * R * (m.big || 1);
  const ey = cy - 0.08 * R;
  let cover = m.cover || 0;
  if (m.zzz) cover += Math.sin(t * 0.8 + S.phase) * 0.08;
  const bl = S.blink;
  cover = lerp(cover, 1, bl);
  const tilt = (m.tilt || 0) * (1 - bl);

  if (m.glasses) {
    for (const sd of [-1, 1]) {
      ctx.save();
      ctx.translate(sd * 0.3 * R, ey);
      ctx.fillStyle = '#14121c';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 0.04 * R;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-0.21 * R, -0.14 * R, 0.42 * R, 0.3 * R, 0.09 * R);
      else ctx.rect(-0.21 * R, -0.14 * R, 0.42 * R, 0.3 * R);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 0.03 * R;
      ctx.beginPath();
      ctx.moveTo(-0.12 * R, -0.06 * R);
      ctx.lineTo(-0.02 * R, -0.12 * R);
      ctx.moveTo(-0.05 * R, 0.05 * R);
      ctx.lineTo(0.04 * R, -0.01 * R);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 0.045 * R;
    ctx.beginPath();
    ctx.moveTo(-0.1 * R, ey - 0.04 * R);
    ctx.lineTo(0.1 * R, ey - 0.04 * R);
    ctx.stroke();
  } else {
    for (const sd of [-1, 1]) {
      drawEye(
        ctx,
        sd,
        sd * 0.3 * R,
        ey,
        rx,
        ry,
        cover,
        tilt,
        m.pupil || 0.13,
        S.lookX,
        S.lookY,
        R,
        m.sparkle || S.partyT > 0
      );
    }
  }

  // Mouth
  const my = cy + 0.27 * R;
  const lw = 0.045 * R;
  const open = S.talk + (S.giggleT > 0 ? Math.abs(Math.sin(t * 18)) * 0.5 : 0);
  ctx.strokeStyle = '#0d0b14';
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const mouth = open > 0.12 && m.mouth !== 'o' ? 'grin' : m.mouth;

  ctx.beginPath();
  if (mouth === 'flat') {
    ctx.moveTo(-0.08 * R, my);
    ctx.lineTo(0.08 * R, my);
    ctx.stroke();
  } else if (mouth === 'smile') {
    ctx.moveTo(-0.15 * R, my - 0.02 * R);
    ctx.quadraticCurveTo(0, my + 0.15 * R, 0.15 * R, my - 0.02 * R);
    ctx.stroke();
  } else if (mouth === 'smirk') {
    ctx.moveTo(-0.12 * R, my);
    ctx.quadraticCurveTo(0, my + 0.1 * R, 0.15 * R, my - 0.05 * R);
    ctx.stroke();
  } else if (mouth === 'o') {
    const h = (m.small ? 0.05 : 0.09) * R + open * 0.07 * R;
    ctx.ellipse(0, my + 0.03 * R, (m.small ? 0.05 : 0.07) * R, h, 0, 0, TAU);
    ctx.fillStyle = '#5a1a2a';
    ctx.fill();
    ctx.stroke();
  } else {
    const h = 0.12 * R + open * 0.08 * R;
    ctx.moveTo(-0.17 * R, my - 0.02 * R);
    ctx.quadraticCurveTo(0, my + h * 1.4, 0.17 * R, my - 0.02 * R);
    ctx.closePath();
    ctx.fillStyle = '#7a1630';
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#ff7a9a';
    ctx.beginPath();
    ctx.ellipse(0, my + h * 0.95, 0.1 * R, 0.07 * R, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (m.zzz && !S.thumb && S.danceT <= 0 && S.partyT <= 0) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#241d38';
    ctx.lineWidth = 2;
    ctx.font = `700 ${0.3 * R}px Fredoka,sans-serif`;
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.5 + i / 3) % 1;
      ctx.globalAlpha = 1 - ph;
      const zx = 0.55 * R + ph * 0.25 * R;
      const zy = -0.7 * R - ph * 0.7 * R;
      ctx.strokeText('Z', zx, zy);
      ctx.fillText('Z', zx, zy);
    }
    ctx.globalAlpha = 1;
  }
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  p: CharacterDef,
  R: number,
  bc: number,
  u: number,
  styleId: StyleId,
  t: number
) {
  const acc = p.accessory;
  if (!acc || acc === 'none') return;

  if (acc === 'star_crown') {
    ctx.save();
    ctx.translate(0, bc - R * 1.04);
    ctx.rotate(Math.sin(t * 2.5) * 0.06);
    piece(ctx, () => starPath(ctx, R * 0.34, 0.48, 0), '#fde047', u, styleId, p.neon);
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.1, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (acc === 'goggles') {
    ctx.save();
    ctx.translate(0, bc - R * 0.88);
    // Strap
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = R * 0.12;
    ctx.beginPath();
    ctx.arc(0, R * 0.4, R * 0.85, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    for (const sd of [-1, 1]) {
      piece(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(sd * R * 0.25, 0, R * 0.2, R * 0.14, 0, 0, TAU);
        },
        '#38bdf8',
        u,
        styleId,
        p.neon
      );
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(sd * R * 0.22 - R * 0.05, -R * 0.04, R * 0.07, R * 0.04, -0.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  } else if (acc === 'rainbow_bow') {
    ctx.save();
    ctx.translate(R * 0.48, bc - R * 0.88);
    ctx.rotate(0.35 + Math.sin(t * 3) * 0.05);
    piece(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.ellipse(-R * 0.22, -R * 0.06, R * 0.22, R * 0.14, -0.2, 0, TAU);
        ctx.ellipse(R * 0.22, -R * 0.06, R * 0.22, R * 0.14, 0.2, 0, TAU);
      },
      '#f472b6',
      u,
      styleId,
      p.neon
    );
    piece(
      ctx,
      () => {
        ctx.beginPath();
        ctx.arc(0, -R * 0.04, R * 0.1, 0, TAU);
      },
      '#fde047',
      u,
      styleId,
      p.neon
    );
    ctx.restore();
  } else if (acc === 'antenna') {
    ctx.save();
    ctx.translate(0, bc - R * 0.96);
    const sway = Math.sin(t * 5) * R * 0.08;
    thickLine(ctx, 0, 0, sway, -R * 0.36, R * 0.07, '#94a3b8', u, styleId, p.neon);
    piece(
      ctx,
      () => {
        ctx.beginPath();
        ctx.arc(sway, -R * 0.4, R * 0.13, 0, TAU);
      },
      '#38bdf8',
      u,
      styleId,
      p.neon
    );
    ctx.restore();
  } else if (acc === 'party_hat') {
    ctx.save();
    ctx.translate(-R * 0.14, bc - R * 0.92);
    ctx.rotate(-0.2);
    piece(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-R * 0.28, 0);
        ctx.lineTo(0, -R * 0.58);
        ctx.lineTo(R * 0.28, 0);
        ctx.closePath();
      },
      '#ec4899',
      u,
      styleId,
      p.neon
    );
    // Stripes
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = R * 0.06;
    ctx.beginPath();
    ctx.moveTo(-R * 0.17, -R * 0.18);
    ctx.lineTo(R * 0.17, -R * 0.18);
    ctx.stroke();
    piece(
      ctx,
      () => {
        ctx.beginPath();
        ctx.arc(0, -R * 0.62, R * 0.11, 0, TAU);
      },
      '#22d3ee',
      u,
      styleId,
      p.neon
    );
    ctx.restore();
  }
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  p: CharacterDef,
  side: number,
  S: CharSimState,
  R: number,
  u: number,
  bcy: number,
  t: number,
  styleId: StyleId
) {
  const tone = (c: string) => (styleId === 'neon' ? mixHex(c, '#0b0a20', 0.5) : c);
  let a = 0.42 + Math.sin(t * 2.1 + S.phase + (side > 0 ? 1.7 : 0)) * 0.07;
  const up = clamp(-S.jy * 1.3, 0, 1);
  a = lerp(a, -1.0, up);

  // Dance arms!
  if (S.danceT > 0) {
    const danceWave = Math.sin(t * 10 + (side > 0 ? 0 : Math.PI)) * 0.7;
    a = lerp(a, -0.5 + danceWave, Math.min(1, S.danceT * 3));
  }

  if (side > 0) {
    a = lerp(a, -1.15 + Math.sin(t * 13) * 0.32, S.wave);
  } else {
    a = lerp(a, S.partyT > 0 ? -1.1 + Math.cos(t * 13) * 0.32 : -0.25, Math.max(S.wave * 0.35, S.partyT > 0 ? 1 : 0));
  }

  ctx.save();
  ctx.translate(side * 0.94 * R, bcy + 0.12 * R);
  ctx.rotate(side > 0 ? a : Math.PI - a);
  if (side < 0) ctx.scale(1, -1);

  const sleeve = tone('#20263a');
  const gloveCol = tone(p.glove || '#2f86e0');
  thickLine(ctx, 0, 0, 0.46 * R, 0, 0.2 * R, sleeve, u, styleId, p.neon);
  piece(
    ctx,
    () => {
      ctx.beginPath();
      ctx.rect(0.44 * R, -0.14 * R, 0.2 * R, 0.28 * R);
    },
    gloveCol,
    u,
    styleId,
    p.neon
  );
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 0.045 * R;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(0.5 * R, -0.13 * R);
  ctx.lineTo(0.5 * R, 0.13 * R);
  ctx.moveTo(0.58 * R, -0.13 * R);
  ctx.lineTo(0.58 * R, 0.13 * R);
  ctx.stroke();

  piece(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(0.76 * R, -0.2 * R, 0.1 * R, 0.13 * R, -0.5, 0, TAU);
    },
    gloveCol,
    u,
    styleId,
    p.neon
  );
  piece(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(0.88 * R, 0, 0.25 * R, 0.22 * R, 0, 0, TAU);
    },
    gloveCol,
    u,
    styleId,
    p.neon
  );

  ctx.save();
  ctx.translate(0.9 * R, 0);
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#d98e00';
  ctx.lineWidth = Math.max(1, 0.015 * R);
  starPath(ctx, 0.1 * R, 0.5, -0.3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath();
  ctx.ellipse(0.82 * R, -0.12 * R, 0.04 * R, 0.07 * R, 0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawBoot(
  ctx: CanvasRenderingContext2D,
  p: CharacterDef,
  side: number,
  S: CharSimState,
  R: number,
  u: number,
  bcy: number,
  t: number,
  styleId: StyleId
) {
  const tone = (c: string) => (styleId === 'neon' ? mixHex(c, '#0b0a20', 0.5) : c);
  const danceMult = S.danceT > 0 ? 3.5 : 1;
  const ph = Math.sin(t * (S.danceT > 0 ? 10 : 3) + S.phase);
  const lift = (side > 0 ? Math.max(0, ph) : Math.max(0, -ph)) * 0.03 * R * S.idle * danceMult;
  const hx = side * 0.34 * R;
  const top = -0.46 * R - lift;

  thickLine(ctx, hx * 0.95, bcy + 0.8 * R, hx, top + 0.06 * R, 0.2 * R, tone('#20263a'), u, styleId, p.neon);
  ctx.save();
  ctx.translate(hx, top);
  ctx.scale(side, 1);
  const col = tone(p.boot);
  piece(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-0.17 * R, 0);
      ctx.lineTo(0.17 * R, 0);
      ctx.lineTo(0.17 * R, 0.2 * R);
      ctx.quadraticCurveTo(0.46 * R, 0.16 * R, 0.46 * R, 0.34 * R);
      ctx.quadraticCurveTo(0.46 * R, 0.46 * R, 0.33 * R, 0.46 * R);
      ctx.lineTo(-0.17 * R, 0.46 * R);
      ctx.closePath();
    },
    col,
    u,
    styleId,
    p.neon
  );
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 0.045 * R;
  ctx.beginPath();
  ctx.moveTo(-0.17 * R, 0.06 * R);
  ctx.lineTo(0.17 * R, 0.06 * R);
  ctx.moveTo(-0.17 * R, 0.14 * R);
  ctx.lineTo(0.17 * R, 0.14 * R);
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#14121c';
  ctx.lineWidth = 0.07 * R;
  ctx.beginPath();
  ctx.moveTo(-0.15 * R, 0.43 * R);
  ctx.lineTo(0.36 * R, 0.43 * R);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,.5)';
  ctx.lineWidth = 0.04 * R;
  ctx.beginPath();
  ctx.moveTo(0.3 * R, 0.26 * R);
  ctx.lineTo(0.4 * R, 0.32 * R);
  ctx.stroke();
  ctx.restore();
}

function ringHalf(
  ctx: CanvasRenderingContext2D,
  p: CharacterDef,
  R: number,
  u: number,
  t: number,
  back: boolean,
  styleId: StyleId
) {
  const rg = p.ring;
  if (!rg) return;
  const cfg = STYLE_CONFIGS[styleId];
  ctx.save();
  ctx.rotate(rg.rot + Math.sin(t * 0.8) * 0.015);
  for (const [a, b, col] of rg.bands) {
    const rr = ((a + b) / 2) * R;
    const wd = (b - a) * R;
    ctx.beginPath();
    ctx.ellipse(0, 0, rr, rr * rg.ratio, 0, back ? Math.PI : 0, back ? TAU : Math.PI);
    ctx.lineWidth = wd;
    ctx.strokeStyle = styleId === 'neon' ? p.neon : col;
    ctx.globalAlpha = styleId === 'neon' ? 0.8 : 1;
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const outer = rg.bands[rg.bands.length - 1][1] * R;
  ctx.strokeStyle = styleId === 'neon' ? '#fff' : cfg.ink;
  ctx.lineWidth = Math.max(2.4 * u, 0);
  ctx.beginPath();
  ctx.ellipse(0, 0, outer, outer * rg.ratio, 0, back ? Math.PI : 0, back ? TAU : Math.PI);
  ctx.stroke();
  ctx.restore();
}

export function drawPal(
  ctx: CanvasRenderingContext2D,
  p: CharacterDef,
  tex: CompiledTexture | null,
  cx: number,
  gy: number,
  R: number,
  t: number,
  S: CharSimState,
  sphereRes: number,
  styleId: StyleId
) {
  const cfg = STYLE_CONFIGS[styleId];
  const u = R / 110;
  R = R * (p.small || 1);
  const bc = -1.77 * R;
  const sy = 1 - 0.5 * S.sq;
  const sx = 1 + 0.3 * S.sq;
  const jy = S.jy * R;
  const danceSway = S.danceT > 0 ? Math.sin(t * 8) * 0.09 : 0;
  const danceBob = S.danceT > 0 ? Math.abs(Math.sin(t * 10)) * -0.09 * R : 0;

  // Ground shadow
  ctx.save();
  ctx.fillStyle = styleId === 'neon' ? 'rgba(255,79,216,.25)' : 'rgba(40,20,5,.22)';
  ctx.beginPath();
  ctx.ellipse(cx, gy + 2, R * 0.85 * (1 + S.jy * 0.3), R * 0.16 * (1 + S.jy * 0.3), 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, gy + jy + danceBob);

  // Flip rotation around character body center
  if (S.flipAngle !== 0) {
    ctx.translate(0, bc);
    ctx.rotate(S.flipAngle);
    ctx.translate(0, -bc);
  } else {
    ctx.rotate(Math.sin(t * 1.3 + S.phase) * 0.02 + S.lean + danceSway);
  }
  ctx.scale(sx, sy);

  // Sun / Star rays
  if (p.rays) {
    const n = p.id === 'estrela' ? 10 : 12;
    ctx.save();
    ctx.translate(0, bc);
    ctx.rotate(t * (p.id === 'estrela' ? 0.35 : 0.25));
    for (let i = 0; i < n; i++) {
      const L = (i % 2 ? 1.24 : 1.44 + Math.sin(t * 3 + i) * 0.05) * R;
      ctx.save();
      ctx.rotate((i / n) * TAU);
      piece(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(R * 0.95, -R * 0.17);
          ctx.lineTo(L, 0);
          ctx.lineTo(R * 0.95, R * 0.17);
          ctx.closePath();
        },
        p.id === 'estrela' ? '#fde047' : styleId === 'neon' ? '#ffb21a' : '#ffc233',
        u,
        styleId,
        p.neon
      );
      ctx.restore();
    }
    ctx.restore();
  }

  // Comet trail behind Cometa Cacau
  if (p.id === 'cometa') {
    ctx.save();
    ctx.translate(0, bc);
    for (let i = 0; i < 3; i++) {
      const ang = -0.3 + i * 0.25 + Math.sin(t * 6 + i) * 0.08;
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = i === 0 ? 'rgba(56,189,248,0.55)' : i === 1 ? 'rgba(244,114,182,0.5)' : 'rgba(250,204,21,0.55)';
      ctx.beginPath();
      ctx.moveTo(-R * 0.4, -R * 0.35);
      ctx.quadraticCurveTo(-R * 1.7, -R * 0.1, -R * 2.1, R * 0.15);
      ctx.quadraticCurveTo(-R * 1.3, R * 0.45, -R * 0.4, R * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  if (p.ring) {
    ctx.save();
    ctx.translate(0, bc);
    ringHalf(ctx, p, R, u, t, true, styleId);
    ctx.restore();
  }

  drawBoot(ctx, p, -1, S, R, u, bc, t, styleId);
  drawBoot(ctx, p, 1, S, R, u, bc, t, styleId);

  if (p.atm && cfg.limb > 0) {
    ctx.beginPath();
    ctx.arc(0, bc, R * 1.03, 0, TAU);
    ctx.strokeStyle = `rgba(${p.atm},.35)`;
    ctx.lineWidth = R * 0.12;
    ctx.stroke();
  }

  piece(
    ctx,
    () => {
      ctx.beginPath();
      ctx.arc(0, bc, R, 0, TAU);
    },
    '#555',
    u,
    styleId,
    p.neon
  );

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, bc, R, 0, TAU);
  ctx.clip();
  if (tex) {
    ctx.imageSmoothingEnabled = styleId !== 'pixel';
    ctx.drawImage(renderSphere(sphereRes, p, tex, S.rot, cfg), -R, bc - R, 2 * R, 2 * R);
  }
  if (cfg.limb > 0) {
    const g = ctx.createRadialGradient(-R * 0.25, bc - R * 0.3, R * 0.3, 0, bc, R * 1.02);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(10,5,30,${cfg.limb})`);
    ctx.fillStyle = g;
    ctx.fillRect(-R, bc - R, 2 * R, 2 * R);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, bc, R, 0, TAU);
  ctx.strokeStyle = styleId === 'neon' ? p.neon : cfg.ink;
  ctx.lineWidth = Math.max(2.6 * u, 0) * 1.1;
  ctx.stroke();

  if (p.ring) {
    ctx.save();
    ctx.translate(0, bc);
    ringHalf(ctx, p, R, u, t, false, styleId);
    ctx.restore();
  }

  drawAccessory(ctx, p, R, bc, u, styleId, t);
  drawArm(ctx, p, -1, S, R, u, bc, t, styleId);
  drawArm(ctx, p, 1, S, R, u, bc, t, styleId);
  drawFace(ctx, p, S, R, bc, t);
  ctx.restore();
}

export function drawComet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  sz: number,
  t: number,
  styleId: StyleId
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const u = sz / 26;
  const fl = (i: number) => Math.sin(t * 28 + i * 1.7) * 0.12;
  const layers: Array<[string, number]> = [
    ['#ff8a1f', 5.4],
    ['#ffc22e', 3.9],
    ['#fff2a8', 2.4],
  ];
  layers.forEach(([col, len], i) => {
    const L = len * sz;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -sz * (0.95 - i * 0.2));
    ctx.bezierCurveTo(
      L * 0.4,
      -sz * (1.1 + fl(i)) * (1 - i * 0.2),
      L * 0.7,
      -sz * 0.5 * (1 + fl(i + 3)),
      L,
      fl(i) * sz
    );
    ctx.bezierCurveTo(
      L * 0.7,
      sz * 0.5 * (1 + fl(i + 5)),
      L * 0.4,
      sz * (1.1 + fl(i + 2)) * (1 - i * 0.2),
      0,
      sz * (0.95 - i * 0.2)
    );
    ctx.closePath();
    ctx.fill();
  });
  piece(
    ctx,
    () => {
      ctx.beginPath();
      ctx.arc(0, 0, sz, 0, TAU);
    },
    '#8f919b',
    u,
    styleId,
    '#ffd23a'
  );
  ctx.fillStyle = 'rgba(40,40,50,.45)';
  [
    [-0.3, -0.3, 0.28],
    [0.3, 0.25, 0.22],
    [-0.1, 0.45, 0.14],
    [0.45, -0.35, 0.12],
  ].forEach(([a, b, r]) => {
    ctx.beginPath();
    ctx.arc(a * sz, b * sz, r * sz, 0, TAU);
    ctx.fill();
  });
  ctx.restore();
}

export function drawSubtitleBanner(
  ctx: CanvasRenderingContext2D,
  text: string,
  W: number,
  H: number
) {
  if (!text.trim()) return;
  ctx.save();
  const fontSize = clamp(Math.round(Math.min(W, H) * 0.044), 18, 36);
  ctx.font = `700 ${fontSize}px Fredoka, sans-serif`;
  const maxWidth = W * 0.86;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth - 40 && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const lineH = fontSize * 1.25;
  const boxW = Math.min(
    maxWidth,
    Math.max(...lines.map((l) => ctx.measureText(l).width)) + fontSize * 1.6
  );
  const boxH = lines.length * lineH + fontSize * 0.7;
  const bx = (W - boxW) / 2;
  const by = H - boxH - Math.max(14, H * 0.035);

  ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 3.5;
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 18);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e1b2e';
  lines.forEach((line, idx) => {
    const ty = by + fontSize * 0.35 + (idx + 0.5) * lineH;
    ctx.fillText(line, W / 2, ty);
  });
  ctx.restore();
}
