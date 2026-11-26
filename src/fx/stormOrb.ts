import { Rng, TAU, WHITE, hex } from "@pixelfx/core/index.js";

export interface OrbZapTarget {
  dx: number;
  dy: number;
}

export const meta = {
  name: "Storm Orb",
  desc: "Slow-drifting crackling plasma sphere that snaps automatic lightning arcs to nearby visible targets.",
  size: [140, 120],
  origin: [70, 60],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    radius: 4.5,
    power: 1.0,
    scale: 1.0,
    grabbed: false,
    boosted: false,
    zapTargets: [] as OrbZapTarget[],
    seed: 131,
  },
};

interface StaticMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export function create(o: {
  radius?: number;
  power?: number;
  scale?: number;
  grabbed?: boolean;
  boosted?: boolean;
  zapTargets?: OrbZapTarget[];
  seed: number;
}) {
  const R = new Rng(o.seed);
  const R0 = o.radius ?? 4.5;
  const Pwr = Math.max(0.6, Math.min(2.0, o.power ?? 1.0));

  const COL_HALO = hex("#4a5cff");
  const COL_PLASMA = hex("#38b6ff");
  const COL_CYAN = hex("#9af2ff");

  const motes: StaticMote[] = [];
  let age = 0;
  let moteAcc = 0;

  return {
    update(dt: number) {
      age += dt;
      const s = Math.max(0, o.scale ?? 1);
      if (s >= 0.25) {
        const boostMult = o.boosted ? 1.45 : o.grabbed ? 1.25 : 1;
        moteAcc += dt * (18 + R0 * 3) * s * boostMult;
        while (moteAcc >= 1) {
          moteAcc -= 1;
          const a = R.range(0, TAU);
          const sp = R.range(10, 26);
          motes.push({
            x: Math.cos(a) * R0 * s * 0.7,
            y: Math.sin(a) * R0 * s * 0.7,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.65 - 6,
            life: 0,
            maxLife: R.range(0.18, 0.34),
          });
        }
      }

      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          motes.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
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
      const s = Math.max(0, o.scale ?? 1);
      const fade = Math.min(1, s * 1.4);

      // 1) Static motes drifting off the plasma shell
      for (const m of motes) {
        const sf = 1 - m.life / m.maxLife;
        p.dot(m.x, m.y, sf > 0.5 ? COL_CYAN : COL_HALO, sf * 0.85);
      }

      if (s <= 0.02) return;

      // 2) Live jagged 5-segment auto-zap lightning arcs to nearby targets
      const targets = o.zapTargets;
      if (targets && targets.length > 0) {
        for (const t of targets) {
          const steps = 5;
          const len = Math.hypot(t.dx, t.dy) || 1;
          const pxN = -t.dy / len;
          const pyN = t.dx / len;
          let x0 = 0;
          let y0 = 0;
          for (let i = 1; i <= steps; i++) {
            const u = i / steps;
            const jag = i === steps ? 0 : R.range(-5.5, 5.5);
            const x1 = t.dx * u + pxN * jag;
            const y1 = t.dy * u + pyN * jag;
            p.line(x0, y0 - 1, x1, y1 - 1, COL_HALO, 0.65 * fade);
            p.line(x0, y0, x1, y1, COL_CYAN, 0.92 * fade);
            p.line(x0, y0, x1, y1, WHITE, 0.72 * fade);
            x0 = x1;
            y0 = y1;
          }
          p.circle(t.dx, t.dy, 2.2 * Math.max(0.5, fade), COL_CYAN, 0.85 * fade);
          p.dot(t.dx, t.dy, WHITE, fade);
          p.glow(t.dx, t.dy, 9 * fade, COL_CYAN, 0.45 * fade);
        }
      }

      const curR = R0 * s;

      // 3) Rotating crackling surface micro-arcs clinging around the orb
      for (let k = 0; k < 3; k++) {
        const baseA = age * (5.5 + k * 2.1) + k * 2.1;
        const rA = curR * R.range(0.85, 1.35);
        const rB = curR * R.range(0.95, 1.45);
        const span = R.range(0.45, 0.9);
        p.line(
          Math.cos(baseA) * rA,
          Math.sin(baseA) * rA,
          Math.cos(baseA + span) * rB,
          Math.sin(baseA + span) * rB,
          k === 0 ? WHITE : COL_CYAN,
          0.85 * fade,
        );
      }

      // 3b) Magnetic tether arcs orbiting rapidly when grabbed by Lightning Beam
      if (o.grabbed) {
        const ringR = curR * 1.45;
        for (let k = 0; k < 2; k++) {
          const baseA = age * 11 + k * Math.PI;
          const span = 1.05;
          p.line(
            Math.cos(baseA) * ringR,
            Math.sin(baseA) * ringR * 0.85,
            Math.cos(baseA + span) * ringR,
            Math.sin(baseA + span) * ringR * 0.85,
            k === 0 ? WHITE : COL_CYAN,
            0.92 * fade,
          );
        }
      }

      // 4) Layered plasma sphere body & bright pulsing core
      const throb = 0.94 + 0.08 * Math.sin(age * 16);
      p.circle(
        0,
        0,
        Math.max(0.5, curR * throb),
        (d, ang) => {
          const wave = Math.sin(ang * 3 - age * 14) * 0.12;
          const hd = d + wave;
          if (hd < 0.34) return WHITE;
          if (hd < 0.62) return COL_CYAN;
          if (hd < 0.86) return COL_PLASMA;
          return COL_HALO;
        },
        0.96 * fade,
      );

      const gFlick = 0.88 + 0.12 * Math.sin(age * 24);
      const outerMult = o.grabbed ? 1.22 : 1;
      const coreMult = o.boosted ? 1.25 : 1;
      p.glow(0, 0, (14 + R0 * 2.2) * Pwr * s, COL_PLASMA, 0.58 * gFlick * fade * outerMult);
      p.glow(0, 0, (6 + R0) * Pwr * s, WHITE, 0.34 * gFlick * fade * coreMult);
    },
  };
}
