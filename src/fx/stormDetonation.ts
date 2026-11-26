import { Lights, PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { WALL_HEIGHT, type StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Storm Detonation",
  desc: "Cataclysmic plasma burst triggered when a vertical Sky Strike hits a full-charge Storm Orb.",
  size: [220, 180],
  origin: [110, 105],
  duration: 0.95,
  loop: false,
  fps: 30,
  bg: "over",
  options: {
    palette: PAL.fire,
    radiusPx: 64,
    power: 1.4,
    impactZ: 16,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 193,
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

interface RadialBolt {
  pts: Array<{ x: number; y: number }>;
  endX: number;
  endY: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  radiusPx?: number;
  power?: number;
  impactZ?: number;
  originSx?: number;
  originSy?: number;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  void fit(o.palette, 8);
  const R = new Rng(o.seed);
  const RadiusPx = Math.max(24, o.radiusPx ?? 64);
  const Pwr = Math.max(0.8, Math.min(2.2, o.power ?? 1.4));
  const ImpactZ = o.impactZ ?? 16;
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const COL_VIOLET = hex("#5b5cff");
  const COL_DEEP_CYAN = hex("#2db8ff");
  const COL_CYAN = hex("#9af2ff");

  const lights = new Lights();
  const sparks: Spark3D[] = [];
  const bolts: RadialBolt[] = [];

  const clampFloorToWall = (endX: number, endY: number, expand = 0.08): { x: number; y: number } => {
    if (!walls || walls.length === 0) return { x: endX, y: endY };
    const p0 = screenToWorld(originSx, originSy);
    const p1 = screenToWorld(originSx + endX, originSy + endY);
    const dx = p1.wx - p0.wx;
    const dy = p1.wy - p0.wy;
    let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;
    for (const w of walls) {
      const hit = w.raycast(p0.wx, p0.wy, dx, dy, expand);
      if (hit && hit.t < 1 && (!bestHit || hit.t < bestHit.t)) {
        bestHit = hit;
      }
    }
    if (!bestHit) return { x: endX, y: endY };
    const clamped = worldToScreen(
      bestHit.hitWx + bestHit.nx * 0.05,
      bestHit.hitWy + bestHit.ny * 0.05,
    );
    return { x: clamped.sx - originSx, y: clamped.sy - originSy };
  };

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
  let burst = false;

  return {
    update(dt: number) {
      t += dt;
      lights.update(dt);

      if (!burst) {
        burst = true;
        lights.add(0, -ImpactZ, 68 * Pwr, WHITE, 1.0, 0.16);
        lights.add(0, -ImpactZ * 0.6, 86 * Pwr, COL_CYAN, 1.0, 0.34);
        lights.add(0, -4, 96 * Pwr, COL_VIOLET, 0.85, 0.48);

        for (let b = 0; b < 7; b++) {
          const a = (b / 7) * TAU + R.range(-0.22, 0.22);
          const dist = R.range(0.55, 1.05) * RadiusPx;
          const end = clampFloorToWall(Math.cos(a) * dist, Math.sin(a) * dist * ISO_SQUASH);
          const len = Math.hypot(end.x, end.y + ImpactZ) || 1;
          const pxN = -(end.y + ImpactZ) / len;
          const pyN = end.x / len;
          const pts: Array<{ x: number; y: number }> = [{ x: 0, y: -ImpactZ }];
          const segs = 5;
          for (let s = 1; s < segs; s++) {
            const u = s / segs;
            const jag = R.range(-6.5, 6.5) * (1 - u * 0.3);
            pts.push({
              x: end.x * u + pxN * jag,
              y: -ImpactZ + (end.y + ImpactZ) * u + pyN * jag * 0.75,
            });
          }
          pts.push({ x: end.x, y: end.y });
          bolts.push({ pts, endX: end.x, endY: end.y });
        }

        for (let i = 0; i < 28; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(85, 225) * (0.82 + 0.18 * Pwr);
          const zStart = Math.max(2, ImpactZ + R.range(-5, 5));
          const c = collideWall(
            Math.cos(a) * 2.5,
            Math.sin(a) * 2.5,
            zStart,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(40, 155),
            0.65,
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
            maxLife: R.range(0.28, 0.56),
          });
        }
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
        s.vz -= 390 * dt;
        s.gx += s.vgx * dt;
        s.gy += s.vgy * dt;
        s.z += s.vz * dt;
        const cs = collideWall(s.gx, s.gy, s.z, s.vgx, s.vgy, s.vz, 0.65, 0.08);
        s.gx = cs.gx;
        s.gy = cs.gy;
        s.vgx = cs.vgx;
        s.vgy = cs.vgy;
        s.vz = cs.vz;
        if (s.z <= 0) {
          s.z = 0;
          s.vz = Math.abs(s.vz) * 0.48;
          s.vgx *= 0.68;
          s.vgy *= 0.68;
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
      const drawIsoRing = (rx: number, col: number, alpha: number, segs = 32): void => {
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

      // 1) Blinding expanding plasma core (0..0.18s)
      if (t < 0.18) {
        const cu = t / 0.18;
        const cf = 1 - cu;
        p.circle(0, -ImpactZ, (6 + 15 * cu) * Pwr, cu < 0.45 ? WHITE : COL_CYAN, cf * 0.96);
        p.ellipse(
          0,
          0,
          RadiusPx * (0.35 + 0.55 * cu),
          RadiusPx * (0.35 + 0.55 * cu) * ISO_SQUASH,
          cu < 0.35 ? WHITE : COL_CYAN,
          cf * 0.62,
        );
      }

      // 2) Twin concentric shockwave rings (0..0.48s)
      if (t < 0.48) {
        const su = t / 0.48;
        const sf = Math.max(0, 1 - Math.pow(su, 1.3));
        drawIsoRing(RadiusPx * (0.2 + su * 0.95), su < 0.25 ? WHITE : COL_CYAN, 0.92 * sf);
        drawIsoRing(RadiusPx * (0.1 + su * 0.72), COL_VIOLET, 0.78 * sf);
      }

      // 3) Flickering radial jagged lightning bolts (0..0.38s)
      if (t < 0.38) {
        const bu = t / 0.38;
        const bf = Math.max(0, 1 - bu);
        const jx = (t * 60) % 2 < 1 ? 0.8 : -0.8;
        for (const bolt of bolts) {
          for (let s = 0; s < bolt.pts.length - 1; s++) {
            const p0 = bolt.pts[s];
            const p1 = bolt.pts[s + 1];
            const j0 = s === 0 ? 0 : jx;
            const j1 = s + 1 === bolt.pts.length - 1 ? 0 : jx;
            p.line(p0.x + j0, p0.y - 1, p1.x + j1, p1.y - 1, COL_VIOLET, 0.58 * bf);
            p.line(p0.x + j0, p0.y, p1.x + j1, p1.y, COL_CYAN, 0.88 * bf);
            p.line(p0.x + j0, p0.y, p1.x + j1, p1.y, WHITE, Math.min(1, bf * 1.05));
          }
          p.dot(bolt.endX, bolt.endY, WHITE, bf);
          p.glow(bolt.endX, bolt.endY, 10 * Pwr, COL_DEEP_CYAN, 0.45 * bf);
        }
      }

      // 4) 3D wall-bouncing electric sparks
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const fade = 1 - u;
        const sx = s.gx;
        const sy = s.gy * ISO_SQUASH - s.z;
        const psx = s.pgx;
        const psy = s.pgy * ISO_SQUASH - s.pz;
        p.line(psx, psy, sx, sy, u < 0.38 ? WHITE : COL_CYAN, fade);
      }

      lights.draw(p);
    },
  };
}
