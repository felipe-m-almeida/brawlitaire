import { describe, expect, it } from 'vitest';
import { Game, START_MODS, makeCard, type Mods } from '../src/engine/game';
import type { Card, Suit } from '../src/engine/types';

const SPADES: Suit = 0, HEARTS: Suit = 1, CLUBS: Suit = 3;
let nextId = 1000;
const card = (suit: Suit, rank: number, extra: Partial<Card> = {}) =>
  makeCard(nextId++, suit, rank, { up: true, seen: true, ...extra });

/** Jogo com mesa montada à mão: tableau dado, monte e descarte vazios, meta alta. */
function table(tab: Card[][], mods: Partial<Mods> = {}, opts: { target?: number; stock?: Card[] } = {}) {
  const g = new Game({ phase: 1, mods: { ...START_MODS, ...mods }, seed: 1 });
  const s = g.state;
  s.tab = [...tab, ...Array.from({ length: 7 - tab.length }, () => [] as Card[])];
  s.stock = opts.stock ?? [];
  s.waste = [];
  s.found = [[], [], [], []];
  s.target = opts.target ?? 10_000;
  return g;
}

describe('distribuição', () => {
  it('dá 1 a 7 cartas por coluna, só a de cima virada, e 24 no monte', () => {
    const g = new Game({ phase: 1, mods: { ...START_MODS }, seed: 42 });
    expect(g.state.tab.map(c => c.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(g.state.stock).toHaveLength(24);
    for (const col of g.state.tab) expect(col.map(c => c.up)).toEqual(col.map((_, i) => i === col.length - 1));
  });

  it('espalha cartas boas, ruins e maldições surpresa conforme os modificadores', () => {
    const g = new Game({ phase: 1, mods: { ...START_MODS }, seed: 7 });
    const all = g.piles().flat();
    expect(all.filter(c => c.power && ['soco', 'gancho', 'dobro', 'furia', 'ouro', 'folego', 'eco'].includes(c.power))).toHaveLength(START_MODS.good);
    expect(all.filter(c => c.curse)).toHaveLength(START_MODS.surprise);
  });
});

describe('pontos por lance no tableau', () => {
  it('formar um par novo pontua; desfazer e refazer o mesmo par não pontua de novo', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 7)], [card(CLUBS, 8)]]);
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(g.state.score).toBe(3);
    expect(g.state.combo).toBe(1.25);
    g.move({ pile: 'tab', index: 0, depth: 1 }, { pile: 'tab', index: 2 });
    expect(g.state.score).toBe(3 + 4); // 3 × 1,25 = 3,75 → 4
    const before = g.state.score;
    g.move({ pile: 'tab', index: 2, depth: 1 }, { pile: 'tab', index: 0 });
    expect(g.state.score).toBe(before);
  });

  it('Soco dá bônus ao ser colocada sobre outra carta', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 7, { power: 'soco' })]]);
    const ev = g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 })!;
    expect(g.state.score).toBe(3 + 20);
    expect(ev.some(e => e.type === 'power' && e.power === 'soco')).toBe(true);
  });

  it('Gancho dá bônus quando outra carta cai sobre ela', () => {
    const g = table([[card(SPADES, 8, { power: 'gancho' })], [card(HEARTS, 7)]]);
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(g.state.score).toBe(3 + 25);
  });

  it('Dobro dobra e Peso divide os pontos da carta', () => {
    const dobro = table([[card(SPADES, 8)], [card(HEARTS, 7, { power: 'dobro' })]]);
    dobro.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(dobro.state.score).toBe(6);
    const peso = table([[card(SPADES, 8)], [card(HEARTS, 7, { power: 'peso' })]], { pair: 4 });
    peso.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(peso.state.score).toBe(2);
  });

  it('Eco repete os pontos do lance anterior', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 7)], [card(SPADES, 6, { power: 'eco' })]]);
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 }); // +3
    g.move({ pile: 'tab', index: 2, depth: 0 }, { pile: 'tab', index: 0 }); // 3 × 1,25 = 4, eco +3
    expect(g.state.score).toBe(3 + 4 + 3);
  });
});

describe('fundação', () => {
  it('pontua (valor + base) × combo e Ouro soma o bônus', () => {
    const g = table([[card(SPADES, 1, { power: 'ouro' })]]);
    g.move({ pile: 'tab', index: 0, depth: 0 }, { pile: 'found', index: 0 });
    expect(g.state.score).toBe(1 + START_MODS.base + START_MODS.gold);
    expect(g.state.combo).toBe(1 + START_MODS.comboStep);
  });
});

describe('maldições surpresa', () => {
  it('Emboscada tira pontos quando a carta é revelada', () => {
    const hidden = card(CLUBS, 2, { up: false, seen: false, curse: 'emboscada' });
    const g = table([[hidden, card(HEARTS, 7)], [card(SPADES, 8)]]);
    const ev = g.move({ pile: 'tab', index: 0, depth: 1 }, { pile: 'tab', index: 1 })!;
    expect(g.state.score).toBe(3 + 5 - 25);
    expect(ev.some(e => e.type === 'curse' && e.curse === 'emboscada')).toBe(true);
    expect(hidden.curseSprung).toBe(true);
  });

  it('Armadilha dispara no primeiro movimento e zera o combo', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 7, { curse: 'armadilha' })]]);
    g.state.combo = 3;
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(g.state.score).toBe(9 - 20);
    expect(g.state.combo).toBe(1);
  });

  it('Contágio passa Peso para a carta de baixo', () => {
    const under = card(SPADES, 8);
    const g = table([[under], [card(HEARTS, 7, { curse: 'contagio' })]]);
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(under.power).toBe('peso');
  });

  it('Algema prende a carta de baixo até 3 lances que pontuam', () => {
    const under = card(SPADES, 8);
    const g = table([[card(HEARTS, 9), under], [card(HEARTS, 7, { curse: 'algema' })], [card(CLUBS, 10)]]);
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(under.chain).toBe(3);
    expect(g.canMove({ pile: 'tab', index: 0, depth: 0 }, { pile: 'tab', index: 2 })).toBe(false);
  });

  it('Sanguessuga tira 15% dos pontos, no mínimo 10', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 7, { curse: 'sanguessuga' })]]);
    g.state.score = 200;
    g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 });
    expect(g.state.score).toBe(203 - 30);
  });

  it('Terremoto devolve o descarte para o monte', () => {
    const quake = card(CLUBS, 2, { up: false, seen: false, curse: 'terremoto' });
    const g = table([[card(HEARTS, 9)], [card(SPADES, 10)]], {}, { stock: [quake, card(SPADES, 3, { up: false })] });
    g.draw();
    expect(g.state.waste).toHaveLength(1);
    g.draw();
    expect(g.state.waste).toHaveLength(0);
    expect(g.state.stock).toHaveLength(2);
    expect(g.state.stock.every(c => !c.up)).toBe(true);
  });
});

describe('monte, combo e fim da fase', () => {
  it('comprar zera o combo e reciclar gasta uma volta', () => {
    const g = table([[card(HEARTS, 9)]], {}, { stock: [card(SPADES, 3, { up: false })] });
    g.state.combo = 2.5;
    g.draw();
    expect(g.state.combo).toBe(1);
    g.draw();
    expect(g.state.stock).toHaveLength(1);
    expect(g.state.passes).toBe(START_MODS.passes - 1);
  });

  it('bater a meta encerra a fase com vitória', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 7)]], {}, { target: 3 });
    const ev = g.move({ pile: 'tab', index: 1, depth: 0 }, { pile: 'tab', index: 0 })!;
    expect(g.state.result).toBe('win');
    expect(ev.at(-1)).toEqual({ type: 'end', result: 'win' });
  });

  it('sem lances úteis e sem monte, a fase termina em derrota', () => {
    const g = table([[card(SPADES, 8)], [card(HEARTS, 4)]]);
    g.state.passes = 0;
    g.draw();
    expect(g.hasMoves()).toBe(false);
  });
});
