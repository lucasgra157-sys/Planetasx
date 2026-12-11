import React, { useRef, useState } from 'react';
import {
  AnimActionId,
  ScenarioId,
  StageMode,
  StyleId,
  VideoScene,
} from '../types/studio';
import { CHARACTERS } from '../data/characters';
import {
  ANIMATION_LIST,
  SCENARIO_LIST,
  STORYBOARD_PRESETS,
  STYLE_LIST,
} from '../data/presets';
import { audioEngine, estimateSpeechDuration1x } from '../engine/audio';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Film,
  Layers,
  Mic,
  Play,
  Plus,
  Trash2,
  Upload,
  Video,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';

const MAX_VIDEO_SECONDS = 300; // 5 minutes

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface MasterAudioInfo {
  id: string;
  name: string;
  durationSec: number;
}

interface TimelinePanelProps {
  scenes: VideoScene[];
  activeSceneIndex: number | null;
  isPlaying: boolean;
  isRecording: boolean;
  masterAudio: MasterAudioInfo | null;
  ttsPreview: boolean;
  onChangeMasterAudio: (audio: MasterAudioInfo | null) => void;
  onToggleTtsPreview: () => void;
  onChangeScenes: (scenes: VideoScene[]) => void;
  onLoadPreset: (presetId: string) => void;
  onPreviewStoryboard: () => void;
  onStopStoryboard: () => void;
  onRecordStoryboard: () => void;
  onJumpToScene: (idx: number) => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  scenes,
  activeSceneIndex,
  isPlaying,
  isRecording,
  masterAudio,
  ttsPreview,
  onChangeMasterAudio,
  onToggleTtsPreview,
  onChangeScenes,
  onLoadPreset,
  onPreviewStoryboard,
  onStopStoryboard,
  onRecordStoryboard,
  onJumpToScene,
}) => {
  const [targetMinutes, setTargetMinutes] = useState<number>(3);
  const [avgTargetSec, setAvgTargetSec] = useState<number>(12);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([
    'terra',
    'sol',
    'lua',
    'saturno',
    'marte',
    'jupiter',
    'estrela',
    'cometa',
  ]);
  const [showBuilder, setShowBuilder] = useState<boolean>(true);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const masterInputRef = useRef<HTMLInputElement | null>(null);

  const totalSec = scenes.reduce((acc, s) => acc + s.durationSec, 0);
  const avgSec = scenes.length > 0 ? Math.round(totalSec / scenes.length) : 0;
  const pct = Math.min(100, Math.round((totalSec / MAX_VIDEO_SECONDS) * 100));
  const overLimit = totalSec > MAX_VIDEO_SECONDS;

  const updateScene = (idx: number, patch: Partial<VideoScene>) => {
    const next = scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChangeScenes(next);
  };

  const toggleSceneMultiChar = (sceneIdx: number, charId: string) => {
    const scene = scenes[sceneIdx];
    const current =
      scene.characterIds && scene.characterIds.length > 0
        ? scene.characterIds
        : [scene.characterId];
    const exists = current.includes(charId);
    if (exists && current.length <= 2) return;
    const nextIds = exists
      ? current.filter((id) => id !== charId)
      : [...current, charId].slice(0, 10);
    updateScene(sceneIdx, { characterIds: nextIds, characterId: nextIds[0] });
  };

  const handleMasterAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAudioErr(null);
    try {
      const clip = await audioEngine.decodeAudioFile(file);
      if (masterAudio) audioEngine.removeClip(masterAudio.id);
      const info: MasterAudioInfo = {
        id: clip.id,
        name: clip.name,
        durationSec: clip.durationSec,
      };
      onChangeMasterAudio(info);
      // Automatically fit scenes proportionally to the 1x audio length (capped at 5 min)
      distributeScenesToDuration(Math.min(MAX_VIDEO_SECONDS, clip.durationSec));
    } catch {
      setAudioErr('Não foi possível ler este arquivo de áudio. Tente MP3, WAV ou OGG.');
    }
  };

  const handleSceneAudioUpload = async (
    sceneIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAudioErr(null);
    try {
      const clip = await audioEngine.decodeAudioFile(file);
      const oldId = scenes[sceneIdx].audioClipId;
      if (oldId) audioEngine.removeClip(oldId);
      updateScene(sceneIdx, {
        audioClipId: clip.id,
        audioClipName: clip.name,
        audioDurationSec: clip.durationSec,
        durationSec: Math.min(60, Math.max(2, clip.durationSec)),
      });
    } catch {
      setAudioErr('Não foi possível carregar o áudio da cena.');
    }
  };

  const distributeScenesToDuration = (targetTotalSec: number) => {
    if (scenes.length === 0) return;
    const clampedTarget = Math.min(MAX_VIDEO_SECONDS, Math.max(scenes.length * 2, targetTotalSec));
    // Weight each scene by its natural 1x text length so longer lines get proportionally more time
    const weights = scenes.map((s) =>
      s.audioDurationSec ? s.audioDurationSec : estimateSpeechDuration1x(s.subtitle, 6, 2)
    );
    const weightSum = weights.reduce((a, b) => a + b, 0) || scenes.length;

    let allocated = 0;
    const next = scenes.map((sc, idx) => {
      if (sc.audioDurationSec) {
        const d = Math.min(60, Math.max(2, sc.audioDurationSec));
        allocated += d;
        return { ...sc, durationSec: d };
      }
      if (idx === scenes.length - 1) {
        const rem = Math.max(3, Math.min(60, clampedTarget - allocated));
        return { ...sc, durationSec: rem };
      }
      const share = Math.max(4, Math.min(60, Math.round((weights[idx] / weightSum) * clampedTarget)));
      allocated += share;
      return { ...sc, durationSec: share };
    });

    onChangeScenes(next);
  };

  const applyAverageToAll = (sec: number) => {
    const clamped = Math.max(2, Math.min(60, sec));
    onChangeScenes(
      scenes.map((sc) => ({
        ...sc,
        durationSec: sc.audioDurationSec ? sc.audioDurationSec : clamped,
      }))
    );
  };

  const fitAllBySpeech1x = () => {
    onChangeScenes(
      scenes.map((sc) => ({
        ...sc,
        durationSec: sc.audioDurationSec
          ? sc.audioDurationSec
          : estimateSpeechDuration1x(sc.subtitle, 8, 2.5),
      }))
    );
  };

  const addScene = () => {
    const last = scenes[scenes.length - 1];
    const remaining = Math.max(2, MAX_VIDEO_SECONDS - totalSec);
    const defaultDur = Math.min(avgTargetSec, remaining);
    const newScene: VideoScene = {
      id: 'sc_' + Date.now(),
      title: `Cena ${scenes.length + 1}`,
      characterId: last ? last.characterId : 'terra',
      stageMode: 'solo',
      scenario: last ? last.scenario : 'space',
      style: last ? last.style : 'rainbow',
      action: 'dance',
      subtitle: 'Que legal! Vamos aprender brincando!',
      durationSec: defaultDur,
      cameraZoom: 1.0,
      transition: 'stars',
    };
    onChangeScenes([...scenes, newScene]);
  };

  const toggleBatchPlanet = (id: string) => {
    setBatchSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const buildAutoEpisode = () => {
    const targetSec = Math.min(MAX_VIDEO_SECONDS, Math.max(30, targetMinutes * 60));
    const chosenChars = CHARACTERS.filter((c) => batchSelectedIds.includes(c.id));
    if (chosenChars.length === 0) return;

    const scenarios: ScenarioId[] = [
      'candy_clouds',
      'space',
      'garden',
      'underwater',
      'room',
      'disco',
    ];
    const styles: StyleId[] = [
      'crayon',
      'rainbow',
      'candy',
      'glitter',
      'popart',
      'tiedye',
      'neon',
      'mosaic',
    ];
    const actions: AnimActionId[] = [
      'wave',
      'dance',
      'jump_flip',
      'turbo_spin',
      'giggle',
      'party',
    ];

    const generated: VideoScene[] = [];
    const introDur = Math.min(14, Math.max(8, Math.round(targetSec * 0.09)));
    const outroDur = Math.min(15, Math.max(10, Math.round(targetSec * 0.1)));
    const middleBudget = Math.max(16, targetSec - introDur - outroDur);

    generated.push({
      id: 'ep_intro_' + Date.now(),
      title: 'Abertura com a Turma',
      characterId: chosenChars[0].id,
      characterIds: chosenChars.slice(0, 8).map((c) => c.id),
      stageMode: chosenChars.length > 1 ? 'multi' : 'solo',
      scenario: 'candy_clouds',
      style: 'crayon',
      action: 'wave',
      subtitle: 'Olá, amiguinhos! Vamos conhecer os planetas e amigos do espaço!',
      durationSec: introDur,
      cameraZoom: 1.0,
      triggerConfetti: true,
      transition: 'stars',
    });

    // Keep calm 1x narration pace (~10–18s per scene instead of rushing 4-5s scenes)
    const maxScenesFit = Math.max(1, Math.floor(middleBudget / Math.max(8, avgTargetSec)));
    const beatsPerPlanet = maxScenesFit >= chosenChars.length * 2 ? 2 : 1;
    const totalMiddleBeats = Math.min(maxScenesFit, chosenChars.length * beatsPerPlanet);
    const beatDur = Math.max(8, Math.min(35, Math.round(middleBudget / totalMiddleBeats)));

    let usedSec = introDur + outroDur;
    let step = 0;

    for (let idx = 0; idx < chosenChars.length; idx++) {
      const ch = chosenChars[idx];
      for (let b = 0; b < beatsPerPlanet; b++) {
        if (usedSec + beatDur > MAX_VIDEO_SECONDS || step >= totalMiddleBeats) break;
        const sc = scenarios[(step + idx) % scenarios.length];
        const st = styles[(step + idx) % styles.length];
        const act = actions[(step + b) % actions.length];
        const sub =
          b === 0
            ? `${ch.name}: ${ch.hi} ${ch.facts[0]}`
            : `Você sabia? ${ch.facts[1]}`;

        const useDuo = b === 1 && chosenChars.length > 1 && step % 3 === 1;
        const partner = chosenChars[(idx + 1) % chosenChars.length];

        generated.push({
          id: `ep_${idx}_${b}_${Date.now()}_${step}`,
          title: b === 0 ? `${ch.name} chegou!` : `Curiosidade: ${ch.name}`,
          characterId: ch.id,
          partnerId: useDuo ? partner.id : undefined,
          stageMode: useDuo ? 'duo' : 'solo',
          scenario: sc,
          style: st,
          action: act,
          subtitle: sub,
          durationSec: beatDur,
          cameraZoom: b === 0 ? 1.05 : 1.0,
          triggerComet: step % 4 === 2,
          triggerConfetti: step % 5 === 4,
          transition: step % 2 === 0 ? 'stars' : 'zoom',
        });
        usedSec += beatDur;
        step++;
      }
    }

    generated.push({
      id: 'ep_outro_' + Date.now(),
      title: 'Festa Final dos Amigos',
      characterId: chosenChars[0].id,
      characterIds: chosenChars.slice(0, 10).map((c) => c.id),
      stageMode: chosenChars.length >= 8 ? 'gallery' : 'multi',
      scenario: 'disco',
      style: 'glitter',
      action: 'party',
      subtitle: 'Muito obrigado por assistir! Deixe seu like e até a próxima aventura!',
      durationSec: outroDur,
      cameraZoom: 1.0,
      triggerConfetti: true,
      triggerComet: true,
      transition: 'confetti',
    });

    onChangeScenes(generated);
    onJumpToScene(0);
  };

  const appendBatchPlanets = () => {
    const chosenChars = CHARACTERS.filter((c) => batchSelectedIds.includes(c.id));
    if (chosenChars.length === 0) return;
    let remaining = Math.max(0, MAX_VIDEO_SECONDS - totalSec);
    if (remaining < 8) return;

    const scenarios: ScenarioId[] = ['space', 'candy_clouds', 'garden', 'underwater', 'room', 'disco'];
    const styles: StyleId[] = ['rainbow', 'candy', 'glitter', 'popart', 'tiedye', 'crayon'];
    const actions: AnimActionId[] = ['dance', 'jump_flip', 'wave', 'turbo_spin', 'giggle', 'party'];

    const appended: VideoScene[] = [];
    chosenChars.forEach((ch, idx) => {
      const sub = `${ch.name}: ${ch.facts[0]}`;
      const idealDur = estimateSpeechDuration1x(sub, avgTargetSec, 2.5);
      if (remaining < 6) return;
      const dur = Math.min(idealDur, remaining);
      appended.push({
        id: `batch_${ch.id}_${Date.now()}_${idx}`,
        title: `Planeta ${ch.name}`,
        characterId: ch.id,
        stageMode: 'solo',
        scenario: scenarios[idx % scenarios.length],
        style: styles[idx % styles.length],
        action: actions[idx % actions.length],
        subtitle: sub,
        durationSec: dur,
        cameraZoom: 1.05,
        triggerComet: idx % 3 === 1,
        transition: 'stars',
      });
      remaining -= dur;
    });

    onChangeScenes([...scenes, ...appended]);
  };

  const moveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= scenes.length) return;
    const next = scenes.slice();
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onChangeScenes(next);
  };

  const removeScene = (idx: number) => {
    if (scenes.length <= 1) return;
    const oldId = scenes[idx].audioClipId;
    if (oldId) audioEngine.removeClip(oldId);
    onChangeScenes(scenes.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-5">
      {/* Top Storyboard Duration Meter & Action Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Roteiro de Vídeo para YouTube Kids (até 5 minutos)
            </h2>
            <p className="text-xs text-slate-500">
              Ajuste o tempo de cada cena no ritmo real do áudio 1x ou envie sua própria narração.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isPlaying ? (
              <button
                type="button"
                onClick={onStopStoryboard}
                className="px-4 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 cursor-pointer"
              >
                Parar Reprodução
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onPreviewStoryboard}
                  disabled={isRecording}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Testar Roteiro</span>
                </button>
                <button
                  type="button"
                  onClick={onRecordStoryboard}
                  disabled={isRecording || overLimit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Gravar Roteiro ({formatMinSec(totalSec)})</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 5-Minute Capacity & Average Scene Duration Meter */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-slate-700">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {scenes.length} cenas · Média:{' '}
                <strong className="font-mono-num text-slate-900">{avgSec}s/cena</strong> (ritmo 1x)
              </span>
            </span>
            <span
              className={`font-mono-num font-bold ${
                overLimit ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {formatMinSec(totalSec)} / 05:00
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                overLimit ? 'bg-rose-600' : 'bg-blue-600'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {overLimit && (
            <p className="text-xs font-semibold text-rose-600">
              O roteiro ultrapassou 5 minutos (05:00). Reduza a duração de algumas cenas para gravar.
            </p>
          )}
        </div>

        {/* 1x Audio Sync & Narration Pacing Bar */}
        <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-blue-600" />
                <span>Adequação de Ritmo ao Áudio 1x</span>
              </h3>
              <p className="text-xs text-slate-600">
                Defina a duração média por cena, ajuste pelo tempo de fala 1x ou sincronize com um arquivo de áudio.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={masterInputRef}
                type="file"
                accept="audio/*"
                onChange={handleMasterAudioUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => masterInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-300 bg-white text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Enviar Áudio Completo (MP3/WAV)</span>
              </button>
            </div>
          </div>

          {audioErr && (
            <p className="text-xs font-semibold text-rose-600">{audioErr}</p>
          )}

          {masterAudio && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-lg bg-white border border-blue-200">
              <div className="text-xs font-semibold text-slate-800">
                Áudio 1x conectado:{' '}
                <strong className="text-blue-700">{masterAudio.name}</strong>{' '}
                <span className="font-mono-num text-slate-500">
                  ({formatMinSec(masterAudio.durationSec)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    distributeScenesToDuration(
                      Math.min(MAX_VIDEO_SECONDS, masterAudio.durationSec)
                    )
                  }
                  className="px-2.5 py-1 rounded-md bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                >
                  Ajustar Cenas ao Áudio 1x
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.removeClip(masterAudio.id);
                    onChangeMasterAudio(null);
                  }}
                  className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="Remover áudio completo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-blue-200/60">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">
                Duração média da cena:
              </span>
              {[8, 10, 12, 15, 20].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setAvgTargetSec(sec)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono-num border cursor-pointer ${
                    avgTargetSec === sec
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {sec}s
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyAverageToAll(avgTargetSec)}
                className="px-3 py-1 rounded-md bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                Aplicar {avgTargetSec}s a Todas
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={fitAllBySpeech1x}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Calcular pelo Texto (1x)</span>
              </button>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ttsPreview}
                  onChange={onToggleTtsPreview}
                  className="accent-blue-600"
                />
                <span>Ouvir Voz 1x ao testar</span>
              </label>
            </div>
          </div>
        </div>

        {/* Multi-Planet Episode Generator (up to 5 min) */}
        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setShowBuilder((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {showBuilder
                  ? 'Ocultar Gerador de Episódio (Vários Planetas · até 5 min)'
                  : 'Abrir Gerador de Episódio (Vários Planetas · até 5 min)'}
              </span>
            </button>
          </div>

          {showBuilder && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-slate-800">
                  1. Escolha os planetas e amigos que vão participar ({batchSelectedIds.length} selecionados):
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBatchSelectedIds(CHARACTERS.map((c) => c.id))}
                    className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Todos (16)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBatchSelectedIds([
                        'mercurio',
                        'venus',
                        'terra',
                        'marte',
                        'jupiter',
                        'saturno',
                        'urano',
                        'netuno',
                      ])
                    }
                    className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    8 Planetas
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CHARACTERS.map((ch) => {
                  const active = batchSelectedIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleBatchPlanet(ch.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {ch.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    2. Duração alvo:
                  </span>
                  {[1, 2, 3, 4, 5].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setTargetMinutes(min)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono-num border cursor-pointer ${
                        targetMinutes === min
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {min} min
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={appendBatchPlanets}
                    disabled={totalSec >= MAX_VIDEO_SECONDS - 6}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    <span>Adicionar ao Roteiro Atual</span>
                  </button>
                  <button
                    type="button"
                    onClick={buildAutoEpisode}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Montar Episódio ({targetMinutes} min)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Preset templates */}
        <div className="pt-2 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-600 mb-2">
            Modelos rápidos (ritmo 1x):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {STORYBOARD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onLoadPreset(preset.id)}
                className="text-left p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Film className="w-3.5 h-3.5 text-blue-600" />
                  <span>{preset.name}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{preset.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scene Cards List */}
      <div className="space-y-3">
        {scenes.map((scene, idx) => {
          const isCurrent = activeSceneIndex === idx;
          const multiIds =
            scene.characterIds && scene.characterIds.length > 0
              ? scene.characterIds
              : [scene.characterId];
          const speechEst = estimateSpeechDuration1x(scene.subtitle, 8, 2.5);
          return (
            <div
              key={scene.id}
              className={`bg-white rounded-2xl border-2 p-4 shadow-sm transition-colors ${
                isCurrent ? 'border-blue-600 bg-blue-50/20' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    Cena {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={scene.title}
                    onChange={(e) => updateScene(idx, { title: e.target.value })}
                    className="font-display text-sm font-bold text-slate-900 border-b border-transparent focus:border-blue-500 outline-none bg-transparent"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onJumpToScene(idx)}
                    className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    Visualizar
                  </button>
                  <button
                    type="button"
                    onClick={() => moveScene(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    aria-label="Mover cena para cima"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveScene(idx, 1)}
                    disabled={idx === scenes.length - 1}
                    className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    aria-label="Mover cena para baixo"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeScene(idx)}
                    disabled={scenes.length <= 1}
                    className="p-1.5 rounded-md text-rose-500 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                    aria-label="Remover cena"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Modo
                  </label>
                  <select
                    value={scene.stageMode}
                    onChange={(e) => {
                      const mode = e.target.value as StageMode;
                      updateScene(idx, {
                        stageMode: mode,
                        characterIds:
                          mode === 'multi' && (!scene.characterIds || scene.characterIds.length < 2)
                            ? [scene.characterId, 'estrela', 'saturno']
                            : scene.characterIds,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="solo">1 Amigo</option>
                    <option value="duo">Dupla</option>
                    <option value="multi">Vários Planetas</option>
                    <option value="gallery">Todos (16)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Personagem Principal
                  </label>
                  <select
                    value={scene.characterId}
                    onChange={(e) =>
                      updateScene(idx, { characterId: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                  >
                    {CHARACTERS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Cenário
                  </label>
                  <select
                    value={scene.scenario}
                    onChange={(e) =>
                      updateScene(idx, { scenario: e.target.value as ScenarioId })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                  >
                    {SCENARIO_LIST.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Textura
                  </label>
                  <select
                    value={scene.style}
                    onChange={(e) =>
                      updateScene(idx, { style: e.target.value as StyleId })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                  >
                    {STYLE_LIST.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Animação
                  </label>
                  <select
                    value={scene.action}
                    onChange={(e) =>
                      updateScene(idx, { action: e.target.value as AnimActionId })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                  >
                    {ANIMATION_LIST.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-500">
                      Duração (seg)
                    </label>
                    <button
                      type="button"
                      onClick={() => updateScene(idx, { durationSec: speechEst })}
                      className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                      title="Ajustar para duração estimada do texto em 1x"
                    >
                      1x ({speechEst}s)
                    </button>
                  </div>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    value={scene.durationSec}
                    onChange={(e) =>
                      updateScene(idx, {
                        durationSec: Math.max(2, Math.min(60, Number(e.target.value) || 8)),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold font-mono-num bg-white"
                  />
                </div>
              </div>

              {scene.stageMode === 'multi' && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-600 mb-1.5">
                    Planetas nesta cena ({multiIds.length} selecionados):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CHARACTERS.map((c) => {
                      const on = multiIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleSceneMultiChar(idx, c.id)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                            on
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[220px]">
                  <input
                    type="text"
                    maxLength={140}
                    value={scene.subtitle}
                    onChange={(e) => updateScene(idx, { subtitle: e.target.value })}
                    placeholder="Legenda / fala da cena para as crianças..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800"
                  />
                </div>

                {/* Per-scene 1x audio upload */}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {scene.audioClipName
                      ? `${scene.audioClipName.slice(0, 14)} (${scene.audioDurationSec}s)`
                      : 'Áudio 1x da Cena'}
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleSceneAudioUpload(idx, e)}
                    className="hidden"
                  />
                </label>

                {scene.audioClipId && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.removeClip(scene.audioClipId!);
                      updateScene(idx, {
                        audioClipId: undefined,
                        audioClipName: undefined,
                        audioDurationSec: undefined,
                      });
                    }}
                    className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Remover áudio
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(scene.triggerComet)}
                    onChange={(e) =>
                      updateScene(idx, { triggerComet: e.target.checked })
                    }
                    className="accent-blue-600"
                  />
                  <span>Cometa</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(scene.triggerConfetti)}
                    onChange={(e) =>
                      updateScene(idx, { triggerConfetti: e.target.checked })
                    }
                    className="accent-blue-600"
                  />
                  <span>Confete</span>
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={addScene}
        disabled={totalSec >= MAX_VIDEO_SECONDS}
        className="w-full py-3 rounded-xl border-2 border-dashed border-slate-300 text-sm font-bold text-slate-600 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50/30 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>Adicionar Nova Cena ao Roteiro</span>
      </button>
    </div>
  );
};
