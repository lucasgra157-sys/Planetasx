import {
  AnimActionId,
  ScenarioId,
  StoryboardPreset,
  StyleId,
} from '../types/studio';

export interface StyleMeta {
  id: StyleId;
  label: string;
  isNew?: boolean;
  swatchClass: string;
  swatchBg: string;
}

export const STYLE_LIST: StyleMeta[] = [
  {
    id: 'crayon',
    label: 'Giz de cera',
    swatchClass: 'crayon',
    swatchBg: 'repeating-linear-gradient(135deg,#ffb347 0 4px,#ff7a3c 4px 8px)',
  },
  {
    id: 'rainbow',
    label: 'Arco-Íris',
    isNew: true,
    swatchClass: 'rainbow',
    swatchBg: 'conic-gradient(#ff4d6d,#ffbe0b,#4cc9f0,#7209b7,#ff4d6d)',
  },
  {
    id: 'candy',
    label: 'Gelatina Doce',
    isNew: true,
    swatchClass: 'candy',
    swatchBg: 'radial-gradient(circle at 30% 30%,#ff9ebb,#ff4d94 55%,#72efdd)',
  },
  {
    id: 'glitter',
    label: 'Glitter Estelar',
    isNew: true,
    swatchClass: 'glitter',
    swatchBg: 'radial-gradient(circle,#fff 15%,transparent 20%) 0 0/6px 6px, linear-gradient(135deg,#f72585,#4cc9f0)',
  },
  {
    id: 'popart',
    label: 'Pop Art HQ',
    isNew: true,
    swatchClass: 'popart',
    swatchBg: 'conic-gradient(#ffbe0b 25%,#fb5607 0 50%,#3a86ff 0 75%,#ff006e 0)',
  },
  {
    id: 'tiedye',
    label: 'Tie-Dye Festa',
    isNew: true,
    swatchClass: 'tiedye',
    swatchBg: 'radial-gradient(circle,#ffbe0b,#ff006e 40%,#3a86ff 75%,#06d6a0)',
  },
  {
    id: 'real',
    label: 'Realista',
    swatchClass: 'real',
    swatchBg: 'radial-gradient(circle at 35% 30%,#e2e8f0,#475569)',
  },
  {
    id: 'aqua',
    label: 'Aquarela',
    swatchClass: 'aqua',
    swatchBg: 'radial-gradient(circle,#cfe9f2,#8fc3d9 60%,#e9f4f1)',
  },
  {
    id: 'pixel',
    label: 'Pixel art',
    swatchClass: 'pixel',
    swatchBg: 'conic-gradient(#3a86ff 25%,#5ec27a 0 50%,#ffd23f 0 75%,#ef476f 0)',
  },
  {
    id: 'neon',
    label: 'Neon',
    swatchClass: 'neon',
    swatchBg: 'radial-gradient(circle,#4dffe3,#0c0a24 70%)',
  },
  {
    id: 'mosaic',
    label: 'Vitral',
    swatchClass: 'mosaic',
    swatchBg: 'conic-gradient(#8e5bd4,#3a86ff,#5ec27a,#ffd23f,#ef476f,#8e5bd4)',
  },
  {
    id: 'dots',
    label: 'Meio-tom',
    swatchClass: 'dots',
    swatchBg: 'radial-gradient(circle,#ef476f 28%,transparent 31%) 0 0/6px 6px,#fff0c2',
  },
];

export interface ScenarioMeta {
  id: ScenarioId;
  label: string;
  accent: string;
  previewBg: string;
}

export const SCENARIO_LIST: ScenarioMeta[] = [
  {
    id: 'space',
    label: 'Espaço Sideral',
    accent: '#6366f1',
    previewBg: 'linear-gradient(135deg,#111338,#312e81 60%,#7c3aed)',
  },
  {
    id: 'candy_clouds',
    label: 'Nuvens Doces',
    accent: '#ec4899',
    previewBg: 'linear-gradient(180deg,#60a5fa,#f9a8d4 65%,#fde68a)',
  },
  {
    id: 'room',
    label: 'Quarto Mágico',
    accent: '#f59e0b',
    previewBg: 'linear-gradient(180deg,#fff3d6 65%,#c98d56 65%)',
  },
  {
    id: 'underwater',
    label: 'Fundo do Mar',
    accent: '#06b6d4',
    previewBg: 'linear-gradient(180deg,#22d3ee,#0284c7 65%,#fde047)',
  },
  {
    id: 'garden',
    label: 'Jardim Colorido',
    accent: '#10b981',
    previewBg: 'linear-gradient(180deg,#7dd3fc 55%,#4ade80 55%,#16a34a)',
  },
  {
    id: 'disco',
    label: 'Palco Festa',
    accent: '#d946ef',
    previewBg: 'linear-gradient(135deg,#0f0728,#4c1d95,#db2777)',
  },
];

export interface AnimActionMeta {
  id: AnimActionId;
  label: string;
  color: string;
}

export const ANIMATION_LIST: AnimActionMeta[] = [
  { id: 'dance', label: 'Dançar Feliz', color: '#ec4899' },
  { id: 'jump_flip', label: 'Pulo Pirueta', color: '#f59e0b' },
  { id: 'wave', label: 'Acenar Oi', color: '#2563eb' },
  { id: 'turbo_spin', label: 'Giro Turbo', color: '#8b5cf6' },
  { id: 'party', label: 'Explosão Confete', color: '#10b981' },
  { id: 'giggle', label: 'Risadinha', color: '#f43f5e' },
];

export const STORYBOARD_PRESETS: StoryboardPreset[] = [
  {
    id: 'intro_kids',
    name: 'Show dos Planetas (44s)',
    description: 'Introdução alegre em ritmo 1x com Terra, Saturno, Estrelinha e festa final!',
    music: 'space_joy',
    scenes: [
      {
        id: 'sc1',
        title: 'Abertura na Terra',
        characterId: 'terra',
        stageMode: 'solo',
        scenario: 'candy_clouds',
        style: 'crayon',
        action: 'wave',
        subtitle: 'Olá, amiguinhos! Vamos viajar pelo espaço?',
        durationSec: 10,
        cameraZoom: 1.05,
        transition: 'stars',
      },
      {
        id: 'sc2',
        title: 'Dança do Saturno',
        characterId: 'saturno',
        stageMode: 'solo',
        scenario: 'space',
        style: 'rainbow',
        action: 'dance',
        subtitle: 'Olha os anéis de Saturno girando como bambolê!',
        durationSec: 11,
        cameraZoom: 1.0,
        triggerComet: true,
        transition: 'confetti',
      },
      {
        id: 'sc3',
        title: 'Dupla Brilhante',
        characterId: 'estrela',
        partnerId: 'nuvem',
        stageMode: 'duo',
        scenario: 'garden',
        style: 'candy',
        action: 'jump_flip',
        subtitle: 'A Estrelinha Lumi e a Nuvem Fofa adoram pular!',
        durationSec: 11,
        cameraZoom: 1.02,
        transition: 'zoom',
      },
      {
        id: 'sc4',
        title: 'Festa Colorida!',
        characterId: 'terra',
        stageMode: 'gallery',
        scenario: 'disco',
        style: 'glitter',
        action: 'party',
        subtitle: 'Inscreva-se no canal e até a próxima aventura!',
        durationSec: 12,
        cameraZoom: 1.0,
        triggerConfetti: true,
        transition: 'confetti',
      },
    ],
  },
  {
    id: 'rainbow_colors',
    name: 'Aventura das Cores (42s)',
    description: 'Explore texturas vibrantes Arco-Íris, Tie-Dye, Gelatina e Pop Art em ritmo calmo.',
    music: 'star_dance',
    scenes: [
      {
        id: 'rc1',
        title: 'Sol Pop Art',
        characterId: 'sol',
        stageMode: 'solo',
        scenario: 'garden',
        style: 'popart',
        action: 'dance',
        subtitle: 'O Sol adora brilhar bem amarelo e quentinho!',
        durationSec: 10,
        cameraZoom: 1.08,
        transition: 'stars',
      },
      {
        id: 'rc2',
        title: 'Netuno no Mar',
        characterId: 'netuno',
        stageMode: 'solo',
        scenario: 'underwater',
        style: 'tiedye',
        action: 'turbo_spin',
        subtitle: 'Netuno é azul como o fundo do oceano!',
        durationSec: 10,
        cameraZoom: 1.0,
        transition: 'zoom',
      },
      {
        id: 'rc3',
        title: 'Pipoca e Zip',
        characterId: 'asteroide',
        partnerId: 'foguete',
        stageMode: 'duo',
        scenario: 'candy_clouds',
        style: 'candy',
        action: 'party',
        subtitle: 'Pipoca e Zip soltando confete arco-íris!',
        durationSec: 11,
        cameraZoom: 1.0,
        triggerConfetti: true,
        transition: 'confetti',
      },
      {
        id: 'rc4',
        title: 'Todos Dançando',
        characterId: 'estrela',
        stageMode: 'gallery',
        scenario: 'space',
        style: 'rainbow',
        action: 'dance',
        subtitle: 'Qual cor você mais gostou hoje?',
        durationSec: 11,
        cameraZoom: 1.0,
        triggerComet: true,
        transition: 'stars',
      },
    ],
  },
  {
    id: 'space_expedition',
    name: 'Expedição Espacial (44s)',
    description: 'Viagem com Cometa Cacau, Marte, Júpiter e Planeta Zip no tempo certo da narração.',
    music: 'neon_party',
    scenes: [
      {
        id: 'se1',
        title: 'Decolagem do Zip',
        characterId: 'foguete',
        stageMode: 'solo',
        scenario: 'space',
        style: 'popart',
        action: 'jump_flip',
        subtitle: '3, 2, 1… Vamos voar para o espaço!',
        durationSec: 10,
        cameraZoom: 1.05,
        triggerComet: true,
        transition: 'zoom',
      },
      {
        id: 'se2',
        title: 'Cometa Cacau Veloz',
        characterId: 'cometa',
        stageMode: 'solo',
        scenario: 'space',
        style: 'glitter',
        action: 'turbo_spin',
        subtitle: 'Vruuum! Cometa Cacau passa voando pelas estrelas!',
        durationSec: 11,
        cameraZoom: 1.05,
        transition: 'stars',
      },
      {
        id: 'se3',
        title: 'Marte e Júpiter',
        characterId: 'marte',
        partnerId: 'jupiter',
        stageMode: 'duo',
        scenario: 'room',
        style: 'crayon',
        action: 'giggle',
        subtitle: 'Marte vermelhinho e Júpiter grandão são super amigos!',
        durationSec: 11,
        cameraZoom: 1.0,
        transition: 'confetti',
      },
      {
        id: 'se4',
        title: 'Festa Neon Final',
        characterId: 'sol',
        stageMode: 'gallery',
        scenario: 'disco',
        style: 'neon',
        action: 'party',
        subtitle: 'Tchau, astronautas! Até o próximo vídeo!',
        durationSec: 12,
        cameraZoom: 1.0,
        triggerConfetti: true,
        transition: 'confetti',
      },
    ],
  },
];
