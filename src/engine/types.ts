export type Suit = 0 | 1 | 2 | 3;

export type GoodPower = 'soco' | 'gancho' | 'dobro' | 'furia' | 'ouro' | 'folego' | 'eco';
export type BadPower = 'corrente' | 'peso' | 'gelo';
export type PowerId = GoodPower | BadPower;

/** Maldições surpresa: ficam escondidas até disparar. */
export type CurseId = 'emboscada' | 'terremoto' | 'armadilha' | 'sanguessuga' | 'contagio' | 'algema';

export interface Card {
  readonly id: number;
  readonly suit: Suit;
  readonly rank: number;
  up: boolean;
  /** Já foi revelada alguma vez (efeitos de revelação disparam uma vez só). */
  seen: boolean;
  /** Já pontuou na fundação. */
  scoredFound: boolean;
  power: PowerId | null;
  curse: CurseId | null;
  curseSprung: boolean;
  /** Lances que pontuam ainda necessários para soltar a carta. */
  chain: number;
}

export type ScoreKind = 'reveal' | 'move' | 'found' | 'power' | 'curse';

export type GameEvent =
  | { type: 'move'; cardIds: number[] }
  | { type: 'draw'; cardId: number }
  | { type: 'flip'; cardId: number; up: boolean }
  | { type: 'score'; cardId: number; amount: number; kind: ScoreKind }
  | { type: 'combo'; value: number; reset: boolean }
  | { type: 'power'; cardId: number; power: PowerId; label: string }
  /** targetId: carta atingida quando não é a própria (Contágio e Algema atingem a carta de baixo). */
  | { type: 'curse'; cardId: number; curse: CurseId | BadPower; label: string; targetId?: number }
  | { type: 'recycle' }
  | { type: 'shuffleStock' }
  | { type: 'passes'; value: number }
  | { type: 'end'; result: 'win' | 'lose' };
