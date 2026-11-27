import { shuffle, type Rng } from './rng';
import type { Mods } from './game';

export interface Blessing {
  id: string;
  name: string;
  desc: string;
  apply(m: Mods): void;
  available?(m: Mods): boolean;
}

export const BLESSINGS: Blessing[] = [
  { id: 'passes', name: 'Segundo fôlego', desc: '+1 volta no monte em toda fase.', apply: m => { m.passes++; } },
  { id: 'good', name: 'Baralho abençoado', desc: '+3 cartas com poder bom por fase.', apply: m => { m.good += 3; } },
  {
    id: 'exorcismo', name: 'Exorcismo', desc: '−1 carta ruim e −1 maldição surpresa por fase.',
    apply: m => { m.bad--; m.surprise--; }, available: m => m.bad + m.surprise > 0,
  },
  { id: 'combo', name: 'Sequência', desc: 'O combo sobe mais rápido a cada lance que pontua.', apply: m => { m.comboStep += 0.25; } },
  { id: 'base', name: 'Punho pesado', desc: '+3 no valor de toda carta na fundação.', apply: m => { m.base += 3; } },
  { id: 'pair', name: 'Golpe limpo', desc: '+2 por carta em lances no tableau.', apply: m => { m.pair += 2; } },
  { id: 'gold', name: 'Bolsa cheia', desc: 'Carta de Ouro dá +25 a mais.', apply: m => { m.gold += 25; } },
  {
    id: 'see', name: 'Olho clínico', desc: 'Maldições surpresa aparecem marcadas com "?".',
    apply: m => { m.seeCurses = true; }, available: m => !m.seeCurses,
  },
];

export function offerBlessings(mods: Mods, rng: Rng, count = 3): Blessing[] {
  return shuffle(BLESSINGS.filter(b => !b.available || b.available(mods)), rng).slice(0, count);
}
