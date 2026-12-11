import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CharSimState,
  ScenarioId,
  StyleId,
  VideoScene,
} from '../types/studio';
import { CHARACTERS } from '../data/characters';
import { SCENARIO_LIST, STYLE_LIST } from '../data/presets';
import { TAU } from '../engine/noise';
import { makeTex } from '../engine/textures';
import { drawScenario } from '../engine/scenarios';
import { drawPal, foamStar } from '../engine/characterRenderer';
import {
  Check,
  Copy,
  Download,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

interface SeoThumbnailPanelProps {
  scenes: VideoScene[];
  defaultScenario: ScenarioId;
  defaultStyle: StyleId;
  defaultCharacterId: string;
}

type ThumbTheme = 'yellow' | 'pink' | 'cyan' | 'white';

const THUMB_COLORS: Record<ThumbTheme, { main: string; sub: string; badgeBg: string; badgeText: string }> = {
  yellow: { main: '#fde047', sub: '#ffffff', badgeBg: '#ef4444', badgeText: '#ffffff' },
  pink: { main: '#f472b6', sub: '#fef08a', badgeBg: '#2563eb', badgeText: '#ffffff' },
  cyan: { main: '#38bdf8', sub: '#fef08a', badgeBg: '#ec4899', badgeText: '#ffffff' },
  white: { main: '#ffffff', sub: '#fde047', badgeBg: '#16a34a', badgeText: '#ffffff' },
};

function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SeoThumbnailPanel: React.FC<SeoThumbnailPanelProps> = ({
  scenes,
  defaultScenario,
  defaultStyle,
  defaultCharacterId,
}) => {
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Extract unique characters appearing in the storyboard
  const storyboardCharIds = useMemo(() => {
    const ids = new Set<string>();
    scenes.forEach((sc) => {
      ids.add(sc.characterId);
      if (sc.partnerId) ids.add(sc.partnerId);
      sc.characterIds?.forEach((id) => ids.add(id));
    });
    if (ids.size === 0) ids.add(defaultCharacterId);
    return Array.from(ids);
  }, [scenes, defaultCharacterId]);

  const totalSec = useMemo(
    () => scenes.reduce((acc, s) => acc + s.durationSec, 0),
    [scenes]
  );

  // Thumbnail state
  const [thumbScenario, setThumbScenario] = useState<ScenarioId>(
    scenes[0]?.scenario || defaultScenario
  );
  const [thumbStyle, setThumbStyle] = useState<StyleId>(
    scenes[0]?.style || defaultStyle
  );
  const [heroIds, setHeroIds] = useState<string[]>(() => {
    const initial = storyboardCharIds.slice(0, 3);
    if (initial.length === 1) initial.push('estrela');
    return initial;
  });
  const [thumbHeadline, setThumbHeadline] = useState<string>(
    'PLANETAS DO ESPAÇO!'
  );
  const [thumbSubline, setThumbSubline] = useState<string>(
    'APRENDA BRINCANDO'
  );
  const [thumbBadge, setThumbBadge] = useState<string>('VÍDEO INFANTIL');
  const [thumbTheme, setThumbTheme] = useState<ThumbTheme>('yellow');
  const [showSunburst, setShowSunburst] = useState<boolean>(true);
  const [showStars, setShowStars] = useState<boolean>(true);

  // SEO state
  const featuredNames = useMemo(
    () =>
      storyboardCharIds
        .map((id) => CHARACTERS.find((c) => c.id === id)?.name)
        .filter(Boolean) as string[],
    [storyboardCharIds]
  );

  const titleSuggestions = useMemo(() => {
    const firstNames = featuredNames.slice(0, 3).join(', ');
    return [
      `Planetas do Sistema Solar para Crianças! ${firstNames} | Vídeo Educativo`,
      `Aventura no Espaço com ${firstNames} — Curiosidades Infantis Divertidas`,
      `Conheça os Amigos Planetas! Desenho Educativo para Crianças (${formatTimestamp(totalSec)})`,
    ];
  }, [featuredNames, totalSec]);

  const [seoTitle, setSeoTitle] = useState<string>(titleSuggestions[0]);

  const generatedDescription = useMemo(() => {
    let cursor = 0;
    const chapters = scenes
      .map((sc) => {
        const line = `${formatTimestamp(cursor)} - ${sc.title}`;
        cursor += sc.durationSec;
        return line;
      })
      .join('\n');

    const planetBlurbs = storyboardCharIds
      .slice(0, 8)
      .map((id) => {
        const ch = CHARACTERS.find((c) => c.id === id);
        return ch ? `• ${ch.name}: ${ch.facts[0]}` : '';
      })
      .filter(Boolean)
      .join('\n');

    return `Olá, amiguinhos! Vamos viajar pelo espaço e aprender curiosidades incríveis com os Amigos Planetas!\n\nNeste vídeo educativo para crianças, você vai conhecer: ${featuredNames.join(', ')}.\n\nCuriosidades do episódio:\n${planetBlurbs}\n\nCapítulos do vídeo:\n${chapters}\n\nSe gostou do vídeo, peça para um adulto curtir e se inscrever no canal!\n\n#YouTubeKids #PlanetasParaCrianças #SistemaSolarInfantil #DesenhoEducativo #AmigosPlanetas`;
  }, [scenes, storyboardCharIds, featuredNames]);

  const [seoDescription, setSeoDescription] = useState<string>(
    generatedDescription
  );

  const defaultTags = useMemo(() => {
    const base = [
      'planetas para crianças',
      'sistema solar infantil',
      'desenho educativo',
      'youtube kids brasil',
      'astronomia para crianças',
      'video educativo infantil',
      'planetas animados',
      'aprender brincando',
      ...featuredNames.map((n) => n.toLowerCase()),
    ];
    // Join while respecting YouTube 500-character limit
    const kept: string[] = [];
    let len = 0;
    for (const tag of base) {
      if (len + tag.length + 2 <= 490) {
        kept.push(tag);
        len += tag.length + 2;
      }
    }
    return kept.join(', ');
  }, [featuredNames]);

  const [seoTags, setSeoTags] = useState<string>(defaultTags);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const syncSeoFromStoryboard = () => {
    setSeoTitle(titleSuggestions[0]);
    setSeoDescription(generatedDescription);
    setSeoTags(defaultTags);
    const heroes = storyboardCharIds.slice(0, 3);
    if (heroes.length === 1) heroes.push('estrela');
    setHeroIds(heroes);
    if (scenes[0]) {
      setThumbScenario(scenes[0].scenario);
      setThumbStyle(scenes[0].style);
    }
  };

  // Render crisp 1280x720 YouTube Thumbnail on canvas
  const renderThumbnail = useCallback(() => {
    const cv = thumbCanvasRef.current;
    if (!cv) return;
    cv.width = 1280;
    cv.height = 720;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const W = 1280;
    const H = 720;
    const ff = 0.77;

    drawScenario(ctx, thumbScenario, thumbStyle, W, H, 1, ff, 1.2);

    // Optional comic sunburst overlay for high YouTube Kids CTR!
    if (showSunburst) {
      ctx.save();
      ctx.translate(W / 2, H * 0.56);
      const rays = 18;
      for (let i = 0; i < rays; i++) {
        const a0 = (i / rays) * TAU;
        const a1 = ((i + 0.48) / rays) * TAU;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(253,224,71,0.12)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, W, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw 1 to 3 Hero Characters
    const heroes = heroIds
      .map((id) => CHARACTERS.find((c) => c.id === id))
      .filter(Boolean);

    const gy = H * 0.88;
    const positions =
      heroes.length === 1
        ? [{ x: W * 0.5, R: 165 }]
        : heroes.length === 2
        ? [
            { x: W * 0.31, R: 145 },
            { x: W * 0.69, R: 145 },
          ]
        : [
            { x: W * 0.22, R: 122 },
            { x: W * 0.5, R: 145 },
            { x: W * 0.78, R: 122 },
          ];

    heroes.forEach((ch, idx) => {
      if (!ch || !positions[idx]) return;
      const tex = makeTex(ch, thumbStyle);
      const pos = positions[idx];
      const sim: CharSimState = {
        phase: idx * 1.4,
        rot: 0.08 + idx * 0.15,
        extra: 0,
        blink: 0,
        blinkAt: 99,
        jy: 0,
        vy: 0,
        sq: -0.04,
        sqv: 0,
        wave: 0.9,
        waveT: 1,
        talk: 0.6,
        talkT: 1,
        lookX: idx === 0 && heroes.length > 1 ? 0.2 : idx === 2 ? -0.2 : 0,
        lookY: -0.05,
        lean: idx === 0 && heroes.length > 1 ? 0.05 : idx === 2 ? -0.05 : 0,
        idle: 1,
        hop: 99,
        danceT: 0.5,
        flipT: 0,
        flipAngle: 0,
        spinTurboT: 0,
        giggleT: 0,
        partyT: 1,
      };
      drawPal(ctx, ch, tex, pos.x, gy, pos.R, 0.8, sim, 260, thumbStyle);
    });

    if (showStars) {
      foamStar(ctx, 110, 560, 42, -0.2, 1.3, thumbStyle);
      foamStar(ctx, 1170, 540, 46, 0.3, 1.3, thumbStyle);
      foamStar(ctx, 195, 220, 26, 0.15, 1.0, thumbStyle);
      foamStar(ctx, 1085, 210, 28, -0.25, 1.0, thumbStyle);
    }

    // Thick high-contrast YouTube Kids Typography at top
    const palette = THUMB_COLORS[thumbTheme];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (thumbHeadline.trim()) {
      const text = thumbHeadline.toUpperCase();
      let size = 92;
      ctx.font = `700 ${size}px Fredoka, sans-serif`;
      while (ctx.measureText(text).width > W * 0.9 && size > 46) {
        size -= 4;
        ctx.font = `700 ${size}px Fredoka, sans-serif`;
      }
      ctx.lineJoin = 'round';
      // Drop shadow + heavy cartoon outline
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 8;
      ctx.strokeStyle = '#14121e';
      ctx.lineWidth = Math.max(14, size * 0.22);
      ctx.strokeText(text, W / 2, 92);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = palette.main;
      ctx.fillText(text, W / 2, 92);
    }

    if (thumbSubline.trim()) {
      const sub = thumbSubline.toUpperCase();
      ctx.font = `700 44px Fredoka, sans-serif`;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#14121e';
      ctx.lineWidth = 10;
      ctx.strokeText(sub, W / 2, 168);
      ctx.fillStyle = palette.sub;
      ctx.fillText(sub, W / 2, 168);
    }

    // Corner Sticker Badge (e.g., "VÍDEO INFANTIL")
    if (thumbBadge.trim()) {
      const badge = thumbBadge.toUpperCase();
      ctx.font = `700 28px Fredoka, sans-serif`;
      const bw = ctx.measureText(badge).width + 44;
      const bh = 54;
      ctx.translate(W - bw / 2 - 36, H - bh / 2 - 28);
      ctx.rotate(-0.05);
      ctx.fillStyle = palette.badgeBg;
      ctx.strokeStyle = '#14121e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.badgeText;
      ctx.fillText(badge, 0, 2);
    }
    ctx.restore();
  }, [
    thumbScenario,
    thumbStyle,
    heroIds,
    thumbHeadline,
    thumbSubline,
    thumbBadge,
    thumbTheme,
    showSunburst,
    showStars,
  ]);

  useEffect(() => {
    renderThumbnail();
  }, [renderThumbnail]);

  const handleDownloadThumb = () => {
    const cv = thumbCanvasRef.current;
    if (!cv) return;
    const url = cv.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thumbnail-amigos-planetas-1280x720.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const toggleHero = (id: string) => {
    setHeroIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const copyText = async (field: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const titleIdeal = seoTitle.length > 0 && seoTitle.length <= 70;
  const tagsIdeal = seoTags.length > 0 && seoTags.length <= 500;
  const durationIdeal = totalSec > 0 && totalSec <= 300;
  const hasChapters = seoDescription.includes('00:00');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-6 items-start">
      {/* Left: 1280x720 Thumbnail Creator */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Criador de Thumbnail (1280×720 HD)
            </h2>
            <p className="text-xs text-slate-500">
              Monte uma capa chamativa para YouTube Kids e baixe em PNG.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadThumb}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Baixar Thumbnail PNG</span>
          </button>
        </div>

        <div className="bg-slate-900 rounded-xl p-2">
          <canvas
            ref={thumbCanvasRef}
            className="w-full aspect-video rounded-lg shadow-sm"
          />
        </div>

        {/* Thumbnail Texts */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Texto Principal
            </label>
            <input
              type="text"
              maxLength={32}
              value={thumbHeadline}
              onChange={(e) => setThumbHeadline(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Subtítulo
            </label>
            <input
              type="text"
              maxLength={30}
              value={thumbSubline}
              onChange={(e) => setThumbSubline(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Selo do Canto
            </label>
            <input
              type="text"
              maxLength={20}
              value={thumbBadge}
              onChange={(e) => setThumbBadge(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-800"
            />
          </div>
        </div>

        {/* Scenario, Texture & Visual Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Cenário da Capa
            </label>
            <select
              value={thumbScenario}
              onChange={(e) => setThumbScenario(e.target.value as ScenarioId)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
            >
              {SCENARIO_LIST.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Textura dos Planetas
            </label>
            <select
              value={thumbStyle}
              onChange={(e) => setThumbStyle(e.target.value as StyleId)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
            >
              {STYLE_LIST.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Cor das Letras
            </label>
            <select
              value={thumbTheme}
              onChange={(e) => setThumbTheme(e.target.value as ThumbTheme)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
            >
              <option value="yellow">Amarelo Sol</option>
              <option value="pink">Rosa Brilhante</option>
              <option value="cyan">Azul Espacial</option>
              <option value="white">Branco Clássico</option>
            </select>
          </div>
        </div>

        {/* Hero Characters on Thumbnail */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              Planetas na Capa (escolha de 1 a 3):
            </span>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSunburst}
                  onChange={(e) => setShowSunburst(e.target.checked)}
                  className="accent-blue-600"
                />
                <span>Raios de Destaque</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStars}
                  onChange={(e) => setShowStars(e.target.checked)}
                  className="accent-blue-600"
                />
                <span>Estrelinhas</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CHARACTERS.map((ch) => {
              const active = heroIds.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => toggleHero(ch.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    active
                      ? 'bg-amber-400 border-slate-900 text-slate-950 font-bold'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  {ch.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right: YouTube Kids SEO Generator */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Otimizador de SEO — YouTube Kids
            </h2>
            <p className="text-xs text-slate-500">
              Título, descrição com capítulos e tags baseados no seu roteiro.
            </p>
          </div>
          <button
            type="button"
            onClick={syncSeoFromStoryboard}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar do Roteiro</span>
          </button>
        </div>

        {/* Title Suggestions + Editor */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label
              htmlFor="seo-title"
              className="text-xs font-bold text-slate-700"
            >
              Título do Vídeo
            </label>
            <div className="flex items-center gap-2">
              <span
                className={`font-mono-num text-xs font-bold ${
                  seoTitle.length > 70 ? 'text-amber-600' : 'text-emerald-600'
                }`}
              >
                {seoTitle.length}/100
              </span>
              <button
                type="button"
                onClick={() => copyText('title', seoTitle)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {copiedField === 'title' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <input
            id="seo-title"
            type="text"
            maxLength={100}
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900"
          />
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-500" />
              Sugestões prontas (clique para usar):
            </span>
            {titleSuggestions.map((sug, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSeoTitle(sug.slice(0, 100))}
                className="block w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-slate-700 border border-slate-200 truncate cursor-pointer"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        {/* Description with Auto Chapters */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label
              htmlFor="seo-desc"
              className="text-xs font-bold text-slate-700"
            >
              Descrição + Capítulos Automáticos
            </label>
            <button
              type="button"
              onClick={() => copyText('desc', seoDescription)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {copiedField === 'desc' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
          <textarea
            id="seo-desc"
            rows={7}
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 leading-relaxed font-mono-num"
          />
        </div>

        {/* Tags */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label
              htmlFor="seo-tags"
              className="text-xs font-bold text-slate-700"
            >
              Tags / Palavras-chave
            </label>
            <div className="flex items-center gap-2">
              <span
                className={`font-mono-num text-xs font-bold ${
                  seoTags.length > 500 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {seoTags.length}/500
              </span>
              <button
                type="button"
                onClick={() => copyText('tags', seoTags)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {copiedField === 'tags' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <textarea
            id="seo-tags"
            rows={3}
            value={seoTags}
            onChange={(e) => setSeoTags(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800"
          />
        </div>

        {/* Real Verifiable YouTube Kids Checklist */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="text-xs font-bold text-slate-800">
            Checklist para Publicação
          </div>
          <ul className="space-y-1.5 text-xs">
            <li className="flex items-center gap-2">
              <span
                className={`font-bold ${
                  titleIdeal ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {titleIdeal ? '✓' : '•'}
              </span>
              <span className="text-slate-700">
                Título curto e claro (ideal até 70 caracteres para celular)
              </span>
            </li>
            <li className="flex items-center gap-2">
              <span
                className={`font-bold ${
                  hasChapters ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {hasChapters ? '✓' : '•'}
              </span>
              <span className="text-slate-700">
                Capítulos automáticos na descrição (00:00)
              </span>
            </li>
            <li className="flex items-center gap-2">
              <span
                className={`font-bold ${
                  tagsIdeal ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {tagsIdeal ? '✓' : '!'}
              </span>
              <span className="text-slate-700">
                Tags dentro do limite de 500 caracteres do YouTube
              </span>
            </li>
            <li className="flex items-center gap-2">
              <span
                className={`font-bold ${
                  durationIdeal ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {durationIdeal ? '✓' : '!'}
              </span>
              <span className="text-slate-700">
                Duração do roteiro até 5 minutos ({formatTimestamp(totalSec)})
              </span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
};
