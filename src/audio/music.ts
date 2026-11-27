import { midiToFreq, synth } from './synth';

/**
 * Trilha de luta em chiptune, composta para o jogo: lá menor, 152 BPM, 8 compassos em loop.
 * Progressão Am - F - G - E (o Mi maior dá a tensão de "menor harmônica").
 * Sequenciador com agendamento adiantado: um timer olha 0,12 s à frente e marca as notas
 * no relógio do áudio, então o ritmo não depende do quadro da tela.
 */

const BPM = 152;
const STEP = 60 / BPM / 4; // semicolcheia
const LOOKAHEAD = 0.12;

type Note = [step: number, midi: number, len: number];

// Fundamental de cada compasso (baixo e arpejo)
const ROOTS = [45, 41, 43, 40, 45, 41, 43, 40];
// Notas do acorde para o arpejo
const CHORDS = [
  [57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59],
  [57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59],
];

const MELODY: Note[][] = [
  // Parte A
  [[0, 76, 2], [2, 76, 1], [3, 74, 1], [4, 72, 2], [6, 74, 2], [8, 76, 4], [12, 79, 2], [14, 76, 2]],
  [[0, 77, 3], [3, 76, 1], [4, 74, 2], [6, 72, 2], [8, 74, 6], [14, 72, 2]],
  [[0, 74, 2], [2, 74, 1], [3, 72, 1], [4, 71, 2], [6, 72, 2], [8, 74, 4], [12, 79, 4]],
  [[0, 80, 3], [3, 76, 1], [4, 71, 4], [8, 76, 2], [10, 80, 2], [12, 83, 4]],
  // Parte B, mais aguda
  [[0, 81, 2], [2, 81, 2], [4, 79, 1], [5, 81, 3], [8, 84, 2], [10, 83, 2], [12, 81, 4]],
  [[0, 77, 2], [2, 81, 2], [4, 84, 4], [8, 83, 2], [10, 81, 2], [12, 79, 4]],
  [[0, 79, 2], [2, 83, 2], [4, 86, 4], [8, 84, 2], [10, 83, 2], [12, 79, 4]],
  [[0, 80, 2], [2, 83, 2], [4, 88, 6], [10, 86, 1], [11, 84, 1], [12, 83, 4]],
];

const KICK = new Set([0, 6, 8, 11]);
const SNARE = new Set([4, 12]);

export class Music {
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  /** Loops completos: a partir do segundo, a melodia ganha uma segunda voz. */
  private loops = 0;

  get playing() { return this.timer !== null; }

  start() {
    const ctx = synth.context;
    if (!ctx || this.timer !== null) return;
    this.step = 0;
    this.loops = 0;
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ctx = synth.context;
    if (!ctx) return;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime - ctx.currentTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % (16 * 8);
      if (this.step === 0) this.loops++;
    }
  }

  private playStep(step: number, at: number) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const bus = 'music' as const;

    // Bateria
    if (KICK.has(s)) synth.tone({ freq: 150, to: 42, dur: 0.14, type: 'sine', vol: 0.75, at, bus });
    if (SNARE.has(s)) {
      synth.noise({ dur: 0.13, vol: 0.32, at, bus, filter: 'highpass', freq: 1400 });
      synth.tone({ freq: 200, to: 150, dur: 0.07, type: 'triangle', vol: 0.18, at, bus });
    }
    if (s % 2 === 0) synth.noise({ dur: s % 4 === 2 ? 0.06 : 0.025, vol: 0.07, at, bus, filter: 'highpass', freq: 7500 });
    // Virada de caixa no fim de cada 4 compassos
    if (bar % 4 === 3 && s >= 13) synth.noise({ dur: 0.08, vol: 0.22, at, bus, filter: 'highpass', freq: 1800 });

    // Baixo em colcheias, oitava pulando
    if (s % 2 === 0) {
      const root = ROOTS[bar] - 12;
      const m = s % 4 === 0 ? root : root + 12;
      synth.tone({ freq: midiToFreq(m), dur: STEP * 1.8, type: 'square', vol: 0.11, at, bus });
      synth.tone({ freq: midiToFreq(m), dur: STEP * 1.8, type: 'triangle', vol: 0.16, at, bus });
    }

    // Arpejo em semicolcheias
    const chord = CHORDS[bar];
    const arpNote = chord[s % 3] + (s % 6 >= 3 ? 12 : 0);
    synth.tone({ freq: midiToFreq(arpNote), dur: STEP * 0.9, type: 'triangle', vol: 0.045, at, bus });

    // Melodia
    for (const [st, m, len] of MELODY[bar]) {
      if (st !== s) continue;
      const dur = STEP * len * 0.95;
      synth.tone({ freq: midiToFreq(m), dur, type: 'square', vol: 0.075, at, bus, vibrato: len >= 4 ? [6, 5] : undefined });
      synth.tone({ freq: midiToFreq(m), dur, type: 'square', vol: 0.04, at, bus, detune: 9 });
      if (this.loops > 0) synth.tone({ freq: midiToFreq(m - 5), dur, type: 'triangle', vol: 0.05, at, bus });
    }
  }
}

export const music = new Music();
