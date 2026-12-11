import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import {
  AnimActionId,
  AspectRatioMode,
  CharSimState,
  ScenarioId,
  StageMode,
  StyleId,
} from '../types/studio';
import { CHARACTERS } from '../data/characters';
import { ANIMATION_LIST } from '../data/presets';
import { TAU, clamp, lerp } from '../engine/noise';
import {
  STYLE_CONFIGS,
  getPendingCountForStyle,
  peekTexture,
  requestTexture,
  setTextureReadyCallback,
} from '../engine/textures';
import { drawScenario } from '../engine/scenarios';
import {
  Particle,
  StageLayoutItem,
  drawComet,
  drawPal,
  drawParticle,
  drawSubtitleBanner,
  foamStar,
} from '../engine/characterRenderer';
import { audioEngine } from '../engine/audio';
import {
  Heart,
  Pause,
  Play,
  Rocket,
  Sparkles,
  Users,
} from 'lucide-react';

export interface StageCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  triggerAction: (action: AnimActionId, customBubble?: string) => void;
  triggerComet: () => void;
  triggerConfetti: () => void;
  triggerHearts: () => void;
}

interface StageCanvasProps {
  characterIdx: number;
  partnerIdx: number;
  groupIndices: number[];
  stageMode: StageMode;
  scenario: ScenarioId;
  styleId: StyleId;
  aspectRatio: AspectRatioMode;
  rotationSpeed: number;
  cameraZoom: number;
  paused: boolean;
  subtitle: string;
  showSubtitle: boolean;
  countdown: number | null;
  pendingTexturesCount: number;
  onPendingTexturesChange: (count: number) => void;
  onSelectCharacter: (idx: number) => void;
  onStageModeChange: (mode: StageMode) => void;
  onAspectRatioChange: (ratio: AspectRatioMode) => void;
  onTogglePause: () => void;
  onTextureUpdated: () => void;
}

export const StageCanvas = forwardRef<StageCanvasHandle, StageCanvasProps>(
  (
    {
      characterIdx,
      partnerIdx,
      groupIndices,
      stageMode,
      scenario,
      styleId,
      aspectRatio,
      rotationSpeed,
      cameraZoom,
      paused,
      subtitle,
      showSubtitle,
      countdown,
      pendingTexturesCount,
      onPendingTexturesChange,
      onSelectCharacter,
      onStageModeChange,
      onAspectRatioChange,
      onTogglePause,
      onTextureUpdated,
    },
    ref
  ) => {
    const cvRef = useRef<HTMLCanvasElement | null>(null);
    const lowRef = useRef<HTMLCanvasElement | null>(null);

    // Live mutable simulation refs so 60fps loop never resets on React renders
    const stateRef = useRef({
      characterIdx,
      partnerIdx,
      groupIndices,
      stageMode,
      scenario,
      styleId,
      aspectRatio,
      rotationSpeed,
      cameraZoom,
      paused,
      subtitle,
      showSubtitle,
    });
    stateRef.current = {
      characterIdx,
      partnerIdx,
      groupIndices,
      stageMode,
      scenario,
      styleId,
      aspectRatio,
      rotationSpeed,
      cameraZoom,
      paused,
      subtitle,
      showSubtitle,
    };

    const charsRef = useRef<CharSimState[]>(
      CHARACTERS.map((_, i) => ({
        phase: i * 1.7,
        rot: i * 0.13,
        extra: 0,
        blink: 0,
        blinkAt: 1 + i * 0.4,
        jy: 0,
        vy: 0,
        sq: 0,
        sqv: 0,
        wave: 0,
        waveT: 0,
        talk: 0,
        talkT: 0,
        lookX: 0,
        lookY: 0,
        lean: 0,
        idle: 1,
        hop: 5 + i,
        danceT: 0,
        flipT: 0,
        flipAngle: 0,
        spinTurboT: 0,
        giggleT: 0,
        partyT: 0,
      }))
    );

    const partsRef = useRef<Particle[]>([]);
    const layoutRef = useRef<StageLayoutItem[]>([]);
    const bubbleRef = useRef<{ i: number; t: number; text: string } | null>(null);
    const cometRef = useRef<{ t: number } | null>(null);
    const nextCometRef = useRef(6);
    const timeRef = useRef(0);
    const smoothZoomRef = useRef(cameraZoom);
    const ptrRef = useRef({ x: 0, y: 0, on: false, at: -99 });
    const dragRef = useRef<{
      i: number;
      x: number;
      sx: number;
      sy: number;
      R: number;
      moved: boolean;
    } | null>(null);

    const spawnParticles = (
      x: number,
      y: number,
      count: number,
      kind: Particle['kind']
    ) => {
      const palette = ['#ff4d6d', '#ffbe0b', '#3a86ff', '#06d6a0', '#a855f7', '#fb7185'];
      for (let k = 0; k < count; k++) {
        const a = Math.random() * TAU;
        const v = 130 + Math.random() * 260;
        partsRef.current.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 190,
          life: 0,
          max: 1.1 + Math.random() * 0.7,
          r: kind === 'confetti' ? 7 + Math.random() * 6 : 7 + Math.random() * 8,
          rot: Math.random() * 3,
          vr: (Math.random() - 0.5) * 9,
          color:
            kind === 'heart'
              ? '#fb7185'
              : kind === 'star'
              ? '#ffd23f'
              : palette[k % palette.length],
          kind,
        });
      }
      if (partsRef.current.length > 180) {
        partsRef.current.splice(0, partsRef.current.length - 160);
      }
    };

    const getActiveIndices = () => {
      const s = stateRef.current;
      if (s.stageMode === 'solo') return [s.characterIdx];
      if (s.stageMode === 'duo') {
        const p2 = s.partnerIdx === s.characterIdx ? (s.characterIdx + 1) % CHARACTERS.length : s.partnerIdx;
        return [s.characterIdx, p2];
      }
      if (s.stageMode === 'multi') {
        return s.groupIndices.length > 0 ? s.groupIndices : [s.characterIdx];
      }
      return CHARACTERS.map((_, i) => i);
    };

    const triggerActionInternal = (action: AnimActionId, customBubble?: string) => {
      const active = getActiveIndices();
      const cv = cvRef.current;
      const W = cv ? cv.width : 1280;
      const H = cv ? cv.height : 720;

      active.forEach((idx, orderIdx) => {
        const c = charsRef.current[idx];
        const layoutItem = layoutRef.current.find((l) => l.i === idx);
        const px = layoutItem ? layoutItem.x : W / 2;
        const py = layoutItem ? layoutItem.gy - layoutItem.R * 1.77 : H * 0.55;

        if (action === 'dance') {
          c.danceT = 4.2;
          c.talkT = 1.6;
          if (orderIdx === 0) {
            audioEngine.playSparkle();
            spawnParticles(px, py - 40, 8, 'note');
          }
        } else if (action === 'jump_flip') {
          if (c.jy > -0.05) {
            c.vy = -6.2;
            c.sqv -= 6;
          }
          c.flipT = 0.72;
          c.talkT = 1.0;
          if (orderIdx === 0) {
            audioEngine.playBoing();
            spawnParticles(px, py, 14, 'star');
          }
        } else if (action === 'wave') {
          c.wave = 1;
          c.waveT = 2.4;
          c.talkT = 1.8;
          if (c.jy > -0.02) {
            c.vy = -3.8;
            c.sqv -= 4;
          }
          if (orderIdx === 0) {
            bubbleRef.current = {
              i: idx,
              t: 2.6,
              text: customBubble || CHARACTERS[idx].hi,
            };
            audioEngine.playSparkle();
            spawnParticles(px, py, 10, 'star');
          }
        } else if (action === 'turbo_spin') {
          c.spinTurboT = 2.4;
          c.extra += 1.9;
          c.talkT = 1.2;
          if (orderIdx === 0) {
            audioEngine.playWhoosh();
            spawnParticles(px, py, 12, 'star');
          }
        } else if (action === 'party') {
          c.partyT = 3.5;
          c.danceT = 3.5;
          c.waveT = 2.5;
          if (c.jy > -0.02) {
            c.vy = -5.4;
            c.sqv -= 5;
          }
          if (orderIdx === 0) {
            audioEngine.playPop();
            spawnParticles(W * 0.25, H * 0.35, 24, 'confetti');
            spawnParticles(W * 0.75, H * 0.35, 24, 'confetti');
          }
        } else if (action === 'giggle') {
          c.giggleT = 2.2;
          c.talkT = 2.0;
          if (c.jy > -0.02) {
            c.vy = -3.2;
            c.sqv -= 4;
          }
          if (orderIdx === 0) {
            audioEngine.playGiggle();
            spawnParticles(px, py - 20, 10, 'heart');
          }
        }
      });
    };

    useImperativeHandle(ref, () => ({
      getCanvas: () => cvRef.current,
      triggerAction: triggerActionInternal,
      triggerComet: () => {
        cometRef.current = { t: 0 };
        audioEngine.playWhoosh();
      },
      triggerConfetti: () => {
        const cv = cvRef.current;
        const W = cv ? cv.width : 1280;
        const H = cv ? cv.height : 720;
        spawnParticles(W * 0.22, H * 0.4, 28, 'confetti');
        spawnParticles(W * 0.78, H * 0.4, 28, 'confetti');
        audioEngine.playPop();
      },
      triggerHearts: () => {
        const cv = cvRef.current;
        const W = cv ? cv.width : 1280;
        const H = cv ? cv.height : 720;
        spawnParticles(W * 0.5, H * 0.45, 18, 'heart');
        audioEngine.playGiggle();
      },
    }));

    // Ensure textures are queued whenever character, partner, mode, or style changes
    useEffect(() => {
      setTextureReadyCallback(() => {
        onPendingTexturesChange(getPendingCountForStyle(stateRef.current.styleId));
        onTextureUpdated();
      });
      requestTexture(CHARACTERS[characterIdx], styleId, true);
      if (stageMode === 'duo') {
        const p2 = partnerIdx === characterIdx ? (characterIdx + 1) % CHARACTERS.length : partnerIdx;
        requestTexture(CHARACTERS[p2], styleId, true);
      } else if (stageMode === 'multi') {
        groupIndices.forEach((gi) => {
          if (CHARACTERS[gi]) requestTexture(CHARACTERS[gi], styleId, true);
        });
      } else if (stageMode === 'gallery') {
        CHARACTERS.forEach((ch, idx) => {
          requestTexture(ch, styleId, idx === characterIdx);
        });
      } else {
        // Preload real thumbnails lightly in background
        CHARACTERS.forEach((ch) => requestTexture(ch, 'real', false));
      }
      onPendingTexturesChange(getPendingCountForStyle(styleId));
    }, [characterIdx, partnerIdx, groupIndices, stageMode, styleId, onPendingTexturesChange, onTextureUpdated]);

    // Main 60fps animation & canvas render loop
    useEffect(() => {
      let rafId = 0;
      let lastMs = 0;
      if (!lowRef.current) {
        lowRef.current = document.createElement('canvas');
      }

      const computeLayout = (W: number, H: number) => {
        const s = stateRef.current;
        const list: StageLayoutItem[] = [];
        if (s.stageMode === 'solo') {
          const ff = 0.75;
          const gy = H * ff + H * (1 - ff) * 0.52;
          const R = Math.min(W * 0.2, (gy - 36) / 3.0);
          list.push({
            i: s.characterIdx,
            x: W / 2,
            gy,
            R,
            res: clamp(Math.round(R * 2.1), 160, 320),
          });
          layoutRef.current = list;
          return { ff };
        }
        if (s.stageMode === 'duo') {
          const ff = 0.75;
          const gy = H * ff + H * (1 - ff) * 0.54;
          const R = Math.min(W * 0.16, (gy - 36) / 3.1);
          const p2 =
            s.partnerIdx === s.characterIdx
              ? (s.characterIdx + 1) % CHARACTERS.length
              : s.partnerIdx;
          const gap = s.aspectRatio === '9:16' ? W * 0.26 : W * 0.21;
          list.push({
            i: s.characterIdx,
            x: W / 2 - gap,
            gy,
            R,
            res: clamp(Math.round(R * 2), 140, 260),
          });
          list.push({
            i: p2,
            x: W / 2 + gap,
            gy,
            R,
            res: clamp(Math.round(R * 2), 140, 260),
          });
          layoutRef.current = list;
          return { ff };
        }
        if (s.stageMode === 'multi') {
          const items = s.groupIndices.length > 0 ? s.groupIndices : [s.characterIdx];
          const count = items.length;
          const cols =
            s.aspectRatio === '9:16'
              ? Math.min(3, count)
              : count <= 4
              ? count
              : Math.ceil(count / 2);
          const rows = Math.ceil(count / cols);
          const ff = rows === 1 ? 0.72 : 0.46;
          const fh = H * (1 - ff);
          const rh = fh / rows;
          const cw = W / cols;
          const R =
            rows === 1
              ? Math.min(cw * 0.28, (H * ff - 24) / 3.1, W * 0.14)
              : Math.min(cw * 0.22, rh * 0.36);

          items.forEach((charIdx, idx) => {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            const inRow = Math.min(cols, count - r * cols);
            const off = ((cols - inRow) * cw) / 2;
            list.push({
              i: charIdx,
              x: off + (c + 0.5) * cw,
              gy: rows === 1 ? H * ff + H * (1 - ff) * 0.54 : H * ff + rh * (r + 0.74),
              R,
              res: clamp(Math.round(R * 2), 96, 220),
            });
          });
          layoutRef.current = list;
          return { ff };
        }

        // Gallery / Dance Party mode (all 16 friendly characters!)
        const cols = s.aspectRatio === '9:16' ? 4 : 6;
        const rows = Math.ceil(CHARACTERS.length / cols);
        const ff = 0.36;
        const fh = H * (1 - ff);
        const rh = fh / rows;
        const cw = W / cols;
        const R = Math.min(cw * 0.22, rh * 0.34);

        CHARACTERS.forEach((_, i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const inRow = Math.min(cols, CHARACTERS.length - r * cols);
          const off = ((cols - inRow) * cw) / 2;
          list.push({
            i,
            x: off + (c + 0.5) * cw,
            gy: H * ff + rh * (r + 0.74),
            R,
            res: clamp(Math.round(R * 2), 72, 150),
          });
        });
        layoutRef.current = list;
        return { ff };
      };

      const bubbleDraw = (ctx: CanvasRenderingContext2D, L: StageLayoutItem, W: number) => {
        const b = bubbleRef.current;
        if (!b || b.i !== L.i) return;
        const a = clamp(b.t / 0.4, 0, 1);
        const s = Math.max(15, L.R * 0.16);
        ctx.save();
        ctx.font = `700 ${s}px Fredoka, sans-serif`;
        const tw = ctx.measureText(b.text).width;
        const bw = tw + s * 1.6;
        const bh = s * 2.2;
        const bx = clamp(L.x + L.R * 0.45, 14, W - bw - 14);
        const by = Math.max(14, L.gy - L.R * 2.95 - bh * 0.4);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fffdf7';
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, s);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(bx + s, by + bh - 1);
        ctx.lineTo(bx + s * 0.6, by + bh + s * 0.8);
        ctx.lineTo(bx + s * 2, by + bh - 1);
        ctx.fillStyle = '#fffdf7';
        ctx.fill();
        ctx.fillRect(bx + s * 0.9, by + bh - 3, s * 1.2, 4);

        ctx.fillStyle = '#1e1b2e';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.text, bx + s * 0.8, by + bh / 2);
        ctx.restore();
      };

      const step = (ms: number) => {
        const cv = cvRef.current;
        if (!cv) {
          rafId = requestAnimationFrame(step);
          return;
        }
        const s = stateRef.current;
        const targetW = s.aspectRatio === '9:16' ? 720 : 1280;
        const targetH = s.aspectRatio === '9:16' ? 1280 : 720;
        if (cv.width !== targetW || cv.height !== targetH) {
          cv.width = targetW;
          cv.height = targetH;
        }

        const t = ms / 1000;
        const dt = Math.min(0.05, t - lastMs || 0.016);
        lastMs = t;

        if (!s.paused) {
          timeRef.current += dt;
          const tm = timeRef.current;

          charsRef.current.forEach((c, i) => {
            const p = CHARACTERS[i];
            const L = layoutRef.current.find((l) => l.i === i);
            const turboMult = c.spinTurboT > 0 ? 12 : 1;
            c.rot += (p.spin * s.rotationSpeed * turboMult + c.extra) * dt;
            c.extra *= Math.exp(-1.6 * dt);

            c.blinkAt -= dt;
            if (c.blinkAt < 0 && c.blink === 0) {
              c.blink = 0.001;
              c.blinkAt = 2 + Math.random() * 3.5;
            }
            if (c.blink > 0) {
              c.blink += dt * 9 * (c.blink >= 1 ? -1 : 1);
              if (c.blink >= 1 && !c.down) c.down = true;
              if (c.down) {
                c.blink -= dt * 18;
                if (c.blink <= 0) {
                  c.blink = 0;
                  c.down = false;
                }
              }
            }

            c.waveT = Math.max(0, c.waveT - dt);
            c.wave = lerp(c.wave, c.waveT > 0 ? 1 : 0, Math.min(1, dt * 8));
            c.talkT = Math.max(0, c.talkT - dt);
            c.talk = c.talkT > 0 ? Math.sin(tm * 20) * 0.5 + 0.5 : 0;

            c.danceT = Math.max(0, c.danceT - dt);
            c.spinTurboT = Math.max(0, c.spinTurboT - dt);
            c.giggleT = Math.max(0, c.giggleT - dt);
            c.partyT = Math.max(0, c.partyT - dt);

            if (c.flipT > 0) {
              c.flipT = Math.max(0, c.flipT - dt);
              const prog = 1 - c.flipT / 0.72;
              c.flipAngle = prog * TAU;
              if (c.flipT === 0) c.flipAngle = 0;
            } else {
              c.flipAngle = 0;
            }

            c.vy += 18 * dt;
            c.jy += c.vy * dt;
            if (c.jy > 0) {
              if (c.vy > 1) c.sqv += Math.min(5, c.vy * 0.9);
              c.jy = 0;
              c.vy = 0;
            }
            c.sqv += (-c.sq * 220 - c.sqv * 12) * dt;
            c.sq = clamp(c.sq + c.sqv * dt, -0.5, 0.6);

            c.hop -= dt;
            if (c.hop < 0) {
              c.hop = 5 + Math.random() * 5;
              if (c.jy === 0 && L) {
                c.vy = -2.8;
                c.sqv -= 3;
              }
            }
            c.idle = c.jy < -0.02 ? 0 : 1;
            c.lean = lerp(c.lean, 0, dt * 4);

            if (c.giggleT > 0 && Math.random() < dt * 4 && L) {
              spawnParticles(L.x + (Math.random() - 0.5) * L.R, L.gy - L.R * 2.1, 1, 'heart');
            }
            if (c.danceT > 0 && Math.random() < dt * 2.5 && L) {
              spawnParticles(L.x + (Math.random() - 0.5) * L.R * 1.4, L.gy - L.R * 2.2, 1, 'note');
            }

            if (L) {
              let tx: number;
              let ty: number;
              if (ptrRef.current.on && tm - ptrRef.current.at < 5) {
                tx = (ptrRef.current.x - L.x) / (L.R * 3);
                ty = (ptrRef.current.y - (L.gy - L.R * 1.77)) / (L.R * 3);
                const len = Math.hypot(tx, ty);
                if (len > 1) {
                  tx /= len;
                  ty /= len;
                }
              } else {
                tx = Math.sin(tm * 0.8 + c.phase) * 0.75;
                ty = Math.cos(tm * 0.6 + c.phase) * 0.22;
              }
              c.lookX = lerp(c.lookX, tx, 0.12);
              c.lookY = lerp(c.lookY, ty, 0.12);
            }
          });

          if (bubbleRef.current) {
            bubbleRef.current.t -= dt;
            if (bubbleRef.current.t <= 0) bubbleRef.current = null;
          }

          for (let i = partsRef.current.length - 1; i >= 0; i--) {
            const q = partsRef.current[i];
            q.life += dt;
            q.vy += (q.kind === 'note' || q.kind === 'heart' ? -90 : 520) * dt;
            q.x += q.vx * dt;
            q.y += q.vy * dt;
            q.rot += q.vr * dt;
            if (q.life > q.max) partsRef.current.splice(i, 1);
          }

          if (cometRef.current) {
            cometRef.current.t += dt;
            if (cometRef.current.t > 3.4) cometRef.current = null;
          } else {
            nextCometRef.current -= dt;
            if (nextCometRef.current < 0) {
              nextCometRef.current = 14;
              cometRef.current = { t: 0 };
            }
          }
        }

        // Draw frame
        const mctx = cv.getContext('2d')!;
        const W = cv.width;
        const H = cv.height;
        const pix = s.styleId === 'pixel';
        const low = lowRef.current!;
        const pxs = 5;
        if (pix) {
          const lw = Math.ceil(W / pxs);
          const lh = Math.ceil(H / pxs);
          if (low.width !== lw || low.height !== lh) {
            low.width = lw;
            low.height = lh;
          }
        }
        const sc = pix ? low.getContext('2d', { willReadFrequently: true })! : mctx;
        const { ff } = computeLayout(W, H);

        smoothZoomRef.current = lerp(smoothZoomRef.current, s.cameraZoom, 0.08);
        const zoom = smoothZoomRef.current;

        sc.save();
        if (pix) {
          sc.setTransform(1 / pxs, 0, 0, 1 / pxs, 0, 0);
        } else {
          sc.setTransform(1, 0, 0, 1, 0, 0);
        }
        sc.clearRect(0, 0, W, H);

        if (zoom !== 1) {
          sc.translate(W / 2, H * 0.55);
          sc.scale(zoom, zoom);
          sc.translate(-W / 2, -H * 0.55);
        }

        drawScenario(sc, s.scenario, s.styleId, W, H, 1, ff, timeRef.current);

        const u = Math.max(W, H) / 900;
        const ft = H * ff;
        if (s.scenario === 'room') {
          [
            [0.05, 0.9, 0.05],
            [0.13, 0.96, 0.035],
            [0.9, 0.93, 0.045],
            [0.97, 0.86, 0.03],
          ].forEach(([a, b, r], i) => {
            if (s.stageMode !== 'gallery' || i < 4) {
              foamStar(
                sc,
                W * a,
                ft + (H - ft) * ((b - 0.76) / 0.24),
                Math.min(W, H) * r,
                Math.sin(timeRef.current * 0.8 + i) * 0.15 + i,
                u,
                s.styleId
              );
            }
          });
        }

        if (cometRef.current) {
          const p = cometRef.current.t / 3.4;
          const x = lerp(W * 1.1, -W * 0.15, p);
          const y = H * 0.08 + p * H * 0.3 - Math.sin(p * Math.PI) * H * 0.04;
          const ang =
            Math.atan2(H * 0.3 - H * 0.04 * Math.PI * Math.cos(p * Math.PI), -W * 1.25) +
            Math.PI;
          drawComet(sc, x, y, ang, Math.min(W, H) * 0.045, timeRef.current, s.styleId);
        }

        const order = layoutRef.current.slice().sort((a, b) => a.gy - b.gy);
        for (const L of order) {
          const p = CHARACTERS[L.i];
          const tex = peekTexture(p, s.styleId);
          drawPal(
            sc,
            p,
            tex,
            L.x,
            L.gy,
            L.R,
            timeRef.current,
            charsRef.current[L.i],
            L.res,
            s.styleId
          );
        }

        for (const q of partsRef.current) {
          drawParticle(sc, q, pix);
        }

        sc.restore();

        if (pix) {
          const lctx = sc;
          const id = lctx.getImageData(0, 0, low.width, low.height);
          const d = id.data;
          const L = 5;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = (Math.round((d[i] / 255) * L) / L) * 255;
            d[i + 1] = (Math.round((d[i + 1] / 255) * L) / L) * 255;
            d[i + 2] = (Math.round((d[i + 2] / 255) * L) / L) * 255;
            d[i + 3] = d[i + 3] > 127 ? 255 : 0;
          }
          lctx.putImageData(id, 0, 0);
          mctx.setTransform(1, 0, 0, 1, 0, 0);
          mctx.imageSmoothingEnabled = false;
          mctx.clearRect(0, 0, W, H);
          mctx.drawImage(low, 0, 0, W, H);
          mctx.imageSmoothingEnabled = true;
        }

        // Crisp overlays (bubbles, gallery names, YouTube Kids subtitle banner)
        mctx.setTransform(1, 0, 0, 1, 0, 0);
        for (const L of layoutRef.current) {
          bubbleDraw(mctx, L, W);
          if (s.stageMode === 'gallery') {
            const p = CHARACTERS[L.i];
            const sz = Math.max(15, L.R * 0.28);
            mctx.font = `700 ${sz}px Fredoka, sans-serif`;
            mctx.textAlign = 'center';
            mctx.lineWidth = 5;
            mctx.strokeStyle = s.styleId === 'neon' ? '#0c0a24' : '#fffdf7';
            mctx.fillStyle = s.styleId === 'neon' ? '#fff' : '#1e1b2e';
            mctx.strokeText(p.name, L.x, L.gy + sz * 1.25);
            mctx.fillText(p.name, L.x, L.gy + sz * 1.25);
            mctx.textAlign = 'left';
          }
        }

        if (s.showSubtitle && s.subtitle.trim()) {
          drawSubtitleBanner(mctx, s.subtitle, W, H);
        }

        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
      return () => cancelAnimationFrame(rafId);
    }, []);

    // Pointer interaction mapped accurately from CSS box to internal canvas coords
    const getCanvasPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const cv = cvRef.current!;
      const rect = cv.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * cv.width,
        y: ((e.clientY - rect.top) / rect.height) * cv.height,
      };
    };

    const hitTest = (x: number, y: number): StageLayoutItem | null => {
      let best: StageLayoutItem | null = null;
      for (const L of layoutRef.current) {
        const R = L.R * (CHARACTERS[L.i].small || 1);
        if (
          x > L.x - R * 1.4 &&
          x < L.x + R * 1.4 &&
          y > L.gy - R * 2.9 &&
          y < L.gy + R * 0.25
        ) {
          best = L;
        }
      }
      return best;
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const p = getCanvasPos(e);
      ptrRef.current = { x: p.x, y: p.y, on: true, at: timeRef.current };
      const d = dragRef.current;
      if (d) {
        const dx = p.x - d.x;
        if (Math.abs(p.x - d.sx) + Math.abs(p.y - d.sy) > 8) d.moved = true;
        if (d.moved && stateRef.current.stageMode !== 'gallery') {
          const ch = charsRef.current[d.i];
          ch.rot -= (dx / (d.R * 2 * Math.PI)) * 0.5;
          ch.extra = (-dx / (d.R * 2 * Math.PI)) * 0.5 * 30 * 0.1;
          ch.lean = clamp(dx * 0.0025, -0.15, 0.15);
        }
        d.x = p.x;
      } else {
        const h = hitTest(p.x, p.y);
        e.currentTarget.style.cursor = h ? 'pointer' : 'default';
        if (stateRef.current.stageMode === 'gallery' && h && charsRef.current[h.i].wave < 0.1) {
          charsRef.current[h.i].wave = 1;
          charsRef.current[h.i].waveT = 0.9;
        }
      }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const p = getCanvasPos(e);
      const h = hitTest(p.x, p.y);
      ptrRef.current = { x: p.x, y: p.y, on: true, at: timeRef.current };
      if (h) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          i: h.i,
          x: p.x,
          sx: p.x,
          sy: p.y,
          R: h.R,
          moved: false,
        };
        e.currentTarget.style.cursor = 'grabbing';
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      e.currentTarget.style.cursor = 'pointer';
      if (!d.moved) {
        if (stateRef.current.stageMode === 'gallery') {
          onSelectCharacter(d.i);
          onStageModeChange('solo');
        }
        triggerActionInternal('wave');
      }
    };

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Top stage utility strip */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(
              [
                ['solo', '1 Amigo'],
                ['duo', 'Dupla'],
                ['multi', 'Vários Planetas'],
                ['gallery', 'Todos (16)'],
              ] as Array<[StageMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => onStageModeChange(m)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  stageMode === m
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              {(
                [
                  ['16:9', '16:9 YouTube'],
                  ['9:16', '9:16 Shorts'],
                ] as Array<[AspectRatioMode, string]>
              ).map(([r, label]) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onAspectRatioChange(r)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    aspectRatio === r
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{paused ? 'Continuar' : 'Pausar'}</span>
            </button>
          </div>
        </div>

        {/* Canvas viewport */}
        <div className="relative bg-slate-900 flex items-center justify-center p-2 sm:p-3">
          <canvas
            ref={cvRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => {
              ptrRef.current.on = false;
            }}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            className={
              aspectRatio === '16:9'
                ? 'w-full aspect-video max-h-[540px] object-contain rounded-xl shadow-md touch-pan-y'
                : 'h-[500px] sm:h-[560px] aspect-[9/16] object-contain rounded-xl shadow-md touch-pan-y'
            }
          />

          {pendingTexturesCount > 0 && (
            <div className="absolute top-5 right-5 bg-amber-400 text-slate-950 border-2 border-slate-900 rounded-lg px-3 py-1 text-xs font-bold shadow-sm">
              Pintando texturas… ({pendingTexturesCount})
            </div>
          )}

          {countdown !== null && (
            <div className="absolute inset-0 bg-slate-950/50 flex flex-col items-center justify-center pointer-events-none">
              <div className="w-24 h-24 rounded-full bg-amber-400 border-4 border-white text-slate-950 font-display text-5xl font-bold flex items-center justify-center shadow-2xl">
                {countdown}
              </div>
              <p className="mt-3 text-white font-display text-lg font-semibold">
                Prepare-se para gravar!
              </p>
            </div>
          )}
        </div>

        {/* Quick Kids Animation & FX Bar */}
        <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Animações:
          </span>
          {ANIMATION_LIST.map((anim) => (
            <button
              key={anim.id}
              type="button"
              onClick={() => triggerActionInternal(anim.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-xs transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: anim.color }}
            >
              {anim.label}
            </button>
          ))}
          <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />
          <button
            type="button"
            onClick={() => {
              cometRef.current = { t: 0 };
              audioEngine.playWhoosh();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
          >
            <Rocket className="w-3.5 h-3.5 text-indigo-600" />
            <span>Cometa!</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const cv = cvRef.current;
              const W = cv ? cv.width : 1280;
              const H = cv ? cv.height : 720;
              spawnParticles(W * 0.5, H * 0.45, 16, 'heart');
              audioEngine.playGiggle();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
          >
            <Heart className="w-3.5 h-3.5 text-rose-500" />
            <span>Corações</span>
          </button>
          {(stageMode === 'duo' || stageMode === 'multi') && (
            <span className="ml-auto text-xs text-slate-500 flex items-center gap-1 font-mono-num">
              <Users className="w-3.5 h-3.5" />
              {stageMode === 'duo'
                ? 'Modo Dupla ativo'
                : `${groupIndices.length} planetas no palco`}
            </span>
          )}
        </div>
      </div>
    );
  }
);

StageCanvas.displayName = 'StageCanvas';
