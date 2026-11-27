import type { Blessing } from '../engine/blessings';
import type { GameState } from '../engine/game';

const overlay = () => document.getElementById('overlay')!;

function open(html: string) {
  const o = overlay();
  o.innerHTML = html;
  o.hidden = false;
  requestAnimationFrame(() => o.classList.add('show'));
  (o.querySelector('button') as HTMLButtonElement | null)?.focus();
}

export function closeOverlay() {
  const o = overlay();
  o.classList.remove('show');
  o.hidden = true;
  o.innerHTML = '';
}

export function showWin(s: GameState, nextTarget: number, choices: Blessing[], onPick: (b: Blessing) => void) {
  open(`<div class="panel" role="dialog" aria-modal="true" aria-labelledby="ovt">
    <p class="eyebrow">Fase ${s.phase}</p>
    <h2 class="win" id="ovt">Vitória por pontos</h2>
    <p>${s.score} de ${s.target}. Escolha uma bênção para a próxima luta, com meta de ${nextTarget}.</p>
    <div class="choices">${choices.map((b, i) =>
      `<button type="button" data-i="${i}" style="--i:${i}"><b>${b.name}</b><span>${b.desc}</span></button>`).join('')}</div>
  </div>`);
  overlay().querySelectorAll<HTMLButtonElement>('button[data-i]').forEach(btn =>
    btn.addEventListener('click', () => { closeOverlay(); onPick(choices[Number(btn.dataset.i)]); }));
}

export function showLose(s: GameState, best: number, onRestart: () => void) {
  open(`<div class="panel" role="dialog" aria-modal="true" aria-labelledby="ovt">
    <p class="eyebrow">Fase ${s.phase}</p>
    <h2 class="lose" id="ovt">Nocaute</h2>
    <p>Você fez ${s.score} de ${s.target} pontos.${best ? ` Sua melhor marca é a fase ${best} vencida.` : ''}</p>
    <div class="choices"><button type="button" data-new="1" style="--i:0"><b>Nova corrida</b><span>Volta para a fase 1, sem bênçãos.</span></button></div>
  </div>`);
  overlay().querySelector<HTMLButtonElement>('button[data-new]')!
    .addEventListener('click', () => { closeOverlay(); onRestart(); });
}
