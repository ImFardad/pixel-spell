import { PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Venom Pour",
  desc: "Uncorked glass potion bottle pouring a glowing lime-green venom stream onto the floor that whips outward with sudden turns.",
  size: [64, 72],
  origin: [32, 20],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, groundDy: 18, flingX: 0, flingY: 0, facingX: 1, seed: 179 },
};

interface PourDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  groundDy?: number;
  flingX?: number;
  flingY?: number;
  facingX?: number;
  seed: number;
}) {
  fit(o.palette, 8);
  const R = new Rng(o.seed);

  const GLASS_OUTLINE = hex("#0f2618");
  const GLASS_RIM = hex("#bff8ff");
  const ACID_CORE = hex("#d8ff78");
  const ACID_BRIGHT = hex("#6eff42");
  const ACID_DEEP = hex("#1b8732");

  const drops: PourDrop[] = [];
  let t = 0;
  let dropAcc = 0;

  return {
    update(dt: number, opts?: { groundDy?: number; flingX?: number; flingY?: number; facingX?: number }) {
      t += dt;
      const groundDy = Math.max(8, Math.min(44, opts?.groundDy ?? o.groundDy ?? 18));
      const flingX = Math.max(-18, Math.min(18, opts?.flingX ?? o.flingX ?? 0));
      const flingY = Math.max(-10, Math.min(10, opts?.flingY ?? o.flingY ?? 0));
      const f = (opts?.facingX ?? o.facingX ?? 1) >= 0 ? 1 : -1;

      dropAcc += dt * (18 + Math.min(20, Math.hypot(flingX, flingY) * 1.4));
      while (dropAcc >= 1) {
        dropAcc -= 1;
        const atBottom = R.chance(0.45);
        drops.push({
          x: atBottom ? flingX + R.range(-3, 3) : 2.6 * f + R.range(-1.1, 1.1),
          y: atBottom ? groundDy + flingY * ISO_SQUASH : 1.8,
          vx: atBottom ? R.range(-18, 18) + flingX * 1.4 : flingX * 1.8 + R.range(-5, 5),
          vy: atBottom ? -R.range(8, 16) : R.range(16, 30) + flingY,
          r: R.range(0.65, 1.25),
          life: 0,
          maxLife: atBottom ? R.range(0.18, 0.3) : R.range(0.22, 0.36),
        });
      }

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          drops.splice(i, 1);
          continue;
        }
        d.vy += 120 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
    },
    draw(
      p: {
        circle(
          cx: number,
          cy: number,
          r: number,
          c: number | ((d: number, ang: number) => number),
          a?: number,
        ): void;
        dot(x: number, y: number, c: number, a?: number): void;
        line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
        glow(x: number, y: number, r: number, c: number, k: number): void;
      },
      _t?: number,
      opts?: { groundDy?: number; flingX?: number; flingY?: number; facingX?: number },
    ) {
      const groundDy = Math.max(8, Math.min(44, opts?.groundDy ?? o.groundDy ?? 18));
      const flingX = Math.max(-18, Math.min(18, opts?.flingX ?? o.flingX ?? 0));
      const flingY = Math.max(-10, Math.min(10, opts?.flingY ?? o.flingY ?? 0));
      const f = (opts?.facingX ?? o.facingX ?? 1) >= 0 ? 1 : -1;

      // 1) Continuous glugging stream from downward-tilted bottle mouth onto floor
      const mouthX = 2.6 * f;
      const mouthY = 1.6;
      const endX = flingX;
      const endY = groundDy + flingY * ISO_SQUASH;
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const glug = Math.sin(t * 18 - u * 5.2) * 0.45;
        const px = mouthX + (endX - mouthX) * u + Math.sin(u * Math.PI) * flingX * 0.25 + glug;
        const py = mouthY + (endY - mouthY) * (u * 0.85 + 0.15 * u * u);
        const r = Math.max(0.75, (1.45 - u * 0.45) + glug * 0.25);
        p.circle(px, py, r, u < 0.25 ? ACID_CORE : u < 0.75 ? ACID_BRIGHT : ACID_DEEP, 0.92);
      }

      // Small floor splash glow where stream hits
      const pulse = 0.85 + 0.15 * Math.sin(t * 14 + TAU * 0.2);
      p.glow(endX, endY, 6.2, ACID_BRIGHT, 0.4 * pulse);

      // 2) Flying acid droplets
      for (const d of drops) {
        const u = d.life / d.maxLife;
        const col = u < 0.35 ? ACID_CORE : u < 0.7 ? ACID_BRIGHT : ACID_DEEP;
        p.circle(d.x, d.y, d.r * (1 - 0.3 * u), col, 0.9 * (1 - u * 0.5));
      }

      // 3) Uncorked pixel-art potion flask pointed forward & tilted downward
      const bx = -1.8 * f;
      const by = -2.2 + Math.sin(t * 9) * 0.4;
      const bellyR = 3.1;
      p.circle(bx, by, bellyR + 0.7, GLASS_OUTLINE, 0.94);
      p.circle(bx, by, bellyR, (d, ang) => {
        if (d > 0.76) return GLASS_RIM;
        const slosh = Math.sin(ang * 2 + t * 14) * 0.18;
        return d + slosh < 0.38 ? ACID_CORE : d + slosh < 0.7 ? ACID_BRIGHT : ACID_DEEP;
      });
      p.line(bx + 1.4 * f, by + 1.2, mouthX, mouthY, GLASS_RIM, 0.95);
      p.dot(Math.round(mouthX), Math.round(mouthY), ACID_CORE, 0.95);
      p.dot(Math.round(bx - 1.1 * f), Math.round(by - 1.2), WHITE, 0.94);
      p.glow(bx, by, 6.2, ACID_BRIGHT, 0.4 * pulse);
    },
  };
}
