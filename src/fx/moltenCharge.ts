import { Lights, PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Molten Lava Charge",
  desc: "Two churning molten magma globs coalescing in the caster's fist while heavy viscous lava drips onto the floor.",
  size: [56, 72],
  origin: [28, 24],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, charge: 0, groundDy: 18, seed: 73 },
};

interface FallingLavaDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  splatted: boolean;
  life: number;
  maxLife: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  charge?: number;
  groundDy?: number;
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const lights = new Lights();

  const CORE_WHITE = hex("#fff4bd");
  const CORE_GOLD = hex("#ffcf4d");
  const MAGMA_ORANGE = hex("#ff6914");
  const MAGMA_DEEP = hex("#c9260c");
  const CRUST_DARK = hex("#1c0c10");
  const CRUST_EDGE = hex("#3d1216");

  const drops: FallingLavaDrop[] = [];
  let t = 0;
  let dripAcc = 0;

  return {
    update(dt: number, opts?: { charge?: number; groundDy?: number }) {
      t += dt;
      const charge = Math.max(0, Math.min(1, opts?.charge ?? o.charge ?? 0));
      const groundDy = Math.max(8, Math.min(44, opts?.groundDy ?? o.groundDy ?? 18));

      const spin = t * (4.6 + charge * 3.8);
      const orbitR = 2.6 - charge * 1.05;
      const dripRate = 4.5 + charge * 7.5;
      dripAcc += dt * dripRate;

      while (dripAcc >= 1) {
        dripAcc -= 1;
        const side = R.chance(0.5) ? 1 : -1;
        const gx = Math.cos(spin) * orbitR * side;
        const gy = Math.sin(spin) * orbitR * ISO_SQUASH * side + 1.4;
        drops.push({
          x: gx + R.range(-0.8, 0.8),
          y: gy,
          vx: R.range(-4, 4),
          vy: R.range(6, 14),
          r: R.range(0.8, 1.3 + charge * 0.45),
          splatted: false,
          life: 0,
          maxLife: 0.48,
        });
      }

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        if (!d.splatted) {
          d.vy += 175 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.y >= groundDy) {
            d.y = groundDy + R.range(-0.8, 0.8);
            d.vy = 0;
            d.vx = 0;
            d.splatted = true;
            d.life = 0;
          }
        } else {
          d.life += dt;
          if (d.life >= d.maxLife) {
            drops.splice(i, 1);
          }
        }
      }

      lights.update(dt);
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
        ellipse(
          cx: number,
          cy: number,
          rx: number,
          ry: number,
          c: number | ((d: number, ang: number) => number),
          a?: number,
        ): void;
        line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
        dot(x: number, y: number, c: number, a?: number): void;
        glow(x: number, y: number, r: number, c: number, k: number): void;
      },
      _t: number,
      opts?: { charge?: number; groundDy?: number },
    ) {
      const charge = Math.max(0, Math.min(1, opts?.charge ?? o.charge ?? 0));
      const spin = t * (4.6 + charge * 3.8);
      const orbitR = 2.6 - charge * 1.05;
      const globR = 1.35 + charge * 1.3;

      // 1) Splatted tiny molten puddles cooling on the floor + falling stretched lava drops
      for (const d of drops) {
        if (d.splatted) {
          const u = d.life / d.maxLife;
          const fade = Math.max(0, 1 - u);
          const sr = d.r * (1.35 + u * 0.55);
          p.ellipse(d.x, d.y, sr * 1.35, sr * ISO_SQUASH * 1.35, CRUST_DARK, fade * 0.85);
          p.ellipse(
            d.x,
            d.y,
            sr * 0.9,
            sr * ISO_SQUASH * 0.9,
            u < 0.35 ? CORE_GOLD : u < 0.7 ? MAGMA_ORANGE : CRUST_EDGE,
            fade * 0.92,
          );
          if (u < 0.16) {
            p.dot(Math.round(d.x), Math.round(d.y - 1), WHITE, 1 - u / 0.16);
          }
        } else {
          const tailLen = Math.min(3.5, d.vy * 0.025);
          p.line(d.x, d.y - tailLen, d.x, d.y, MAGMA_DEEP, 0.88);
          p.circle(d.x, d.y, d.r, (rad) => (rad < 0.45 ? CORE_GOLD : MAGMA_ORANGE));
        }
      }

      // 2) Viscous glowing magma bridge linking the two churning lava spheres
      const xA = Math.cos(spin) * orbitR;
      const yA = Math.sin(spin) * orbitR * ISO_SQUASH;
      const xB = -xA;
      const yB = -yA;
      p.line(xA, yA, xB, yB, MAGMA_ORANGE, 0.85);
      p.circle(0, 0, globR * (0.45 + charge * 0.32), (rad) =>
        rad < 0.45 ? CORE_GOLD : MAGMA_ORANGE,
      );

      // 3) Twin sloshing molten magma globs ordered back-to-front
      const globs = [
        { x: xA, y: yA, phase: 0 },
        { x: xB, y: yB, phase: 1.9 },
      ].sort((a, b) => a.y - b.y);

      for (const g of globs) {
        const wob = globR * (0.94 + 0.09 * Math.sin(t * 14 + g.phase));
        p.circle(g.x, g.y, wob, (d, ang) => {
          const crust = Math.sin((ang + spin) * 3 + d * 4 + g.phase) * Math.cos(ang * 2 - spin);
          if (d < 0.3 + charge * 0.12) return crust > 0.25 ? CORE_WHITE : CORE_GOLD;
          if (d > 0.72 && crust > 0.18) return CRUST_DARK;
          if (d > 0.58 && crust > 0.06) return CRUST_EDGE;
          return d < 0.65 ? MAGMA_ORANGE : F[2];
        });
      }

      const pulse = 0.85 + 0.15 * Math.sin(t * 14 + TAU * 0.2);
      p.glow(0, 0, 7 + charge * 13, MAGMA_ORANGE, (0.36 + charge * 0.38) * pulse);
      p.glow(0, 0, 4 + charge * 5, CORE_GOLD, (0.22 + charge * 0.28) * pulse);
      lights.draw(p);
    },
  };
}
