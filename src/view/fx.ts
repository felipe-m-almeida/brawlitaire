import { Container, Graphics, Text, type Application } from 'pixi.js';
import { gsap } from 'gsap';

interface Particle {
  g: Graphics;
  vx: number;
  vy: number;
  life: number;
  max: number;
  gravity: number;
  spin: number;
  drag: number;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Partículas, textos flutuantes, anéis, flash de tela e tremor. */
export class Fx {
  readonly layer = new Container();
  private readonly parts: Particle[] = [];
  private shakeAmp = 0;

  constructor(private readonly app: Application, private readonly world: Container) {
    world.addChild(this.layer);
    app.ticker.add(t => this.tick(t.deltaMS / 1000));
  }

  private tick(dt: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      p.vy += p.gravity * dt;
      p.vx *= Math.exp(-p.drag * dt);
      p.vy *= Math.exp(-p.drag * dt);
      p.g.x += p.vx * dt;
      p.g.y += p.vy * dt;
      p.g.rotation += p.spin * dt;
      const k = p.life / p.max;
      p.g.alpha = 1 - k * k;
      if (k >= 1) {
        p.g.destroy();
        this.parts.splice(i, 1);
      }
    }
    if (this.shakeAmp > 0.3) {
      this.world.position.set((Math.random() - 0.5) * 2 * this.shakeAmp, (Math.random() - 0.5) * 2 * this.shakeAmp);
      this.shakeAmp *= Math.exp(-dt * 9);
    } else if (this.shakeAmp > 0) {
      this.shakeAmp = 0;
      this.world.position.set(0, 0);
    }
  }

  burst(x: number, y: number, color: number | number[], count = 18, speed = 320, opts: { gravity?: number; size?: number; shape?: 'dot' | 'shard' } = {}) {
    if (reduceMotion()) count = Math.ceil(count / 3);
    const colors = Array.isArray(color) ? color : [color];
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      const size = (opts.size ?? 4) * (0.6 + Math.random() * 0.8);
      const c = colors[i % colors.length];
      if (opts.shape === 'shard') g.rect(-size, -size / 3, size * 2, size * 0.66).fill(c);
      else g.circle(0, 0, size).fill(c);
      g.position.set(x, y);
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.75);
      this.layer.addChild(g);
      this.parts.push({
        g, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0, max: 0.55 + Math.random() * 0.5,
        gravity: opts.gravity ?? 700, spin: (Math.random() - 0.5) * 14, drag: 2.2,
      });
    }
  }

  smoke(x: number, y: number, color: number) {
    for (let i = 0; i < 10; i++) {
      const g = new Graphics().circle(0, 0, 10 + Math.random() * 14).fill({ color, alpha: 0.5 });
      g.position.set(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 30);
      this.layer.addChild(g);
      this.parts.push({
        g, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60, life: 0, max: 0.9 + Math.random() * 0.5,
        gravity: -30, spin: 0, drag: 1.5,
      });
      gsap.fromTo(g.scale, { x: 0.4, y: 0.4 }, { x: 1.6, y: 1.6, duration: 1.2, ease: 'power1.out' });
    }
  }

  ring(x: number, y: number, color: number, radius = 60) {
    const g = new Graphics().circle(0, 0, radius).stroke({ width: 6, color });
    g.position.set(x, y);
    g.scale.set(0.2);
    this.layer.addChild(g);
    gsap.to(g.scale, { x: 1.4, y: 1.4, duration: 0.5, ease: 'power2.out' });
    gsap.to(g, { alpha: 0, duration: 0.5, ease: 'power1.in', onComplete: () => g.destroy() });
  }

  floatText(x: number, y: number, text: string, color: number, size = 30) {
    const t = new Text({
      text,
      style: {
        fontFamily: 'Bungee, Impact, sans-serif', fontSize: size, fill: color, letterSpacing: 1,
        stroke: { color: 0x0b0c10, width: Math.max(4, size / 6), join: 'round' },
      },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    t.scale.set(0.2);
    this.layer.addChild(t);
    const tl = gsap.timeline({ onComplete: () => t.destroy() });
    tl.to(t.scale, { x: 1.15, y: 1.15, duration: 0.16, ease: 'back.out(3)' })
      .to(t.scale, { x: 1, y: 1, duration: 0.12 })
      .to(t, { y: y - 70, duration: 0.9, ease: 'power1.out' }, 0.1)
      .to(t, { alpha: 0, duration: 0.35, ease: 'power1.in' }, 0.75);
  }

  /** Anúncio de fliperama no centro da tela: entra batendo, segura e some crescendo. */
  announce(text: string, color: number, opts: { delay?: number; hold?: number; shake?: number; size?: number; flash?: number } = {}) {
    const { width, height } = this.app.screen;
    const size = Math.min(width * 0.13, height * 0.16) * (opts.size ?? 1);
    const t = new Text({
      text,
      style: {
        fontFamily: 'Bungee, Impact, sans-serif', fontSize: size, fill: color, letterSpacing: 2,
        stroke: { color: 0x000000, width: size / 7, join: 'round' },
        dropShadow: { color: 0xff2a6d, distance: size / 12, angle: Math.PI / 4, blur: 0, alpha: 1 },
      },
    });
    t.anchor.set(0.5);
    t.position.set(width / 2, height * 0.42);
    t.alpha = 0;
    t.scale.set(3);
    this.layer.addChild(t);
    const hold = opts.hold ?? 0.6;
    gsap.timeline({ delay: opts.delay ?? 0, onComplete: () => t.destroy() })
      .to(t, { alpha: 1, duration: 0.05 })
      .to(t.scale, {
        x: 1, y: 1, duration: 0.22, ease: 'power4.in',
        onComplete: () => {
          this.shake(opts.shake ?? 8);
          if (opts.flash !== undefined) this.flash(opts.flash, 0.3);
          this.burst(width / 2, height * 0.42, [color, 0xffffff], 20, 520, { shape: 'shard', size: 5 });
        },
      })
      .to(t.scale, { x: 1.06, y: 1.06, duration: hold, ease: 'none' })
      .to(t.scale, { x: 1.5, y: 1.5, duration: 0.2, ease: 'power2.in' })
      .to(t, { alpha: 0, duration: 0.2 }, '<');
  }

  flash(color: number, alpha = 0.35) {
    const { width, height } = this.app.screen;
    const g = new Graphics().rect(-50, -50, width + 100, height + 100).fill(color);
    g.alpha = alpha;
    this.layer.addChild(g);
    gsap.to(g, { alpha: 0, duration: 0.45, ease: 'power2.out', onComplete: () => g.destroy() });
  }

  shake(amount: number) {
    if (reduceMotion()) return;
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  confetti() {
    const { width, height } = this.app.screen;
    const palette = [0xf2c14e, 0xe2413b, 0xf6f3ea, 0x6fb3ff, 0x9a7bea];
    for (let i = 0; i < 6; i++) {
      gsap.delayedCall(i * 0.12, () =>
        this.burst(width * (0.15 + Math.random() * 0.7), height * (0.2 + Math.random() * 0.4), palette, 34, 520, { gravity: 520, size: 6, shape: 'shard' }));
    }
  }
}
