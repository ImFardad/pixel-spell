import { PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";

export const meta = {
  name: "Flask Charge",
  desc: "Pixel-art glass potion flask held in the caster's cocked-back fist while sloshing and venting fumes before being thrown.",
  size: [48, 48],
  origin: [24, 24],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: PAL.fire, charge: 0, isMiasma: false, seed: 137 },
};

interface ChargeWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  isDrop: boolean;
}

export function create(o: {
  palette: readonly (string | number)[];
  charge?: number;
  isMiasma?: boolean;
  seed: number;
}) {
  fit(o.palette, 8);
  const R = new Rng(o.seed);
  const isMiasma = Boolean(o.isMiasma);

  const GLASS_OUTLINE = hex(isMiasma ? "#0c2420" : "#0f2618");
  const GLASS_RIM = hex("#bff8ff");
  const ACID_CORE = hex(isMiasma ? "#b8ffe6" : "#d8ff78");
  const ACID_BRIGHT = hex(isMiasma ? "#33eba8" : "#6eff42");
  const ACID_DEEP = hex(isMiasma ? "#137a5e" : "#1b8732");
  const CORK_LIGHT = hex("#cf9b5d");
  const CORK_DARK = hex("#8a5a2b");
  const FUME_COL = hex(isMiasma ? "#29b587" : "#369e48");

  const wisps: ChargeWisp[] = [];
  let t = 0;
  let wispAcc = 0;

  return {
    update(dt: number, opts?: { charge?: number }) {
      t += dt;
      const charge = Math.max(0, Math.min(1, opts?.charge ?? o.charge ?? 0));
      const rate = (isMiasma ? 14 : 9) + charge * (isMiasma ? 18 : 12);
      wispAcc += dt * rate;

      while (wispAcc >= 1) {
        wispAcc -= 1;
        const isDrop = !isMiasma && R.chance(0.32);
        wisps.push({
          x: R.range(-2.6, 2.6),
          y: isDrop ? R.range(-1.5, 1.5) : -3.8 + R.range(-1.0, 0.8),
          vx: R.range(-8, 8),
          vy: isDrop ? R.range(6, 18) : -R.range(9, 20),
          r: isDrop ? R.range(0.55, 0.95) : R.range(0.95, 1.65 + charge * 0.4),
          life: 0,
          maxLife: isDrop ? R.range(0.2, 0.34) : R.range(0.28, 0.48),
          isDrop,
        });
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.life += dt;
        if (w.life >= w.maxLife) {
          wisps.splice(i, 1);
          continue;
        }
        if (w.isDrop) {
          w.vy += 65 * dt;
        } else {
          w.vx *= Math.exp(-3 * dt);
        }
        w.x += w.vx * dt;
        w.y += w.vy * dt;
      }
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
        dot(x: number, y: number, c: number, a?: number): void;
        line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
        glow(x: number, y: number, r: number, c: number, k: number): void;
      },
      _t: number,
      opts?: { charge?: number },
    ) {
      const charge = Math.max(0, Math.min(1, opts?.charge ?? o.charge ?? 0));
      const bellyR = 3.2 + charge * 0.55;
      const rattle = charge > 0.45 ? Math.sin(t * 28) * 0.08 * (charge - 0.45) : 0;
      const tilt = -Math.PI * 0.5 - 0.24 + Math.sin(t * 5.2) * 0.1 + rattle;
      const nx = Math.cos(tilt);
      const ny = Math.sin(tilt);
      const cx = 0;
      const cy = -1.0;

      // 1) Faint glow around the held potion flask
      const pulse = 0.86 + 0.14 * Math.sin(t * 11 + TAU * 0.15);
      p.glow(cx, cy, (5.5 + charge * 5.5) * pulse, ACID_BRIGHT, (0.36 + charge * 0.34) * pulse);

      // 2) Rising vapor wisps / acid drops
      for (const w of wisps) {
        const u = w.life / w.maxLife;
        if (w.isDrop) {
          const col = u < 0.4 ? ACID_CORE : u < 0.75 ? ACID_BRIGHT : ACID_DEEP;
          p.circle(w.x, w.y, w.r * (1 - 0.3 * u), col, (1 - u * 0.55) * 0.9);
        } else {
          p.circle(w.x, w.y, w.r * (0.8 + 0.55 * u), FUME_COL, (1 - u) * (0.32 + charge * 0.18));
        }
      }

      // 3) Pixel-art glass potion flask resting in hand
      p.circle(cx, cy, bellyR + 0.7, GLASS_OUTLINE, 0.94);
      p.circle(cx, cy, bellyR, (d, ang) => {
        if (d > 0.76) return GLASS_RIM;
        const slosh = Math.sin(ang * 2 + t * (9 + charge * 5)) * 0.16;
        const thresh = 0.32 + charge * 0.18;
        if (d + slosh < thresh) return ACID_CORE;
        if (d + slosh < 0.68) return ACID_BRIGHT;
        return ACID_DEEP;
      });

      // 4) Glass neck, wooden cork, and crisp specular glint
      const neckX = cx + nx * (bellyR + 1.3);
      const neckY = cy + ny * (bellyR + 1.3);
      const corkX = cx + nx * (bellyR + 2.5);
      const corkY = cy + ny * (bellyR + 2.5);
      p.line(cx, cy, neckX, neckY, GLASS_RIM, 0.95);
      p.circle(corkX, corkY, 1.05, CORK_DARK);
      p.dot(Math.round(corkX), Math.round(corkY), CORK_LIGHT);

      const gx = cx - ny * (bellyR * 0.45);
      const gy = cy + nx * (bellyR * 0.45);
      p.dot(Math.round(gx), Math.round(gy), WHITE, 0.94);
    },
  };
}
