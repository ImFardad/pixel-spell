import { Lights, PAL, Rng, TAU, WHITE, fit, hex } from "@pixelfx/core/index.js";
import { WALL_HEIGHT, type StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Molten Splash",
  desc: "3D isometric viscous magma crown splat with stretchy lava droplets colliding against walls and flattening impact ring.",
  size: [200, 170],
  origin: [100, 102],
  duration: 1.15,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    power: 1.0,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 91,
  },
};

interface MagmaGlob {
  gx: number;
  gy: number;
  z: number;
  pgx: number;
  pgy: number;
  pz: number;
  vgx: number;
  vgy: number;
  vz: number;
  r: number;
  life: number;
  maxLife: number;
  rest: boolean;
}

interface HeatWisp {
  gx: number;
  gy: number;
  z: number;
  vgx: number;
  vgy: number;
  vz: number;
  r: number;
  life: number;
  maxLife: number;
}

const GRAV_3D = 430;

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
  const Pwr = Math.max(0.55, Math.min(1.85, o.power ?? 1.0));
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;

  const RING_HOT = hex("#ffe880");
  const RING_MID = hex("#ff6814");
  const RING_DARK = hex("#9e180c");
  const CRUST_DARK = hex("#261015");
  const STEAM_COL = hex("#292129");

  const lights = new Lights();
  lights.add(0, -3, 38 * Pwr, RING_MID, 0.85, 0.24);
  lights.add(0, -3, 18 * Pwr, RING_HOT, 0.9, 0.12);

  const globs: MagmaGlob[] = [];
  const wisps: HeatWisp[] = [];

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
          vgx = tx * 0.72 - restitution * dot * nfx;
          vgy = ty * 0.72 - restitution * dot * nfy;
        }
      }
    }
    return { gx, gy, vgx, vgy, vz };
  };

  // 1) Steep crown fountain of heavy viscous magma globs
  const globCount = Math.round(12 + 6 * Pwr);
  for (let i = 0; i < globCount; i++) {
    const a = (i / globCount) * TAU + R.range(-0.22, 0.22);
    const sp = R.range(24, 96) * (0.78 + 0.28 * Pwr);
    const zStart = R.range(1.5, 4.5);
    const c = collideWall(
      Math.cos(a) * R.range(0, 3),
      Math.sin(a) * R.range(0, 3),
      zStart,
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(95, 195) * (0.82 + 0.22 * Pwr),
      0.38,
      0.1,
    );
    globs.push({
      gx: c.gx,
      gy: c.gy,
      z: zStart,
      pgx: c.gx,
      pgy: c.gy,
      pz: zStart,
      vgx: c.vgx,
      vgy: c.vgy,
      vz: c.vz,
      r: R.range(1.3, 2.35) * (0.85 + 0.2 * Pwr),
      life: 0,
      maxLife: R.range(0.45, 0.92),
      rest: false,
    });
  }

  // 2) Slow-rising dark charcoal heat wisps
  const wispCount = R.int(4, 6);
  for (let i = 0; i < wispCount; i++) {
    const a = R.range(0, TAU);
    wisps.push({
      gx: Math.cos(a) * R.range(2, 7) * Pwr,
      gy: Math.sin(a) * R.range(2, 7) * Pwr,
      z: R.range(2, 6),
      vgx: Math.cos(a) * R.range(6, 18),
      vgy: Math.sin(a) * R.range(6, 18),
      vz: R.range(14, 28),
      r: R.range(1.5, 2.6),
      life: 0,
      maxLife: R.range(0.4, 0.72),
    });
  }

  const projX = (gx: number): number => gx;
  const projY = (gy: number, z: number): number => gy * ISO_SQUASH - z;

  let t = 0;
  return {
    update(dt: number) {
      t += dt;
      lights.update(dt);

      for (let i = globs.length - 1; i >= 0; i--) {
        const g = globs[i];
        g.life += dt;
        if (g.life >= g.maxLife) {
          globs.splice(i, 1);
          continue;
        }
        g.pgx = g.gx;
        g.pgy = g.gy;
        g.pz = g.z;
        if (!g.rest) {
          g.vz -= GRAV_3D * dt;
          g.gx += g.vgx * dt;
          g.gy += g.vgy * dt;
          g.z += g.vz * dt;
          const cg = collideWall(g.gx, g.gy, g.z, g.vgx, g.vgy, g.vz, 0.38, 0.1);
          g.gx = cg.gx;
          g.gy = cg.gy;
          g.vgx = cg.vgx;
          g.vgy = cg.vgy;
          g.vz = cg.vz;
          if (g.z <= 0) {
            g.z = 0;
            g.rest = true;
            g.vgx = 0;
            g.vgy = 0;
            g.vz = 0;
          }
        }
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.life += dt;
        if (w.life >= w.maxLife) {
          wisps.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-3.2 * dt);
        w.vgx *= drag;
        w.vgy *= drag;
        w.gx += w.vgx * dt;
        w.gy += w.vgy * dt;
        w.z += w.vz * dt;
        const cw = collideWall(w.gx, w.gy, w.z, w.vgx, w.vgy, w.vz, 0.2, 0.1);
        w.gx = cw.gx;
        w.gy = cw.gy;
        w.vgx = cw.vgx;
        w.vgy = cw.vgy;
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
      ellipse(
        cx: number,
        cy: number,
        rx: number,
        ry: number,
        c: number | ((d: number, ang: number) => number),
        a?: number,
      ): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      // 1) Flattening impact splat ring on landing (0..0.18s)
      if (t < 0.18) {
        const u = t / 0.18;
        const fade = 1 - u;
        const rx = (5 + 11 * u) * Pwr;
        const ry = rx * ISO_SQUASH;
        p.ellipse(
          0,
          0,
          rx,
          ry,
          (d) => (d > 0.72 ? RING_DARK : d > 0.38 ? RING_MID : RING_HOT),
          fade * 0.85,
        );
      }

      // 2) Heat steam wisps
      for (const w of wisps) {
        const u = w.life / w.maxLife;
        p.circle(
          projX(w.gx),
          projY(w.gy, w.z),
          w.r * (0.8 + 0.6 * u),
          STEAM_COL,
          (1 - u) * 0.45,
        );
      }

      // 3) Stretching viscous crown lava globs + sizzling landed magma flecks
      globs.sort((a, b) => a.gy - b.gy);
      for (const g of globs) {
        const u = g.life / g.maxLife;
        const fade = Math.max(0, 1 - u);
        const sx = projX(g.gx);
        const sy = projY(g.gy, g.z);
        if (g.rest) {
          const sR = g.r * (1.25 - 0.35 * u);
          p.ellipse(sx, sy, sR * 1.25, sR * ISO_SQUASH * 1.25, CRUST_DARK, fade * 0.85);
          p.circle(sx, sy - 0.5, Math.max(0.7, sR * 0.65), u < 0.5 ? RING_MID : RING_DARK, fade);
        } else {
          const psx = projX(g.pgx);
          const psy = projY(g.pgy, g.pz);
          p.line(psx, psy, sx, sy, u < 0.35 ? RING_HOT : RING_MID, fade * 0.9);
          p.circle(sx, sy, g.r * (0.75 + 0.25 * fade), u < 0.28 ? WHITE : RING_MID, fade);
        }
      }

      const gFade = Math.max(0, 1 - t / 0.28);
      if (gFade > 0) {
        p.glow(0, -2, 24 * Pwr, F[4], 0.48 * gFade);
      }
      lights.draw(p);
    },
  };
}
