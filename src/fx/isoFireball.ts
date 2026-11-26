import { PAL, Rng, fit, hex } from "@pixelfx/core/index.js";

export const meta = {
  name: "Iso Fireball",
  desc: "Compact pixel fireball whose size and fiery wake scale with charge level.",
  size: [84, 48],
  origin: [54, 24],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, radius: 3.1, seed: 41 },
};

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  ember: boolean;
}

export function create(o: { palette: readonly (string | number)[]; radius?: number; seed: number }) {
  const F = fit(o.palette, 8);
  const SMOKE = hex("#3a3446");
  const R = new Rng(o.seed);
  const R0 = o.radius ?? 3.1;
  const scaleFactor = R0 / 3.1;
  const puffs: Puff[] = [];

  let age = 0;
  let spawnAcc = 0;

  return {
    update(dt: number) {
      age += dt;
      // Grow tail naturally after leaving the hand so t=0 has zero trail behind the caster
      const tailFactor = Math.min(1, age / 0.11);
      if (tailFactor > 0.15) {
        spawnAcc += dt * (62 + 32 * scaleFactor) * tailFactor;
        while (spawnAcc >= 1) {
          spawnAcc -= 1;
          const isEmber = R.chance(0.32);
          puffs.push({
            x: -R0 * 0.45,
            y: R.range(-0.42, 0.42) * R0,
            vx: -R.range(52, 92) * (0.85 + 0.25 * scaleFactor),
            vy: R.range(-15, 15) * scaleFactor,
            r: isEmber ? 0.75 : R.range(1.0, 1.9) * scaleFactor,
            life: 0,
            maxLife: isEmber ? R.range(0.14, 0.24) : R.range(0.11, 0.2) * (0.85 + 0.25 * scaleFactor),
            ember: isEmber,
          });
        }
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        q.life += dt;
        if (q.life >= q.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.vx *= Math.exp(-3.5 * dt);
      }
    },
    draw(p: {
      circle(x: number, y: number, r: number, c: number | ((d: number, ang: number) => number), a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      // Short fiery wake strictly behind the head
      for (const q of puffs) {
        const u = q.life / q.maxLife;
        if (q.ember) {
          p.dot(q.x, q.y, u < 0.5 ? F[6] : F[4], 1 - u);
        } else {
          const col = u < 0.3 ? F[5] : u < 0.65 ? F[3] : u < 0.85 ? F[2] : SMOKE;
          p.circle(q.x, q.y, q.r * (1 - 0.35 * u), col, 1 - u * 0.65);
        }
      }

      // Compact to massive hot fireball head with organic flame wobble
      const rHead = R0 * (0.85 + 0.15 * Math.min(1, age / 0.05));
      p.circle(0, 0, rHead + 0.4, (d, ang) => {
        const flick = 0.12 * Math.sin(ang * 3 + age * 28);
        const h = d + flick;
        if (h < 0.36) return F[7];
        if (h < 0.64) return F[5];
        if (h < 0.86) return F[4];
        return F[2];
      });

      p.glow(0, 0, 12 * scaleFactor + 3, F[4], Math.min(0.95, 0.5 + 0.15 * scaleFactor));
      p.glow(0, 0, 5 * scaleFactor + 2, F[6], Math.min(0.8, 0.38 + 0.12 * scaleFactor));
    },
  };
}
