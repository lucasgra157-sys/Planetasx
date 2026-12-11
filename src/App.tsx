import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AspectRatioMode,
  MusicTrackId,
  ScenarioId,
  StageMode,
  StyleId,
  VideoScene,
} from './types/studio';
import { CHARACTERS } from './data/characters';
import { STORYBOARD_PRESETS } from './data/presets';
import { makeTex } from './engine/textures';
import { audioEngine } from './engine/audio';
import { CanvasVideoRecorder, RecordedVideoResult } from './engine/recorder';
import { StudioHeader, WorkspaceTab } from './components/StudioHeader';
import { StageCanvas, StageCanvasHandle } from './components/StageCanvas';
import { ControlsDeck, DirectorSidebar } from './components/ControlsDeck';
import { MasterAudioInfo, TimelinePanel } from './components/TimelinePanel';
import { RecordingPreviewModal } from './components/RecordingPreviewModal';
import { SeoThumbnailPanel } from './components/SeoThumbnailPanel';

const STORAGE_KEY = 'amigos-planetas-studio-v1';

interface SavedPrefs {
  characterIdx?: number;
  partnerIdx?: number;
  stageMode?: StageMode;
  scenario?: ScenarioId;
  styleId?: StyleId;
  aspectRatio?: AspectRatioMode;
  musicTrack?: MusicTrackId;
}

function loadPrefs(): SavedPrefs {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as SavedPrefs;
  } catch {
    return {};
  }
}

export default function App() {
  const initial = loadPrefs();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [characterIdx, setCharacterIdx] = useState<number>(
    typeof initial.characterIdx === 'number' && CHARACTERS[initial.characterIdx]
      ? initial.characterIdx
      : 0
  );
  const [partnerIdx, setPartnerIdx] = useState<number>(
    typeof initial.partnerIdx === 'number' && CHARACTERS[initial.partnerIdx]
      ? initial.partnerIdx
      : 11 // Estrelinha Lumi
  );
  const [groupIndices, setGroupIndices] = useState<number[]>([0, 3, 11, 12]);
  const [stageMode, setStageMode] = useState<StageMode>(initial.stageMode || 'solo');
  const [scenario, setScenario] = useState<ScenarioId>(initial.scenario || 'space');
  const [styleId, setStyleId] = useState<StyleId>(initial.styleId || 'crayon');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>(
    initial.aspectRatio || '16:9'
  );
  const [rotationSpeed, setRotationSpeed] = useState<number>(1);
  const [cameraZoom, setCameraZoom] = useState<number>(1);
  const [paused, setPaused] = useState<boolean>(false);

  const [musicTrack, setMusicTrack] = useState<MusicTrackId>(
    initial.musicTrack || 'space_joy'
  );
  const [muted, setMuted] = useState<boolean>(false);
  const [subtitle, setSubtitle] = useState<string>(CHARACTERS[0].hi);
  const [showSubtitle, setShowSubtitle] = useState<boolean>(true);
  const [customNames, setCustomNames] = useState<Record<string, string>>({});

  const [pendingTexturesCount, setPendingTexturesCount] = useState<number>(0);
  const [textureTick, setTextureTick] = useState<number>(0);

  // Storyboard state
  const [scenes, setScenes] = useState<VideoScene[]>(STORYBOARD_PRESETS[0].scenes);
  const [activeSceneIndex, setActiveSceneIndex] = useState<number | null>(null);
  const [isPlayingStoryboard, setIsPlayingStoryboard] = useState<boolean>(false);
  const [masterAudio, setMasterAudio] = useState<MasterAudioInfo | null>(null);
  const [ttsPreview, setTtsPreview] = useState<boolean>(false);

  // Recording state
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [recordedResult, setRecordedResult] = useState<RecordedVideoResult | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stageRef = useRef<StageCanvasHandle | null>(null);
  const recorderRef = useRef<CanvasVideoRecorder>(new CanvasVideoRecorder());
  const timerIntervalRef = useRef<number | null>(null);
  const storyboardTimersRef = useRef<number[]>([]);
  const countdownTimerRef = useRef<number | null>(null);

  const currentCharacter = CHARACTERS[characterIdx];
  const displayCharacterName =
    customNames[currentCharacter.id] ?? currentCharacter.name;

  // Save preferences
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          characterIdx,
          partnerIdx,
          stageMode,
          scenario,
          styleId,
          aspectRatio,
          musicTrack,
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [characterIdx, partnerIdx, stageMode, scenario, styleId, aspectRatio, musicTrack]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioEngine.stopMusic();
      audioEngine.stopAllVoiceClips();
      audioEngine.stopSpeechPreview();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (countdownTimerRef.current) clearTimeout(countdownTimerRef.current);
      storyboardTimersRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        const next = (characterIdx + 1) % CHARACTERS.length;
        setCharacterIdx(next);
        setSubtitle(CHARACTERS[next].hi);
        stageRef.current?.triggerAction('wave');
      } else if (e.key === 'ArrowLeft') {
        const prev = (characterIdx + CHARACTERS.length - 1) % CHARACTERS.length;
        setCharacterIdx(prev);
        setSubtitle(CHARACTERS[prev].hi);
        stageRef.current?.triggerAction('wave');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [characterIdx]);

  const handleTextureUpdated = useCallback(() => {
    setTextureTick((t) => t + 1);
  }, []);

  const handleSelectCharacter = (idx: number) => {
    setCharacterIdx(idx);
    setSubtitle(CHARACTERS[idx].hi);
    stageRef.current?.triggerAction('wave');
  };

  const handleRandomize = () => {
    let idx = characterIdx;
    while (idx === characterIdx) {
      idx = Math.floor(Math.random() * CHARACTERS.length);
    }
    handleSelectCharacter(idx);
  };

  const applySceneToStage = useCallback((scene: VideoScene) => {
    const chIdx = CHARACTERS.findIndex((c) => c.id === scene.characterId);
    if (chIdx >= 0) setCharacterIdx(chIdx);
    if (scene.partnerId) {
      const pIdx = CHARACTERS.findIndex((c) => c.id === scene.partnerId);
      if (pIdx >= 0) setPartnerIdx(pIdx);
    }
    if (scene.characterIds && scene.characterIds.length > 0) {
      const idxs = scene.characterIds
        .map((id) => CHARACTERS.findIndex((c) => c.id === id))
        .filter((i) => i >= 0);
      if (idxs.length > 0) setGroupIndices(idxs);
    }
    setStageMode(scene.stageMode);
    setScenario(scene.scenario);
    setStyleId(scene.style);
    setCameraZoom(scene.cameraZoom);
    setSubtitle(scene.subtitle);
    setShowSubtitle(Boolean(scene.subtitle.trim()));

    // Trigger animations on next frame after state applies
    window.setTimeout(() => {
      stageRef.current?.triggerAction(scene.action, scene.subtitle);
      if (scene.triggerComet) stageRef.current?.triggerComet();
      if (scene.triggerConfetti) stageRef.current?.triggerConfetti();
    }, 60);
  }, []);

  const clearStoryboardTimers = () => {
    storyboardTimersRef.current.forEach((id) => clearTimeout(id));
    storyboardTimersRef.current = [];
  };

  const stopRecordingFlow = useCallback(async () => {
    clearStoryboardTimers();
    setIsPlayingStoryboard(false);
    setActiveSceneIndex(null);

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    audioEngine.stopMusic();
    audioEngine.stopAllVoiceClips();
    audioEngine.stopSpeechPreview();

    try {
      const result = await recorderRef.current.stop();
      setIsRecording(false);
      setRecordingSeconds(0);
      setRecordedResult(result);
    } catch {
      setIsRecording(false);
      setRecordingSeconds(0);
      setErrorMsg('Não foi possível finalizar a gravação de vídeo neste navegador.');
    }
  }, []);

  const startRecordingNow = useCallback(() => {
    const canvas = stageRef.current?.getCanvas();
    if (!canvas) {
      setErrorMsg('Palco de vídeo não encontrado.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Seu navegador não suporta gravação de vídeo (MediaRecorder).');
      return;
    }
    setErrorMsg(null);
    setPaused(false);

    const audioStream = audioEngine.getRecordingAudioStream();
    audioEngine.setMuted(muted);
    if (musicTrack !== 'none') {
      audioEngine.startMusic(musicTrack);
    }

    try {
      recorderRef.current.start(canvas, audioStream, 30);
      setIsRecording(true);
      setRecordingSeconds(0);
      const startedAt = Date.now();
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
    } catch {
      audioEngine.stopMusic();
      setErrorMsg('Erro ao iniciar a gravação de vídeo.');
    }
  }, [musicTrack, muted]);

  const handleToggleRecord = () => {
    if (isRecording) {
      stopRecordingFlow();
      return;
    }
    if (countdown !== null) return;

    // 3-2-1 countdown before live recording
    let count = 3;
    setCountdown(count);
    const tick = () => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        countdownTimerRef.current = window.setTimeout(tick, 800);
      } else {
        setCountdown(null);
        startRecordingNow();
      }
    };
    countdownTimerRef.current = window.setTimeout(tick, 800);
  };

  const prewarmStoryboardTextures = (targetScenes: VideoScene[]) => {
    for (const sc of targetScenes) {
      if (sc.stageMode === 'gallery') {
        CHARACTERS.forEach((c) => makeTex(c, sc.style));
      } else {
        const c1 = CHARACTERS.find((c) => c.id === sc.characterId);
        if (c1) makeTex(c1, sc.style);
        if (sc.partnerId) {
          const c2 = CHARACTERS.find((c) => c.id === sc.partnerId);
          if (c2) makeTex(c2, sc.style);
        }
        if (sc.characterIds) {
          sc.characterIds.forEach((cid) => {
            const cm = CHARACTERS.find((c) => c.id === cid);
            if (cm) makeTex(cm, sc.style);
          });
        }
      }
    }
  };

  const runStoryboard = (recordAfterStart: boolean) => {
    if (scenes.length === 0) return;
    clearStoryboardTimers();
    audioEngine.stopAllVoiceClips();
    audioEngine.stopSpeechPreview();
    setPaused(false);
    setErrorMsg(null);

    // Pre-compile all scene textures so playback & recording are silky smooth
    prewarmStoryboardTextures(scenes);

    if (recordAfterStart) {
      startRecordingNow();
    } else {
      audioEngine.setMuted(muted);
      if (musicTrack !== 'none') audioEngine.startMusic(musicTrack);
    }

    if (masterAudio) {
      audioEngine.playClip1x(masterAudio.id);
    }

    setIsPlayingStoryboard(true);
    let offsetMs = 0;

    scenes.forEach((scene, idx) => {
      const tId = window.setTimeout(() => {
        setActiveSceneIndex(idx);
        applySceneToStage(scene);
        if (scene.audioClipId) {
          audioEngine.playClip1x(scene.audioClipId);
        } else if (ttsPreview && !recordAfterStart && !masterAudio) {
          audioEngine.speakPreview1x(scene.subtitle);
        }
      }, offsetMs);
      storyboardTimersRef.current.push(tId);
      offsetMs += scene.durationSec * 1000;
    });

    const endId = window.setTimeout(() => {
      if (recordAfterStart) {
        stopRecordingFlow();
      } else {
        setIsPlayingStoryboard(false);
        setActiveSceneIndex(null);
        audioEngine.stopMusic();
        audioEngine.stopAllVoiceClips();
        audioEngine.stopSpeechPreview();
      }
    }, offsetMs);
    storyboardTimersRef.current.push(endId);
  };

  const handleStopStoryboard = () => {
    if (isRecording) {
      stopRecordingFlow();
    } else {
      clearStoryboardTimers();
      setIsPlayingStoryboard(false);
      setActiveSceneIndex(null);
      audioEngine.stopMusic();
      audioEngine.stopAllVoiceClips();
      audioEngine.stopSpeechPreview();
    }
  };

  const handleLoadPreset = (presetId: string) => {
    const found = STORYBOARD_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setScenes(found.scenes);
    setMusicTrack(found.music);
    applySceneToStage(found.scenes[0]);
  };

  const handleMusicTrackChange = (track: MusicTrackId) => {
    setMusicTrack(track);
    if (isRecording || isPlayingStoryboard) {
      audioEngine.startMusic(track);
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f8fc] text-slate-900">
      <StudioHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isRecording={isRecording}
        isPlayingStoryboard={isPlayingStoryboard}
        countdown={countdown}
        recordingSeconds={recordingSeconds}
        onToggleRecord={handleToggleRecord}
      />

      {errorMsg && (
        <div className="max-w-[1360px] w-full mx-auto px-6 pt-4">
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm font-semibold flex items-center justify-between gap-4">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs underline cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {activeTab === 'seo' ? (
          <SeoThumbnailPanel
            scenes={scenes}
            defaultScenario={scenario}
            defaultStyle={styleId}
            defaultCharacterId={currentCharacter.id}
          />
        ) : (
          <>
            {/* Main Split: Dominant Stage Canvas + Director / Activity Sheet Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
              <StageCanvas
                ref={stageRef}
                characterIdx={characterIdx}
                partnerIdx={partnerIdx}
                groupIndices={groupIndices}
                stageMode={stageMode}
                scenario={scenario}
                styleId={styleId}
                aspectRatio={aspectRatio}
                rotationSpeed={rotationSpeed}
                cameraZoom={cameraZoom}
                paused={paused}
                subtitle={subtitle}
                showSubtitle={showSubtitle}
                countdown={countdown}
                pendingTexturesCount={pendingTexturesCount}
                onPendingTexturesChange={setPendingTexturesCount}
                onSelectCharacter={handleSelectCharacter}
                onStageModeChange={setStageMode}
                onAspectRatioChange={setAspectRatio}
                onTogglePause={() => setPaused((p) => !p)}
                onTextureUpdated={handleTextureUpdated}
              />

              <DirectorSidebar
                character={currentCharacter}
                customName={displayCharacterName}
                onCustomNameChange={(val) =>
                  setCustomNames((prev) => ({
                    ...prev,
                    [currentCharacter.id]: val,
                  }))
                }
                musicTrack={musicTrack}
                onMusicTrackChange={handleMusicTrackChange}
                muted={muted}
                onToggleMute={handleToggleMute}
                subtitle={subtitle}
                onSubtitleChange={setSubtitle}
                showSubtitle={showSubtitle}
                onToggleSubtitle={() => setShowSubtitle((v) => !v)}
                cameraZoom={cameraZoom}
                onCameraZoomChange={setCameraZoom}
                rotationSpeed={rotationSpeed}
                onRotationSpeedChange={setRotationSpeed}
                mode={activeTab === 'sheet' ? 'sheet' : 'director'}
              />
            </div>

            {/* Lower Workspace: Storyboard Sequencer OR Studio Controls Deck */}
            {activeTab === 'storyboard' ? (
              <TimelinePanel
                scenes={scenes}
                activeSceneIndex={activeSceneIndex}
                isPlaying={isPlayingStoryboard}
                isRecording={isRecording}
                masterAudio={masterAudio}
                ttsPreview={ttsPreview}
                onChangeMasterAudio={setMasterAudio}
                onToggleTtsPreview={() => setTtsPreview((v) => !v)}
                onChangeScenes={setScenes}
                onLoadPreset={handleLoadPreset}
                onPreviewStoryboard={() => runStoryboard(false)}
                onStopStoryboard={handleStopStoryboard}
                onRecordStoryboard={() => runStoryboard(true)}
                onJumpToScene={(idx) => applySceneToStage(scenes[idx])}
              />
            ) : (
              <ControlsDeck
                characterIdx={characterIdx}
                partnerIdx={partnerIdx}
                groupIndices={groupIndices}
                stageMode={stageMode}
                scenario={scenario}
                styleId={styleId}
                textureTick={textureTick}
                onSelectCharacter={handleSelectCharacter}
                onSelectPartner={setPartnerIdx}
                onChangeGroupIndices={setGroupIndices}
                onRandomize={handleRandomize}
                onSelectScenario={setScenario}
                onSelectStyle={setStyleId}
              />
            )}
          </>
        )}
      </main>

      <RecordingPreviewModal
        result={recordedResult}
        onClose={() => {
          if (recordedResult) URL.revokeObjectURL(recordedResult.url);
          setRecordedResult(null);
        }}
      />
    </div>
  );
}
