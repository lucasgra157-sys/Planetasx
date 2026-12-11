import React, { useEffect, useRef } from 'react';
import {
  CharacterDef,
  CharSimState,
  MusicTrackId,
  ScenarioId,
  StageMode,
  StyleId,
} from '../types/studio';
import { CHARACTERS } from '../data/characters';
import { SCENARIO_LIST, STYLE_LIST } from '../data/presets';
import { TAU } from '../engine/noise';
import { peekTexture, renderSphere, STYLE_CONFIGS } from '../engine/textures';
import { drawFace } from '../engine/characterRenderer';
import { Volume2, VolumeX, Shuffle } from 'lucide-react';

interface CharacterThumbProps {
  character: CharacterDef;
  styleId: StyleId;
  tick: number;
}

const CharacterThumb: React.FC<CharacterThumbProps> = ({ character, styleId, tick }) => {
  const cvRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const tex = peekTexture(character, styleId) || peekTexture(character, 'real');
    if (!tex) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    const s = 56;
    if (cv.width !== s * d) {
      cv.width = cv.height = s * d;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.beginPath();
    ctx.arc(28, 28, 23, 0, TAU);
    ctx.clip();
    ctx.drawImage(renderSphere(64, character, tex, 0.1, STYLE_CONFIGS.real), 5, 5, 46, 46);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(28, 28, 23, 0, TAU);
    ctx.strokeStyle = '#1e1b2e';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const thumbSim: CharSimState = {
      phase: 0,
      rot: 0,
      extra: 0,
      blink: 0,
      blinkAt: 99,
      jy: 0,
      vy: 0,
      sq: 0,
      sqv: 0,
      wave: 0,
      waveT: 0,
      talk: 0,
      talkT: 0,
      lookX: 0,
      lookY: 0.15,
      lean: 0,
      idle: 1,
      hop: 99,
      danceT: 0,
      flipT: 0,
      flipAngle: 0,
      spinTurboT: 0,
      giggleT: 0,
      partyT: 0,
      thumb: true,
    };
    ctx.save();
    ctx.translate(28, 28);
    drawFace(ctx, character, thumbSim, 23, 0, 0);
    ctx.restore();
  }, [character, styleId, tick]);

  return <canvas ref={cvRef} className="w-14 h-14 shrink-0" />;
};

interface ControlsDeckProps {
  characterIdx: number;
  partnerIdx: number;
  groupIndices: number[];
  stageMode: StageMode;
  scenario: ScenarioId;
  styleId: StyleId;
  textureTick: number;
  onSelectCharacter: (idx: number) => void;
  onSelectPartner: (idx: number) => void;
  onChangeGroupIndices: (indices: number[]) => void;
  onRandomize: () => void;
  onSelectScenario: (id: ScenarioId) => void;
  onSelectStyle: (id: StyleId) => void;
}

export const ControlsDeck: React.FC<ControlsDeckProps> = ({
  characterIdx,
  partnerIdx,
  groupIndices,
  stageMode,
  scenario,
  styleId,
  textureTick,
  onSelectCharacter,
  onSelectPartner,
  onChangeGroupIndices,
  onRandomize,
  onSelectScenario,
  onSelectStyle,
}) => {
  const toggleGroupMember = (idx: number) => {
    const exists = groupIndices.includes(idx);
    if (exists) {
      if (groupIndices.length <= 2) return; // keep at least 2 in multi mode
      onChangeGroupIndices(groupIndices.filter((i) => i !== idx));
    } else {
      if (groupIndices.length >= 10) return;
      onChangeGroupIndices([...groupIndices, idx]);
    }
  };
  return (
    <div className="space-y-6">
      {/* Scenarios Selector */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h3 className="font-display text-base font-bold text-slate-900">
            Cenários Animados
          </h3>
          <span className="text-xs text-slate-500">6 fundos interativos</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {SCENARIO_LIST.map((sc) => {
            const active = scenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScenario(sc.id)}
                className={`group text-left rounded-xl border-2 p-2 transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className="h-10 w-full rounded-lg mb-2 border border-slate-900/10"
                  style={{ background: sc.previewBg }}
                />
                <div className="text-xs font-bold text-slate-800 truncate">
                  {sc.label}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Vibrant Textures Selector */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h3 className="font-display text-base font-bold text-slate-900">
            Texturas Vibrantes
          </h3>
          <span className="text-xs text-slate-500">
            12 estilos procedurais (inclui 5 novos vibrantes)
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {STYLE_LIST.map((st) => {
            const active = styleId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStyle(st.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full border border-black/20 shrink-0"
                  style={{ background: st.swatchBg }}
                />
                <span className="text-xs font-bold truncate">{st.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Characters Selector */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              {stageMode === 'multi'
                ? 'Escolha Vários Planetas para o Palco (2 a 10)'
                : 'Personagens Amigáveis'}
            </h3>
            <p className="text-xs text-slate-500">
              {stageMode === 'multi'
                ? 'Clique nos personagens abaixo para adicionar ou remover do palco em grupo'
                : '16 amigos incluindo Estrelinha Lumi, Cometa Cacau, Nuvem Fofa, Planeta Zip e Pipoca'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stageMode === 'multi' && (
              <>
                <button
                  type="button"
                  onClick={() => onChangeGroupIndices([0, 3, 4, 5, 6, 7, 8, 9])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  8 Planetas
                </button>
                <button
                  type="button"
                  onClick={() => onChangeGroupIndices([11, 12, 13, 14, 15])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  5 Novos Amigos
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onRandomize}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Sortear Amigo</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
          {CHARACTERS.map((ch, idx) => {
            const isMain = stageMode !== 'multi' && idx === characterIdx;
            const isPartner = stageMode === 'duo' && idx === partnerIdx;
            const groupPos = stageMode === 'multi' ? groupIndices.indexOf(idx) : -1;
            const inGroup = groupPos >= 0;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() =>
                  stageMode === 'multi' ? toggleGroupMember(idx) : onSelectCharacter(idx)
                }
                className={`relative flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition-all cursor-pointer ${
                  inGroup
                    ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                    : isMain
                    ? 'border-amber-500 bg-amber-50 shadow-xs'
                    : isPartner
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {inGroup && (
                  <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-blue-600 text-white font-mono-num text-[10px] font-bold flex items-center justify-center">
                    {groupPos + 1}
                  </span>
                )}
                <CharacterThumb character={ch} styleId={styleId} tick={textureTick} />
                <span className="text-xs font-bold text-slate-800 truncate w-full text-center">
                  {ch.name}
                </span>
              </button>
            );
          })}
        </div>

        {stageMode === 'duo' && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <label
              htmlFor="partner-select"
              className="text-xs font-bold text-slate-700"
            >
              Segundo amigo (Dupla):
            </label>
            <select
              id="partner-select"
              value={partnerIdx}
              onChange={(e) => onSelectPartner(Number(e.target.value))}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              {CHARACTERS.map((ch, i) => (
                <option key={ch.id} value={i}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>
    </div>
  );
};

interface DirectorSidebarProps {
  character: CharacterDef;
  customName: string;
  onCustomNameChange: (v: string) => void;
  musicTrack: MusicTrackId;
  onMusicTrackChange: (track: MusicTrackId) => void;
  muted: boolean;
  onToggleMute: () => void;
  subtitle: string;
  onSubtitleChange: (s: string) => void;
  showSubtitle: boolean;
  onToggleSubtitle: () => void;
  cameraZoom: number;
  onCameraZoomChange: (z: number) => void;
  rotationSpeed: number;
  onRotationSpeedChange: (spd: number) => void;
  mode: 'director' | 'sheet';
}

export const DirectorSidebar: React.FC<DirectorSidebarProps> = ({
  character,
  customName,
  onCustomNameChange,
  musicTrack,
  onMusicTrackChange,
  muted,
  onToggleMute,
  subtitle,
  onSubtitleChange,
  showSubtitle,
  onToggleSubtitle,
  cameraZoom,
  onCameraZoomChange,
  rotationSpeed,
  onRotationSpeedChange,
  mode,
}) => {
  if (mode === 'sheet') {
    const kinds: Array<{ k: CharacterDef['kind']; label: string }> = [
      { k: 'planeta', label: 'Planeta' },
      { k: 'estrela', label: 'Estrela' },
      { k: 'lua', label: 'Lua' },
      { k: 'anao', label: 'Planeta anão' },
      { k: 'amigo', label: 'Amigo espacial' },
    ];
    return (
      <aside className="bg-white rounded-2xl border-2 border-slate-900 p-5 shadow-sm space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 text-center">
          Conheça meu Planeta Amigo
        </h2>

        <div className="border border-dashed border-slate-300 rounded-xl p-3">
          <label
            htmlFor="sheet-name"
            className="block font-display text-xs font-semibold text-slate-600 mb-1"
          >
            Meu Amigo se chama:
          </label>
          <input
            id="sheet-name"
            type="text"
            maxLength={24}
            value={customName}
            onChange={(e) => onCustomNameChange(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-display text-base font-bold text-slate-900"
          />
        </div>

        <div className="border border-dashed border-slate-300 rounded-xl p-3">
          <span className="block font-display text-xs font-semibold text-slate-600 mb-2">
            Ele é um(a)…
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {kinds.map((item) => {
              const active = character.kind === item.k;
              return (
                <div
                  key={item.k}
                  className="flex items-center gap-2 text-xs font-bold text-slate-800"
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full border-2 border-slate-900 inline-block ${
                      active ? 'bg-pink-400' : 'bg-white'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border border-dashed border-slate-300 rounded-xl p-3">
          <span className="block font-display text-xs font-semibold text-slate-600 mb-1">
            Gosta muito de…
          </span>
          <p className="text-sm font-bold text-slate-800">{character.likes}</p>
        </div>

        <div className="border border-dashed border-slate-300 rounded-xl p-3">
          <span className="block font-display text-xs font-semibold text-slate-600 mb-2">
            3 curiosidades para o vídeo
          </span>
          <ol className="space-y-2">
            {character.facts.map((fact, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-xs font-semibold text-slate-700"
              >
                <span className="w-5 h-5 rounded-full bg-amber-300 border border-slate-900 font-display text-xs font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span>{fact}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    );
  }

  return (
    <aside className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">
          Controles de Gravação
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Ajuste trilha sonora, legenda e câmera para o vídeo.
        </p>
      </div>

      {/* Music & Audio */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <label
            htmlFor="music-select"
            className="text-xs font-bold text-slate-700"
          >
            Trilha Sonora Infantil
          </label>
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {muted ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                <span>Sem som</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Som ativo</span>
              </>
            )}
          </button>
        </div>
        <select
          id="music-select"
          value={musicTrack}
          onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800"
        >
          <option value="space_joy">Alegria Espacial (Animada)</option>
          <option value="star_dance">Ciranda Estelar (Dançante)</option>
          <option value="neon_party">Festa Colorida (Rápida)</option>
          <option value="none">Apenas Efeitos Sonoros</option>
        </select>
      </div>

      {/* On-Video Subtitles */}
      <div className="space-y-2 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <label
            htmlFor="subtitle-input"
            className="text-xs font-bold text-slate-700"
          >
            Legenda no Vídeo
          </label>
          <button
            type="button"
            onClick={onToggleSubtitle}
            className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border cursor-pointer ${
              showSubtitle
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-300 text-slate-600'
            }`}
          >
            {showSubtitle ? 'Visível' : 'Oculta'}
          </button>
        </div>
        <textarea
          id="subtitle-input"
          rows={2}
          maxLength={90}
          value={subtitle}
          onChange={(e) => onSubtitleChange(e.target.value)}
          placeholder="Ex: Olá amiguinhos! Vamos contar estrelas?"
          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-800 resize-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {character.facts.slice(0, 2).map((fact, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSubtitleChange(fact)}
              className="text-xs px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold truncate max-w-full cursor-pointer"
              title={fact}
            >
              Usar curiosidade {idx + 1}
            </button>
          ))}
        </div>
      </div>

      {/* Camera & Spin Sliders */}
      <div className="space-y-3 pt-3 border-t border-slate-100">
        <div>
          <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
            <label htmlFor="zoom-range">Zoom da Câmera</label>
            <span className="font-mono-num">{cameraZoom.toFixed(2)}x</span>
          </div>
          <input
            id="zoom-range"
            type="range"
            min={0.85}
            max={1.35}
            step={0.05}
            value={cameraZoom}
            onChange={(e) => onCameraZoomChange(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
            <label htmlFor="speed-range">Velocidade de Rotação</label>
            <span className="font-mono-num">{rotationSpeed.toFixed(1)}x</span>
          </div>
          <input
            id="speed-range"
            type="range"
            min={0}
            max={3}
            step={0.1}
            value={rotationSpeed}
            onChange={(e) => onRotationSpeedChange(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>
      </div>

      {/* Quick Friend Fact Box */}
      <div className="pt-3 border-t border-slate-100">
        <div className="text-xs font-bold text-slate-700 mb-1">
          Curiosidade rápida — {character.name}
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {character.facts[0]}
        </p>
      </div>
    </aside>
  );
};
