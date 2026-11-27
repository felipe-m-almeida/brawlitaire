import type { CurseId, PowerId } from '../engine/types';
import { midiToFreq, synth } from './synth';

const s = synth;

/** Impacto de soco: grave que despenca + estalo de ruído. */
function punch(at = 0, weight = 1) {
  s.tone({ freq: 190, to: 45, dur: 0.18, type: 'sine', vol: 0.7 * weight, at });
  s.noise({ dur: 0.12, vol: 0.45 * weight, at, filter: 'lowpass', freq: 2600, to: 400 });
  s.tone({ freq: 95, to: 60, dur: 0.1, type: 'square', vol: 0.12 * weight, at });
}

function whoosh(at = 0, from = 500, to = 3200, dur = 0.2, vol = 0.22) {
  s.noise({ dur, vol, at, filter: 'bandpass', freq: from, to, q: 1.4, attack: dur * 0.6 });
}

function thud(at = 0) {
  s.tone({ freq: 95, to: 32, dur: 0.45, type: 'sine', vol: 0.85, at });
  s.noise({ dur: 0.3, vol: 0.5, at, filter: 'lowpass', freq: 600, to: 120 });
}

function clink(at: number, freq: number, vol = 0.12) {
  s.tone({ freq, dur: 0.07, type: 'triangle', vol, at });
  s.tone({ freq: freq * 2.76, dur: 0.05, type: 'sine', vol: vol * 0.5, at });
}

function arp(notes: number[], step: number, type: OscillatorType = 'square', vol = 0.14, at = 0, len = step * 1.6) {
  notes.forEach((m, i) => s.tone({ freq: midiToFreq(m), dur: len, type, vol, at: at + i * step }));
}

/* ---------- Lances ---------- */

export const sfx = {
  pick() { s.tone({ freq: 1100, to: 1400, dur: 0.04, type: 'square', vol: 0.06 }); },

  place() {
    s.noise({ dur: 0.07, vol: 0.28, filter: 'lowpass', freq: 1400, to: 300 });
    s.tone({ freq: 240, to: 120, dur: 0.07, type: 'triangle', vol: 0.18 });
  },

  draw() { s.noise({ dur: 0.08, vol: 0.2, filter: 'bandpass', freq: 3200, to: 1400, q: 1.2 }); },

  flip() {
    s.noise({ dur: 0.05, vol: 0.14, filter: 'bandpass', freq: 2600, q: 2 });
    s.tone({ freq: 660, dur: 0.04, type: 'square', vol: 0.05, at: 0.03 });
  },

  shuffle() {
    for (let i = 0; i < 6; i++) s.noise({ dur: 0.06, vol: 0.14, at: i * 0.045, filter: 'bandpass', freq: 2200 + i * 200, q: 1.5 });
  },

  reject() {
    s.tone({ freq: 150, dur: 0.14, type: 'square', vol: 0.12 });
    s.tone({ freq: 141, dur: 0.14, type: 'square', vol: 0.12 });
  },

  /** Pontos no tableau: blip que sobe mais quanto maior o combo. */
  score(combo: number) {
    const base = 880 * Math.pow(1.06, Math.min(12, (combo - 1) * 4));
    s.tone({ freq: base, to: base * 1.5, dur: 0.07, type: 'square', vol: 0.09 });
  },

  foundation(combo: number) {
    const root = 72 + Math.min(7, Math.round((combo - 1) * 2));
    arp([root, root + 4, root + 7, root + 12], 0.045, 'square', 0.11);
  },

  penalty() {
    s.tone({ freq: 440, to: 140, dur: 0.3, type: 'sawtooth', vol: 0.12 });
  },

  comboUp(combo: number) {
    const m = 76 + Math.min(10, Math.round(combo * 2));
    s.tone({ freq: midiToFreq(m), dur: 0.06, type: 'square', vol: 0.06, at: 0.05 });
    s.tone({ freq: midiToFreq(m + 7), dur: 0.08, type: 'square', vol: 0.06, at: 0.1 });
  },

  comboBreak() { s.tone({ freq: 520, to: 180, dur: 0.18, type: 'triangle', vol: 0.12 }); },

  /* ---------- Anúncios ---------- */

  round() {
    // Gongo: parciais inarmônicas com decaimento longo
    [1, 2.4, 3.9, 5.4].forEach((k, i) => s.tone({ freq: 110 * k, dur: 1.6 - i * 0.2, type: 'sine', vol: 0.22 / (i + 1), attack: 0.002 }));
    s.noise({ dur: 0.25, vol: 0.25, filter: 'bandpass', freq: 900, q: 0.8 });
  },

  fight() {
    [45, 52, 57, 64].forEach(m => s.tone({ freq: midiToFreq(m), dur: 0.5, type: 'sawtooth', vol: 0.12 }));
    punch(0, 0.9);
    s.noise({ dur: 0.5, vol: 0.2, filter: 'highpass', freq: 3000, to: 8000 });
  },

  victory() {
    arp([72, 76, 79, 84], 0.11, 'square', 0.13);
    arp([60, 64, 67, 72], 0.11, 'triangle', 0.12);
    s.tone({ freq: midiToFreq(88), dur: 0.9, type: 'square', vol: 0.12, at: 0.46, vibrato: [6, 8] });
    s.tone({ freq: midiToFreq(76), dur: 0.9, type: 'triangle', vol: 0.14, at: 0.46 });
  },

  knockout() {
    punch(0, 1.3);
    thud(0.05);
    s.tone({ freq: 420, to: 55, dur: 1.4, type: 'sawtooth', vol: 0.16, at: 0.1 });
    s.tone({ freq: 415, to: 52, dur: 1.4, type: 'sawtooth', vol: 0.12, at: 0.1 });
  },
};

/* ---------- Poderes e maldições (sincronizados com as animações de abilityFx) ---------- */

const ABILITY: Record<PowerId | CurseId, () => void> = {
  soco() { whoosh(0, 400, 3500, 0.2, 0.25); punch(0.2); },

  gancho() { whoosh(0, 300, 2600, 0.24, 0.22); punch(0.24, 1.1); s.tone({ freq: 300, to: 900, dur: 0.2, type: 'square', vol: 0.06, at: 0.26 }); },

  dobro() {
    s.tone({ freq: 660, dur: 0.06, type: 'square', vol: 0.1 });
    s.tone({ freq: 660, dur: 0.06, type: 'square', vol: 0.1, at: 0.12 });
    s.tone({ freq: 1320, dur: 0.4, type: 'square', vol: 0.09, at: 0.45 });
    s.tone({ freq: 990, dur: 0.4, type: 'triangle', vol: 0.12, at: 0.45 });
    thud(0.67);
  },

  furia() {
    s.noise({ dur: 0.75, vol: 0.32, filter: 'lowpass', freq: 300, to: 2400, attack: 0.15 });
    s.tone({ freq: 70, to: 160, dur: 0.6, type: 'sawtooth', vol: 0.12 });
    s.tone({ freq: 140, to: 320, dur: 0.6, type: 'square', vol: 0.05, at: 0.05 });
  },

  ouro() {
    for (let i = 0; i < 6; i++) {
      const at = 0.18 + i * 0.07;
      s.tone({ freq: 988, dur: 0.06, type: 'square', vol: 0.08, at });
      s.tone({ freq: 1319, dur: 0.14, type: 'square', vol: 0.08, at: at + 0.05 });
    }
  },

  folego() {
    s.noise({ dur: 0.9, vol: 0.22, filter: 'bandpass', freq: 400, to: 1600, q: 2, attack: 0.3 });
    s.tone({ freq: 523, to: 1046, dur: 0.6, type: 'sine', vol: 0.1, vibrato: [9, 20] });
    arp([84, 88, 91], 0.06, 'triangle', 0.1, 0.95);
  },

  eco() {
    for (let i = 0; i < 4; i++) s.tone({ freq: 880, dur: 0.12, type: 'square', vol: 0.12 / (i + 1), at: i * 0.13 });
  },

  gelo() {
    for (let i = 0; i < 7; i++) s.tone({ freq: 2000 + Math.random() * 2400, dur: 0.25, type: 'sine', vol: 0.06, at: i * 0.06 });
    s.noise({ dur: 0.5, vol: 0.12, filter: 'highpass', freq: 6000 });
    // Estilhaço quando o gelo quebra
    s.noise({ dur: 0.3, vol: 0.3, at: 1.0, filter: 'highpass', freq: 3500 });
    for (let i = 0; i < 5; i++) s.tone({ freq: 3000 + Math.random() * 2000, dur: 0.08, type: 'triangle', vol: 0.06, at: 1.0 + i * 0.03 });
  },

  corrente() {
    for (let i = 0; i < 10; i++) clink(i * 0.03, 1400 + (i % 3) * 300, 0.08);
    for (let i = 0; i < 10; i++) clink(0.15 + i * 0.03, 1300 + (i % 3) * 300, 0.08);
    s.noise({ dur: 0.15, vol: 0.35, at: 0.63, filter: 'bandpass', freq: 1200, q: 4 });
    s.tone({ freq: 300, to: 220, dur: 0.12, type: 'square', vol: 0.15, at: 0.63 });
  },

  peso() {
    s.tone({ freq: 1400, to: 300, dur: 0.33, type: 'sine', vol: 0.1 });
    thud(0.34);
  },

  emboscada() {
    for (let i = 0; i < 7; i++) {
      const at = 0.08 + i * 0.05;
      whoosh(at, 1500, 5000, 0.18, 0.12);
      s.noise({ dur: 0.04, vol: 0.2, at: at + 0.26, filter: 'bandpass', freq: 4000, q: 3 });
    }
    s.tone({ freq: midiToFreq(57), dur: 0.7, type: 'sawtooth', vol: 0.12, at: 0.6 });
    s.tone({ freq: midiToFreq(58), dur: 0.7, type: 'sawtooth', vol: 0.12, at: 0.6 });
  },

  terremoto() {
    s.noise({ dur: 1.3, vol: 0.7, filter: 'lowpass', freq: 160, to: 60, attack: 0.05 });
    s.tone({ freq: 42, to: 30, dur: 1.2, type: 'sine', vol: 0.6, vibrato: [11, 6] });
    s.noise({ dur: 0.4, vol: 0.3, filter: 'lowpass', freq: 900, to: 200, at: 0.05 });
  },

  armadilha() {
    s.tone({ freq: 900, to: 400, dur: 0.15, type: 'square', vol: 0.08 });
    s.noise({ dur: 0.12, vol: 0.5, at: 0.18, filter: 'bandpass', freq: 2500, q: 8 });
    s.tone({ freq: 620, to: 180, dur: 0.12, type: 'square', vol: 0.15, at: 0.18 });
    punch(0.18, 0.7);
  },

  sanguessuga() {
    s.tone({ freq: 320, to: 110, dur: 0.7, type: 'sine', vol: 0.18, vibrato: [14, 25] });
    for (let i = 0; i < 4; i++) s.tone({ freq: 950, to: 600, dur: 0.07, type: 'sine', vol: 0.08, at: 0.15 + i * 0.12 });
  },

  contagio() {
    for (let i = 0; i < 9; i++) {
      const f = 380 + Math.random() * 500;
      s.tone({ freq: f, to: f * 1.6, dur: 0.06, type: 'sine', vol: 0.09, at: i * 0.07 });
    }
    s.tone({ freq: 1400, to: 300, dur: 0.33, type: 'sine', vol: 0.08, at: 0.85 });
    thud(1.18);
  },

  algema() {
    s.tone({ freq: 1200, to: 400, dur: 0.3, type: 'sine', vol: 0.08 });
    s.noise({ dur: 0.06, vol: 0.4, at: 0.36, filter: 'bandpass', freq: 3000, q: 5 });
    s.tone({ freq: 900, dur: 0.04, type: 'square', vol: 0.12, at: 0.36 });
    s.noise({ dur: 0.06, vol: 0.35, at: 0.44, filter: 'bandpass', freq: 3300, q: 5 });
    s.tone({ freq: 1000, dur: 0.04, type: 'square', vol: 0.1, at: 0.44 });
  },
};

export function abilitySound(id: PowerId | CurseId) {
  ABILITY[id]?.();
}
