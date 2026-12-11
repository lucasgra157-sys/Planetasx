export type CharacterKind = 'planeta' | 'estrela' | 'lua' | 'anao' | 'amigo';

export type MoodId =
  | 'grumpy'
  | 'happy'
  | 'shy'
  | 'cool'
  | 'sleepy'
  | 'surprised'
  | 'determined'
  | 'proud'
  | 'excited';

export type AccessoryId =
  | 'none'
  | 'star_crown'
  | 'goggles'
  | 'rainbow_bow'
  | 'antenna'
  | 'party_hat';

export interface RingConfig {
  rot: number;
  ratio: number;
  bands: Array<[number, number, string]>;
}

export interface CharacterDef {
  id: string;
  name: string;
  kind: CharacterKind;
  mood: MoodId;
  seed: number;
  spin: number;
  tilt: number;
  boot: string;
  glove?: string;
  neon: string;
  atm?: string;
  hi: string;
  likes: string;
  facts: [string, string, string];
  ring?: RingConfig;
  rays?: boolean;
  small?: number;
  accessory?: AccessoryId;
  shape?: 'sphere' | 'star' | 'cloud';
}

export type StyleId =
  | 'real'
  | 'crayon'
  | 'aqua'
  | 'pixel'
  | 'neon'
  | 'mosaic'
  | 'dots'
  | 'rainbow'
  | 'glitter'
  | 'popart'
  | 'candy'
  | 'tiedye';

export type ScenarioId =
  | 'room'
  | 'space'
  | 'candy_clouds'
  | 'underwater'
  | 'garden'
  | 'disco';

export type AnimActionId =
  | 'idle'
  | 'dance'
  | 'jump_flip'
  | 'wave'
  | 'turbo_spin'
  | 'party'
  | 'giggle';

export type StageMode = 'solo' | 'duo' | 'multi' | 'gallery';

export type AspectRatioMode = '16:9' | '9:16';

export type MusicTrackId = 'none' | 'space_joy' | 'star_dance' | 'neon_party';

export type TransitionId = 'none' | 'stars' | 'confetti' | 'zoom';

export interface VideoScene {
  id: string;
  title: string;
  characterId: string;
  partnerId?: string;
  characterIds?: string[];
  stageMode: StageMode;
  scenario: ScenarioId;
  style: StyleId;
  action: AnimActionId;
  subtitle: string;
  durationSec: number;
  cameraZoom: number;
  triggerComet?: boolean;
  triggerConfetti?: boolean;
  transition: TransitionId;
  audioClipId?: string;
  audioClipName?: string;
  audioDurationSec?: number;
}

export interface StoryboardPreset {
  id: string;
  name: string;
  description: string;
  music: MusicTrackId;
  scenes: VideoScene[];
}

export interface CharSimState {
  phase: number;
  rot: number;
  extra: number;
  blink: number;
  blinkAt: number;
  down?: boolean;
  jy: number;
  vy: number;
  sq: number;
  sqv: number;
  wave: number;
  waveT: number;
  talk: number;
  talkT: number;
  lookX: number;
  lookY: number;
  lean: number;
  idle: number;
  hop: number;
  // Enhanced kids animations
  danceT: number;
  flipT: number;
  flipAngle: number;
  spinTurboT: number;
  giggleT: number;
  partyT: number;
  thumb?: boolean;
}
