import { PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Recall Blade",
  desc: "Piercing royal-purple arcane dagger with planted ground-rune hum and blazing magenta-gold recall return.",
  size: [64, 48],
  origin: [32, 24],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.arcane,
    angle: 0,
    state: "fly" as "fly" | "planted_ground" | "planted_wall" | "recall",
    embedAge: 0,
    sideSign: 1,
    seed: 181,
  },
};

interface BladeSpark {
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
  angle?: number;
  state?: "fly" | "planted_ground" | "planted_wall" | "recall";
  embedAge?: number;
  sideSign?: number;
  seed: number;
}) {
  void fit(o.palette, 8);
  const R = new Rng(o.seed);

  const COL_EDGE = hex("#f5e8ff");
  const COL_BLADE = hex("#8c38ff");
  const COL_DEEP = hex("#45128a");
  const COL_MAGENTA = hex("#ff5ce6");
  const COL_GOLD = hex("#ffd966");

  const sparks: BladeSpark[] = [];
  let age = 0;
  let sparkAcc = 0;

  return {
    update(dt: number) {
      age += dt;
      const st = o.state ?? "fly";

      if (st === "planted_ground") {
        sparkAcc += dt * 12;
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          sparks.push({
            x: R.range(-4, 4),
            y: R.range(-1, 3),
            vx: R.range(-8, 8),
            vy: -R.range(14, 28),
            life: 0,
            maxLife: R.range(0.24, 0.44),
            gold: R.chance(0.2),
          });
        }
      } else if (st === "planted_wall") {
        sparkAcc += dt * 11;
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          sparks.push({
            x: R.range(0, 3.5),
            y: R.range(-2.2, 2.2),
            vx: -R.range(8, 22),
            vy: R.range(-10, 10),
            life: 0,
            maxLife: R.range(0.22, 0.4),
            gold: R.chance(0.25),
          });
        }
      } else {
        const rate = st === "recall" ? 56 : 30;
        sparkAcc += dt * rate;
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          sparks.push({
            x: -3,
            y: R.range(-1.8, 1.8),
            vx: -R.range(st === "recall" ? 80 : 48, st === "recall" ? 130 : 78),
            vy: R.range(-10, 10),
            life: 0,
            maxLife: R.range(0.14, 0.24),
            gold: st === "recall" ? R.chance(0.45) : R.chance(0.2),
          });
        }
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
      }
    },
    draw(p: {
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const st = o.state ?? "fly";
      const eAge = o.embedAge ?? 0;

      // 1) Slipstream / rising sparks
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const col = s.gold ? COL_GOLD : u < 0.4 ? WHITE : st === "recall" ? COL_MAGENTA : COL_BLADE;
        p.dot(s.x, s.y, col, (1 - u) * 0.92);
      }

      if (st === "planted_ground") {
        // Smooth fade-in of isometric arcane rune circle around base
        const ringReveal = Math.min(1, eAge / 0.22);
        const pulse = 0.72 + 0.28 * Math.sin(age * 6.5);
        const rx = 5.4;
        const ry = rx * ISO_SQUASH;
        const segs = 16;
        if (ringReveal > 0.02) {
          for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * TAU;
            const a1 = ((i + 1) / segs) * TAU;
            p.line(
              Math.cos(a0) * rx,
              Math.sin(a0) * ry + 3,
              Math.cos(a1) * rx,
              Math.sin(a1) * ry + 3,
              COL_BLADE,
              0.78 * pulse * ringReveal,
            );
          }
        }

        // Embedded diagonal dagger with damped impact twang, angled to match arrival side
        const twang = Math.sin(eAge * 56) * Math.exp(-eAge * 13) * 1.4;
        const vib = twang + Math.sin(age * 24) * 0.22;
        const sgn = (o.sideSign ?? 1) >= 0 ? 1 : -1;
        // Hilt & gold crossguard pointing away from arrival direction
        p.line(-2 * sgn + vib, -3, -3 * sgn + vib, -5.5, COL_DEEP, 1);
        p.dot(-3 * sgn + vib, -5.5, COL_GOLD, 1);
        p.line(-3.5 * sgn + vib, -1.5, 0.5 * sgn + vib, -4.5, COL_GOLD, 1);
        // Violet blade planted steeply down into (sgn, 3)
        p.line(-1.5 * sgn + vib, -3, 1 * sgn, 3, COL_BLADE, 1);
        p.line(-2 * sgn + vib, -2.5, 0.5 * sgn, 3, COL_EDGE, 0.95);
        p.dot(1 * sgn, 3, WHITE, 0.9 * pulse);

        p.glow(0, 0, 12, COL_BLADE, 0.45 * pulse);
        p.glow(0, 2, 6, COL_MAGENTA, 0.28 * pulse * ringReveal);
        return;
      }

      if (st === "planted_wall") {
        // Embedded horizontally/diagonally along +X directly into the stone wall face
        const pulse = 0.76 + 0.24 * Math.sin(age * 6.5);
        const twang = Math.sin(eAge * 56) * Math.exp(-eAge * 13) * 1.35 + Math.sin(age * 24) * 0.2;

        // Hilt & pommel quivering outside the masonry
        p.line(-6, twang, -2, twang * 0.55, COL_DEEP, 1);
        p.dot(-6, twang, COL_GOLD, 1);
        p.line(-2, -2.5 + twang * 0.5, -2, 2.5 + twang * 0.5, COL_GOLD, 1);

        // Exposed blade section burying tip cleanly at (+3, 0) inside wall stone
        p.line(-1, -1 + twang * 0.35, 3, 0, COL_EDGE, 1);
        p.line(-1, twang * 0.35, 3, 0, COL_BLADE, 1);
        p.line(-1, 1 + twang * 0.35, 3, 0, COL_DEEP, 0.9);
        p.dot(3, 0, WHITE, 0.92 * pulse);

        p.glow(2, 0, 10, COL_BLADE, 0.46 * pulse);
        p.glow(3, 0, 5, COL_MAGENTA, 0.32 * pulse);
        return;
      }

      // 2) Active flight ("fly" or blazing "recall") pointing along +X
      const isRecall = st === "recall";
      const trailLen = isRecall ? -15 : -9;
      p.line(-2, 0, trailLen, 0, isRecall ? COL_MAGENTA : COL_BLADE, isRecall ? 0.85 : 0.65);
      p.line(-2, 0, trailLen * 0.55, 0, isRecall ? COL_GOLD : COL_EDGE, 0.9);
      if (isRecall) {
        p.line(-1, -1.5, -11, -2.5, COL_MAGENTA, 0.55);
        p.line(-1, 1.5, -11, 2.5, COL_MAGENTA, 0.55);
      }

      // Dagger silhouette along +X: pommel (-5) -> guard (-2) -> glowing tip (+6)
      p.line(-5, 0, -2, 0, COL_DEEP, 1);
      p.dot(-5, 0, COL_GOLD, 1);
      p.line(-2, -2.5, -2, 2.5, COL_GOLD, 1);
      p.line(-1, -1, 4, -0.5, isRecall ? WHITE : COL_EDGE, 1);
      p.line(-1, 0, 6, 0, isRecall ? COL_MAGENTA : COL_BLADE, 1);
      p.line(-1, 1, 4, 0.5, COL_DEEP, 0.9);
      p.dot(6, 0, WHITE, 1);

      p.glow(1, 0, isRecall ? 16 : 11, isRecall ? COL_MAGENTA : COL_BLADE, isRecall ? 0.65 : 0.42);
      if (isRecall) {
        p.glow(2, 0, 8, COL_GOLD, 0.4);
      }
    },
  };
}
