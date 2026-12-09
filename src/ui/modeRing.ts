import { SPELLS, type HandSide, type SpellId, type SpellModeId } from "../game/spells";

const SIZE = 72;
const CX = 36;
const CY = 36;
const R_OUTER = 27.5;
const R_INNER = 10.5;
const R_ICON = 19.4;
const R_CAP_INNER = 30.2;
const R_CAP_OUTER = 34.4;

type Rgb = readonly [number, number, number];

interface ModePalette {
  W: string;
  C: string;
  M: string;
  D: string;
  A: string;
}

const OUTLINE_HEX = "#090b12";

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")
  );
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function makePalette(outer: Rgb, core: Rgb, accent?: Rgb): ModePalette {
  const white: Rgb = [255, 255, 255];
  const dark: Rgb = [18, 22, 36];
  const wRgb = mixRgb(core, white, 0.55);
  const cRgb = core;
  const mRgb = outer;
  const dRgb = mixRgb(outer, dark, 0.5);
  const aRgb = accent ?? mixRgb(core, [215, 226, 245], 0.4);
  return {
    W: rgbToHex(wRgb[0], wRgb[1], wRgb[2]),
    C: rgbToHex(cRgb[0], cRgb[1], cRgb[2]),
    M: rgbToHex(mRgb[0], mRgb[1], mRgb[2]),
    D: rgbToHex(dRgb[0], dRgb[1], dRgb[2]),
    A: rgbToHex(aRgb[0], aRgb[1], aRgb[2]),
  };
}

const MODE_SPRITES: Record<SpellModeId, readonly string[]> = {
  bolt: [
    "..M.....M..",
    "..CM...MC..",
    ".MCM.M.MCM.",
    ".MCCWCMCCM.",
    "MMCCWWWCCMM",
    "MCWWWWWWWCM",
    "MCWWWWWWWCM",
    "MCCWWWWWCCM",
    ".MCCCCCCCM.",
    "..DDDDDDD..",
    "...........",
  ],
  molten_lob: [
    "..C........",
    "....C......",
    ".....MMMD..",
    "...DMCCWMD.",
    "..DDMCWCCMD",
    "..DMCCWWMMD",
    "..DMMWCCMMD",
    "...DDMCMD..",
    "....DDDDD..",
    "...........",
    "...........",
  ],
  flamethrower: [
    "........MM.",
    "......MMCCM",
    "....MMCCWCM",
    "AA.MCCWWCCM",
    "AAMWWWWWWCM",
    "AA.MCCWWCCM",
    "....MMCCWCM",
    "......MMCCM",
    "........MM.",
    "...........",
    "...........",
  ],
  beam: [
    ".......MM..",
    "......MCWM.",
    ".....MCWM..",
    "..MMMCWC...",
    ".MCWWWWWWC.",
    "...CWCMMM..",
    "..MCWM.....",
    ".MCWM......",
    "..DD.......",
    "...........",
    "...........",
  ],
  sky_strike: [
    "..AAAMAAA..",
    ".AAACCCAAA.",
    "AAADDDDAAAA",
    ".....CCW...",
    "....CCW....",
    "...CCWWC...",
    "....CCW....",
    "...CCW.....",
    "..CCW......",
    "...C.......",
    "...........",
  ],
  storm_orb: [
    ".C...W...C.",
    "..M.MMM.M..",
    "...MCCCM...",
    ".MMCWWMCMM.",
    "WMCWWWWCMCW",
    ".MMCWWMCMM.",
    "...MCCCM...",
    "..M.MMM.M..",
    ".C...W...C.",
    "...........",
    "...........",
  ],
  curve_card: [
    "....AAAAAA.",
    "....ADAAAD.",
    "....AAMAAA.",
    "....AMCMAA.",
    "..C.AAMAAA.",
    ".C..ADAAAD.",
    "C...AAAAAA.",
    "...........",
    "...........",
    "...........",
    "...........",
  ],
  ricochet_ring: [
    "...........",
    "...MMMMM...",
    "..MCWWWCM..",
    ".MCWMMMWCM.",
    ".MWMD.DMWM.",
    ".MWM...MWM.",
    ".MWMD.DMWM.",
    ".MCWMMMWCM.",
    "..MCWWWCM..",
    "...MMMMM...",
    "...........",
  ],
  recall_blade: [
    "........WW.",
    ".......WCW.",
    "......WCWM.",
    ".....WCWM..",
    ".C..WCWM...",
    "C..AAWM....",
    ".C.AA......",
    "..AA.C.....",
    ".C....CCC..",
    "...........",
    "...........",
  ],
  acid_flask: [
    "....AAA....",
    "....DDD....",
    "....A.A....",
    "....A.A....",
    "...A...A...",
    "..AMMMMMA..",
    ".AMCCCCWMA.",
    ".AMCMMMCMA.",
    ".AMMMMMMMA.",
    "..DDDDDDD..",
    "...........",
  ],
  miasma_flask: [
    "...........",
    "...MMMMM...",
    "..MCCWCCM..",
    ".MCCMMMCCM.",
    "MMCDDMDDCMM",
    "MCMMMMMMMCM",
    ".MMDCCCDMM.",
    "..MDMDMDM..",
    "...DDDDD...",
    "...........",
    "...........",
  ],
  venom_pour: [
    ".....M.....",
    "....MCM....",
    "...MCWCM...",
    "...MCCCM...",
    "....DDD....",
    "...........",
    ".....C.....",
    "..MMMMMMM..",
    ".MCCWWWCCM.",
    "..DDDDDDD..",
    "...........",
  ],
  wind_push: [
    "...........",
    "......MM...",
    ".CCCC..CM..",
    "........CM.",
    "WWWWWWWWCWM",
    "........CM.",
    ".CCCC..CM..",
    "......MM...",
    "...........",
    "...........",
    "...........",
  ],
  wind_tornado: [
    "..WWWWWWW..",
    ".MMMMMMMMM.",
    "..CCCCCCC..",
    "...MMMMM...",
    "..C.WWW.C..",
    "....MMM....",
    "...C.W.C...",
    ".....M.....",
    "....WC.....",
    ".....M.....",
    "...........",
  ],
  wind_pull: [
    "...........",
    "...MM......",
    "..MC..CCCC.",
    ".MC........",
    "MWCWWWWWWWW",
    ".MC........",
    "..MC..CCCC.",
    "...MM......",
    "...........",
    "...........",
    "...........",
  ],
};

const FALLBACK_SPRITE: readonly string[] = [
  "...........",
  ".....M.....",
  "....MCM....",
  "...MCWCM...",
  "..MCWWWCM..",
  "...MCCCM...",
  "....MMM....",
  ".....D.....",
  "...........",
  "...........",
  "...........",
];

const MODE_ACCENTS: Partial<Record<SpellModeId, Rgb>> = {
  flamethrower: [152, 162, 184],
  acid_flask: [210, 224, 240],
  sky_strike: [110, 128, 178],
  curve_card: [248, 242, 255],
  recall_blade: [176, 148, 212],
  molten_lob: [120, 74, 58],
};

function normalizeAngle(rad: number): number {
  const twoPi = Math.PI * 2;
  let a = rad % twoPi;
  if (a < 0) a += twoPi;
  return a;
}

function drawOutlinedSprite(
  ctx: CanvasRenderingContext2D,
  grid: readonly string[],
  cx: number,
  cy: number,
  palette: ModePalette,
  alpha = 1,
): void {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;

  // Compute tight bounding box of non-empty pixels so the icon sits dead-center
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      if (row[x] !== ".") {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const ox = maxX >= minX ? Math.round(cx - (minX + maxX + 1) * 0.5) : Math.round(cx - w * 0.5);
  const oy = maxY >= minY ? Math.round(cy - (minY + maxY + 1) * 0.5) : Math.round(cy - h * 0.5);

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha;

  // 1px dark pixel outline on 4-neighbors
  ctx.fillStyle = OUTLINE_HEX;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      if (row[x] === ".") continue;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        const nCh = nx >= 0 && nx < w && ny >= 0 && ny < h ? grid[ny][nx] : ".";
        if (nCh === ".") {
          ctx.fillRect(ox + nx, oy + ny, 1, 1);
        }
      }
    }
  }

  // Fill pixel sprite colors
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      ctx.fillStyle =
        ch === "W"
          ? palette.W
          : ch === "C"
            ? palette.C
            : ch === "M"
              ? palette.M
              : ch === "D"
                ? palette.D
                : palette.A;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }

  ctx.globalAlpha = prevAlpha;
}

/** Pure text-free pixel-art radial mode ring widget for left & right hands. */
export class ModeRingWidget {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private currentSpell: SpellId = "none";
  private currentModeId: SpellModeId | null = null;
  private currentCapStep = 120;
  private currentActive = false;
  private currentLow = false;
  private lowBlend = 0;
  private renderedLowStep = 0;
  private lastUpdateMs = 0;
  private expanded = false;

  constructor(root: HTMLElement, _side: HandSide) {
    this.root = root;
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.canvas.className = "mode-ring-canvas";
    const maybeCtx = this.canvas.getContext("2d");
    if (!maybeCtx) throw new Error("2D canvas context unavailable for ModeRingWidget");
    this.ctx = maybeCtx;
    this.ctx.imageSmoothingEnabled = false;
    this.root.appendChild(this.canvas);
    this.render();
  }

  setExpanded(expanded: boolean): void {
    if (this.expanded === expanded) return;
    this.expanded = expanded;
    this.root.classList.toggle("expanded", expanded);
    this.render();
  }

  update(
    spell: SpellId,
    activeModeId: SpellModeId | null,
    capFrac = 1,
    active = false,
    low = false,
  ): void {
    const now = performance.now();
    const dt = this.lastUpdateMs > 0 ? Math.min(0.1, (now - this.lastUpdateMs) / 1000) : 0.016;
    this.lastUpdateMs = now;

    const spellChanged = spell !== this.currentSpell;
    const targetLow = spell === "none" ? 0 : low ? 1 : 0;
    if (spellChanged) {
      this.lowBlend = targetLow;
    } else if (this.lowBlend !== targetLow) {
      const rate = 4.2 * dt; // ~0.24s smooth color transition
      if (this.lowBlend < targetLow) {
        this.lowBlend = Math.min(targetLow, this.lowBlend + rate);
      } else {
        this.lowBlend = Math.max(targetLow, this.lowBlend - rate);
      }
    }

    const clampedCap = Math.max(0, Math.min(1, capFrac));
    const capStep = Math.round(clampedCap * 120);
    const lowStep = Math.round(this.lowBlend * 32);
    if (
      !spellChanged &&
      activeModeId === this.currentModeId &&
      capStep === this.currentCapStep &&
      active === this.currentActive &&
      low === this.currentLow &&
      lowStep === this.renderedLowStep
    ) {
      return;
    }
    this.currentSpell = spell;
    this.currentModeId = activeModeId;
    this.currentCapStep = capStep;
    this.currentActive = active;
    this.currentLow = low;
    this.renderedLowStep = lowStep;
    this.root.classList.toggle("empty", spell === "none");
    this.render();
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, SIZE, SIZE);

    const def = SPELLS[this.currentSpell];
    const modes = def.modes;
    const n = modes.length;

    if (this.currentSpell === "none" || n === 0) {
      this.drawDormantRing();
      return;
    }

    const step = (Math.PI * 2) / n;
    const baseOffset = -Math.PI * 0.5 - step * 0.5;
    const activeIdx = Math.max(
      0,
      modes.findIndex((m) => m.id === this.currentModeId),
    );
    const activeMode = modes[activeIdx];
    const activeColor = activeMode.crystalColor ?? def.crystalColor;

    const slateDark: Rgb = [18, 23, 38];
    const slateBevel: Rgb = [32, 41, 68];
    const capTrackBg: Rgb = [16, 20, 34];
    const capFrac = this.currentCapStep / 120;
    const lowMain: Rgb = [184, 54, 34];
    const lowBright: Rgb = [255, 118, 72];

    // 1) Pixel-rasterize the N-sector annular ring + outer capacity gauge ring
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const dx = x + 0.5 - CX;
        const dy = y + 0.5 - CY;
        const r = Math.hypot(dx, dy);

        // Outer capacity gauge ring (around the mode ring, sweeping clockwise from top)
        if (r >= R_CAP_INNER - 0.8 && r <= R_CAP_OUTER + 0.8) {
          if (r < R_CAP_INNER + 0.15 || r > R_CAP_OUTER - 0.15) {
            ctx.fillStyle = OUTLINE_HEX;
            ctx.fillRect(x, y, 1, 1);
            continue;
          }
          const cwFrac = normalizeAngle(Math.atan2(dy, dx) + Math.PI * 0.5) / (Math.PI * 2);
          const filled = this.currentCapStep > 0 && cwFrac <= capFrac;
          let gCol: Rgb;
          if (!filled) {
            gCol = capTrackBg;
          } else {
            let baseCol: Rgb;
            if (this.currentActive) {
              const isTip = capFrac - cwFrac < 0.04;
              baseCol = isTip
                ? [255, 255, 255]
                : mixRgb(activeColor.core, [255, 255, 255], r > 32.3 ? 0.35 : 0.08);
            } else {
              const t = Math.min(1, cwFrac / Math.max(0.01, capFrac));
              baseCol = mixRgb(activeColor.outer, activeColor.core, 0.2 + 0.55 * t);
            }
            if (this.lowBlend > 0.001) {
              const lowCol = r > (R_CAP_INNER + R_CAP_OUTER) * 0.5 ? lowBright : lowMain;
              gCol = mixRgb(baseCol, lowCol, this.lowBlend);
            } else {
              gCol = baseCol;
            }
          }
          ctx.fillStyle = rgbToHex(gCol[0], gCol[1], gCol[2]);
          ctx.fillRect(x, y, 1, 1);
          continue;
        }

        // Ring body bounds including 1px dark outline
        if (r > R_OUTER + 1.2 || r < R_INNER - 1.2) continue;

        // Outer / inner 1px crisp dark border
        if (r > R_OUTER - 0.1 || r < R_INNER + 0.9) {
          ctx.fillStyle = OUTLINE_HEX;
          ctx.fillRect(x, y, 1, 1);
          continue;
        }

        // Radial divider lines between segments (when N > 1)
        if (n > 1) {
          let isDivider = false;
          for (let i = 0; i < n; i++) {
            const boundA = baseOffset + i * step;
            const ux = Math.cos(boundA);
            const uy = Math.sin(boundA);
            const proj = dx * ux + dy * uy;
            if (proj > 0) {
              const perp = Math.abs(dx * -uy + dy * ux);
              if (perp < 1.05) {
                isDivider = true;
                break;
              }
            }
          }
          if (isDivider) {
            ctx.fillStyle = OUTLINE_HEX;
            ctx.fillRect(x, y, 1, 1);
            continue;
          }
        }

        const relAngle = normalizeAngle(Math.atan2(dy, dx) - baseOffset);
        const segIdx = Math.min(n - 1, Math.floor(relAngle / step));
        const seg = modes[segIdx];
        const segColor = seg.crystalColor ?? def.crystalColor;
        const isActive = segIdx === activeIdx;
        const isRim = r > R_OUTER - 1.3 || r < R_INNER + 2.0;

        let col: Rgb;
        if (isActive) {
          if (isRim) {
            col = mixRgb(segColor.core, [255, 255, 255], 0.25);
          } else {
            col = this.expanded
              ? mixRgb(segColor.outer, segColor.core, 0.18)
              : mixRgb(segColor.outer, segColor.core, 0.1);
          }
        } else if (this.expanded) {
          col = isRim
            ? mixRgb(slateBevel, segColor.outer, 0.45)
            : mixRgb(slateDark, segColor.outer, 0.26);
        } else {
          col = isRim ? slateBevel : slateDark;
        }

        ctx.fillStyle = rgbToHex(col[0], col[1], col[2]);
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // 2) Draw center pixel crystal gem (no text!)
    this.drawCenterCrystal(activeColor.outer, activeColor.core);

    // 3) Draw pixel-art mode icons inside segments
    for (let i = 0; i < n; i++) {
      const isActive = i === activeIdx;
      if (!this.expanded && !isActive) continue;
      const mode = modes[i];
      const midAngle = baseOffset + (i + 0.5) * step;
      const ix = CX + Math.cos(midAngle) * R_ICON;
      const iy = CY + Math.sin(midAngle) * R_ICON;
      const c = mode.crystalColor ?? def.crystalColor;
      const pal = makePalette(c.outer, c.core, MODE_ACCENTS[mode.id]);
      const sprite = MODE_SPRITES[mode.id] ?? FALLBACK_SPRITE;
      drawOutlinedSprite(ctx, sprite, ix, iy, pal, isActive ? 1 : 0.8);
    }
  }

  private drawDormantRing(): void {
    const ctx = this.ctx;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const r = Math.hypot(x + 0.5 - CX, y + 0.5 - CY);
        if (r > R_OUTER + 1.1 || r < R_INNER - 1.1) continue;
        if (r > R_OUTER - 0.2 || r < R_INNER + 0.8) {
          ctx.fillStyle = OUTLINE_HEX;
        } else {
          ctx.fillStyle = "#151a2c";
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    this.drawCenterCrystal([58, 66, 92], [88, 100, 134]);
  }

  private drawCenterCrystal(outer: Rgb, core: Rgb): void {
    const ctx = this.ctx;
    const darkHex = rgbToHex(outer[0] * 0.45, outer[1] * 0.45, outer[2] * 0.45);
    const outerHex = rgbToHex(outer[0], outer[1], outer[2]);
    const coreHex = rgbToHex(core[0], core[1], core[2]);

    // Symmetric 10x10 pixel diamond hub centered at (CX=36, CY=36)
    const minC = Math.floor(CX) - 6;
    const maxC = Math.floor(CX) + 6;
    for (let y = minC; y < maxC; y++) {
      for (let x = minC; x < maxC; x++) {
        const adx = Math.abs(x + 0.5 - CX);
        const ady = Math.abs(y + 0.5 - CY);
        const manhattan = adx + ady;
        if (manhattan > 5.2) continue;
        if (manhattan > 4.2) {
          ctx.fillStyle = OUTLINE_HEX;
        } else if (manhattan <= 1.2) {
          ctx.fillStyle = coreHex;
        } else if (x + 0.5 - CX + (y + 0.5 - CY) <= 0) {
          ctx.fillStyle = outerHex;
        } else {
          ctx.fillStyle = darkHex;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}
