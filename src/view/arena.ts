import { Container, Graphics, type Application } from 'pixi.js';
import { mulberry32 } from '../engine/rng';

/** Céu em faixas, do alto até o horizonte (degradê em degraus, como pixel art). */
const SKY = [0x0b0820, 0x110c2c, 0x18103a, 0x221448, 0x2e1756, 0x3d1a62, 0x4f1c69, 0x641d6a, 0x7b2066];
const NEON = 0xff2a6d;

/**
 * Fundo da mesa: arena de luta à noite. Fica fora do "world" da mesa, então não treme junto
 * com os golpes; só os holofotes e o neon se mexem.
 */
export class Arena {
  readonly view = new Container();
  private readonly back = new Graphics();
  private readonly lights = new Container();
  private readonly neon = new Graphics();
  private time = 0;

  constructor(app: Application) {
    this.view.addChild(this.back, this.neon, this.lights);
    app.ticker.add(t => this.tick(t.deltaMS / 1000));
  }

  draw(w: number, h: number) {
    const g = this.back.clear();
    const horizon = Math.round(h * 0.56);
    const band = horizon / SKY.length;
    SKY.forEach((c, i) => g.rect(0, Math.floor(i * band), w, Math.ceil(band) + 1).fill(c));

    // Sol listrado atrás da cidade
    const sunR = Math.min(w, h) * 0.2;
    const sunX = w / 2, sunY = horizon - sunR * 0.15;
    g.circle(sunX, sunY, sunR).fill({ color: 0xff6a3d, alpha: 0.55 });
    g.circle(sunX, sunY, sunR * 0.82).fill({ color: 0xffb03d, alpha: 0.35 });
    for (let i = 0; i < 6; i++) {
      const y = sunY - sunR * 0.1 + i * sunR * 0.16;
      g.rect(sunX - sunR, y, sunR * 2, 2 + i * 1.4).fill(SKY[SKY.length - 1 - Math.min(2, Math.floor(i / 2))]);
    }

    // Cidade em silhueta, com janelas acesas (sempre o mesmo desenho)
    const rng = mulberry32(1987);
    let x = -10;
    while (x < w + 10) {
      const bw = 28 + rng() * 52;
      const bh = h * (0.07 + rng() * 0.2);
      g.rect(x, horizon - bh, bw, bh).fill(0x0a0714);
      for (let wy = horizon - bh + 8; wy < horizon - 6; wy += 9) {
        for (let wx = x + 5; wx < x + bw - 6; wx += 8) {
          if (rng() < 0.28) g.rect(wx, wy, 3, 4).fill({ color: rng() < 0.7 ? 0xffd27a : 0x7fe3ff, alpha: 0.55 });
        }
      }
      x += bw + 2;
    }

    // Piso do ringue com grade em perspectiva
    g.rect(0, horizon, w, h - horizon).fill(0x120a1e);
    const vx = w / 2;
    for (let i = 1; i <= 10; i++) {
      const k = (i / 10) ** 2;
      const y = horizon + (h - horizon) * k;
      g.moveTo(0, y).lineTo(w, y);
    }
    for (let i = -12; i <= 12; i++) {
      g.moveTo(vx + i * (w / 40), horizon).lineTo(vx + i * (w / 6), h);
    }
    g.stroke({ width: 1.5, color: NEON, alpha: 0.28 });

    // Cordas do ringue e postes nos cantos
    const ropes = [0xe0262b, 0xf6f3ea, 0x1d3fa8];
    ropes.forEach((c, i) => {
      const y = horizon - h * 0.02 - i * h * 0.035;
      g.rect(0, y, w, 3).fill({ color: c, alpha: 0.55 });
    });
    for (const px of [w * 0.03, w * 0.97]) {
      g.rect(px - 5, horizon - h * 0.12, 10, h * 0.12 + 6).fill({ color: 0xc9ced6, alpha: 0.6 });
    }

    this.neon.clear().rect(0, horizon, w, 3).fill(NEON);

    // Holofotes
    this.lights.removeChildren().forEach(c => c.destroy());
    for (const side of [-1, 1]) {
      const beam = new Graphics()
        .poly([0, 0, -w * 0.12, h * 1.05, w * 0.12, h * 1.05])
        .fill({ color: 0xfff6d8, alpha: 0.06 });
      beam.position.set(w / 2 + side * w * 0.38, -10);
      beam.rotation = side * 0.35;
      (beam as Graphics & { side: number }).side = side;
      this.lights.addChild(beam);
    }
  }

  private tick(dt: number) {
    this.time += dt;
    this.lights.children.forEach(b => {
      const side = (b as Graphics & { side: number }).side;
      b.rotation = side * (0.35 + Math.sin(this.time * 0.6 + side) * 0.12);
    });
    // Neon do horizonte piscando de leve, como tubo velho
    const flicker = Math.sin(this.time * 7) > 0.97 ? 0.35 : 0.85 + Math.sin(this.time * 2) * 0.1;
    this.neon.alpha = flicker;
  }
}
