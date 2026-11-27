import { Lights, P, PAL, Particles, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import type { StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Acid Pool",
  desc: "Bubbling neon-green corrosive puddle with popping acid blisters, swirling scum islands, and rising green fume sparks.",
  size: [148, 114],
  origin: [74, 78],
  duration: 5.5,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    power: 1.0,
    duration: 4.4,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 137,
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

interface AcidBubble {
  x: number;
  y: number;
  phase: number;
  period: number;
  maxR: number;
}

interface ScumIsland {
  x: number;
  y: number;
  rx: number;
  phase: number;
  driftX: number;
  driftY: number;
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
  fit(o.palette, 8);
  const R = new Rng(o.seed);
  const Pwr = Math.max(0.55, Math.min(1.85, o.power ?? 1.0));
  const Dur = Math.max(1.5, o.duration ?? 4.4);
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const RIM_OUTER = hex("#0b2917");
  const POOL_MARGIN = hex("#186b2a");
  const ACID_BODY = hex("#2bb83a");
  const ACID_BRIGHT = hex("#58e848");
  const CORE_LIME = hex("#9eff45");
  const CORE_GLOW = hex("#d8ff82");
  const SCUM_COL = hex("#134224");

  const ps = new Particles({
    rng: R,
    ground: () => 2,
    sparks: [WHITE, CORE_GLOW, CORE_LIME, ACID_BRIGHT],
  });
  const lights = new Lights();

  const originW = walls && walls.length > 0 ? screenToWorld(originSx, originSy) : null;

  const clampToNearSide = (
    lx: number,
    ly: number,
    expand = 0.1,
  ): { x: number; y: number; blocked: boolean } => {
    if (!originW || !walls || walls.length === 0) return { x: lx, y: ly, blocked: false };
    const p1 = screenToWorld(originSx + lx, originSy + ly);
    const dx = p1.wx - originW.wx;
    const dy = p1.wy - originW.wy;
    let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;
    for (const w of walls) {
      const hit = w.raycast(originW.wx, originW.wy, dx, dy, expand);
      if (hit && (!bestHit || hit.t < bestHit.t)) bestHit = hit;
    }
    if (!bestHit || bestHit.t >= 1) return { x: lx, y: ly, blocked: false };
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

  const lobes: PoolLobe[] = [];
  const bubbles: AcidBubble[] = [];
  const islands: ScumIsland[] = [];

  const lobeCount = R.int(5, 7);
  for (let i = 0; i < lobeCount; i++) {
    const a = (i / lobeCount) * TAU + R.range(-0.35, 0.35);
    const d = i === 0 ? R.range(0, 1.2) : R.range(3.2, 8.2) * Pwr;
    const c = clampToNearSide(Math.cos(a) * d, Math.sin(a) * d * ISO_SQUASH, 0.12);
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

  for (let i = 0; i < 3; i++) {
    const a = R.range(0, TAU);
    const d = R.range(1.6, 5.2) * Pwr;
    const ci = clampToNearSide(Math.cos(a) * d, Math.sin(a) * d * ISO_SQUASH, 0.12);
    islands.push({
      x: ci.x,
      y: ci.y,
      rx: R.range(1.3, 2.2) * Pwr,
      phase: R.range(0, TAU),
      driftX: R.range(0.4, 0.9),
      driftY: R.range(0.2, 0.45),
    });
  }

  const bubbleCount = Math.round(5 + 4 * Pwr);
  for (let i = 0; i < bubbleCount; i++) {
    const lobe = lobes[i % lobes.length];
    const cb = clampToNearSide(
      lobe.x + R.range(-lobe.rx * 0.45, lobe.rx * 0.45),
      lobe.y + R.range(-lobe.ry * 0.45, lobe.ry * 0.45),
      0.12,
    );
    bubbles.push({
      x: cb.x,
      y: cb.y,
      phase: R.range(0, 1),
      period: R.range(0.55, 1.0),
      maxR: R.range(1.3, 2.3),
    });
  }

  let t = 0;
  let fumeAcc = 0;

  return {
    update(dt: number) {
      t += dt;
      if (t < Dur * 0.85) {
        fumeAcc += dt * (4.8 * Pwr);
        while (fumeAcc >= 1) {
          fumeAcc -= 1;
          const b = R.pick(bubbles);
          ps.spawn(
            P.EMBER,
            b.x + R.range(-1.5, 1.5),
            b.y - 1,
            R.range(-8, 8),
            -R.range(18, 36),
            R.range(0.32, 0.58),
            R.chance(0.45) ? CORE_GLOW : ACID_BRIGHT,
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
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const lifeFrac = t / Dur;
      if (lifeFrac >= 1) return;
      const fade = lifeFrac > 0.72 ? Math.max(0, (1 - lifeFrac) / 0.28) : 1;
      const potency = Math.max(0.32, 1 - lifeFrac * 0.58);

      const spreadU = Math.min(1, t / 0.25);
      const spread = 0.38 + 0.62 * (1 - Math.pow(1 - spreadU, 2.2));

      for (const l of lobes) {
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread + 1.4,
          l.ry * spread + 0.8,
          RIM_OUTER,
          fade * 0.92,
        );
      }

      for (const l of lobes) {
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread,
          l.ry * spread,
          POOL_MARGIN,
          fade * 0.94,
        );
      }

      for (const l of lobes) {
        const conv = 0.5 + 0.5 * Math.sin(t * 4.2 + l.phase);
        const col = conv * potency > 0.52 ? ACID_BRIGHT : ACID_BODY;
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread * 0.84,
          l.ry * spread * 0.84,
          col,
          fade * 0.95,
        );
      }

      for (const l of lobes) {
        if (!l.isCore) continue;
        const glowPulse = 0.7 + 0.3 * Math.sin(t * 5.6 + l.phase);
        p.ellipse(
          l.x * spread,
          l.y * spread,
          l.rx * spread * 0.54,
          l.ry * spread * 0.54,
          glowPulse * potency > 0.62 ? CORE_GLOW : CORE_LIME,
          fade * 0.76 * potency,
        );
      }

      for (const isl of islands) {
        const ox = Math.sin(t * 1.4 + isl.phase) * isl.driftX;
        const oy = Math.cos(t * 1.1 + isl.phase) * isl.driftY;
        p.ellipse(
          (isl.x + ox) * spread,
          (isl.y + oy) * spread,
          isl.rx * spread,
          isl.rx * ISO_SQUASH * spread,
          SCUM_COL,
          fade * 0.85,
        );
      }

      if (lifeFrac < 0.86) {
        for (const b of bubbles) {
          const u = ((t / b.period + b.phase) % 1 + 1) % 1;
          const bx = b.x * spread;
          const by = b.y * spread;
          if (u < 0.76) {
            const grow = u / 0.76;
            const r = b.maxR * Math.sin(grow * Math.PI * 0.5);
            p.circle(bx, by - grow * 1.0, r, grow > 0.6 ? CORE_GLOW : CORE_LIME, fade * 0.95);
          } else {
            const popF = 1 - (u - 0.76) / 0.24;
            p.circle(bx, by - 1.6, 0.9, WHITE, fade * popF);
          }
        }
      }

      p.glow(0, -1, 20 * Pwr, ACID_BRIGHT, 0.34 * potency * fade);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
