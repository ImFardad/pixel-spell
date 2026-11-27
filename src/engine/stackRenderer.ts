export interface CrystalColor {
  outer: readonly [number, number, number];
  core: readonly [number, number, number];
}

export const HAT_COLORS: ReadonlyArray<readonly [number, number, number]> = [
  [52, 78, 196],   // Royal Blue
  [194, 44, 58],   // Crimson Red
  [38, 162, 92],   // Emerald Green
  [146, 58, 206],  // Mystic Purple
  [224, 122, 34],  // Amber Orange
  [34, 168, 188],  // Arcane Teal
  [214, 68, 148],  // Magenta Rose
  [186, 200, 222], // Frost Silver
];

export interface CrystalAnchor {
  lx: number;
  ly: number;
  lz: number;
}

export interface CrystalAnchors {
  left: CrystalAnchor;
  right: CrystalAnchor;
  chest: CrystalAnchor;
}

export interface LoadedStack {
  image: HTMLImageElement | HTMLCanvasElement;
  baseImage?: HTMLImageElement;
  emissive?: HTMLImageElement | HTMLCanvasElement;
  emissiveMask?: HTMLImageElement;
  crystalAnchors?: CrystalAnchors;
  sliceCount: number;
  sliceW: number;
  sliceH: number;
}

/**
 * Creates a per-player shallow clone of a LoadedStack so hat and crystal recoloring
 * create isolated offscreen canvases for each player instance.
 */
export function cloneLoadedStack(stack: LoadedStack): LoadedStack {
  return {
    ...stack,
    image: stack.baseImage ?? stack.image,
    emissive: stack.emissiveMask ?? stack.emissive,
  };
}

export interface StackDrawOptions {
  /** World/screen destination center X in logical art pixels (before scale). */
  x: number;
  /** World/screen destination ground-base Y in logical art pixels (before scale). */
  y: number;
  /** Integer display scale (screen pixels per art pixel). */
  scale: number;
  /** Stack rotation angle in radians (0 = +y front faces down). */
  turn: number;
  /** Vertical pitch compression (default 0.72). */
  squash?: number;
  /** Vertical lift per slice in art pixels (default 1.0). */
  spacing?: number;
  /** Optional whole-stack vertical offset in art pixels (e.g. walk hop). */
  hopY?: number;
  /** Optional lean offset at top slice in art pixels (e.g. walk tilt). */
  tiltX?: number;
  tiltY?: number;
  /** Draw 1px dark outer silhouette outline (default true). */
  outline?: boolean;
  /** Optional solid tint override (e.g. for Blink afterimage). */
  tintHex?: string;
  /** Global alpha when blitting to display canvas (default 1). */
  alpha?: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

export async function loadStack(
  url: string,
  sliceCount: number,
  emissiveUrl?: string,
): Promise<LoadedStack> {
  const [image, emissiveMask] = await Promise.all([
    loadImage(url),
    emissiveUrl ? loadImage(emissiveUrl) : Promise.resolve(undefined),
  ]);

  if (image.width % sliceCount !== 0) {
    throw new Error(
      `Invalid slice strip "${url}": width ${image.width} is not divisible by ${sliceCount} slices.`,
    );
  }
  if (emissiveMask && (emissiveMask.width !== image.width || emissiveMask.height !== image.height)) {
    throw new Error(
      `Emissive strip "${emissiveUrl}" (${emissiveMask.width}x${emissiveMask.height}) does not match "${url}" (${image.width}x${image.height}).`,
    );
  }

  return {
    image,
    baseImage: image,
    emissive: emissiveMask,
    emissiveMask,
    sliceCount,
    sliceW: image.width / sliceCount,
    sliceH: image.height,
  };
}

/**
 * Recolors only the blue wizard hat cloth slices (`z >= 24`) to `hatRgb` while preserving
 * the golden hat band (`z = 26..27`), per-pixel shading, and stone body slices (`z < 24`).
 */
export function recolorStackHat(
  stack: LoadedStack,
  hatRgb: readonly [number, number, number],
): void {
  const src = stack.baseImage ?? stack.image;
  const w = src.width;
  const h = src.height;
  const canvas =
    stack.image instanceof HTMLCanvasElement
      ? stack.image
      : document.createElement("canvas");
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const sw = stack.sliceW;
  const startX = 24 * sw;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = startX; x < w; x++) {
      const i = (rowOff + x) * 4;
      const a = data[i + 3];
      if (a <= 32) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (b > 100 && b > r * 1.7 && b > g * 1.4) {
        const shade = Math.max(0.65, Math.min(1.18, b / 180));
        data[i] = Math.min(255, Math.round(hatRgb[0] * shade));
        data[i + 1] = Math.min(255, Math.round(hatRgb[1] * shade));
        data[i + 2] = Math.min(255, Math.round(hatRgb[2] * shade));
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  stack.image = canvas;
}

/**
 * Recolors an RGB-keyed crystal emissive strip once and caches it on `stack.emissive`:
 * Red = Right Hand, Green = Left Hand, Blue = Chest (Shift Ability).
 */
export function recolorStackCrystals(
  stack: LoadedStack,
  left: CrystalColor,
  right: CrystalColor,
  chest: CrystalColor,
): void {
  const mask = stack.emissiveMask;
  if (!mask) return;

  const w = mask.width;
  const h = mask.height;
  const canvas =
    stack.emissive instanceof HTMLCanvasElement
      ? stack.emissive
      : document.createElement("canvas");
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(mask, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  let sumLx = 0, sumLy = 0, sumLz = 0, countL = 0;
  let sumRx = 0, sumRy = 0, sumRz = 0, countR = 0;
  let sumCx = 0, sumCy = 0, sumCz = 0, countC = 0;
  const sw = stack.sliceW;
  const sh = stack.sliceH;
  const ox = (sw - 1) * 0.5;
  const oy = (sh - 1) * 0.5;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 32) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const pxIdx = i >> 2;
    const py = Math.floor(pxIdx / w);
    const px = pxIdx - py * w;
    const sz = Math.floor(px / sw);
    const lx = (px % sw) - ox;
    const ly = py - oy;

    let target: CrystalColor;
    let isCore: boolean;
    if (r >= g && r >= b) {
      target = right;
      isCore = r > 225;
      sumRx += lx;
      sumRy += ly;
      sumRz += sz;
      countR++;
    } else if (g >= r && g >= b) {
      target = left;
      isCore = g > 225;
      sumLx += lx;
      sumLy += ly;
      sumLz += sz;
      countL++;
    } else {
      target = chest;
      isCore = b > 225;
      sumCx += lx;
      sumCy += ly;
      sumCz += sz;
      countC++;
    }

    const rgb = isCore ? target.core : target.outer;
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  stack.emissive = canvas;
  stack.crystalAnchors = {
    left: countL > 0 ? { lx: sumLx / countL, ly: sumLy / countL, lz: sumLz / countL } : { lx: 0, ly: 0, lz: 15 },
    right: countR > 0 ? { lx: sumRx / countR, ly: sumRy / countR, lz: sumRz / countR } : { lx: 0, ly: 0, lz: 15 },
    chest: countC > 0 ? { lx: sumCx / countC, ly: sumCy / countC, lz: sumCz / countC } : { lx: 0, ly: 0, lz: 15 },
  };
}

/**
 * Renders Fake-3D sprite-stacked strips into a reusable 1x offscreen art-pixel buffer,
 * applies a crisp 1px silhouette outline, and blits onto the display canvas at integer scale.
 */
export class StackRenderer {
  private bufCanvas: HTMLCanvasElement;
  private bufCtx: CanvasRenderingContext2D;

  constructor(bufW = 72, bufH = 92) {
    this.bufCanvas = document.createElement("canvas");
    this.bufCanvas.width = bufW;
    this.bufCanvas.height = bufH;
    const bctx = this.bufCanvas.getContext("2d", { willReadFrequently: true });
    if (!bctx) throw new Error("Failed to acquire 2D context for StackRenderer");
    this.bufCtx = bctx;
  }

  private ensureSize(minW: number, minH: number): void {
    if (this.bufCanvas.width < minW || this.bufCanvas.height < minH) {
      const w = Math.max(this.bufCanvas.width, minW);
      const h = Math.max(this.bufCanvas.height, minH);
      this.bufCanvas.width = w;
      this.bufCanvas.height = h;
    }
  }

  draw(
    targetCtx: CanvasRenderingContext2D,
    stack: LoadedStack,
    opts: StackDrawOptions,
  ): void {
    const squash = opts.squash ?? 0.72;
    const spacing = opts.spacing ?? 1.0;
    const hopY = opts.hopY ?? 0;
    const tiltX = opts.tiltX ?? 0;
    const tiltY = opts.tiltY ?? 0;
    const outline = opts.outline ?? true;
    const alpha = opts.alpha ?? 1;

    const { sliceW: sw, sliceH: sh, sliceCount: count } = stack;
    const diag = Math.ceil(Math.hypot(sw, sh)) + 8;
    const liftMax = Math.ceil((count - 1) * spacing);
    const padW = diag + 16;
    const padH = Math.ceil(diag * squash) + liftMax + 20;
    this.ensureSize(padW, padH);

    const bw = this.bufCanvas.width;
    const bh = this.bufCanvas.height;
    const cx = Math.floor(bw / 2);
    const baseY = bh - Math.ceil((diag * squash) / 2) - 8;

    const bctx = this.bufCtx;
    bctx.clearRect(0, 0, bw, bh);
    bctx.imageSmoothingEnabled = false;

    const ox = -(sw - 1) * 0.5;
    const oy = -(sh - 1) * 0.5;
    const denom = Math.max(1, count - 1);
    const hasEmissive = Boolean(stack.emissive && !opts.tintHex);

    for (let z = 0; z < count; z++) {
      const t = z / denom;
      const lx = Math.round(cx + tiltX * t);
      const ly = Math.round(baseY - z * spacing - hopY + tiltY * t);
      bctx.save();
      bctx.translate(lx, ly);
      bctx.scale(1, squash);
      bctx.rotate(opts.turn);
      bctx.drawImage(stack.image, z * sw, 0, sw, sh, ox, oy, sw, sh);
      if (hasEmissive && stack.emissive) {
        bctx.drawImage(stack.emissive, z * sw, 0, sw, sh, ox, oy, sw, sh);
      }
      bctx.restore();
    }

    if (opts.tintHex) {
      bctx.save();
      bctx.globalCompositeOperation = "source-atop";
      bctx.fillStyle = opts.tintHex;
      bctx.fillRect(0, 0, bw, bh);
      bctx.restore();
    }

    if (outline) {
      applyPixelOutline(bctx, bw, bh, 14, 16, 28);
    }

    const scale = opts.scale;
    const dx = Math.round(opts.x - cx * scale);
    const dy = Math.round(opts.y - baseY * scale);

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    if (alpha < 1) targetCtx.globalAlpha = alpha;
    targetCtx.drawImage(this.bufCanvas, 0, 0, bw, bh, dx, dy, bw * scale, bh * scale);
    targetCtx.restore();
  }

  /**
   * Projects a crisp, real-time 1x pixel-art cast shadow of the stack onto the isometric ground plane,
   * reflecting the golem's pointed hat, broad shoulders, walking stride, and raised casting arms.
   */
  drawProjectedShadow(
    targetCtx: CanvasRenderingContext2D,
    stack: LoadedStack,
    opts: {
      x: number;
      y: number;
      scale: number;
      turn: number;
      squash?: number;
      spacing?: number;
      hopY?: number;
      alpha?: number;
    },
  ): void {
    const squash = opts.squash ?? 0.5;
    const spacing = opts.spacing ?? 1.0;
    const hopY = opts.hopY ?? 0;
    const alpha = opts.alpha ?? 0.42;

    const sunX = 0.42;
    const sunY = 0.21;
    const { sliceW: sw, sliceH: sh, sliceCount: count } = stack;
    const diag = Math.ceil(Math.hypot(sw, sh)) + 8;
    const liftMax = Math.ceil((count - 1) * spacing) + hopY;

    const padW = diag + Math.ceil(liftMax * sunX) + 20;
    const padH = Math.ceil(diag * squash) + Math.ceil(liftMax * sunY) + 20;
    this.ensureSize(padW, padH);

    const bw = this.bufCanvas.width;
    const bh = this.bufCanvas.height;
    const cx = Math.floor(bw * 0.5 - liftMax * sunX * 0.45);
    const baseY = Math.floor(bh * 0.5 - liftMax * sunY * 0.35);

    const bctx = this.bufCtx;
    bctx.clearRect(0, 0, bw, bh);
    bctx.imageSmoothingEnabled = false;

    const ox = -(sw - 1) * 0.5;
    const oy = -(sh - 1) * 0.5;

    // Sample every 2nd slice plus top hat tip for a solid, connected cast silhouette
    for (let z = 0; z < count; z += 2) {
      const h = z * spacing + hopY;
      const lx = Math.round(cx + h * sunX);
      const ly = Math.round(baseY + h * sunY);
      bctx.save();
      bctx.translate(lx, ly);
      bctx.scale(1, squash);
      bctx.rotate(opts.turn);
      bctx.drawImage(stack.image, z * sw, 0, sw, sh, ox, oy, sw, sh);
      bctx.restore();
    }
    if ((count - 1) % 2 !== 0) {
      const z = count - 1;
      const h = z * spacing + hopY;
      bctx.save();
      bctx.translate(Math.round(cx + h * sunX), Math.round(baseY + h * sunY));
      bctx.scale(1, squash);
      bctx.rotate(opts.turn);
      bctx.drawImage(stack.image, z * sw, 0, sw, sh, ox, oy, sw, sh);
      bctx.restore();
    }

    // Snap silhouette to crisp 1x pixel art in deep cool shadow tone (#080a14)
    const img = bctx.getImageData(0, 0, bw, bh);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 64) {
        data[i] = 8;
        data[i + 1] = 10;
        data[i + 2] = 20;
        data[i + 3] = 255;
      } else {
        data[i + 3] = 0;
      }
    }
    bctx.putImageData(img, 0, 0);

    const scale = opts.scale;
    const dx = Math.round(opts.x - cx * scale);
    const dy = Math.round(opts.y - baseY * scale);

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.globalAlpha = alpha;
    targetCtx.drawImage(this.bufCanvas, 0, 0, bw, bh, dx, dy, bw * scale, bh * scale);
    targetCtx.restore();
  }
}

function applyPixelOutline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3] > 32 ? 1 : 0;
  }

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (alpha[idx]) continue;
      if (alpha[idx - 1] || alpha[idx + 1] || alpha[idx - w] || alpha[idx + w]) {
        const p = idx * 4;
        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
        data[p + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}
