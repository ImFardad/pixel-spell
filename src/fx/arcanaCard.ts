import { PAL, Rng, fit, hex } from "@pixelfx/core/index.js";

export const meta = {
  name: "Arcana Card",
  desc: "Razor-sharp spinning purple arcane playing card with gold pips, magenta diamond suit, and fading violet ribbon trail.",
  size: [72, 48],
  origin: [44, 24],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.arcane, angle: 0, seed: 149 },
};

interface TrailSparks {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gold: boolean;
}

export function create(o: { palette: readonly (string | number)[]; angle?: number; seed: number }) {
  void fit(o.palette, 8);
  const R = new Rng(o.seed);

  const COL_RIM = hex("#f2e6ff");
  const COL_VIOLET = hex("#6c2bd9");
  const COL_FACE = hex("#9c4dff");
  const COL_DIAMOND = hex("#ff66e0");
  const COL_GOLD = hex("#ffd966");
  const COL_TRAIL = hex("#b45cff");

  const sparks: TrailSparks[] = [];
  let age = 0;
  let sparkAcc = 0;

  return {
    update(dt: number) {
      age += dt;
      sparkAcc += dt * 42;
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        sparks.push({
          x: -3,
          y: R.range(-2.2, 2.2),
          vx: -R.range(48, 86),
          vy: R.range(-10, 10),
          life: 0,
          maxLife: R.range(0.14, 0.25),
          gold: R.chance(0.24),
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
      }
    },
    draw(p: {
      dot(x: number, y: number, c: number, a?: number): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      // 1) Sleek violet-magenta & gold ribbon sparkles strictly trailing behind (-x)
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const col = s.gold ? COL_GOLD : u < 0.4 ? COL_DIAMOND : COL_TRAIL;
        p.dot(s.x, s.y, col, (1 - u) * 0.9);
      }
      p.line(-2, 0, -10, 0, COL_TRAIL, 0.65);
      p.line(-2, 0, -6, 0, COL_DIAMOND, 0.85);

      // 2) Crisp pixel-art spinning playing card (3.1 x 4.3 half-extents)
      const spin = age * 28;
      const ca = Math.cos(spin);
      const sa = Math.sin(spin);
      const lim = 5;
      for (let py = -lim; py <= lim; py++) {
        for (let px = -lim; px <= lim; px++) {
          const u = px * ca + py * sa;
          const v = -px * sa + py * ca;
          const au = Math.abs(u);
          const av = Math.abs(v);
          if (au > 3.1 || av > 4.2) continue;

          let col: number;
          if (au + av * 0.72 <= 1.45) {
            col = COL_DIAMOND;
          } else if ((u > 1.3 && v < -2.3) || (u < -1.3 && v > 2.3)) {
            col = COL_GOLD;
          } else if (au > 2.25 || av > 3.35) {
            col = COL_RIM;
          } else {
            col = au < 1.3 && av < 2.2 ? COL_FACE : COL_VIOLET;
          }
          p.dot(px, py, col, 1);
        }
      }

      p.glow(0, 0, 12, COL_TRAIL, 0.45);
      p.glow(0, 0, 6, COL_DIAMOND, 0.35);
    },
  };
}
