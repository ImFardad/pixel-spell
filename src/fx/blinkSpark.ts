import { Lights, P, PAL, Particles, Rng, TAU, WHITE, fit } from "@pixelfx/core/index.js";

const CY = -16;

export const meta = {
  name: "Blink spark",
  desc: "Compact ring-free arcane spark puff for crisp teleport departure and arrival.",
  size: [96, 80],
  origin: [48, 60],
  duration: 0.45,
  loop: false,
  fps: 30,
  bg: "ground",
  options: { palette: PAL.arcane, seed: 19 },
};

export function create(o: { palette: readonly (string | number)[]; seed: number }) {
  const C = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [WHITE, C[6], C[5], C[4]] });
  const lights = new Lights();

  lights.add(0, CY, 34, C[5], 0.75, 0.2);
  lights.add(0, CY, 16, WHITE, 0.7, 0.08);

  const cols = [WHITE, C[6], C[5]];
  for (let i = 0; i < 12; i++) {
    const a = R.range(0, TAU);
    const sp = R.range(35, 95);
    const dn = Math.sin(a) > 0 ? 0.5 : 1.0;
    ps.spawn(
      i % 2 === 0 ? P.STAR : P.MOTE,
      R.range(-3, 3),
      CY + R.range(-4, 4),
      Math.cos(a) * sp,
      Math.sin(a) * sp * dn - 14,
      R.range(0.18, 0.36),
      R.pick(cols),
      R.range(0.7, 1.3),
    );
  }

  for (let i = 0; i < 6; i++) {
    const a = R.range(0, TAU);
    const sp = R.range(70, 145);
    ps.spawn(P.SPARK, 0, CY, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 10, R.range(0.14, 0.28));
  }

  let t = 0;
  return {
    update(dt: number) {
      t += dt;
      ps.update(dt);
      lights.update(dt);
    },
    draw(p: { glow(x: number, y: number, r: number, c: number, k: number): void }) {
      const fade = Math.max(0, 1 - t / 0.22);
      if (fade > 0) {
        p.glow(0, CY, 22, C[5], 0.45 * fade);
      }
      ps.draw(p);
      lights.draw(p);
    },
  };
}
