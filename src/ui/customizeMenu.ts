import { HAT_COLORS, StackRenderer, type LoadedStack } from "../engine/stackRenderer";
import {
  SHIFT_ABILITY_LIST,
  SPELLS,
  SPELL_LIST,
  SHIFT_ABILITIES,
  type HandSide,
  type ShiftAbilityId,
  type SpellId,
} from "../game/spells";

export interface CustomizeMenuDeps {
  overlayEl: HTMLElement;
  panelEl: HTMLElement;
  closeBtn: HTMLButtonElement;
  previewCanvas: HTMLCanvasElement;
  hatContainer: HTMLElement;
  leftHandContainer: HTMLElement;
  rightHandContainer: HTMLElement;
  shiftContainer: HTMLElement;
  getState: () => {
    hatColorIndex: number;
    leftSpell: SpellId;
    rightSpell: SpellId;
    shiftAbility: ShiftAbilityId;
    previewStack: LoadedStack;
  };
  onSelectHat: (index: number) => void;
  onSelectHandSpell: (side: HandSide, spell: SpellId) => void;
  onSelectShift: (ability: ShiftAbilityId) => void;
  onOpenChange?: (open: boolean) => void;
}

type Rgb = readonly [number, number, number];

interface SpritePalette {
  W: string;
  C: string;
  M: string;
  D: string;
  A: string;
}

const OUTLINE_HEX = "#080a12";

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return "#" + [c(r), c(g), c(b)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function buildPalette(outer: Rgb, core: Rgb, accent?: Rgb): SpritePalette {
  const w = mixRgb(core, [255, 255, 255], 0.55);
  const d = mixRgb(outer, [14, 18, 30], 0.52);
  const a = accent ?? mixRgb(core, [220, 232, 255], 0.4);
  return {
    W: rgbToHex(w[0], w[1], w[2]),
    C: rgbToHex(core[0], core[1], core[2]),
    M: rgbToHex(outer[0], outer[1], outer[2]),
    D: rgbToHex(d[0], d[1], d[2]),
    A: rgbToHex(a[0], a[1], a[2]),
  };
}

const SPELL_SPRITES: Record<SpellId, readonly string[]> = {
  none: [
    "...........",
    "....DDD....",
    "..DD...DD..",
    ".D..M.M..D.",
    ".D...M...D.",
    "D...M.M...D",
    ".D...M...D.",
    ".D..M.M..D.",
    "..DD...DD..",
    "....DDD....",
    "...........",
  ],
  fireball: [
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
  lightning: [
    "......MMM..",
    ".....MCWM..",
    "....MCWM...",
    "...MCWM....",
    "..MCWWWWWC.",
    ".MCWWWWWWC.",
    "....MWCM...",
    "...MCWM....",
    "..MCWM.....",
    "..DD.......",
    "...........",
  ],
  arcana: [
    ".....W.....",
    "....MCW....",
    "....MCW....",
    "..MMCWCMM..",
    ".MCCWWWCCM.",
    "WWWWWWWWWWW",
    ".MCCWWWCCM.",
    "..MMCWCMM..",
    "....MCW....",
    "....MCW....",
    ".....W.....",
  ],
  venom: [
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
  wind: [
    "...........",
    "..CCCCC....",
    ".CW...WCM..",
    ".......WC..",
    "WWWWWWWWWC.",
    "....MMMMMM.",
    ".......MC..",
    ".CCCCWCM...",
    "..MMMM.....",
    "...........",
    "...........",
  ],
};

const SHIFT_SPRITES: Record<ShiftAbilityId, readonly string[]> = {
  none: SPELL_SPRITES.none,
  blink: [
    "......W....",
    ".....MCW...",
    "..CC.MCWW..",
    "...CCWWWWW.",
    ".CCCWWWWWWC",
    "...CCWWWWW.",
    "..CC.MCWW..",
    ".....MCW...",
    "......W....",
    "...........",
    "...........",
  ],
  cloak: [
    "....MMM....",
    "...MCCCM...",
    "..MCCWCCM..",
    "..MCDDDCM..",
    ".MCDW.WDCM.",
    ".MCDDDDDCM.",
    ".MMCCCCCMM.",
    ".MMMCMCMMM.",
    "..DM.M.MD..",
    "...........",
    "...........",
  ],
  timeback: [
    "..AAAAAAA..",
    "..DWWWWWD..",
    "...DWWWD...",
    "....DWD....",
    ".....C.....",
    "....DMD....",
    "...DMCMD...",
    "..DCCCCCD..",
    "..AAAAAAA..",
    "...........",
    "...........",
  ],
  demon: [
    ".W.......W.",
    ".MW.....WM.",
    "..MM...MM..",
    "..MMMMMMM..",
    ".MMCCCCCMM.",
    ".MCWMMMWCM.",
    ".MMMMMMMMM.",
    "..MDMDMDM..",
    "...DDDDD...",
    "...........",
    "...........",
  ],
  shield: [
    "..MMMMMMM..",
    ".MCWWWWCMM.",
    ".MCWWMMCMM.",
    ".MCWMMMMMD.",
    ".MCMMMMMMD.",
    "..MCMMMMD..",
    "..DMCMMDD..",
    "...DMDDD...",
    "....DDD....",
    "...........",
    "...........",
  ],
  heal: [
    "...........",
    ".MMM...MMM.",
    "MCCCM.MCCCM",
    "MCCCMWMCCCM",
    "MCCWWWWWCCM",
    ".MCCMWMCCM.",
    "..MCCCCMD..",
    "...MCCMD...",
    "....DDD....",
    "...........",
    "...........",
  ],
};

function renderIconCanvas(grid: readonly string[], palette: SpritePalette): HTMLCanvasElement {
  const size = 13;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  c.className = "icon-tile-canvas";
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;

  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  let minX = w,
    maxX = -1,
    minY = h,
    maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== ".") {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const ox = maxX >= minX ? Math.round(size * 0.5 - (minX + maxX + 1) * 0.5) : 1;
  const oy = maxY >= minY ? Math.round(size * 0.5 - (minY + maxY + 1) * 0.5) : 1;

  // 1px dark outline
  ctx.fillStyle = OUTLINE_HEX;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] === ".") continue;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        const ch = nx >= 0 && nx < w && ny >= 0 && ny < h ? grid[ny][nx] : ".";
        if (ch === ".") {
          ctx.fillRect(ox + nx, oy + ny, 1, 1);
        }
      }
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = grid[y][x];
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

  return c;
}

/** Creates a crisp pixel-art icon canvas for a given Chest (Shift) ability. */
export function createShiftAbilityIcon(abilityId: ShiftAbilityId): HTMLCanvasElement {
  const def = SHIFT_ABILITIES[abilityId];
  const pal = buildPalette(
    def.crystalColor.outer,
    def.crystalColor.core,
    abilityId === "timeback" ? [204, 174, 118] : undefined,
  );
  return renderIconCanvas(SHIFT_SPRITES[abilityId], pal);
}

/** Tab-toggled pixel-art spatial customization modal with still/draggable 3D preview. */
export class CustomizeMenu {
  private readonly deps: CustomizeMenuDeps;
  private readonly previewCtx: CanvasRenderingContext2D;
  private readonly previewRenderer = new StackRenderer();

  private open = false;
  private previewTurn = 0;
  private dragging = false;
  private lastPointerX = 0;

  constructor(deps: CustomizeMenuDeps) {
    this.deps = deps;
    const ctx = deps.previewCanvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable for customization preview");
    this.previewCtx = ctx;
    this.previewCtx.imageSmoothingEnabled = false;

    deps.closeBtn.addEventListener("click", () => this.setOpen(false));
    deps.overlayEl.addEventListener("mousedown", (e) => {
      if (e.target === deps.overlayEl) {
        this.setOpen(false);
      }
    });

    deps.previewCanvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.lastPointerX = e.clientX;
      deps.previewCanvas.setPointerCapture(e.pointerId);
    });
    deps.previewCanvas.addEventListener("pointermove", (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.previewTurn += dx * 0.018;
      this.renderPreview(0);
    });
    const stopDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (deps.previewCanvas.hasPointerCapture(e.pointerId)) {
        deps.previewCanvas.releasePointerCapture(e.pointerId);
      }
    };
    deps.previewCanvas.addEventListener("pointerup", stopDrag);
    deps.previewCanvas.addEventListener("pointercancel", stopDrag);

    this.syncSelections();
  }

  isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    if (this.open === open) return;
    this.open = open;
    this.deps.overlayEl.classList.toggle("hidden", !open);
    if (open) {
      this.syncSelections();
      this.renderPreview(0);
    } else {
      this.dragging = false;
    }
    this.deps.onOpenChange?.(open);
  }

  toggle(): void {
    this.setOpen(!this.open);
  }

  syncSelections(): void {
    const state = this.deps.getState();

    // 1) Hat color swatches above the wizard
    this.deps.hatContainer.innerHTML = "";
    HAT_COLORS.forEach((rgb, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `hat-swatch${state.hatColorIndex === idx ? " active" : ""}`;
      btn.style.background = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      btn.title = `Hat Color ${idx + 1}`;
      btn.addEventListener("click", () => {
        this.deps.onSelectHat(idx);
      });
      this.deps.hatContainer.appendChild(btn);
    });

    // 2) Left & Right Hand Spell icon tiles
    this.renderHandOptions(this.deps.leftHandContainer, "left", state.leftSpell);
    this.renderHandOptions(this.deps.rightHandContainer, "right", state.rightSpell);

    // 3) Chest Ability icon tiles below the wizard
    this.deps.shiftContainer.innerHTML = "";
    for (const ability of SHIFT_ABILITY_LIST) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `icon-tile${state.shiftAbility === ability.id ? " active" : ""}`;
      btn.dataset.shift = ability.id;
      btn.title = ability.label;
      btn.appendChild(createShiftAbilityIcon(ability.id));
      btn.addEventListener("click", () => {
        this.deps.onSelectShift(ability.id);
      });
      this.deps.shiftContainer.appendChild(btn);
    }
  }

  private renderHandOptions(
    container: HTMLElement,
    side: HandSide,
    activeSpell: SpellId,
  ): void {
    container.innerHTML = "";
    for (const spell of SPELL_LIST) {
      const def = SPELLS[spell.id];
      const pal = buildPalette(
        def.crystalColor.outer,
        def.crystalColor.core,
        spell.id === "venom" ? [210, 224, 240] : undefined,
      );
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `icon-tile${activeSpell === spell.id ? " active" : ""}`;
      btn.dataset.spell = spell.id;
      btn.title = spell.label;
      btn.appendChild(renderIconCanvas(SPELL_SPRITES[spell.id], pal));
      btn.addEventListener("click", () => {
        this.deps.onSelectHandSpell(side, spell.id);
      });
      container.appendChild(btn);
    }
  }

  renderPreview(_dt: number): void {
    if (!this.open) return;

    const canvas = this.deps.previewCanvas;
    const ctx = this.previewCtx;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    const state = this.deps.getState();
    const hatRgb = HAT_COLORS[Math.abs(state.hatColorIndex) % HAT_COLORS.length];

    // Pixel-art stepped stone pedestal + drop shadow aligned to the same 5px grid
    const px = 5;
    const artW = Math.floor(w / px);
    const artH = Math.floor(h / px);
    const pedCx = 26;
    const pedCy = 46.5;
    const runeHex = `rgb(${hatRgb[0]}, ${hatRgb[1]}, ${hatRgb[2]})`;

    for (let ay = 38; ay < artH; ay++) {
      for (let ax = 8; ax < artW - 8; ax++) {
        const dx = ax + 0.5 - pedCx;
        const dy = (ay + 0.5 - pedCy) / 0.48;
        const r = Math.hypot(dx, dy);

        const dyLower = (ay + 0.5 - (pedCy + 1.5)) / 0.48;
        const rLower = Math.hypot(dx, dyLower);

        if (r > 13.2 && rLower <= 13.8) {
          ctx.fillStyle = rLower > 12.6 ? "#080a12" : "#151c33";
          ctx.fillRect(ax * px, ay * px, px, px);
          continue;
        }
        if (r > 13.2) continue;

        if (r > 12.1) {
          ctx.fillStyle = "#080a12";
        } else if (r > 10.6) {
          ctx.fillStyle = dy < 0 ? "#384673" : "#242e4f";
        } else if (r >= 8.2 && r <= 9.2) {
          ctx.fillStyle = runeHex;
        } else if (r <= 6.8) {
          ctx.fillStyle = "#0b0e18";
        } else {
          ctx.fillStyle = "#1b223a";
        }
        ctx.fillRect(ax * px, ay * px, px, px);
      }
    }

    // Render crisp 5x sprite-stacked wizard centered on pedestal (stationary unless dragged)
    this.previewRenderer.draw(ctx, state.previewStack, {
      x: 130,
      y: 230,
      scale: px,
      turn: this.previewTurn,
      squash: 0.72,
      spacing: 1.0,
      outline: true,
    });
  }
}
