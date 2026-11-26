import {
  Lights,
  P,
  PAL,
  Particles,
  Rng,
  TAU,
  WHITE,
  fit,
  hex,
} from "@pixelfx/core/index.js";
import type { StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Molten Pool",
  desc: "Unified multi-pass liquid magma puddle with outer basalt crust, viscous cooling margin, convection core, drifting crust islands, and molten blisters.",
  size: [148, 114],
  origin: [74, 78],
  duration: 5.0,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    power: 1.0,
    duration: 3.8,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 83,
  },
};

interface PoolLobe {
  x: number;
  y: number;
  rx: number;
  ry: number;
  phase: number;
  isCore: boolean;
}

interface MagmaVein {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  phase: number;
}

interface CrustIsland {
  x: number;
  y: number;
  rx: number;
  phase: number;
  driftX: number;
  driftY: number;
}

interface LavaBubble {
  x: number;
  y: number;
  phase: number;
  period: number;
  maxR: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  power?: number;
  duration?: number;
  originSx?: number;
  originSy?: number;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const Pwr = Math.max(0.55, Math.min(1.85, o.power ?? 1.0));
  const Dur = Math.max(1.5, o.duration ?? 3.8);
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const CRUST_OUTER = hex("#1a0d13");
  const LAVA_MARGIN = hex("#6b1410");
  const MAGMA_BODY = hex("#dc3e0e");
  const MAGMA_BRIGHT = hex("#eb5614");
  const CORE_ORANGE = hex("#ff8e1f");
  const CORE_GOLD = hex("#ffe066");
  const CRUST_ISLAND = hex("#281016");

  const ps = new Particles({
    rng: R,
    ground: () => 2,
    sparks: [WHITE, CORE_GOLD, CORE_ORANGE, F[4]],
  });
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

  const lobes: PoolLobe[] = [];
  const veins: MagmaVein[] = [];
  const islands: CrustIsland[] = [];
  const bubbles: LavaBubble[] = [];

  // 1) Coherent central + overlapping magma lobes
  const lobeCount = R.int(5, 7);
  for (let i = 0; i < lobeCount; i++) {
    const a = (i / lobeCount) * TAU + R.range(-0.35, 0.35);
    const d = i === 0 ? R.range(0, 1.2) : R.range(3.2, 8.2) * Pwr;
    const rawX = Math.cos(a) * d;
    const rawY = Math.sin(a) * d * ISO_SQUASH;
    const c = clampToNearSide(rawX, rawY, 0.12);
    let rx = (i === 0 ? R.range(9.5, 12.2) : R.range(5.4, 8.4)) * Pwr;
    if (c.blocked) rx *= 0.65;
    lobes.push({
      x: c.x,
      y: c.y,
      rx,
      ry: rx * ISO_SQUASH * R.range(0.9, 1.1),
      phase: R.range(0, TAU),
      isCore: i < 3,
    });
  }

  // 2) Sinuous glowing magma channels inside the puddle
  const veinCount = R.int(5, 8);
  for (let i = 0; i < veinCount; i++) {
    const a = R.range(0, TAU);
    const r0 = R.range(0.8, 4.5) * Pwr;
    const len = R.range(4.0, 8.0) * Pwr;
    const ca = a + R.range(-0.6, 0.6);
    const c0 = clampToNearSide(Math.cos(a) * r0, Math.sin(a) * r0 * ISO_SQUASH, 0.1);
    const c1 = clampFromPoint(
      c0.x,
      c0.y,
      Math.cos(a) * r0 + Math.cos(ca) * len,
      Math.sin(a) * r0 * ISO_SQUASH + Math.sin(ca) * len * ISO_SQUASH,
      0.1,
    );
    veins.push({
      x0: c0.x,
      y0: c0.y,
      x1: c1.x,
      y1: c1.y,
      phase: R.range(0, TAU),
    });
  }

  // 3) 2-3 tiny drifting dark basalt crust islands on the liquid magma surface
  const islandCount = R.int(2, 3);
  for (let i = 0; i < islandCount; i++) {
    const a = R.range(0, TAU);
    const d = R.range(1.5, 5.5) * Pwr;
    const ci = clampToNearSide(Math.cos(a) * d, Math.sin(a) * d * ISO_SQUASH, 0.12);
    islands.push({
      x: ci.x,
      y: ci.y,
      rx: R.range(1.4, 2.3) * Pwr,
      phase: R.range(0, TAU),
      driftX: R.range(0.4, 1.0),
      driftY: R.range(0.2, 0.5),
    });
  }

  // 4) Slow-swelling molten blisters that pop into thick glowing sparks
  const bubbleCount = Math.round(4 + 3 * Pwr);
  for (let i = 0; i < bubbleCount; i++) {
    const lobe = lobes[i % lobes.length];
    const bx = lobe.x + R.range(-lobe.rx * 0.42, lobe.rx * 0.42);
    const by = lobe.y + R.range(-lobe.ry * 0.42, lobe.ry * 0.42);
    const cb = clampToNearSide(bx, by, 0.12);
    bubbles.push({
      x: cb.x,
      y: cb.y,
      phase: R.range(0, 1),
      period: R.range(0.7, 1.15),
      maxR: R.range(1.3, 2.2),
    });
  }

  let t = 0;
  let emberAcc = 0;

  return {
    update(dt: number) {
      t += dt;
      if (t < Dur * 0.85) {
        emberAcc += dt * (4.2 * Pwr);
        while (emberAcc >= 1) {
          emberAcc -= 1;
          const b = R.pick(bubbles);
          ps.spawn(
            P.EMBER,
            b.x + R.range(-1.5, 1.5),
            b.y - 1,
            R.range(-10, 10),
            -R.range(20, 40),
            R.range(0.3, 0.55),
            R.chance(0.45) ? CORE_GOLD : CORE_ORANGE,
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
      const lifeFrac = t / Dur;
      if (lifeFrac >= 1) return;
      const fade = lifeFrac > 0.72 ? Math.max(0, (1 - lifeFrac) / 0.28) : 1;
      const heat = Math.max(0.28, 1 - lifeFrac * 0.62);

      // Ooze-out spread intro over first 0.28s
      const spreadU = Math.min(1, t / 0.28);
      const spread = 0.35 + 0.65 * (1 - Math.pow(1 - spreadU, 2.2));

      // Pass 1: Unified outer hardened basalt crust across ALL lobes
      for (const l of lobes) {
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread + 1.5,
          l.ry * spread + 0.8,
          CRUST_OUTER,
          fade * 0.94,
        );
      }

      // Pass 2: Unified cooling crimson-brown lava margin across ALL lobes
      for (const l of lobes) {
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread,
          l.ry * spread,
          LAVA_MARGIN,
          fade * 0.96,
        );
      }

      // Pass 3: Unified hot flowing liquid magma interior across ALL lobes
      for (const l of lobes) {
        const conv = 0.5 + 0.5 * Math.sin(t * 3.8 + l.phase);
        const col = conv * heat > 0.52 ? MAGMA_BRIGHT : MAGMA_BODY;
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread * 0.84,
          l.ry * spread * 0.84,
          col,
          fade * 0.98,
        );
      }

      // Pass 4: Incandescent inner pools & sinuous golden-orange magma channels
      for (const l of lobes) {
        if (!l.isCore) continue;
        const glowPulse = 0.7 + 0.3 * Math.sin(t * 5.2 + l.phase);
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread * 0.56,
          l.ry * spread * 0.56,
          glowPulse * heat > 0.6 ? CORE_GOLD : CORE_ORANGE,
          fade * 0.78 * heat,
        );
      }
      for (const v of veins) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 5.6 + v.phase);
        const shift = Math.sin(t * 2.2 + v.phase) * 0.65;
        p.line(
          v.x0 * spread,
          v.y0 * spread,
          v.x1 * spread + shift,
          v.y1 * spread + shift * 0.5,
          pulse > 0.55 ? CORE_GOLD : CORE_ORANGE,
          fade * heat * 0.88,
        );
      }

      // Pass 5: Lazy drifting basalt crust islands on the liquid magma
      for (const isl of islands) {
        const ox = Math.sin(t * 1.3 + isl.phase) * isl.driftX;
        const oy = Math.cos(t * 1.1 + isl.phase) * isl.driftY;
        p.ellipse(
          (isl.x + ox) * spread,
          (isl.y + oy) * spread,
          isl.rx * spread,
          isl.rx * ISO_SQUASH * spread,
          CRUST_ISLAND,
          fade * 0.92,
        );
      }

      // Pass 6: Slow-swelling molten blister domes that pop bright
      if (lifeFrac < 0.84) {
        for (const b of bubbles) {
          const u = ((t / b.period + b.phase) % 1 + 1) % 1;
          const bx = b.x * spread;
          const by = b.y * spread;
          if (u < 0.78) {
            const grow = u / 0.78;
            const r = b.maxR * Math.sin(grow * Math.PI * 0.5);
            p.circle(bx, by - grow * 0.9, r, grow > 0.62 ? CORE_GOLD : CORE_ORANGE, fade * 0.95);
          } else {
            const popF = 1 - (u - 0.78) / 0.22;
            p.circle(bx, by - 1.5, 0.9, WHITE, fade * popF);
          }
        }
      }

      p.glow(0, -1, 22 * Pwr, CORE_ORANGE, 0.36 * heat * fade);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
