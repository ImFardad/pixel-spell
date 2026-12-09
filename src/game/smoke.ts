import { WALL_HEIGHT, type StoneWall } from "./wall";
import { ISO_SQUASH, screenToWorld, worldToScreen } from "./world";

export interface SmokeInteractor {
  sx: number;
  sy: number;
  groundSy?: number;
  vx: number;
  vy: number;
  radius: number;
  strength: number;
}

export interface SmokeSortFilter {
  minY?: number;
  maxY?: number;
}

interface SmokePuff {
  sx: number;
  groundSy: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseR: number;
  maxR: number;
  life: number;
  maxLife: number;
  riseRate: number;
  seed: number;
  displaced: number;
}

const BAYER = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
].map((v) => (v + 0.5) / 16);

function packAbgr(r: number, g: number, b: number, a = 255): number {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

const COL_SHADOW = packAbgr(22, 20, 32, 255);
const COL_MID = packAbgr(44, 41, 60, 255);
const COL_LIT = packAbgr(72, 68, 94, 255);
const COL_HIGH = packAbgr(102, 98, 128, 255);
const COL_WARM_EMBER = packAbgr(136, 56, 30, 255);
const COL_WARM_CORE = packAbgr(196, 92, 40, 255);

/**
 * Dense, billowing volumetric pixel-art smoke clouds that obscure vision
 * and physically part & swirl aside when wizards or projectiles pass through them.
 */
export class SmokeManager {
  private puffs: SmokePuff[] = [];
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private imageData: ImageData | null = null;
  private pixelBuf: Uint32Array | null = null;
  private seedSeq = 1;
  private renderCursor = 0;

  constructor() {
    this.canvas = document.createElement("canvas");
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("Failed to acquire 2D context for SmokeManager");
    this.ctx = ctx;
  }

  private wallOccludes(
    sx0: number,
    sy0: number,
    sx1: number,
    sy1: number,
    walls: readonly StoneWall[],
    expand = 0.04,
  ): boolean {
    if (walls.length === 0) return false;
    const p0 = screenToWorld(sx0, sy0);
    const p1 = screenToWorld(sx1, sy1);
    const dx = p1.wx - p0.wx;
    const dy = p1.wy - p0.wy;
    for (const w of walls) {
      const hit = w.raycast(p0.wx, p0.wy, dx, dy, expand);
      if (hit && hit.t < 1) return true;
    }
    return false;
  }

  private reflectVelocity(
    vx: number,
    vy: number,
    worldNx: number,
    worldNy: number,
    restitution = 0.25,
  ): { vx: number; vy: number } {
    const vfx = vx;
    const vfy = vy / ISO_SQUASH;
    const nfx = (worldNx - worldNy) * Math.SQRT1_2;
    const nfy = (worldNx + worldNy) * Math.SQRT1_2;
    const dot = vfx * nfx + vfy * nfy;
    if (dot >= 0) return { vx, vy };
    const newVfx = vfx - (1 + restitution) * dot * nfx;
    const newVfy = vfy - (1 + restitution) * dot * nfy;
    return {
      vx: newVfx,
      vy: newVfy * ISO_SQUASH,
    };
  }

  spawnImpactSmoke(
    sx: number,
    groundSy: number,
    power = 1.0,
    walls: readonly StoneWall[] = [],
  ): void {
    const pwr = Math.max(0.55, Math.min(1.9, power));
    const count = Math.round(22 * pwr);
    const originW = screenToWorld(sx, groundSy);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const ring = i < count * 0.35 ? 0.35 : i < count * 0.72 ? 0.75 : 1.05;
      const dist = (2 + Math.random() * 10 * pwr) * ring;
      const burst = (16 + Math.random() * 32 * pwr) * ring;
      const baseR = (3.4 + Math.random() * 3.0) * (0.75 + 0.32 * pwr);

      let targetSx = sx + Math.cos(a) * dist;
      let targetGroundSy = groundSy + Math.sin(a) * dist * ISO_SQUASH;
      let vx = Math.cos(a) * burst;
      let vy = Math.sin(a) * burst * ISO_SQUASH;
      let vz = 4 + Math.random() * 6;

      if (walls.length > 0) {
        const targetW = screenToWorld(targetSx, targetGroundSy);
        const dx = targetW.wx - originW.wx;
        const dy = targetW.wy - originW.wy;
        let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
          null;
        for (const w of walls) {
          const hit = w.raycast(originW.wx, originW.wy, dx, dy, 0.08);
          if (hit && (!bestHit || hit.t < bestHit.t)) {
            bestHit = hit;
          }
        }
        if (bestHit && bestHit.t < 1) {
          const clampedPos = worldToScreen(
            bestHit.hitWx + bestHit.nx * 0.1,
            bestHit.hitWy + bestHit.ny * 0.1,
          );
          targetSx = clampedPos.sx;
          targetGroundSy = clampedPos.sy;
          const refl = this.reflectVelocity(vx, vy, bestHit.nx, bestHit.ny, 0.25);
          vx = refl.vx;
          vy = refl.vy;
          vz += 8;
        }
      }

      this.puffs.push({
        sx: targetSx,
        groundSy: targetGroundSy,
        z: 5 + Math.random() * 5,
        vx,
        vy,
        vz,
        baseR,
        maxR: baseR + (2.6 + Math.random() * 2.5) * (0.8 + 0.25 * pwr),
        life: Math.random() * 0.08,
        maxLife: 2.6 + pwr * 1.1 + Math.random() * 1.3,
        riseRate: 2.8 + Math.random() * 3.4,
        seed: this.seedSeq++,
        displaced: 0,
      });
    }
  }

  spawnFlameSmoke(
    sx: number,
    groundSy: number,
    z: number,
    dirFx: number,
    dirFy: number,
    walls: readonly StoneWall[] = [],
  ): void {
    if (this.puffs.length >= 420) {
      this.puffs.shift();
    }

    let targetSx = sx;
    let targetGroundSy = groundSy;
    let vx = dirFx * (36 + Math.random() * 52) + -dirFy * (Math.random() - 0.5) * 78;
    let vy = (dirFy * (36 + Math.random() * 52) + dirFx * (Math.random() - 0.5) * 78) * ISO_SQUASH;
    let vz = 2.5 + Math.random() * 4.5;

    if (walls.length > 0) {
      let wPos = screenToWorld(targetSx, targetGroundSy);
      for (const w of walls) {
        const res = w.resolveCircle(wPos.wx, wPos.wy, 0.12);
        if (res.hit) {
          wPos = { wx: res.wx, wy: res.wy };
          const clamped = worldToScreen(res.wx, res.wy);
          targetSx = clamped.sx;
          targetGroundSy = clamped.sy;
          const refl = this.reflectVelocity(vx, vy, res.nx, res.ny, 0.25);
          vx = refl.vx;
          vy = refl.vy;
          vz += 4;
        }
      }
    }

    const baseR = 5.8 + Math.random() * 4.0;
    this.puffs.push({
      sx: targetSx,
      groundSy: targetGroundSy,
      z: Math.max(3, Math.min(10, z)),
      vx,
      vy,
      vz,
      baseR,
      maxR: baseR + 7.5 + Math.random() * 6.5,
      life: 0,
      maxLife: 3.4 + Math.random() * 2.2,
      riseRate: 1.8 + Math.random() * 2.4,
      seed: this.seedSeq++,
      displaced: 0,
    });
  }

  applyBlast(
    sx: number,
    groundSy: number,
    radius: number,
    strength: number,
    walls: readonly StoneWall[] = [],
  ): void {
    for (const p of this.puffs) {
      const dx = p.sx - sx;
      const dy = (p.groundSy - groundSy) / ISO_SQUASH;
      const dist = Math.hypot(dx, dy);
      if (dist >= radius || dist < 0.01) continue;
      if (p.z < WALL_HEIGHT + 4 && this.wallOccludes(sx, groundSy, p.sx, p.groundSy, walls, 0.04)) {
        continue;
      }
      const k = 1 - dist / radius;
      p.vx += (dx / dist) * strength * k;
      p.vy += (dy / dist) * strength * ISO_SQUASH * k;
      p.vz += 14 * k;
    }
  }

  disperseCone(
    casterSx: number,
    casterSy: number,
    dirFx: number,
    dirFy: number,
    rangePx: number,
    startHalfW: number,
    endHalfW: number,
    pushStrength: number,
    walls: readonly StoneWall[] = [],
    pullInward = false,
  ): void {
    for (const p of this.puffs) {
      const dx = p.sx - casterSx;
      const dy = (p.groundSy - casterSy) / ISO_SQUASH;
      const proj = dx * dirFx + dy * dirFy;
      if (proj < -6 || proj > rangePx) continue;
      const clampedProj = Math.max(0, proj);
      const maxHalfW = startHalfW + (clampedProj / rangePx) * (endHalfW - startHalfW);
      const perp = Math.abs(dx * -dirFy + dy * dirFx);
      if (perp > maxHalfW) continue;
      if (p.z < WALL_HEIGHT + 4 && this.wallOccludes(casterSx, casterSy, p.sx, p.groundSy, walls, 0.04)) {
        continue;
      }
      const k = Math.max(0.25, 1 - clampedProj / (rangePx * 1.1));
      const dirSign = pullInward ? -1 : 1;
      const fanX = dirFx * dirSign + (dx * -dirFy + dy * dirFx) * 0.008 * dirSign;
      const fanY = dirFy * dirSign + (-dx * -dirFy - dy * dirFx) * 0.002 * dirSign;
      const flen = Math.hypot(fanX, fanY) || 1;
      p.vx += (fanX / flen) * pushStrength * k;
      p.vy += (fanY / flen) * pushStrength * ISO_SQUASH * k;
      p.vz += 16 * k;
      // Accelerate smoke dissipation so wind clears the air rapidly
      p.life = Math.max(p.life, p.maxLife * 0.62);
      p.maxLife *= 0.82;
    }
  }

  /** Pulls nearby smoke puffs inward & swirls them inside an active tornado funnel. */
  swirlVortex(sx: number, groundSy: number, radius: number, dt: number): boolean {
    let any = false;
    for (const p of this.puffs) {
      const dx = sx - p.sx;
      const dy = (groundSy - p.groundSy) / ISO_SQUASH;
      const dist = Math.hypot(dx, dy);
      if (dist >= radius || dist < 0.01) continue;
      any = true;
      const ux = dx / dist;
      const uy = dy / dist;
      const pull = (dist > 14 ? 175 : 55) * dt;
      const swirl = 190 * dt;
      p.vx += (ux * pull - uy * swirl);
      p.vy += (uy * pull + ux * swirl) * ISO_SQUASH;
      p.vz += 18 * dt;
      // Keep smoke alive slightly longer while trapped in tornado
      p.life = Math.max(0, p.life - dt * 0.45);
    }
    return any;
  }

  update(
    dt: number,
    interactors: readonly SmokeInteractor[],
    walls: readonly StoneWall[] = [],
  ): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.puffs.splice(i, 1);
        continue;
      }

      const ageFrac = p.life / p.maxLife;
      const curR = this.getRadius(p, ageFrac);
      const puffSy = p.groundSy - p.z;

      // Physical interaction: push & swirl smoke aside around moving wizards / projectiles
      for (const actor of interactors) {
        const dx = p.sx - actor.sx;
        const dy = (puffSy - actor.sy) * 1.45; // account for 2:1 isometric squash
        const dist = Math.hypot(dx, dy);
        const reach = actor.radius + curR;

        if (dist < reach) {
          const actorGroundSy = actor.groundSy ?? actor.sy + 8;
          if (
            p.z < WALL_HEIGHT + 4 &&
            this.wallOccludes(actor.sx, actorGroundSy, p.sx, p.groundSy, walls, 0.04)
          ) {
            continue;
          }

          const overlap = 1 - dist / reach;
          let nx: number;
          let ny: number;
          if (dist > 0.01) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            const ang = (p.seed * 1.7) % (Math.PI * 2);
            nx = Math.cos(ang);
            ny = Math.sin(ang);
          }

          const actorSpeed = Math.hypot(actor.vx, actor.vy);
          const pushForce = (115 + actorSpeed * 1.35) * overlap * actor.strength;
          p.vx += nx * pushForce * dt;
          p.vy += ny * pushForce * 0.6 * dt;

          // Subtle lateral curl/wake around the moving body
          if (actorSpeed > 10) {
            const side = dx * actor.vy - dy * actor.vx >= 0 ? 1 : -1;
            const swirl = actorSpeed * 0.65 * overlap * actor.strength;
            p.vx += -ny * side * swirl * dt;
            p.vy += nx * side * swirl * 0.6 * dt;
          }

          // Slightly thin displaced puffs right inside the body corridor
          p.displaced = Math.min(1, p.displaced + overlap * 0.9 * dt);
          p.life += overlap * 0.45 * dt;
        }
      }

      // Air drag + gentle buoyant rise + subtle ambient turbulence
      const drag = Math.exp(-3.4 * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;
      p.sx += p.vx * dt + Math.sin(p.life * 2.1 + p.seed) * 2.2 * dt;
      p.groundSy += p.vy * dt;
      p.z += (p.riseRate + p.vz) * dt;

      // Solid wall collision below the wall crown: deflect, slide along, and billow upward
      if (p.z < WALL_HEIGHT + 4 && walls.length > 0) {
        let wPos = screenToWorld(p.sx, p.groundSy);
        for (const w of walls) {
          const res = w.resolveCircle(wPos.wx, wPos.wy, 0.14);
          if (res.hit) {
            wPos = { wx: res.wx, wy: res.wy };
            const clamped = worldToScreen(res.wx, res.wy);
            p.sx = clamped.sx;
            p.groundSy = clamped.sy;
            const refl = this.reflectVelocity(p.vx, p.vy, res.nx, res.ny, 0.25);
            p.vx = refl.vx;
            p.vy = refl.vy;
            p.z += 2.5 * dt;
          }
        }
      }
    }
  }

  private getRadius(p: SmokePuff, ageFrac: number): number {
    const swell = Math.min(1, ageFrac / 0.18);
    const expand = Math.pow(ageFrac, 0.65);
    return p.baseR * (0.65 + 0.35 * swell) + (p.maxR - p.baseR) * expand;
  }

  beginPass(): void {
    if (this.puffs.length > 1) {
      this.puffs.sort((a, b) => a.groundSy - b.groundSy);
    }
    this.renderCursor = 0;
  }

  renderUpTo(
    targetCtx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewArtW: number,
    viewArtH: number,
    scale: number,
    maxY: number,
  ): void {
    const startIdx = this.renderCursor;
    const len = this.puffs.length;
    while (this.renderCursor < len && this.puffs[this.renderCursor].groundSy < maxY) {
      this.renderCursor++;
    }
    if (this.renderCursor <= startIdx) return;
    this.renderPuffRange(
      this.puffs,
      startIdx,
      this.renderCursor,
      targetCtx,
      camX,
      camY,
      viewArtW,
      viewArtH,
      scale,
    );
  }

  render(
    targetCtx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewArtW: number,
    viewArtH: number,
    scale: number,
    sortFilter?: SmokeSortFilter,
  ): void {
    const filtered = sortFilter
      ? this.puffs.filter(
          (p) =>
            (sortFilter.minY === undefined || p.groundSy >= sortFilter.minY) &&
            (sortFilter.maxY === undefined || p.groundSy < sortFilter.maxY),
        )
      : this.puffs;
    if (filtered.length === 0) return;
    const sorted = [...filtered].sort((a, b) => a.groundSy - b.groundSy);
    this.renderPuffRange(sorted, 0, sorted.length, targetCtx, camX, camY, viewArtW, viewArtH, scale);
  }

  private renderPuffRange(
    list: readonly SmokePuff[],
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

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let i = startIdx; i < endIdx; i++) {
      const p = list[i];
      const ageFrac = p.life / p.maxLife;
      const ri = Math.ceil(this.getRadius(p, ageFrac));
      const cx = Math.round(p.sx - ox);
      const cy = Math.round(p.groundSy - p.z - oy);
      if (cx + ri < 0 || cx - ri >= w || cy + ri < 0 || cy - ri >= h) continue;
      if (cx - ri < minX) minX = Math.max(0, cx - ri);
      if (cx + ri > maxX) maxX = Math.min(w - 1, cx + ri);
      if (cy - ri < minY) minY = Math.max(0, cy - ri);
      if (cy + ri > maxY) maxY = Math.min(h - 1, cy + ri);
    }
    if (maxX < minX || maxY < minY) return;

    if (!this.imageData || this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.imageData = this.ctx.createImageData(w, h);
      this.pixelBuf = new Uint32Array(this.imageData.data.buffer);
    }

    const buf = this.pixelBuf!;
    for (let py = minY; py <= maxY; py++) {
      buf.fill(0, py * w + minX, py * w + maxX + 1);
    }

    for (let i = startIdx; i < endIdx; i++) {
      const p = list[i];
      const ageFrac = p.life / p.maxLife;
      const r = this.getRadius(p, ageFrac);

      // High core density for first ~65% of lifetime, then ordered dither fade-out
      let opacity = 0.95;
      if (ageFrac < 0.08) {
        opacity = 0.72 + (ageFrac / 0.08) * 0.23;
      } else if (ageFrac > 0.58) {
        opacity = Math.max(0, 1 - (ageFrac - 0.58) / 0.42);
      }
      opacity *= 1 - p.displaced * 0.25;
      if (opacity <= 0.04) continue;

      const cx = Math.round(p.sx - ox);
      const cy = Math.round(p.groundSy - p.z - oy);
      const ri = Math.ceil(r);
      const x0 = Math.max(minX, cx - ri);
      const x1 = Math.min(maxX, cx + ri);
      const y0 = Math.max(minY, cy - ri);
      const y1 = Math.min(maxY, cy + ri);
      if (x0 > x1 || y0 > y1) continue;

      const warmFactor = p.life < 0.45 ? 1 - p.life / 0.45 : 0;
      const r2 = r * r;

      for (let py = y0; py <= y1; py++) {
        const dy = py - cy;
        const rowOff = py * w;
        const bayerRow = (py & 3) << 2;

        for (let px = x0; px <= x1; px++) {
          const dx = px - cx;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;

          const normD = Math.sqrt(d2) / r;
          // Soft ordered-dithered rim + fade-out
          const rimAlpha = normD > 0.78 ? 1 - (normD - 0.78) / 0.22 : 1;
          const finalA = opacity * rimAlpha;
          if (finalA < 0.99 && finalA <= BAYER[bayerRow | (px & 3)]) {
            continue;
          }

          // Volumetric 3D puff shading: lit top-left, shadowed bottom-right
          const lightDot = (-dx * 0.65 - dy * 0.75) / Math.max(1, r);
          let col: number;
          if (warmFactor > 0.35 && normD < 0.55) {
            col = warmFactor > 0.68 ? COL_WARM_CORE : COL_WARM_EMBER;
          } else if (lightDot > 0.34 && normD < 0.85) {
            col = COL_HIGH;
          } else if (lightDot > 0.02) {
            col = COL_LIT;
          } else if (lightDot > -0.38) {
            col = COL_MID;
          } else {
            col = COL_SHADOW;
          }

          buf[rowOff + px] = col;
        }
      }
    }

    const dw = maxX - minX + 1;
    const dh = maxY - minY + 1;
    this.ctx.putImageData(this.imageData, 0, 0, minX, minY, dw, dh);

    const fracX = (ox - camX) * scale;
    const fracY = (oy - camY) * scale;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.globalAlpha = 0.66;
    targetCtx.drawImage(
      this.canvas,
      minX,
      minY,
      dw,
      dh,
      Math.round(fracX + minX * scale),
      Math.round(fracY + minY * scale),
      dw * scale,
      dh * scale,
    );
    targetCtx.restore();
  }
}
