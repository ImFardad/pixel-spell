import { PAL, Rng, TAU, fit, hex } from "@pixelfx/core/index.js";
import { WALL_HEIGHT, type StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Flamethrower",
  desc: "Pressurized 3D cone jet of roaring, licking multi-pass pixel flames and sparks that climbs and spreads across stone walls on impact.",
  size: [400, 260],
  origin: [200, 140],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.fire,
    x: 0,
    y: 0,
    originSx: 0,
    originSy: 0,
    zHeight: 17.5,
    dirFx: 0,
    dirFy: 1,
    active: true,
    boosted: false,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 61,
  },
};

interface FlamePuff {
  sx: number;
  groundSy: number;
  z: number;
  vgx: number;
  vgy: number;
  vz: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  seed: number;
  boosted: boolean;
}

interface JetSpark {
  sx: number;
  groundSy: number;
  z: number;
  psx: number;
  pGroundSy: number;
  pz: number;
  vgx: number;
  vgy: number;
  vz: number;
  life: number;
  maxLife: number;
  boosted: boolean;
}

export function create(o: {
  palette: readonly (string | number)[];
  x?: number;
  y?: number;
  originSx?: number;
  originSy?: number;
  zHeight?: number;
  dirFx?: number;
  dirFy?: number;
  active?: boolean;
  boosted?: boolean;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  const F = fit(o.palette, 8);
  const R = new Rng(o.seed);

  const COL_CORE = hex("#fff8c4");
  const COL_GOLD = hex("#ffd24a");
  const COL_AMBER = hex("#ff9e22");
  const COL_ORANGE = hex("#ff6e14");
  const COL_DARK_ORG = hex("#d93810");
  const COL_CRIMSON = hex("#b51b0e");
  const COL_SMOKE = hex("#261e28");

  const puffs: FlamePuff[] = [];
  const sparks: JetSpark[] = [];

  let age = 0;
  let puffAcc = 0;
  let sparkAcc = 0;

  const collideWall = (
    sx: number,
    groundSy: number,
    z: number,
    vgx: number,
    vgy: number,
    vz: number,
    restitution: number,
    radiusW: number,
  ): { sx: number; groundSy: number; vgx: number; vgy: number; vz: number } => {
    const walls = o.walls;
    if (!walls || walls.length === 0 || z >= WALL_HEIGHT + 2) {
      return { sx, groundSy, vgx, vgy, vz };
    }
    let wPos = screenToWorld(sx, groundSy);
    for (const w of walls) {
      const res = w.resolveCircle(wPos.wx, wPos.wy, radiusW);
      if (res.hit) {
        wPos = { wx: res.wx, wy: res.wy };
        const clamped = worldToScreen(res.wx, res.wy);
        sx = clamped.sx;
        groundSy = clamped.sy;
        const nfx = (res.nx - res.ny) * Math.SQRT1_2;
        const nfy = (res.nx + res.ny) * Math.SQRT1_2;
        const dot = vgx * nfx + vgy * nfy;
        if (dot < 0) {
          const tx = vgx - dot * nfx;
          const ty = vgy - dot * nfy;
          vgx = tx * 0.84 - restitution * dot * nfx + (-nfy) * R.range(-18, 18);
          vgy = ty * 0.84 - restitution * dot * nfy + nfx * R.range(-18, 18);
          vz += 48;
        }
      }
    }
    return { sx, groundSy, vgx, vgy, vz };
  };

  return {
    update(dt: number) {
      age += dt;
      const osx = o.originSx ?? o.x ?? 0;
      const osy = o.originSy ?? o.y ?? 0;
      const z0 = o.zHeight ?? 17.5;
      const dfx = o.dirFx ?? 0;
      const dfy = o.dirFy ?? 1;
      const baseAngle = Math.atan2(dfy, dfx);
      const boosted = Boolean(o.boosted);

      if (o.active !== false) {
        puffAcc += dt * (boosted ? 175 : 125);
        while (puffAcc >= 1) {
          puffAcc -= 1;
          const a = baseAngle + R.range(-0.18, 0.18);
          const spd = boosted ? R.range(310, 415) : R.range(185, 258);
          puffs.push({
            sx: osx + Math.cos(a) * 2,
            groundSy: osy + Math.sin(a) * ISO_SQUASH * 2,
            z: z0 + R.range(-1.2, 1.2),
            vgx: Math.cos(a) * spd,
            vgy: Math.sin(a) * spd,
            vz: R.range(-6, 20),
            r0: boosted ? R.range(2.5, 3.4) : R.range(2.1, 2.9),
            r1: boosted ? R.range(7.2, 9.6) : R.range(5.6, 7.5),
            life: 0,
            maxLife: boosted ? R.range(0.46, 0.68) : R.range(0.34, 0.5),
            seed: R.range(0, TAU),
            boosted,
          });
        }

        sparkAcc += dt * (boosted ? 48 : 30);
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          const a = baseAngle + R.range(-0.24, 0.24);
          const spd = boosted ? R.range(325, 445) : R.range(215, 300);
          const sx = osx + Math.cos(a) * 2;
          const gsy = osy + Math.sin(a) * ISO_SQUASH * 2;
          const z = z0 + R.range(-1.5, 1.5);
          sparks.push({
            sx,
            groundSy: gsy,
            z,
            psx: sx,
            pGroundSy: gsy,
            pz: z,
            vgx: Math.cos(a) * spd,
            vgy: Math.sin(a) * spd,
            vz: R.range(-8, 30),
            life: 0,
            maxLife: boosted ? R.range(0.34, 0.56) : R.range(0.24, 0.44),
            boosted,
          });
        }
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        const drag = Math.exp((p.boosted ? -1.85 : -3.1) * dt);
        p.vgx *= drag;
        p.vgy *= drag;
        p.vz = p.vz * Math.exp(-2.1 * dt) + 34 * dt;

        // Subtle billowing lateral turbulence so flames billow and lick organically
        const turb = Math.sin(p.life * 19 + p.seed) * 16;
        const speed = Math.hypot(p.vgx, p.vgy) || 1;
        const perpX = -p.vgy / speed;
        const perpY = p.vgx / speed;

        p.sx += (p.vgx + perpX * turb) * dt;
        p.groundSy += (p.vgy + perpY * turb) * ISO_SQUASH * dt;
        p.z = Math.max(0, p.z + p.vz * dt);

        const c = collideWall(p.sx, p.groundSy, p.z, p.vgx, p.vgy, p.vz, 0.15, 0.14);
        p.sx = c.sx;
        p.groundSy = c.groundSy;
        p.vgx = c.vgx;
        p.vgy = c.vgy;
        p.vz = c.vz;
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.psx = s.sx;
        s.pGroundSy = s.groundSy;
        s.pz = s.z;
        const drag = Math.exp((s.boosted ? -1.55 : -2.4) * dt);
        s.vgx *= drag;
        s.vgy *= drag;
        s.vz -= 52 * dt;

        s.sx += s.vgx * dt;
        s.groundSy += s.vgy * ISO_SQUASH * dt;
        s.z = Math.max(0, s.z + s.vz * dt);

        const c = collideWall(s.sx, s.groundSy, s.z, s.vgx, s.vgy, s.vz, 0.35, 0.08);
        s.sx = c.sx;
        s.groundSy = c.groundSy;
        s.vgx = c.vgx;
        s.vgy = c.vgy;
        s.vz = c.vz;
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
      const refX = o.x ?? 0;
      const refY = o.y ?? 0;
      const boosted = Boolean(o.boosted);
      const smokeStart = boosted ? 0.78 : 0.84;
      const coreEnd = boosted ? 0.54 : 0.46;

      // Sort back-to-front by isometric ground depth
      puffs.sort((a, b) => a.groundSy - b.groundSy);

      // Pass 1: Outer crimson/dark-orange jagged envelope & licking smoke tips
      for (const f of puffs) {
        const u = f.life / f.maxLife;
        const px = f.sx - refX;
        const py = f.groundSy - f.z - refY;
        const r = f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.72);
        const sway = Math.sin(age * 22 + f.seed) * 1.45 * u;

        if (u >= smokeStart) {
          const sf = 1 - (u - smokeStart) / (1 - smokeStart);
          p.circle(
            px + sway,
            py - r * 0.4,
            r * (boosted ? 1.12 : 0.85),
            COL_SMOKE,
            sf * (boosted ? 0.65 : 0.45),
          );
          continue;
        }

        const fade = u > smokeStart - 0.14 ? 1 - (u - (smokeStart - 0.14)) / 0.14 : 1;
        p.circle(
          px,
          py,
          r,
          (d, ang) => {
            const jag = Math.sin(ang * 4 + f.seed + age * 18) * 0.18;
            return d + jag > 0.78 ? COL_CRIMSON : COL_DARK_ORG;
          },
          0.86 * fade,
        );
        // Upward licking flame tongue off the top of the billow
        if (u > 0.18) {
          p.circle(
            px + sway,
            py - r * 0.62,
            Math.max(1.1, r * 0.56),
            COL_DARK_ORG,
            0.78 * fade,
          );
        }
      }

      // Pass 2: Continuous roaring orange-amber flame river
      for (const f of puffs) {
        const u = f.life / f.maxLife;
        if (u >= 0.76) continue;
        const px = f.sx - refX;
        const py = f.groundSy - f.z - refY;
        const r = (f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.72)) * (0.76 - u * 0.18);
        if (r < 0.8) continue;
        const sway = Math.sin(age * 22 + f.seed) * 1.15 * u;
        const fade = u > 0.6 ? 1 - (u - 0.6) / 0.16 : 1;

        p.circle(
          px + sway * 0.35,
          py - r * 0.15,
          r,
          (d, ang) => {
            const flick = Math.sin(ang * 3 - age * 24 + f.seed) * 0.15;
            return d + flick < 0.45 ? COL_AMBER : COL_ORANGE;
          },
          0.95 * fade,
        );
        // Tapered flickering tip inside the flame body
        p.circle(
          px + sway,
          py - r * 0.72,
          Math.max(0.8, r * 0.42),
          u < 0.4 ? COL_AMBER : COL_ORANGE,
          0.85 * fade,
        );
      }

      // Pass 3: Incandescent white-gold pressurized core & streaking sparks
      for (const f of puffs) {
        const u = f.life / f.maxLife;
        if (u >= coreEnd) continue;
        const px = f.sx - refX;
        const py = f.groundSy - f.z - refY;
        const r = (f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.6)) * (0.54 - u * 0.55);
        if (r < 0.6) continue;
        const fade = 1 - u / coreEnd;
        p.circle(px, py, r, u < 0.18 ? COL_CORE : COL_GOLD, 0.96 * fade);
      }

      for (const s of sparks) {
        const u = s.life / s.maxLife;
        const sx = s.sx - refX;
        const sy = s.groundSy - s.z - refY;
        const psx = s.psx - refX;
        const psy = s.pGroundSy - s.pz - refY;
        const col = u < 0.4 ? COL_CORE : u < 0.75 ? F[5] : F[3];
        p.line(psx, psy, sx, sy, col, 1 - u);
      }

      if (o.active !== false) {
        const osx = (o.originSx ?? refX) - refX;
        const osy = (o.originSy ?? refY) - (o.zHeight ?? 17.5) - refY;
        const flick = 0.85 + 0.15 * Math.sin(age * 36);
        const dfx = o.dirFx ?? 0;
        const dfy = o.dirFy ?? 1;
        p.glow(osx, osy, 24, COL_ORANGE, 0.55 * flick);
        p.glow(osx, osy, 11, COL_GOLD, 0.45 * flick);
        p.glow(osx + dfx * 38, osy + dfy * ISO_SQUASH * 38, 28, COL_ORANGE, 0.34 * flick);
        if (boosted) {
          p.glow(osx + dfx * 78, osy + dfy * ISO_SQUASH * 78, 34, COL_ORANGE, 0.36 * flick);
          p.glow(osx + dfx * 125, osy + dfy * ISO_SQUASH * 125, 38, COL_DARK_ORG, 0.3 * flick);
        }
      }
    },
  };
}
