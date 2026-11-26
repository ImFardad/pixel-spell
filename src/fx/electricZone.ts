import { PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import type { StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Electric Zone",
  desc: "Lingering crackling electrical field across courtyard stone with wall-clamped boundary arcs and static motes.",
  size: [180, 120],
  origin: [90, 60],
  duration: 5.0,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    radiusPx: 52,
    duration: 4.5,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 197,
  },
};

interface SurfaceArc {
  pts: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
}

interface StaticMote {
  x: number;
  y: number;
  vy: number;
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
  void fit(o.palette, 8);
  const R = new Rng(o.seed);
  const RadiusPx = Math.max(20, o.radiusPx ?? 52);
  const Dur = Math.max(1.5, o.duration ?? 4.5);
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const COL_VIOLET = hex("#4f6bff");
  const COL_DEEP_CYAN = hex("#2db8ff");
  const COL_CYAN = hex("#9af2ff");

  const originW = walls && walls.length > 0 ? screenToWorld(originSx, originSy) : null;

  const clampToNearSide = (
    lx: number,
    ly: number,
    expand = 0.08,
  ): { x: number; y: number; blocked: boolean } => {
    if (!originW || !walls || walls.length === 0) return { x: lx, y: ly, blocked: false };
    const p1 = screenToWorld(originSx + lx, originSy + ly);
    const dx = p1.wx - originW.wx;
    const dy = p1.wy - originW.wy;
    let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;
    for (const w of walls) {
      const hit = w.raycast(originW.wx, originW.wy, dx, dy, expand);
      if (hit && hit.t < 1 && (!bestHit || hit.t < bestHit.t)) {
        bestHit = hit;
      }
    }
    if (!bestHit) return { x: lx, y: ly, blocked: false };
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

  // Pre-compute wall-clamped perimeter polygon (24 points) & interior anchor nodes
  const perimeter: Array<{ x: number; y: number }> = [];
  const perimCount = 24;
  for (let i = 0; i < perimCount; i++) {
    const a = (i / perimCount) * TAU;
    const c = clampToNearSide(Math.cos(a) * RadiusPx, Math.sin(a) * RadiusPx * ISO_SQUASH);
    perimeter.push({ x: c.x, y: c.y });
  }

  const anchors: Array<{ x: number; y: number }> = [{ x: 0, y: 0 }];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + R.range(-0.3, 0.3);
    const d = R.range(0.32, 0.82) * RadiusPx;
    const c = clampToNearSide(Math.cos(a) * d, Math.sin(a) * d * ISO_SQUASH);
    anchors.push({ x: c.x, y: c.y });
  }

  const arcs: SurfaceArc[] = [];
  const motes: StaticMote[] = [];
  let t = 0;
  let arcAcc = 0;
  let moteAcc = 0;

  return {
    update(dt: number) {
      t += dt;
      if (t < Dur * 0.92) {
        arcAcc += dt * 16;
        while (arcAcc >= 1) {
          arcAcc -= 1;
          const a0 = R.pick(anchors);
          const a1 = R.chance(0.5) ? R.pick(anchors) : R.pick(perimeter);
          const dx = a1.x - a0.x;
          const dy = a1.y - a0.y;
          const len = Math.hypot(dx, dy) || 1;
          const pxN = -dy / len;
          const pyN = dx / len;
          const pts: Array<{ x: number; y: number }> = [{ x: a0.x, y: a0.y }];
          const segs = 4;
          for (let s = 1; s < segs; s++) {
            const u = s / segs;
            const jag = R.range(-4.5, 4.5);
            pts.push({
              x: a0.x + dx * u + pxN * jag,
              y: a0.y + dy * u + pyN * jag * 0.7,
            });
          }
          pts.push({ x: a1.x, y: a1.y });
          arcs.push({ pts, life: 0, maxLife: R.range(0.08, 0.16) });
        }

        moteAcc += dt * 22;
        while (moteAcc >= 1) {
          moteAcc -= 1;
          const a = R.range(0, TAU);
          const d = R.range(0.08, 0.9) * RadiusPx;
          const c = clampToNearSide(Math.cos(a) * d, Math.sin(a) * d * ISO_SQUASH);
          motes.push({
            x: c.x,
            y: c.y,
            vy: -R.range(18, 38),
            life: 0,
            maxLife: R.range(0.2, 0.42),
          });
        }
      }

      for (let i = arcs.length - 1; i >= 0; i--) {
        const arc = arcs[i];
        arc.life += dt;
        if (arc.life >= arc.maxLife) arcs.splice(i, 1);
      }

      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          motes.splice(i, 1);
          continue;
        }
        m.y += m.vy * dt;
      }
    },
    draw(p: {
      ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a?: number): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const lifeFrac = t / Dur;
      if (lifeFrac >= 1) return;
      const fade = lifeFrac > 0.75 ? Math.max(0, (1 - lifeFrac) / 0.25) : 1;
      const pulse = 0.78 + 0.22 * Math.sin(t * 14);

      // Subtle charged floor tint & wall-clamped flickering perimeter ring
      p.ellipse(0, 0, RadiusPx * 0.72, RadiusPx * 0.72 * ISO_SQUASH, COL_VIOLET, 0.12 * fade);
      for (let i = 0; i < perimeter.length; i++) {
        if ((i + Math.floor(t * 16)) % 4 === 0) continue;
        const p0 = perimeter[i];
        const p1 = perimeter[(i + 1) % perimeter.length];
        p.line(p0.x, p0.y, p1.x, p1.y, COL_DEEP_CYAN, 0.55 * pulse * fade);
      }

      // Live crackling floor surface lightning arcs
      for (const arc of arcs) {
        const af = (1 - arc.life / arc.maxLife) * fade;
        for (let s = 0; s < arc.pts.length - 1; s++) {
          const p0 = arc.pts[s];
          const p1 = arc.pts[s + 1];
          p.line(p0.x, p0.y - 1, p1.x, p1.y - 1, COL_VIOLET, 0.52 * af);
          p.line(p0.x, p0.y, p1.x, p1.y, COL_CYAN, 0.88 * af);
          p.line(p0.x, p0.y, p1.x, p1.y, WHITE, 0.72 * af);
        }
      }

      // Rising static motes popping off the charged floor
      for (const m of motes) {
        const mf = (1 - m.life / m.maxLife) * fade;
        p.dot(m.x, m.y, mf > 0.5 ? WHITE : COL_CYAN, mf * 0.9);
      }

      p.glow(0, 0, RadiusPx * 1.15, COL_DEEP_CYAN, 0.32 * pulse * fade);
    },
  };
}
