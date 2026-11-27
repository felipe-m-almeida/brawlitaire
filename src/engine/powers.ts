import type { BadPower, CurseId, GoodPower, PowerId } from './types';

export const POINTS = {
  reveal: 5,
  kingToEmpty: 5,
  soco: 20,
  gancho: 25,
  emboscada: 25,
  armadilha: 20,
  curseFallback: 10,
  sanguessugaRate: 0.15,
  sanguessugaMin: 10,
  chainTurns: 3,
} as const;

export interface PowerInfo {
  name: string;
  icon: string;
  desc: string;
  good: boolean;
}

export const POWERS: Record<PowerId, PowerInfo> = {
  soco:     { name: 'Soco',     icon: '➤',  good: true,  desc: `+${POINTS.soco} quando você a coloca sobre outra carta.` },
  gancho:   { name: 'Gancho',   icon: '⤴',  good: true,  desc: `+${POINTS.gancho} quando outra carta é colocada sobre ela.` },
  dobro:    { name: 'Dobro',    icon: '×2', good: true,  desc: 'Dobra os pontos que esta carta gera.' },
  furia:    { name: 'Fúria',    icon: '▲',  good: true,  desc: 'O combo sobe +1 sempre que ela pontua.' },
  ouro:     { name: 'Ouro',     icon: '★',  good: true,  desc: 'Pontos extras ao chegar à fundação.' },
  folego:   { name: 'Fôlego',   icon: '↻',  good: true,  desc: '+1 volta no monte ao chegar à fundação.' },
  eco:      { name: 'Eco',      icon: '≋',  good: true,  desc: 'Ao pontuar, repete os pontos do lance anterior.' },
  corrente: { name: 'Corrente', icon: '⊗',  good: false, desc: `Fica presa até você fazer ${POINTS.chainTurns} lances que pontuam.` },
  peso:     { name: 'Peso',     icon: '▼',  good: false, desc: 'Gera só metade dos pontos.' },
  gelo:     { name: 'Gelo',     icon: '❄︎', good: false, desc: 'Zera o combo quando é revelada.' },
};

export const GOOD_POWERS = Object.keys(POWERS).filter(k => POWERS[k as PowerId].good) as GoodPower[];
export const BAD_POWERS = Object.keys(POWERS).filter(k => !POWERS[k as PowerId].good) as BadPower[];

export interface CurseInfo {
  name: string;
  desc: string;
  trigger: 'reveal' | 'move';
}

export const CURSES: Record<CurseId, CurseInfo> = {
  emboscada:   { name: 'Emboscada',   trigger: 'reveal', desc: `Ao ser revelada: −${POINTS.emboscada} pontos.` },
  terremoto:   { name: 'Terremoto',   trigger: 'reveal', desc: 'Ao ser revelada: o descarte volta embaralhado para o monte e o combo zera.' },
  armadilha:   { name: 'Armadilha',   trigger: 'move',   desc: `Ao ser movida: −${POINTS.armadilha} pontos e o combo zera.` },
  sanguessuga: { name: 'Sanguessuga', trigger: 'move',   desc: `Ao ser movida: perde ${POINTS.sanguessugaRate * 100}% dos pontos (mínimo ${POINTS.sanguessugaMin}).` },
  contagio:    { name: 'Contágio',    trigger: 'move',   desc: 'Ao ser movida: a carta de baixo ganha Peso.' },
  algema:      { name: 'Algema',      trigger: 'move',   desc: `Ao ser movida: a carta de baixo fica presa por ${POINTS.chainTurns} lances.` },
};

export const CURSE_IDS = Object.keys(CURSES) as CurseId[];
