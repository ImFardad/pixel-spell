import { PAL, Rng, TAU, fit, hex } from "@pixelfx/core/index.js";

export const meta = {
  name: "Molten Ball",
  desc: "Viscous, sloshing magma glob that stretches along its parabolic arc with tumbling obsidian crust, glowing drips, and volcanic smoke.",
  size: [60, 60],
  origin: [30, 30],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, radius: 3.4, vx: 0, vy: 0, seed: 71 },
};

interface LavaDrip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  isSmoke: boolean;
}

export function create(o: {
  palette: readonly (string | number)[];
  radius?: number;
  vx?: number;
  vy?: number;
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const R0 = o.radius ?? 3.4;

  const CORE_WHITE = hex("#fff4bd");
  const CORE_GOLD = hex("#ffcf4d");
  const MAGMA_ORANGE = hex("#ff6914");
  const MAGMA_DEEP = hex("#c9260c");
  const CRUST_DARK = hex("#1c0c10");
  const CRUST_EDGE = hex("#3d1216");
  const SMOKE_CHAR = hex("#2a232b");

  const drips: LavaDrip[] = [];

  let age = 0;
  let dripAcc = 0;

  return {
    update(dt: number) {
      age += dt;
      const vx = o.vx ?? 0;
      const vy = o.vy ?? 0;
      const spd = Math.hypot(vx, vy);
      const bx = spd > 8 ? -vx / spd : 0;
      const by = spd > 8 ? -vy / spd : 0.4;

      dripAcc += dt * (20 + R0 * 5);
      while (dripAcc >= 1) {
        dripAcc -= 1;
        const isSmoke = R.chance(0.28);
        drips.push({
          x: bx * R0 * 0.5 + R.range(-R0 * 0.45, R0 * 0.45),
          y: by * R0 * 0.5 + R.range(-R0 * 0.3, R0 * 0.4),
          vx: bx * R.range(8, 22) + R.range(-9, 9),
          vy: isSmoke ? -R.range(10, 22) : by * R.range(6, 16) + R.range(8, 24),
          life: 0,
          maxLife: isSmoke ? R.range(0.24, 0.42) : R.range(0.2, 0.36),
          r: isSmoke ? R.range(1.1, 1.8) : R.range(0.65, 1.3),
          isSmoke,
        });
      }

      for (let i = drips.length - 1; i >= 0; i--) {
        const d = drips[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          drips.splice(i, 1);
          continue;
        }
        if (!d.isSmoke) {
          d.vy += 92 * dt;
        } else {
          d.vx *= Math.exp(-3 * dt);
        }
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
    },
    draw(p: {
      circle(
        x: number,
        y: number,
        r: number,
        c: number | ((d: number, ang: number) => number),
        a?: number,
      ): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const vx = o.vx ?? 0;
      const vy = o.vy ?? 0;
      const spd = Math.hypot(vx, vy);
      const bx = spd > 6 ? -vx / spd : 0;
      const by = spd > 6 ? -vy / spd : 0;
      const stretch = Math.min(4.8, spd * 0.024);

      // 1) Falling viscous drips and faint dark volcanic smoke puffs
      for (const d of drips) {
        const u = d.life / d.maxLife;
        if (d.isSmoke) {
          p.circle(d.x, d.y, d.r * (0.8 + 0.5 * u), SMOKE_CHAR, (1 - u) * 0.42);
        } else {
          const col = u < 0.32 ? CORE_GOLD : u < 0.7 ? MAGMA_ORANGE : CRUST_EDGE;
          p.circle(d.x, d.y, d.r * (1 - 0.35 * u), col, 1 - u * 0.55);
        }
      }

      // 2) Trailing stretched viscous tail blobs aligned opposite flight velocity
      if (stretch > 0.35) {
        p.circle(
          bx * (stretch * 1.15),
          by * (stretch * 1.15),
          R0 * 0.48,
          MAGMA_DEEP,
          0.86,
        );
        p.circle(
          bx * (stretch * 0.65),
          by * (stretch * 0.65),
          R0 * 0.72,
          (d) => (d < 0.45 ? MAGMA_ORANGE : MAGMA_DEEP),
          0.95,
        );
      }

      // 3) Sloshing amorphous volcanic magma body with dark crust patches on outer rim
      const spin = age * 3.8;
      const wobbleR = R0 * (0.96 + 0.08 * Math.sin(age * 13));
      p.circle(0, 0, wobbleR, (d, ang) => {
        const lobe = 0.1 * Math.sin(ang * 2 + age * 11) + 0.07 * Math.cos(ang * 3 - spin);
        const crust = Math.sin((ang + spin) * 3 + d * 4.2) * Math.cos((ang - spin * 0.7) * 2);
        const hd = d + lobe * 0.45;
        if (hd < 0.32) return crust > 0.28 ? CORE_WHITE : CORE_GOLD;
        if (hd > 0.74 && crust > 0.22) return CRUST_DARK;
        if (hd > 0.6 && crust > 0.08) return CRUST_EDGE;
        if (hd < 0.65) return MAGMA_ORANGE;
        return hd < 0.88 ? MAGMA_DEEP : F[2];
      });

      const pulse = 0.85 + 0.15 * Math.sin(age * 14 + TAU * 0.25);
      p.glow(0, 0, R0 * 3.2, MAGMA_ORANGE, 0.55 * pulse);
      p.glow(0, 0, R0 * 1.6, CORE_GOLD, 0.36 * pulse);
    },
  };
}
