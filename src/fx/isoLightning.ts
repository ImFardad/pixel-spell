import { Lights, Rng, TAU, WHITE, fit, rng } from "@pixelfx/core/index.js";
import { VOLT, stroke, zigzag } from "@pixelfx/fx/lightning/_lib.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Iso Lightning",
  desc: "Instant crackling lightning arc from the caster's fist to the target with 3D isometric impact sparks.",
  size: [320, 260],
  origin: [160, 130],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "ground",
  options: { palette: VOLT, dx: 60, dy: 0, power: 1, seed: 71 },
};

interface Spark3D {
  gx: number;
  gy: number;
  z: number;
  pgx: number;
  pgy: number;
  pz: number;
  vgx: number;
  vgy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  dx?: number;
  dy?: number;
  power?: number;
  seed: number;
}) {
  const C = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const lights = new Lights();
  const sparks: Spark3D[] = [];

  let t = 0;
  let sparkAcc = 0;

  // Initial strike burst sparks at target
  const dx0 = o.dx ?? 60;
  const dy0 = o.dy ?? 0;
  for (let i = 0; i < 12; i++) {
    const a = R.range(0, TAU);
    const sp = R.range(45, 135);
    sparks.push({
      gx: dx0,
      gy: dy0 / ISO_SQUASH,
      z: 2,
      pgx: dx0,
      pgy: dy0 / ISO_SQUASH,
      pz: 2,
      vgx: Math.cos(a) * sp,
      vgy: Math.sin(a) * sp,
      vz: R.range(35, 115),
      life: 0,
      maxLife: R.range(0.12, 0.28),
    });
  }

  return {
    update(dt: number, opts?: { dx?: number; dy?: number; power?: number }) {
      t += dt;
      const dx = opts?.dx ?? o.dx ?? 60;
      const dy = opts?.dy ?? o.dy ?? 0;
      const pwr = opts?.power ?? o.power ?? 1;

      sparkAcc += dt * (42 * pwr);
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        const a = R.range(0, TAU);
        const sp = R.range(38, 120);
        const gyBase = dy / ISO_SQUASH;
        sparks.push({
          gx: dx,
          gy: gyBase,
          z: 2,
          pgx: dx,
          pgy: gyBase,
          pz: 2,
          vgx: Math.cos(a) * sp,
          vgy: Math.sin(a) * sp,
          vz: R.range(30, 95),
          life: 0,
          maxLife: R.range(0.1, 0.22),
        });
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.pgx = s.gx;
        s.pgy = s.gy;
        s.pz = s.z;
        s.vz -= 360 * dt;
        s.gx += s.vgx * dt;
        s.gy += s.vgy * dt;
        s.z += s.vz * dt;
        if (s.z <= 0) {
          s.z = 0;
          s.vz = Math.abs(s.vz) * 0.4;
          s.vgx *= 0.65;
          s.vgy *= 0.65;
        }
      }

      lights.update(dt);
    },
    draw(
      p: {
        circle(cx: number, cy: number, r: number, c: number, a?: number): void;
        ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a?: number): void;
        line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
        glow(x: number, y: number, r: number, c: number, k: number): void;
      },
      _t: number,
      opts?: { dx?: number; dy?: number; power?: number },
    ) {
      const dx = opts?.dx ?? o.dx ?? 60;
      const dy = opts?.dy ?? o.dy ?? 0;
      const pwr = opts?.power ?? o.power ?? 1;

      const dist = Math.hypot(dx, dy);
      const ex = dist < 12 ? (dx / (dist || 1)) * 12 : dx;
      const ey = dist < 12 ? (dy / (dist || 1)) * 12 : dy;

      const frameIdx = Math.floor(t * 24);
      const rMain = rng(o.seed, 17, frameIdx);
      const mainBolt = zigzag(rMain, 0, 0, ex, ey, 0.22, 0.36, 1, 0);

      // Flickering hero frame on initial strike + steady hum
      const isFlash = frameIdx % 5 === 0 && t < 0.1;
      const hum = 0.82 + 0.18 * Math.sin(t * 58);
      stroke(p, mainBolt, hum, C, 0.78 * pwr, { hero: isFlash, light: 0.45 });

      // Secondary thin crackle arc wrapping the main trunk
      const rSub = rng(o.seed, 53, Math.floor(t * 18));
      const subBolt = zigzag(rSub, 0, 0, ex, ey, 0.3, 0.15, 0.8, 1);
      stroke(p, subBolt, 0.52, C, 0.58 * pwr, { light: 0.22, a: 0.75 });

      // Emitter node at raised fist (0, 0)
      const pulse = 0.8 + 0.2 * Math.sin(t * 48);
      p.circle(0, 0, 2.2 * pwr * pulse, C[5]);
      p.circle(0, 0, 1.2 * pwr, WHITE);
      p.glow(0, 0, 11 * pwr, C[4], 0.55);

      // Strike node & isometric floor pool at destination (ex, ey)
      p.ellipse(ex, ey + 2, 7.5 * pwr, 7.5 * pwr * ISO_SQUASH, C[4], 0.42);
      p.circle(ex, ey, 2.8 * pwr * pulse, C[5]);
      p.circle(ex, ey, 1.5 * pwr, WHITE);
      p.glow(ex, ey, 18 * pwr, C[4], 0.65);

      // 3D isometric sparks bouncing off the target tile
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const sx = s.gx;
        const sy = s.gy * ISO_SQUASH - s.z;
        const psx = s.pgx;
        const psy = s.pgy * ISO_SQUASH - s.pz;
        p.line(psx, psy, sx, sy, u < 0.35 ? WHITE : C[5], 1 - u);
      }

      lights.draw(p);
    },
  };
}
