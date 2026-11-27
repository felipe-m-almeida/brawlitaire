import { mulberry32, pickOne, shuffle, type Rng } from './rng';
import { BAD_POWERS, CURSES, CURSE_IDS, GOOD_POWERS, POINTS, POWERS } from './powers';
import type { Card, GameEvent, ScoreKind, Suit } from './types';

export interface Mods {
  passes: number;
  good: number;
  bad: number;
  surprise: number;
  comboStep: number;
  base: number;
  gold: number;
  /** Pontos por carta num lance que forma um par novo no tableau. */
  pair: number;
  /** Maldições surpresa aparecem marcadas com "?". */
  seeCurses: boolean;
}

export const START_MODS: Mods = {
  passes: 2, good: 8, bad: 2, surprise: 3, comboStep: 0.5, base: 5, gold: 40, pair: 3, seeCurses: false,
};

export const MAX_COMBO = 6;

export function targetFor(phase: number): number {
  return Math.round((250 * Math.pow(1.4, phase - 1)) / 10) * 10;
}

export type Source = { pile: 'waste' } | { pile: 'tab'; index: number; depth: number };
export type Dest = { pile: 'found'; index: number } | { pile: 'tab'; index: number };
export interface Location { pile: 'stock' | 'waste' | 'found' | 'tab'; index: number; depth: number }

export interface GameState {
  phase: number;
  target: number;
  score: number;
  combo: number;
  passes: number;
  stock: Card[];
  waste: Card[];
  found: Card[][];
  tab: Card[][];
  mods: Mods;
  /** Pontos do último lance que pontuou (usado pelo Eco). */
  lastGain: number;
  /** Pares "carta de baixo > carta de cima" que já pontuaram; evita ganhar pontos indo e voltando. */
  scoredPairs: Set<string>;
  result: 'win' | 'lose' | null;
}

export const isRed = (suit: Suit) => suit === 1 || suit === 2;

export function makeCard(id: number, suit: Suit, rank: number, extra: Partial<Card> = {}): Card {
  return {
    id, suit, rank, up: false, seen: false, scoredFound: false,
    power: null, curse: null, curseSprung: false, chain: 0, ...extra,
  };
}

export function newDeck(): Card[] {
  const deck: Card[] = [];
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push(makeCard(s * 13 + r - 1, s as Suit, r));
  return deck;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function assignPowers(deck: Card[], mods: Mods, phase: number, rng: Rng): void {
  const order = shuffle([...deck.keys()], rng);
  let k = 0;
  const nGood = clamp(mods.good, 0, 16);
  const nBad = clamp(mods.bad + phase - 1, 0, 14);
  const nSurprise = clamp(mods.surprise + Math.floor((phase - 1) / 2), 0, 14);
  for (let i = 0; i < nGood; i++) deck[order[k++]].power = pickOne(GOOD_POWERS, rng);
  for (let i = 0; i < nBad; i++) deck[order[k++]].power = pickOne(BAD_POWERS, rng);
  for (let i = 0; i < nSurprise; i++) deck[order[k++]].curse = pickOne(CURSE_IDS, rng);
}

export class Game {
  readonly state: GameState;
  private readonly rng: Rng;

  constructor(opts: { phase: number; mods: Mods; seed?: number; deck?: Card[] }) {
    this.rng = mulberry32(opts.seed ?? Date.now());
    let deck = opts.deck;
    if (!deck) {
      deck = shuffle(newDeck(), this.rng);
      assignPowers(deck, opts.mods, opts.phase, this.rng);
    }
    const tab: Card[][] = [[], [], [], [], [], [], []];
    let p = 0;
    for (let c = 0; c < 7; c++) for (let j = 0; j <= c; j++) tab[c].push(deck[p++]);
    for (const col of tab) {
      const top = col[col.length - 1];
      top.up = true;
      top.seen = true;
      if (top.power === 'corrente') top.chain = POINTS.chainTurns;
    }
    this.state = {
      phase: opts.phase, target: targetFor(opts.phase), score: 0, combo: 1, passes: opts.mods.passes,
      stock: deck.slice(p), waste: [], found: [[], [], [], []], tab, mods: opts.mods,
      lastGain: 0, scoredPairs: new Set(), result: null,
    };
  }

  /* ---------- Consultas ---------- */

  piles(): Card[][] {
    const s = this.state;
    return [s.stock, s.waste, ...s.found, ...s.tab];
  }

  locate(id: number): Location | null {
    const s = this.state;
    const find = (pile: Card[]) => pile.findIndex(c => c.id === id);
    let d = find(s.stock); if (d >= 0) return { pile: 'stock', index: 0, depth: d };
    d = find(s.waste); if (d >= 0) return { pile: 'waste', index: 0, depth: d };
    for (let i = 0; i < 4; i++) { d = find(s.found[i]); if (d >= 0) return { pile: 'found', index: i, depth: d }; }
    for (let i = 0; i < 7; i++) { d = find(s.tab[i]); if (d >= 0) return { pile: 'tab', index: i, depth: d }; }
    return null;
  }

  card(id: number): Card | undefined {
    for (const pile of this.piles()) for (const c of pile) if (c.id === id) return c;
    return undefined;
  }

  /** Origem que o jogador pode pegar a partir de uma carta, ou null se ela não pode ser pega. */
  sourceFor(id: number): Source | null {
    const loc = this.locate(id);
    if (!loc) return null;
    if (loc.pile === 'waste' && loc.depth === this.state.waste.length - 1) return { pile: 'waste' };
    if (loc.pile === 'tab' && this.state.tab[loc.index][loc.depth].up) return { pile: 'tab', index: loc.index, depth: loc.depth };
    return null;
  }

  picked(src: Source): Card[] {
    const s = this.state;
    if (src.pile === 'waste') return s.waste.length ? [s.waste[s.waste.length - 1]] : [];
    const col = s.tab[src.index];
    return src.depth >= 0 && src.depth < col.length ? col.slice(src.depth) : [];
  }

  canMove(src: Source, dest: Dest): boolean {
    const s = this.state;
    const cards = this.picked(src);
    const lead = cards[0];
    if (!lead || !lead.up || cards.some(c => c.chain > 0)) return false;
    if (dest.pile === 'found') {
      if (cards.length !== 1) return false;
      const f = s.found[dest.index];
      const top = f[f.length - 1];
      return top ? top.suit === lead.suit && top.rank === lead.rank - 1 : lead.rank === 1;
    }
    if (src.pile === 'tab' && src.index === dest.index) return false;
    const col = s.tab[dest.index];
    const top = col[col.length - 1];
    return top ? top.up && isRed(top.suit) !== isRed(lead.suit) && top.rank === lead.rank + 1 : lead.rank === 13;
  }

  isLocked(src: Source): boolean {
    return this.picked(src).some(c => c.chain > 0);
  }

  /** Lance que muda algo: pontua, revela, libera coluna ou tira carta do descarte. */
  private productive(src: Source, dest: Dest): boolean {
    if (dest.pile === 'found' || src.pile === 'waste') return true;
    const col = this.state.tab[src.index];
    if (src.depth > 0 && !col[src.depth - 1].up) return true;
    const under = this.state.tab[dest.index].at(-1);
    if (!under) return src.depth > 0;
    if (src.depth === 0) return true;
    return !this.state.scoredPairs.has(pairKey(under, col[src.depth]));
  }

  private sources(): Source[] {
    const s = this.state;
    const out: Source[] = [];
    if (s.waste.length) out.push({ pile: 'waste' });
    s.tab.forEach((col, i) => col.forEach((c, d) => { if (c.up) out.push({ pile: 'tab', index: i, depth: d }); }));
    return out;
  }

  private dests(): Dest[] {
    const out: Dest[] = [];
    for (let i = 0; i < 4; i++) out.push({ pile: 'found', index: i });
    for (let i = 0; i < 7; i++) out.push({ pile: 'tab', index: i });
    return out;
  }

  hasMoves(): boolean {
    const s = this.state;
    if (s.stock.length || (s.waste.length && s.passes > 0)) return true;
    for (const src of this.sources()) for (const dest of this.dests())
      if (this.canMove(src, dest) && this.productive(src, dest)) return true;
    return false;
  }

  /* ---------- Ações ---------- */

  draw(): GameEvent[] {
    const s = this.state;
    if (s.result) return [];
    const ev: GameEvent[] = [];
    if (s.stock.length) {
      const c = s.stock.pop()!;
      s.waste.push(c);
      ev.push({ type: 'draw', cardId: c.id });
      this.resetCombo(ev);
      this.reveal(c, false, ev);
    } else if (s.waste.length && s.passes > 0) {
      s.passes--;
      s.stock = s.waste.reverse();
      for (const c of s.stock) c.up = false;
      s.waste = [];
      ev.push({ type: 'recycle' }, { type: 'passes', value: s.passes });
    } else {
      return [];
    }
    this.checkEnd(ev);
    return ev;
  }

  move(src: Source, dest: Dest): GameEvent[] | null {
    const s = this.state;
    if (s.result || !this.canMove(src, dest)) return null;
    const ev: GameEvent[] = [];
    const cards = this.picked(src);
    if (src.pile === 'waste') s.waste.pop();
    else s.tab[src.index].splice(src.depth);

    let under: Card | undefined;
    if (dest.pile === 'found') s.found[dest.index].push(cards[0]);
    else { under = s.tab[dest.index].at(-1); s.tab[dest.index].push(...cards); }
    ev.push({ type: 'move', cardIds: cards.map(c => c.id) });

    const lead = cards[0];
    if (dest.pile === 'found') this.scoreFoundation(lead, ev);
    else this.scoreTableau(lead, cards.length, under, ev);

    if (lead.curse && !lead.curseSprung && CURSES[lead.curse].trigger === 'move') this.spring(lead, ev, under);

    if (src.pile === 'tab') {
      const top = s.tab[src.index].at(-1);
      if (top && !top.up) this.reveal(top, true, ev);
    }
    this.checkEnd(ev);
    return ev;
  }

  /* ---------- Regras internas ---------- */

  private resetCombo(ev: GameEvent[]) {
    if (this.state.combo > 1) {
      this.state.combo = 1;
      ev.push({ type: 'combo', value: 1, reset: true });
    }
  }

  private gain(card: Card, raw: number, kind: ScoreKind, ev: GameEvent[], withCombo: boolean): number {
    let v = raw;
    if (card.power === 'peso') {
      v /= 2;
      ev.push({ type: 'curse', cardId: card.id, curse: 'peso', label: 'Peso! Metade dos pontos' });
    }
    if (card.power === 'dobro') {
      v *= 2;
      ev.push({ type: 'power', cardId: card.id, power: 'dobro', label: 'Dobro! ×2' });
    }
    if (withCombo) v *= this.state.combo;
    v = Math.round(v);
    if (v !== 0) {
      this.state.score += v;
      ev.push({ type: 'score', cardId: card.id, amount: v, kind });
    }
    return v;
  }

  private flat(card: Card, amount: number, kind: ScoreKind, ev: GameEvent[]) {
    this.state.score += amount;
    ev.push({ type: 'score', cardId: card.id, amount, kind });
  }

  private reveal(card: Card, fromTableau: boolean, ev: GameEvent[]) {
    card.up = true;
    ev.push({ type: 'flip', cardId: card.id, up: true });
    if (card.seen) return;
    card.seen = true;
    if (fromTableau) this.flat(card, POINTS.reveal, 'reveal', ev);
    if (card.power === 'gelo') {
      ev.push({ type: 'curse', cardId: card.id, curse: 'gelo', label: 'Gelo! Combo zerado' });
      this.resetCombo(ev);
    }
    if (card.power === 'corrente') {
      card.chain = POINTS.chainTurns;
      ev.push({ type: 'curse', cardId: card.id, curse: 'corrente', label: 'Corrente! Carta presa' });
    }
    if (card.curse && !card.curseSprung && CURSES[card.curse].trigger === 'reveal') this.spring(card, ev, undefined);
  }

  private spring(card: Card, ev: GameEvent[], under: Card | undefined) {
    const s = this.state;
    const curse = card.curse!;
    card.curseSprung = true;
    const say = (label: string, targetId?: number) =>
      ev.push({ type: 'curse', cardId: card.id, curse, label, ...(targetId !== undefined ? { targetId } : {}) });
    switch (curse) {
      case 'emboscada':
        say(`Emboscada! −${POINTS.emboscada}`);
        this.flat(card, -POINTS.emboscada, 'curse', ev);
        break;
      case 'terremoto':
        say('Terremoto! O descarte voltou para o monte');
        s.stock.push(...s.waste.splice(0));
        for (const c of s.stock) c.up = false;
        shuffle(s.stock, this.rng);
        ev.push({ type: 'shuffleStock' });
        this.resetCombo(ev);
        break;
      case 'armadilha':
        say(`Armadilha! −${POINTS.armadilha} e combo zerado`);
        this.flat(card, -POINTS.armadilha, 'curse', ev);
        this.resetCombo(ev);
        break;
      case 'sanguessuga': {
        const loss = Math.max(POINTS.sanguessugaMin, Math.round(Math.max(0, s.score) * POINTS.sanguessugaRate));
        say(`Sanguessuga! −${loss}`);
        this.flat(card, -loss, 'curse', ev);
        break;
      }
      case 'contagio':
        if (under && under.power !== 'peso') {
          under.power = 'peso';
          say('Contágio! A carta de baixo ganhou Peso', under.id);
        } else {
          say(`Contágio! −${POINTS.curseFallback}`);
          this.flat(card, -POINTS.curseFallback, 'curse', ev);
        }
        break;
      case 'algema':
        if (under) {
          under.chain = Math.max(under.chain, POINTS.chainTurns);
          say('Algema! A carta de baixo ficou presa', under.id);
        } else {
          say(`Algema! −${POINTS.curseFallback}`);
          this.flat(card, -POINTS.curseFallback, 'curse', ev);
        }
        break;
    }
  }

  private scoreTableau(lead: Card, count: number, under: Card | undefined, ev: GameEvent[]) {
    const s = this.state;
    const key = under ? pairKey(under, lead) : `vazio>${lead.id}`;
    if (s.scoredPairs.has(key)) return;
    s.scoredPairs.add(key);

    let raw = under ? s.mods.pair * count : POINTS.kingToEmpty;
    if (lead.power === 'soco' && under) {
      raw += POINTS.soco;
      ev.push({ type: 'power', cardId: lead.id, power: 'soco', label: `Soco! +${POINTS.soco}` });
    }
    if (under?.power === 'gancho') {
      raw += POINTS.gancho;
      ev.push({ type: 'power', cardId: under.id, power: 'gancho', label: `Gancho! +${POINTS.gancho}` });
    }
    const got = this.gain(lead, raw, 'move', ev, true);
    this.afterScore(lead, got, ev, s.mods.comboStep / 2);
  }

  private scoreFoundation(card: Card, ev: GameEvent[]) {
    const s = this.state;
    if (card.scoredFound) return;
    card.scoredFound = true;
    const got = this.gain(card, card.rank + s.mods.base, 'found', ev, true);
    if (card.power === 'ouro') {
      ev.push({ type: 'power', cardId: card.id, power: 'ouro', label: `Ouro! +${s.mods.gold}` });
      this.flat(card, s.mods.gold, 'power', ev);
    }
    if (card.power === 'folego') {
      s.passes++;
      ev.push({ type: 'power', cardId: card.id, power: 'folego', label: 'Fôlego! +1 volta' }, { type: 'passes', value: s.passes });
    }
    this.afterScore(card, got, ev, s.mods.comboStep);
  }

  private afterScore(card: Card, got: number, ev: GameEvent[], step: number) {
    const s = this.state;
    if (card.power === 'eco' && s.lastGain > 0) {
      ev.push({ type: 'power', cardId: card.id, power: 'eco', label: `Eco! +${s.lastGain}` });
      this.flat(card, s.lastGain, 'power', ev);
    }
    s.lastGain = got;
    let inc = step;
    if (card.power === 'furia') {
      inc += 1;
      ev.push({ type: 'power', cardId: card.id, power: 'furia', label: 'Fúria! Combo +1' });
    }
    s.combo = Math.min(MAX_COMBO, s.combo + inc);
    ev.push({ type: 'combo', value: s.combo, reset: false });
    for (const pile of this.piles()) for (const c of pile) if (c !== card && c.chain > 0) c.chain--;
  }

  private checkEnd(ev: GameEvent[]) {
    const s = this.state;
    if (s.result) return;
    if (s.score >= s.target) s.result = 'win';
    else if (!this.hasMoves()) s.result = 'lose';
    if (s.result) ev.push({ type: 'end', result: s.result });
  }
}

function pairKey(under: Card, top: Card) {
  return `${under.id}>${top.id}`;
}

export { POWERS, CURSES };
