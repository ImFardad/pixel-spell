import { Lights, P, PAL, Particles, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import type { StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Ground fire",
  desc: "Organic multi-lobe scorched ground fire with splattered satellite puddles, glowing ember cracks, and staggered swaying flames.",
  size: [140, 108],
  origin: [70, 74],
  duration: 4.8,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    power: 1.2,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 53,
  },
};

interface ScorchLobe {
  x: number;
  y: number;
  rx: number;
  ry: number;
  maxLife: number;
  isCore: boolean;
}

interface EmberCrack {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  coolRate: number;
  phase: number;
}

interface FlameNode {
  x: number;
  y: number;
  startAt: number;
  endAt: number;
  height: number;
  width: number;
  swayPhase: number;
  swaySpeed: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  power?: number;
  originSx?: number;
  originSy?: number;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const Pwr = Math.max(0.8, Math.min(2.0, o.power ?? 1.2));
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;
  const SCORCH_OUTER = hex("#130d16");
  const SCORCH_ASH = hex("#26151b");
  const ps = new Particles({ rng: R, ground: () => 2, sparks: [WHITE, F[7], F[6], F[4]] });
  const lights = new Lights();

  const originW = walls && walls.length > 0 ? screenToWorld(originSx, originSy) : null;

  const clampFromPoint = (
    startSx: number,
    startSy: number,
    endSx: number,
    endSy: number,
    expand = 0.1,
  ): { x: number; y: number; blocked: boolean } => {
    if (!walls || walls.length === 0) return { x: endSx, y: endSy, blocked: false };
    const p0 = screenToWorld(originSx + startSx, originSy + startSy);
    const p1 = screenToWorld(originSx + endSx, originSy + endSy);
    const dx = p1.wx - p0.wx;
    const dy = p1.wy - p0.wy;
    let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;
    for (const w of walls) {
      const hit = w.raycast(p0.wx, p0.wy, dx, dy, expand);
      if (hit && (!bestHit || hit.t < bestHit.t)) {
        bestHit = hit;
      }
    }
    if (!bestHit || bestHit.t >= 1) return { x: endSx, y: endSy, blocked: false };
    const clampedPos = worldToScreen(
      bestHit.hitWx + bestHit.nx * 0.04,
      bestHit.hitWy + bestHit.ny * 0.04,
    );
    return {
      x: clampedPos.sx - originSx,
      y: clampedPos.sy - originSy,
      blocked: true,
    };
  };

  const clampToNearSide = (
    lx: number,
    ly: number,
    expand = 0.1,
  ): { x: number; y: number; blocked: boolean } => {
    if (!originW || !walls || walls.length === 0) return { x: lx, y: ly, blocked: false };
    return clampFromPoint(0, 0, lx, ly, expand);
  };

  const lobes: ScorchLobe[] = [];
  const flames: FlameNode[] = [];
  const cracks: EmberCrack[] = [];

  // 1) Irregular central scorch cluster (overlapping asymmetric lobes, clipped to wall front)
  const mainLobes = R.int(5, 7);
  for (let i = 0; i < mainLobes; i++) {
    const a = (i / mainLobes) * TAU + R.range(-0.45, 0.45);
    const d = i === 0 ? R.range(0, 2) : R.range(3.5, 9.5) * Pwr;
    const rawLx = Math.cos(a) * d;
    const rawLy = Math.sin(a) * d * ISO_SQUASH;
    const c = clampToNearSide(rawLx, rawLy, 0.12);
    let rx = (i === 0 ? R.range(7.5, 10.5) : R.range(4.5, 8.2)) * Pwr;
    if (c.blocked) rx *= 0.68;
    lobes.push({
      x: c.x,
      y: c.y,
      rx,
      ry: rx * ISO_SQUASH * R.range(0.85, 1.15),
      maxLife: meta.duration,
      isCore: i < 2,
    });
  }

  // 2) Splattered satellite burn puddles flung outward by the blast (blocked behind walls)
  const satCount = R.int(2, 4);
  for (let i = 0; i < satCount; i++) {
    const a = R.range(0, TAU);
    const d = R.range(13, 24) * Pwr;
    const sx = Math.cos(a) * d;
    const sy = Math.sin(a) * d * ISO_SQUASH;
    if (clampToNearSide(sx, sy, 0.12).blocked) continue;

    const rx = R.range(3.0, 5.2) * Pwr;
    const satLife = R.range(2.2, 3.6);
    lobes.push({
      x: sx,
      y: sy,
      rx,
      ry: rx * ISO_SQUASH * R.range(0.85, 1.15),
      maxLife: satLife,
      isCore: false,
    });

    const fs = clampToNearSide(sx + R.range(-1.5, 1.5), sy + R.range(-0.8, 0.8), 0.12);
    flames.push({
      x: fs.x,
      y: fs.y,
      startAt: R.range(0.03, 0.09),
      endAt: satLife - R.range(0.3, 0.7),
      height: R.range(3.8, 6.2),
      width: R.range(1.6, 2.3),
      swayPhase: R.range(0, TAU),
      swaySpeed: R.range(12, 18),
    });
  }

  // 3) Varied flame nodes scattered across the main irregular crater
  const mainFlameCount = Math.round(7 + 4 * Pwr);
  for (let i = 0; i < mainFlameCount; i++) {
    const lobe = lobes[i % mainLobes];
    const rawFx = lobe.x + R.range(-lobe.rx * 0.55, lobe.rx * 0.55);
    const rawFy = lobe.y + R.range(-lobe.ry * 0.55, lobe.ry * 0.55);
    const cf = clampToNearSide(rawFx, rawFy, 0.12);
    const distNorm = Math.hypot(cf.x, cf.y / ISO_SQUASH) / (13 * Pwr);
    flames.push({
      x: cf.x,
      y: cf.y,
      startAt: distNorm * 0.08,
      endAt: R.range(2.5, 4.3) - distNorm * 0.7,
      height: R.range(4.5, 9.2) * (0.95 - 0.2 * distNorm),
      width: R.range(1.8, 3.0),
      swayPhase: R.range(0, TAU),
      swaySpeed: R.range(11, 19),
    });
  }

  // 4) Glowing ember cracks inside the crater (never crossing walls)
  const crackCount = R.int(5, 8);
  for (let i = 0; i < crackCount; i++) {
    const a = R.range(0, TAU);
    const r0 = R.range(1, 5) * Pwr;
    const len = R.range(3.5, 7.5) * Pwr;
    const ca = a + R.range(-0.5, 0.5);
    const c0 = clampToNearSide(Math.cos(a) * r0, Math.sin(a) * r0 * ISO_SQUASH, 0.1);
    const rawX1 = Math.cos(a) * r0 + Math.cos(ca) * len;
    const rawY1 = Math.sin(a) * r0 * ISO_SQUASH + Math.sin(ca) * len * ISO_SQUASH;
    const c1 = clampFromPoint(c0.x, c0.y, rawX1, rawY1, 0.1);
    cracks.push({
      x0: c0.x,
      y0: c0.y,
      x1: c1.x,
      y1: c1.y,
      coolRate: R.range(0.75, 1.3),
      phase: R.range(0, TAU),
    });
  }

  let t = 0;
  let particleAcc = 0;
  let emberAcc = 0;

  return {
    update(dt: number) {
      t += dt;

      const activeFlames = flames.filter((f) => t >= f.startAt && t < f.endAt);
      if (activeFlames.length > 0) {
        particleAcc += dt * (3.2 * activeFlames.length);
        while (particleAcc >= 1) {
          particleAcc -= 1;
          const f = R.pick(activeFlames);
          ps.spawn(
            P.FIRE,
            f.x + R.range(-1.5, 1.5),
            f.y + R.range(-0.8, 0.8),
            R.range(-9, 9),
            -R.range(20, 44),
            R.range(0.2, 0.38),
            0,
            R.range(1.6, 3.0),
          );
        }

        emberAcc += dt * (1.2 * activeFlames.length);
        while (emberAcc >= 1) {
          emberAcc -= 1;
          const f = R.pick(activeFlames);
          ps.spawn(
            P.EMBER,
            f.x + R.range(-2, 2),
            f.y,
            R.range(-14, 14),
            -R.range(26, 58),
            R.range(0.32, 0.65),
            R.chance(0.45) ? F[6] : F[4],
          );
        }
      }

      ps.update(dt);
      lights.update(dt);
    },
    draw(p: {
      ellipse(
        cx: number,
        cy: number,
        rx: number,
        ry: number,
        c: number | ((d: number, ang: number) => number),
        a?: number | ((d: number) => number),
      ): void;
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      // 1) Irregular scorched lobes (each cools/fades on its own timeline)
      for (const l of lobes) {
        const lifeFrac = t / l.maxLife;
        if (lifeFrac >= 1) continue;
        const fade = lifeFrac > 0.72 ? Math.max(0, (1 - lifeFrac) / 0.28) : 1;
        p.ellipse(
          l.x,
          l.y,
          l.rx,
          l.ry,
          (d) => (l.isCore && d < 0.6 ? SCORCH_ASH : SCORCH_OUTER),
          (d) => (1 - d * 0.38) * 0.72 * fade,
        );
      }

      // 2) Glowing hot ember cracks inside the crater
      for (const c of cracks) {
        const heat = Math.max(0, 1 - (t * c.coolRate) / (meta.duration - 0.8));
        if (heat <= 0.05) continue;
        const pulse = 0.72 + 0.28 * Math.sin(t * 14 + c.phase);
        const col = heat > 0.6 ? F[5] : heat > 0.3 ? F[3] : F[1];
        p.line(c.x0, c.y0, c.x1, c.y1, col, heat * pulse * 0.85);
      }

      // 3) Swaying, tapered pixel flame tongues (sorted back-to-front by y)
      const sortedFlames = [...flames].sort((a, b) => a.y - b.y);
      let activeCount = 0;
      for (const f of sortedFlames) {
        if (t < f.startAt || t >= f.endAt) continue;
        activeCount++;
        const span = f.endAt - f.startAt;
        const u = (t - f.startAt) / span;
        const lifeScale = u < 0.1 ? u / 0.1 : u > 0.72 ? Math.max(0, (1 - u) / 0.28) : 1;
        const flick = 0.82 + 0.24 * Math.sin(t * f.swaySpeed + f.swayPhase);
        const sway = Math.sin(t * (f.swaySpeed * 0.65) + f.swayPhase) * 1.4;
        const h = f.height * lifeScale * flick;
        const w = f.width * lifeScale;
        if (h < 1.2) continue;

        // Base hot bed
        p.circle(f.x, f.y, w, F[3], 0.9 * lifeScale);
        // Mid swaying flame body
        p.circle(f.x + sway * 0.55, f.y - h * 0.45, w * 0.75, F[5], 0.95 * lifeScale);
        // Bright flickering flame tip
        p.circle(f.x + sway, f.y - h * 0.85, Math.max(0.7, w * 0.4), F[6], lifeScale);
        if (h > 4.2) {
          p.dot(f.x + sway * 1.15, f.y - h, F[7], lifeScale);
        }
        p.glow(f.x, f.y - h * 0.35, 8 * lifeScale, F[4], 0.22 * flick * lifeScale);
      }

      if (activeCount > 0) {
        const overallHeat = Math.min(1, activeCount / 6);
        p.glow(0, -2, 22 * Pwr, F[4], 0.28 * overallHeat);
      }

      ps.draw(p);
      lights.draw(p);
    },
  };
}
