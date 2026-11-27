/**
 * Sintetizador mínimo sobre Web Audio: osciladores com envelope e ruído filtrado.
 * Tudo é gerado na hora; não há arquivo de áudio no jogo.
 */

export type Bus = 'sfx' | 'music';

export interface ToneOpts {
  freq: number;
  /** Frequência final (desliza até ela durante o som). */
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  attack?: number;
  /** Segundos a partir de agora. */
  at?: number;
  bus?: Bus;
  detune?: number;
  /** Vibrato: [velocidade em Hz, profundidade em Hz]. */
  vibrato?: [number, number];
}

export interface NoiseOpts {
  dur: number;
  vol?: number;
  at?: number;
  bus?: Bus;
  filter?: BiquadFilterType;
  freq?: number;
  to?: number;
  q?: number;
  attack?: number;
}

/** Ganho de cada canal com o controle no máximo. */
const BUS_MAX: Record<Bus, number> = { sfx: 1, music: 0.5 };

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Synth {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  private noiseBuffer!: AudioBuffer;
  private enabled: Record<Bus, boolean> = { sfx: true, music: true };
  /** Volume escolhido pelo jogador, de 0 a 1. */
  private volume: Record<Bus, number> = { sfx: 0.8, music: 0.8 };

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  get context() { return this.ctx; }
  now() { return this.ctx?.currentTime ?? 0; }

  private readyListeners: (() => void)[] = [];

  /** Chamado sempre que o áudio passa a tocar (o navegador liberou depois de um gesto). */
  onReady(fn: () => void) { this.readyListeners.push(fn); }

  /**
   * Cria e destrava o áudio. Só funciona dentro de um gesto que o navegador aceita como
   * ativação: click, touchend, keydown. No celular, pointerdown/touchstart não servem.
   */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      // Compressor no fim da cadeia evita estouro quando vários sons batem juntos.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      this.buses = { sfx: ctx.createGain(), music: ctx.createGain() };
      this.buses.sfx.gain.value = this.gainFor('sfx');
      this.buses.music.gain.value = this.gainFor('music');
      this.buses.sfx.connect(this.master);
      this.buses.music.connect(this.master);
      const len = ctx.sampleRate;
      this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      ctx.addEventListener('statechange', () => {
        if (ctx.state === 'running') this.readyListeners.forEach(fn => fn());
      });
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    // iOS antigo só libera depois de tocar algo dentro do gesto: um buffer mudo basta.
    const blip = this.ctx.createBufferSource();
    blip.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
    blip.connect(this.ctx.destination);
    blip.start();
    if (this.ctx.state === 'running') this.readyListeners.forEach(fn => fn());
  }

  /**
   * Ganho do canal. A curva é quadrática porque o ouvido percebe volume em escala logarítmica:
   * com ela, o meio do controle soa como metade do volume. Em 80% fica no nível de antes do controle.
   */
  private gainFor(bus: Bus) {
    if (!this.enabled[bus]) return 0;
    return BUS_MAX[bus] * this.volume[bus] ** 2;
  }

  private applyGain(bus: Bus) {
    if (!this.ctx) return;
    this.buses[bus].gain.setTargetAtTime(this.gainFor(bus), this.ctx.currentTime, 0.05);
  }

  setEnabled(bus: Bus, on: boolean) {
    this.enabled[bus] = on;
    this.applyGain(bus);
  }

  isEnabled(bus: Bus) { return this.enabled[bus]; }

  setVolume(bus: Bus, value: number) {
    this.volume[bus] = Math.min(1, Math.max(0, value));
    this.applyGain(bus);
  }

  getVolume(bus: Bus) { return this.volume[bus]; }

  /** Canal ligado e com volume acima de zero. */
  isAudible(bus: Bus) { return this.enabled[bus] && this.volume[bus] > 0; }

  tone(o: ToneOpts) {
    const ctx = this.ctx;
    if (!ctx || !this.isAudible(o.bus ?? 'sfx')) return;
    const t0 = ctx.currentTime + (o.at ?? 0);
    const vol = o.vol ?? 0.2;
    const attack = o.attack ?? 0.004;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + o.dur);
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = o.vibrato[0];
      depth.gain.value = o.vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + o.dur + 0.02);
    }
    osc.connect(g).connect(this.buses[o.bus ?? 'sfx']);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.02);
  }

  noise(o: NoiseOpts) {
    const ctx = this.ctx;
    if (!ctx || !this.isAudible(o.bus ?? 'sfx')) return;
    const t0 = ctx.currentTime + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filter ?? 'lowpass';
    filter.frequency.setValueAtTime(o.freq ?? 2000, t0);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
    filter.Q.value = o.q ?? 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t0 + (o.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(filter).connect(g).connect(this.buses[o.bus ?? 'sfx']);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + o.dur + 0.02);
  }
}

export const synth = new Synth();
