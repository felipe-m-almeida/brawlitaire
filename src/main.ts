import './style.css';
import { Application } from 'pixi.js';
import { gsap } from 'gsap';
import { offerBlessings } from './engine/blessings';
import { Game, START_MODS, targetFor, type Mods } from './engine/game';
import { CURSES, POWERS } from './engine/powers';
import { mulberry32 } from './engine/rng';
import { Board } from './view/board';
import { buildTextures } from './view/textures';
import { Hud } from './ui/hud';
import { closeOverlay, showLose, showWin } from './ui/overlay';
import { synth } from './audio/synth';
import { sfx } from './audio/sfx';
import { music } from './audio/music';

const BEST_KEY = 'brawlitaire-best';
const readBest = () => { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } };
const saveBest = (p: number) => { try { if (p > readBest()) localStorage.setItem(BEST_KEY, String(p)); } catch { /* sem storage */ } };
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

type Bus = 'music' | 'sfx';
const PREF_KEY: Record<Bus, string> = { music: 'brawlitaire-music', sfx: 'brawlitaire-sfx' };
const VOL_KEY: Record<Bus, string> = { music: 'brawlitaire-music-vol', sfx: 'brawlitaire-sfx-vol' };
const readPref = (key: string) => { try { return localStorage.getItem(key) !== 'off'; } catch { return true; } };
const savePref = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* sem storage */ } };
const readVol = (key: string) => {
  try {
    const raw = localStorage.getItem(key);
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 80;
  } catch { return 80; }
};
const saveVol = (key: string, v: number) => { try { localStorage.setItem(key, String(v)); } catch { /* sem storage */ } };

/**
 * Mixer do placar: o alto-falante abre um painel com volume e liga/desliga da música e dos
 * efeitos. As escolhas ficam guardadas no navegador.
 */
function setupMixer(onMusicChange: () => void) {
  const soundBtn = document.getElementById('soundBtn')!;
  const mixer = document.getElementById('mixer')!;

  const paintMain = () => soundBtn.classList.toggle('off', !synth.isAudible('music') && !synth.isAudible('sfx'));

  const wire = (bus: Bus, after?: () => void) => {
    const btn = document.getElementById(`${bus}Btn`)!;
    const range = document.getElementById(`${bus}Vol`) as HTMLInputElement;
    const out = document.getElementById(`${bus}Val`)!;
    const row = btn.closest('.mix-row')!;
    const paint = () => {
      const on = synth.isAudible(bus);
      const pct = Math.round(synth.getVolume(bus) * 100);
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('off', !on);
      row.classList.toggle('off', !on);
      range.value = String(pct);
      range.style.setProperty('--fill', `${pct}%`);
      out.textContent = synth.isEnabled(bus) ? String(pct) : 'OFF';
      paintMain();
    };

    btn.addEventListener('click', () => {
      synth.unlock();
      const on = !synth.isAudible(bus);
      // Ligar com o controle no zero não adiantaria: volta para um nível audível.
      if (on && synth.getVolume(bus) === 0) { synth.setVolume(bus, 0.5); saveVol(VOL_KEY[bus], 50); }
      synth.setEnabled(bus, on);
      savePref(PREF_KEY[bus], on);
      paint();
      after?.();
      if (on && bus === 'sfx') sfx.pick();
    });

    range.addEventListener('input', () => {
      synth.unlock();
      const pct = Number(range.value);
      synth.setVolume(bus, pct / 100);
      saveVol(VOL_KEY[bus], pct);
      // Mexer no volume de um canal desligado o liga de novo.
      if (pct > 0 && !synth.isEnabled(bus)) { synth.setEnabled(bus, true); savePref(PREF_KEY[bus], true); }
      paint();
      after?.();
    });
    // Ao soltar o controle dos efeitos, um som de amostra mostra o volume escolhido.
    if (bus === 'sfx') range.addEventListener('change', () => sfx.place());

    paint();
  };

  wire('music', onMusicChange);
  wire('sfx');

  const setOpen = (open: boolean) => {
    mixer.hidden = !open;
    soundBtn.setAttribute('aria-expanded', String(open));
  };
  soundBtn.addEventListener('click', () => setOpen(mixer.hidden));
  document.addEventListener('pointerdown', e => {
    if (!mixer.hidden && !mixer.contains(e.target as Node) && !soundBtn.contains(e.target as Node)) setOpen(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !mixer.hidden) { setOpen(false); soundBtn.focus(); }
  });
}

function renderHelp() {
  const list = document.getElementById('helpPowers')!;
  const power = Object.values(POWERS).map(p =>
    `<li class="${p.good ? 'good' : 'bad'}"><span class="chip">${p.icon}</span><div><b>${p.name}</b><span>${p.desc}</span></div></li>`).join('');
  const curses = Object.values(CURSES).map(c =>
    `<li class="hidden"><span class="chip">☠&#xFE0E;</span><div><b>${c.name}</b><span>${c.desc}</span></div></li>`).join('');
  list.innerHTML = power;
  document.getElementById('helpCurses')!.innerHTML = curses;
}

// Sem "lag smoothing": se um quadro atrasar, a animação pula para o ponto certo em vez de ficar em câmera lenta.
gsap.ticker.lagSmoothing(0);

async function boot() {
  await Promise.all([
    document.fonts.load('800 32px Inter'),
    document.fonts.load('400 32px Bungee'),
    document.fonts.load('400 16px "Press Start 2P"'),
  ]).catch(() => undefined);

  const stageEl = document.getElementById('stage')!;
  const app = new Application();
  await app.init({
    resizeTo: stageEl,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  stageEl.appendChild(app.canvas);

  const textures = buildTextures(app.renderer);
  const hud = new Hud();
  let run: { phase: number; mods: Mods } = { phase: 1, mods: { ...START_MODS } };
  let game: Game;

  // Áudio: o navegador só libera som depois de um gesto do jogador.
  const fighting = () => !!game && !game.state.result;
  const startMusic = () => { if (synth.ready && synth.isAudible('music') && fighting() && !music.playing) music.start(); };
  for (const bus of ['music', 'sfx'] as const) {
    synth.setEnabled(bus, readPref(PREF_KEY[bus]));
    synth.setVolume(bus, readVol(VOL_KEY[bus]) / 100);
  }
  synth.onReady(startMusic);
  const unlock = () => synth.unlock();
  for (const type of ['click', 'touchend', 'keydown'] as const) window.addEventListener(type, unlock, { passive: true });
  setupMixer(() => { if (synth.isAudible('music')) startMusic(); else music.stop(); });

  const board = new Board(app, textures, {
    onEvents: ev => hud.update(game.state, ev),
    onReject: text => hud.feed(text, 'info'),
    onFight: startMusic,
    onEndStart: () => music.stop(),
    onEnd: result => {
      if (result === 'win') {
        saveBest(run.phase);
        showWin(game.state, targetFor(run.phase + 1), offerBlessings(run.mods, mulberry32(newSeed())), b => {
          b.apply(run.mods);
          run.phase++;
          startPhase();
        });
      } else {
        showLose(game.state, readBest(), newRun);
      }
    },
  });

  function startPhase() {
    game = new Game({ phase: run.phase, mods: { ...run.mods }, seed: newSeed() });
    hud.reset(game.state);
    board.load(game);
  }

  function newRun() {
    run = { phase: 1, mods: { ...START_MODS } };
    closeOverlay();
    startPhase();
  }

  let pending = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => { app.resize(); board.relayout(); });
  }).observe(stageEl);

  renderHelp();
  const help = document.getElementById('help')!;
  document.getElementById('helpBtn')!.addEventListener('click', () => { help.hidden = false; });
  document.getElementById('helpClose')!.addEventListener('click', () => { help.hidden = true; });
  document.getElementById('giveUp')!.addEventListener('click', () => {
    help.hidden = true;
    if (!game.state.result) { game.state.result = 'lose'; music.stop(); showLose(game.state, readBest(), newRun); }
  });
  document.getElementById('restart')!.addEventListener('click', () => { help.hidden = true; newRun(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') help.hidden = true; });

  // Tela de início: o toque nela libera o som, então a primeira luta já começa com música.
  board.idle();
  const start = document.getElementById('start')!;
  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    synth.unlock();
    start.classList.add('leaving');
    setTimeout(() => { start.hidden = true; }, 350);
    startPhase();
  };
  start.addEventListener('click', begin);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') begin(); });
  (document.getElementById('startBtn') as HTMLButtonElement).focus();

  // Exposto só para depuração no console.
  (window as unknown as { brawl: unknown }).brawl = { get game() { return game; }, board, app, textures, synth, music, sfx };
}

boot();
