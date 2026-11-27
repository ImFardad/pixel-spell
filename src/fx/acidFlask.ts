import { PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";

export const meta = {
  name: "Acid Flask",
  desc: "Tumbling pixel-art glass potion bottle filled with sloshing neon-green acid and trailing toxic droplets.",
  size: [54, 54],
  origin: [27, 27],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, radius: 3.4, vx: 0, vy: 0, isMiasma: false, seed: 113 },
};

interface AcidDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  isFume: boolean;
}

export function create(o: {
  palette: readonly (string | number)[];
  radius?: number;
  vx?: number;
  vy?: number;
  isMiasma?: boolean;
  seed: number;
}) {
  fit(o.palette, 8);
  const R = new Rng(o.seed);
  const R0 = o.radius ?? 3.4;
  const isMiniGlob = R0 < 2.3;
  const isMiasma = Boolean(o.isMiasma);

  const GLASS_OUTLINE = hex(isMiasma ? "#0c2420" : "#0f2618");
  const GLASS_RIM = hex("#bff8ff");
  const ACID_CORE = hex(isMiasma ? "#b8ffe6" : "#d8ff78");
  const ACID_BRIGHT = hex(isMiasma ? "#33eba8" : "#6eff42");
  const ACID_DEEP = hex(isMiasma ? "#137a5e" : "#1b8732");
  const CORK_LIGHT = hex("#cf9b5d");
  const CORK_DARK = hex("#8a5a2b");
  const FUME_COL = hex(isMiasma ? "#29b587" : "#369e48");

  const drops: AcidDrop[] = [];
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

      dripAcc += dt * (isMiniGlob ? 14 : 24);
      while (dripAcc >= 1) {
        dripAcc -= 1;
        const isFume = R.chance(0.35);
        drops.push({
          x: bx * R0 * 0.55 + R.range(-R0 * 0.4, R0 * 0.4),
          y: by * R0 * 0.55 + R.range(-R0 * 0.3, R0 * 0.4),
          vx: bx * R.range(7, 20) + R.range(-8, 8),
          vy: isFume ? -R.range(9, 20) : by * R.range(5, 14) + R.range(7, 22),
          life: 0,
          maxLife: isFume ? R.range(0.24, 0.42) : R.range(0.18, 0.34),
          r: isFume ? R.range(1.0, 1.7) : R.range(0.65, 1.2),
          isFume,
        });
      }

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          drops.splice(i, 1);
          continue;
        }
        if (!d.isFume) {
          d.vy += 88 * dt;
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
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      // 1) Falling acid droplets & pale toxic vapor puffs
      for (const d of drops) {
        const u = d.life / d.maxLife;
        if (d.isFume) {
          p.circle(d.x, d.y, d.r * (0.8 + 0.5 * u), FUME_COL, (1 - u) * 0.38);
        } else {
          const col = u < 0.35 ? ACID_CORE : u < 0.72 ? ACID_BRIGHT : ACID_DEEP;
          p.circle(d.x, d.y, d.r * (1 - 0.3 * u), col, 1 - u * 0.55);
        }
      }

      if (isMiniGlob) {
        p.circle(0, 0, R0, (d) => (d < 0.38 ? ACID_CORE : d < 0.76 ? ACID_BRIGHT : ACID_DEEP));
        p.glow(0, 0, R0 * 2.5, ACID_BRIGHT, 0.42);
        return;
      }

      // 2) Spinning pixel-art glass flask (round belly + neck + cork)
      const vx = o.vx ?? 0;
      const spinSign = vx >= 0 ? 1 : -1;
      const angle = age * 9.5 * spinSign;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      const bellyR = Math.max(2.6, R0 * 0.92);

      // Dark outline & round flask belly filled with sloshing green acid
      p.circle(0, 0, bellyR + 0.7, GLASS_OUTLINE, 0.92);
      p.circle(0, 0, bellyR, (d, ang) => {
        if (d > 0.76) return GLASS_RIM;
        const slosh = Math.sin(ang * 2 + age * 12) * 0.16;
        return d + slosh < 0.34 ? ACID_CORE : ACID_BRIGHT;
      });

      // Glass neck & wooden cork rotated smoothly around bottle center
      const neckX = nx * (bellyR + 1.2);
      const neckY = ny * (bellyR + 1.2);
      const corkX = nx * (bellyR + 2.4);
      const corkY = ny * (bellyR + 2.4);
      p.line(0, 0, neckX, neckY, GLASS_RIM, 0.95);
      p.circle(corkX, corkY, 1.05, CORK_DARK);
      p.dot(Math.round(corkX), Math.round(corkY), CORK_LIGHT);

      // Crisp specular highlight dot rotating on glass shoulder
      const gx = -ny * (bellyR * 0.45);
      const gy = nx * (bellyR * 0.45);
      p.dot(Math.round(gx), Math.round(gy), WHITE, 0.92);

      const pulse = 0.85 + 0.15 * Math.sin(age * 13 + TAU * 0.2);
      p.glow(0, 0, R0 * 2.7, ACID_BRIGHT, 0.46 * pulse);
    },
  };
}
