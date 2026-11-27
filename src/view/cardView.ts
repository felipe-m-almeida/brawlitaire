import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { gsap } from 'gsap';
import { POWERS } from '../engine/powers';
import type { Card } from '../engine/types';
import { BASE_H, BASE_W, COLORS, RADIUS } from './textures';

type Mark = { kind: 'good' | 'bad' | 'hidden'; icon: string } | null;

function badge(color: number, textColor: number) {
  const c = new Container();
  const bg = new Graphics();
  const t = new Text({ text: '', style: { fontFamily: 'Inter, "Segoe UI", sans-serif', fontSize: 17, fontWeight: '800', fill: textColor } });
  t.anchor.set(0.5);
  c.addChild(bg, t);
  return { c, bg, t, color };
}

/** Uma carta na mesa: sombra, corpo que vira (frente/verso), marcas de poder e corrente. */
export class CardView extends Container {
  readonly body = new Container();
  private readonly shadow = new Graphics();
  private readonly aura = new Graphics();
  private readonly sprite: Sprite;
  private readonly power = badge(COLORS.gold, 0x1a1408);
  private readonly skull = badge(COLORS.curse, 0xffffff);
  private readonly chainLayer = new Container();
  private readonly chainText: Text;
  faceUp = false;
  baseScale = 1;
  private mark: Mark = null;
  private sprung = false;
  private chain = 0;

  constructor(readonly cardId: number, private front: Texture, private readonly backTex: Texture) {
    super();
    this.shadow.roundRect(-BASE_W / 2, -BASE_H / 2, BASE_W, BASE_H, RADIUS).fill({ color: 0x000000, alpha: 0.38 });
    this.shadow.position.set(2, 5);
    this.sprite = new Sprite(backTex);
    this.sprite.anchor.set(0.5);

    this.power.c.position.set(BASE_W / 2 - 19, -BASE_H / 2 + 19);
    this.skull.c.position.set(-BASE_W / 2 + 19, BASE_H / 2 - 19);
    this.drawBadge(this.power, COLORS.gold);
    this.drawBadge(this.skull, COLORS.curse);
    this.skull.t.text = '☠︎';

    const veil = new Graphics().roundRect(-BASE_W / 2, -BASE_H / 2, BASE_W, BASE_H, RADIUS).fill({ color: 0x1e143c, alpha: 0.62 });
    this.chainText = new Text({ text: '', style: { fontFamily: 'Bungee, Impact, sans-serif', fontSize: 24, fill: 0xffffff, align: 'center' } });
    this.chainText.anchor.set(0.5);
    this.chainLayer.addChild(veil, this.chainText);

    this.body.addChild(this.aura, this.sprite, this.power.c, this.skull.c, this.chainLayer);
    this.addChild(this.shadow, this.body);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.refresh();
  }

  private drawBadge(b: ReturnType<typeof badge>, color: number) {
    b.bg.clear().circle(0, 0, 15).fill(color).circle(0, 0, 15).stroke({ width: 2, color: 0x000000, alpha: 0.25 });
  }

  setScaleBase(s: number) {
    this.baseScale = s;
    this.scale.set(s);
  }

  setFace(up: boolean) {
    gsap.killTweensOf(this.body.scale);
    this.body.scale.set(1);
    this.faceUp = up;
    this.refresh();
  }

  flip(up: boolean, delay = 0) {
    if (this.faceUp === up) return;
    this.faceUp = up;
    gsap.killTweensOf(this.body.scale);
    gsap.timeline({ delay })
      .to(this.body.scale, { x: 0, y: 1.06, duration: 0.11, ease: 'power2.in', onComplete: () => this.refresh() })
      .to(this.body.scale, { x: 1, y: 1, duration: 0.22, ease: 'back.out(2.2)' });
  }

  setMarks(card: Card, seeCurses: boolean) {
    let mark: Mark = null;
    if (card.power) mark = { kind: POWERS[card.power].good ? 'good' : 'bad', icon: POWERS[card.power].icon };
    else if (card.curse && !card.curseSprung && seeCurses) mark = { kind: 'hidden', icon: '?' };
    this.mark = mark;
    this.sprung = card.curseSprung;
    this.chain = card.chain;
    this.refresh();
  }

  private refresh() {
    this.sprite.texture = this.faceUp ? this.front : this.backTex;
    const m = this.mark;
    const show = this.faceUp;
    this.power.c.visible = show && !!m;
    if (m) {
      this.drawBadge(this.power, m.kind === 'good' ? COLORS.gold : COLORS.curse);
      this.power.t.text = m.icon;
      this.power.t.style.fill = m.kind === 'good' ? 0x1a1408 : 0xffffff;
      this.power.t.style.fontSize = m.icon.length > 1 && m.icon !== '❄︎' ? 14 : 17;
    }
    this.skull.c.visible = show && this.sprung;
    this.aura.clear();
    if (show && m) {
      const color = m.kind === 'good' ? COLORS.gold : COLORS.curse;
      this.aura.roundRect(-BASE_W / 2 - 3, -BASE_H / 2 - 3, BASE_W + 6, BASE_H + 6, RADIUS + 3).stroke({ width: 4, color, alpha: 0.95 });
    }
    this.chainLayer.visible = show && this.chain > 0;
    this.chainText.text = `PRESA\n${this.chain}`;
  }

  lift(on: boolean) {
    const s = this.baseScale * (on ? 1.08 : 1);
    gsap.to(this.scale, { x: s, y: s, duration: 0.14, ease: 'power2.out' });
    gsap.to(this.shadow, { x: on ? 6 : 2, y: on ? 14 : 5, alpha: on ? 0.8 : 1, duration: 0.14 });
  }

  /** Balançada curta: lance recusado ou maldição. */
  wiggle(strength = 0.12) {
    gsap.killTweensOf(this, 'rotation');
    gsap.fromTo(this, { rotation: strength }, { rotation: 0, duration: 0.6, ease: 'elastic.out(1.2, 0.25)' });
  }

  get faceTexture(): Texture { return this.front; }

  /** Troca a arte da frente (versão normal ou compacta) mantendo o estado da carta. */
  setFront(tex: Texture) {
    if (this.front === tex) return;
    this.front = tex;
    this.refresh();
  }

  /** Empurrão no corpo da carta (golpe), sem mexer na posição da mesa. */
  knock(dx: number, dy: number) {
    gsap.killTweensOf(this.body.position);
    gsap.fromTo(this.body.position, { x: dx, y: dy }, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1.1, 0.3)' });
  }

  /** Achatamento: algo pesado caiu em cima. */
  squash() {
    gsap.killTweensOf(this.body.scale);
    gsap.fromTo(this.body.scale, { x: 1.18, y: 0.7 }, { x: 1, y: 1, duration: 0.7, ease: 'elastic.out(1.2, 0.3)' });
  }

  tintFor(color: number, seconds: number) {
    this.sprite.tint = color;
    gsap.delayedCall(seconds, () => { this.sprite.tint = 0xffffff; });
  }

  /** Pulso de destaque: poder ativado. */
  pop(tint?: number) {
    const s = this.baseScale;
    gsap.fromTo(this.scale, { x: s * 1.22, y: s * 1.22 }, { x: s, y: s, duration: 0.45, ease: 'back.out(3)' });
    if (tint !== undefined) {
      this.sprite.tint = tint;
      gsap.delayedCall(0.28, () => { this.sprite.tint = 0xffffff; });
    }
  }
}
