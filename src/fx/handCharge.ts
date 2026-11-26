import { Lights, P, PAL, Particles, Rng, TAU, WHITE, fit } from "@pixelfx/core/index.js";

export const meta = {
  name: "Hand fire charge",
  desc: "Dynamic fiery charge orb growing on the golem's raised fist as the player holds to charge.",
  size: [64, 64],
  origin: [32, 32],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, charge: 0, seed: 37 },
};

export function create(o: { palette: readonly (string | number)[]; charge?: number; seed: number }) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const ps = new Particles({ rng: R, ground: () => 999, sparks: [WHITE, F[7], F[6], F[4]] });
  const lights = new Lights();

  let t = 0;
  let spawnAcc = 0;

  return {
    update(dt: number, opts?: { charge?: number }) {
      t += dt;
      const charge = Math.max(0, Math.min(1, opts?.charge ?? o.charge ?? 0));
      const spawnRate = 28 + charge * 48;
      spawnAcc += dt * spawnRate;

      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        const a = R.range(0, TAU);
        const d = R.range(6, 12 + charge * 8);
        const life = R.range(0.08, 0.14);
        const speed = d / life;
        ps.spawn(
          P.STREAK,
          Math.cos(a) * d,
          Math.sin(a) * d,
          -Math.cos(a) * speed,
          -Math.sin(a) * speed,
          life,
          charge > 0.65 && R.chance(0.45) ? F[7] : R.chance(0.5) ? F[6] : F[4],
        );
      }

      ps.update(dt);
      lights.update(dt);
    },
    draw(
      p: {
        circle(x: number, y: number, r: number, c: number | ((d: number, ang: number) => number)): void;
        glow(x: number, y: number, r: number, c: number, k: number): void;
      },
      _t: number,
      opts?: { charge?: number },
    ) {
      const charge = Math.max(0, Math.min(1, opts?.charge ?? o.charge ?? 0));
      const pulse = 1 + 0.08 * Math.sin(t * (18 + charge * 16));
      const r = (1.35 + charge * 3.5) * pulse;

      p.circle(0, 0, r, (d) => {
        if (d < 0.32 + charge * 0.22) return F[7];
        if (d < 0.68) return F[5];
        return charge > 0.75 ? F[4] : F[3];
      });

      p.glow(0, 0, 8 + charge * 18, F[4], 0.38 + charge * 0.52);
      if (charge > 0.5) {
        p.glow(0, 0, 5 + charge * 6, F[6], (charge - 0.5) * 0.7);
      }
      ps.draw(p);
      lights.draw(p);
    },
  };
}
