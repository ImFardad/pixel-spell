import { PAL, Rng, fit, hex } from "@pixelfx/core/index.js";
import type { StoneWall } from "../game/wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "../game/world";

export const meta = {
  name: "Wind Gust",
  desc: "Fast sweeping gale burst with layered crescent wind arcs and swirling air streaks clipped against walls.",
  size: [220, 140],
  origin: [110, 76],
  duration: 0.44,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.fire,
    originSx: 0,
    originSy: 0,
    zHeight: 16,
    dirFx: 0,
    dirFy: 1,
    power: 1.0,
    reverse: false,
    walls: undefined as readonly StoneWall[] | undefined,
    seed: 191,
  },
};

interface WindStreak {
  uDelay: number;
  spreadAngle: number;
  maxDist: number;
  arcSpan: number;
  thickness: number;
  speedMul: number;
  tint: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  originSx?: number;
  originSy?: number;
  zHeight?: number;
  dirFx?: number;
  dirFy?: number;
  power?: number;
  reverse?: boolean;
  walls?: readonly StoneWall[];
  seed: number;
}) {
  fit(o.palette, 8);
  const R = new Rng(o.seed);
  const Dur = 0.42;
  const originSx = o.originSx ?? 0;
  const originSy = o.originSy ?? 0;
  const zHeight = o.zHeight ?? 16;
  const dirFx = o.dirFx ?? 0;
  const dirFy = o.dirFy ?? 1;
  const power = Math.max(0.6, Math.min(1.5, o.power ?? 1.0));
  const reverse = Boolean(o.reverse);
  const walls = o.walls;

  const WIND_WHITE = hex("#e4fcfb");
  const WIND_BRIGHT = hex("#a6efe9");
  const WIND_MID = hex("#6bd4cd");
  const WIND_DEEP = hex("#3aa8a6");

  const baseAngle = Math.atan2(dirFy, dirFx);
  const originW = walls && walls.length > 0 ? screenToWorld(originSx, originSy) : null;

  const clipToWall = (fx: number, fy: number): { sx: number; sy: number } => {
    if (!originW || !walls || walls.length === 0) {
      return { sx: fx, sy: fy * ISO_SQUASH };
    }
    const p1 = screenToWorld(originSx + fx, originSy + fy * ISO_SQUASH);
    const dx = p1.wx - originW.wx;
    const dy = p1.wy - originW.wy;
    let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;
    for (const w of walls) {
      const hit = w.raycast(originW.wx, originW.wy, dx, dy, 0.08);
      if (hit && hit.t < 1 && (!bestHit || hit.t < bestHit.t)) bestHit = hit;
    }
    if (!bestHit) return { sx: fx, sy: fy * ISO_SQUASH };
    const sp = worldToScreen(bestHit.hitWx + bestHit.nx * 0.05, bestHit.hitWy + bestHit.ny * 0.05);
    return { sx: sp.sx - originSx, sy: sp.sy - originSy };
  };

  const streaks: WindStreak[] = [];
  for (let i = 0; i < 16; i++) {
    streaks.push({
      uDelay: (i % 4) * 0.045,
      spreadAngle: R.range(-0.58, 0.58),
      maxDist: (58 + R.range(0, 48)) * power,
      arcSpan: R.range(0.28, 0.56),
      thickness: R.range(0.9, 1.8),
      speedMul: R.range(0.85, 1.2),
      tint: i % 3 === 0 ? WIND_WHITE : i % 2 === 0 ? WIND_BRIGHT : WIND_MID,
    });
  }

  let t = 0;
  return {
    update(dt: number) {
      t += dt;
    },
    draw(p: {
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      circle(cx: number, cy: number, r: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const life = t / Dur;
      if (life >= 1) return;

      // 1) Expanding (or inward-sweeping when reverse) curved gale wavefront arcs
      for (let w = 0; w < 3; w++) {
        const wu = (t - w * 0.055) / (Dur * 0.82);
        if (wu <= 0 || wu >= 1) continue;
        const ease = 1 - Math.pow(1 - wu, 2.2);
        const travel = reverse ? 1 - ease : ease;
        const dist = (6 + travel * 88 * power) * (1 - w * 0.08);
        const fade = (1 - wu) * (w === 0 ? 0.44 : 0.3);
        const halfSpread = 0.42 + travel * 0.2;
        const dropY = zHeight * travel * 0.45;
        const segs = 7;
        for (let s = 0; s < segs; s++) {
          const a0 = baseAngle - halfSpread + (s / segs) * halfSpread * 2;
          const a1 = baseAngle - halfSpread + ((s + 1) / segs) * halfSpread * 2;
          const p0 = clipToWall(Math.cos(a0) * dist, Math.sin(a0) * dist);
          const p1 = clipToWall(Math.cos(a1) * dist, Math.sin(a1) * dist);
          const col = w === 0 ? WIND_WHITE : w === 1 ? WIND_BRIGHT : WIND_MID;
          p.line(p0.sx, p0.sy + dropY, p1.sx, p1.sy + dropY, col, fade);
        }
      }

      // 2) Soft translucent wind streaks rushing outward (or inward when reverse)
      for (const s of streaks) {
        const su = (t - s.uDelay) / (Dur * 0.85);
        if (su <= 0 || su >= 1) continue;
        const ease = 1 - Math.pow(1 - su * s.speedMul, 2.0);
        const prog = Math.min(1, ease);
        const travel = reverse ? 1 - prog : prog;
        const rHead = 4 + travel * s.maxDist;
        const streakLen = 14 + su * 14;
        const rTail = reverse ? rHead + streakLen : Math.max(0, rHead - streakLen);
        const a = baseAngle + s.spreadAngle;
        const pTail = clipToWall(Math.cos(a) * rTail, Math.sin(a) * rTail);
        const pHead = clipToWall(Math.cos(a) * rHead, Math.sin(a) * rHead);
        const alpha = (1 - su) * 0.4;
        const dropY = zHeight * travel * 0.45;
        p.line(pTail.sx, pTail.sy + dropY, pHead.sx, pHead.sy + dropY, s.tint, alpha);
        if (s.thickness > 1.35) {
          p.dot(Math.round(pHead.sx), Math.round(pHead.sy + dropY), WIND_WHITE, alpha * 0.85);
        }
      }

      const glowTravel = reverse ? 1 - life : life;
      const glowDist = 14 + glowTravel * 48 * power;
      const gPos = clipToWall(Math.cos(baseAngle) * glowDist, Math.sin(baseAngle) * glowDist);
      p.glow(gPos.sx, gPos.sy + zHeight * glowTravel * 0.4, 22 * power, WIND_DEEP, (1 - life) * 0.16);
    },
  };
}
