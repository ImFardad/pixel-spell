import { Lights, PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { WALL_HEIGHT, type StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Sky Strike",
  desc: "Delayed anti-cover vertical thunderbolt from the sky with converging isometric floor telegraph and wall-bouncing electric sparks.",
  size: [160, 260],
  origin: [80, 215],
  duration: 2.0,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    delay: 0.65,
    radiusPx: 22,
    power: 1.0,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 109,
  },
};

interface Spark3D {
  gx: number;
  gy: number;
  z: number;
  pgx: number;
  pgy: number;
  pz: number;
  vgx: number;
  vgy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface StaticRise {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  delay?: number;
  radiusPx?: number;
  power?: number;
  originSx?: number;
  originSy?: number;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  void fit(o.palette, 8);
  const R = new Rng(o.seed);
  const Delay = Math.max(0.2, o.delay ?? 0.65);
  const RadiusPx = Math.max(12, o.radiusPx ?? 22);
  const Pwr = Math.max(0.6, Math.min(2.0, o.power ?? 1.0));
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const COL_VIOLET = hex("#4f6bff");
  const COL_INDIGO = hex("#7a6bff");
  const COL_CYAN = hex("#8eeeff");
  const COL_DEEP_CYAN = hex("#3bb8ff");

  const lights = new Lights();
  const sparks: Spark3D[] = [];
  const staticRises: StaticRise[] = [];

  // Pre-generate jagged trunk vertices for the vertical sky thunderbolt + 3 fork branches
  const segCount = 14;
  const trunkOffsets: number[] = [0];
  for (let i = 1; i < segCount; i++) {
    const jitter = (1 - i / segCount) * 8.5;
    trunkOffsets.push(R.range(-jitter, jitter));
  }
  trunkOffsets.push(0);

  interface ForkBranch {
    startIdx: number;
    pts: Array<{ x: number; y: number }>;
  }
  const forks: ForkBranch[] = [];
  for (let b = 0; b < 3; b++) {
    const startIdx = R.int(3, segCount - 4);
    const startY = -200 * (1 - startIdx / segCount);
    const dir = b % 2 === 0 ? 1 : -1;
    const pts: Array<{ x: number; y: number }> = [{ x: trunkOffsets[startIdx], y: startY }];
    let cx = trunkOffsets[startIdx];
    let cy = startY;
    for (let s = 0; s < 4; s++) {
      cx += dir * R.range(4, 11) + R.range(-2, 2);
      cy += R.range(12, 22);
      pts.push({ x: cx, y: cy });
    }
    forks.push({ startIdx, pts });
  }

  const collideWall = (
    gx: number,
    gy: number,
    z: number,
    vgx: number,
    vgy: number,
    vz: number,
    restitution: number,
    radiusW: number,
  ): { gx: number; gy: number; vgx: number; vgy: number; vz: number } => {
    if (!walls || walls.length === 0 || z >= WALL_HEIGHT + 2) {
      return { gx, gy, vgx, vgy, vz };
    }
    let wPos = screenToWorld(originSx + gx, originSy + gy * ISO_SQUASH);
    for (const w of walls) {
      const res = w.resolveCircle(wPos.wx, wPos.wy, radiusW);
      if (res.hit) {
        wPos = { wx: res.wx, wy: res.wy };
        const sp = worldToScreen(res.wx, res.wy);
        gx = sp.sx - originSx;
        gy = (sp.sy - originSy) / ISO_SQUASH;
        const nfx = (res.nx - res.ny) * Math.SQRT1_2;
        const nfy = (res.nx + res.ny) * Math.SQRT1_2;
        const dot = vgx * nfx + vgy * nfy;
        if (dot < 0) {
          const tx = vgx - dot * nfx;
          const ty = vgy - dot * nfy;
          vgx = tx * 0.78 - restitution * dot * nfx;
          vgy = ty * 0.78 - restitution * dot * nfy;
        }
      }
    }
    return { gx, gy, vgx, vgy, vz };
  };

  let t = 0;
  let struck = false;
  let riseAcc = 0;

  return {
    update(dt: number) {
      t += dt;
      lights.update(dt);

      if (t < Delay) {
        const u = t / Delay;
        riseAcc += dt * (14 + 28 * u);
        while (riseAcc >= 1) {
          riseAcc -= 1;
          const a = R.range(0, TAU);
          const dist = R.range(0.25, 0.95) * RadiusPx;
          staticRises.push({
            x: Math.cos(a) * dist,
            y: Math.sin(a) * dist * ISO_SQUASH,
            vy: -R.range(24, 52) * (0.8 + 0.5 * u),
            life: 0,
            maxLife: R.range(0.16, 0.3),
          });
        }
      } else if (!struck) {
        struck = true;
        lights.add(0, -10, 48 * Pwr, COL_CYAN, 1.0, 0.24);
        lights.add(0, -45, 32 * Pwr, COL_VIOLET, 0.9, 0.28);
        lights.add(0, -2, 24 * Pwr, WHITE, 1.0, 0.12);

        const count = Math.round(14 + 8 * Pwr);
        for (let i = 0; i < count; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(48, 155) * (0.8 + 0.25 * Pwr);
          const zStart = R.range(1, 5);
          const c = collideWall(
            Math.cos(a) * 2,
            Math.sin(a) * 2,
            zStart,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(50, 145),
            0.62,
            0.08,
          );
          sparks.push({
            gx: c.gx,
            gy: c.gy,
            z: zStart,
            pgx: c.gx,
            pgy: c.gy,
            pz: zStart,
            vgx: c.vgx,
            vgy: c.vgy,
            vz: c.vz,
            life: 0,
            maxLife: R.range(0.22, 0.44),
          });
        }
      }

      for (let i = staticRises.length - 1; i >= 0; i--) {
        const s = staticRises[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          staticRises.splice(i, 1);
          continue;
        }
        s.y += s.vy * dt;
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.pgx = s.gx;
        s.pgy = s.gy;
        s.pz = s.z;
        s.vz -= 360 * dt;
        s.gx += s.vgx * dt;
        s.gy += s.vgy * ISO_SQUASH * dt * (1 / ISO_SQUASH); // un-squashed step
        s.z += s.vz * dt;
        const cs = collideWall(s.gx, s.gy, s.z, s.vgx, s.vgy, s.vz, 0.62, 0.08);
        s.gx = cs.gx;
        s.gy = cs.gy;
        s.vgx = cs.vgx;
        s.vgy = cs.vgy;
        s.vz = cs.vz;
        if (s.z <= 0) {
          s.z = 0;
          s.vz = Math.abs(s.vz) * 0.42;
          s.vgx *= 0.65;
          s.vgy *= 0.65;
        }
      }
    },
    draw(p: {
      ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a?: number): void;
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const drawIsoRing = (rx: number, col: number, alpha: number, segs = 28): void => {
        if (rx < 1 || alpha <= 0.02) return;
        const ry = rx * ISO_SQUASH;
        let px0 = rx;
        let py0 = 0;
        for (let i = 1; i <= segs; i++) {
          const a = (i / segs) * TAU;
          const px1 = Math.cos(a) * rx;
          const py1 = Math.sin(a) * ry;
          p.line(px0, py0, px1, py1, col, alpha);
          px0 = px1;
          py0 = py1;
        }
      };

      if (t < Delay) {
        // Phase 1: Ground Telegraph Ring & Converging Charge Countdown
        const u = t / Delay;
        const intense = u > 0.72 ? 1.0 : 0.72 + 0.2 * Math.sin(t * 28);
        const outerCol = u > 0.78 ? COL_CYAN : COL_INDIGO;

        p.ellipse(0, 0, RadiusPx * 0.96, RadiusPx * 0.96 * ISO_SQUASH, COL_VIOLET, 0.14 + 0.12 * u);
        drawIsoRing(RadiusPx, outerCol, 0.88 * intense);

        // Converging inner ring closing cleanly onto (0,0) as t -> Delay
        const innerRx = Math.max(1.2, RadiusPx * (1 - u));
        drawIsoRing(innerRx, u > 0.72 ? WHITE : COL_CYAN, 0.92);

        // Crosshair ticks & flickering floor arcs
        const tk = 3;
        p.line(-RadiusPx - 1, 0, -RadiusPx + tk, 0, COL_CYAN, 0.75);
        p.line(RadiusPx + 1, 0, RadiusPx - tk, 0, COL_CYAN, 0.75);
        const ry = RadiusPx * ISO_SQUASH;
        p.line(0, -ry - 1, 0, -ry + 2, COL_CYAN, 0.75);
        p.line(0, ry + 1, 0, ry - 2, COL_CYAN, 0.75);

        if (R.chance(0.45 + 0.4 * u)) {
          const a = R.range(0, TAU);
          const r0 = R.range(0.15, 0.55) * RadiusPx;
          const r1 = R.range(0.65, 0.95) * RadiusPx;
          p.line(
            Math.cos(a) * r0,
            Math.sin(a) * r0 * ISO_SQUASH,
            Math.cos(a + 0.25) * r1,
            Math.sin(a + 0.25) * r1 * ISO_SQUASH,
            u > 0.72 ? WHITE : COL_CYAN,
            0.78,
          );
        }

        for (const sr of staticRises) {
          const sf = 1 - sr.life / sr.maxLife;
          p.dot(sr.x, sr.y, sf > 0.5 ? WHITE : COL_CYAN, sf * 0.9);
        }

        p.glow(0, 0, RadiusPx * 1.15, COL_VIOLET, 0.22 + 0.25 * u);
        return;
      }

      // Phase 2: Vertical Sky Thunderbolt Impact
      const postT = t - Delay;
      const boltDur = 0.56;
      if (postT < boltDur) {
        const u = postT / boltDur;
        const fade = Math.max(0, 1 - Math.pow(u, 1.35));
        const jitterX = (postT * 60) % 2 < 1 ? 0.6 : -0.6;

        // Expanding floor shockwave disc & arcs
        if (postT < 0.2) {
          const fu = postT / 0.2;
          const fAlpha = 1 - fu;
          p.ellipse(
            0,
            0,
            RadiusPx * (0.4 + 0.75 * fu),
            RadiusPx * (0.4 + 0.75 * fu) * ISO_SQUASH,
            fu < 0.35 ? WHITE : COL_CYAN,
            0.72 * fAlpha,
          );
        }
        drawIsoRing(RadiusPx * (0.75 + u * 0.4), COL_DEEP_CYAN, 0.75 * fade);

        // Sky bolt trunk segments (from y = -200 down to y = 0)
        for (let i = 0; i < segCount; i++) {
          const y0 = -200 * (1 - i / segCount);
          const y1 = -200 * (1 - (i + 1) / segCount);
          const x0 = trunkOffsets[i] + (i > 0 && i < segCount ? jitterX : 0);
          const x1 = trunkOffsets[i + 1] + (i + 1 < segCount ? jitterX : 0);

          // Outer storm-violet width
          p.line(x0 - 2, y0, x1 - 2, y1, COL_VIOLET, 0.55 * fade);
          p.line(x0 + 2, y0, x1 + 2, y1, COL_VIOLET, 0.55 * fade);
          // Electric cyan sheath
          p.line(x0 - 1, y0, x1 - 1, y1, COL_CYAN, 0.85 * fade);
          p.line(x0 + 1, y0, x1 + 1, y1, COL_CYAN, 0.85 * fade);
          // Incandescent white spine
          p.line(x0, y0, x1, y1, WHITE, Math.min(1, fade * 1.15));
        }

        // Mid-air fork branches
        for (const f of forks) {
          for (let i = 0; i < f.pts.length - 1; i++) {
            p.line(
              f.pts[i].x + jitterX,
              f.pts[i].y,
              f.pts[i + 1].x + jitterX,
              f.pts[i + 1].y,
              i === 0 ? WHITE : COL_CYAN,
              0.75 * fade,
            );
          }
        }

        // Ground impact flare + bolt glows
        p.circle(0, -1, (4.5 + 3 * Pwr) * fade, WHITE, 0.9 * fade);
        p.glow(0, -2, 34 * Pwr, COL_CYAN, 0.65 * fade);
        p.glow(0, -70, 26 * Pwr, COL_VIOLET, 0.45 * fade);
      }

      // 3D Wall-bouncing ground sparks
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const fade = 1 - u;
        const sx = s.gx;
        const sy = s.gy * ISO_SQUASH - s.z;
        const psx = s.pgx;
        const psy = s.pgy * ISO_SQUASH - s.pz;
        p.line(psx, psy, sx, sy, u < 0.4 ? WHITE : COL_CYAN, fade);
      }

      lights.draw(p);
    },
  };
}
