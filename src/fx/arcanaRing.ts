import { PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Arcana Ring",
  desc: "Spinning 2:1 isometric orchid-purple arcane ring that intensifies with orbiting glints after each ricochet.",
  size: [64, 48],
  origin: [32, 24],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.arcane, radius: 4.8, bounces: 0, vx: 0, vy: 0, seed: 163 },
};

interface RingSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gold: boolean;
}

export function create(o: {
  palette: readonly (string | number)[];
  radius?: number;
  bounces?: number;
  vx?: number;
  vy?: number;
  seed: number;
}) {
  void fit(o.palette, 8);
  const R = new Rng(o.seed);
  const R0 = o.radius ?? 4.8;

  const COL_BEVEL = hex("#4d148c");
  const COL_RIM = hex("#c44dff");
  const COL_MAGENTA = hex("#f06bff");
  const COL_SHEEN = hex("#f7d8ff");
  const COL_GOLD = hex("#ffe082");

  const sparks: RingSpark[] = [];
  let age = 0;
  let sparkAcc = 0;

  return {
    update(dt: number) {
      age += dt;
      const vx = o.vx ?? 0;
      const vy = o.vy ?? 0;
      const spd = Math.hypot(vx, vy);
      const bx = spd > 10 ? -vx / spd : 0;
      const by = spd > 10 ? -vy / spd : 0;
      const bounces = o.bounces ?? 0;

      sparkAcc += dt * (28 + bounces * 10);
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        const ang = R.range(0, TAU);
        sparks.push({
          x: Math.cos(ang) * R0 * 0.75,
          y: Math.sin(ang) * R0 * ISO_SQUASH * 0.75,
          vx: bx * R.range(36, 74) + R.range(-14, 14),
          vy: by * R.range(36, 74) + R.range(-8, 8),
          life: 0,
          maxLife: R.range(0.14, 0.24),
          gold: bounces > 0 && R.chance(0.45),
        });
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-3 * dt);
        s.vy *= Math.exp(-3 * dt);
      }
    },
    draw(p: {
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const bounces = o.bounces ?? 0;

      // 1) Trailing violet-gold sparks behind moving ring
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const col = s.gold ? COL_GOLD : u < 0.45 ? COL_MAGENTA : COL_RIM;
        p.dot(s.x, s.y, col, (1 - u) * 0.9);
      }

      // 2) Horizontal 2:1 isometric spinning energy hoop (outer bevel + glowing energy rim)
      const segs = 20;
      const rx = R0;
      const ry = R0 * ISO_SQUASH;
      const spin = age * (14 + bounces * 3.5);

      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * TAU;
        const a1 = ((i + 1) / segs) * TAU;
        const x0 = Math.cos(a0) * rx;
        const y0 = Math.sin(a0) * ry;
        const x1 = Math.cos(a1) * rx;
        const y1 = Math.sin(a1) * ry;

        p.line(x0, y0 + 1, x1, y1 + 1, COL_BEVEL, 0.9);
        const rimCol = Math.sin(a0 * 2 + spin) > 0.25 ? COL_MAGENTA : COL_RIM;
        p.line(x0, y0, x1, y1, rimCol, 1);
        if (Math.sin(a0 * 2 - spin) > 0.55) {
          p.dot(x0, y0, bounces > 0 ? COL_GOLD : COL_SHEEN, 0.95);
        }
      }

      // 3) 2 Fast-orbiting incandescent glints (turn gold after ricocheting!)
      for (let k = 0; k < 2; k++) {
        const a = spin + k * Math.PI;
        const gx = Math.cos(a) * rx;
        const gy = Math.sin(a) * ry;
        p.circle(gx, gy, 1.35, bounces > 0 ? COL_GOLD : COL_MAGENTA, 0.9);
        p.dot(gx, gy, WHITE, 1);
      }

      const boost = Math.min(1.0, 0.42 + bounces * 0.14);
      p.glow(0, 0, R0 * 2.5 + 4, bounces > 0 ? COL_MAGENTA : COL_RIM, boost);
      p.glow(0, 0, R0 * 1.2 + 2, bounces > 0 ? COL_GOLD : COL_SHEEN, boost * 0.6);
    },
  };
}
