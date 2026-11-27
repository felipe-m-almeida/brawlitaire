import { Container, Graphics, Text, type Application, type FederatedPointerEvent } from 'pixi.js';
import { gsap } from 'gsap';
import type { Dest, Game, Source } from '../engine/game';
import type { Card, GameEvent } from '../engine/types';
import { CardView } from './cardView';
import { Fx } from './fx';
import { Arena } from './arena';
import { abilitySound, sfx } from '../audio/sfx';
import { playAbility, type AbilityCtx, type AbilityId } from './abilityFx';
import { BASE_W, COLORS, type CardTextures } from './textures';

interface Layout {
  cw: number;
  ch: number;
  /** Carta pequena: usa a arte compacta. */
  compact: boolean;
  scale: number;
  colX: number[];
  topY: number;
  tabTop: number;
  up: number;
  down: number;
  bottom: number;
}

interface Target { x: number; y: number; z: number }

interface Drag {
  src: Source;
  ids: number[];
  startX: number;
  startY: number;
  offsets: { dx: number; dy: number }[];
  moved: boolean;
}

export interface BoardHooks {
  onEvents(ev: GameEvent[]): void;
  onEnd(result: 'win' | 'lose'): void;
  onReject(text: string): void;
  /** O "LUTE!" bateu: hora de começar a música. */
  onFight?(): void;
  /** A fase acabou (antes do painel): hora de parar a música. */
  onEndStart?(result: 'win' | 'lose'): void;
}

/** Mesa de jogo no PixiJS: posiciona as cartas, anima lances e traduz arrastar/clicar em ações do motor. */
export class Board {
  private readonly world = new Container();
  private readonly slots = new Graphics();
  private readonly slotLabels = new Container();
  private readonly stockHit = new Graphics();
  private readonly cardLayer = new Container();
  private readonly views = new Map<number, CardView>();
  readonly fx: Fx;
  private readonly arena: Arena;
  private game: Game | null = null;
  private L!: Layout;
  private drag: Drag | null = null;
  private lockedUntil = 0;

  constructor(private readonly app: Application, private readonly tex: CardTextures, private readonly hooks: BoardHooks) {
    this.cardLayer.sortableChildren = true;
    this.world.addChild(this.slots, this.slotLabels, this.stockHit, this.cardLayer);
    this.arena = new Arena(app);
    app.stage.addChild(this.arena.view, this.world);
    this.fx = new Fx(app, this.world);

    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('globalpointermove', e => this.onDragMove(e));
    app.stage.on('pointerup', () => this.onDragEnd());
    app.stage.on('pointerupoutside', () => this.onDragEnd());

    this.stockHit.eventMode = 'static';
    this.stockHit.cursor = 'pointer';
    this.stockHit.on('pointertap', () => this.draw());
  }

  /* ---------- Carga e layout ---------- */

  load(game: Game) {
    this.game = game;
    this.drag = null;
    for (const v of this.views.values()) { gsap.killTweensOf(v); v.destroy({ children: true }); }
    this.views.clear();
    this.L = this.computeLayout();
    this.drawSlots();

    const stockPos = this.stockPos();
    for (const card of game.piles().flat()) {
      const v = new CardView(card.id, this.tex.face(card.suit, card.rank, this.L.compact), this.tex.back);
      v.setScaleBase(this.L.scale);
      v.position.set(stockPos.x, stockPos.y);
      v.zIndex = 0;
      v.setFace(false);
      v.setMarks(card, game.state.mods.seeCurses);
      v.on('pointerdown', e => this.onCardDown(card.id, e));
      this.cardLayer.addChild(v);
      this.views.set(card.id, v);
    }

    // Distribuição: linha por linha, como na mesa de verdade.
    const order: Card[] = [];
    for (let row = 0; row < 7; row++) for (let col = row; col < 7; col++) order.push(game.state.tab[col][row]);
    const targets = this.targets();
    const step = 0.045;
    order.forEach((card, i) => {
      const v = this.views.get(card.id)!;
      const t = targets.get(card.id)!;
      v.zIndex = 500 + i;
      gsap.to(v, {
        x: t.x, y: t.y, duration: 0.42, delay: 0.15 + i * step, ease: 'power3.out',
        onStart: () => v.wiggle(0.18), onComplete: () => { v.zIndex = t.z; },
      });
      if (card.up) v.flip(true, 0.15 + i * step + 0.3);
    });
    for (const card of game.state.stock) {
      const v = this.views.get(card.id)!;
      const t = targets.get(card.id)!;
      v.position.set(t.x, t.y);
      v.zIndex = t.z;
    }
    const dealEnd = 0.15 + order.length * step + 0.5;
    const fightAt = Math.max(1.45, dealEnd - 0.2);
    this.fx.announce(`ROUND ${game.state.phase}`, 0xffffff, { delay: 0.25, hold: 0.55 });
    this.fx.announce('LUTE!', 0xffd23f, { delay: fightAt, hold: 0.4, shake: 12 });
    gsap.delayedCall(0.5, () => sfx.round());
    gsap.delayedCall(fightAt + 0.27, () => { sfx.fight(); this.hooks.onFight?.(); });
    order.forEach((_, i) => { if (i % 3 === 0) gsap.delayedCall(0.15 + i * step, () => sfx.draw()); });
    this.lockedUntil = performance.now() + Math.max(dealEnd, 1.9) * 1000;
  }

  /** Mesa vazia (arena e lugares das cartas), mostrada atrás da tela de início. */
  idle() {
    this.L = this.computeLayout();
    this.drawSlots();
  }

  /** Reposiciona tudo sem animação quando o tamanho da mesa muda de verdade. */
  relayout() {
    if (!this.game) { this.idle(); return; }
    const { width, height } = this.app.screen;
    if (width === this.laidOut.w && height === this.laidOut.h) return;
    this.L = this.computeLayout();
    this.drawSlots();
    const targets = this.targets();
    for (const card of this.game.piles().flat()) {
      const v = this.views.get(card.id)!;
      const t = targets.get(card.id)!;
      gsap.killTweensOf(v);
      v.rotation = 0;
      v.setScaleBase(this.L.scale);
      v.setFront(this.tex.face(card.suit, card.rank, this.L.compact));
      v.setFace(card.up);
      v.position.set(t.x, t.y);
      v.zIndex = t.z;
    }
  }

  private laidOut = { w: 0, h: 0 };

  private computeLayout(): Layout {
    const { width: w, height: h } = this.app.screen;
    this.laidOut = { w, h };
    this.arena.draw(w, h);
    // Tela estreita: margem e espaço mínimos entre colunas, para a carta ganhar cada pixel.
    const narrow = w < 520;
    const pad = narrow ? 4 : Math.max(10, Math.min(28, w * 0.025));
    const gap = narrow ? 3 : 14;
    let cw = Math.min(118, (w - 2 * pad - 6 * gap) / 7);
    cw = Math.min(cw, (h - 2 * pad) / (1.4 * 3.4));
    cw = Math.max(36, cw);
    const ch = cw * 1.4;
    // Carta pequena usa a arte compacta, com o número numa faixa alta no topo;
    // o leque abre o bastante para essa faixa aparecer inteira em cada carta da pilha.
    const compact = cw < 76;
    const total = cw * 7 + gap * 6;
    const left = (w - total) / 2;
    const colX = Array.from({ length: 7 }, (_, i) => left + cw / 2 + i * (cw + gap));
    const topY = pad + (narrow ? 6 : 0) + ch / 2;
    const tabTop = topY + ch / 2 + Math.max(narrow ? 12 : 16, ch * 0.2);
    return {
      cw, ch, compact, scale: cw / BASE_W, colX, topY, tabTop,
      up: ch * (compact ? 0.37 : 0.27), down: ch * (compact ? 0.1 : 0.12), bottom: h - pad,
    };
  }

  private stockPos() { return { x: this.L.colX[0], y: this.L.topY }; }

  private drawSlots() {
    const L = this.L;
    const g = this.slots.clear();
    this.slotLabels.removeChildren().forEach(c => c.destroy());
    // Lugares vazios em neon: magenta no monte e descarte, dourado na fundação, ciano no tableau.
    const slot = (x: number, y: number, text: string, color: number) => {
      const rect = [x - L.cw / 2, y - L.ch / 2, L.cw, L.ch, L.cw * 0.1] as const;
      g.roundRect(...rect).fill({ color: 0x07060d, alpha: 0.55 })
        .roundRect(...rect).stroke({ width: 7, color, alpha: 0.16 })
        .roundRect(...rect).stroke({ width: 2, color, alpha: 0.75 });
      if (!text) return;
      const t = new Text({ text, style: { fontFamily: 'Bungee, Impact, sans-serif', fontSize: L.cw * 0.34, fill: color } });
      t.alpha = 0.45;
      t.anchor.set(0.5);
      t.position.set(x, y);
      this.slotLabels.addChild(t);
    };
    slot(L.colX[0], L.topY, '↻', 0xff3fa4);
    slot(L.colX[1], L.topY, '', 0xff3fa4);
    for (let i = 0; i < 4; i++) slot(L.colX[3 + i], L.topY, 'A', 0xffd23f);
    for (let i = 0; i < 7; i++) slot(L.colX[i], L.tabTop + L.ch / 2, 'K', 0x3fd8ff);
    this.stockHit.clear()
      .roundRect(L.colX[0] - L.cw / 2, L.topY - L.ch / 2, L.cw, L.ch, L.cw * 0.1)
      .fill({ color: 0xffffff, alpha: 0.001 });
  }

  /** Posição final de cada carta conforme o estado do motor. */
  private targets(): Map<number, Target> {
    const s = this.game!.state;
    const L = this.L;
    const out = new Map<number, Target>();
    s.stock.forEach((c, i) => out.set(c.id, { x: L.colX[0] - Math.min(i, 12) * 0.25, y: L.topY - Math.min(i, 12) * 0.35, z: i }));
    const fanFrom = Math.max(0, s.waste.length - 3);
    s.waste.forEach((c, i) => {
      const off = i >= fanFrom ? (i - fanFrom) * L.cw * 0.22 : 0;
      out.set(c.id, { x: L.colX[1] + off, y: L.topY, z: 100 + i });
    });
    s.found.forEach((pile, f) => pile.forEach((c, i) => out.set(c.id, { x: L.colX[3 + f], y: L.topY, z: 200 + i })));
    s.tab.forEach((col, ci) => {
      const gaps = col.slice(0, -1).map(c => (c.up ? L.up : L.down));
      const need = gaps.reduce((a, b) => a + b, 0);
      const room = L.bottom - (L.tabTop + L.ch);
      const k = need > room && need > 0 ? Math.max(0.35, room / need) : 1;
      let y = L.tabTop + L.ch / 2;
      col.forEach((c, i) => {
        out.set(c.id, { x: L.colX[ci], y, z: 300 + i });
        y += (gaps[i] ?? 0) * k;
      });
    });
    return out;
  }

  /** Leva as cartas até onde o estado manda, com arco e balanço nas que acabaram de se mover. */
  private sync(ev: GameEvent[]) {
    const game = this.game!;
    const moved = new Set<number>();
    for (const e of ev) {
      if (e.type === 'move') e.cardIds.forEach(id => moved.add(id));
      if (e.type === 'draw') moved.add(e.cardId);
    }
    const shuffled = ev.some(e => e.type === 'shuffleStock' || e.type === 'recycle');
    const targets = this.targets();
    let order = 0;
    for (const pile of game.piles()) {
      for (const card of pile) {
        const v = this.views.get(card.id)!;
        const t = targets.get(card.id)!;
        v.setMarks(card, game.state.mods.seeCurses);
        const isMoved = moved.has(card.id);
        const delay = isMoved ? order++ * 0.035 : shuffled ? Math.random() * 0.2 : 0;
        if (Math.abs(v.x - t.x) > 0.5 || Math.abs(v.y - t.y) > 0.5) {
          gsap.killTweensOf(v, 'x,y');
          v.zIndex = isMoved ? 3000 + order : 1500 + t.z;
          const dir = Math.sign(t.x - v.x) || 1;
          gsap.to(v, {
            x: t.x, y: t.y, delay, duration: isMoved ? 0.4 : 0.32, ease: 'power3.out',
            onComplete: () => { v.zIndex = t.z; },
          });
          if (isMoved) {
            gsap.fromTo(v, { rotation: dir * 0.14 }, { rotation: 0, delay, duration: 0.7, ease: 'elastic.out(1, 0.35)' });
            v.lift(false);
          }
        } else {
          v.zIndex = t.z;
          if (v.scale.x !== v.baseScale) v.lift(false);
        }
        if (v.faceUp !== card.up) v.flip(card.up, isMoved ? 0.18 + delay : delay + 0.05);
      }
    }
  }

  /* ---------- Ações ---------- */

  private act(ev: GameEvent[] | null) {
    if (!ev) { this.sync([]); return; }
    this.sync(ev);
    this.playFx(ev);
    this.hooks.onEvents(ev);
    const end = ev.find(e => e.type === 'end');
    if (end && end.type === 'end') {
      this.lockedUntil = Number.POSITIVE_INFINITY;
      this.hooks.onEndStart?.(end.result);
      if (end.result === 'win') {
        gsap.delayedCall(0.5, () => this.fx.confetti());
        gsap.delayedCall(0.45, () => sfx.victory());
        this.fx.announce('VITÓRIA!', 0xffd23f, { delay: 0.45, hold: 0.8, shake: 14 });
      } else {
        gsap.delayedCall(0.5, () => sfx.knockout());
        this.fx.announce('K.O.', 0xe0262b, { delay: 0.35, hold: 0.9, shake: 24, size: 1.5, flash: 0xe0262b });
      }
      gsap.delayedCall(2.0, () => this.hooks.onEnd(end.result));
    }
  }

  /** Sons imediatos do lance; os de pontos e poderes tocam junto com a animação, em playFx. */
  private playMoveSounds(ev: GameEvent[]) {
    for (const e of ev) {
      if (e.type === 'move') sfx.place();
      if (e.type === 'draw') sfx.draw();
      if (e.type === 'recycle' || e.type === 'shuffleStock') sfx.shuffle();
      if (e.type === 'flip' && !ev.some(x => x.type === 'draw' && x.cardId === e.cardId)) gsap.delayedCall(0.2, () => sfx.flip());
      if (e.type === 'combo' && e.reset) sfx.comboBreak();
    }
  }

  draw() {
    if (!this.game || performance.now() < this.lockedUntil) return;
    const ev = this.game.draw();
    if (!ev.length) {
      const top = this.game.state.stock.at(-1) ?? this.game.state.waste.at(-1);
      if (top) this.views.get(top.id)?.wiggle();
      sfx.reject();
      this.hooks.onReject('O monte acabou e não há mais voltas.');
      return;
    }
    this.act(ev);
  }

  private playFx(ev: GameEvent[]) {
    const targets = this.targets();
    const at = (id: number) => targets.get(id) ?? { x: this.app.screen.width / 2, y: this.app.screen.height / 2, z: 0 };
    const L = this.L;
    let t = 0.22;
    let stack = 0;
    this.playMoveSounds(ev);
    const combo = this.game!.state.combo;
    for (const e of ev) {
      switch (e.type) {
        case 'score': {
          const p = at(e.cardId);
          const good = e.amount > 0;
          const size = e.kind === 'reveal' ? L.cw * 0.24 : L.cw * 0.34;
          const color = !good ? COLORS.curse : e.kind === 'found' || e.kind === 'power' ? COLORS.gold : 0xf6f3ea;
          const y = p.y - L.ch * 0.25 - stack * L.cw * 0.3;
          stack++;
          gsap.delayedCall(t, () => {
            if (e.kind === 'found') sfx.foundation(combo);
            else if (e.kind === 'move') sfx.score(combo);
            else if (e.kind === 'reveal') sfx.score(1);
            this.fx.floatText(p.x, y, `${good ? '+' : '−'}${Math.abs(e.amount)}`, color, size);
            if (e.kind === 'found') { this.fx.burst(p.x, p.y, [COLORS.gold, 0xfff2c4], 22, 360); this.fx.ring(p.x, p.y, COLORS.gold, L.cw * 0.6); }
            if (e.kind === 'move') this.fx.burst(p.x, p.y - L.ch * 0.3, 0xf6f3ea, 8, 200, { size: 3 });
          });
          t += 0.08;
          break;
        }
        case 'power': {
          const p = at(e.cardId);
          gsap.delayedCall(t, () => {
            abilitySound(e.power);
            playAbility(e.power, this.abilityCtx(p, e.cardId));
            this.fx.floatText(p.x, p.y - L.ch * 0.75, e.label.toUpperCase(), COLORS.gold, L.cw * 0.26);
          });
          t += 0.55;
          break;
        }
        case 'curse': {
          const p = at(e.cardId);
          const target = e.targetId !== undefined ? at(e.targetId) : undefined;
          gsap.delayedCall(t, () => {
            this.fx.smoke(p.x, p.y, COLORS.curse);
            abilitySound(e.curse);
            playAbility(e.curse, this.abilityCtx(p, e.cardId, target && e.targetId !== undefined ? { ...target, id: e.targetId } : undefined));
            this.fx.floatText(p.x, p.y - L.ch * 0.8, e.label.toUpperCase(), 0xd9ccff, L.cw * 0.24);
          });
          t += 0.8;
          break;
        }
        case 'shuffleStock':
          gsap.delayedCall(t, () => this.fx.shake(10));
          break;
        case 'combo':
          if (!e.reset) { const value = e.value; gsap.delayedCall(t, () => sfx.comboUp(value)); }
          break;
        default:
          break;
      }
    }
  }

  private abilityCtx(p: { x: number; y: number }, cardId: number, target?: { x: number; y: number; id: number }): AbilityCtx {
    const scoreEl = document.getElementById('score');
    const canvasBox = this.app.canvas.getBoundingClientRect();
    const scoreBox = scoreEl?.getBoundingClientRect();
    return {
      app: this.app,
      fx: this.fx,
      layer: this.fx.layer,
      x: p.x,
      y: p.y,
      cw: this.L.cw,
      ch: this.L.ch,
      view: this.views.get(cardId),
      target: target ? { x: target.x, y: target.y, view: this.views.get(target.id) } : undefined,
      stock: this.stockPos(),
      score: scoreBox
        ? { x: scoreBox.left + scoreBox.width / 2 - canvasBox.left, y: scoreBox.top + scoreBox.height / 2 - canvasBox.top }
        : { x: this.L.colX[3], y: -20 },
    };
  }

  /** Só para depuração: toca a animação de um poder ou maldição numa carta da mesa. */
  demo(id: AbilityId) {
    const s = this.game!.state;
    const tops = s.tab.map(c => c.at(-1)).filter((c): c is Card => !!c);
    const card = tops[2] ?? tops[0];
    const target = tops[3] ?? tops[0];
    const targets = this.targets();
    const p = targets.get(card.id)!;
    const q = targets.get(target.id)!;
    playAbility(id, this.abilityCtx(p, card.id, { x: q.x, y: q.y, id: target.id }));
  }

  /* ---------- Entrada: clique e arrasto ---------- */

  private onCardDown(id: number, e: FederatedPointerEvent) {
    const game = this.game;
    if (!game || game.state.result || performance.now() < this.lockedUntil) return;
    const loc = game.locate(id);
    if (!loc) return;
    if (loc.pile === 'stock') { this.draw(); return; }
    const src = game.sourceFor(id);
    if (!src) return;
    const ids = game.picked(src).map(c => c.id);
    const x = e.global.x, y = e.global.y;
    this.drag = {
      src, ids, startX: x, startY: y, moved: false,
      offsets: ids.map(i => { const v = this.views.get(i)!; return { dx: v.x - x, dy: v.y - y }; }),
    };
  }

  private onDragMove(e: FederatedPointerEvent) {
    const d = this.drag;
    if (!d) return;
    const x = e.global.x, y = e.global.y;
    if (!d.moved) {
      if (Math.hypot(x - d.startX, y - d.startY) < 7) return;
      if (this.game!.isLocked(d.src)) {
        this.views.get(d.ids[0])?.wiggle();
        sfx.reject();
        this.hooks.onReject('Carta presa: faça lances que pontuam para soltar.');
        this.drag = null;
        return;
      }
      d.moved = true;
      sfx.pick();
      d.ids.forEach((id, i) => {
        const v = this.views.get(id)!;
        gsap.killTweensOf(v, 'x,y,rotation');
        v.rotation = 0;
        v.zIndex = 5000 + i;
        v.lift(true);
      });
    }
    d.ids.forEach((id, i) => {
      const v = this.views.get(id)!;
      const o = d.offsets[i];
      v.position.set(x + o.dx, y + o.dy);
    });
  }

  private onDragEnd() {
    const d = this.drag;
    this.drag = null;
    if (!d || !this.game) return;
    const game = this.game;
    // Clique sem arrastar não joga a carta: o jogador escolhe o destino arrastando.
    if (!d.moved) return;
    const lead = this.views.get(d.ids[0])!;
    for (const dest of this.dropCandidates(lead.x, lead.y)) {
      if (game.canMove(d.src, dest)) { this.act(game.move(d.src, dest)); return; }
    }
    lead.wiggle(0.1);
    sfx.reject();
    this.sync([]);
  }

  /** Destinos ordenados pela área de sobreposição com a carta arrastada. */
  private dropCandidates(x: number, y: number): Dest[] {
    const L = this.L;
    const s = this.game!.state;
    const targets = this.targets();
    const overlap = (cx: number, top: number, bottom: number) => {
      const ox = Math.max(0, L.cw - Math.abs(x - cx));
      const oy = Math.max(0, Math.min(y + L.ch / 2, bottom) - Math.max(y - L.ch / 2, top));
      return ox * oy;
    };
    const scored: { dest: Dest; area: number }[] = [];
    for (let f = 0; f < 4; f++) {
      scored.push({ dest: { pile: 'found', index: f }, area: overlap(L.colX[3 + f], L.topY - L.ch / 2, L.topY + L.ch / 2) });
    }
    for (let i = 0; i < 7; i++) {
      const last = s.tab[i].at(-1);
      const lastY = last ? targets.get(last.id)!.y : L.tabTop + L.ch / 2;
      scored.push({ dest: { pile: 'tab', index: i }, area: overlap(L.colX[i], lastY - L.ch / 2, lastY + L.ch / 2) });
    }
    return scored.filter(c => c.area > 0).sort((a, b) => b.area - a.area).map(c => c.dest);
  }
}
