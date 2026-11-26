import { PAL, Rng, TAU, fit, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Flame Vortex",
  desc: "Two opposing spinning pinwheel flame jets erupting outward from orbiting twin fireballs.",
  size: [220, 170],
  origin: [110, 90],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.fire,
    radius: 24,
    orbitAngle: 0,
    seed: 211,
  },
};

interface PinwheelPuff {
  x: number;
  groundY: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  seed: number;
}

interface PinwheelSpark {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  radius?: number;
  orbitAngle?: number;
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const R0 = Math.max(10, o.radius ?? 24);

  const COL_CORE = hex("#fff8c4");
  const COL_GOLD = hex("#ffd24a");
  const COL_AMBER = hex("#ff9e22");
  const COL_ORANGE = hex("#ff6e14");
  const COL_DARK_ORG = hex("#d93810");
  const COL_CRIMSON = hex("#b51b0e");

  const puffs: PinwheelPuff[] = [];
  const sparks: PinwheelSpark[] = [];
  let age = 0;
  let puffAcc = 0;
  let sparkAcc = 0;
  let armFlip = 0;

  return {
    update(dt: number) {
      age += dt;
      const spinAngle = o.orbitAngle ?? age * 11.5;

      puffAcc += dt * 150;
      while (puffAcc >= 1) {
        puffAcc -= 1;
        armFlip = 1 - armFlip;
        const nozzleAngle = spinAngle + armFlip * Math.PI;
        const jetAngle = nozzleAngle + 0.42 + R.range(-0.18, 0.18);
        const spd = R.range(135, 195);
        puffs.push({
          x: Math.cos(nozzleAngle) * 14,
          groundY: Math.sin(nozzleAngle) * 14 * ISO_SQUASH,
          z: R.range(-1, 2),
          vx: Math.cos(jetAngle) * spd,
          vy: Math.sin(jetAngle) * spd,
          vz: R.range(6, 22),
          r0: R.range(2.2, 3.0),
          r1: R.range(5.5, 7.6),
          life: 0,
          maxLife: R.range(0.32, 0.48),
          seed: R.range(0, TAU),
        });
      }

      sparkAcc += dt * 42;
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        armFlip = 1 - armFlip;
        const nozzleAngle = spinAngle + armFlip * Math.PI;
        const jetAngle = nozzleAngle + 0.42 + R.range(-0.24, 0.24);
        const spd = R.range(170, 255);
        const x = Math.cos(nozzleAngle) * 14;
        const y = Math.sin(nozzleAngle) * 14 * ISO_SQUASH;
        sparks.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(jetAngle) * spd,
          vy: Math.sin(jetAngle) * spd * ISO_SQUASH - R.range(4, 16),
          life: 0,
          maxLife: R.range(0.22, 0.38),
        });
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-2.4 * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.vz = p.vz * Math.exp(-2.0 * dt) + 28 * dt;
        p.x += p.vx * dt;
        p.groundY += p.vy * ISO_SQUASH * dt;
        p.z += p.vz * dt;
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.px = s.x;
        s.py = s.y;
        const drag = Math.exp(-1.9 * dt);
        s.vx *= drag;
        s.vy = s.vy * drag - 12 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
    },
    draw(p: {
      circle(
        cx: number,
        cy: number,
        r: number,
        c: number | ((d: number, ang: number) => number),
        a?: number,
      ): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      puffs.sort((a, b) => a.groundY - b.groundY);

      // Pass 1: Outer crimson/dark-orange billowing flame envelope + licking tongues
      for (const f of puffs) {
        const u = f.life / f.maxLife;
        const px = f.x;
        const py = f.groundY - f.z;
        const r = f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.72);
        const sway = Math.sin(age * 22 + f.seed) * 1.45 * u;
        const fade = u > 0.74 ? 1 - (u - 0.74) / 0.26 : 1;

        p.circle(
          px,
          py,
          r,
          (d, ang) => {
            const jag = Math.sin(ang * 4 + f.seed + age * 18) * 0.18;
            return d + jag > 0.76 ? COL_CRIMSON : COL_DARK_ORG;
          },
          0.86 * fade,
        );
        if (u > 0.18) {
          p.circle(
            px + sway,
            py - r * 0.62,
            Math.max(1.1, r * 0.56),
            COL_DARK_ORG,
            0.76 * fade,
          );
        }
      }

      // Pass 2: Inner orange-amber spinning flame arms
      for (const f of puffs) {
        const u = f.life / f.maxLife;
        if (u >= 0.78) continue;
        const px = f.x;
        const py = f.groundY - f.z;
        const r = (f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.72)) * (0.76 - u * 0.18);
        if (r < 0.8) continue;
        const sway = Math.sin(age * 22 + f.seed) * 1.15 * u;
        const fade = u > 0.62 ? 1 - (u - 0.62) / 0.16 : 1;

        p.circle(
          px + sway * 0.35,
          py - r * 0.15,
          r,
          (d, ang) => {
            const flick = Math.sin(ang * 3 - age * 24 + f.seed) * 0.15;
            return d + flick < 0.45 ? COL_AMBER : COL_ORANGE;
          },
          0.95 * fade,
        );
        p.circle(
          px + sway,
          py - r * 0.72,
          Math.max(0.8, r * 0.42),
          u < 0.4 ? COL_AMBER : COL_ORANGE,
          0.84 * fade,
        );
      }

      // Pass 3: Incandescent white-gold hot core + outward streaking sparks
      for (const f of puffs) {
        const u = f.life / f.maxLife;
        if (u >= 0.46) continue;
        const px = f.x;
        const py = f.groundY - f.z;
        const r = (f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.6)) * (0.54 - u * 0.55);
        if (r < 0.6) continue;
        const fade = 1 - u / 0.46;
        p.circle(px, py, r, u < 0.18 ? COL_CORE : COL_GOLD, 0.96 * fade);
      }

      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const col = u < 0.38 ? COL_CORE : u < 0.72 ? F[5] : F[3];
        p.line(s.px, s.py, s.x, s.y, col, 1 - u);
      }

      const flick = 0.86 + 0.14 * Math.sin(age * 28);
      p.glow(0, 0, R0 * 1.85, COL_ORANGE, 0.56 * flick);
      p.glow(0, 0, R0 * 0.95, COL_GOLD, 0.36 * flick);
    },
  };
}
