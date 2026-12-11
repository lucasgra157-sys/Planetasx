import { MusicTrackId } from '../types/studio';

const TRACK_NOTES: Record<Exclude<MusicTrackId, 'none'>, { bpm: number; melody: number[]; bass: number[] }> = {
  space_joy: {
    bpm: 132,
    melody: [523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 1046.5, 880, 783.99, 659.25],
    bass: [261.63, 261.63, 196.0, 196.0, 220.0, 220.0, 196.0, 196.0],
  },
  star_dance: {
    bpm: 140,
    melody: [587.33, 739.99, 880, 739.99, 987.77, 880, 739.99, 659.25, 587.33, 659.25, 739.99, 880, 1174.66, 987.77, 880, 739.99],
    bass: [293.66, 220.0, 246.94, 196.0, 293.66, 220.0, 246.94, 220.0],
  },
  neon_party: {
    bpm: 148,
    melody: [523.25, 523.25, 783.99, 659.25, 587.33, 659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25, 783.99, 659.25, 587.33, 523.25],
    bass: [130.81, 130.81, 196.0, 196.0, 174.61, 174.61, 196.0, 196.0],
  },
};

export interface LoadedAudioClip {
  id: string;
  name: string;
  buffer: AudioBuffer;
  durationSec: number;
}

/**
 * Estimates natural 1.0x Portuguese narration duration in seconds for kids content:
 * ~11.5 characters/sec (calm clear kids voice) + breathing/animation margin.
 */
export function estimateSpeechDuration1x(
  text: string,
  minSec = 8,
  breathingSec = 2.5
): number {
  const clean = text.trim();
  if (!clean) return minSec;
  const charSec = clean.length / 11.5;
  const wordCount = clean.split(/\s+/).length;
  const wordSec = wordCount / 2.0;
  const speech = Math.max(charSec, wordSec);
  return Math.max(minSec, Math.min(60, Math.ceil(speech + breathingSec)));
}

class KidsAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private destNode: MediaStreamAudioDestinationNode | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private currentTrack: MusicTrackId = 'space_joy';
  private isMusicPlaying = false;
  private muted = false;

  private clips = new Map<string, LoadedAudioClip>();
  private activeVoiceSources = new Set<AudioBufferSourceNode>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.7;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.55;

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.0;

      this.destNode = this.ctx.createMediaStreamDestination();
      this.musicGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.destNode);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getRecordingAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.destNode ? this.destNode.stream : null;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
    }
  }

  public async decodeAudioFile(file: File): Promise<LoadedAudioClip> {
    const ctx = this.ensureContext();
    if (!ctx) throw new Error('AudioContext indisponível');
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const id = 'clip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const clip: LoadedAudioClip = {
      id,
      name: file.name,
      buffer: audioBuffer,
      durationSec: Math.max(2, Math.ceil(audioBuffer.duration)),
    };
    this.clips.set(id, clip);
    return clip;
  }

  public getClip(id: string): LoadedAudioClip | undefined {
    return this.clips.get(id);
  }

  public removeClip(id: string) {
    this.clips.delete(id);
  }

  /**
   * Plays an uploaded audio clip at exact 1.0x speed, routed into both speakers
   * and the MediaRecorder audio stream, while ducking background music softly.
   */
  public playClip1x(id: string) {
    const clip = this.clips.get(id);
    const ctx = this.ensureContext();
    if (!clip || !ctx || !this.voiceGain) return;

    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    src.playbackRate.value = 1.0;
    src.connect(this.voiceGain);

    this.activeVoiceSources.add(src);
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0.22, ctx.currentTime, 0.08);
    }

    src.onended = () => {
      this.activeVoiceSources.delete(src);
      if (this.activeVoiceSources.size === 0 && this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.2);
      }
    };

    src.start(0);
  }

  public stopAllVoiceClips() {
    this.activeVoiceSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    this.activeVoiceSources.clear();
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.1);
    }
  }

  public speakPreview1x(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (this.muted || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = 1.0;
      utter.pitch = 1.08;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors
    }
  }

  public stopSpeechPreview() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  public startMusic(track: MusicTrackId) {
    this.stopMusic();
    this.currentTrack = track;
    if (track === 'none') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.isMusicPlaying = true;
    this.stepIdx = 0;
    const cfg = TRACK_NOTES[track];
    const stepMs = (60 / cfg.bpm / 2) * 1000;

    const tick = () => {
      if (!this.isMusicPlaying || this.currentTrack === 'none') return;
      this.playMusicNote(cfg.melody[this.stepIdx % cfg.melody.length], 0.16, 'triangle', 0.22);
      if (this.stepIdx % 2 === 0) {
        const bassFreq = cfg.bass[(this.stepIdx / 2) % cfg.bass.length];
        this.playMusicNote(bassFreq, 0.24, 'sine', 0.18);
      }
      this.stepIdx++;
      this.musicTimer = window.setTimeout(tick, stepMs);
    };

    tick();
  }

  public stopMusic() {
    this.isMusicPlaying = false;
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicNote(freq: number, dur: number, type: OscillatorType, vol: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playBoing() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.28);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playSparkle() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const notes = [659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.musicGain!);
      osc.start(now);
      osc.stop(now + 0.2);
    });
  }

  public playPop() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playWhoosh() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.35);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playGiggle() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const notes = [587.33, 739.99, 880, 739.99, 880, 1174.66];
    notes.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.2, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.musicGain!);
      osc.start(now);
      osc.stop(now + 0.13);
    });
  }
}

export const audioEngine = new KidsAudioEngine();
