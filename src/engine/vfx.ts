import {
  PAL,
  clearFrame,
  compositeRect,
  createFrame,
  createFx,
  type PixelFxFrame,
  type PixelFxInstance,
} from "@pixelfx/core/index.js";
import * as manaBurst from "@pixelfx/fx/arcane/mana-burst.js";
import { VOLT } from "@pixelfx/fx/lightning/_lib.js";
import * as arcanaCard from "../fx/arcanaCard";
import * as arcanaRing from "../fx/arcanaRing";
import * as acidPool from "../fx/acidPool";
import * as acidSplash from "../fx/acidSplash";
import * as blinkSpark from "../fx/blinkSpark";
import * as crystalSpark from "../fx/crystalSpark";
import * as fireImpact from "../fx/fireImpact";
import * as flameVortex from "../fx/flameVortex";
import * as flaskCharge from "../fx/flaskCharge";
import * as flamethrower from "../fx/flamethrower";
import * as groundFire from "../fx/groundFire";
import * as handCharge from "../fx/handCharge";
import * as isoLightning from "../fx/isoLightning";
import * as isoRuneCircle from "../fx/isoRuneCircle";
import * as miasmaCloud from "../fx/miasmaCloud";
import * as moltenCharge from "../fx/moltenCharge";
import * as moltenPool from "../fx/moltenPool";
import * as moltenSplash from "../fx/moltenSplash";
import * as recallBlade from "../fx/recallBlade";
import * as electricZone from "../fx/electricZone";
import * as skyStrike from "../fx/skyStrike";
import * as stormDetonation from "../fx/stormDetonation";
import * as stormOrb from "../fx/stormOrb";
import * as timeMark from "../fx/timeMark";
import * as venomPour from "../fx/venomPour";
import * as windGust from "../fx/windGust";
import * as windTornado from "../fx/windTornado";
import type { CrystalColor } from "./stackRenderer";
import type { StoneWall } from "../game/wall";

function rgbToHex(rgb: readonly [number, number, number]): string {
  return (
    "#" +
    rgb
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

export type VfxBucket = "ground" | "over";

export type HandChargeTheme = "fire" | "lightning" | "arcane" | "venom" | "wind";

const WIND_CYAN_RAMP = [
  "#134d52",
  "#28969c",
  "#4fd8d8",
  "#8cf7ec",
  "#c9fff9",
  "#ebfffd",
  "#ffffff",
  "#ffffff",
] as const;

const VENOM_GREEN_RAMP = [
  "#0c3b19",
  "#187d2e",
  "#34cf42",
  "#78ff4e",
  "#bfff8c",
  "#e8ffc4",
  "#ffffff",
  "#ffffff",
] as const;

const ARCANE_PURPLE_RAMP = [
  "#2d0d4f",
  "#5e1fa8",
  "#9333ea",
  "#c060ff",
  "#e59eff",
  "#f7d4ff",
  "#ffffff",
  "#ffffff",
] as const;

const TIME_GREEN_RAMP = [
  "#093b22",
  "#147544",
  "#22b866",
  "#3ce88a",
  "#8cffbf",
  "#c9ffe0",
  "#ffffff",
  "#ffffff",
] as const;

export interface VfxSortFilter {
  minY?: number;
  maxY?: number;
}

interface ActiveFx {
  instance: PixelFxInstance;
  bucket: VfxBucket;
  sortY: number;
}

/**
 * Manages live `pixelfx` effects in world art-pixel space and composites their color + additive light buffers
 * onto a crisp offscreen canvas for integer-scaled drawing, split into ground (under actors) and Y-sorted over layers.
 */
export class VfxManager {
  private active: ActiveFx[] = [];
  private frame: PixelFxFrame | null = null;
  private imageData: ImageData | null = null;
  private out32: Uint32Array | null = null;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private seedSeq = 1;
  private overSorted: ActiveFx[] = [];
  private overCursor = 0;
  private scratchList: ActiveFx[] = [];

  constructor() {
    this.canvas = document.createElement("canvas");
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("Failed to acquire 2D context for VfxManager");
    this.ctx = ctx;
  }

  spawnAttachedFx(
    mod: unknown,
    options: Record<string, unknown>,
    bucket: VfxBucket = "over",
    sortY = Infinity,
  ): PixelFxInstance {
    const instance = createFx(mod, {
      seed: this.seedSeq++,
      ...options,
    });
    this.active.push({ instance, bucket, sortY });
    return instance;
  }

  setSortY(instance: PixelFxInstance, sortY: number): void {
    const item = this.active.find((entry) => entry.instance === instance);
    if (item) {
      item.sortY = sortY;
    }
  }

  removeFx(instance: PixelFxInstance): void {
    const idx = this.active.findIndex((item) => item.instance === instance);
    if (idx !== -1) {
      this.active.splice(idx, 1);
    }
  }

  spawnManaBurst(x: number, y: number, light = 0.85): void {
    this.spawnAttachedFx(
      manaBurst,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: PAL.arcane,
        light,
      },
      "over",
    );
  }

  spawnBlinkSpark(x: number, y: number, light = 0.75): void {
    this.spawnAttachedFx(
      blinkSpark,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: PAL.arcane,
        light,
      },
      "over",
    );
  }

  spawnTimeSpark(x: number, y: number, light = 0.85): void {
    this.spawnAttachedFx(
      blinkSpark,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: TIME_GREEN_RAMP,
        light,
      },
      "over",
    );
  }

  spawnTimeMark(x: number, y: number, deployDur = 0.45): PixelFxInstance {
    return this.spawnAttachedFx(
      timeMark,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: TIME_GREEN_RAMP,
        deployDur,
        light: 0.9,
      },
      "ground",
    );
  }

  spawnCrystalSpark(x: number, y: number, color: CrystalColor, sortY = Infinity): PixelFxInstance {
    return this.spawnAttachedFx(
      crystalSpark,
      {
        x: Math.round(x),
        y: Math.round(y),
        outerHex: rgbToHex(color.outer),
        coreHex: rgbToHex(color.core),
        light: 0.78,
      },
      "over",
      sortY,
    );
  }

  spawnFireImpact(
    x: number,
    y: number,
    light = 0.9,
    sortY = Infinity,
    power = 1,
    impactZ = 17,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      fireImpact,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        walls,
        palette: PAL.fire,
        power,
        impactZ,
        light,
      },
      "over",
      sortY,
    );
  }

  spawnGroundFire(
    x: number,
    y: number,
    power = 1.2,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      groundFire,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        walls,
        palette: PAL.fire,
        power,
        light: 0.9,
      },
      "over",
      sortY,
    );
  }

  spawnFlameVortex(
    x: number,
    y: number,
    radius = 24,
    sortY = Infinity,
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      flameVortex,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: PAL.fire,
        radius,
        light: 1.0,
      },
      "over",
      sortY,
    );
  }

  spawnMoltenPool(
    x: number,
    y: number,
    power = 1.0,
    sortY = Infinity,
    walls?: readonly StoneWall[],
    duration = 3.8,
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      moltenPool,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        walls,
        palette: PAL.fire,
        power,
        duration,
        light: 0.95,
      },
      "over",
      sortY,
    );
  }

  spawnMoltenSplash(
    x: number,
    y: number,
    power = 1.0,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      moltenSplash,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        walls,
        palette: PAL.fire,
        power,
        light: 0.88,
      },
      "over",
      sortY,
    );
  }

  spawnAcidPool(
    x: number,
    y: number,
    power = 1.0,
    sortY = Infinity,
    walls?: readonly StoneWall[],
    duration = 4.4,
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      acidPool,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        walls,
        palette: PAL.fire,
        power,
        duration,
        light: 0.85,
      },
      "over",
      sortY,
    );
  }

  spawnAcidSplash(
    x: number,
    y: number,
    power = 1.0,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      acidSplash,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        walls,
        palette: PAL.fire,
        power,
        light: 0.82,
      },
      "over",
      sortY,
    );
  }

  spawnMiasmaCloud(
    x: number,
    y: number,
    radiusPx = 42,
    duration = 5.8,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): PixelFxInstance {
    const rx = Math.round(x);
    const ry = Math.round(y);
    return this.spawnAttachedFx(
      miasmaCloud,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        radiusPx,
        duration,
        ignited: false,
        igniteFrac: 0,
        smoking: false,
        smokeFrac: 0,
        dispersing: false,
        disperseFrac: 0,
        disperseDx: 0,
        disperseDy: 0,
        walls,
        palette: PAL.fire,
        light: 0.82,
      },
      "over",
      sortY,
    );
  }

  spawnVenomPour(
    x: number,
    y: number,
    groundDy = 18,
    light = 0.82,
    sortY = Infinity,
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      venomPour,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: VENOM_GREEN_RAMP,
        groundDy,
        flingX: 0,
        flingY: 0,
        light,
      },
      "over",
      sortY,
    );
  }

  spawnMoltenCharge(
    x: number,
    y: number,
    groundDy = 18,
    light = 0.85,
    sortY = Infinity,
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      moltenCharge,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: PAL.fire,
        charge: 0,
        groundDy,
        light,
      },
      "over",
      sortY,
    );
  }

  spawnFlaskCharge(
    x: number,
    y: number,
    isMiasma = false,
    light = 0.85,
    sortY = Infinity,
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      flaskCharge,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: VENOM_GREEN_RAMP,
        charge: 0,
        isMiasma,
        light,
      },
      "over",
      sortY,
    );
  }

  spawnHandCharge(
    x: number,
    y: number,
    light = 0.85,
    sortY = Infinity,
    theme: HandChargeTheme = "fire",
  ): PixelFxInstance {
    const palette =
      theme === "lightning"
        ? VOLT
        : theme === "arcane"
          ? ARCANE_PURPLE_RAMP
          : theme === "venom"
            ? VENOM_GREEN_RAMP
            : theme === "wind"
              ? WIND_CYAN_RAMP
              : PAL.fire;
    return this.spawnAttachedFx(
      handCharge,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette,
        charge: 0,
        light,
      },
      "over",
      sortY,
    );
  }

  spawnWindGust(
    x: number,
    y: number,
    originSx: number,
    originSy: number,
    dirFx: number,
    dirFy: number,
    zHeight = 16,
    power = 1.0,
    sortY = Infinity,
    walls?: readonly StoneWall[],
    reverse = false,
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      windGust,
      {
        x: rx,
        y: ry,
        originSx: Math.round(originSx),
        originSy: Math.round(originSy),
        zHeight,
        dirFx,
        dirFy,
        power,
        reverse,
        walls,
        palette: PAL.fire,
        light: 0.45,
      },
      "over",
      sortY,
    );
  }

  spawnWindTornado(x: number, y: number, sortY = Infinity): PixelFxInstance {
    return this.spawnAttachedFx(
      windTornado,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: PAL.fire,
        hasGas: false,
        hasSmoke: false,
        lifeFrac: 0,
        light: 0.65,
      },
      "over",
      sortY,
    );
  }

  spawnSkyStrike(
    x: number,
    y: number,
    delay = 0.65,
    radiusPx = 22,
    power = 1.0,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      skyStrike,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        delay,
        radiusPx,
        power,
        walls,
        palette: PAL.fire,
        light: 0.95,
      },
      "over",
      sortY,
    );
  }

  spawnStormDetonation(
    x: number,
    y: number,
    radiusPx = 64,
    power = 1.4,
    impactZ = 16,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      stormDetonation,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        radiusPx,
        power,
        impactZ,
        walls,
        palette: PAL.fire,
        light: 1.15,
      },
      "over",
      sortY,
    );
  }

  spawnElectricZone(
    x: number,
    y: number,
    radiusPx = 52,
    duration = 4.5,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.spawnAttachedFx(
      electricZone,
      {
        x: rx,
        y: ry,
        originSx: rx,
        originSy: ry,
        radiusPx,
        duration,
        ignited: false,
        igniteFrac: 0,
        smoking: false,
        smokeFrac: 0,
        dispersing: false,
        disperseFrac: 0,
        disperseDx: 0,
        disperseDy: 0,
        walls,
        palette: PAL.fire,
        light: 0.9,
      },
      "ground",
      sortY,
    );
  }

  spawnLightningBeam(
    x: number,
    y: number,
    dx: number,
    dy: number,
    power = 1,
    sortY = Infinity,
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      isoLightning,
      {
        x: Math.round(x),
        y: Math.round(y),
        dx,
        dy,
        power,
        palette: VOLT,
        light: 0.95,
      },
      "over",
      sortY,
    );
  }

  spawnFlamethrower(
    x: number,
    y: number,
    originSx: number,
    originSy: number,
    zHeight: number,
    dirFx: number,
    dirFy: number,
    sortY = Infinity,
    walls?: readonly StoneWall[],
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      flamethrower,
      {
        x: Math.round(x),
        y: Math.round(y),
        originSx,
        originSy,
        zHeight,
        dirFx,
        dirFy,
        active: true,
        walls,
        palette: PAL.fire,
        light: 0.92,
      },
      "over",
      sortY,
    );
  }

  spawnStormOrb(
    x: number,
    y: number,
    radius = 4.5,
    power = 1.0,
    sortY = Infinity,
  ): PixelFxInstance {
    return this.spawnAttachedFx(
      stormOrb,
      {
        x: Math.round(x),
        y: Math.round(y),
        radius,
        power,
        zapTargets: [],
        light: 0.92,
      },
      "over",
      sortY,
    );
  }

  spawnArcanaCard(x: number, y: number, angle: number, sortY = Infinity): PixelFxInstance {
    return this.spawnAttachedFx(
      arcanaCard,
      {
        x: Math.round(x),
        y: Math.round(y),
        angle,
        palette: PAL.arcane,
        light: 0.9,
      },
      "over",
      sortY,
    );
  }

  spawnArcanaRing(x: number, y: number, radius = 4.8, sortY = Infinity): PixelFxInstance {
    return this.spawnAttachedFx(
      arcanaRing,
      {
        x: Math.round(x),
        y: Math.round(y),
        radius,
        bounces: 0,
        vx: 0,
        vy: 0,
        palette: PAL.arcane,
        light: 0.92,
      },
      "over",
      sortY,
    );
  }

  spawnRecallBlade(x: number, y: number, angle = 0, sortY = Infinity): PixelFxInstance {
    return this.spawnAttachedFx(
      recallBlade,
      {
        x: Math.round(x),
        y: Math.round(y),
        angle,
        state: "fly",
        palette: PAL.arcane,
        light: 0.92,
      },
      "over",
      sortY,
    );
  }

  spawnRuneCircle(x: number, y: number): PixelFxInstance {
    return this.spawnAttachedFx(
      isoRuneCircle,
      {
        x: Math.round(x),
        y: Math.round(y),
        palette: PAL.arcane,
        light: 0.75,
      },
      "ground",
    );
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i].instance;
      fx.update(dt);
      if (fx.done()) {
        this.active.splice(i, 1);
      }
    }
  }

  private matchesFilter(item: ActiveFx, bucket: VfxBucket, filter?: VfxSortFilter): boolean {
    if (item.bucket !== bucket) return false;
    if (!filter) return true;
    if (filter.minY !== undefined && item.sortY < filter.minY) return false;
    if (filter.maxY !== undefined && item.sortY >= filter.maxY) return false;
    return true;
  }

  beginOverPass(): void {
    this.overSorted.length = 0;
    for (let i = 0; i < this.active.length; i++) {
      const item = this.active[i];
      if (item.bucket === "over") {
        this.overSorted.push(item);
      }
    }
    if (this.overSorted.length > 1) {
      this.overSorted.sort((a, b) => a.sortY - b.sortY);
    }
    this.overCursor = 0;
  }

  renderOverUpTo(
    targetCtx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewArtW: number,
    viewArtH: number,
    scale: number,
    maxY: number,
  ): void {
    const startIdx = this.overCursor;
    const len = this.overSorted.length;
    while (this.overCursor < len && this.overSorted[this.overCursor].sortY < maxY) {
      this.overCursor++;
    }
    if (this.overCursor <= startIdx) return;
    this.renderBatch(
      this.overSorted,
      startIdx,
      this.overCursor,
      targetCtx,
      camX,
      camY,
      viewArtW,
      viewArtH,
      scale,
    );
  }

  private renderBatch(
    items: readonly ActiveFx[],
    startIdx: number,
    endIdx: number,
    targetCtx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewArtW: number,
    viewArtH: number,
    scale: number,
  ): void {
    const w = Math.max(1, Math.ceil(viewArtW));
    const h = Math.max(1, Math.ceil(viewArtH));
    const ox = Math.floor(camX);
    const oy = Math.floor(camY);

    if (!this.frame || this.frame.w !== w || this.frame.h !== h) {
      this.frame = createFrame(w, h, ox, oy);
      this.canvas.width = w;
      this.canvas.height = h;
      this.imageData = this.ctx.createImageData(w, h);
      this.out32 = new Uint32Array(this.imageData.data.buffer);
    } else {
      this.frame.ox = ox;
      this.frame.oy = oy;
      clearFrame(this.frame);
    }

    for (let i = startIdx; i < endIdx; i++) {
      items[i].instance.draw(this.frame);
    }

    const x0 = this.frame.dirtyX0;
    const y0 = this.frame.dirtyY0;
    const x1 = this.frame.dirtyX1;
    const y1 = this.frame.dirtyY1;
    if (x1 < x0 || y1 < y0) return;

    compositeRect(this.frame, this.out32!, x0, y0, x1, y1, 1.0);
    const dw = x1 - x0 + 1;
    const dh = y1 - y0 + 1;
    this.ctx.putImageData(this.imageData!, 0, 0, x0, y0, dw, dh);

    const fracX = (ox - camX) * scale;
    const fracY = (oy - camY) * scale;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.drawImage(
      this.canvas,
      x0,
      y0,
      dw,
      dh,
      Math.round(fracX + x0 * scale),
      Math.round(fracY + y0 * scale),
      dw * scale,
      dh * scale,
    );
    targetCtx.restore();
  }

  render(
    targetCtx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewArtW: number,
    viewArtH: number,
    scale: number,
    bucket: VfxBucket,
    sortFilter?: VfxSortFilter,
  ): void {
    this.scratchList.length = 0;
    for (let i = 0; i < this.active.length; i++) {
      const item = this.active[i];
      if (this.matchesFilter(item, bucket, sortFilter)) {
        this.scratchList.push(item);
      }
    }
    if (this.scratchList.length === 0) return;
    this.renderBatch(
      this.scratchList,
      0,
      this.scratchList.length,
      targetCtx,
      camX,
      camY,
      viewArtW,
      viewArtH,
      scale,
    );
  }
}
