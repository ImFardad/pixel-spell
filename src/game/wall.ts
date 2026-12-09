import { worldToScreen } from "./world";

export const WALL_HEIGHT = 24;

export interface WallSegment {
  readonly cx: number;
  readonly cy: number;
  readonly sx: number;
  readonly sy: number;
  renderBody(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
  ): void;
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

function bakeSegmentCanvas(tx: number, ty: number): HTMLCanvasElement {
  const cw = 32;
  const ch = 16 + WALL_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const img = ctx.createImageData(cw, ch);
  const data = img.data;

  const putPx = (x: number, y: number, rgb: [number, number, number]): void => {
    if (x < 0 || y < 0 || x >= cw || y >= ch) return;
    const idx = (y * cw + x) * 4;
    data[idx] = rgb[0];
    data[idx + 1] = rgb[1];
    data[idx + 2] = rgb[2];
    data[idx + 3] = 255;
  };

  const C_TOP_A = hexToRgb("#343f5c");
  const C_TOP_B = hexToRgb("#2e3852");
  const C_TOP_BEVEL = hexToRgb("#4d5d84");
  const C_TOP_RIM = hexToRgb("#1a2033");
  const C_TOP_CRACK = hexToRgb("#252d45");

  const C_LEFT_1 = hexToRgb("#151a29");
  const C_LEFT_2 = hexToRgb("#192033");
  const C_LEFT_MORTAR = hexToRgb("#0d101b");
  const C_LEFT_TRIM = hexToRgb("#3c6e9c");

  const C_RIGHT_1 = hexToRgb("#222a42");
  const C_RIGHT_2 = hexToRgb("#28314d");
  const C_RIGHT_MORTAR = hexToRgb("#121624");
  const C_RIGHT_TRIM = hexToRgb("#4b86ba");

  const n = hash2d(tx + 91, ty - 47);

  // 1) Extruded front-left and front-right stone masonry faces
  for (let dy = 8; dy <= 15; dy++) {
    const r = 15 - dy;

    const xL = 15 - 2 * r;
    for (let dx = 0; dx < 2; dx++) {
      const px = xL + dx;
      for (let d = 1; d <= WALL_HEIGHT; d++) {
        const blockRow = Math.floor((d - 1) / 8);
        const isRowSeam = (d - 1) % 8 === 0 && d > 1;
        const isColSeam = (px + blockRow * 7 + tx * 3) % 13 === 0;
        let col = (tx + blockRow) % 2 === 0 ? C_LEFT_1 : C_LEFT_2;
        if (d === 3) col = C_LEFT_TRIM;
        else if (isRowSeam || isColSeam || d > WALL_HEIGHT - 2) col = C_LEFT_MORTAR;
        putPx(px, dy + d, col);
      }
    }

    const xR = 16 + 2 * r;
    for (let dx = -1; dx <= 0; dx++) {
      const px = xR + dx;
      for (let d = 1; d <= WALL_HEIGHT; d++) {
        const blockRow = Math.floor((d - 1) / 8);
        const isRowSeam = (d - 1) % 8 === 0 && d > 1;
        const isColSeam = (px + blockRow * 7 + ty * 5) % 13 === 0;
        let col = (ty + blockRow) % 2 === 0 ? C_RIGHT_1 : C_RIGHT_2;
        if (d === 3) col = C_RIGHT_TRIM;
        else if (isRowSeam || isColSeam || d > WALL_HEIGHT - 2) col = C_RIGHT_MORTAR;
        putPx(px, dy + d, col);
      }
    }
  }

  // 2) Top isometric cap diamond
  for (let dy = 0; dy < 16; dy++) {
    const r = dy < 8 ? dy : 15 - dy;
    const x0 = 15 - 2 * r;
    const x1 = 16 + 2 * r;
    for (let dx = x0; dx <= x1; dx++) {
      let col = n > 0.45 ? C_TOP_A : C_TOP_B;
      const isTopEdge = dy < 8 && (dx <= x0 + 1 || dx >= x1 - 1);
      const isBottomEdge = dy >= 8 && (dx <= x0 + 1 || dx >= x1 - 1);

      if (isBottomEdge) {
        col = C_TOP_RIM;
      } else if (isTopEdge) {
        col = C_TOP_BEVEL;
      } else if (n < 0.45 && dy === 7 && dx >= 11 && dx <= 16) {
        col = C_TOP_CRACK;
      } else if (n >= 0.45 && dy === 5 && dx >= 15 && dx <= 19) {
        col = C_TOP_CRACK;
      }
      putPx(dx, dy, col);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Multi-tile axis-aligned 2:1 isometric stone wall with Y-sorted block segments,
 * circular actor collision, and exact 2D slab raycasting for projectiles and beams.
 */
export class StoneWall {
  readonly minWx: number;
  readonly maxWx: number;
  readonly minWy: number;
  readonly maxWy: number;
  readonly segments: WallSegment[] = [];

  constructor(minTileX: number, maxTileX: number, minTileY: number, maxTileY: number) {
    // Match IsoWorld tile bounds: each tile (tx, ty) spans [tx, tx + 1] x [ty, ty + 1]
    this.minWx = minTileX;
    this.maxWx = maxTileX + 1;
    this.minWy = minTileY;
    this.maxWy = maxTileY + 1;

    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        const sprite = bakeSegmentCanvas(tx, ty);
        const cx = tx + 0.5;
        const cy = ty + 0.5;
        const pos = worldToScreen(cx, cy);
        const sx = pos.sx;
        const sy = pos.sy;
        this.segments.push({
          cx,
          cy,
          sx,
          sy,
          renderBody(
            ctx: CanvasRenderingContext2D,
            camX: number,
            camY: number,
            scale: number,
          ): void {
            const drawX = Math.round((sx - 16 - camX) * scale);
            const drawY = Math.round((sy - 8 - WALL_HEIGHT - camY) * scale);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(sprite, drawX, drawY, sprite.width * scale, sprite.height * scale);
          },
        });
      }
    }
  }

  renderGroundShadow(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    // Match StackRenderer.drawProjectedShadow sun angle (sunX = 0.42, sunY = 0.21) & shadow tone (#080a14 @ 0.42)
    const offSx = WALL_HEIGHT * 0.42;
    const offSy = WALL_HEIGHT * 0.21;

    const b0 = worldToScreen(this.minWx, this.minWy);
    const b1 = worldToScreen(this.maxWx, this.minWy);
    const b2 = worldToScreen(this.maxWx, this.maxWy);
    const b3 = worldToScreen(this.minWx, this.maxWy);

    const poly = [
      b0,
      { sx: b1.sx + offSx, sy: b1.sy + offSy },
      { sx: b2.sx + offSx, sy: b2.sy + offSy },
      b3,
    ];

    ctx.save();
    ctx.fillStyle = "rgba(8, 10, 20, 0.42)";
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const px = Math.round((poly[i].sx - camX) * scale);
      const py = Math.round((poly[i].sy - camY) * scale);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  resolveCircle(
    wx: number,
    wy: number,
    radius: number,
  ): { wx: number; wy: number; nx: number; ny: number; hit: boolean } {
    const clampedX = Math.max(this.minWx, Math.min(this.maxWx, wx));
    const clampedY = Math.max(this.minWy, Math.min(this.maxWy, wy));
    const dx = wx - clampedX;
    const dy = wy - clampedY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= radius * radius) {
      return { wx, wy, nx: 0, ny: 0, hit: false };
    }

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const push = radius - dist;
      return {
        wx: wx + nx * push,
        wy: wy + ny * push,
        nx,
        ny,
        hit: true,
      };
    }

    // Center lies inside the AABB: push out across the nearest edge + radius
    const dLeft = wx - this.minWx;
    const dRight = this.maxWx - wx;
    const dTop = wy - this.minWy;
    const dBottom = this.maxWy - wy;
    const minEdge = Math.min(dLeft, dRight, dTop, dBottom);

    if (minEdge === dLeft) return { wx: this.minWx - radius, wy, nx: -1, ny: 0, hit: true };
    if (minEdge === dRight) return { wx: this.maxWx + radius, wy, nx: 1, ny: 0, hit: true };
    if (minEdge === dTop) return { wx, wy: this.minWy - radius, nx: 0, ny: -1, hit: true };
    return { wx, wy: this.maxWy + radius, nx: 0, ny: 1, hit: true };
  }

  raycast(
    x0: number,
    y0: number,
    dx: number,
    dy: number,
    expand = 0,
  ): { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null {
    const bMinX = this.minWx - expand;
    const bMaxX = this.maxWx + expand;
    const bMinY = this.minWy - expand;
    const bMaxY = this.maxWy + expand;

    let tMin = 0;
    let tMax = 1;
    let hitNx = 0;
    let hitNy = 0;

    if (Math.abs(dx) < 1e-8) {
      if (x0 < bMinX || x0 > bMaxX) return null;
    } else {
      const invDx = 1 / dx;
      let t1 = (bMinX - x0) * invDx;
      let t2 = (bMaxX - x0) * invDx;
      let n1 = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        n1 = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        hitNx = n1;
        hitNy = 0;
      }
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }

    if (Math.abs(dy) < 1e-8) {
      if (y0 < bMinY || y0 > bMaxY) return null;
    } else {
      const invDy = 1 / dy;
      let t1 = (bMinY - y0) * invDy;
      let t2 = (bMaxY - y0) * invDy;
      let n1 = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        n1 = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        hitNx = 0;
        hitNy = n1;
      }
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }

    if (hitNx === 0 && hitNy === 0) {
      const dL = x0 - bMinX;
      const dR = bMaxX - x0;
      const dT = y0 - bMinY;
      const dB = bMaxY - y0;
      const m = Math.min(dL, dR, dT, dB);
      if (m === dL) hitNx = -1;
      else if (m === dR) hitNx = 1;
      else if (m === dT) hitNy = -1;
      else hitNy = 1;
    }

    return {
      t: tMin,
      hitWx: x0 + dx * tMin,
      hitWy: y0 + dy * tMin,
      nx: hitNx,
      ny: hitNy,
    };
  }
}
