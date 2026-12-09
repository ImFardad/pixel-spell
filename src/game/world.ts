export const ISO_SQUASH = 0.5;
export const TILE_W = 32;
export const TILE_H = 16;
export const GRID_HALF = 15; // 30x30 isometric stone diamond arena (50% larger per side)

const SLAB_DEPTH = 22;
const CANVAS_PAD_X = 24;
const CANVAS_PAD_TOP = 18;
const CANVAS_PAD_BOT = 28;

export function worldToScreen(wx: number, wy: number): { sx: number; sy: number } {
  return {
    sx: (wx - wy) * (TILE_W * 0.5),
    sy: (wx + wy) * (TILE_H * 0.5),
  };
}

export function screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
  const a = sx / (TILE_W * 0.5);
  const b = sy / (TILE_H * 0.5);
  return {
    wx: (a + b) * 0.5,
    wy: (b - a) * 0.5,
  };
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * 2:1 Isometric stone courtyard arena pre-baked into a pixel-crisp offscreen canvas
 * with 3D extruded masonry cliff walls and foreshortened arcane runes.
 */
export class IsoWorld {
  readonly half = GRID_HALF;
  readonly squash = ISO_SQUASH;
  private groundCanvas: HTMLCanvasElement;
  private originX: number;
  private originY: number;
  private dust: DustParticle[] = [];

  constructor() {
    const surfaceW = GRID_HALF * 2 * TILE_W; // 960
    const surfaceH = GRID_HALF * 2 * TILE_H; // 480
    const cw = surfaceW + CANVAS_PAD_X * 2;
    const ch = surfaceH + SLAB_DEPTH + CANVAS_PAD_TOP + CANVAS_PAD_BOT;

    this.originX = Math.floor(cw / 2);
    this.originY = CANVAS_PAD_TOP + Math.floor(surfaceH / 2);

    this.groundCanvas = document.createElement("canvas");
    this.groundCanvas.width = cw;
    this.groundCanvas.height = ch;
    this.bakeIsoArena(cw, ch);
  }

  private bakeIsoArena(cw: number, ch: number): void {
    const ctx = this.groundCanvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(cw, ch);
    const data = img.data;

    const putPx = (x: number, y: number, rgb: [number, number, number], a = 255): void => {
      if (x < 0 || y < 0 || x >= cw || y >= ch) return;
      const idx = (y * cw + x) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = a;
    };

    const C_TILE_A = hexToRgb("#252c40");
    const C_TILE_B = hexToRgb("#202638");
    const C_TILE_HI = hexToRgb("#2b334a");
    const C_TILE_LO = hexToRgb("#1c2132");
    const C_BORDER = hexToRgb("#323c57");
    const C_BORDER_RIM = hexToRgb("#47567a");
    const C_BEVEL = hexToRgb("#3a4563");
    const C_MORTAR = hexToRgb("#151926");
    const C_CRACK = hexToRgb("#171b2a");

    const C_WALL_L_1 = hexToRgb("#141826");
    const C_WALL_L_2 = hexToRgb("#191e30");
    const C_WALL_L_MORTAR = hexToRgb("#0d101a");
    const C_WALL_R_1 = hexToRgb("#1c2337");
    const C_WALL_R_2 = hexToRgb("#222a42");
    const C_WALL_R_MORTAR = hexToRgb("#111522");
    const C_WALL_TRIM = hexToRgb("#3c6e9c");

    // 1) Draw 3D extruded stone cliff sides first along the two front borders
    // Front-left edge: wy = GRID_HALF - 1 (bottom-left half of tile), wx = -GRID_HALF..GRID_HALF-1
    // Front-right edge: wx = GRID_HALF - 1 (bottom-right half of tile), wy = -GRID_HALF..GRID_HALF-1
    for (let tx = -GRID_HALF; tx < GRID_HALF; tx++) {
      for (let ty = -GRID_HALF; ty < GRID_HALF; ty++) {
        const isFrontLeft = ty === GRID_HALF - 1;
        const isFrontRight = tx === GRID_HALF - 1;
        if (!isFrontLeft && !isFrontRight) continue;

        const { sx, sy } = worldToScreen(tx + 0.5, ty + 0.5);
        const cx = Math.round(this.originX + sx);
        const cy = Math.round(this.originY + sy);
        const tileTopX = cx - 16;
        const tileTopY = cy - 8;

        // Left-facing cliff wall (under bottom-left edge: dy = 8..15, dx = 15 - 2*r)
        if (isFrontLeft) {
          for (let dy = 8; dy <= 15; dy++) {
            const r = 15 - dy;
            const xL = tileTopX + 15 - 2 * r;
            const yTop = tileTopY + dy;
            for (let dx = 0; dx < 2; dx++) {
              const px = xL + dx;
              for (let d = 1; d <= SLAB_DEPTH; d++) {
                const blockRow = Math.floor((d - 1) / 7);
                const isRowSeam = (d - 1) % 7 === 0 && d > 1;
                const isColSeam = (px + blockRow * 7) % 13 === 0;
                let col = (tx + blockRow) % 2 === 0 ? C_WALL_L_1 : C_WALL_L_2;
                if (d === 2) col = C_WALL_TRIM;
                else if (isRowSeam || isColSeam) col = C_WALL_L_MORTAR;
                else if (d > SLAB_DEPTH - 3) col = C_WALL_L_MORTAR;
                putPx(px, yTop + d, col);
              }
            }
          }
        }

        // Right-facing cliff wall (under bottom-right edge: dy = 8..15, dx = 16 + 2*r)
        if (isFrontRight) {
          for (let dy = 8; dy <= 15; dy++) {
            const r = 15 - dy;
            const xR = tileTopX + 16 + 2 * r;
            const yTop = tileTopY + dy;
            for (let dx = -1; dx <= 0; dx++) {
              const px = xR + dx;
              for (let d = 1; d <= SLAB_DEPTH; d++) {
                const blockRow = Math.floor((d - 1) / 7);
                const isRowSeam = (d - 1) % 7 === 0 && d > 1;
                const isColSeam = (px + blockRow * 7) % 13 === 0;
                let col = (ty + blockRow) % 2 === 0 ? C_WALL_R_1 : C_WALL_R_2;
                if (d === 2) col = C_WALL_TRIM;
                else if (isRowSeam || isColSeam) col = C_WALL_R_MORTAR;
                else if (d > SLAB_DEPTH - 3) col = C_WALL_R_MORTAR;
                putPx(px, yTop + d, col);
              }
            }
          }
        }
      }
    }

    // 2) Draw crisp 2:1 isometric stone diamond tiles
    for (let tx = -GRID_HALF; tx < GRID_HALF; tx++) {
      for (let ty = -GRID_HALF; ty < GRID_HALF; ty++) {
        const { sx, sy } = worldToScreen(tx + 0.5, ty + 0.5);
        const tileTopX = Math.round(this.originX + sx) - 16;
        const tileTopY = Math.round(this.originY + sy) - 8;

        const isBorder =
          tx === -GRID_HALF ||
          tx === GRID_HALF - 1 ||
          ty === -GRID_HALF ||
          ty === GRID_HALF - 1;
        const n = hash2d(tx + 32, ty + 32);
        const checker = (tx + ty) & 1;

        let baseCol = checker === 0 ? C_TILE_A : C_TILE_B;
        if (isBorder) baseCol = C_BORDER;
        else if (n > 0.85) baseCol = C_TILE_HI;
        else if (n < 0.14) baseCol = C_TILE_LO;

        for (let dy = 0; dy < 16; dy++) {
          const r = dy < 8 ? dy : 15 - dy;
          const x0 = 15 - 2 * r;
          const x1 = 16 + 2 * r;
          for (let dx = x0; dx <= x1; dx++) {
            const px = tileTopX + dx;
            const py = tileTopY + dy;

            let col = baseCol;
            const isTopEdge = dy < 8 && (dx <= x0 + 1 || dx >= x1 - 1);
            const isBottomEdge = dy >= 8 && (dx <= x0 + 1 || dx >= x1 - 1);

            if (isBottomEdge) {
              col = C_MORTAR;
            } else if (isTopEdge) {
              col = isBorder ? C_BORDER_RIM : C_BEVEL;
            } else if (n > 0.58 && n < 0.7 && dy === 6 && dx >= 12 && dx <= 15) {
              col = C_TILE_HI;
            } else if (n < 0.09 && dy === 9 && dx >= 15 && dx <= 18) {
              col = C_CRACK;
            }

            putPx(px, py, col);
          }
        }
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  spawnDust(x: number, y: number, vx = 0, vy = 0, color = "#6d7ba3"): void {
    this.dust.push({
      x,
      y,
      vx,
      vy,
      life: 0,
      maxLife: 0.25 + Math.random() * 0.2,
      size: Math.random() < 0.35 ? 2 : 1,
      color,
    });
  }

  update(dt: number): void {
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const p = this.dust[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.dust.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
    }
  }

  renderGround(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round((-this.originX - camX) * scale);
    const dy = Math.round((-this.originY - camY) * scale);
    ctx.drawImage(
      this.groundCanvas,
      0,
      0,
      this.groundCanvas.width,
      this.groundCanvas.height,
      dx,
      dy,
      this.groundCanvas.width * scale,
      this.groundCanvas.height * scale,
    );
    ctx.restore();
  }

  renderDust(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    for (const p of this.dust) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha * 0.75;
      ctx.fillStyle = p.color;
      const sx = Math.round((p.x - camX) * scale);
      const sy = Math.round((p.y - camY) * scale);
      ctx.fillRect(sx, sy, p.size * scale, p.size * scale);
      ctx.restore();
    }
  }
}
