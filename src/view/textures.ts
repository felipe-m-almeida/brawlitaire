import { Container, Graphics, Text, type Renderer, type Texture } from 'pixi.js';
import { isRed } from '../engine/game';
import type { Suit } from '../engine/types';

export const BASE_W = 120;
export const BASE_H = 168;
export const RADIUS = 12;

/**
 * Paleta de fliperama: os naipes são os dois corners do ringue,
 * vermelho (copas e ouros) e azul (espadas e paus).
 */
export const COLORS = {
  gold: 0xffd23f,
  curse: 0xb38cff,
  red: 0xe0262b,
  paper: 0xfbf7ec,
  outline: 0x0d0b1a,
  ink: 0x1d3fa8,
  inkRed: 0xe0262b,
  back: 0x101330,
} as const;

export const SUIT_GLYPHS = ['♠', '♥', '♦', '♣'];
export const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export interface CardTextures {
  /** compact: versão para carta pequena (celular), com número e naipe grandes no topo. */
  face(suit: Suit, rank: number, compact?: boolean): Texture;
  back: Texture;
}

const BODY = 'Inter, "Segoe UI", system-ui, sans-serif';
const CHUNKY = 'Bungee, Impact, "Arial Black", sans-serif';
const OUT = COLORS.outline;

const suitColor = (suit: Suit) => (isRed(suit) ? COLORS.inkRed : COLORS.ink);

function label(text: string, size: number, color: number, family = BODY, weight: '400' | '800' = '800') {
  const t = new Text({ text, style: { fontFamily: family, fontSize: size, fontWeight: weight, fill: color } });
  t.anchor.set(0.5);
  return t;
}

/** Texto com sombra dura deslocada, no estilo de letreiro de fliperama. */
function punchText(text: string, size: number, color: number, family = CHUNKY, weight: '400' | '800' = '400', offset = 2) {
  const c = new Container();
  const shadow = label(text, size, OUT, family, weight);
  shadow.position.set(offset, offset);
  c.addChild(shadow, label(text, size, color, family, weight));
  return c;
}

function corner(rank: number, suit: Suit) {
  const color = suitColor(suit);
  const c = new Container();
  const r = punchText(RANK_LABELS[rank], rank === 10 ? 19 : 24, color);
  const s = punchText(SUIT_GLYPHS[suit], 19, color, BODY, '800', 1.5);
  s.position.set(0, 25);
  c.addChild(r, s);
  return c;
}

/** Retícula de quadrinho num canto do cartão (triângulo de pontos). */
function halftone(g: Graphics, color: number, fromRight: boolean, fromBottom: boolean) {
  const size = 58;
  for (let i = 0; i < size; i += 6) {
    for (let j = 0; j < size - i; j += 6) {
      const r = 1.9 * (1 - (i + j) / size) + 0.4;
      const x = fromRight ? BASE_W - 8 - j : 8 + j;
      const y = fromBottom ? BASE_H - 8 - i : 8 + i;
      g.circle(x, y, r).fill({ color, alpha: 0.16 });
    }
  }
}

function star(points: number, outer: number, inner: number) {
  const pts: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return pts;
}

/* ---------- Figuras: Valete, Dama e Rei como lutadores ---------- */

const SKIN = 0xf0c9a0;
const HAIR = 0x3a2a20;
const GOLD = 0xe0a92a;
const ERMINE = 0xfbf7ec;
/** Moldura da figura na carta; cada metade tem FRAME.w × HALF. */
const FRAME = { x: 33, y: 12, w: 54, h: 144 };
const HALF = 72;
const line = { width: 1.3, color: OUT };

function glove(g: Graphics, x: number, y: number, color: number) {
  g.roundRect(x - 7, y - 8, 14, 15, 6).fill(color).stroke(line);
  g.circle(x - 6, y - 1, 3.2).fill(color).stroke({ width: 1, color: OUT });
  g.rect(x - 6, y + 6, 12, 4).fill(ERMINE).stroke({ width: 1, color: OUT });
  g.roundRect(x - 4, y - 6, 3, 5, 1.5).fill({ color: 0xffffff, alpha: 0.4 });
}

function head(g: Graphics, fierce: boolean) {
  g.rect(23, 46, 8, 9).fill(SKIN).stroke(line);
  g.circle(27, 38, 11).fill(SKIN).stroke(line);
  g.circle(23, 38.5, 1.4).fill(OUT).circle(31, 38.5, 1.4).fill(OUT);
  if (fierce) g.moveTo(19.5, 33.5).lineTo(25, 35.6).moveTo(34.5, 33.5).lineTo(29, 35.6).stroke({ width: 1.8, color: OUT });
  else g.moveTo(20.5, 35).lineTo(25, 34.4).moveTo(33.5, 35).lineTo(29, 34.4).stroke({ width: 1.1, color: OUT });
}

/** Meia figura (busto) sobre raios de tela de seleção, numa caixa FRAME.w × HALF. */
function courtHalf(rank: number, suit: Suit): Container {
  const red = isRed(suit);
  const cloth = red ? COLORS.inkRed : COLORS.ink;
  const gloveColor = red ? COLORS.ink : COLORS.inkRed;
  const tint = red ? 0xffd9d2 : 0xd6e0ff;

  const c = new Container();
  const g = new Graphics();
  c.addChild(g);
  g.rect(0, 0, FRAME.w, HALF).fill(tint);
  // Raios saindo do peito da figura
  const cx = 27, cy = 60, R = 90, n = 14;
  for (let i = 0; i < n; i += 2) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    g.poly([cx, cy, cx + Math.cos(a0) * R, cy + Math.sin(a0) * R, cx + Math.cos(a1) * R, cy + Math.sin(a1) * R])
      .fill({ color: 0xffffff, alpha: 0.55 });
  }

  if (rank === 12) g.ellipse(27, 45, 15, 19).fill(HAIR).stroke(line);

  // Tronco e gola
  g.ellipse(27, 76, 25, 21).fill(cloth).stroke(line);
  if (rank === 13) {
    g.roundRect(5, 57, 44, 8, 4).fill(ERMINE).stroke(line);
    for (const x of [11, 19, 35, 43]) g.rect(x, 60, 1.6, 3).fill(OUT);
    // Cinturão de campeão atravessado no peito
    g.poly([6, 72, 44, 62, 47, 68, 9, 72]).fill(GOLD).stroke(line);
    g.circle(27, 67.5, 5).fill(GOLD).stroke(line);
    g.circle(27, 67.5, 2).fill(COLORS.inkRed);
  } else {
    g.poly([19, 57, 27, 69, 35, 57]).fill(GOLD).stroke(line);
  }

  head(g, rank !== 12);

  if (rank === 11) {
    // Cabelo espetado e faixa de lutador
    g.poly([16, 33, 16, 24, 20, 28, 23, 19, 27, 26, 31, 19, 34, 28, 38, 24, 38, 33, 34, 29, 20, 29]).fill(HAIR).stroke(line);
    const band = red ? COLORS.ink : COLORS.inkRed;
    g.rect(16, 28, 22, 3.6).fill(band).stroke({ width: 1, color: OUT });
    g.poly([38, 29, 47, 26, 45, 33]).fill(band).stroke({ width: 1, color: OUT });
    g.moveTo(24, 44.3).lineTo(30, 43.6).stroke({ width: 1.3, color: OUT });
    glove(g, 8, 47, gloveColor);
    glove(g, 46, 47, gloveColor);
  } else if (rank === 12) {
    // Franja, tiara, brincos e uma luva em guarda
    g.ellipse(27, 30, 11.5, 4.5).fill(HAIR);
    g.poly([18, 29, 20, 22, 23.5, 26.5, 27, 18.5, 30.5, 26.5, 34, 22, 36, 29]).fill(GOLD).stroke(line);
    g.circle(27, 24.5, 1.5).fill(COLORS.inkRed);
    g.circle(15.8, 42, 1.7).fill(GOLD).circle(38.2, 42, 1.7).fill(GOLD);
    g.moveTo(21, 37).lineTo(20, 35.8).moveTo(33, 37).lineTo(34, 35.8).stroke({ width: 0.9, color: OUT });
    g.ellipse(27, 44.6, 2.6, 1.3).fill(COLORS.inkRed);
    glove(g, 46, 47, gloveColor);
    glove(g, 8, 63, gloveColor);
  } else {
    // Coroa, barba e bigode
    g.poly([15.5, 30, 15.5, 18, 21, 23.5, 27, 14, 33, 23.5, 38.5, 18, 38.5, 30]).fill(GOLD).stroke(line);
    g.rect(15.5, 27, 23, 3).fill(0xb98320);
    g.circle(27, 24, 1.9).fill(COLORS.inkRed).circle(20.5, 27.5, 1.2).fill(COLORS.ink).circle(33.5, 27.5, 1.2).fill(COLORS.ink);
    g.poly([16.5, 40, 19.5, 50, 27, 55, 34.5, 50, 37.5, 40, 33, 45.5, 21, 45.5]).fill(HAIR).stroke(line);
    g.poly([20.5, 44.5, 27, 42, 33.5, 44.5, 27, 45.8]).fill(HAIR);
    glove(g, 6, 63, gloveColor);
    glove(g, 48, 63, gloveColor);
  }

  const mask = new Graphics().rect(0, 0, FRAME.w, HALF).fill(0xffffff);
  c.addChild(mask);
  c.mask = mask;
  return c;
}

function courtPanel(rank: number, suit: Suit): Container {
  const color = suitColor(suit);
  const panel = new Container();
  const top = courtHalf(rank, suit);
  top.position.set(FRAME.x, FRAME.y);
  const bottom = courtHalf(rank, suit);
  bottom.rotation = Math.PI;
  bottom.position.set(FRAME.x + FRAME.w, FRAME.y + FRAME.h);
  const border = new Graphics()
    .moveTo(FRAME.x, FRAME.y + HALF).lineTo(FRAME.x + FRAME.w, FRAME.y + HALF).stroke({ width: 2, color: OUT })
    .rect(FRAME.x - 1.5, FRAME.y - 1.5, FRAME.w + 3, FRAME.h + 3).stroke({ width: 3, color: OUT })
    .rect(FRAME.x + 1.5, FRAME.y + 1.5, FRAME.w - 3, FRAME.h - 3).stroke({ width: 1.2, color, alpha: 0.8 });
  panel.addChild(top, bottom, border);
  return panel;
}

/* ---------- Frente e verso ---------- */

function buildFace(renderer: Renderer, suit: Suit, rank: number): Texture {
  const color = suitColor(suit);
  const root = new Container();
  const bg = new Graphics().roundRect(0, 0, BASE_W, BASE_H, RADIUS).fill(COLORS.paper);
  halftone(bg, color, true, false);
  halftone(bg, color, false, true);
  bg.roundRect(6, 6, BASE_W - 12, BASE_H - 12, 7).stroke({ width: 1.5, color, alpha: 0.45 });
  bg.roundRect(1.75, 1.75, BASE_W - 3.5, BASE_H - 3.5, RADIUS - 1).stroke({ width: 3.5, color: OUT });
  root.addChild(bg);

  const tl = corner(rank, suit);
  tl.position.set(19, 21);
  const br = corner(rank, suit);
  br.position.set(BASE_W - 19, BASE_H - 21);
  br.rotation = Math.PI;
  root.addChild(tl, br);

  if (rank > 10) {
    root.addChild(courtPanel(rank, suit));
  } else if (rank === 1) {
    // Ás: naipe grande sobre uma explosão dourada
    const burst = new Graphics()
      .poly(star(12, 46, 30)).fill(COLORS.gold).stroke({ width: 3, color: OUT });
    burst.position.set(BASE_W / 2, BASE_H / 2 + 4);
    const pip = punchText(SUIT_GLYPHS[suit], 64, color, BODY, '800', 3);
    pip.position.set(BASE_W / 2, BASE_H / 2 + 4);
    root.addChild(burst, pip);
  } else {
    const pip = punchText(SUIT_GLYPHS[suit], 58, color, BODY, '800', 3);
    pip.position.set(BASE_W / 2, BASE_H / 2 + 4);
    root.addChild(pip);
  }

  const tex = renderer.generateTexture({ target: root, resolution: 3, antialias: true });
  root.destroy({ children: true });
  return tex;
}

/**
 * Carta para tela pequena. Numa pilha só aparece o topo de cada carta, então número e naipe
 * ocupam uma faixa alta no alto; o resto da carta mostra o naipe ou a figura.
 */
function buildCompactFace(renderer: Renderer, suit: Suit, rank: number): Texture {
  const color = suitColor(suit);
  const root = new Container();
  const bg = new Graphics().roundRect(0, 0, BASE_W, BASE_H, RADIUS).fill(COLORS.paper);
  halftone(bg, color, false, true);
  bg.roundRect(1.75, 1.75, BASE_W - 3.5, BASE_H - 3.5, RADIUS - 1).stroke({ width: 3.5, color: OUT });
  root.addChild(bg);

  // O canto direito fica livre para o selo de poder.
  const ten = rank === 10;
  const rankText = punchText(RANK_LABELS[rank], ten ? 34 : 48, color, CHUNKY, '400', 3);
  rankText.position.set(ten ? 30 : 29, 33);
  const suitText = punchText(SUIT_GLYPHS[suit], ten ? 34 : 40, color, BODY, '800', 2.5);
  suitText.position.set(ten ? 73 : 66, 32);
  root.addChild(rankText, suitText);

  if (rank > 10) {
    const fig = courtHalf(rank, suit);
    fig.scale.set(1.3);
    fig.position.set((BASE_W - FRAME.w * 1.3) / 2, BASE_H - 8 - HALF * 1.3);
    const frame = new Graphics()
      .rect(fig.x - 1.5, fig.y - 1.5, FRAME.w * 1.3 + 3, HALF * 1.3 + 3).stroke({ width: 3, color: OUT });
    root.addChild(fig, frame);
  } else if (rank === 1) {
    const burst = new Graphics().poly(star(12, 38, 25)).fill(COLORS.gold).stroke({ width: 3, color: OUT });
    burst.position.set(BASE_W / 2, 112);
    const pip = punchText(SUIT_GLYPHS[suit], 52, color, BODY, '800', 3);
    pip.position.set(BASE_W / 2, 112);
    root.addChild(burst, pip);
  } else {
    const pip = punchText(SUIT_GLYPHS[suit], 62, color, BODY, '800', 3);
    pip.position.set(BASE_W / 2, 114);
    root.addChild(pip);
  }

  const tex = renderer.generateTexture({ target: root, resolution: 2, antialias: true });
  root.destroy({ children: true });
  return tex;
}

function buildBack(renderer: Renderer): Texture {
  const W = BASE_W, H = BASE_H;
  const root = new Container();

  // Metade vermelha e metade azul, divididas na diagonal: os dois corners do ringue.
  const art = new Container();
  const g = new Graphics();
  g.rect(0, 0, W, H).fill(COLORS.ink);
  g.poly([0, 0, W, 0, W, H * 0.36, 0, H * 0.64]).fill(COLORS.inkRed);
  for (let y = 4; y < H; y += 7) {
    for (let x = 4 + ((y / 7) % 2) * 3.5; x < W; x += 7) g.circle(x, y, 1.3).fill({ color: 0x000000, alpha: 0.22 });
  }
  g.moveTo(0, H * 0.64).lineTo(W, H * 0.36).stroke({ width: 5, color: 0xffffff });
  art.addChild(g);
  const mask = new Graphics().roundRect(0, 0, W, H, RADIUS).fill(0xffffff);
  art.addChild(mask);
  art.mask = mask;

  const emblem = new Graphics()
    .poly(star(10, 34, 22)).fill(COLORS.gold).stroke({ width: 3, color: OUT })
    .circle(0, 0, 18).fill(COLORS.outline).stroke({ width: 2, color: 0xffffff });
  emblem.position.set(W / 2, H / 2);
  const mark = punchText('B', 22, COLORS.gold, CHUNKY, '400', 2);
  mark.position.set(W / 2, H / 2 + 1);

  const frame = new Graphics()
    .roundRect(7, 7, W - 14, H - 14, 7).stroke({ width: 2, color: 0xffffff, alpha: 0.85 })
    .roundRect(1.75, 1.75, W - 3.5, H - 3.5, RADIUS - 1).stroke({ width: 3.5, color: OUT });

  root.addChild(art, emblem, mark, frame);
  const tex = renderer.generateTexture({ target: root, resolution: 3, antialias: true });
  root.destroy({ children: true });
  return tex;
}

export function buildTextures(renderer: Renderer): CardTextures {
  const faces = new Map<string, Texture>();
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) faces.set(`${s}-${r}`, buildFace(renderer, s as Suit, r));
  // As compactas só são geradas na primeira vez que a tela fica pequena.
  const compact = new Map<string, Texture>();
  return {
    face: (suit, rank, small = false) => {
      const key = `${suit}-${rank}`;
      if (!small) return faces.get(key)!;
      if (!compact.has(key)) compact.set(key, buildCompactFace(renderer, suit, rank));
      return compact.get(key)!;
    },
    back: buildBack(renderer),
  };
}
