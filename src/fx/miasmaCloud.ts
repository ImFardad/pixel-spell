import { Lights, PAL, Rng, TAU, fit, hex } from "@pixelfx/core/index.js";
import type { StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Miasma Cloud",
  desc: "Billowing toxic emerald gas cloud with swirling spore puffs clipped cleanly against stone walls.",
  size: [188, 138],
  origin: [94, 84],
  duration: 7.5,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.fire,
    radiusPx: 42,
    duration: 5.8,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 149,
  },
};

interface GasPuff {
  ox: number;
  oy: number;
  z: number;
  r: number;
  phase: number;
  orbitR: number;
  orbitSpd: number;
  layer: 0 | 1 | 2;
}

interface SporeDot {
  ox: number;
  oy: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  radiusPx?: number;
  duration?: number;
  originSx?: number;
  originSy?: number;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  fit(o.palette, 8);
  const R = new Rng(o.seed);
  const radPx = Math.max(24, Math.min(72, o.radiusPx ?? 42));
  const Dur = Math.max(2.0, o.duration ?? 5.8);
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const GAS_DARK = hex("#0b3322");
  const GAS_MID = hex("#1b7849");
  const GAS_BRIGHT = hex("#40de80");
  const SPORE_LIGHT = hex("#b0ffd0");

  const lights = new Lights();

  const originW = walls && walls.length > 0 ? screenToWorld(originSx, originSy) : null;
  const clampPoint = (lx: number, ly: number): { x: number; y: number } => {
    if (!originW || !walls || walls.length === 0) return { x: lx, y: ly };
    const p1 = screenToWorld(originSx + lx, originSy + ly);
    const dx = p1.wx - originW.wx;
    const dy = p1.wy - originW.wy;
    let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;
    for (const w of walls) {
      const hit = w.raycast(originW.wx, originW.wy, dx, dy, 0.12);
      if (hit && (!bestHit || hit.t < bestHit.t)) bestHit = hit;
    }
    if (!bestHit || bestHit.t >= 1) return { x: lx, y: ly };
    const sp = worldToScreen(bestHit.hitWx + bestHit.nx * 0.05, bestHit.hitWy + bestHit.ny * 0.05);
    return { x: sp.sx - originSx, y: sp.sy - originSy };
  };

  const puffs: GasPuff[] = [];
  const puffCount = Math.round(14 + radPx * 0.16);
  for (let i = 0; i < puffCount; i++) {
    const a = (i / puffCount) * TAU + R.range(-0.3, 0.3);
    const d = i < 3 ? R.range(0, radPx * 0.25) : R.range(radPx * 0.22, radPx * 0.85);
    const pt = clampPoint(Math.cos(a) * d, Math.sin(a) * d * ISO_SQUASH);
    puffs.push({
      ox: pt.x,
      oy: pt.y,
      z: R.range(3, 14),
      r: R.range(6.5, 11.5) * (radPx / 42),
      phase: R.range(0, TAU),
      orbitR: R.range(1.2, 3.4),
      orbitSpd: R.range(1.4, 2.8) * (R.chance(0.5) ? 1 : -1),
      layer: i % 5 === 0 ? 2 : i % 2 === 0 ? 1 : 0,
    });
  }

  const spores: SporeDot[] = [];
  let t = 0;
  let sporeAcc = 0;

  return {
    update(dt: number) {
      t += dt;
      lights.update(dt);

      if (t < Dur * 0.88) {
        sporeAcc += dt * 9;
        while (sporeAcc >= 1) {
          sporeAcc -= 1;
          const base = R.pick(puffs);
          spores.push({
            ox: base.ox + R.range(-4, 4),
            oy: base.oy + R.range(-2, 2),
            z: base.z + R.range(0, 4),
            vx: R.range(-7, 7),
            vy: R.range(-4, 4),
            vz: R.range(10, 22),
            life: 0,
            maxLife: R.range(0.45, 0.85),
          });
        }
      }

      for (let i = spores.length - 1; i >= 0; i--) {
        const s = spores[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          spores.splice(i, 1);
          continue;
        }
        s.ox += s.vx * dt;
        s.oy += s.vy * dt;
        s.z += s.vz * dt;
      }
    },
    draw(p: {
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const lifeFrac = t / Dur;
      if (lifeFrac >= 1) return;
      const expand = Math.min(1, t / 0.5);
      const spread = 0.28 + 0.72 * (1 - Math.pow(1 - expand, 2.3));
      const fade = lifeFrac > 0.75 ? Math.max(0, (1 - lifeFrac) / 0.25) : 1;

      for (const puff of puffs) {
        const sx = puff.ox * spread + Math.cos(t * puff.orbitSpd + puff.phase) * puff.orbitR;
        const sy =
          puff.oy * spread -
          puff.z +
          Math.sin(t * puff.orbitSpd * 0.9 + puff.phase) * puff.orbitR * 0.55;
        const col = puff.layer === 2 ? GAS_BRIGHT : puff.layer === 1 ? GAS_MID : GAS_DARK;
        const alpha = (puff.layer === 2 ? 0.34 : puff.layer === 1 ? 0.42 : 0.48) * fade;
        p.circle(sx, sy, puff.r * spread, col, alpha);
      }

      for (const s of spores) {
        const u = s.life / s.maxLife;
        p.dot(
          Math.round(s.ox * spread),
          Math.round(s.oy * spread - s.z),
          SPORE_LIGHT,
          (1 - u) * fade * 0.92,
        );
      }

      p.glow(0, -6, radPx * 0.85 * spread, GAS_BRIGHT, 0.28 * fade);
      lights.draw(p);
    },
  };
}
