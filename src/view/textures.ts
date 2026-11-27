import { Container, Graphics, Text, type Renderer, type Texture } from 'pixi.js';
import { isRed } from '../engine/game';
import type { Suit } from '../engine/types';

export const BASE_W = 120;
export const BASE_H = 168;
export const RADIUS = 12;

export const COLORS = {
  gold: 0xf2c14e,
  curse: 0x9a7bea,
  red: 0xe2413b,
  paper: 0xf6f3ea,
  paperEdge: 0xcfc8b6,
  ink: 0x1d1f24,
  inkRed: 0xc4302b,
  back: 0x7d1f1c,
  backAlt: 0x962a25,
} as const;

export const SUIT_GLYPHS = ['♠', '♥', '♦', '♣'];
export const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export interface CardTextures {
  face(suit: Suit, rank: number): Texture;
  back: Texture;
}

const BODY = 'Inter, "Segoe UI", system-ui, sans-serif';
const DISPLAY = 'Anton, Impact, "Arial Narrow", sans-serif';

function label(text: string, size: number, color: number, family = BODY, weight: '400' | '800' = '800') {
  const t = new Text({ text, style: { fontFamily: family, fontSize: size, fontWeight: weight, fill: color } });
  t.anchor.set(0.5);
  return t;
}

function corner(rank: number, suit: Suit, color: number) {
  const c = new Container();
  const r = label(RANK_LABELS[rank], rank === 10 ? 24 : 28, color);
  const s = label(SUIT_GLYPHS[suit], 22, color);
  r.position.set(0, 0);
  s.position.set(0, 26);
  c.addChild(r, s);
  return c;
}

/* ---------- Figuras: Valete, Dama e Rei como lutadores ---------- */

const SKIN = 0xf0c9a0;
const HAIR = 0x3a2a20;
const GOLD = 0xd9a23a;
const OUT = 0x1d1f24;
const NAVY = 0x2b3550;
const GLOVE_RED = 0xd23a32;
const ERMINE = 0xf6f3ea;
/** Moldura da figura na carta; cada metade tem FRAME.w × HALF. */
const FRAME = { x: 33, y: 12, w: 54, h: 144 };
const HALF = 72;
const line = { width: 1.2, color: OUT };

function glove(g: Graphics, x: number, y: number, color: number) {
  g.roundRect(x - 7, y - 8, 14, 15, 6).fill(color).stroke(line);
  g.circle(x - 6, y - 1, 3.2).fill(color).stroke({ width: 1, color: OUT });
  g.rect(x - 6, y + 6, 12, 4).fill(ERMINE).stroke({ width: 1, color: OUT });
}

function head(g: Graphics, fierce: boolean) {
  g.rect(23, 46, 8, 9).fill(SKIN).stroke(line);
  g.circle(27, 38, 11).fill(SKIN).stroke(line);
  g.circle(23, 38.5, 1.4).fill(OUT).circle(31, 38.5, 1.4).fill(OUT);
  if (fierce) g.moveTo(19.5, 33.5).lineTo(25, 35.6).moveTo(34.5, 33.5).lineTo(29, 35.6).stroke({ width: 1.7, color: OUT });
  else g.moveTo(20.5, 35).lineTo(25, 34.4).moveTo(33.5, 35).lineTo(29, 34.4).stroke({ width: 1.1, color: OUT });
}

/** Meia figura (busto), desenhada numa caixa FRAME.w × HALF, com o peito encostado na linha do meio. */
function courtHalf(rank: number, suit: Suit): Container {
  const red = isRed(suit);
  const cloth = red ? COLORS.inkRed : NAVY;
  const gloveColor = red ? NAVY : GLOVE_RED;
  const tint = red ? 0xf4dcd6 : 0xdfe3ea;

  const c = new Container();
  const g = new Graphics();
  c.addChild(g);
  g.rect(0, 0, FRAME.w, HALF).fill(tint);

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
    g.rect(16, 28, 22, 3.6).fill(red ? NAVY : COLORS.inkRed).stroke({ width: 1, color: OUT });
    g.poly([38, 29, 47, 26, 45, 33]).fill(red ? NAVY : COLORS.inkRed).stroke({ width: 1, color: OUT });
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
    g.circle(27, 24, 1.9).fill(COLORS.inkRed).circle(20.5, 27.5, 1.2).fill(NAVY).circle(33.5, 27.5, 1.2).fill(NAVY);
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
  const color = isRed(suit) ? COLORS.inkRed : COLORS.ink;
  const panel = new Container();
  const top = courtHalf(rank, suit);
  top.position.set(FRAME.x, FRAME.y);
  const bottom = courtHalf(rank, suit);
  bottom.rotation = Math.PI;
  bottom.position.set(FRAME.x + FRAME.w, FRAME.y + FRAME.h);
  const border = new Graphics()
    .moveTo(FRAME.x, FRAME.y + HALF).lineTo(FRAME.x + FRAME.w, FRAME.y + HALF).stroke({ width: 1.5, color: GOLD })
    .roundRect(FRAME.x - 1, FRAME.y - 1, FRAME.w + 2, FRAME.h + 2, 5).stroke({ width: 2, color });
  const pipTop = label(SUIT_GLYPHS[suit], 13, color);
  pipTop.position.set(FRAME.x + 7, FRAME.y + 8);
  const pipBottom = label(SUIT_GLYPHS[suit], 13, color);
  pipBottom.position.set(FRAME.x + FRAME.w - 7, FRAME.y + FRAME.h - 8);
  pipBottom.rotation = Math.PI;
  panel.addChild(top, bottom, border, pipTop, pipBottom);
  return panel;
}

function buildFace(renderer: Renderer, suit: Suit, rank: number): Texture {
  const color = isRed(suit) ? COLORS.inkRed : COLORS.ink;
  const root = new Container();
  const bg = new Graphics()
    .roundRect(0, 0, BASE_W, BASE_H, RADIUS).fill(COLORS.paper)
    .roundRect(0.75, 0.75, BASE_W - 1.5, BASE_H - 1.5, RADIUS).stroke({ width: 1.5, color: COLORS.paperEdge });
  root.addChild(bg);

  const tl = corner(rank, suit, color);
  tl.position.set(19, 22);
  const br = corner(rank, suit, color);
  br.position.set(BASE_W - 19, BASE_H - 22);
  br.rotation = Math.PI;
  root.addChild(tl, br);

  if (rank > 10) {
    root.addChild(courtPanel(rank, suit));
  } else {
    const pip = label(SUIT_GLYPHS[suit], rank === 1 ? 74 : 60, color);
    pip.position.set(BASE_W / 2, BASE_H / 2 + 4);
    root.addChild(pip);
  }

  const tex = renderer.generateTexture({ target: root, resolution: 3, antialias: true });
  root.destroy({ children: true });
  return tex;
}

function buildBack(renderer: Renderer): Texture {
  const root = new Container();
  const g = new Graphics().roundRect(0, 0, BASE_W, BASE_H, RADIUS).fill(COLORS.back);
  const inset = 9;
  const step = 14;
  // Losangos dentro da moldura interna.
  for (let y = inset + step / 2; y < BASE_H - inset; y += step) {
    for (let x = inset + step / 2; x < BASE_W - inset; x += step) {
      const r = 4.5;
      if (x - r < inset || x + r > BASE_W - inset || y - r < inset || y + r > BASE_H - inset) continue;
      g.poly([x, y - r, x + r, y, x, y + r, x - r, y]).fill(COLORS.backAlt);
    }
  }
  g.roundRect(inset - 3, inset - 3, BASE_W - 2 * inset + 6, BASE_H - 2 * inset + 6, 8).stroke({ width: 3, color: COLORS.paper, alpha: 0.85 });
  g.roundRect(1, 1, BASE_W - 2, BASE_H - 2, RADIUS).stroke({ width: 2, color: COLORS.paper });
  g.circle(BASE_W / 2, BASE_H / 2, 22).fill(COLORS.paper);
  const mark = label('B', 30, COLORS.back, DISPLAY, '400');
  mark.position.set(BASE_W / 2, BASE_H / 2 + 1);
  root.addChild(g, mark);
  const tex = renderer.generateTexture({ target: root, resolution: 3, antialias: true });
  root.destroy({ children: true });
  return tex;
}

export function buildTextures(renderer: Renderer): CardTextures {
  const faces = new Map<string, Texture>();
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) faces.set(`${s}-${r}`, buildFace(renderer, s as Suit, r));
  return {
    face: (suit, rank) => faces.get(`${suit}-${rank}`)!,
    back: buildBack(renderer),
  };
}
