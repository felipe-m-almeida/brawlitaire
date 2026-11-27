import { gsap } from 'gsap';
import type { GameState } from '../engine/game';
import type { GameEvent } from '../engine/types';

const $ = (id: string) => document.getElementById(id)!;
const fmtCombo = (c: number) => '×' + (Math.round(c * 100) / 100).toString().replace('.', ',');

/** Placar em HTML: pontos com contagem animada, barra da meta, combo, voltas e o feed de acontecimentos. */
export class Hud {
  private shown = { score: 0 };
  private lastCombo = 1;

  reset(s: GameState) {
    gsap.killTweensOf(this.shown);
    this.shown.score = s.score;
    this.lastCombo = s.combo;
    $('feed').replaceChildren();
    this.render(s, false);
  }

  update(s: GameState, ev: GameEvent[]) {
    for (const e of ev) {
      if (e.type === 'power') this.feed(e.label, 'good');
      if (e.type === 'curse') this.feed(e.label, 'bad');
    }
    if (ev.some(e => e.type === 'score' && e.amount < 0)) this.bump('scoreBox', 'hit');
    this.render(s, true);
  }

  private render(s: GameState, animate: boolean) {
    $('phase').textContent = String(s.phase);
    $('target').textContent = String(s.target);
    $('passes').textContent = String(s.passes);
    $('combo').textContent = fmtCombo(s.combo);
    $('comboStat').classList.toggle('hot', s.combo > 1);
    if (s.combo > this.lastCombo) this.bump('comboStat', 'pulse');
    if (s.combo < this.lastCombo) this.bump('comboStat', 'drop');
    this.lastCombo = s.combo;

    const pct = Math.max(0, Math.min(100, (s.score / s.target) * 100));
    ($('bar') as HTMLElement).style.width = pct + '%';
    const scoreEl = $('score');
    if (!animate) { scoreEl.textContent = String(s.score); return; }
    gsap.to(this.shown, {
      score: s.score, duration: 0.7, ease: 'power2.out',
      onUpdate: () => { scoreEl.textContent = String(Math.round(this.shown.score)); },
    });
  }

  private bump(id: string, cls: string) {
    const el = $(id);
    el.classList.remove(cls);
    void el.offsetWidth; // reinicia a animação CSS
    el.classList.add(cls);
  }

  feed(text: string, kind: 'good' | 'bad' | 'info' = 'info') {
    const box = $('feed');
    const item = document.createElement('div');
    item.className = `feed-item ${kind}`;
    item.textContent = text;
    box.prepend(item);
    while (box.children.length > 3) box.lastElementChild!.remove();
    setTimeout(() => item.classList.add('out'), 2600);
    setTimeout(() => item.remove(), 3100);
  }
}
