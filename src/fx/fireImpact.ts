import {
  Lights,
  PAL,
  Rng,
  TAU,
  WHITE,
  fit,
  hex,
  mix,
  scale,
} from "@pixelfx/core/index.js";
import { WALL_HEIGHT, type StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Fire impact",
  desc: "3D isometric ballistic fire blast: 360-degree arcing fire globs, sparks, billows, and tumbling stone chunks with floor shadows.",
  size: [240, 200],
  origin: [120, 120],
  duration: 1.5,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: PAL.fire,
    power: 1,
    impactZ: 17,
    originSx: 0,
    originSy: 0,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 29,
  },
};

interface Glob3D {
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
  bounces: number;
  sizzle: number;
  rest: boolean;
}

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
  hot: boolean;
}

interface Billow3D {
  gx: number;
  gy: number;
  z: number;
  vgx: number;
  vgy: number;
  vz: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
}

interface Rock3D {
  gx: number;
  gy: number;
  z: number;
  vgx: number;
  vgy: number;
  vz: number;
  a: number;
  va: number;
  s: number;
  life: number;
  maxLife: number;
  rest: boolean;
}

interface DustPop {
  gx: number;
  gy: number;
  z: number;
  vgx: number;
  vgy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const GRAV_3D = 420;

export function create(o: {
  palette: readonly (string | number)[];
  power?: number;
  impactZ?: number;
  originSx?: number;
  originSy?: number;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const Pwr = Math.max(0.55, Math.min(2.0, o.power ?? 1));
  const Z0 = o.impactZ ?? 17;
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const walls = o.walls;
  const isBlast = Pwr >= 1.05;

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
        const screenPos = worldToScreen(res.wx, res.wy);
        gx = screenPos.sx - originSx;
        gy = (screenPos.sy - originSy) / ISO_SQUASH;
        const nfx = (res.nx - res.ny) * Math.SQRT1_2;
        const nfy = (res.nx + res.ny) * Math.SQRT1_2;
        const dot = vgx * nfx + vgy * nfy;
        if (dot < 0) {
          const tx = vgx - dot * nfx;
          const ty = vgy - dot * nfy;
          vgx = tx * 0.78 - restitution * dot * nfx;
          vgy = ty * 0.78 - restitution * dot * nfy;
          if (vz > -20) {
            vz += Math.abs(dot) * 0.08;
          }
        }
      }
    }
    return { gx, gy, vgx, vgy, vz };
  };

  const shadowCol = hex("#0b0d15");
  const stoneRim = hex("#141724");
  const stoneDark = hex("#2c344d");
  const stoneMid = hex("#526085");
  const stoneLit = hex("#8497bf");
  const dustCol = mix(scale(stoneMid, 1.1), hex("#a69a94"), 0.35);

  const lights = new Lights();
  lights.add(0, -Z0, 52 * Pwr, F[4], Math.min(1, 0.85 * Pwr), 0.36);
  lights.add(0, -Z0, 24 * Pwr, WHITE, 1.0, 0.1);

  const globs: Glob3D[] = [];
  const sparks: Spark3D[] = [];
  const billows: Billow3D[] = [];
  const rocks: Rock3D[] = [];
  const dust: DustPop[] = [];

  // 1) 3D Fire Billows expanding in 360° + rising upward
  const billowCount = isBlast ? Math.round(18 * Pwr) : 7;
  for (let i = 0; i < billowCount; i++) {
    const a = R.range(0, TAU);
    const sp = isBlast ? R.range(24, 95) * Pwr : R.range(16, 48) * Pwr;
    const zStart = Z0 * R.range(0.55, 1.0);
    const c = collideWall(
      Math.cos(a) * R.range(0, 4),
      Math.sin(a) * R.range(0, 4),
      zStart,
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      isBlast ? R.range(28, 125) * (0.75 + 0.25 * Pwr) : R.range(18, 52),
      0.22,
      0.14,
    );
    billows.push({
      gx: c.gx,
      gy: c.gy,
      z: zStart,
      vgx: c.vgx,
      vgy: c.vgy,
      vz: c.vz,
      r0: (isBlast ? 3.2 : 2.1) * (0.75 + 0.25 * Pwr),
      r1: (isBlast ? 5.6 : 3.2) * (0.8 + 0.25 * Pwr),
      life: 0,
      maxLife: isBlast ? R.range(0.28, 0.58) : R.range(0.18, 0.34),
    });
  }

  // 2) 3D Arcing Fire Globs that splash in 360°, bounce on z=0, and sizzle on the stone tiles
  const globCount = isBlast ? Math.round(14 * Pwr) : 5;
  for (let i = 0; i < globCount; i++) {
    const a = R.range(0, TAU);
    const sp = isBlast ? R.range(48, 145) * (0.8 + 0.25 * Pwr) : R.range(30, 82) * Pwr;
    const zStart = Z0 * R.range(0.7, 1.0);
    globs.push({
      gx: 0,
      gy: 0,
      z: zStart,
      pgx: 0,
      pgy: 0,
      pz: zStart,
      vgx: Math.cos(a) * sp,
      vgy: Math.sin(a) * sp,
      vz: isBlast ? R.range(65, 165) : R.range(35, 95),
      r: isBlast ? R.range(1.4, 2.5) : R.range(1.1, 1.8),
      life: 0,
      maxLife: isBlast ? R.range(0.7, 1.35) : R.range(0.32, 0.56),
      bounces: 0,
      sizzle: R.range(0, TAU),
      rest: false,
    });
  }

  // 3) 3D High-velocity Sparks arcing & bouncing across the isometric floor
  const sparkCount = isBlast ? Math.round(30 * Pwr) : 12;
  for (let i = 0; i < sparkCount; i++) {
    const a = R.range(0, TAU);
    const sp = isBlast ? R.range(85, 220) * (0.8 + 0.25 * Pwr) : R.range(50, 125) * Pwr;
    const zStart = Z0 * R.range(0.75, 1.05);
    sparks.push({
      gx: 0,
      gy: 0,
      z: zStart,
      pgx: 0,
      pgy: 0,
      pz: zStart,
      vgx: Math.cos(a) * sp,
      vgy: Math.sin(a) * sp,
      vz: isBlast ? R.range(40, 175) : R.range(20, 95),
      life: 0,
      maxLife: isBlast ? R.range(0.24, 0.56) : R.range(0.14, 0.32),
      hot: R.chance(0.45),
    });
  }

  // 4) 3D Tumbling Stone Chunks on Mega Fireball blasts
  if (isBlast) {
    const rockCount = Math.round(10 * Pwr);
    for (let i = 0; i < rockCount; i++) {
      const a = R.range(0, TAU);
      const sp = R.range(42, 125) * (0.8 + 0.25 * Pwr);
      const zStart = R.range(2, 8);
      const c = collideWall(
        R.range(-4, 4),
        R.range(-4, 4),
        zStart,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        R.range(95, 190) * (0.85 + 0.2 * Pwr),
        0.42,
        0.10,
      );
      rocks.push({
        gx: c.gx,
        gy: c.gy,
        z: zStart,
        vgx: c.vgx,
        vgy: c.vgy,
        vz: c.vz,
        a: R.range(0, TAU),
        va: R.range(-16, 16),
        s: R.range(1.4, 2.5),
        life: 0,
        maxLife: R.range(0.85, 1.35),
        rest: false,
      });
    }
  }

  const projX = (gx: number): number => gx;
  const projY = (gy: number, z: number): number => gy * ISO_SQUASH - z;

  let t = 0;
  return {
    update(dt: number) {
      t += dt;
      lights.update(dt);

      for (let i = billows.length - 1; i >= 0; i--) {
        const b = billows[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          billows.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-3.6 * dt);
        b.vgx *= drag;
        b.vgy *= drag;
        b.vz = b.vz * drag + 22 * dt;
        b.gx += b.vgx * dt;
        b.gy += b.vgy * dt;
        b.z = Math.max(0, b.z + b.vz * dt);
        const cb = collideWall(b.gx, b.gy, b.z, b.vgx, b.vgy, b.vz, 0.22, 0.14);
        b.gx = cb.gx;
        b.gy = cb.gy;
        b.vgx = cb.vgx;
        b.vgy = cb.vgy;
        b.vz = cb.vz;
      }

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
          const cg = collideWall(g.gx, g.gy, g.z, g.vgx, g.vgy, g.vz, 0.46, 0.10);
          g.gx = cg.gx;
          g.gy = cg.gy;
          g.vgx = cg.vgx;
          g.vgy = cg.vgy;
          g.vz = cg.vz;
          if (g.z <= 0) {
            g.z = 0;
            if (g.bounces < 1 && Math.abs(g.vz) > 45) {
              g.bounces++;
              g.vz = Math.abs(g.vz) * 0.34;
              g.vgx *= 0.55;
              g.vgy *= 0.55;
            } else {
              g.rest = true;
              g.vgx = 0;
              g.vgy = 0;
              g.vz = 0;
            }
          }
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
        s.vz -= GRAV_3D * 0.85 * dt;
        s.gx += s.vgx * dt;
        s.gy += s.vgy * dt;
        s.z += s.vz * dt;
        const cs = collideWall(s.gx, s.gy, s.z, s.vgx, s.vgy, s.vz, 0.62, 0.06);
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

      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          rocks.splice(i, 1);
          continue;
        }
        if (r.rest) continue;
        r.vz -= GRAV_3D * 1.1 * dt;
        r.gx += r.vgx * dt;
        r.gy += r.vgy * dt;
        r.z += r.vz * dt;
        r.a += r.va * dt;
        const cr = collideWall(r.gx, r.gy, r.z, r.vgx, r.vgy, r.vz, 0.42, 0.10);
        r.gx = cr.gx;
        r.gy = cr.gy;
        r.vgx = cr.vgx;
        r.vgy = cr.vgy;
        r.vz = cr.vz;
        if (r.z <= 0) {
          r.z = 0;
          if (Math.abs(r.vz) > 55) {
            r.vz = Math.abs(r.vz) * 0.36;
            r.vgx *= 0.62;
            r.vgy *= 0.62;
            r.va *= 0.55;
          } else {
            r.rest = true;
            r.vgx = 0;
            r.vgy = 0;
            r.vz = 0;
            for (let k = 0; k < 2; k++) {
              const da = R.range(0, TAU);
              dust.push({
                gx: r.gx,
                gy: r.gy,
                z: 0.5,
                vgx: Math.cos(da) * R.range(10, 28),
                vgy: Math.sin(da) * R.range(10, 28),
                vz: R.range(12, 26),
                life: 0,
                maxLife: R.range(0.22, 0.38),
              });
            }
          }
        }
      }

      for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          dust.splice(i, 1);
          continue;
        }
        d.gx += d.vgx * dt;
        d.gy += d.vgy * dt;
        d.z += d.vz * dt;
        d.vz -= 65 * dt;
        const cd = collideWall(d.gx, d.gy, d.z, d.vgx, d.vgy, d.vz, 0.2, 0.06);
        d.gx = cd.gx;
        d.gy = cd.gy;
        d.vgx = cd.vgx;
        d.vgy = cd.vgy;
        d.vz = cd.vz;
        if (d.z < 0) d.z = 0;
      }
    },
    draw(p: {
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a?: number): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      // A) Floor shadows & landed fire glob glow on z=0 isometric ground plane
      for (const r of rocks) {
        const fade = Math.min(1, (r.maxLife - r.life) / 0.35);
        const rx = Math.max(1.0, r.s * (1 - Math.min(0.45, r.z / 70)));
        p.ellipse(projX(r.gx), projY(r.gy, 0), rx, rx * ISO_SQUASH, shadowCol, 0.5 * fade);
      }
      for (const g of globs) {
        const fade = Math.max(0, 1 - g.life / g.maxLife);
        p.glow(projX(g.gx), projY(g.gy, 0), 6, F[4], (g.rest ? 0.34 : 0.16) * fade);
      }

      // B) Dust pops where rocks hit the stone floor
      for (const d of dust) {
        const a = 1 - d.life / d.maxLife;
        p.dot(projX(d.gx), projY(d.gy, d.z), dustCol, a * 0.85);
      }

      // C) 3D Volumetric fire billows (depth sorted back-to-front by gy)
      billows.sort((a, b) => a.gy - b.gy);
      for (const b of billows) {
        const u = b.life / b.maxLife;
        const r = b.r0 + (b.r1 - b.r0) * Math.sin(u * Math.PI * 0.85);
        const sx = projX(b.gx);
        const sy = projY(b.gy, b.z);
        const col = u < 0.22 ? F[7] : u < 0.45 ? F[5] : u < 0.72 ? F[4] : F[2];
        p.circle(sx, sy, r, col, 1 - u * 0.75);
      }

      // D) 3D Tumbling Stone Chunks
      rocks.sort((a, b) => a.gy - b.gy);
      for (const r of rocks) {
        const fade = Math.min(1, (r.maxLife - r.life) / 0.35);
        const sx = Math.round(projX(r.gx));
        const sy = Math.round(projY(r.gy, r.z));
        const ca = Math.cos(r.a);
        const sa = Math.sin(r.a);
        const lim = Math.ceil(r.s) + 1;
        for (let py = -lim; py <= lim; py++) {
          for (let px = -lim; px <= lim; px++) {
            const u = (px + 0.5) * ca + (py + 0.5) * sa;
            const v = -(px + 0.5) * sa + (py + 0.5) * ca;
            const d = Math.abs(u) / r.s + Math.abs(v) / (r.s * 0.65);
            if (d > 1.25) continue;
            const col = d > 1 ? stoneRim : v < 0 ? (u < 0 ? stoneLit : stoneMid) : stoneDark;
            p.dot(sx + px, sy + py, col, fade);
          }
        }
      }

      // E) 3D Arcing & Sizzling Fire Globs
      for (const g of globs) {
        const u = g.life / g.maxLife;
        const fade = Math.max(0, 1 - u);
        const sx = projX(g.gx);
        const sy = projY(g.gy, g.z);
        if (g.rest) {
          // Tiny flickering flame puddle on the isometric tile where it landed
          const flick = 0.75 + 0.25 * Math.sin(t * 24 + g.sizzle);
          p.ellipse(sx, sy, g.r * 1.15 * fade, g.r * ISO_SQUASH * fade, F[3], fade);
          p.circle(sx, sy - 1.2 * flick, Math.max(0.8, g.r * 0.65 * fade), u < 0.45 ? F[6] : F[4], fade);
        } else {
          const psx = projX(g.pgx);
          const psy = projY(g.pgy, g.pz);
          p.line(psx, psy, sx, sy, F[4], fade * 0.85);
          p.circle(sx, sy, g.r * (0.7 + 0.3 * fade), u < 0.35 ? F[6] : F[4], fade);
        }
      }

      // F) 3D Sparks
      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const fade = 1 - u;
        const sx = projX(s.gx);
        const sy = projY(s.gy, s.z);
        const psx = projX(s.pgx);
        const psy = projY(s.pgy, s.pz);
        const col = s.hot && u < 0.45 ? WHITE : u < 0.65 ? F[6] : F[4];
        p.line(psx, psy, sx, sy, col, fade);
      }

      // G) Core Blast Flash at impact elevation Z0
      if (isBlast && t < 0.12) {
        const kf = 1 - t / 0.12;
        const r = 13 * Pwr * (0.45 + 0.55 * kf);
        p.circle(0, -Z0, r + 2, F[2]);
        p.circle(0, -Z0, r, kf > 0.45 ? F[6] : F[5]);
        p.circle(0, -Z0, r * 0.55, kf > 0.35 ? WHITE : F[6]);
      } else if (!isBlast && t < 0.07) {
        const kf = 1 - t / 0.07;
        p.circle(0, -Z0, 6.5 * Pwr * kf + 1.5, F[5]);
        p.circle(0, -Z0, 4.5 * Pwr * kf, WHITE);
      }

      const glowFade = Math.max(0, 1 - t / (isBlast ? 0.45 : 0.24));
      if (glowFade > 0) {
        p.glow(0, -Z0 * 0.5, (isBlast ? 38 : 20) * Pwr, F[4], (isBlast ? 0.72 : 0.45) * glowFade);
      }

      lights.draw(p);
    },
  };
}
