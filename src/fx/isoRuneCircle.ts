import { PAL, TAU, WHITE, cycle, ease, fit, smooth, sparkle } from "@pixelfx/core/index.js";
import { floorRing, glyph, mote } from "@pixelfx/fx/arcane/_lib.js";
import { ISO_SQUASH } from "../game/world";

const D = 4;
const R = 48;
const RR = 40;
const RI = 24;
const RC = 8;
const SY = ISO_SQUASH; // Exact 2:1 isometric angle (0.5) matching the ground tiles
const NR = 12;

export const meta = {
  name: "Isometric rune circle",
  desc: "Flat 2:1 isometric arcane rune circle rendered flush on the arena floor.",
  size: [144, 108],
  origin: [72, 60],
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  options: { palette: PAL.arcane, seed: 8 },
};

const at = (g: number, r: number): [number, number] => [Math.cos(g) * r, Math.sin(g) * r * SY];
const gap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function draw(p: {
  px(x: number, y: number, c: number): void;
  line(ax: number, ay: number, bx: number, by: number, c: number): void;
  glow(x: number, y: number, r: number, c: number, k: number): void;
}, t: number, o: { seed: number; palette: readonly (string | number)[] }): void {
  const C = fit(o.palette, 8);
  const ph = t / D;
  const pulse = 0.85 + 0.15 * Math.sin(ph * TAU * 4);
  const spin = (ph * TAU) / 4;
  const chase = ph * TAU * 2;
  const lit = (g: number, w: number): boolean =>
    gap(g, chase) < w || gap(g, chase + Math.PI) < w;
  const tone = (g: number, hi: number, lo: number): number => (Math.sin(g) < 0 ? lo : hi);

  // Soft floor glow flush on the 2:1 plane
  p.glow(0, 0, R * 1.25, C[4], 0.2 * pulse);

  // Concentric rings at exact 2:1 isometric ratio
  floorRing(p, 0, 0, R, SY, (g) => (lit(g, 0.22) ? WHITE : lit(g, 0.5) ? C[6] : tone(g, C[6], C[5])), 1);
  floorRing(p, 0, 0, RI, SY, (g) => tone(g, C[5], C[4]), 1);
  floorRing(p, 0, 0, RC, SY, (g) => tone(g, C[6], C[5]), 1);

  // Outer studs
  for (let j = 0; j < 16; j++) {
    const g = spin + ((j + 0.5) * TAU) / 16;
    const [x, y] = at(g, R + 3.5);
    const hot = lit(g, 0.3);
    p.px(x, y, hot ? WHITE : tone(g, j % 2 ? C[5] : C[6], C[4]));
    if (j % 2 === 0) {
      for (const [dx, dy] of [[1, 0], [-1, 0]] as const) {
        p.px(x + dx, y + dy, hot ? C[6] : tone(g, C[4], C[3]));
      }
    }
  }

  // Counter-rotating inscribed square on the isometric plane
  const pts = [0, 1, 2, 3].map((k) => at(-spin + (k * TAU) / 4 + Math.PI / 4, RI));
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = pts[k];
    const [bx, by] = pts[(k + 1) % 4];
    p.line(ax, ay, bx, by, (ay + by) * 0.5 < 0 ? C[4] : C[5]);
  }

  // Runes inlaid flat along the outer band
  for (let k = 0; k < NR; k++) {
    const g = spin + ((k + 0.5) * TAU) / NR;
    const [x, y] = at(g, RR);
    const far = Math.sin(g) < 0;
    const hot = lit(g, 0.2);
    glyph(p, [0, 3, 5][k % 3], x, y, hot ? WHITE : far ? C[5] : C[6], 1, hot ? C[5] : far ? C[2] : C[3]);
    p.glow(x, y, hot ? 9 : 5, C[5], hot ? 0.42 : far ? 0.12 : 0.2);
  }

  // Chasing sparks around outer ring
  for (const g of [chase, chase + Math.PI]) {
    const [x, y] = at(g, R);
    sparkle(p, x, y, 2.2 + Math.sin(t * 30) * 0.7, C[6], C[5], 0.45);
    p.glow(x, y, 12, C[5], 0.35);
  }

  // Gentle floor-level rising motes (kept low so they belong to the floor rune)
  cycle(t, D, 44, o.seed * 5 + 1, (rng) => rng.range(0.9, 1.5), (age, life, rng) => {
    const g0 = rng.range(0, TAU);
    const r0 = rng.pick([R, RR, RI]);
    const q = age / life;
    const g = g0 + q * rng.range(0.5, 1.1);
    const rr = r0 * (1 - 0.2 * q);
    const h = 1 + ease.outQuad(q) * rng.range(6, 14);
    const x = Math.cos(g) * rr;
    const y = Math.sin(g) * rr * SY - h;
    const a = Math.min(1, q * 5) * (1 - smooth(0.65, 1, q));
    mote(p, x, y, -Math.sin(g) * rr * 0.5, -14 * (1 - q) - 4, rng.chance(0.3) ? WHITE : C[6], 0.75, a, 0.25);
  });
}
