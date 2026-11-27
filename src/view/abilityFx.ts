import { Container, Graphics, Sprite, Text, type Application } from 'pixi.js';
import { gsap } from 'gsap';
import type { CurseId, PowerId } from '../engine/types';
import type { CardView } from './cardView';
import type { Fx } from './fx';
import { COLORS } from './textures';

/** Onde e em quem a animação acontece. Coordenadas no espaço da mesa. */
export interface AbilityCtx {
  app: Application;
  fx: Fx;
  layer: Container;
  x: number;
  y: number;
  cw: number;
  ch: number;
  view?: CardView;
  /** Carta atingida, quando não é a própria (Contágio, Algema). */
  target?: { x: number; y: number; view?: CardView };
  stock: { x: number; y: number };
  /** Centro do placar de pontos, para o que rouba ou devolve pontos. */
  score: { x: number; y: number };
}

export type AbilityId = PowerId | CurseId;

const OUT = 0x1d1f24;
const STEEL = 0x9aa3ad;
const STEEL_DARK = 0x5b636d;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Peças de desenho ---------- */

function add<T extends Container>(c: AbilityCtx, o: T): T {
  c.layer.addChild(o);
  return o;
}

function drop(o: Container) {
  gsap.killTweensOf(o);
  gsap.killTweensOf(o.scale);
  if (!o.destroyed) o.destroy({ children: true });
}

/** Luva de boxe apontando para cima; gire para mudar a direção do golpe. */
function glove(size: number, color = COLORS.red): Graphics {
  const s = size;
  const g = new Graphics();
  g.roundRect(-s * 0.5, -s * 0.6, s, s * 1.0, s * 0.4).fill(color).stroke({ width: s * 0.06, color: OUT });
  g.roundRect(-s * 0.66, -s * 0.12, s * 0.32, s * 0.46, s * 0.16).fill(color).stroke({ width: s * 0.05, color: OUT });
  g.roundRect(-s * 0.44, s * 0.38, s * 0.88, s * 0.32, s * 0.08).fill(0xf6f3ea).stroke({ width: s * 0.05, color: OUT });
  g.roundRect(-s * 0.3, -s * 0.46, s * 0.22, s * 0.32, s * 0.1).fill({ color: 0xffffff, alpha: 0.35 });
  return g;
}

function star(points: number, outer: number, inner: number, fill: number, stroke = OUT): Graphics {
  const pts: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new Graphics().poly(pts).fill(fill).stroke({ width: Math.max(2, outer * 0.06), color: stroke });
}

function word(text: string, size: number, fill: number, stroke = OUT): Text {
  const t = new Text({
    text,
    style: { fontFamily: 'Bungee, Impact, sans-serif', fontSize: size, fill, stroke: { color: stroke, width: size / 7, join: 'round' } },
  });
  t.anchor.set(0.5);
  return t;
}

/** Explosão de quadrinho: estrela + onomatopeia. */
function impact(c: AbilityCtx, x: number, y: number, text: string, fill = 0xffd84a) {
  const s = star(10, c.cw * 0.55, c.cw * 0.3, fill, COLORS.red);
  s.position.set(x, y);
  s.scale.set(0.2);
  const w = word(text, c.cw * 0.3, 0xffffff, COLORS.red);
  w.position.set(x, y);
  w.scale.set(0.2);
  add(c, s);
  add(c, w);
  gsap.to(s.scale, { x: 1, y: 1, duration: 0.18, ease: 'back.out(3)' });
  gsap.to(s, { rotation: 0.3, alpha: 0, duration: 0.4, delay: 0.25, onComplete: () => drop(s) });
  gsap.to(w.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' });
  gsap.to(w, { alpha: 0, y: y - c.cw * 0.3, duration: 0.4, delay: 0.35, onComplete: () => drop(w) });
}

function coin(size: number): Graphics {
  return new Graphics()
    .circle(0, 0, size).fill(0xf2c14e).stroke({ width: size * 0.18, color: 0xb98320 })
    .circle(0, 0, size * 0.55).stroke({ width: size * 0.12, color: 0xfff2c4, alpha: 0.8 });
}

function anvil(w: number): Graphics {
  const h = w * 0.55;
  return new Graphics()
    .poly([-w * 0.5, -h * 0.5, w * 0.5, -h * 0.5, w * 0.36, -h * 0.1, w * 0.2, 0, w * 0.2, h * 0.3, w * 0.4, h * 0.5,
      -w * 0.4, h * 0.5, -w * 0.2, h * 0.3, -w * 0.2, 0, -w * 0.62, -h * 0.25])
    .fill(0x3b4048).stroke({ width: w * 0.04, color: 0x15171b })
    .rect(-w * 0.45, -h * 0.47, w * 0.85, h * 0.1).fill({ color: 0xffffff, alpha: 0.15 });
}

function chainLink(len: number, thick: number): Graphics {
  return new Graphics().roundRect(-len / 2, -thick / 2, len, thick, thick / 2).stroke({ width: thick * 0.32, color: STEEL })
    .roundRect(-len / 2, -thick / 2, len, thick, thick / 2).stroke({ width: thick * 0.1, color: STEEL_DARK });
}

/** Corrente de elos entre dois pontos, aparecendo elo por elo. */
function chainBetween(c: AbilityCtx, x1: number, y1: number, x2: number, y2: number, delay: number): Container {
  const box = add(c, new Container());
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const len = c.cw * 0.2;
  const n = Math.max(3, Math.floor(dist / (len * 0.75)));
  const a = Math.atan2(y2 - y1, x2 - x1);
  for (let i = 0; i <= n; i++) {
    const link = chainLink(len, len * 0.55);
    link.position.set(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n);
    link.rotation = a + (i % 2 ? Math.PI / 2 * 0.15 : 0);
    if (i % 2) link.scale.set(1, 0.55);
    link.alpha = 0;
    box.addChild(link);
    gsap.to(link, { alpha: 1, duration: 0.05, delay: delay + i * 0.025 });
  }
  return box;
}

/** Leva pontos (bolinhas) de um lugar a outro em curva. */
function stream(c: AbilityCtx, from: { x: number; y: number }, to: { x: number; y: number }, color: number, count: number, size: number) {
  for (let i = 0; i < count; i++) {
    const d = new Graphics().circle(0, 0, size * (0.7 + Math.random() * 0.6)).fill(color);
    d.position.set(from.x + (Math.random() - 0.5) * c.cw * 0.4, from.y + (Math.random() - 0.5) * c.cw * 0.2);
    add(c, d);
    // Arco por cima quando origem e destino estão na mesma altura; reta curvada de lado quando um está acima do outro.
    const level = Math.abs(from.y - to.y) < c.ch;
    const mid = {
      x: (from.x + to.x) / 2 + (Math.random() - 0.5) * c.cw * 1.6,
      y: level ? Math.min(from.y, to.y) - c.ch * 0.4 : (from.y + to.y) / 2,
    };
    const p = { t: 0 };
    const sx = d.x, sy = d.y;
    gsap.to(p, {
      t: 1, duration: 0.55 + Math.random() * 0.2, delay: i * 0.035, ease: 'power2.in',
      onUpdate: () => {
        const u = 1 - p.t;
        d.x = u * u * sx + 2 * u * p.t * mid.x + p.t * p.t * to.x;
        d.y = u * u * sy + 2 * u * p.t * mid.y + p.t * p.t * to.y;
      },
      onComplete: () => drop(d),
    });
  }
}

function cardFrame(c: AbilityCtx, x: number, y: number) {
  return { left: x - c.cw / 2, right: x + c.cw / 2, top: y - c.ch / 2, bottom: y + c.ch / 2 };
}

/* ---------- Poderes bons ---------- */

const soco = (c: AbilityCtx) => {
  const g = add(c, glove(c.cw * 0.75));
  g.rotation = Math.PI / 2;
  g.position.set(c.x - c.cw * 2.6, c.y);
  const lines = add(c, new Graphics());
  gsap.timeline()
    .to(g, {
      x: c.x - c.cw * 0.5, duration: 0.2, ease: 'power3.in',
      onUpdate: () => {
        lines.clear();
        for (let i = -1; i <= 1; i++) lines.rect(g.x - c.cw * 1.4, c.y + i * c.cw * 0.18 - 1.5, c.cw * 0.9, 3).fill({ color: 0xffffff, alpha: 0.6 });
      },
      onComplete: () => {
        lines.clear();
        impact(c, c.x - c.cw * 0.2, c.y - c.ch * 0.1, 'POW!');
        c.view?.knock(c.cw * 0.35, 0);
        c.fx.shake(7);
        c.fx.burst(c.x - c.cw * 0.3, c.y, [0xffd84a, 0xffffff], 14, 380, { shape: 'shard' });
      },
    })
    .to(g, { x: c.x - c.cw * 1.1, duration: 0.18, ease: 'power2.out' })
    .to(g, { alpha: 0, duration: 0.18, onComplete: () => { drop(g); drop(lines); } });
};

const gancho = (c: AbilityCtx) => {
  const g = add(c, glove(c.cw * 0.75));
  g.position.set(c.x + c.cw * 0.9, c.y + c.ch * 1.4);
  g.rotation = 0.7;
  gsap.timeline()
    .to(g, { x: c.x + c.cw * 0.1, y: c.y + c.ch * 0.35, rotation: 0, duration: 0.24, ease: 'power3.in' })
    .add(() => {
      impact(c, c.x, c.y + c.ch * 0.1, 'UP!');
      c.view?.knock(0, -c.ch * 0.25);
      c.fx.shake(6);
      for (let i = 0; i < 5; i++) c.fx.burst(c.x + (Math.random() - 0.5) * c.cw, c.y, 0xffffff, 3, 120, { gravity: -900, size: 2.5 });
    })
    .to(g, { y: c.y - c.ch * 0.1, duration: 0.15, ease: 'power2.out' })
    .to(g, { alpha: 0, duration: 0.2, onComplete: () => drop(g) });
};

const dobro = (c: AbilityCtx) => {
  if (!c.view) return;
  const ghost = add(c, new Sprite(c.view.faceTexture));
  ghost.anchor.set(0.5);
  ghost.scale.set(c.view.baseScale);
  ghost.position.set(c.x, c.y);
  ghost.tint = 0xffe08a;
  ghost.alpha = 0.75;
  gsap.timeline()
    .to(ghost, { x: c.x + c.cw * 0.7, rotation: 0.12, duration: 0.25, ease: 'power2.out' })
    .to(ghost, { x: c.x, rotation: 0, alpha: 0.2, duration: 0.2, ease: 'power3.in' })
    .add(() => {
      drop(ghost);
      c.fx.ring(c.x, c.y, COLORS.gold, c.cw * 0.7);
      const stamp = add(c, word('×2', c.cw * 0.8, COLORS.gold));
      stamp.position.set(c.x, c.y);
      stamp.rotation = -0.25;
      stamp.scale.set(2.6);
      stamp.alpha = 0;
      gsap.to(stamp, { alpha: 1, duration: 0.08 });
      gsap.to(stamp.scale, { x: 1, y: 1, duration: 0.22, ease: 'power4.in', onComplete: () => { c.fx.shake(5); c.view?.squash(); } });
      gsap.to(stamp, { alpha: 0, duration: 0.35, delay: 0.6, onComplete: () => drop(stamp) });
    });
};

const furia = (c: AbilityCtx) => {
  c.view?.tintFor(0xffb080, 0.7);
  const f = cardFrame(c, c.x, c.y);
  const colors = [0xff5a1f, 0xffb02e, 0xffe08a, 0xe2413b];
  for (let i = 0; i < 9; i++) {
    gsap.delayedCall(i * 0.07, () => {
      for (let k = 0; k < 3; k++) {
        c.fx.burst(f.left + Math.random() * c.cw, f.bottom - Math.random() * c.ch * 0.3, colors, 3, 90, { gravity: -650, size: 5 });
      }
    });
  }
  const glow = add(c, new Graphics().roundRect(-c.cw / 2 - 6, -c.ch / 2 - 6, c.cw + 12, c.ch + 12, c.cw * 0.14)
    .stroke({ width: 8, color: 0xff6a1f, alpha: 0.85 }));
  glow.position.set(c.x, c.y);
  gsap.fromTo(glow, { alpha: 0 }, { alpha: 1, duration: 0.12, yoyo: true, repeat: 5, onComplete: () => drop(glow) });
};

const ouro = (c: AbilityCtx) => {
  for (let i = 0; i < 12; i++) {
    const m = add(c, coin(c.cw * 0.16));
    const x = c.x + (Math.random() - 0.5) * c.cw * 1.2;
    m.position.set(x, c.y - c.ch * (1.4 + Math.random() * 0.6));
    gsap.to(m.scale, { x: 0.15, duration: 0.12, yoyo: true, repeat: 7, ease: 'sine.inOut' });
    gsap.to(m, {
      y: c.y + (Math.random() - 0.5) * c.ch * 0.4, duration: 0.5, delay: i * 0.04, ease: 'bounce.out',
      onComplete: () => {
        c.fx.burst(m.x, m.y, [0xfff2c4, 0xffffff], 4, 140, { size: 2 });
        gsap.to(m, { alpha: 0, duration: 0.25, delay: 0.1, onComplete: () => drop(m) });
      },
    });
  }
};

const folego = (c: AbilityCtx) => {
  const dots: Graphics[] = [];
  for (let i = 0; i < 14; i++) {
    const d = add(c, new Graphics().circle(0, 0, 2 + Math.random() * 2.5).fill(i % 2 ? 0xffffff : 0xbfe6ff));
    dots.push(d);
  }
  const p = { a: 0, r: c.cw * 0.95 };
  gsap.to(p, {
    a: Math.PI * 3, r: c.cw * 0.35, duration: 0.6, ease: 'power1.inOut',
    onUpdate: () => dots.forEach((d, i) => {
      const a = p.a + (i / dots.length) * Math.PI * 2;
      d.position.set(c.x + Math.cos(a) * p.r, c.y + Math.sin(a) * p.r * 1.2);
    }),
    onComplete: () => {
      dots.forEach((d, i) => gsap.to(d, {
        x: c.stock.x, y: c.stock.y, duration: 0.4, delay: i * 0.015, ease: 'power2.in',
        onComplete: () => {
          drop(d);
          if (i === dots.length - 1) {
            c.fx.ring(c.stock.x, c.stock.y, 0xbfe6ff, c.cw * 0.6);
            const plus = add(c, word('+1', c.cw * 0.4, 0xbfe6ff));
            plus.position.set(c.stock.x, c.stock.y);
            gsap.to(plus, { y: c.stock.y - c.ch * 0.5, alpha: 0, duration: 0.8, ease: 'power1.out', onComplete: () => drop(plus) });
          }
        },
      }));
    },
  });
};

const eco = (c: AbilityCtx) => {
  for (let i = 0; i < 4; i++) {
    gsap.delayedCall(i * 0.13, () => {
      const r = add(c, new Graphics().roundRect(-c.cw / 2, -c.ch / 2, c.cw, c.ch, c.cw * 0.1)
        .stroke({ width: 4, color: i % 2 ? COLORS.gold : 0xffffff }));
      r.position.set(c.x, c.y);
      gsap.to(r.scale, { x: 1.7, y: 1.5, duration: 0.6, ease: 'power2.out' });
      gsap.to(r, { alpha: 0, duration: 0.6, ease: 'power1.in', onComplete: () => drop(r) });
    });
  }
  c.view?.knock(c.cw * 0.06, 0);
};

/* ---------- Poderes ruins ---------- */

const gelo = (c: AbilityCtx) => {
  c.fx.flash(0x9fd8ff, 0.22);
  const ice = add(c, new Container());
  ice.position.set(c.x, c.y);
  const sheet = new Graphics().roundRect(-c.cw / 2, -c.ch / 2, c.cw, c.ch, c.cw * 0.1)
    .fill({ color: 0xcfeeff, alpha: 0.55 }).stroke({ width: 3, color: 0xffffff });
  const crystal = new Graphics();
  const r = c.cw * 0.38;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ex = Math.cos(a) * r, ey = Math.sin(a) * r;
    crystal.moveTo(0, 0).lineTo(ex, ey)
      .moveTo(ex * 0.6, ey * 0.6).lineTo(ex * 0.6 + Math.cos(a + 0.6) * r * 0.25, ey * 0.6 + Math.sin(a + 0.6) * r * 0.25)
      .moveTo(ex * 0.6, ey * 0.6).lineTo(ex * 0.6 + Math.cos(a - 0.6) * r * 0.25, ey * 0.6 + Math.sin(a - 0.6) * r * 0.25);
  }
  crystal.stroke({ width: 2.5, color: 0xffffff });
  ice.addChild(sheet, crystal);
  ice.scale.set(0.6);
  ice.alpha = 0;
  gsap.to(ice, { alpha: 1, duration: 0.18 });
  gsap.to(ice.scale, { x: 1.04, y: 1.04, duration: 0.25, ease: 'back.out(2)' });
  gsap.to(crystal, { rotation: Math.PI / 6, duration: 0.95 });
  c.view?.tintFor(0xbfe6ff, 1.1);
  c.fx.burst(c.x, c.y, [0xffffff, 0xbfe6ff], 18, 220, { gravity: 120, size: 3 });
  gsap.delayedCall(1.0, () => {
    c.fx.burst(c.x, c.y, [0xffffff, 0xcfeeff], 16, 300, { shape: 'shard', size: 4 });
    gsap.to(ice, { alpha: 0, duration: 0.2, onComplete: () => drop(ice) });
  });
  const combo = document.getElementById('comboStat');
  combo?.classList.add('frozen');
  setTimeout(() => combo?.classList.remove('frozen'), 1200);
};

const corrente = (c: AbilityCtx) => {
  const f = cardFrame(c, c.x, c.y);
  const m = c.cw * 0.25;
  const a = chainBetween(c, f.left - m, f.top - m, f.right + m, f.bottom + m, 0);
  const b = chainBetween(c, f.right + m, f.top - m, f.left - m, f.bottom + m, 0.15);
  gsap.delayedCall(0.45, () => {
    const lock = add(c, new Graphics()
      .roundRect(-c.cw * 0.16, -c.cw * 0.08, c.cw * 0.32, c.cw * 0.26, 4).fill(0xc9a227).stroke({ width: 2, color: OUT })
      .arc(0, -c.cw * 0.08, c.cw * 0.11, Math.PI, 0).stroke({ width: c.cw * 0.05, color: STEEL_DARK }));
    lock.position.set(c.x, c.y);
    lock.scale.set(2);
    gsap.to(lock.scale, { x: 1, y: 1, duration: 0.18, ease: 'power4.in', onComplete: () => { c.fx.shake(6); c.view?.wiggle(0.15); c.fx.burst(c.x, c.y, [0xffffff, STEEL], 10, 260, { shape: 'shard' }); } });
    gsap.delayedCall(0.9, () => [a, b, lock].forEach(o => gsap.to(o, { alpha: 0, duration: 0.3, onComplete: () => drop(o) })));
  });
};

/** Bigorna caindo numa carta: o Peso. */
function anvilOn(c: AbilityCtx, x: number, y: number, view?: CardView, delay = 0) {
  const a = add(c, anvil(c.cw * 0.9));
  a.position.set(x, y - c.ch * 2.2);
  a.alpha = 0;
  gsap.timeline({ delay })
    .to(a, { alpha: 1, duration: 0.05 })
    .to(a, {
      y: y - c.ch * 0.38, duration: 0.32, ease: 'power4.in',
      onComplete: () => {
        view?.squash();
        c.fx.shake(11);
        c.fx.burst(x - c.cw * 0.4, y - c.ch * 0.3, [0x8a8f98, 0xb8bcc4], 10, 260, { gravity: 300, size: 4 });
        c.fx.burst(x + c.cw * 0.4, y - c.ch * 0.3, [0x8a8f98, 0xb8bcc4], 10, 260, { gravity: 300, size: 4 });
        const t = add(c, word('PESO', c.cw * 0.28, 0xd9ccff));
        t.position.set(x, y + c.ch * 0.15);
        gsap.to(t, { alpha: 0, duration: 0.4, delay: 0.5, onComplete: () => drop(t) });
      },
    })
    .to(a, { y: y - c.ch * 0.45, duration: 0.12, ease: 'power2.out' })
    .to(a, { y: y - c.ch * 0.38, duration: 0.1, ease: 'power2.in' })
    .to(a, { alpha: 0, duration: 0.3, delay: 0.5, onComplete: () => drop(a) });
}

const peso = (c: AbilityCtx) => anvilOn(c, c.x, c.y, c.view);

/* ---------- Maldições surpresa ---------- */

const emboscada = (c: AbilityCtx) => {
  const { width, height } = c.app.screen;
  const shade = add(c, new Graphics().rect(-50, -50, width + 100, height + 100).fill(0x05040a));
  shade.alpha = 0;
  gsap.to(shade, { alpha: 0.5, duration: 0.12, yoyo: true, repeat: 1, repeatDelay: 0.35, onComplete: () => drop(shade) });
  const n = 7;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.3;
    const dist = Math.max(width, height) * 0.7;
    const sx = c.x + Math.cos(ang) * dist, sy = c.y + Math.sin(ang) * dist;
    const k = c.cw * 0.85;
    const blade = add(c, new Graphics()
      .poly([0, -k * 0.09, k * 0.75, 0, 0, k * 0.09]).fill(0xd8dde3).stroke({ width: 1, color: OUT })
      .rect(-k * 0.08, -k * 0.2, k * 0.08, k * 0.4).fill(0x3a2a20)
      .rect(-k * 0.42, -k * 0.06, k * 0.34, k * 0.12).fill(0x3a2a20));
    blade.position.set(sx, sy);
    blade.rotation = Math.atan2(c.y - sy, c.x - sx);
    const hitX = c.x - Math.cos(ang) * c.cw * 0.35, hitY = c.y - Math.sin(ang) * c.ch * 0.3;
    gsap.to(blade, {
      x: hitX, y: hitY, duration: 0.26, delay: 0.08 + i * 0.05, ease: 'power3.in',
      onComplete: () => {
        c.fx.burst(hitX, hitY, [COLORS.red, 0xffffff], 5, 200, { shape: 'shard', size: 3 });
        c.view?.knock(Math.cos(ang) * 6, Math.sin(ang) * 6);
        if (i === n - 1) { c.fx.flash(COLORS.red, 0.25); c.fx.shake(12); }
        gsap.to(blade, { alpha: 0, duration: 0.3, delay: 0.35, onComplete: () => drop(blade) });
      },
    });
  }
};

const terremoto = (c: AbilityCtx) => {
  const { width, height } = c.app.screen;
  c.fx.shake(26);
  const cracks = add(c, new Graphics());
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
    let x = c.x, y = c.y;
    cracks.moveTo(x, y);
    const steps = 9;
    const len = Math.max(width, height) * 0.09;
    for (let s = 0; s < steps; s++) {
      x += Math.cos(ang + (Math.random() - 0.5) * 1.1) * len;
      y += Math.sin(ang + (Math.random() - 0.5) * 1.1) * len;
      cracks.lineTo(x, y);
    }
  }
  cracks.stroke({ width: 5, color: 0x0b0907 }).stroke({ width: 1.5, color: 0x8a6a4a });
  cracks.alpha = 0;
  gsap.to(cracks, { alpha: 1, duration: 0.08 });
  gsap.to(cracks, { alpha: 0, duration: 0.5, delay: 1.0, onComplete: () => drop(cracks) });
  for (let i = 0; i < 8; i++) {
    gsap.delayedCall(i * 0.06, () =>
      c.fx.burst(Math.random() * width, height - 10, [0x7a5c3e, 0x5a4330, 0xa08060], 8, 260, { gravity: 600, size: 4 }));
  }
  const t = add(c, word('TERREMOTO', c.cw * 0.42, 0xe8c9a0));
  t.position.set(width / 2, height * 0.45);
  gsap.fromTo(t.scale, { x: 1.8, y: 1.8 }, { x: 1, y: 1, duration: 0.3, ease: 'power3.out' });
  gsap.to(t, { alpha: 0, duration: 0.4, delay: 0.9, onComplete: () => drop(t) });
};

const armadilha = (c: AbilityCtx) => {
  const w = c.cw * 1.4, h = c.ch * 0.42;
  const jaw = (dir: 1 | -1) => {
    const g = new Graphics();
    g.moveTo(-w / 2, 0).quadraticCurveTo(0, -dir * h * 1.6, w / 2, 0).stroke({ width: c.cw * 0.09, color: STEEL_DARK });
    const teeth: number[] = [];
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const tx = -w * 0.42 + (w * 0.84 * i) / n;
      teeth.push(tx - w * 0.04, -dir * h * 0.18, tx, dir * h * 0.12, tx + w * 0.04, -dir * h * 0.18);
    }
    for (let i = 0; i < teeth.length; i += 6) g.poly(teeth.slice(i, i + 6)).fill(STEEL).stroke({ width: 1, color: OUT });
    return g;
  };
  const top = add(c, jaw(1));
  const bottom = add(c, jaw(-1));
  top.position.set(c.x, c.y - c.ch * 0.9);
  bottom.position.set(c.x, c.y + c.ch * 0.9);
  top.alpha = bottom.alpha = 0;
  gsap.to([top, bottom], { alpha: 1, duration: 0.1 });
  gsap.to(top, { y: c.y - c.ch * 0.06, duration: 0.14, delay: 0.18, ease: 'power4.in' });
  gsap.to(bottom, {
    y: c.y + c.ch * 0.06, duration: 0.14, delay: 0.18, ease: 'power4.in',
    onComplete: () => {
      c.view?.squash();
      c.fx.shake(10);
      c.fx.burst(c.x, c.y, [0xffffff, 0xffb02e, STEEL], 20, 380, { shape: 'shard' });
      impact(c, c.x, c.y - c.ch * 0.55, 'SNAP!', 0xd9ccff);
      gsap.to([top, bottom], { alpha: 0, duration: 0.3, delay: 0.55, onComplete: () => { drop(top); drop(bottom); } });
    },
  });
};

const sanguessuga = (c: AbilityCtx) => {
  c.view?.tintFor(0xff8a8a, 1.0);
  stream(c, { x: c.score.x, y: Math.max(4, c.score.y) }, { x: c.x, y: c.y }, 0xd01f2b, 18, c.cw * 0.08);
  const scoreBox = document.getElementById('scoreBox');
  scoreBox?.classList.add('drained');
  setTimeout(() => scoreBox?.classList.remove('drained'), 900);
  gsap.delayedCall(0.6, () => {
    c.view?.squash();
    c.fx.burst(c.x, c.y, [0xb3121d, 0x5c0a10], 12, 200, { gravity: 500, size: 3.5 });
  });
};

const contagio = (c: AbilityCtx) => {
  const toxic = [0x7ed957, 0x3fa34d, 0xc4f0a0];
  for (let i = 0; i < 6; i++) {
    gsap.delayedCall(i * 0.06, () => c.fx.burst(c.x + (Math.random() - 0.5) * c.cw, c.y, toxic, 4, 80, { gravity: -260, size: 5 }));
  }
  c.view?.tintFor(0x9be37a, 0.8);
  if (c.target) {
    const t = c.target;
    gsap.delayedCall(0.3, () => stream(c, { x: c.x, y: c.y }, t, 0x7ed957, 14, c.cw * 0.06));
    gsap.delayedCall(0.85, () => { t.view?.tintFor(0x9be37a, 1.0); anvilOn(c, t.x, t.y, t.view); });
  }
};

const algema = (c: AbilityCtx) => {
  const t = c.target ?? { x: c.x, y: c.y, view: c.view };
  const r = c.cw * 0.2;
  const cuffs = add(c, new Container());
  const ring = (x: number) => new Graphics()
    .circle(x, 0, r).stroke({ width: r * 0.42, color: STEEL_DARK })
    .circle(x, 0, r).stroke({ width: r * 0.22, color: STEEL });
  cuffs.addChild(ring(-r * 1.6), ring(r * 1.6), chainLink(r * 1.6, r * 0.6));
  cuffs.position.set(t.x, t.y - c.ch * 1.6);
  cuffs.alpha = 0;
  gsap.timeline()
    .to(cuffs, { alpha: 1, duration: 0.06 })
    .to(cuffs, { y: t.y, rotation: 0.3, duration: 0.3, ease: 'power3.in' })
    .add(() => {
      gsap.fromTo(cuffs.scale, { x: 1.5, y: 1.5 }, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' });
      t.view?.wiggle(0.2);
      c.fx.shake(7);
      c.fx.burst(t.x, t.y, [0xffffff, STEEL], 12, 280, { shape: 'shard' });
      impact(c, t.x, t.y - c.ch * 0.55, 'CLACK!', 0xd9ccff);
    })
    .to(cuffs, { alpha: 0, duration: 0.3, delay: 0.7, onComplete: () => drop(cuffs) });
};

const ANIMS: Record<AbilityId, (c: AbilityCtx) => void> = {
  soco, gancho, dobro, furia, ouro, folego, eco,
  gelo, corrente, peso,
  emboscada, terremoto, armadilha, sanguessuga, contagio, algema,
};

/** Toca a animação do poder ou maldição. Com movimento reduzido, fica só o texto e as partículas leves. */
export function playAbility(id: AbilityId, ctx: AbilityCtx) {
  if (reduceMotion()) return;
  ANIMS[id]?.(ctx);
}
