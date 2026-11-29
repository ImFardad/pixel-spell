import { PAL, type PixelFxInstance } from "@pixelfx/core/index.js";
import type { VfxManager } from "../engine/vfx";
import * as acidFlask from "../fx/acidFlask";
import * as isoFireball from "../fx/isoFireball";
import * as moltenBall from "../fx/moltenBall";
import * as stormOrb from "../fx/stormOrb";
import type { DamageableTarget } from "./dummy";
import type { SmokeInteractor, SmokeManager } from "./smoke";
import type { HandSide } from "./spells";
import { WALL_HEIGHT, type StoneWall } from "./wall";
import { ISO_SQUASH, screenToWorld, worldToScreen, type IsoWorld } from "./world";

interface Fireball {
  ownerId: string;
  wx: number;
  wy: number;
  /** Velocity in un-squashed floor art-pixels/sec. */
  vfx: number;
  vfy: number;
  ux: number;
  uy: number;
  zHeight: number;
  power: number;
  chargeLevel: number;
  life: number;
  maxLife: number;
  fx: PixelFxInstance;
}

interface MoltenLob {
  ownerId: string;
  wx: number;
  wy: number;
  vwx: number;
  vwy: number;
  z: number;
  vz: number;
  gravity: number;
  power: number;
  chargeLevel: number;
  isSubDroplet: boolean;
  fx: PixelFxInstance;
}

interface LavaPool {
  ownerId: string;
  wx: number;
  wy: number;
  radiusW: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  tickDamage: number;
}

interface AcidFlask {
  ownerId: string;
  kind: "acid" | "miasma";
  wx: number;
  wy: number;
  vwx: number;
  vwy: number;
  z: number;
  vz: number;
  gravity: number;
  power: number;
  chargeLevel: number;
  isSubDroplet: boolean;
  isPourSpill?: boolean;
  fx: PixelFxInstance;
}

interface AcidPool {
  id: number;
  ownerId: string;
  wx: number;
  wy: number;
  radiusW: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  tickDamage: number;
  seed: number;
  links: number[];
  slowFactor?: number;
}

interface MiasmaZone {
  ownerId: string;
  wx: number;
  wy: number;
  radiusW: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  tickDamage: number;
  ignited: boolean;
  igniteTimer: number;
  igniteDuration: number;
  igniterOwnerId: string;
  smoking: boolean;
  smokeTimer: number;
  smokeDuration: number;
  dispersing: boolean;
  suckTargetId: number | null;
  suckTimer: number;
  suckDuration: number;
  fx: PixelFxInstance;
}

interface Tornado {
  id: number;
  ownerId: string;
  wx: number;
  wy: number;
  vfx: number;
  vfy: number;
  dirFx: number;
  dirFy: number;
  controlled: boolean;
  steerTargetWx: number;
  steerTargetWy: number;
  hasSteerTarget: boolean;
  steerHeartbeat: number;
  pullRadiusW: number;
  life: number;
  maxLife: number;
  absorbedGases: Array<{ remainingLife: number; tickDamage: number }>;
  gasTickTimer: number;
  hasSmoke: boolean;
  fx: PixelFxInstance;
}

interface PendingSkyStrike {
  ownerId: string;
  wx: number;
  wy: number;
  delay: number;
  elapsed: number;
  radiusW: number;
  damage: number;
  isHeavy: boolean;
  power: number;
}

interface ElectricZone {
  ownerId: string;
  wx: number;
  wy: number;
  radiusW: number;
  tickTimer: number;
  tickDamage: number;
  life: number;
  maxLife: number;
}

interface TwinFireballVortex {
  ownerId: string;
  wx: number;
  wy: number;
  vfx: number;
  vfy: number;
  ux: number;
  uy: number;
  zHeight: number;
  orbitAngle: number;
  orbitR: number;
  tickTimer: number;
  life: number;
  maxLife: number;
  fxA: PixelFxInstance;
  fxB: PixelFxInstance;
  vortexFx: PixelFxInstance;
}

interface StormOrb {
  ownerId: string;
  id: number;
  wx: number;
  wy: number;
  vfx: number;
  vfy: number;
  ux: number;
  uy: number;
  baseSpeed: number;
  dragVelFx: number;
  dragVelFy: number;
  grabbedBy: HandSide | null;
  grabbedByOwnerId: string | null;
  dragTouched: boolean;
  isFlung: boolean;
  zHeight: number;
  radius: number;
  zapRadiusW: number;
  zapTimer: number;
  zapDamage: number;
  power: number;
  chargeLevel: number;
  scale: number;
  fadeWindow: number;
  shrinking: boolean;
  life: number;
  maxLife: number;
  fx: PixelFxInstance;
}

interface ArcanaCard {
  ownerId: string;
  wx: number;
  wy: number;
  path: Array<{ wx: number; wy: number }>;
  segIndex: number;
  speed: number;
  ux: number;
  uy: number;
  zHeight: number;
  damage: number;
  isHeavy: boolean;
  life: number;
  maxLife: number;
  fx: PixelFxInstance;
}

interface DelayedCardSpawn {
  ownerId: string;
  delay: number;
  path: Array<{ wx: number; wy: number }>;
  zHeight: number;
  damage: number;
  isHeavy: boolean;
}

interface ArcanaRing {
  ownerId: string;
  ownerSide: HandSide;
  wx: number;
  wy: number;
  vfx: number;
  vfy: number;
  speed: number;
  zHeight: number;
  radius: number;
  damage: number;
  bounces: number;
  maxBounces: number;
  chargeLevel: number;
  lastHitDummy: DamageableTarget | null;
  dummyGraceTimer: number;
  loopVolleyId: number | null;
  loopTargetBlade: RecallBlade | null;
  loopDummyTimers: Map<DamageableTarget, number>;
  life: number;
  maxLife: number;
  fx: PixelFxInstance;
}

interface RecallBlade {
  ownerId: string;
  ownerSide: HandSide;
  volleyId: number;
  bladeIndex: number;
  wx: number;
  wy: number;
  vfx: number;
  vfy: number;
  speed: number;
  zHeight: number;
  startZ: number;
  state: "fly" | "planted_ground" | "planted_wall" | "recall" | "orbit";
  embedNx: number;
  embedNy: number;
  wallGraceTimer: number;
  chargeLevel: number;
  orbitPending: boolean;
  orbitAngle: number;
  orbitRadius: number;
  orbitTimer: number;
  orbitDamageTimers: Map<DamageableTarget, number>;
  outboundDamage: number;
  recallDamage: number;
  distTraveled: number;
  maxDist: number;
  plantedTimer: number;
  hitDummies: Set<DamageableTarget>;
  fx: PixelFxInstance;
}

/**
 * Manages active spell projectiles in 2:1 isometric world coordinates,
 * syncing attached scalable `pixelfx` modules, floor light pools, impact smoke, and dummy hits.
 */
export class ProjectileManager {
  private fireballs: Fireball[] = [];
  private twinFireballs: TwinFireballVortex[] = [];
  private lobs: MoltenLob[] = [];
  private lavaPools: LavaPool[] = [];
  private acidFlasks: AcidFlask[] = [];
  private acidPools: AcidPool[] = [];
  private miasmaZones: MiasmaZone[] = [];
  private tornadoes: Tornado[] = [];
  private nextTornadoId = 1;
  private skyStrikes: PendingSkyStrike[] = [];
  private electricZones: ElectricZone[] = [];
  private orbs: StormOrb[] = [];
  private nextOrbId = 1;
  private nextAcidPoolId = 1;
  private acidLayerCanvas: HTMLCanvasElement | null = null;
  private acidLayerCtx: CanvasRenderingContext2D | null = null;
  private cards: ArcanaCard[] = [];
  private delayedCards: DelayedCardSpawn[] = [];
  private rings: ArcanaRing[] = [];
  private blades: RecallBlade[] = [];
  private nextBladeVolleyId = 1;
  private elapsedTime = 0;
  private lastFullRecallByOwner = new Map<string, { side: HandSide; time: number }>();

  private static canHit(ownerId: string, d: DamageableTarget): boolean {
    return d.isAlive && d.ownerId !== ownerId;
  }

  cleanupOwner(ownerId: string, vfx: VfxManager): void {
    for (const orb of this.orbs) {
      if (orb.grabbedByOwnerId === ownerId) {
        orb.grabbedByOwnerId = null;
        orb.grabbedBy = null;
      }
    }
    for (let i = this.blades.length - 1; i >= 0; i--) {
      const b = this.blades[i];
      if (b.ownerId === ownerId) {
        vfx.removeFx(b.fx);
        this.blades.splice(i, 1);
      }
    }
    for (let i = this.delayedCards.length - 1; i >= 0; i--) {
      if (this.delayedCards[i].ownerId === ownerId) {
        this.delayedCards.splice(i, 1);
      }
    }
    for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      if (this.tornadoes[i].ownerId === ownerId) {
        this.tornadoes[i].controlled = false;
      }
    }
    this.lastFullRecallByOwner.delete(ownerId);
  }

  private static pointSegDist(
    px: number,
    py: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 1e-8) return Math.hypot(px - x0, py - y0);
    const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / lenSq));
    return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
  }

  private static isBlockedByWall(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    walls: readonly StoneWall[],
    expand = 0.05,
  ): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    for (const w of walls) {
      const hit = w.raycast(x0, y0, dx, dy, expand);
      if (hit && hit.t < 1) return true;
    }
    return false;
  }

  private static solveParabolicArc(
    startWx: number,
    startWy: number,
    targetWx: number,
    targetWy: number,
    startZ: number,
    peakZ: number,
    flightTime: number,
  ): { vwx: number; vwy: number; vz: number; gravity: number } {
    const s = (Math.sqrt(2 * (peakZ - startZ)) + Math.sqrt(2 * peakZ)) / flightTime;
    return {
      vwx: (targetWx - startWx) / flightTime,
      vwy: (targetWy - startWy) / flightTime,
      vz: s * Math.sqrt(2 * (peakZ - startZ)),
      gravity: s * s,
    };
  }

  spawnMoltenLob(
    startWx: number,
    startWy: number,
    targetWx: number,
    targetWy: number,
    startZ: number,
    chargeLevel: number,
    vfx: VfxManager,
    isSubDroplet = false,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const startPos = worldToScreen(startWx, startWy);
    const endPos = worldToScreen(targetWx, targetWy);
    const distFloor = Math.hypot(endPos.sx - startPos.sx, (endPos.sy - startPos.sy) / ISO_SQUASH);
    const distFrac = Math.min(1, distFloor / 210);

    const flightTime = isSubDroplet
      ? 0.52 + Math.random() * 0.18
      : 0.92 + distFrac * 0.42;
    const peakZ = isSubDroplet
      ? Math.max(startZ + 22, 34 + Math.random() * 14)
      : Math.max(startZ + 40, 66 + c * 26);

    const arc = ProjectileManager.solveParabolicArc(
      startWx,
      startWy,
      targetWx,
      targetWy,
      startZ,
      peakZ,
      flightTime,
    );

    const radius = isSubDroplet ? 1.85 : 2.9 + c * 1.4;
    const power = isSubDroplet ? 0.55 : 0.9 + c * 0.65;

    const fx = vfx.spawnAttachedFx(
      moltenBall,
      {
        x: Math.round(startPos.sx),
        y: Math.round(startPos.sy - startZ),
        palette: PAL.fire,
        radius,
        light: isSubDroplet ? 0.65 : 0.85 + c * 0.25,
      },
      "over",
      startPos.sy,
    );

    this.lobs.push({
      ownerId,
      wx: startWx,
      wy: startWy,
      vwx: arc.vwx,
      vwy: arc.vwy,
      z: startZ,
      vz: arc.vz,
      gravity: arc.gravity,
      power,
      chargeLevel: c,
      isSubDroplet,
      fx,
    });
  }

  private launchFlask(
    kind: "acid" | "miasma",
    startWx: number,
    startWy: number,
    targetWx: number,
    targetWy: number,
    startZ: number,
    chargeLevel: number,
    vfx: VfxManager,
    isSubDroplet = false,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const startPos = worldToScreen(startWx, startWy);
    const endPos = worldToScreen(targetWx, targetWy);
    const distFloor = Math.hypot(endPos.sx - startPos.sx, (endPos.sy - startPos.sy) / ISO_SQUASH);
    const distFrac = Math.min(1, distFloor / 210);

    const flightTime = isSubDroplet
      ? 0.46 + Math.random() * 0.16
      : 0.78 + distFrac * 0.36;
    const peakZ = isSubDroplet
      ? Math.max(startZ + 20, 30 + Math.random() * 12)
      : Math.max(startZ + 38, 62 + c * 22);

    const arc = ProjectileManager.solveParabolicArc(
      startWx,
      startWy,
      targetWx,
      targetWy,
      startZ,
      peakZ,
      flightTime,
    );

    const radius = isSubDroplet ? 1.75 : 3.2 + c * 0.9;
    const power = isSubDroplet ? 0.55 : 0.92 + c * 0.58;

    const fx = vfx.spawnAttachedFx(
      acidFlask,
      {
        x: Math.round(startPos.sx),
        y: Math.round(startPos.sy - startZ),
        palette: PAL.fire,
        radius,
        isMiasma: kind === "miasma",
        light: isSubDroplet ? 0.55 : 0.78 + c * 0.2,
      },
      "over",
      startPos.sy,
    );

    this.acidFlasks.push({
      ownerId,
      kind,
      wx: startWx,
      wy: startWy,
      vwx: arc.vwx,
      vwy: arc.vwy,
      z: startZ,
      vz: arc.vz,
      gravity: arc.gravity,
      power,
      chargeLevel: c,
      isSubDroplet,
      fx,
    });
  }

  spawnAcidFlask(
    startWx: number,
    startWy: number,
    targetWx: number,
    targetWy: number,
    startZ: number,
    chargeLevel: number,
    vfx: VfxManager,
    isSubDroplet = false,
    ownerId = "local",
  ): void {
    this.launchFlask(
      "acid",
      startWx,
      startWy,
      targetWx,
      targetWy,
      startZ,
      chargeLevel,
      vfx,
      isSubDroplet,
      ownerId,
    );
  }

  spawnMiasmaFlask(
    startWx: number,
    startWy: number,
    targetWx: number,
    targetWy: number,
    startZ: number,
    chargeLevel: number,
    vfx: VfxManager,
    ownerId = "local",
  ): void {
    this.launchFlask(
      "miasma",
      startWx,
      startWy,
      targetWx,
      targetWy,
      startZ,
      chargeLevel,
      vfx,
      false,
      ownerId,
    );
  }

  private addOrMergeAcidPool(
    params: {
      ownerId: string;
      wx: number;
      wy: number;
      radiusW: number;
      maxLife: number;
      tickTimer: number;
      tickDamage: number;
      slowFactor?: number;
    },
    walls: readonly StoneWall[],
  ): void {
    const mergeRadius = 0.44;
    for (const existing of this.acidPools) {
      if (existing.ownerId !== params.ownerId) continue;
      if (Math.hypot(existing.wx - params.wx, existing.wy - params.wy) <= mergeRadius) {
        existing.life = 0;
        existing.maxLife = Math.max(existing.maxLife, params.maxLife);
        existing.radiusW = Math.min(1.05, Math.max(existing.radiusW, params.radiusW));
        existing.tickDamage = Math.max(existing.tickDamage, params.tickDamage);
        if (params.slowFactor !== undefined) {
          existing.slowFactor =
            existing.slowFactor !== undefined
              ? Math.min(existing.slowFactor, params.slowFactor)
              : params.slowFactor;
        }
        return;
      }
    }

    const MAX_ACID_POOLS = 44;
    if (this.acidPools.length >= MAX_ACID_POOLS) {
      this.acidPools.shift();
    }

    const candidates: Array<{ id: number; dist: number }> = [];
    for (const other of this.acidPools) {
      const span = Math.max(params.radiusW, other.radiusW) * 1.95;
      const dist = Math.hypot(params.wx - other.wx, params.wy - other.wy);
      if (dist > span) continue;
      if (
        walls.length > 0 &&
        ProjectileManager.isBlockedByWall(params.wx, params.wy, other.wx, other.wy, walls, 0.05)
      ) {
        continue;
      }
      candidates.push({ id: other.id, dist });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const links = candidates.slice(0, 3).map((c) => c.id);

    this.acidPools.push({
      id: this.nextAcidPoolId++,
      ownerId: params.ownerId,
      wx: params.wx,
      wy: params.wy,
      radiusW: params.radiusW,
      life: 0,
      maxLife: params.maxLife,
      tickTimer: params.tickTimer,
      tickDamage: params.tickDamage,
      seed: Math.random() * 100,
      links,
      slowFactor: params.slowFactor,
    });
  }

  spawnVenomSpill(
    startWx: number,
    startWy: number,
    targetWx: number,
    targetWy: number,
    startZ: number,
    isFlung: boolean,
    vfx: VfxManager,
    walls: readonly StoneWall[],
    ownerId = "local",
  ): void {
    if (!isFlung) {
      this.addOrMergeAcidPool(
        {
          ownerId,
          wx: targetWx,
          wy: targetWy,
          radiusW: 0.72,
          maxLife: 5.5,
          tickTimer: 0.25,
          tickDamage: 6,
          slowFactor: 0.48,
        },
        walls,
      );
      return;
    }

    const startPos = worldToScreen(startWx, startWy);
    const flightTime = 0.24 + Math.random() * 0.1;
    const peakZ = Math.max(startZ + 10, 22);
    const arc = ProjectileManager.solveParabolicArc(
      startWx,
      startWy,
      targetWx,
      targetWy,
      startZ,
      peakZ,
      flightTime,
    );
    const fx = vfx.spawnAttachedFx(
      acidFlask,
      {
        x: Math.round(startPos.sx),
        y: Math.round(startPos.sy - startZ),
        palette: PAL.fire,
        radius: 1.85,
        isMiasma: false,
        light: 0.6,
      },
      "over",
      startPos.sy,
    );
    this.acidFlasks.push({
      ownerId,
      kind: "acid",
      wx: startWx,
      wy: startWy,
      vwx: arc.vwx,
      vwy: arc.vwy,
      z: startZ,
      vz: arc.vz,
      gravity: arc.gravity,
      power: 0.68,
      chargeLevel: 0.2,
      isSubDroplet: true,
      isPourSpill: true,
      fx,
    });
  }

  spawnSkyStrike(
    targetWx: number,
    targetWy: number,
    chargeLevel: number,
    vfx: VfxManager,
    walls: readonly StoneWall[],
    extraDelay = 0,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const delay = 0.65 + extraDelay;
    const radiusW = 0.85 + c * 0.55;
    const radiusPx = radiusW * 22.6;
    const damage = Math.round(28 + c * 34);
    const isHeavy = c >= 0.45;
    const power = 0.9 + c * 0.85;

    const pos = worldToScreen(targetWx, targetWy);
    vfx.spawnSkyStrike(pos.sx, pos.sy, delay, radiusPx, power, pos.sy + 1, walls);
    this.skyStrikes.push({
      ownerId,
      wx: targetWx,
      wy: targetWy,
      delay,
      elapsed: 0,
      radiusW,
      damage,
      isHeavy,
      power,
    });
  }

  spawnStormOrb(
    startWx: number,
    startWy: number,
    dirFx: number,
    dirFy: number,
    zHeight: number,
    chargeLevel: number,
    vfx: VfxManager,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const len = Math.hypot(dirFx, dirFy) || 1;
    const ux = dirFx / len;
    const uy = dirFy / len;

    const speed = 54 - c * 10;
    const radius = 4.0 + c * 2.6;
    const zapRadiusW = 2.0 + c * 1.15;
    const maxLife = 3.2 + c * 2.0;
    const zapDamage = Math.round(6 + c * 5);
    const power = 0.85 + c * 0.8;

    const pos = worldToScreen(startWx, startWy);
    const fx = vfx.spawnStormOrb(pos.sx, pos.sy - zHeight, radius, power, pos.sy);

    this.orbs.push({
      ownerId,
      id: this.nextOrbId++,
      wx: startWx,
      wy: startWy,
      vfx: ux * speed,
      vfy: uy * speed,
      ux,
      uy,
      baseSpeed: speed,
      dragVelFx: 0,
      dragVelFy: 0,
      grabbedBy: null,
      grabbedByOwnerId: null,
      dragTouched: false,
      isFlung: false,
      zHeight,
      radius,
      zapRadiusW,
      zapTimer: 0.14,
      zapDamage,
      power,
      chargeLevel: c,
      scale: 1,
      fadeWindow: 0.9,
      shrinking: false,
      life: 0,
      maxLife,
      fx,
    });
  }

  findGrabbableStormOrb(
    tipWx: number,
    tipWy: number,
    wizSx: number,
    wizSy: number,
    dirFx: number,
    dirFy: number,
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    walls: readonly StoneWall[],
  ): { id: number; sx: number; sy: number; groundSy: number; zHeight: number } | null {
    let best: { id: number; sx: number; sy: number; groundSy: number; zHeight: number } | null = null;
    let bestScore = Infinity;
    for (const orb of this.orbs) {
      if (
        orb.shrinking ||
        orb.life >= orb.maxLife ||
        orb.grabbedBy !== null ||
        orb.grabbedByOwnerId !== null
      ) {
        continue;
      }
      const pos = worldToScreen(orb.wx, orb.wy);
      const dxF = pos.sx - wizSx;
      const dyF = (pos.sy - wizSy) / ISO_SQUASH;
      const dist = Math.hypot(dxF, dyF);
      if (dist > 155) continue;

      let cursorNear = false;
      let cursorDist = Infinity;
      if (hasMouseMoved) {
        const mdxF = pos.sx - mouseWorldSx;
        const mdyF = (pos.sy - orb.zHeight - mouseWorldSy) / ISO_SQUASH;
        cursorDist = Math.hypot(mdxF, mdyF);
        cursorNear = cursorDist <= 44;
      }

      const proj = dxF * dirFx + dyF * dirFy;
      const perp = Math.abs(dxF * -dirFy + dyF * dirFx);
      const inCone = proj > 4 && perp <= 30;
      if (!cursorNear && !inCone) continue;

      if (ProjectileManager.isBlockedByWall(tipWx, tipWy, orb.wx, orb.wy, walls, 0.05)) continue;

      const score = cursorNear ? cursorDist * 0.45 : perp + dist * 0.1;
      if (score < bestScore) {
        bestScore = score;
        best = {
          id: orb.id,
          sx: pos.sx,
          sy: pos.sy - orb.zHeight,
          groundSy: pos.sy,
          zHeight: orb.zHeight,
        };
      }
    }

    return best;
  }

  dragStormOrb(
    orbId: number,
    side: HandSide,
    wizSx: number,
    wizSy: number,
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    dirFx: number,
    dirFy: number,
    dt: number,
    world: IsoWorld,
    walls: readonly StoneWall[],
    ownerId = "local",
  ): { sx: number; sy: number; groundSy: number; zHeight: number } | null {
    const orb = this.orbs.find((o) => o.id === orbId);
    if (!orb || orb.shrinking || orb.life >= orb.maxLife) return null;
    if (orb.grabbedByOwnerId !== null && orb.grabbedByOwnerId !== ownerId) return null;

    orb.grabbedBy = side;
    orb.grabbedByOwnerId = ownerId;
    orb.dragTouched = true;
    orb.isFlung = false;

    const maxReach = 155;
    let aimSx: number;
    let aimSy: number;
    if (hasMouseMoved) {
      const mDxF = mouseWorldSx - wizSx;
      const mDyF = (mouseWorldSy + orb.zHeight - wizSy) / ISO_SQUASH;
      const mDist = Math.hypot(mDxF, mDyF);
      if (mDist > maxReach && mDist > 1e-4) {
        const s = maxReach / mDist;
        aimSx = wizSx + mDxF * s;
        aimSy = wizSy + mDyF * s * ISO_SQUASH;
      } else {
        aimSx = mouseWorldSx;
        aimSy = mouseWorldSy + orb.zHeight;
      }
    } else {
      aimSx = wizSx + dirFx * 90;
      aimSy = wizSy + dirFy * 90 * ISO_SQUASH;
    }

    const edgeLim = world.half - 0.3;
    const rawTargetW = screenToWorld(aimSx, aimSy);
    const targetWx = Math.max(-edgeLim, Math.min(edgeLim, rawTargetW.wx));
    const targetWy = Math.max(-edgeLim, Math.min(edgeLim, rawTargetW.wy));
    const clampedTargetPos = worldToScreen(targetWx, targetWy);

    const curPos = worldToScreen(orb.wx, orb.wy);
    const dfx = clampedTargetPos.sx - curPos.sx;
    const dfy = (clampedTargetPos.sy - curPos.sy) / ISO_SQUASH;

    let pullFx = dfx * 14.5;
    let pullFy = dfy * 14.5;
    const pullSpd = Math.hypot(pullFx, pullFy);
    if (pullSpd > 460) {
      const s = 460 / pullSpd;
      pullFx *= s;
      pullFy *= s;
    }

    const delta = screenToWorld(pullFx * dt, pullFy * dt * ISO_SQUASH);
    let bestWallHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
      null;
    for (const w of walls) {
      const hit = w.raycast(orb.wx, orb.wy, delta.wx, delta.wy, 0.24);
      if (hit && hit.t < 1 && (!bestWallHit || hit.t < bestWallHit.t)) {
        bestWallHit = hit;
      }
    }

    if (bestWallHit) {
      orb.wx = bestWallHit.hitWx + bestWallHit.nx * 0.25;
      orb.wy = bestWallHit.hitWy + bestWallHit.ny * 0.25;
      const remWx = (1 - bestWallHit.t) * delta.wx;
      const remWy = (1 - bestWallHit.t) * delta.wy;
      const tx = -bestWallHit.ny;
      const ty = bestWallHit.nx;
      const projT = remWx * tx + remWy * ty;
      const slideWx = tx * projT;
      const slideWy = ty * projT;
      let slideFrac = 1;
      for (const w of walls) {
        const sHit = w.raycast(orb.wx, orb.wy, slideWx, slideWy, 0.24);
        if (sHit && sHit.t < slideFrac) {
          slideFrac = Math.max(0, sHit.t - 0.05);
        }
      }
      orb.wx += slideWx * slideFrac;
      orb.wy += slideWy * slideFrac;
    } else {
      orb.wx += delta.wx;
      orb.wy += delta.wy;
    }

    const boundLim = world.half - 0.25;
    orb.wx = Math.max(-boundLim, Math.min(boundLim, orb.wx));
    orb.wy = Math.max(-boundLim, Math.min(boundLim, orb.wy));

    const newPos = worldToScreen(orb.wx, orb.wy);
    const invDt = 1 / Math.max(dt, 1e-4);
    const instVfx = (newPos.sx - curPos.sx) * invDt;
    const instVfy = ((newPos.sy - curPos.sy) / ISO_SQUASH) * invDt;
    const alpha = 1 - Math.exp(-18 * dt);
    orb.dragVelFx += (instVfx - orb.dragVelFx) * alpha;
    orb.dragVelFy += (instVfy - orb.dragVelFy) * alpha;
    orb.vfx = instVfx;
    orb.vfy = instVfy;

    if (Math.hypot(newPos.sx - wizSx, (newPos.sy - wizSy) / ISO_SQUASH) > 185) {
      this.finishOrbRelease(orb, world);
      return null;
    }

    return {
      sx: newPos.sx,
      sy: newPos.sy - orb.zHeight,
      groundSy: newPos.sy,
      zHeight: orb.zHeight,
    };
  }

  releaseStormOrb(orbId: number, side: HandSide, world: IsoWorld, ownerId = "local"): boolean {
    const orb = this.orbs.find(
      (o) => o.id === orbId && o.grabbedBy === side && o.grabbedByOwnerId === ownerId,
    );
    if (!orb) return false;
    this.finishOrbRelease(orb, world);
    return true;
  }

  private finishOrbRelease(orb: StormOrb, world: IsoWorld): void {
    orb.grabbedBy = null;
    orb.grabbedByOwnerId = null;
    orb.dragTouched = false;

    const throwSpeed = Math.hypot(orb.dragVelFx, orb.dragVelFy);
    if (throwSpeed >= 75) {
      const finalSpeed = Math.min(340, Math.max(155, throwSpeed * 1.28));
      const ux = orb.dragVelFx / throwSpeed;
      const uy = orb.dragVelFy / throwSpeed;
      orb.ux = ux;
      orb.uy = uy;
      orb.vfx = ux * finalSpeed;
      orb.vfy = uy * finalSpeed;
      orb.isFlung = true;

      const pos = worldToScreen(orb.wx, orb.wy);
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + Math.random() * 0.4;
        const sp = 24 + Math.random() * 34;
        world.spawnDust(
          pos.sx + (Math.random() - 0.5) * 4,
          pos.sy - orb.zHeight + (Math.random() - 0.5) * 4,
          Math.cos(ang) * sp - orb.vfx * 0.14,
          Math.sin(ang) * sp * 0.6 - orb.vfy * 0.08,
          k % 2 === 0 ? "#ffffff" : "#9af2ff",
        );
      }
    } else if (throwSpeed > 15) {
      const ux = orb.dragVelFx / throwSpeed;
      const uy = orb.dragVelFy / throwSpeed;
      const driftSpeed = Math.max(orb.baseSpeed * 0.55, Math.min(orb.baseSpeed * 1.2, throwSpeed));
      orb.ux = ux;
      orb.uy = uy;
      orb.vfx = ux * driftSpeed;
      orb.vfy = uy * driftSpeed;
      orb.isFlung = false;
    } else {
      orb.vfx = orb.ux * orb.baseSpeed * 0.45;
      orb.vfy = orb.uy * orb.baseSpeed * 0.45;
      orb.isFlung = false;
    }

    orb.dragVelFx = 0;
    orb.dragVelFy = 0;
  }

  private launchArcanaCard(
    ownerId: string,
    path: Array<{ wx: number; wy: number }>,
    zHeight: number,
    damage: number,
    isHeavy: boolean,
    vfx: VfxManager,
  ): void {
    if (path.length === 0) return;
    const p0 = path[0];
    const p1 = path[Math.min(1, path.length - 1)];
    const dScr = worldToScreen(p1.wx - p0.wx, p1.wy - p0.wy);
    const fxLen = Math.hypot(dScr.sx, dScr.sy / ISO_SQUASH) || 1;
    const ux = dScr.sx / fxLen;
    const uy = dScr.sy / ISO_SQUASH / fxLen;
    const angle = Math.atan2(uy * ISO_SQUASH, ux);
    const pos = worldToScreen(p0.wx, p0.wy);
    const fx = vfx.spawnArcanaCard(pos.sx, pos.sy - zHeight, angle, pos.sy);

    this.cards.push({
      ownerId,
      wx: p0.wx,
      wy: p0.wy,
      path,
      segIndex: 1,
      speed: 265,
      ux,
      uy,
      zHeight,
      damage,
      isHeavy,
      life: 0,
      maxLife: 2.2,
      fx,
    });
  }

  spawnArcanaCard(
    path: Array<{ wx: number; wy: number }>,
    zHeight: number,
    chargeLevel: number,
    vfx: VfxManager,
    ownerId = "local",
  ): void {
    if (path.length === 0) return;
    const c = Math.max(0, Math.min(1, chargeLevel));
    const isCurved = path.length > 2;
    const isHeavy = c >= 0.55;
    const firstDmg = isCurved ? 22 : 16;

    this.launchArcanaCard(ownerId, path, zHeight, firstDmg, isHeavy, vfx);

    if (isHeavy) {
      for (let k = 1; k <= 2; k++) {
        this.delayedCards.push({
          ownerId,
          delay: k * 0.07,
          path,
          zHeight,
          damage: 14,
          isHeavy: false,
        });
      }
    }
  }

  spawnArcanaRing(
    side: HandSide,
    startWx: number,
    startWy: number,
    dirFx: number,
    dirFy: number,
    zHeight: number,
    chargeLevel: number,
    vfx: VfxManager,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const len = Math.hypot(dirFx, dirFy) || 1;
    const ux = dirFx / len;
    const uy = dirFy / len;

    const speed = (235 + c * 40) * 1.5;
    const radius = 4.6 + c * 1.6;
    const damage = Math.round(14 + c * 14);
    const maxBounces = 2 + Math.round(c * 3);
    const maxLife = 2.4 + c * 1.2;

    const pos = worldToScreen(startWx, startWy);
    const fx = vfx.spawnArcanaRing(pos.sx, pos.sy - zHeight, radius, pos.sy);
    fx.options.vx = ux * speed;
    fx.options.vy = uy * speed * ISO_SQUASH;

    this.rings.push({
      ownerId,
      ownerSide: side,
      wx: startWx,
      wy: startWy,
      vfx: ux * speed,
      vfy: uy * speed,
      speed,
      zHeight,
      radius,
      damage,
      bounces: 0,
      maxBounces,
      chargeLevel: c,
      lastHitDummy: null,
      dummyGraceTimer: 0,
      loopVolleyId: null,
      loopTargetBlade: null,
      loopDummyTimers: new Map<DamageableTarget, number>(),
      life: 0,
      maxLife,
      fx,
    });
  }

  hasLockedLoopRing(side: HandSide, ownerId = "local"): boolean {
    return this.rings.some(
      (r) => r.ownerId === ownerId && r.ownerSide === side && r.loopVolleyId !== null,
    );
  }

  hasPlantedBlades(side: HandSide, ownerId = "local"): boolean {
    return this.blades.some(
      (b) =>
        b.ownerId === ownerId &&
        b.ownerSide === side &&
        b.state !== "recall" &&
        b.state !== "orbit",
    );
  }

  spawnRecallBlade(
    side: HandSide,
    startWx: number,
    startWy: number,
    dirFx: number,
    dirFy: number,
    zHeight: number,
    chargeLevel: number,
    vfx: VfxManager,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const baseAngle = Math.atan2(dirFy, dirFx);
    const isFan = c >= 0.45;
    const angles = isFan ? [baseAngle - 0.25, baseAngle, baseAngle + 0.25] : [baseAngle];
    const volleyId = this.nextBladeVolleyId++;
    const speed = isFan ? 345 : 345;
    const maxDist = isFan ? 265 : 235 + c * 65;
    const outboundDamage = isFan ? 14 : 16;
    const recallDamage = isFan ? 22 : 26;

    const pos = worldToScreen(startWx, startWy);
    for (let idx = 0; idx < angles.length; idx++) {
      const ang = angles[idx];
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const screenAngle = Math.atan2(uy * ISO_SQUASH, ux);

      const orbited =
        this.blades.find(
          (b) => b.state === "orbit" && b.ownerId === ownerId && b.ownerSide === side,
        ) ?? this.blades.find((b) => b.state === "orbit" && b.ownerId === ownerId);

      if (orbited) {
        orbited.ownerSide = side;
        orbited.volleyId = volleyId;
        orbited.bladeIndex = idx;
        orbited.state = "fly";
        orbited.vfx = ux * speed;
        orbited.vfy = uy * speed;
        orbited.speed = speed;
        orbited.startZ = orbited.zHeight;
        orbited.embedNx = 0;
        orbited.embedNy = 0;
        orbited.wallGraceTimer = 0;
        orbited.chargeLevel = c;
        orbited.orbitPending = false;
        orbited.orbitTimer = 0;
        orbited.outboundDamage = outboundDamage;
        orbited.recallDamage = recallDamage;
        orbited.distTraveled = 0;
        orbited.maxDist = maxDist;
        orbited.plantedTimer = 7.5;
        orbited.hitDummies.clear();
        orbited.orbitDamageTimers.clear();
        orbited.fx.options.state = "fly";
        orbited.fx.options.embedAge = 0;
        orbited.fx.options.sideSign = ux >= 0 ? 1 : -1;
        orbited.fx.options.angle = screenAngle;
        continue;
      }

      const fx = vfx.spawnRecallBlade(pos.sx, pos.sy - zHeight, screenAngle, pos.sy);
      fx.options.embedAge = 0;
      fx.options.sideSign = ux >= 0 ? 1 : -1;
      this.blades.push({
        ownerId,
        ownerSide: side,
        volleyId,
        bladeIndex: idx,
        wx: startWx,
        wy: startWy,
        vfx: ux * speed,
        vfy: uy * speed,
        speed,
        zHeight,
        startZ: zHeight,
        state: "fly",
        embedNx: 0,
        embedNy: 0,
        wallGraceTimer: 0,
        chargeLevel: c,
        orbitPending: false,
        orbitAngle: 0,
        orbitRadius: 36,
        orbitTimer: 0,
        orbitDamageTimers: new Map<DamageableTarget, number>(),
        outboundDamage,
        recallDamage,
        distTraveled: 0,
        maxDist,
        plantedTimer: 7.5,
        hitDummies: new Set<DamageableTarget>(),
        fx,
      });
    }
  }

  recallBlades(side: HandSide, _vfx: VfxManager, ownerId = "local"): number {
    let count = 0;
    let recalledFullCharge = false;
    let allPlanted = true;
    for (const b of this.blades) {
      if (b.ownerId !== ownerId || b.ownerSide !== side || b.state === "recall" || b.state === "orbit") {
        continue;
      }
      if (b.state === "fly") {
        allPlanted = false;
      } else if (b.state === "planted_wall") {
        b.wx += b.embedNx * 0.18;
        b.wy += b.embedNy * 0.18;
        b.wallGraceTimer = 0.06;
      }
      if (b.chargeLevel >= 0.85) {
        recalledFullCharge = true;
      }
      b.state = "recall";
      b.speed = 460;
      b.hitDummies.clear();
      b.fx.options.state = "recall";
      count++;
    }

    const lastRecall = this.lastFullRecallByOwner.get(ownerId);
    if (recalledFullCharge && allPlanted) {
      if (
        lastRecall &&
        lastRecall.side !== side &&
        this.elapsedTime - lastRecall.time <= 0.35
      ) {
        for (const b of this.blades) {
          if (
            b.ownerId === ownerId &&
            b.chargeLevel >= 0.85 &&
            (b.state === "recall" || b.state === "orbit")
          ) {
            b.orbitPending = true;
          }
        }
        for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      if (this.tornadoes[i].ownerId === ownerId) {
        this.tornadoes[i].controlled = false;
      }
    }
    this.lastFullRecallByOwner.delete(ownerId);
      } else {
        this.lastFullRecallByOwner.set(ownerId, { side, time: this.elapsedTime });
      }
    } else if (recalledFullCharge && !allPlanted) {
      for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      if (this.tornadoes[i].ownerId === ownerId) {
        this.tornadoes[i].controlled = false;
      }
    }
    this.lastFullRecallByOwner.delete(ownerId);
    }

    return count;
  }

  spawnFireball(
    startWx: number,
    startWy: number,
    dirFx: number,
    dirFy: number,
    zHeight: number,
    chargeLevel: number,
    vfx: VfxManager,
    ownerId = "local",
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const len = Math.hypot(dirFx, dirFy) || 1;
    const ux = dirFx / len;
    const uy = dirFy / len;

    const radius = 2.2 + c * 3.3;
    const speed = 250 - c * 30;
    const power = 0.62 + c * 1.18;

    const pos = worldToScreen(startWx, startWy);
    const screenAngle = Math.atan2(uy * ISO_SQUASH, ux);

    if (c >= 0.85) {
      for (let i = this.fireballs.length - 1; i >= 0; i--) {
        const other = this.fireballs[i];
        if (other.ownerId !== ownerId || other.chargeLevel < 0.85 || other.life > 0.28) continue;
        if (other.ux * ux + other.uy * uy < 0.65) continue;

        this.fireballs.splice(i, 1);

        const midWx = (other.wx + startWx) * 0.5;
        const midWy = (other.wy + startWy) * 0.5;
        const midPos = worldToScreen(midWx, midWy);
        const otherPos = worldToScreen(other.wx, other.wy);

        const sumFx = other.ux + ux;
        const sumFy = other.uy + uy;
        const sumLen = Math.hypot(sumFx, sumFy) || 1;
        const mux = sumFx / sumLen;
        const muy = sumFy / sumLen;

        const dxF = otherPos.sx - midPos.sx;
        const dyF = (otherPos.sy - midPos.sy) / ISO_SQUASH;
        const rawDist = Math.hypot(dxF, dyF);
        const orbitAngle =
          rawDist > 1 ? Math.atan2(dyF, dxF) : Math.atan2(muy, mux) + Math.PI * 0.5;
        const initialR = Math.max(8, Math.min(18, rawDist));

        const fxB = vfx.spawnAttachedFx(
          isoFireball,
          {
            x: Math.round(pos.sx),
            y: Math.round(pos.sy - zHeight),
            angle: screenAngle,
            palette: PAL.fire,
            radius,
            light: 0.78 + c * 0.32,
          },
          "over",
          pos.sy,
        );
        const vortexFx = vfx.spawnFlameVortex(midPos.sx, midPos.sy - zHeight, 24, midPos.sy);
        const vortexSpeed = 168;

        this.twinFireballs.push({
          ownerId,
          wx: midWx,
          wy: midWy,
          vfx: mux * vortexSpeed,
          vfy: muy * vortexSpeed,
          ux: mux,
          uy: muy,
          zHeight,
          orbitAngle,
          orbitR: initialR,
          tickTimer: 0.08,
          life: 0,
          maxLife: 2.4,
          fxA: other.fx,
          fxB,
          vortexFx,
        });
        return;
      }
    }

    const fx = vfx.spawnAttachedFx(
      isoFireball,
      {
        x: Math.round(pos.sx),
        y: Math.round(pos.sy - zHeight),
        angle: screenAngle,
        palette: PAL.fire,
        radius,
        light: 0.78 + c * 0.32,
      },
      "over",
      pos.sy,
    );

    this.fireballs.push({
      ownerId,
      wx: startWx,
      wy: startWy,
      vfx: ux * speed,
      vfy: uy * speed,
      ux,
      uy,
      zHeight,
      power,
      chargeLevel: c,
      life: 0,
      maxLife: 2.3,
      fx,
    });
  }

  update(
    dt: number,
    world: IsoWorld,
    vfx: VfxManager,
    smoke: SmokeManager,
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    onImpact: (shakeMag: number, chargeLevel: number) => void,
    casterPositions?: ReadonlyMap<string, { wx: number; wy: number; sx: number; sy: number }>,
  ): void {
    this.elapsedTime += dt;
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.life += dt;

      const prevWx = fb.wx;
      const prevWy = fb.wy;
      const delta = screenToWorld(fb.vfx * dt, fb.vfy * dt * ISO_SQUASH);
      fb.wx += delta.wx;
      fb.wy += delta.wy;

      // Check solid wall intersection first along the step ray
      let hitWall = false;
      const wallExpand = 0.16 + fb.chargeLevel * 0.12;
      let earliestT = 2;
      let wallHitWx = fb.wx;
      let wallHitWy = fb.wy;
      let wallNx = 0;
      let wallNy = 0;
      for (const w of walls) {
        const hit = w.raycast(prevWx, prevWy, fb.wx - prevWx, fb.wy - prevWy, wallExpand);
        if (hit && hit.t < earliestT) {
          earliestT = hit.t;
          wallHitWx = hit.hitWx;
          wallHitWy = hit.hitWy;
          wallNx = hit.nx;
          wallNy = hit.ny;
          hitWall = true;
        }
      }
      if (hitWall) {
        fb.wx = wallHitWx + wallNx * 0.16;
        fb.wy = wallHitWy + wallNy * 0.16;
      }

      const pos = worldToScreen(fb.wx, fb.wy);
      fb.fx.options.x = Math.round(pos.sx);
      fb.fx.options.y = Math.round(pos.sy - fb.zHeight);
      vfx.setSortY(fb.fx, pos.sy);

      let hitDummy: DamageableTarget | null = null;
      if (!hitWall) {
        const hitRadiusExtra = 0.34 + fb.chargeLevel * 0.24;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(fb.ownerId, d)) continue;
          if (Math.hypot(fb.wx - d.wx, fb.wy - d.wy) <= d.radius + hitRadiusExtra) {
            hitDummy = d;
            break;
          }
        }
      }

      let hitMiasma = false;
      if (!hitWall) {
        hitMiasma = this.igniteMiasmaAt(
          fb.wx,
          fb.wy,
          0.25,
          fb.ownerId,
          world,
          vfx,
          smoke,
          dummies,
          walls,
          onImpact,
        );
      }

      const hitEdge =
        Math.abs(fb.wx) >= world.half - 0.1 || Math.abs(fb.wy) >= world.half - 0.1;

      if (hitDummy || hitMiasma || hitWall || hitEdge || fb.life >= fb.maxLife) {
        vfx.removeFx(fb.fx);

        const clampLim = world.half - 0.55;
        const smokeWx = Math.max(-clampLim, Math.min(clampLim, fb.wx));
        const smokeWy = Math.max(-clampLim, Math.min(clampLim, fb.wy));
        const smokePos = worldToScreen(smokeWx, smokeWy);

        vfx.spawnFireImpact(
          pos.sx,
          pos.sy,
          0.8 + fb.chargeLevel * 0.35,
          pos.sy,
          fb.power,
          fb.zHeight,
          walls,
        );

        if (fb.chargeLevel >= 0.45) {
          smoke.applyBlast(smokePos.sx, smokePos.sy, 48 * fb.power, 320 * fb.power, walls);
          vfx.spawnGroundFire(smokePos.sx, smokePos.sy, fb.power, smokePos.sy, walls);
        }

        smoke.spawnImpactSmoke(smokePos.sx, smokePos.sy, fb.power, walls);

        if (hitDummy) {
          const isHeavy = fb.chargeLevel >= 0.45;
          const damage = Math.round(14 + fb.chargeLevel * 44);
          hitDummy.takeDamage(damage, fb.ux, fb.uy, isHeavy);
          hitDummy.applyBurn(3.0, isHeavy ? 6 : 4);
        }

        const shakeMag =
          fb.chargeLevel >= 0.45
            ? 2.6 + fb.chargeLevel * 4.0
            : hitDummy
              ? 1.3 + fb.chargeLevel * 1.8
              : 0.9 + fb.chargeLevel * 1.6;
        const charge = fb.chargeLevel;
        this.fireballs.splice(i, 1);
        onImpact(shakeMag, charge);
      }
    }

    // 1b) Update Orbiting Twin Fireballs & Swirling Flame Vortex
    for (let i = this.twinFireballs.length - 1; i >= 0; i--) {
      const v = this.twinFireballs[i];
      v.life += dt;
      v.orbitAngle += 11.5 * dt;
      v.orbitR += (17 - v.orbitR) * Math.min(1, 10 * dt);

      const prevWx = v.wx;
      const prevWy = v.wy;
      const delta = screenToWorld(v.vfx * dt, v.vfy * dt * ISO_SQUASH);
      v.wx += delta.wx;
      v.wy += delta.wy;

      let hitWall = false;
      let earliestT = 2;
      let wallHitWx = v.wx;
      let wallHitWy = v.wy;
      let wallNx = 0;
      let wallNy = 0;
      for (const w of walls) {
        const hit = w.raycast(prevWx, prevWy, v.wx - prevWx, v.wy - prevWy, 0.28);
        if (hit && hit.t < earliestT) {
          earliestT = hit.t;
          wallHitWx = hit.hitWx;
          wallHitWy = hit.hitWy;
          wallNx = hit.nx;
          wallNy = hit.ny;
          hitWall = true;
        }
      }
      if (hitWall) {
        v.wx = wallHitWx + wallNx * 0.18;
        v.wy = wallHitWy + wallNy * 0.18;
      }

      const hitEdge = Math.abs(v.wx) >= world.half - 0.18 || Math.abs(v.wy) >= world.half - 0.18;
      const cPos = worldToScreen(v.wx, v.wy);
      const ox = Math.cos(v.orbitAngle) * v.orbitR;
      const oy = Math.sin(v.orbitAngle) * v.orbitR;
      const aSx = cPos.sx + ox;
      const aSy = cPos.sy + oy * ISO_SQUASH;
      const bSx = cPos.sx - ox;
      const bSy = cPos.sy - oy * ISO_SQUASH;

      const tanAx = v.vfx - Math.sin(v.orbitAngle) * v.orbitR * 11.5;
      const tanAy = (v.vfy + Math.cos(v.orbitAngle) * v.orbitR * 11.5) * ISO_SQUASH;
      const tanBx = v.vfx + Math.sin(v.orbitAngle) * v.orbitR * 11.5;
      const tanBy = (v.vfy - Math.cos(v.orbitAngle) * v.orbitR * 11.5) * ISO_SQUASH;

      v.vortexFx.options.x = Math.round(cPos.sx);
      v.vortexFx.options.y = Math.round(cPos.sy - v.zHeight);
      v.vortexFx.options.orbitAngle = v.orbitAngle;
      vfx.setSortY(v.vortexFx, cPos.sy);

      v.fxA.options.x = Math.round(aSx);
      v.fxA.options.y = Math.round(aSy - v.zHeight);
      v.fxA.options.angle = Math.atan2(tanAy, tanAx);
      vfx.setSortY(v.fxA, aSy + 0.5);

      v.fxB.options.x = Math.round(bSx);
      v.fxB.options.y = Math.round(bSy - v.zHeight);
      v.fxB.options.angle = Math.atan2(tanBy, tanBx);
      vfx.setSortY(v.fxB, bSy + 0.5);

      let hitDummy: DamageableTarget | null = null;
      if (!hitWall) {
        for (const d of dummies) {
          if (!ProjectileManager.canHit(v.ownerId, d)) continue;
          if (
            Math.hypot(v.wx - d.wx, v.wy - d.wy) <= d.radius + 0.62 &&
            !ProjectileManager.isBlockedByWall(v.wx, v.wy, d.wx, d.wy, walls, 0.05)
          ) {
            hitDummy = d;
            break;
          }
        }
      }

      if (!hitWall) {
        this.igniteMiasmaAt(
          v.wx,
          v.wy,
          0.55,
          v.ownerId,
          world,
          vfx,
          smoke,
          dummies,
          walls,
          onImpact,
        );
      }

      v.tickTimer -= dt;
      if (!hitWall && !hitEdge && !hitDummy && v.tickTimer <= 0) {
        v.tickTimer = 0.16;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(v.ownerId, d)) continue;
          if (
            Math.hypot(v.wx - d.wx, v.wy - d.wy) <= 2.05 + d.radius &&
            !ProjectileManager.isBlockedByWall(v.wx, v.wy, d.wx, d.wy, walls, 0.05)
          ) {
            const dPos = worldToScreen(d.wx, d.wy);
            const dfx = dPos.sx - cPos.sx;
            const dfy = (dPos.sy - cPos.sy) / ISO_SQUASH;
            const swx = dfx * 0.45 - dfy * 0.85 + v.ux * 18;
            const swy = dfy * 0.45 + dfx * 0.85 + v.uy * 18;
            const swLen = Math.hypot(swx, swy) || 1;
            d.takeDamage(18, swx / swLen, swy / swLen, true, "fire");
            d.applyBurn(3.5, 7);
          }
        }
        world.spawnDust(
          aSx,
          aSy - v.zHeight,
          -tanAx * 0.12 + (Math.random() - 0.5) * 20,
          -tanAy * 0.12 - 12,
          "#ffd24a",
        );
        world.spawnDust(
          bSx,
          bSy - v.zHeight,
          -tanBx * 0.12 + (Math.random() - 0.5) * 20,
          -tanBy * 0.12 - 12,
          "#ff8e22",
        );
      }

      if (hitDummy || hitWall || hitEdge || v.life >= v.maxLife) {
        vfx.removeFx(v.fxA);
        vfx.removeFx(v.fxB);
        vfx.removeFx(v.vortexFx);

        const clampLim = world.half - 0.55;
        const smokeWx = Math.max(-clampLim, Math.min(clampLim, v.wx));
        const smokeWy = Math.max(-clampLim, Math.min(clampLim, v.wy));
        const smokePos = worldToScreen(smokeWx, smokeWy);

        vfx.spawnFireImpact(cPos.sx, cPos.sy, 1.15, cPos.sy, 1.9, v.zHeight, walls);
        vfx.spawnGroundFire(smokePos.sx, smokePos.sy, 1.85, smokePos.sy, walls);
        for (let k = 0; k < 4; k++) {
          const ang = k * Math.PI * 0.5 + 0.4;
          const offSx = smokePos.sx + Math.cos(ang) * 24;
          const offSy = smokePos.sy + Math.sin(ang) * 24 * ISO_SQUASH;
          const offW = screenToWorld(offSx, offSy);
          let gx = Math.max(-clampLim, Math.min(clampLim, offW.wx));
          let gy = Math.max(-clampLim, Math.min(clampLim, offW.wy));
          for (const w of walls) {
            const hit = w.raycast(smokeWx, smokeWy, gx - smokeWx, gy - smokeWy, 0.14);
            if (hit && hit.t < 1) {
              gx = hit.hitWx + hit.nx * 0.16;
              gy = hit.hitWy + hit.ny * 0.16;
            }
          }
          const gPos = worldToScreen(gx, gy);
          vfx.spawnGroundFire(gPos.sx, gPos.sy, 1.3, gPos.sy, walls);
        }
        smoke.applyBlast(smokePos.sx, smokePos.sy, 78, 460, walls);
        smoke.spawnImpactSmoke(smokePos.sx, smokePos.sy, 1.85, walls);

        for (const d of dummies) {
          if (!ProjectileManager.canHit(v.ownerId, d)) continue;
          if (
            Math.hypot(v.wx - d.wx, v.wy - d.wy) <= 2.1 + d.radius &&
            !ProjectileManager.isBlockedByWall(v.wx, v.wy, d.wx, d.wy, walls, 0.05)
          ) {
            const dPos = worldToScreen(d.wx, d.wy);
            const dfx = dPos.sx - cPos.sx;
            const dfy = (dPos.sy - cPos.sy) / ISO_SQUASH;
            const dLen = Math.hypot(dfx, dfy) || 1;
            d.takeDamage(75, dfx / dLen, dfy / dLen, true, "fire");
            d.applyBurn(4.0, 8);
          }
        }

        this.twinFireballs.splice(i, 1);
        onImpact(7.0, 1.0);
      }
    }

    // 2) Update parabolic 3D Molten Lob spheres & sub-droplets
    const clampLim = world.half - 0.55;
    for (let i = this.lobs.length - 1; i >= 0; i--) {
      const lob = this.lobs[i];
      const prevWx = lob.wx;
      const prevWy = lob.wy;

      lob.wx += lob.vwx * dt;
      lob.wy += lob.vwy * dt;
      lob.vz -= lob.gravity * dt;
      lob.z += lob.vz * dt;

      let hitWall = false;
      // Only collide horizontally with walls while below WALL_HEIGHT; higher arcs sail over!
      if (lob.z < WALL_HEIGHT) {
        let bestWallHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
          null;
        for (const w of walls) {
          const hit = w.raycast(prevWx, prevWy, lob.wx - prevWx, lob.wy - prevWy, 0.12);
          if (hit && (!bestWallHit || hit.t < bestWallHit.t)) {
            bestWallHit = hit;
          }
        }
        if (bestWallHit && bestWallHit.t < 1) {
          lob.wx = bestWallHit.hitWx + bestWallHit.nx * 0.16;
          lob.wy = bestWallHit.hitWy + bestWallHit.ny * 0.16;
          if (lob.isSubDroplet) {
            const dot = lob.vwx * bestWallHit.nx + lob.vwy * bestWallHit.ny;
            if (dot < 0) {
              lob.vwx = (lob.vwx - 1.55 * dot * bestWallHit.nx) * 0.75;
              lob.vwy = (lob.vwy - 1.55 * dot * bestWallHit.ny) * 0.75;
            }
          } else {
            hitWall = true;
          }
        }
      }

      lob.wx = Math.max(-clampLim, Math.min(clampLim, lob.wx));
      lob.wy = Math.max(-clampLim, Math.min(clampLim, lob.wy));

      const pos = worldToScreen(lob.wx, lob.wy);
      const velScreen = worldToScreen(lob.vwx, lob.vwy);
      lob.fx.options.x = Math.round(pos.sx);
      lob.fx.options.y = Math.round(pos.sy - Math.max(0, lob.z));
      lob.fx.options.vx = velScreen.sx;
      lob.fx.options.vy = velScreen.sy - lob.vz;
      vfx.setSortY(lob.fx, lob.z >= WALL_HEIGHT ? pos.sy + 32 : pos.sy);

      let directDummyHit = false;
      if (!lob.isSubDroplet && !hitWall && lob.vz < 0 && lob.z <= 24) {
        for (const d of dummies) {
          if (!ProjectileManager.canHit(lob.ownerId, d)) continue;
          if (
            Math.hypot(lob.wx - d.wx, lob.wy - d.wy) <= d.radius + 0.35 &&
            !ProjectileManager.isBlockedByWall(lob.wx, lob.wy, d.wx, d.wy, walls, 0.05)
          ) {
            directDummyHit = true;
            break;
          }
        }
      }

      if (!hitWall && (lob.z <= 22 || lob.z <= 0 || directDummyHit)) {
        this.igniteMiasmaAt(
          lob.wx,
          lob.wy,
          0.35,
          lob.ownerId,
          world,
          vfx,
          smoke,
          dummies,
          walls,
          onImpact,
        );
      }

      if (lob.z <= 0 || hitWall || directDummyHit) {
        vfx.removeFx(lob.fx);
        const landPos = worldToScreen(lob.wx, lob.wy);
        const poolDur = lob.isSubDroplet ? 2.4 : 3.2 + lob.chargeLevel * 1.6;
        const poolPwr = lob.isSubDroplet ? 0.58 : 0.92 + lob.chargeLevel * 0.45;
        const splashR = lob.isSubDroplet ? 0.65 : 0.95 + lob.chargeLevel * 0.55;

        vfx.spawnMoltenPool(landPos.sx, landPos.sy, poolPwr, landPos.sy, walls, poolDur);
        vfx.spawnMoltenSplash(
          landPos.sx,
          landPos.sy,
          lob.isSubDroplet ? 0.58 : 0.85 + lob.chargeLevel * 0.38,
          landPos.sy,
          walls,
        );
        smoke.spawnImpactSmoke(
          landPos.sx,
          landPos.sy,
          lob.isSubDroplet ? 0.45 : 0.58 + lob.chargeLevel * 0.22,
          walls,
        );

        const impactDmg = Math.round(
          lob.isSubDroplet ? 6 : 14 + lob.chargeLevel * 22,
        );
        const isHeavy = !lob.isSubDroplet && lob.chargeLevel >= 0.45;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(lob.ownerId, d)) continue;
          const dx = d.wx - lob.wx;
          const dy = d.wy - lob.wy;
          const dist = Math.hypot(dx, dy);
          if (
            dist <= d.radius + splashR &&
            !ProjectileManager.isBlockedByWall(lob.wx, lob.wy, d.wx, d.wy, walls, 0.05)
          ) {
            const dPos = worldToScreen(d.wx, d.wy);
            const lPos = worldToScreen(lob.wx, lob.wy);
            const dfx = dPos.sx - lPos.sx;
            const dfy = (dPos.sy - lPos.sy) / ISO_SQUASH;
            const dLen = Math.hypot(dfx, dfy) || 1;
            d.takeDamage(impactDmg, dfx / dLen, dfy / dLen, isHeavy, "fire");
            d.applyBurn(lob.isSubDroplet ? 1.8 : 2.8, isHeavy ? 6 : 4);
          }
        }

        this.lavaPools.push({
          ownerId: lob.ownerId,
          wx: lob.wx,
          wy: lob.wy,
          radiusW: lob.isSubDroplet ? 0.55 : 0.85 + lob.chargeLevel * 0.45,
          life: 0,
          maxLife: poolDur,
          tickTimer: 0.42,
          tickDamage: lob.isSubDroplet ? 3 : lob.chargeLevel >= 0.45 ? 6 : 4,
        });

        // Charged Molten Lob scatters secondary molten magma droplets around impact
        if (!lob.isSubDroplet && lob.chargeLevel >= 0.45) {
          const dropCount = lob.chargeLevel >= 0.85 ? 4 : 3;
          const baseAng = Math.random() * Math.PI * 2;
          for (let k = 0; k < dropCount; k++) {
            const ang = baseAng + (k / dropCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            const rad = 0.95 + Math.random() * 0.85;
            const tx = Math.max(-clampLim, Math.min(clampLim, lob.wx + Math.cos(ang) * rad));
            const ty = Math.max(-clampLim, Math.min(clampLim, lob.wy + Math.sin(ang) * rad));
            this.spawnMoltenLob(lob.wx, lob.wy, tx, ty, 5, 0.25, vfx, true, lob.ownerId);
          }
        }

        const shakeMag = lob.isSubDroplet
          ? 0.45
          : 1.5 + lob.chargeLevel * 2.2;
        const charge = lob.isSubDroplet ? 0 : lob.chargeLevel * 0.55;
        this.lobs.splice(i, 1);
        onImpact(shakeMag, charge);
      }
    }

    // 3) Tick molten lava pools sitting on the floor
    for (let i = this.lavaPools.length - 1; i >= 0; i--) {
      const pool = this.lavaPools[i];
      pool.life += dt;
      if (pool.life >= pool.maxLife) {
        this.lavaPools.splice(i, 1);
        continue;
      }

      pool.tickTimer -= dt;
      if (pool.tickTimer <= 0) {
        pool.tickTimer = 0.45;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(pool.ownerId, d)) continue;
          if (
            Math.hypot(d.wx - pool.wx, d.wy - pool.wy) <= pool.radiusW + d.radius * 0.5 &&
            !ProjectileManager.isBlockedByWall(pool.wx, pool.wy, d.wx, d.wy, walls, 0.05)
          ) {
            d.takeDamage(pool.tickDamage, 0, 0, false, "burn");
            d.applyBurn(1.8, 4);
          }
        }
      }
    }

    // 3b) Update parabolic Acid Flasks & shattering splash
    for (let i = this.acidFlasks.length - 1; i >= 0; i--) {
      const flask = this.acidFlasks[i];
      const prevWx = flask.wx;
      const prevWy = flask.wy;

      flask.wx += flask.vwx * dt;
      flask.wy += flask.vwy * dt;
      flask.vz -= flask.gravity * dt;
      flask.z += flask.vz * dt;

      let hitWall = false;
      if (flask.z < WALL_HEIGHT) {
        let bestWallHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
          null;
        for (const w of walls) {
          const hit = w.raycast(prevWx, prevWy, flask.wx - prevWx, flask.wy - prevWy, 0.12);
          if (hit && (!bestWallHit || hit.t < bestWallHit.t)) {
            bestWallHit = hit;
          }
        }
        if (bestWallHit && bestWallHit.t < 1) {
          flask.wx = bestWallHit.hitWx + bestWallHit.nx * 0.16;
          flask.wy = bestWallHit.hitWy + bestWallHit.ny * 0.16;
          if (flask.isSubDroplet) {
            const dot = flask.vwx * bestWallHit.nx + flask.vwy * bestWallHit.ny;
            if (dot < 0) {
              flask.vwx = (flask.vwx - 1.55 * dot * bestWallHit.nx) * 0.75;
              flask.vwy = (flask.vwy - 1.55 * dot * bestWallHit.ny) * 0.75;
            }
          } else {
            hitWall = true;
          }
        }
      }

      flask.wx = Math.max(-clampLim, Math.min(clampLim, flask.wx));
      flask.wy = Math.max(-clampLim, Math.min(clampLim, flask.wy));

      const pos = worldToScreen(flask.wx, flask.wy);
      const velScreen = worldToScreen(flask.vwx, flask.vwy);
      flask.fx.options.x = Math.round(pos.sx);
      flask.fx.options.y = Math.round(pos.sy - Math.max(0, flask.z));
      flask.fx.options.vx = velScreen.sx;
      flask.fx.options.vy = velScreen.sy - flask.vz;
      vfx.setSortY(flask.fx, flask.z >= WALL_HEIGHT ? pos.sy + 32 : pos.sy);

      let directDummyHit = false;
      if (!flask.isSubDroplet && !hitWall && flask.vz < 0 && flask.z <= 24) {
        for (const d of dummies) {
          if (!ProjectileManager.canHit(flask.ownerId, d)) continue;
          if (
            Math.hypot(flask.wx - d.wx, flask.wy - d.wy) <= d.radius + 0.35 &&
            !ProjectileManager.isBlockedByWall(flask.wx, flask.wy, d.wx, d.wy, walls, 0.05)
          ) {
            directDummyHit = true;
            break;
          }
        }
      }

      if (flask.z <= 0 || hitWall || directDummyHit) {
        vfx.removeFx(flask.fx);
        const landPos = worldToScreen(flask.wx, flask.wy);

        if (flask.kind === "miasma") {
          const cloudDur = 5.5 + flask.chargeLevel * 2.0;
          const cloudRadiusW = 1.65 + flask.chargeLevel * 0.75;
          const cloudRadiusPx = cloudRadiusW * 22.6;

          vfx.spawnAcidSplash(
            landPos.sx,
            landPos.sy,
            0.72 + flask.chargeLevel * 0.25,
            landPos.sy,
            walls,
          );
          const miasmaFx = vfx.spawnMiasmaCloud(
            landPos.sx,
            landPos.sy,
            cloudRadiusPx,
            cloudDur,
            landPos.sy + 1,
            walls,
          );

          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2 + Math.random() * 0.5;
            const sp = 14 + Math.random() * 24;
            world.spawnDust(
              landPos.sx + (Math.random() - 0.5) * 6,
              landPos.sy - 3,
              Math.cos(ang) * sp,
              Math.sin(ang) * sp * 0.5 - 12 - Math.random() * 14,
              k % 3 === 0 ? "#b8ffe6" : k % 2 === 0 ? "#3ef2b0" : "#188f64",
            );
          }

          const shatterDmg = Math.round(8 + flask.chargeLevel * 10);
          const isHeavy = flask.chargeLevel >= 0.45;
          for (const d of dummies) {
            if (!ProjectileManager.canHit(flask.ownerId, d)) continue;
            if (
              Math.hypot(d.wx - flask.wx, d.wy - flask.wy) <= d.radius + 0.95 &&
              !ProjectileManager.isBlockedByWall(flask.wx, flask.wy, d.wx, d.wy, walls, 0.05)
            ) {
              const dPos = worldToScreen(d.wx, d.wy);
              const dfx = dPos.sx - landPos.sx;
              const dfy = (dPos.sy - landPos.sy) / ISO_SQUASH;
              const dLen = Math.hypot(dfx, dfy) || 1;
              d.takeDamage(shatterDmg, dfx / dLen, dfy / dLen, isHeavy, "poison");
            }
          }

          this.miasmaZones.push({
            ownerId: flask.ownerId,
            wx: flask.wx,
            wy: flask.wy,
            radiusW: cloudRadiusW,
            life: 0,
            maxLife: cloudDur,
            tickTimer: 0.32,
            tickDamage: flask.chargeLevel >= 0.55 ? 8 : 5,
            ignited: false,
            igniteTimer: 0,
            igniteDuration: 0.07,
            igniterOwnerId: flask.ownerId,
            smoking: false,
            smokeTimer: 0,
            smokeDuration: 1.45,
            dispersing: false,
            suckTargetId: null,
            suckTimer: 0,
            suckDuration: 0.32,
            fx: miasmaFx,
          });

          const shakeMag = 1.0 + flask.chargeLevel * 1.1;
          const charge = flask.chargeLevel * 0.35;
          this.acidFlasks.splice(i, 1);
          onImpact(shakeMag, charge);
          continue;
        }

        const poolDur = flask.isPourSpill
          ? 5.5
          : flask.isSubDroplet
            ? 2.6
            : 4.0 + flask.chargeLevel * 1.8;
        const splashR = flask.isPourSpill
          ? 0.78
          : flask.isSubDroplet
            ? 0.7
            : 1.05 + flask.chargeLevel * 0.55;

        vfx.spawnAcidSplash(
          landPos.sx,
          landPos.sy,
          flask.isSubDroplet ? 0.52 : 0.88 + flask.chargeLevel * 0.35,
          landPos.sy,
          walls,
        );
        if (!flask.isPourSpill) {
          smoke.spawnImpactSmoke(
            landPos.sx,
            landPos.sy,
            flask.isSubDroplet ? 0.35 : 0.48 + flask.chargeLevel * 0.18,
            walls,
          );
        }

        const dustCount = flask.isSubDroplet ? 4 : 9;
        for (let k = 0; k < dustCount; k++) {
          const ang = (k / dustCount) * Math.PI * 2 + Math.random() * 0.5;
          const sp = 14 + Math.random() * 24;
          world.spawnDust(
            landPos.sx + (Math.random() - 0.5) * 6,
            landPos.sy - 3,
            Math.cos(ang) * sp,
            Math.sin(ang) * sp * 0.5 - 12 - Math.random() * 14,
            k % 3 === 0 ? "#d8ff88" : k % 2 === 0 ? "#5cff4a" : "#229c3a",
          );
        }

        const impactDmg = Math.round(flask.isSubDroplet ? 5 : 12 + flask.chargeLevel * 18);
        const isHeavy = !flask.isSubDroplet && flask.chargeLevel >= 0.45;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(flask.ownerId, d)) continue;
          const dist = Math.hypot(d.wx - flask.wx, d.wy - flask.wy);
          if (
            dist <= d.radius + splashR &&
            !ProjectileManager.isBlockedByWall(flask.wx, flask.wy, d.wx, d.wy, walls, 0.05)
          ) {
            const dPos = worldToScreen(d.wx, d.wy);
            const lPos = worldToScreen(flask.wx, flask.wy);
            const dfx = dPos.sx - lPos.sx;
            const dfy = (dPos.sy - lPos.sy) / ISO_SQUASH;
            const dLen = Math.hypot(dfx, dfy) || 1;
            d.takeDamage(impactDmg, dfx / dLen, dfy / dLen, isHeavy, "poison");
          }
        }

        this.addOrMergeAcidPool(
          {
            ownerId: flask.ownerId,
            wx: flask.wx,
            wy: flask.wy,
            radiusW: flask.isPourSpill
              ? 0.78
              : flask.isSubDroplet
                ? 0.58
                : 0.92 + flask.chargeLevel * 0.48,
            maxLife: poolDur,
            tickTimer: 0.34,
            tickDamage: flask.isPourSpill ? 6 : flask.isSubDroplet ? 4 : flask.chargeLevel >= 0.55 ? 8 : 5,
            slowFactor: flask.isPourSpill ? 0.48 : undefined,
          },
          walls,
        );

        if (!flask.isSubDroplet && flask.chargeLevel >= 0.55) {
          const dropCount = flask.chargeLevel >= 0.85 ? 3 : 2;
          const baseAng = Math.random() * Math.PI * 2;
          for (let k = 0; k < dropCount; k++) {
            const ang = baseAng + (k / dropCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            const rad = 0.9 + Math.random() * 0.75;
            const tx = Math.max(-clampLim, Math.min(clampLim, flask.wx + Math.cos(ang) * rad));
            const ty = Math.max(-clampLim, Math.min(clampLim, flask.wy + Math.sin(ang) * rad));
            this.spawnAcidFlask(flask.wx, flask.wy, tx, ty, 5, 0.2, vfx, true, flask.ownerId);
          }
        }

        const shakeMag = flask.isSubDroplet ? 0.35 : 1.15 + flask.chargeLevel * 1.4;
        const charge = flask.isSubDroplet ? 0 : flask.chargeLevel * 0.4;
        this.acidFlasks.splice(i, 1);
        onImpact(shakeMag, charge);
      }
    }

    // 3c) Tick bubbling Acid Pools sitting on the floor
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const pool = this.acidPools[i];
      pool.life += dt;
      if (pool.life >= pool.maxLife) {
        this.acidPools.splice(i, 1);
        continue;
      }

      if (Math.random() < dt * 7) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * pool.radiusW * 0.65;
        const fPos = worldToScreen(pool.wx + Math.cos(a) * r, pool.wy + Math.sin(a) * r);
        world.spawnDust(
          fPos.sx,
          fPos.sy - 2,
          (Math.random() - 0.5) * 8,
          -14 - Math.random() * 14,
          Math.random() < 0.4 ? "#ccff78" : "#44db48",
        );
      }

      if (pool.slowFactor !== undefined) {
        for (const d of dummies) {
          if (!ProjectileManager.canHit(pool.ownerId, d)) continue;
          if (
            Math.hypot(d.wx - pool.wx, d.wy - pool.wy) <= pool.radiusW + d.radius * 0.5 &&
            !ProjectileManager.isBlockedByWall(pool.wx, pool.wy, d.wx, d.wy, walls, 0.05)
          ) {
            d.applySlow?.(0.42, pool.slowFactor);
          }
        }
      }

      pool.tickTimer -= dt;
      if (pool.tickTimer <= 0) {
        pool.tickTimer = 0.38;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(pool.ownerId, d)) continue;
          if (
            Math.hypot(d.wx - pool.wx, d.wy - pool.wy) <= pool.radiusW + d.radius * 0.5 &&
            !ProjectileManager.isBlockedByWall(pool.wx, pool.wy, d.wx, d.wy, walls, 0.05)
          ) {
            d.takeDamage(pool.tickDamage, 0, 0, false, "poison");
          }
        }
      }
    }

    // 3d) Tick lingering Miasma Gas Clouds (swelling ignition -> smoke, wind dispersion, or tornado suction)
    for (let i = this.miasmaZones.length - 1; i >= 0; i--) {
      const zone = this.miasmaZones[i];
      if (zone.suckTargetId !== null) {
        const host = this.tornadoes.find(
          (item) => item.id === zone.suckTargetId && item.ownerId === zone.ownerId,
        );
        if (!host) {
          vfx.removeFx(zone.fx);
          this.miasmaZones.splice(i, 1);
          continue;
        }
        zone.suckTimer += dt;
        const sf = Math.min(1, zone.suckTimer / zone.suckDuration);
        const pullK = Math.min(1, 11 * dt);
        const dx = host.wx - zone.wx;
        const dy = host.wy - zone.wy;
        zone.wx += (dx - dy * 0.35) * pullK;
        zone.wy += (dy + dx * 0.35) * pullK;
        const zPos = worldToScreen(zone.wx, zone.wy);
        zone.fx.options.x = Math.round(zPos.sx);
        zone.fx.options.y = Math.round(zPos.sy);
        zone.fx.options.suckFrac = sf;
        vfx.setSortY(zone.fx, zPos.sy + 1);
        if (sf >= 1 || Math.hypot(host.wx - zone.wx, host.wy - zone.wy) <= 0.24) {
          const remLife = Math.max(0.25, zone.maxLife - zone.life);
          host.absorbedGases.push({ remainingLife: remLife, tickDamage: zone.tickDamage });
          vfx.removeFx(zone.fx);
          this.miasmaZones.splice(i, 1);
        }
        continue;
      }
      if (zone.dispersing) {
        zone.smokeTimer += dt;
        const df = Math.min(1, zone.smokeTimer / zone.smokeDuration);
        zone.fx.options.dispersing = true;
        zone.fx.options.disperseFrac = df;
        if (zone.smokeTimer >= zone.smokeDuration) {
          vfx.removeFx(zone.fx);
          this.miasmaZones.splice(i, 1);
        }
        continue;
      }
      if (zone.smoking) {
        zone.smokeTimer += dt;
        const sf = Math.min(1, zone.smokeTimer / zone.smokeDuration);
        zone.fx.options.smoking = true;
        zone.fx.options.smokeFrac = sf;
        if (zone.smokeTimer >= zone.smokeDuration) {
          vfx.removeFx(zone.fx);
          this.miasmaZones.splice(i, 1);
        }
        continue;
      }
      if (zone.ignited) {
        zone.igniteTimer += dt;
        const frac = Math.min(1, zone.igniteTimer / zone.igniteDuration);
        zone.fx.options.ignited = true;
        zone.fx.options.igniteFrac = frac;
        if (Math.random() < dt * 30) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * zone.radiusW * (0.7 + frac * 0.4);
          const fPos = worldToScreen(zone.wx + Math.cos(a) * r, zone.wy + Math.sin(a) * r);
          world.spawnDust(
            fPos.sx,
            fPos.sy - 5 - Math.random() * 12,
            Math.cos(a) * 18,
            -18 - Math.random() * 20,
            Math.random() < 0.35 ? "#ffffff" : Math.random() < 0.65 ? "#ffcf52" : "#ff6820",
          );
        }
        if (zone.igniteTimer >= zone.igniteDuration) {
          this.detonateMiasmaZone(i, zone.igniterOwnerId, world, vfx, smoke, dummies, walls, onImpact);
        }
        continue;
      }

      zone.life += dt;
      if (zone.life >= zone.maxLife) {
        this.miasmaZones.splice(i, 1);
        continue;
      }

      if (Math.random() < dt * 8) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * zone.radiusW * 0.78;
        const fPos = worldToScreen(zone.wx + Math.cos(a) * r, zone.wy + Math.sin(a) * r);
        world.spawnDust(
          fPos.sx,
          fPos.sy - 4 - Math.random() * 8,
          (Math.random() - 0.5) * 10,
          -12 - Math.random() * 14,
          Math.random() < 0.4 ? "#b8ffe6" : "#35d48a",
        );
      }

      zone.tickTimer -= dt;
      if (zone.tickTimer <= 0) {
        zone.tickTimer = 0.42;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(zone.ownerId, d)) continue;
          if (
            Math.hypot(d.wx - zone.wx, d.wy - zone.wy) <= zone.radiusW + d.radius * 0.5 &&
            !ProjectileManager.isBlockedByWall(zone.wx, zone.wy, d.wx, d.wy, walls, 0.05)
          ) {
            d.takeDamage(zone.tickDamage, 0, 0, false, "poison");
          }
        }
      }
    }

    // 3e) Update controllable & drifting Wind Tornadoes
    for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      const t = this.tornadoes[i];
      t.life += dt;
      if (t.life >= t.maxLife) {
        vfx.removeFx(t.fx);
        this.tornadoes.splice(i, 1);
        continue;
      }

      if (t.controlled) {
        t.steerHeartbeat -= dt;
        if (t.steerHeartbeat <= 0) {
          t.controlled = false;
        } else if (t.hasSteerTarget) {
          const curPos = worldToScreen(t.wx, t.wy);
          const dstPos = worldToScreen(t.steerTargetWx, t.steerTargetWy);
          const dxF = dstPos.sx - curPos.sx;
          const dyF = (dstPos.sy - curPos.sy) / ISO_SQUASH;
          const distF = Math.hypot(dxF, dyF);
          if (distF > 6) {
            const wantUx = dxF / distF;
            const wantUy = dyF / distF;
            const steerSpeed = 58;
            const blend = Math.min(1, 7.5 * dt);
            t.vfx += (wantUx * steerSpeed - t.vfx) * blend;
            t.vfy += (wantUy * steerSpeed - t.vfy) * blend;
            const spd = Math.hypot(t.vfx, t.vfy) || 1;
            t.dirFx = t.vfx / spd;
            t.dirFy = t.vfy / spd;
          } else {
            t.vfx *= Math.exp(-8 * dt);
            t.vfy *= Math.exp(-8 * dt);
          }
        }
      } else {
        // Released tornado drifts gently on its own until its lifetime ends
        const driftSpd = 38;
        const curSpd = Math.hypot(t.vfx, t.vfy);
        if (curSpd > 1) {
          const targetVx = (t.vfx / curSpd) * driftSpd;
          const targetVy = (t.vfy / curSpd) * driftSpd;
          t.vfx += (targetVx - t.vfx) * Math.min(1, 3 * dt);
          t.vfy += (targetVy - t.vfy) * Math.min(1, 3 * dt);
        } else {
          t.vfx = t.dirFx * driftSpd;
          t.vfy = t.dirFy * driftSpd;
        }
      }

      const delta = screenToWorld(t.vfx * dt, t.vfy * dt * ISO_SQUASH);
      t.wx += delta.wx;
      t.wy += delta.wy;

      const lim = world.half - 0.35;
      if (t.wx <= -lim || t.wx >= lim) {
        t.wx = Math.max(-lim, Math.min(lim, t.wx));
        t.vfx = t.controlled ? 0 : -t.vfx;
        if (!t.controlled) t.dirFx = -t.dirFx;
      }
      if (t.wy <= -lim || t.wy >= lim) {
        t.wy = Math.max(-lim, Math.min(lim, t.wy));
        t.vfy = t.controlled ? 0 : -t.vfy;
        if (!t.controlled) t.dirFy = -t.dirFy;
      }

      for (const w of walls) {
        const res = w.resolveCircle(t.wx, t.wy, 0.36);
        if (res.hit) {
          t.wx = Math.max(-lim, Math.min(lim, res.wx));
          t.wy = Math.max(-lim, Math.min(lim, res.wy));
          const dot = t.vfx * res.nx + t.vfy * res.ny;
          if (dot < 0) {
            const bounce = t.controlled ? 1.0 : 1.6;
            t.vfx -= bounce * dot * res.nx;
            t.vfy -= bounce * dot * res.ny;
          }
        }
      }

      const pos = worldToScreen(t.wx, t.wy);
      t.fx.options.x = Math.round(pos.sx);
      t.fx.options.y = Math.round(pos.sy);
      t.fx.options.lifeFrac = t.life / t.maxLife;
      vfx.setSortY(t.fx, pos.sy);

      // Begin smooth spiral suction of owner's Miasma Gas Clouds into the tornado
      for (const zone of this.miasmaZones) {
        if (
          zone.ownerId !== t.ownerId ||
          zone.suckTargetId !== null ||
          zone.smoking ||
          zone.dispersing ||
          zone.ignited
        ) {
          continue;
        }
        if (
          Math.hypot(zone.wx - t.wx, zone.wy - t.wy) <= t.pullRadiusW + zone.radiusW * 0.55 &&
          !ProjectileManager.isBlockedByWall(t.wx, t.wy, zone.wx, zone.wy, walls, 0.05)
        ) {
          zone.suckTargetId = t.id;
          zone.suckTimer = 0;
          zone.tickDamage = 0;
        }
      }

      // Tick absorbed gas lifetimes so gas expires naturally inside the tornado
      for (let g = t.absorbedGases.length - 1; g >= 0; g--) {
        t.absorbedGases[g].remainingLife -= dt;
        if (t.absorbedGases[g].remainingLife <= 0) {
          t.absorbedGases.splice(g, 1);
        }
      }

      const hasGas = t.absorbedGases.length > 0;
      t.hasSmoke = smoke.swirlVortex(pos.sx, pos.sy, t.pullRadiusW * 24, dt);
      t.fx.options.hasGas = hasGas;
      t.fx.options.hasSmoke = t.hasSmoke;

      if (hasGas) {
        t.gasTickTimer -= dt;
        if (t.gasTickTimer <= 0) {
          t.gasTickTimer = 0.42;
          const maxDmg = t.absorbedGases.reduce((acc, g) => Math.max(acc, g.tickDamage), 5);
          for (const d of dummies) {
            if (!ProjectileManager.canHit(t.ownerId, d)) continue;
            if (
              Math.hypot(d.wx - t.wx, d.wy - t.wy) <= t.pullRadiusW * 0.88 + d.radius * 0.5 &&
              !ProjectileManager.isBlockedByWall(t.wx, t.wy, d.wx, d.wy, walls, 0.05)
            ) {
              d.takeDamage(maxDmg, 0, 0, false, "poison");
            }
          }
        }
      }

      // Pull & hold other players / demons / dummies inside the tornado vortex
      for (const d of dummies) {
        if (!d.isAlive || d.ownerId === t.ownerId) continue;
        const dist = Math.hypot(d.wx - t.wx, d.wy - t.wy);
        if (dist > t.pullRadiusW) continue;
        if (ProjectileManager.isBlockedByWall(t.wx, t.wy, d.wx, d.wy, walls, 0.05)) continue;
        const dPos = worldToScreen(d.wx, d.wy);
        const dxF = pos.sx - dPos.sx;
        const dyF = (pos.sy - dPos.sy) / ISO_SQUASH;
        const dLen = Math.hypot(dxF, dyF) || 1;
        const ux = dxF / dLen;
        const uy = dyF / dLen;
        const pullRate = dist > 0.38 ? 1750 : 650;
        const swirlRate = 480;
        d.applyKnockback?.((ux * pullRate - uy * swirlRate) * dt, (uy * pullRate + ux * swirlRate) * dt);
      }
    }

    // 4) Update pending delayed Sky Strikes & detonate vertical thunderbolts
    for (let i = this.skyStrikes.length - 1; i >= 0; i--) {
      const strike = this.skyStrikes[i];
      strike.elapsed += dt;
      if (strike.elapsed < strike.delay) continue;

      const sPos = worldToScreen(strike.wx, strike.wy);
      for (const d of dummies) {
        if (!ProjectileManager.canHit(strike.ownerId, d)) continue;
        if (
          Math.hypot(d.wx - strike.wx, d.wy - strike.wy) <= d.radius + strike.radiusW &&
          !ProjectileManager.isBlockedByWall(strike.wx, strike.wy, d.wx, d.wy, walls, 0.05)
        ) {
          const dPos = worldToScreen(d.wx, d.wy);
          const dfx = dPos.sx - sPos.sx;
          const dfy = (dPos.sy - sPos.sy) / ISO_SQUASH;
          const dLen = Math.hypot(dfx, dfy) || 1;
          d.takeDamage(strike.damage, dfx / dLen, dfy / dLen, strike.isHeavy, "lightning");
        }
      }

      let detonatedOrb = false;
      for (let j = this.orbs.length - 1; j >= 0; j--) {
        const orb = this.orbs[j];
        if (
          orb.ownerId !== strike.ownerId ||
          orb.shrinking ||
          orb.life >= orb.maxLife ||
          orb.chargeLevel < 0.85 ||
          Math.hypot(orb.wx - strike.wx, orb.wy - strike.wy) > strike.radiusW + 0.85 ||
          ProjectileManager.isBlockedByWall(strike.wx, strike.wy, orb.wx, orb.wy, walls, 0.05)
        ) {
          continue;
        }

        const oPos = worldToScreen(orb.wx, orb.wy);
        vfx.removeFx(orb.fx);
        this.orbs.splice(j, 1);

        vfx.spawnStormDetonation(oPos.sx, oPos.sy, 64, 1.5, orb.zHeight, oPos.sy + 2, walls);
        vfx.spawnElectricZone(oPos.sx, oPos.sy, 51, 4.5, oPos.sy, walls);
        this.electricZones.push({
          ownerId: strike.ownerId,
          wx: orb.wx,
          wy: orb.wy,
          radiusW: 2.25,
          tickTimer: 0.25,
          tickDamage: 9,
          life: 0,
          maxLife: 4.5,
        });

        for (const d of dummies) {
          if (!ProjectileManager.canHit(strike.ownerId, d)) continue;
          if (
            Math.hypot(d.wx - orb.wx, d.wy - orb.wy) <= 2.85 + d.radius &&
            !ProjectileManager.isBlockedByWall(orb.wx, orb.wy, d.wx, d.wy, walls, 0.05)
          ) {
            const dPos = worldToScreen(d.wx, d.wy);
            const dfx = dPos.sx - oPos.sx;
            const dfy = (dPos.sy - oPos.sy) / ISO_SQUASH;
            const dLen = Math.hypot(dfx, dfy) || 1;
            d.takeDamage(85, dfx / dLen, dfy / dLen, true, "lightning");
          }
        }

        smoke.applyBlast(oPos.sx, oPos.sy, 86, 480, walls);
        detonatedOrb = true;
      }

      smoke.applyBlast(sPos.sx, sPos.sy, 42 * strike.power, 260 * strike.power, walls);
      this.skyStrikes.splice(i, 1);
      onImpact(
        detonatedOrb ? 8.5 : strike.isHeavy ? 4.8 : 2.6,
        detonatedOrb ? 1.0 : strike.isHeavy ? 0.72 : 0.25,
      );
    }

    // 4b) Tick lingering electrified floor zones from Storm Detonations
    for (let i = this.electricZones.length - 1; i >= 0; i--) {
      const zone = this.electricZones[i];
      zone.life += dt;
      if (zone.life >= zone.maxLife) {
        this.electricZones.splice(i, 1);
        continue;
      }

      zone.tickTimer -= dt;
      if (zone.tickTimer <= 0) {
        zone.tickTimer = 0.28;
        const zPos = worldToScreen(zone.wx, zone.wy);
        for (const d of dummies) {
          if (!ProjectileManager.canHit(zone.ownerId, d)) continue;
          if (
            Math.hypot(d.wx - zone.wx, d.wy - zone.wy) <= zone.radiusW + d.radius &&
            !ProjectileManager.isBlockedByWall(zone.wx, zone.wy, d.wx, d.wy, walls, 0.05)
          ) {
            const dPos = worldToScreen(d.wx, d.wy);
            const dfx = dPos.sx - zPos.sx;
            const dfy = (dPos.sy - zPos.sy) / ISO_SQUASH;
            const dLen = Math.hypot(dfx, dfy) || 1;
            d.takeDamage(zone.tickDamage, dfx / dLen, dfy / dLen, false, "lightning");
            for (let k = 0; k < 2; k++) {
              const ang = Math.random() * Math.PI * 2;
              world.spawnDust(
                dPos.sx + (Math.random() - 0.5) * 6,
                dPos.sy - 10 + (Math.random() - 0.5) * 6,
                Math.cos(ang) * 26,
                Math.sin(ang) * 14 - 12,
                k === 0 ? "#ffffff" : "#9af2ff",
              );
            }
          }
        }
      }
    }

    // 5) Update slow-drifting & beam-guided Storm Orbs, auto-zap arcs & smooth shrink-to-vanish
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.life += dt;

      if (orb.grabbedBy !== null && !orb.dragTouched) {
        this.finishOrbRelease(orb, world);
      }

      if (orb.grabbedBy === null && !orb.shrinking && (orb.vfx !== 0 || orb.vfy !== 0)) {
        if (orb.isFlung) {
          const curSpd = Math.hypot(orb.vfx, orb.vfy);
          if (curSpd > orb.baseSpeed + 2) {
            const nextSpd = Math.max(orb.baseSpeed, curSpd * Math.exp(-0.65 * dt));
            orb.vfx = (orb.vfx / curSpd) * nextSpd;
            orb.vfy = (orb.vfy / curSpd) * nextSpd;
          } else {
            orb.isFlung = false;
          }
        }
        const prevWx = orb.wx;
        const prevWy = orb.wy;
        const delta = screenToWorld(orb.vfx * dt, orb.vfy * dt * ISO_SQUASH);
        orb.wx += delta.wx;
        orb.wy += delta.wy;

        let hitWall = false;
        let bestWallHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
          null;
        for (const w of walls) {
          const hit = w.raycast(prevWx, prevWy, orb.wx - prevWx, orb.wy - prevWy, 0.22);
          if (hit && (!bestWallHit || hit.t < bestWallHit.t)) {
            bestWallHit = hit;
          }
        }
        if (bestWallHit && bestWallHit.t < 1) {
          orb.wx = bestWallHit.hitWx + bestWallHit.nx * 0.2;
          orb.wy = bestWallHit.hitWy + bestWallHit.ny * 0.2;
          hitWall = true;
        }

        const hitEdge =
          Math.abs(orb.wx) >= world.half - 0.15 || Math.abs(orb.wy) >= world.half - 0.15;

        if (hitWall || hitEdge) {
          const edgeLim = world.half - 0.15;
          orb.wx = Math.max(-edgeLim, Math.min(edgeLim, orb.wx));
          orb.wy = Math.max(-edgeLim, Math.min(edgeLim, orb.wy));
          orb.vfx = 0;
          orb.vfy = 0;
          orb.isFlung = false;
          orb.shrinking = true;
          const remaining = orb.maxLife - orb.life;
          if (remaining > 0.5) {
            orb.fadeWindow = 0.5;
            orb.maxLife = orb.life + 0.5;
          } else {
            orb.fadeWindow = Math.max(0.05, remaining);
          }
        }
      }

      if (orb.life >= orb.maxLife) {
        vfx.removeFx(orb.fx);
        this.orbs.splice(i, 1);
        continue;
      }

      const remaining = Math.max(0, orb.maxLife - orb.life);
      orb.scale = remaining < orb.fadeWindow ? remaining / orb.fadeWindow : 1;

      const orbPos = worldToScreen(orb.wx, orb.wy);
      orb.fx.options.x = Math.round(orbPos.sx);
      orb.fx.options.y = Math.round(orbPos.sy - orb.zHeight);
      orb.fx.options.scale = orb.scale;
      orb.fx.options.grabbed = orb.grabbedBy !== null;
      orb.fx.options.boosted = orb.isFlung;
      vfx.setSortY(orb.fx, orbPos.sy);
      orb.dragTouched = false;

      const zappedDummies: DamageableTarget[] = [];
      const zapTargets: stormOrb.OrbZapTarget[] = [];
      if (orb.scale >= 0.25) {
        for (const d of dummies) {
          if (!ProjectileManager.canHit(orb.ownerId, d) || d.isCloakedTarget) continue;
          if (
            Math.hypot(d.wx - orb.wx, d.wy - orb.wy) <= orb.zapRadiusW + d.radius &&
            !ProjectileManager.isBlockedByWall(orb.wx, orb.wy, d.wx, d.wy, walls, 0.05)
          ) {
            zappedDummies.push(d);
            const dPos = worldToScreen(d.wx, d.wy);
            zapTargets.push({
              dx: dPos.sx - orbPos.sx,
              dy: dPos.sy - 15 - (orbPos.sy - orb.zHeight),
            });
          }
        }
      }
      orb.fx.options.zapTargets = zapTargets;

      orb.zapTimer -= dt;
      if (orb.zapTimer <= 0) {
        if (zappedDummies.length > 0) {
          orb.zapTimer = 0.26;
          for (const d of zappedDummies) {
            const dPos = worldToScreen(d.wx, d.wy);
            const dfx = dPos.sx - orbPos.sx;
            const dfy = (dPos.sy - orbPos.sy) / ISO_SQUASH;
            const dLen = Math.hypot(dfx, dfy) || 1;
            d.takeDamage(orb.zapDamage, dfx / dLen, dfy / dLen, false, "lightning");
          }
        } else {
          orb.zapTimer = 0.06;
        }
      }
    }

    // 6) Queued Arcana follow-up cards & active curved card flight
    for (let i = this.delayedCards.length - 1; i >= 0; i--) {
      const q = this.delayedCards[i];
      q.delay -= dt;
      if (q.delay <= 0) {
        this.launchArcanaCard(q.ownerId, q.path, q.zHeight, q.damage, q.isHeavy, vfx);
        this.delayedCards.splice(i, 1);
      }
    }

    for (let i = this.cards.length - 1; i >= 0; i--) {
      const card = this.cards[i];
      card.life += dt;
      const prevWx = card.wx;
      const prevWy = card.wy;

      let stepDist = card.speed * dt;
      while (stepDist > 1e-4 && card.segIndex < card.path.length) {
        const target = card.path[card.segIndex];
        const scr = worldToScreen(target.wx - card.wx, target.wy - card.wy);
        const segLen = Math.hypot(scr.sx, scr.sy / ISO_SQUASH);
        if (segLen <= 1e-4) {
          card.segIndex++;
          continue;
        }
        card.ux = scr.sx / segLen;
        card.uy = scr.sy / ISO_SQUASH / segLen;
        if (stepDist >= segLen) {
          card.wx = target.wx;
          card.wy = target.wy;
          stepDist -= segLen;
          card.segIndex++;
        } else {
          const frac = stepDist / segLen;
          card.wx += (target.wx - card.wx) * frac;
          card.wy += (target.wy - card.wy) * frac;
          stepDist = 0;
        }
      }
      if (stepDist > 1e-4) {
        const delta = screenToWorld(card.ux * stepDist, card.uy * stepDist * ISO_SQUASH);
        card.wx += delta.wx;
        card.wy += delta.wy;
      }

      let hitWall = false;
      for (const w of walls) {
        const hit = w.raycast(prevWx, prevWy, card.wx - prevWx, card.wy - prevWy, 0.12);
        if (hit && hit.t < 1) {
          card.wx = hit.hitWx + hit.nx * 0.08;
          card.wy = hit.hitWy + hit.ny * 0.08;
          hitWall = true;
          break;
        }
      }

      const pos = worldToScreen(card.wx, card.wy);
      card.fx.options.x = Math.round(pos.sx);
      card.fx.options.y = Math.round(pos.sy - card.zHeight);
      card.fx.options.angle = Math.atan2(card.uy * ISO_SQUASH, card.ux);
      vfx.setSortY(card.fx, pos.sy);

      let hitDummy: DamageableTarget | null = null;
      if (!hitWall) {
        for (const d of dummies) {
          if (!ProjectileManager.canHit(card.ownerId, d)) continue;
          if (Math.hypot(card.wx - d.wx, card.wy - d.wy) <= d.radius + 0.34) {
            hitDummy = d;
            break;
          }
        }
      }

      const hitEdge =
        Math.abs(card.wx) >= world.half - 0.12 || Math.abs(card.wy) >= world.half - 0.12;

      if (hitDummy || hitWall || hitEdge || card.life >= card.maxLife) {
        vfx.removeFx(card.fx);
        const burstCount = hitDummy ? 8 : 6;
        for (let k = 0; k < burstCount; k++) {
          const ang = (k / burstCount) * Math.PI * 2 + Math.random() * 0.4;
          const spd = 28 + Math.random() * 42;
          world.spawnDust(
            pos.sx + (Math.random() - 0.5) * 4,
            pos.sy - card.zHeight + (Math.random() - 0.5) * 3,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd * 0.55 - 8,
            k % 3 === 0 ? "#ffd966" : k % 2 === 0 ? "#ffffff" : "#d98eff",
          );
        }

        if (hitDummy) {
          hitDummy.takeDamage(card.damage, card.ux, card.uy, card.isHeavy, "arcane");
          onImpact(0.85, card.isHeavy ? 0.25 : 0);
        }
        this.cards.splice(i, 1);
      }
    }

    // 7) Update Ricochet Rings: billiard reflection & crazy Blade-Loop pinball circuit
    const edgeLimit = world.half - 0.15;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.life += dt;
      if (ring.dummyGraceTimer > 0) {
        ring.dummyGraceTimer = Math.max(0, ring.dummyGraceTimer - dt);
      }

      const spawnRingSparks = (sx: number, sy: number, count: number, goldBias = false): void => {
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + Math.random() * 0.4;
          const spd = 30 + Math.random() * 44;
          world.spawnDust(
            sx + (Math.random() - 0.5) * 4,
            sy - ring.zHeight + (Math.random() - 0.5) * 3,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd * 0.55 - 8,
            k === 0
              ? "#ffffff"
              : (goldBias && k % 2 === 0) || k % 3 === 0
                ? "#ffe082"
                : "#d98eff",
          );
        }
      };

      if (ring.loopVolleyId !== null) {
        const group = this.blades
          .filter(
            (b) =>
              b.ownerId === ring.ownerId &&
              b.volleyId === ring.loopVolleyId &&
              (b.state === "planted_ground" || b.state === "planted_wall"),
          )
          .sort((a, b) => a.bladeIndex - b.bladeIndex);

        if (group.length < 2) {
          ring.loopVolleyId = null;
          ring.loopTargetBlade = null;
          ring.life = 0;
          ring.maxLife = 1.6;
          ring.bounces = Math.min(ring.bounces, Math.max(0, ring.maxBounces - 1));
          const rPos = worldToScreen(ring.wx, ring.wy);
          spawnRingSparks(rPos.sx, rPos.sy, 8, true);
          ring.fx.options.x = Math.round(rPos.sx);
          ring.fx.options.y = Math.round(rPos.sy - ring.zHeight);
          ring.fx.options.vx = ring.vfx;
          ring.fx.options.vy = ring.vfy * ISO_SQUASH;
          vfx.setSortY(ring.fx, rPos.sy);
          continue;
        }

        const target =
          ring.loopTargetBlade && group.includes(ring.loopTargetBlade)
            ? ring.loopTargetBlade
            : group[0];
        const prevWx = ring.wx;
        const prevWy = ring.wy;
        const rPos = worldToScreen(ring.wx, ring.wy);
        const tPos = worldToScreen(target.wx, target.wy);
        const dfx = tPos.sx - rPos.sx;
        const dfy = (tPos.sy - rPos.sy) / ISO_SQUASH;
        const distFloor = Math.hypot(dfx, dfy);
        const stepDist = ring.speed * dt;

        if (distFloor <= 6 || stepDist >= distFloor) {
          ring.wx = target.wx;
          ring.wy = target.wy;
          const curIdx = group.indexOf(target);
          const nextBlade = group[(curIdx + 1) % group.length];
          ring.loopTargetBlade = nextBlade;
          ring.speed = Math.min(720, ring.speed + 24);

          const nPos = worldToScreen(nextBlade.wx, nextBlade.wy);
          const ndfx = nPos.sx - tPos.sx;
          const ndfy = (nPos.sy - tPos.sy) / ISO_SQUASH;
          const nLen = Math.hypot(ndfx, ndfy) || 1;
          ring.vfx = (ndfx / nLen) * ring.speed;
          ring.vfy = (ndfy / nLen) * ring.speed;

          ring.bounces++;
          ring.fx.options.bounces = ring.bounces;
          spawnRingSparks(tPos.sx, tPos.sy, 6, true);
          onImpact(0.32, 0);
        } else {
          const ux = dfx / distFloor;
          const uy = dfy / distFloor;
          ring.vfx = ux * ring.speed;
          ring.vfy = uy * ring.speed;
          const delta = screenToWorld(ring.vfx * dt, ring.vfy * dt * ISO_SQUASH);
          ring.wx += delta.wx;
          ring.wy += delta.wy;
        }

        for (const [dum, rem] of ring.loopDummyTimers) {
          if (rem - dt <= 0) ring.loopDummyTimers.delete(dum);
          else ring.loopDummyTimers.set(dum, rem - dt);
        }
        const curSpd = Math.hypot(ring.vfx, ring.vfy) || 1;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(ring.ownerId, d) || ring.loopDummyTimers.has(d)) continue;
          if (
            ProjectileManager.pointSegDist(d.wx, d.wy, prevWx, prevWy, ring.wx, ring.wy) <=
              d.radius + 0.42 &&
            !ProjectileManager.isBlockedByWall(ring.wx, ring.wy, d.wx, d.wy, walls, 0.05)
          ) {
            ring.loopDummyTimers.set(d, 0.22);
            d.takeDamage(ring.damage, ring.vfx / curSpd, ring.vfy / curSpd, true, "arcane");
            const dPos = worldToScreen(d.wx, d.wy);
            spawnRingSparks(dPos.sx, dPos.sy, 6, true);
            onImpact(0.7, 0.12);
          }
        }

        const pos = worldToScreen(ring.wx, ring.wy);
        ring.fx.options.x = Math.round(pos.sx);
        ring.fx.options.y = Math.round(pos.sy - ring.zHeight);
        ring.fx.options.vx = ring.vfx;
        ring.fx.options.vy = ring.vfy * ISO_SQUASH;
        vfx.setSortY(ring.fx, pos.sy);
        continue;
      }

      const prevWx = ring.wx;
      const prevWy = ring.wy;
      const delta = screenToWorld(ring.vfx * dt, ring.vfy * dt * ISO_SQUASH);
      ring.wx += delta.wx;
      ring.wy += delta.wy;

      // Find earliest collision between stone walls and arena boundaries
      let bounceHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
        null;
      const stepDx = ring.wx - prevWx;
      const stepDy = ring.wy - prevWy;

      for (const w of walls) {
        const hit = w.raycast(prevWx, prevWy, stepDx, stepDy, 0.16);
        if (hit && hit.t < 1 && (!bounceHit || hit.t < bounceHit.t)) {
          bounceHit = hit;
        }
      }

      const checkEdge = (t: number, nx: number, ny: number): void => {
        if (t < 0 || t > 1) return;
        if (!bounceHit || t < bounceHit.t) {
          bounceHit = {
            t,
            hitWx: prevWx + stepDx * t,
            hitWy: prevWy + stepDy * t,
            nx,
            ny,
          };
        }
      };

      if (stepDx < -1e-6 && ring.wx <= -edgeLimit) {
        checkEdge((-edgeLimit - prevWx) / stepDx, 1, 0);
      } else if (stepDx > 1e-6 && ring.wx >= edgeLimit) {
        checkEdge((edgeLimit - prevWx) / stepDx, -1, 0);
      }
      if (stepDy < -1e-6 && ring.wy <= -edgeLimit) {
        checkEdge((-edgeLimit - prevWy) / stepDy, 0, 1);
      } else if (stepDy > 1e-6 && ring.wy >= edgeLimit) {
        checkEdge((edgeLimit - prevWy) / stepDy, 0, -1);
      }

      let shattered = false;
      if (bounceHit) {
        ring.wx = Math.max(-edgeLimit, Math.min(edgeLimit, bounceHit.hitWx + bounceHit.nx * 0.18));
        ring.wy = Math.max(-edgeLimit, Math.min(edgeLimit, bounceHit.hitWy + bounceHit.ny * 0.18));
        const bPos = worldToScreen(ring.wx, ring.wy);

        if (ring.bounces < ring.maxBounces) {
          const nfx = (bounceHit.nx - bounceHit.ny) * Math.SQRT1_2;
          const nfy = (bounceHit.nx + bounceHit.ny) * Math.SQRT1_2;
          const dot = ring.vfx * nfx + ring.vfy * nfy;
          if (dot < 0) {
            ring.vfx -= 2 * dot * nfx;
            ring.vfy -= 2 * dot * nfy;
          }
          const nextSpd = Math.min(540, ring.speed * 1.08);
          const curLen = Math.hypot(ring.vfx, ring.vfy) || 1;
          ring.speed = nextSpd;
          ring.vfx = (ring.vfx / curLen) * nextSpd;
          ring.vfy = (ring.vfy / curLen) * nextSpd;

          ring.bounces++;
          ring.damage += 4;
          ring.lastHitDummy = null;
          ring.fx.options.bounces = ring.bounces;
          spawnRingSparks(bPos.sx, bPos.sy, 6, true);
          onImpact(0.45, 0);
        } else {
          spawnRingSparks(bPos.sx, bPos.sy, 8, ring.bounces > 0);
          shattered = true;
        }
      }

      if (!shattered) {
        const curPos = worldToScreen(ring.wx, ring.wy);
        for (const d of dummies) {
          if (!ProjectileManager.canHit(ring.ownerId, d)) continue;
          if (d === ring.lastHitDummy && ring.dummyGraceTimer > 0) continue;
          if (Math.hypot(ring.wx - d.wx, ring.wy - d.wy) <= d.radius + 0.36) {
            const dPos = worldToScreen(d.wx, d.wy);
            const curSpd = Math.hypot(ring.vfx, ring.vfy) || 1;
            const hitUx = ring.vfx / curSpd;
            const hitUy = ring.vfy / curSpd;
            const isHeavy = ring.bounces > 0 || ring.chargeLevel >= 0.55;
            d.takeDamage(ring.damage, hitUx, hitUy, isHeavy, "arcane");

            if (ring.bounces < ring.maxBounces) {
              let nfx = curPos.sx - dPos.sx;
              let nfy = (curPos.sy - dPos.sy) / ISO_SQUASH;
              const nLen = Math.hypot(nfx, nfy);
              if (nLen < 1e-3) {
                nfx = -hitUx;
                nfy = -hitUy;
              } else {
                nfx /= nLen;
                nfy /= nLen;
              }
              const dot = ring.vfx * nfx + ring.vfy * nfy;
              if (dot < 0) {
                ring.vfx -= 2 * dot * nfx;
                ring.vfy -= 2 * dot * nfy;
              } else {
                ring.vfx = nfx * curSpd;
                ring.vfy = nfy * curSpd;
              }
              const nextSpd = Math.min(540, ring.speed * 1.05);
              const vLen = Math.hypot(ring.vfx, ring.vfy) || 1;
              ring.speed = nextSpd;
              ring.vfx = (ring.vfx / vLen) * nextSpd;
              ring.vfy = (ring.vfy / vLen) * nextSpd;

              ring.bounces++;
              ring.damage += 4;
              ring.lastHitDummy = d;
              ring.dummyGraceTimer = 0.14;
              ring.fx.options.bounces = ring.bounces;
              spawnRingSparks(curPos.sx, curPos.sy, 7, true);
              onImpact(0.95, isHeavy ? 0.2 : 0);
            } else {
              spawnRingSparks(curPos.sx, curPos.sy, 9, ring.bounces > 0);
              onImpact(1.0, isHeavy ? 0.25 : 0);
              shattered = true;
            }
            break;
          }
        }
      }

      if (!shattered && ring.chargeLevel >= 0.85) {
        for (const b of this.blades) {
          if (
            b.ownerId !== ring.ownerId ||
            (b.state !== "planted_ground" && b.state !== "planted_wall") ||
            b.chargeLevel < 0.85
          ) {
            continue;
          }
          if (ProjectileManager.pointSegDist(b.wx, b.wy, prevWx, prevWy, ring.wx, ring.wy) > 0.55) {
            continue;
          }
          const group = this.blades
            .filter(
              (cand) =>
                cand.ownerId === ring.ownerId &&
                cand.volleyId === b.volleyId &&
                (cand.state === "planted_ground" || cand.state === "planted_wall"),
            )
            .sort((a, c2) => a.bladeIndex - c2.bladeIndex);
          if (group.length < 2) continue;

          ring.wx = b.wx;
          ring.wy = b.wy;
          const hitIdx = group.indexOf(b);
          const nextBlade = group[(hitIdx + 1) % group.length];
          ring.loopVolleyId = b.volleyId;
          ring.loopTargetBlade = nextBlade;
          ring.speed = Math.max(ring.speed, 540);

          const bPos = worldToScreen(b.wx, b.wy);
          const nPos = worldToScreen(nextBlade.wx, nextBlade.wy);
          const ndfx = nPos.sx - bPos.sx;
          const ndfy = (nPos.sy - bPos.sy) / ISO_SQUASH;
          const nLen = Math.hypot(ndfx, ndfy) || 1;
          ring.vfx = (ndfx / nLen) * ring.speed;
          ring.vfy = (ndfy / nLen) * ring.speed;

          ring.bounces = Math.max(ring.bounces + 1, 2);
          ring.fx.options.bounces = ring.bounces;
          spawnRingSparks(bPos.sx, bPos.sy, 8, true);
          onImpact(0.75, 0.15);
          break;
        }
      }

      if (!shattered && ring.loopVolleyId === null && ring.life >= ring.maxLife) {
        const endPos = worldToScreen(ring.wx, ring.wy);
        spawnRingSparks(endPos.sx, endPos.sy, 6, ring.bounces > 0);
        shattered = true;
      }

      if (shattered) {
        vfx.removeFx(ring.fx);
        this.rings.splice(i, 1);
      } else {
        const pos = worldToScreen(ring.wx, ring.wy);
        ring.fx.options.x = Math.round(pos.sx);
        ring.fx.options.y = Math.round(pos.sy - ring.zHeight);
        ring.fx.options.vx = ring.vfx;
        ring.fx.options.vy = ring.vfy * ISO_SQUASH;
        vfx.setSortY(ring.fx, pos.sy);
      }
    }

    // 8) Update Recall Blades (pierce outbound -> plant with spirit tether -> supercharged recall)
    const bladeEdge = world.half - 0.18;
    const spawnBladeSparks = (
      sx: number,
      sy: number,
      z: number,
      count: number,
      goldBias = false,
    ): void => {
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 28 + Math.random() * 44;
        world.spawnDust(
          sx + (Math.random() - 0.5) * 4,
          sy - z + (Math.random() - 0.5) * 3,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd * 0.55 - 8,
          k === 0
            ? "#ffffff"
            : goldBias && k % 2 === 0
              ? "#ffd966"
              : "#d98eff",
        );
      }
    };

    for (let i = this.blades.length - 1; i >= 0; i--) {
      const b = this.blades[i];

      if (b.state === "fly") {
        const prevWx = b.wx;
        const prevWy = b.wy;
        const stepFloor = b.speed * dt;
        const delta = screenToWorld(b.vfx * dt, b.vfy * dt * ISO_SQUASH);
        b.wx += delta.wx;
        b.wy += delta.wy;
        b.distTraveled += stepFloor;

        let hitWall = false;
        let bestWall: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
          null;
        for (const w of walls) {
          const hit = w.raycast(prevWx, prevWy, b.wx - prevWx, b.wy - prevWy, 0.12);
          if (hit && hit.t < 1 && (!bestWall || hit.t < bestWall.t)) {
            bestWall = hit;
          }
        }
        if (bestWall) {
          b.wx = bestWall.hitWx + bestWall.nx * 0.1;
          b.wy = bestWall.hitWy + bestWall.ny * 0.1;
          b.embedNx = bestWall.nx;
          b.embedNy = bestWall.ny;
          hitWall = true;
        }

        const hitEdge = Math.abs(b.wx) >= bladeEdge || Math.abs(b.wy) >= bladeEdge;
        b.wx = Math.max(-bladeEdge, Math.min(bladeEdge, b.wx));
        b.wy = Math.max(-bladeEdge, Math.min(bladeEdge, b.wy));

        const u = Math.min(1, b.distTraveled / Math.max(1, b.maxDist));
        if (!hitWall && u > 0.65) {
          const diveU = (u - 0.65) / 0.35;
          const tDive = diveU * diveU;
          b.zHeight = b.startZ + (3 - b.startZ) * tDive;
        }

        const baseScreenAngle = Math.atan2(b.vfy * ISO_SQUASH, b.vfx);
        let drawAngle = baseScreenAngle;
        if (u > 0.65) {
          const diveU = (u - 0.65) / 0.35;
          const tDive = diveU * diveU;
          const targetAngle = b.vfx >= 0 ? 1.107 : 2.034;
          const diff = ((targetAngle - baseScreenAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          drawAngle = baseScreenAngle + diff * tDive;
        }

        const pos = worldToScreen(b.wx, b.wy);
        if (!hitWall) {
          const curLen = Math.hypot(b.vfx, b.vfy) || 1;
          const ux = b.vfx / curLen;
          const uy = b.vfy / curLen;
          for (const d of dummies) {
            if (!ProjectileManager.canHit(b.ownerId, d) || b.hitDummies.has(d)) continue;
            if (Math.hypot(b.wx - d.wx, b.wy - d.wy) <= d.radius + 0.36) {
              b.hitDummies.add(d);
              d.takeDamage(b.outboundDamage, ux, uy, false, "arcane");
              spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 5, false);
              onImpact(0.5, 0);
            }
          }
        }

        if (hitWall) {
          b.state = "planted_wall";
          b.zHeight = Math.max(5, Math.min(20, b.zHeight));
          b.vfx = 0;
          b.vfy = 0;
          b.fx.options.state = "planted_wall";
          b.fx.options.embedAge = 0;
          b.fx.options.angle = drawAngle;
          b.fx.options.x = Math.round(pos.sx);
          b.fx.options.y = Math.round(pos.sy - b.zHeight);
          vfx.setSortY(
            b.fx,
            b.embedNx > 0 || b.embedNy > 0 ? pos.sy + 2 : pos.sy - 0.5,
          );
          spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 6, false);
        } else if (hitEdge || b.distTraveled >= b.maxDist) {
          b.state = "planted_ground";
          b.zHeight = 3;
          b.fx.options.sideSign = b.vfx >= 0 ? 1 : -1;
          b.vfx = 0;
          b.vfy = 0;
          b.fx.options.state = "planted_ground";
          b.fx.options.embedAge = 0;
          b.fx.options.angle = 0;
          b.fx.options.x = Math.round(pos.sx);
          b.fx.options.y = Math.round(pos.sy - b.zHeight);
          vfx.setSortY(b.fx, pos.sy + 0.5);
          spawnBladeSparks(pos.sx, pos.sy, 4, 5, false);
        } else {
          b.fx.options.x = Math.round(pos.sx);
          b.fx.options.y = Math.round(pos.sy - b.zHeight);
          b.fx.options.angle = drawAngle;
          vfx.setSortY(b.fx, pos.sy);
        }
      } else if (b.state === "planted_ground" || b.state === "planted_wall") {
        b.fx.options.embedAge = Number(b.fx.options.embedAge ?? 0) + dt;
        b.plantedTimer -= dt;
        if (b.plantedTimer <= 0) {
          const pos = worldToScreen(b.wx, b.wy);
          spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 5, false);
          vfx.removeFx(b.fx);
          this.blades.splice(i, 1);
        }
      } else if (b.state === "recall") {
        // Blazing recall return back to the owner's current position
        b.wallGraceTimer = Math.max(0, b.wallGraceTimer - dt);
        const wizardPos = casterPositions?.get(b.ownerId);
        const targetPos = wizardPos ?? { wx: b.wx, wy: b.wy, sx: worldToScreen(b.wx, b.wy).sx, sy: worldToScreen(b.wx, b.wy).sy };
        const curPos = worldToScreen(b.wx, b.wy);
        const dfx = targetPos.sx - curPos.sx;
        const dfy = (targetPos.sy - curPos.sy) / ISO_SQUASH;
        const fLen = Math.hypot(dfx, dfy) || 1;
        const ux = dfx / fLen;
        const uy = dfy / fLen;

        b.vfx = ux * b.speed;
        b.vfy = uy * b.speed;
        b.zHeight += (16 - b.zHeight) * Math.min(1, 14 * dt);

        const prevWx = b.wx;
        const prevWy = b.wy;
        const delta = screenToWorld(b.vfx * dt, b.vfy * dt * ISO_SQUASH);
        b.wx += delta.wx;
        b.wy += delta.wy;

        let shatteredOnWall = false;
        if (b.wallGraceTimer <= 0) {
          for (const w of walls) {
            const hit = w.raycast(prevWx, prevWy, b.wx - prevWx, b.wy - prevWy, 0.12);
            if (hit && hit.t < 1) {
              b.wx = hit.hitWx + hit.nx * 0.1;
              b.wy = hit.hitWy + hit.ny * 0.1;
              shatteredOnWall = true;
              break;
            }
          }
        }

        const pos = worldToScreen(b.wx, b.wy);
        if (shatteredOnWall) {
          spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 8, true);
          vfx.removeFx(b.fx);
          this.blades.splice(i, 1);
          continue;
        }

        for (const d of dummies) {
          if (!ProjectileManager.canHit(b.ownerId, d) || b.hitDummies.has(d)) continue;
          if (Math.hypot(b.wx - d.wx, b.wy - d.wy) <= d.radius + 0.4) {
            b.hitDummies.add(d);
            d.takeDamage(b.recallDamage, ux, uy, true, "arcane");
            spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 9, true);
            onImpact(1.25, 0.28);
          }
        }

        const catchRadius = b.orbitPending ? 0.95 : 0.55;
        if (wizardPos && Math.hypot(wizardPos.wx - b.wx, wizardPos.wy - b.wy) <= catchRadius) {
          if (b.orbitPending) {
            b.state = "orbit";
            b.orbitPending = false;
            b.orbitTimer = 1.9;
            const dxF = pos.sx - targetPos.sx;
            const dyF = (pos.sy - targetPos.sy) / ISO_SQUASH;
            b.orbitAngle = Math.atan2(dyF, dxF);
            b.orbitRadius = Math.max(18, Math.min(40, Math.hypot(dxF, dyF)));
            b.fx.options.state = "recall";
            spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 6, true);
            onImpact(0.65, 0.1);
            continue;
          }
          spawnBladeSparks(targetPos.sx, targetPos.sy, 16, 6, true);
          vfx.removeFx(b.fx);
          this.blades.splice(i, 1);
          continue;
        }

        b.fx.options.x = Math.round(pos.sx);
        b.fx.options.y = Math.round(pos.sy - b.zHeight);
        b.fx.options.angle = Math.atan2(b.vfy * ISO_SQUASH, b.vfx);
        vfx.setSortY(b.fx, pos.sy);
      } else if (b.state === "orbit") {
        b.orbitTimer -= dt;
        const wizardPos = casterPositions?.get(b.ownerId);
        if (!wizardPos) {
          const pos = worldToScreen(b.wx, b.wy);
          spawnBladeSparks(pos.sx, pos.sy, b.zHeight, 6, true);
          vfx.removeFx(b.fx);
          this.blades.splice(i, 1);
          continue;
        }
        if (b.orbitTimer <= 0) {
          b.state = "recall";
          b.orbitPending = false;
          b.speed = 460;
          b.wallGraceTimer = 0.08;
          b.hitDummies.clear();
          b.fx.options.state = "recall";
          continue;
        }

        b.orbitAngle += 13.5 * dt;
        b.orbitRadius += (36 - b.orbitRadius) * Math.min(1, 10 * dt);
        const sx = wizardPos.sx + Math.cos(b.orbitAngle) * b.orbitRadius;
        const sy = wizardPos.sy + Math.sin(b.orbitAngle) * b.orbitRadius * ISO_SQUASH;
        const wPos = screenToWorld(sx, sy);
        b.wx = wPos.wx;
        b.wy = wPos.wy;
        b.zHeight = 14 + Math.sin(b.orbitAngle * 2 + b.orbitTimer * 5) * 2.5;

        const tanX = -Math.sin(b.orbitAngle) * b.orbitRadius * 13.5;
        const tanY = Math.cos(b.orbitAngle) * b.orbitRadius * 13.5;
        b.vfx = tanX;
        b.vfy = tanY;

        b.fx.options.x = Math.round(sx);
        b.fx.options.y = Math.round(sy - b.zHeight);
        b.fx.options.angle = Math.atan2(tanY * ISO_SQUASH, tanX);
        vfx.setSortY(b.fx, sy);

        for (const [dum, rem] of b.orbitDamageTimers) {
          if (rem - dt <= 0) b.orbitDamageTimers.delete(dum);
          else b.orbitDamageTimers.set(dum, rem - dt);
        }

        const tanLen = Math.hypot(tanX, tanY) || 1;
        const ux = tanX / tanLen;
        const uy = tanY / tanLen;
        for (const d of dummies) {
          if (!ProjectileManager.canHit(b.ownerId, d) || b.orbitDamageTimers.has(d)) continue;
          if (
            Math.hypot(b.wx - d.wx, b.wy - d.wy) <= d.radius + 0.42 &&
            !ProjectileManager.isBlockedByWall(b.wx, b.wy, d.wx, d.wy, walls, 0.05)
          ) {
            b.orbitDamageTimers.set(d, 0.24);
            d.takeDamage(14, ux, uy, true, "arcane");
            spawnBladeSparks(sx, sy, b.zHeight, 5, true);
            onImpact(0.55, 0);
          }
        }
      }
    }
  }

  getSmokeInteractors(): SmokeInteractor[] {
    const out: SmokeInteractor[] = this.fireballs.map((fb) => {
      const pos = worldToScreen(fb.wx, fb.wy);
      return {
        sx: pos.sx,
        sy: pos.sy - fb.zHeight * 0.5,
        groundSy: pos.sy,
        vx: fb.vfx,
        vy: fb.vfy * ISO_SQUASH,
        radius: 8 + fb.chargeLevel * 7,
        strength: 0.75 + fb.chargeLevel * 0.6,
      };
    });

    for (const v of this.twinFireballs) {
      const pos = worldToScreen(v.wx, v.wy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - v.zHeight * 0.5,
        groundSy: pos.sy,
        vx: v.vfx,
        vy: v.vfy * ISO_SQUASH,
        radius: 26,
        strength: 1.75,
      });
    }

    for (const lob of this.lobs) {
      if (lob.z > 24) continue;
      const pos = worldToScreen(lob.wx, lob.wy);
      const s = worldToScreen(lob.vwx, lob.vwy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - lob.z,
        groundSy: pos.sy,
        vx: s.sx,
        vy: s.sy,
        radius: 7,
        strength: 0.65,
      });
    }

    for (const flask of this.acidFlasks) {
      if (flask.z > 24) continue;
      const pos = worldToScreen(flask.wx, flask.wy);
      const s = worldToScreen(flask.vwx, flask.vwy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - flask.z,
        groundSy: pos.sy,
        vx: s.sx,
        vy: s.sy,
        radius: 7,
        strength: 0.6,
      });
    }

    for (const t of this.tornadoes) {
      const pos = worldToScreen(t.wx, t.wy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - 12,
        groundSy: pos.sy,
        vx: t.vfx * 1.4,
        vy: t.vfy * 1.4 * ISO_SQUASH,
        radius: 36,
        strength: 2.1,
      });
    }

    for (const orb of this.orbs) {
      const pos = worldToScreen(orb.wx, orb.wy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - orb.zHeight * 0.5,
        groundSy: pos.sy,
        vx: orb.vfx,
        vy: orb.vfy * ISO_SQUASH,
        radius: 12 + orb.chargeLevel * 6,
        strength: 0.85,
      });
    }

    for (const zone of this.electricZones) {
      const pos = worldToScreen(zone.wx, zone.wy);
      const frac = 1 - zone.life / zone.maxLife;
      out.push({
        sx: pos.sx,
        sy: pos.sy,
        groundSy: pos.sy,
        vx: Math.sin(zone.life * 7) * 18,
        vy: -14,
        radius: 26,
        strength: 0.45 * Math.min(1, frac * 2),
      });
    }

    for (const card of this.cards) {
      const pos = worldToScreen(card.wx, card.wy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - card.zHeight * 0.5,
        groundSy: pos.sy,
        vx: card.ux * card.speed,
        vy: card.uy * card.speed * ISO_SQUASH,
        radius: 7,
        strength: 0.7,
      });
    }

    for (const ring of this.rings) {
      const pos = worldToScreen(ring.wx, ring.wy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - ring.zHeight * 0.5,
        groundSy: pos.sy,
        vx: ring.vfx,
        vy: ring.vfy * ISO_SQUASH,
        radius: 9 + ring.bounces * 1.5,
        strength: 0.85,
      });
    }

    for (const b of this.blades) {
      if (b.state === "planted_ground" || b.state === "planted_wall") continue;
      const pos = worldToScreen(b.wx, b.wy);
      out.push({
        sx: pos.sx,
        sy: pos.sy - b.zHeight * 0.5,
        groundSy: pos.sy,
        vx: b.vfx,
        vy: b.vfy * ISO_SQUASH,
        radius: b.state === "orbit" ? 10 : b.state === "recall" ? 9 : 7,
        strength: b.state === "orbit" ? 1.1 : b.state === "recall" ? 1.05 : 0.7,
      });
    }

    return out;
  }

  renderFloorGlow(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
    casterPositions?: ReadonlyMap<string, { sx: number; sy: number }>,
    walls?: readonly StoneWall[],
    localOwnerId?: string,
  ): void {
    if (
      this.fireballs.length === 0 &&
      this.twinFireballs.length === 0 &&
      this.lobs.length === 0 &&
      this.acidFlasks.length === 0 &&
      this.acidPools.length === 0 &&
      this.miasmaZones.length === 0 &&
      this.tornadoes.length === 0 &&
      this.electricZones.length === 0 &&
      this.orbs.length === 0 &&
      this.cards.length === 0 &&
      this.rings.length === 0 &&
      this.blades.length === 0
    ) {
      return;
    }

    const flicker = 0.88 + 0.12 * Math.sin(timeSec * 28);
    for (const fb of this.fireballs) {
      const pos = worldToScreen(fb.wx, fb.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = (11 + fb.chargeLevel * 12) * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, 1.5 * scale, 0, 0, glowR);
      grad.addColorStop(0, `rgba(255, 145, 48, ${(0.26 + fb.chargeLevel * 0.18) * flicker})`);
      grad.addColorStop(0.55, `rgba(240, 72, 24, ${(0.1 + fb.chargeLevel * 0.08) * flicker})`);
      grad.addColorStop(1, "rgba(240, 72, 24, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Intense orange-gold floor underglow beneath Twin Fireball Vortices
    for (const v of this.twinFireballs) {
      const pos = worldToScreen(v.wx, v.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = 46 * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, 2 * scale, 0, 0, glowR);
      grad.addColorStop(0, `rgba(255, 210, 74, ${(0.34 * flicker).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(255, 110, 20, ${(0.18 * flicker).toFixed(3)})`);
      grad.addColorStop(1, "rgba(240, 72, 24, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle magenta-violet floor glint beneath spinning Arcana cards
    for (const card of this.cards) {
      const pos = worldToScreen(card.wx, card.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = 8.5 * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, scale, 0, 0, glowR);
      grad.addColorStop(0, `rgba(218, 118, 255, ${(0.24 * flicker).toFixed(3)})`);
      grad.addColorStop(1, "rgba(168, 56, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Vibrant orchid-magenta floor glow beneath spinning Ricochet Rings
    for (const ring of this.rings) {
      if (ring.loopVolleyId !== null) {
        const group = this.blades
          .filter(
            (b) =>
              b.ownerId === ring.ownerId &&
              b.volleyId === ring.loopVolleyId &&
              (b.state === "planted_ground" || b.state === "planted_wall"),
          )
          .sort((a, b) => a.bladeIndex - b.bladeIndex);
        if (group.length >= 2) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.setLineDash([3 * scale, 2.5 * scale]);
          ctx.lineDashOffset = -timeSec * 52 * scale;
          ctx.strokeStyle = `rgba(255, 206, 138, ${(0.62 * flicker).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, scale * 0.7);
          ctx.beginPath();
          for (let k = 0; k < group.length; k++) {
            const p = worldToScreen(group[k].wx, group[k].wy);
            const lx = Math.round((p.sx - camX) * scale);
            const ly = Math.round((p.sy - camY) * scale);
            if (k === 0) ctx.moveTo(lx, ly);
            else ctx.lineTo(lx, ly);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }

      const pos = worldToScreen(ring.wx, ring.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = (10.5 + ring.bounces * 1.5) * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, scale, 0, 0, glowR);
      grad.addColorStop(
        0,
        ring.bounces > 0
          ? `rgba(255, 198, 255, ${(0.3 * flicker).toFixed(3)})`
          : `rgba(232, 102, 255, ${(0.26 * flicker).toFixed(3)})`,
      );
      grad.addColorStop(1, "rgba(182, 48, 232, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Recall Blade floor glow & live spirit tether lines back to the owning wizard
    if (this.blades.length > 0) {
      for (const b of this.blades) {
        const bPos = worldToScreen(b.wx, b.wy);
        const bx = Math.round((bPos.sx - camX) * scale);
        const by = Math.round((bPos.sy - camY) * scale);
        const glowR = (b.state === "recall" || b.state === "orbit" ? 11.5 : 8.5) * scale;

        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(1, ISO_SQUASH);
        const grad = ctx.createRadialGradient(0, 0, scale, 0, 0, glowR);
        grad.addColorStop(
          0,
          b.state === "recall" || b.state === "orbit"
            ? `rgba(255, 168, 255, ${(0.32 * flicker).toFixed(3)})`
            : `rgba(178, 86, 255, ${(0.24 * flicker).toFixed(3)})`,
        );
        grad.addColorStop(1, "rgba(140, 44, 255, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const wizardPos = casterPositions?.get(b.ownerId);
        const wizW = wizardPos ? screenToWorld(wizardPos.sx, wizardPos.sy) : null;
        if (
          (!localOwnerId || b.ownerId === localOwnerId) &&
          (b.state === "planted_ground" || b.state === "planted_wall") &&
          wizardPos &&
          wizW
        ) {
          const blocked =
            walls && walls.length > 0
              ? ProjectileManager.isBlockedByWall(b.wx, b.wy, wizW.wx, wizW.wy, walls, 0.05)
              : false;
          const wx = Math.round((wizardPos.sx - camX) * scale);
          const wy = Math.round((wizardPos.sy - camY) * scale);

          ctx.save();
          ctx.lineCap = "round";
          ctx.setLineDash([2.8 * scale, 2.8 * scale]);
          ctx.lineDashOffset = timeSec * 30 * scale;
          ctx.strokeStyle = blocked
            ? "rgba(175, 76, 130, 0.24)"
            : `rgba(222, 132, 255, ${(0.58 * flicker).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, scale * 0.55);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(wx, wy);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Electric plasma underglow beneath lingering Storm Detonation zones
    for (const zone of this.electricZones) {
      const lifeFrac = zone.life / zone.maxLife;
      const fade = lifeFrac > 0.75 ? Math.max(0, (1 - lifeFrac) / 0.25) : 1;
      const pos = worldToScreen(zone.wx, zone.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = 52 * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, 2 * scale, 0, 0, glowR);
      grad.addColorStop(0, `rgba(128, 232, 255, ${(0.24 * flicker * fade).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(79, 107, 255, ${(0.14 * flicker * fade).toFixed(3)})`);
      grad.addColorStop(1, "rgba(79, 107, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Electric plasma underglow beneath drifting Storm Orbs
    for (const orb of this.orbs) {
      const s = orb.scale;
      if (s <= 0.02) continue;
      const pos = worldToScreen(orb.wx, orb.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = (15 + orb.chargeLevel * 10) * s * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, Math.max(1, 1.5 * s * scale), 0, 0, glowR);
      grad.addColorStop(
        0,
        `rgba(128, 232, 255, ${(0.28 + orb.chargeLevel * 0.12) * flicker * s})`,
      );
      grad.addColorStop(
        0.55,
        `rgba(56, 134, 255, ${(0.12 + orb.chargeLevel * 0.06) * flicker * s})`,
      );
      grad.addColorStop(1, "rgba(56, 134, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp floor shadow & faint warm underglow beneath high-arcing Molten Lobs
    for (const lob of this.lobs) {
      const pos = worldToScreen(lob.wx, lob.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const altScale = Math.max(0.45, 1 - lob.z / 95);
      const baseR = (lob.isSubDroplet ? 3.2 : 5.2 + lob.chargeLevel * 2.2) * altScale * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      ctx.fillStyle = `rgba(6, 8, 16, ${(0.44 * altScale).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.fill();

      const gR = baseR * 1.9;
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, gR);
      grad.addColorStop(0, `rgba(255, 120, 32, ${(0.22 * altScale * flicker).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255, 72, 16, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, gR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp floor shadow & faint toxic green glow beneath arcing Acid Flasks
    for (const flask of this.acidFlasks) {
      const pos = worldToScreen(flask.wx, flask.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const altScale = Math.max(0.45, 1 - flask.z / 95);
      const baseR = (flask.isSubDroplet ? 3.0 : 5.0 + flask.chargeLevel * 1.8) * altScale * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      ctx.fillStyle = `rgba(6, 12, 8, ${(0.42 * altScale).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.fill();

      const gR = baseR * 1.85;
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, gR);
      grad.addColorStop(0, `rgba(98, 255, 76, ${(0.2 * altScale * flicker).toFixed(3)})`);
      grad.addColorStop(1, "rgba(32, 184, 58, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, gR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Unified seamless liquid acid layer (O(N), batched paths, zero per-frame gradients/raycasts)
    if (this.acidPools.length > 0) {
      this.renderUnifiedAcidLayer(ctx, camX, camY, scale, timeSec, walls);
    }

    // Toxic emerald floor tint beneath billowing Miasma Clouds
    for (const zone of this.miasmaZones) {
      if (zone.smoking || zone.dispersing) continue;
      const lifeFrac = zone.life / zone.maxLife;
      const fade = lifeFrac > 0.75 ? Math.max(0, (1 - lifeFrac) / 0.25) : 1;
      const pos = worldToScreen(zone.wx, zone.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const glowR = zone.radiusW * 22.6 * scale;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      const grad = ctx.createRadialGradient(0, 0, 3 * scale, 0, 0, glowR);
      if (zone.ignited) {
        grad.addColorStop(0, `rgba(255, 146, 42, ${(0.34 * flicker).toFixed(3)})`);
        grad.addColorStop(1, "rgba(212, 54, 16, 0)");
      } else {
        grad.addColorStop(0, `rgba(62, 232, 148, ${(0.16 * flicker * fade).toFixed(3)})`);
        grad.addColorStop(1, "rgba(18, 112, 68, 0)");
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Swirling suction ring on the floor beneath active Wind Tornadoes
    for (const t of this.tornadoes) {
      const fade = t.life > t.maxLife - 0.8 ? Math.max(0, (t.maxLife - t.life) / 0.8) : 1;
      const pos = worldToScreen(t.wx, t.wy);
      const sx = Math.round((pos.sx - camX) * scale);
      const sy = Math.round((pos.sy - camY) * scale);
      const ringR = t.pullRadiusW * 22.6 * scale;
      const hasGas = t.absorbedGases.length > 0;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ISO_SQUASH);
      ctx.strokeStyle = hasGas
        ? `rgba(64, 232, 148, ${(0.34 * fade * flicker).toFixed(3)})`
        : `rgba(148, 245, 240, ${(0.26 * fade * flicker).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, scale * 0.75);
      ctx.setLineDash([4 * scale, 4 * scale]);
      ctx.lineDashOffset = -timeSec * 36 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private startMiasmaIgnition(
    zone: MiasmaZone,
    igniterOwnerId: string,
    walls: readonly StoneWall[],
    staggerDelay = 0,
  ): void {
    if (zone.ignited || zone.smoking || zone.dispersing) return;
    zone.ignited = true;
    zone.igniterOwnerId = igniterOwnerId;
    zone.igniteTimer = -staggerDelay;
    zone.fx.options.ignited = true;
    zone.fx.options.igniteFrac = 0;

    // Chain-ignite overlapping neighboring Miasma Clouds with a tiny cascade stagger
    for (const other of this.miasmaZones) {
      if (other === zone || other.ignited || other.smoking) continue;
      if (
        Math.hypot(other.wx - zone.wx, other.wy - zone.wy) <=
          zone.radiusW + other.radiusW + 0.5 &&
        !ProjectileManager.isBlockedByWall(zone.wx, zone.wy, other.wx, other.wy, walls, 0.05)
      ) {
        this.startMiasmaIgnition(other, igniterOwnerId, walls, staggerDelay + 0.015);
      }
    }
  }

  private detonateMiasmaZone(
    index: number,
    igniterOwnerId: string,
    world: IsoWorld,
    vfx: VfxManager,
    smoke: SmokeManager | undefined,
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    onImpact: (shakeMag: number, chargeLevel: number) => void,
  ): void {
    const zone = this.miasmaZones[index];
    if (!zone) return;
    // Transition the swollen explosive cloud into a spreading gray smoke cloud instead of popping out
    zone.ignited = false;
    zone.smoking = true;
    zone.smokeTimer = 0;
    zone.fx.options.ignited = false;
    zone.fx.options.smoking = true;
    zone.fx.options.smokeFrac = 0;

    const pos = worldToScreen(zone.wx, zone.wy);
    const blastRadius = zone.radiusW * 1.38;

    vfx.spawnFireImpact(pos.sx, pos.sy, 2.0, pos.sy + 2, 1.15, 28, walls);
    vfx.spawnGroundFire(pos.sx, pos.sy, 1.85, pos.sy, walls);
    smoke?.applyBlast(pos.sx, pos.sy, 96, 560, walls);
    smoke?.spawnImpactSmoke(pos.sx, pos.sy, 2.1, walls);
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + 0.4;
      const sxW = zone.wx + Math.cos(ang) * zone.radiusW * 0.65;
      const syW = zone.wy + Math.sin(ang) * zone.radiusW * 0.65;
      if (!ProjectileManager.isBlockedByWall(zone.wx, zone.wy, sxW, syW, walls, 0.08)) {
        const sPos = worldToScreen(sxW, syW);
        smoke?.spawnImpactSmoke(sPos.sx, sPos.sy, 1.55, walls);
      }
    }

    for (let k = 0; k < 32; k++) {
      const ang = (k / 32) * Math.PI * 2 + Math.random() * 0.35;
      const sp = 48 + Math.random() * 72;
      world.spawnDust(
        pos.sx + (Math.random() - 0.5) * 12,
        pos.sy - 6 - Math.random() * 10,
        Math.cos(ang) * sp,
        Math.sin(ang) * sp * 0.55 - 20 - Math.random() * 24,
        k % 4 === 0
          ? "#ffffff"
          : k % 3 === 0
            ? "#fff3b0"
            : k % 2 === 0
              ? "#ffae34"
              : "#ff5a14",
      );
    }

    for (const d of dummies) {
      if (!ProjectileManager.canHit(igniterOwnerId, d)) continue;
      if (
        Math.hypot(d.wx - zone.wx, d.wy - zone.wy) <= d.radius + blastRadius &&
        !ProjectileManager.isBlockedByWall(zone.wx, zone.wy, d.wx, d.wy, walls, 0.05)
      ) {
        const dPos = worldToScreen(d.wx, d.wy);
        const dfx = dPos.sx - pos.sx;
        const dfy = (dPos.sy - pos.sy) / ISO_SQUASH;
        const dLen = Math.hypot(dfx, dfy) || 1;
        d.takeDamage(20, dfx / dLen, dfy / dLen, true, "fire");
        d.applyBurn(2.6, 5);
      }
    }

    onImpact(2.3, 0.9);
  }

  private igniteMiasmaAt(
    wx: number,
    wy: number,
    extraR: number,
    igniterOwnerId: string,
    _world: IsoWorld,
    _vfx: VfxManager,
    _smoke: SmokeManager | undefined,
    _dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    _onImpact: (shakeMag: number, chargeLevel: number) => void,
  ): boolean {
    let ignitedAny = false;
    for (const zone of this.miasmaZones) {
      if (zone.ignited || zone.smoking || zone.dispersing) continue;
      if (
        Math.hypot(wx - zone.wx, wy - zone.wy) <= zone.radiusW + extraR &&
        !ProjectileManager.isBlockedByWall(wx, wy, zone.wx, zone.wy, walls, 0.05)
      ) {
        this.startMiasmaIgnition(zone, igniterOwnerId, walls);
        ignitedAny = true;
      }
    }
    return ignitedAny;
  }

  igniteMiasmaInCone(
    originWx: number,
    originWy: number,
    casterSx: number,
    casterSy: number,
    dirFx: number,
    dirFy: number,
    coneRangePx: number,
    startHalfW: number,
    endHalfW: number,
    igniterOwnerId: string,
    _world: IsoWorld,
    _vfx: VfxManager,
    _smoke: SmokeManager | undefined,
    _dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    _onImpact: (shakeMag: number, chargeLevel: number) => void,
  ): void {
    for (const zone of this.miasmaZones) {
      if (zone.ignited || zone.smoking || zone.dispersing) continue;
      const zPos = worldToScreen(zone.wx, zone.wy);
      const dxF = zPos.sx - casterSx;
      const dyF = (zPos.sy - casterSy) / ISO_SQUASH;
      const proj = dxF * dirFx + dyF * dirFy;
      const cloudPx = zone.radiusW * 22.6;
      if (proj < -cloudPx * 0.35 || proj > coneRangePx + cloudPx * 0.75) continue;
      const clampedProj = Math.max(0, Math.min(coneRangePx, proj));
      const maxHalfW =
        startHalfW + (clampedProj / coneRangePx) * (endHalfW - startHalfW) + cloudPx * 0.65;
      const perp = Math.abs(dxF * -dirFy + dyF * dirFx);
      if (perp > maxHalfW) continue;
      if (ProjectileManager.isBlockedByWall(originWx, originWy, zone.wx, zone.wy, walls, 0.05)) {
        continue;
      }
      this.startMiasmaIgnition(zone, igniterOwnerId, walls);
    }
  }

  disperseMiasmaInCone(
    originWx: number,
    originWy: number,
    casterSx: number,
    casterSy: number,
    dirFx: number,
    dirFy: number,
    coneRangePx: number,
    startHalfW: number,
    endHalfW: number,
    walls: readonly StoneWall[],
    world: IsoWorld,
    pullInward = false,
  ): void {
    for (const zone of this.miasmaZones) {
      if (zone.smoking || zone.dispersing) continue;
      const zPos = worldToScreen(zone.wx, zone.wy);
      const dxF = zPos.sx - casterSx;
      const dyF = (zPos.sy - casterSy) / ISO_SQUASH;
      const proj = dxF * dirFx + dyF * dirFy;
      const cloudPx = zone.radiusW * 22.6;
      if (proj < -cloudPx * 0.35 || proj > coneRangePx + cloudPx * 0.75) continue;
      const clampedProj = Math.max(0, Math.min(coneRangePx, proj));
      const maxHalfW =
        startHalfW + (clampedProj / coneRangePx) * (endHalfW - startHalfW) + cloudPx * 0.65;
      const perp = Math.abs(dxF * -dirFy + dyF * dirFx);
      if (perp > maxHalfW) continue;
      if (ProjectileManager.isBlockedByWall(originWx, originWy, zone.wx, zone.wy, walls, 0.05)) {
        continue;
      }

      // Neutralize poison damage & blow the green gas cloud away harmlessly (no heat/explosion)
      zone.ignited = false;
      zone.smoking = false;
      zone.dispersing = true;
      zone.tickDamage = 0;
      zone.smokeTimer = 0;
      zone.smokeDuration = 0.48;
      zone.fx.options.ignited = false;
      zone.fx.options.smoking = false;
      zone.fx.options.dispersing = true;
      zone.fx.options.disperseFrac = 0;
      const windSign = pullInward ? -1 : 1;
      zone.fx.options.disperseDx = dirFx * windSign;
      zone.fx.options.disperseDy = dirFy * windSign;

      for (let k = 0; k < 7; k++) {
        world.spawnDust(
          zPos.sx + (Math.random() - 0.5) * 14,
          zPos.sy - 6 - Math.random() * 8,
          dirFx * windSign * (48 + Math.random() * 42) + (Math.random() - 0.5) * 20,
          dirFy * windSign * (48 + Math.random() * 42) * ISO_SQUASH - 10,
          k % 2 === 0 ? "#c8fff9" : "#6ee8b8",
        );
      }
    }
  }

  spawnTornado(
    startWx: number,
    startWy: number,
    dirFx: number,
    dirFy: number,
    vfx: VfxManager,
    ownerId = "local",
    forcedId?: number,
  ): number {
    const id = forcedId ?? this.nextTornadoId++;
    const len = Math.hypot(dirFx, dirFy) || 1;
    const ux = dirFx / len;
    const uy = dirFy / len;
    const speed = 56;
    const pos = worldToScreen(startWx, startWy);
    const fx = vfx.spawnWindTornado(pos.sx, pos.sy, pos.sy);
    this.tornadoes.push({
      id,
      ownerId,
      wx: startWx,
      wy: startWy,
      vfx: ux * speed,
      vfy: uy * speed,
      dirFx: ux,
      dirFy: uy,
      controlled: true,
      steerTargetWx: startWx + ux * 2,
      steerTargetWy: startWy + uy * 2,
      hasSteerTarget: false,
      steerHeartbeat: 0.25,
      pullRadiusW: 2.05,
      life: 0,
      maxLife: 6.2,
      absorbedGases: [],
      gasTickTimer: 0.35,
      hasSmoke: false,
      fx,
    });
    return id;
  }

  steerTornado(tornadoId: number, targetWx: number, targetWy: number, ownerId = "local"): boolean {
    const t = this.tornadoes.find(
      (item) => item.id === tornadoId && item.ownerId === ownerId && item.controlled,
    );
    if (!t) return false;
    t.steerTargetWx = targetWx;
    t.steerTargetWy = targetWy;
    t.hasSteerTarget = true;
    t.steerHeartbeat = 0.25;
    return true;
  }

  releaseTornado(tornadoId: number, ownerId = "local"): void {
    const t = this.tornadoes.find((item) => item.id === tornadoId && item.ownerId === ownerId);
    if (t) {
      t.controlled = false;
    }
  }

  private renderUnifiedAcidLayer(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
    walls?: readonly StoneWall[],
  ): void {
    const artW = Math.max(1, Math.ceil(ctx.canvas.width / scale));
    const artH = Math.max(1, Math.ceil(ctx.canvas.height / scale));
    if (!this.acidLayerCanvas) {
      this.acidLayerCanvas = document.createElement("canvas");
      this.acidLayerCtx = this.acidLayerCanvas.getContext("2d");
    }
    const lctx = this.acidLayerCtx;
    if (!lctx) return;

    if (this.acidLayerCanvas.width !== artW || this.acidLayerCanvas.height !== artH) {
      this.acidLayerCanvas.width = artW;
      this.acidLayerCanvas.height = artH;
    }

    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, artW, artH);

    interface PoolNode {
      pool: AcidPool;
      sx: number;
      uvy: number;
      r: number;
    }

    const nodes: PoolNode[] = [];
    const nodeById = new Map<number, PoolNode>();
    for (const pool of this.acidPools) {
      const grow = Math.min(1, pool.life / 0.12);
      const fade =
        pool.life > pool.maxLife - 0.75
          ? Math.max(0, (pool.maxLife - pool.life) / 0.75)
          : 1;
      const wobble = 1 + 0.045 * Math.sin(timeSec * 3.8 + pool.seed);
      const r = pool.radiusW * 22.6 * grow * fade * wobble;
      if (r <= 1.2) continue;
      const pos = worldToScreen(pool.wx, pool.wy);
      const node: PoolNode = {
        pool,
        sx: pos.sx - camX,
        uvy: (pos.sy - camY) / ISO_SQUASH,
        r,
      };
      nodes.push(node);
      nodeById.set(pool.id, node);
    }
    if (nodes.length === 0) return;

    interface PoolBridge {
      ax: number;
      ay: number;
      bx: number;
      by: number;
    }
    const bridges: PoolBridge[] = [];
    let avgBridgeR = 0;
    for (const a of nodes) {
      for (const linkId of a.pool.links) {
        const b = nodeById.get(linkId);
        if (!b) continue;
        bridges.push({ ax: a.sx, ay: a.uvy, bx: b.sx, by: b.uvy });
        avgBridgeR += Math.min(a.r, b.r) * 0.92;
      }
    }
    if (bridges.length > 0) {
      avgBridgeR /= bridges.length;
    }

    const drawPass = (color: string, extraR: number, rScale: number): void => {
      lctx.fillStyle = color;
      lctx.beginPath();
      for (const n of nodes) {
        const rr = n.r * rScale + extraR;
        if (rr <= 0.4) continue;
        lctx.moveTo(n.sx + rr, n.uvy);
        lctx.arc(n.sx, n.uvy, rr, 0, Math.PI * 2);
      }
      lctx.fill();

      if (bridges.length > 0) {
        const brR = avgBridgeR * rScale + extraR;
        if (brR > 0.4) {
          lctx.strokeStyle = color;
          lctx.lineCap = "round";
          lctx.lineWidth = brR * 2;
          lctx.beginPath();
          for (const br of bridges) {
            lctx.moveTo(br.ax, br.ay);
            lctx.lineTo(br.bx, br.by);
          }
          lctx.stroke();
        }
      }
    };

    lctx.save();
    lctx.scale(1, ISO_SQUASH);
    const glowPulse = 0.88 + 0.12 * Math.sin(timeSec * 6.5);
    drawPass(`rgba(52, 235, 62, ${(0.14 * glowPulse).toFixed(3)})`, 7.5, 1.0);
    drawPass(`rgba(128, 255, 78, ${(0.28 * glowPulse).toFixed(3)})`, 3.2, 1.0);
    drawPass("#0c3816", 1.3, 1.0);
    drawPass("#1b8c34", 0, 1.0);
    drawPass("#4ef046", 0, 0.72);
    drawPass("#9eff5e", 0, 0.42);
    lctx.restore();

    // Animated popping acid bubbles on the surface of the unified slick
    for (const n of nodes) {
      if (n.r < 4.5) continue;
      const baseY = n.uvy * ISO_SQUASH;
      for (let k = 0; k < 2; k++) {
        const phase = timeSec * (1.7 + k * 0.4) + n.pool.seed + k * 2.3;
        const cycle = phase - Math.floor(phase);
        const ang = n.pool.seed * 1.9 + k * 2.7 + Math.floor(phase) * 2.1;
        const dist = (0.18 + k * 0.24) * n.r * 0.6;
        const bx = Math.round(n.sx + Math.cos(ang) * dist);
        const by = Math.round(baseY + Math.sin(ang) * dist * ISO_SQUASH);
        if (cycle < 0.76) {
          const u = cycle / 0.76;
          const br = 0.7 + u * 1.25;
          lctx.fillStyle = "#105922";
          lctx.beginPath();
          lctx.arc(bx, by, br + 0.6, 0, Math.PI * 2);
          lctx.fill();
          lctx.fillStyle = u > 0.55 ? "#dcff8f" : "#9eff5e";
          lctx.beginPath();
          lctx.arc(bx, by, br, 0, Math.PI * 2);
          lctx.fill();
          lctx.fillStyle = "#ffffff";
          lctx.fillRect(Math.round(bx - br * 0.4), Math.round(by - br * 0.4), 1, 1);
        } else {
          // Tiny popping burst ring
          const popU = (cycle - 0.76) / 0.24;
          lctx.strokeStyle = `rgba(218, 255, 140, ${(1 - popU).toFixed(2)})`;
          lctx.lineWidth = 1;
          lctx.beginPath();
          lctx.arc(bx, by, 1.8 + popU * 1.8, 0, Math.PI * 2);
          lctx.stroke();
        }
      }
    }

    // Clip seamlessly around solid stone wall bases
    if (walls && walls.length > 0) {
      lctx.save();
      lctx.globalCompositeOperation = "destination-out";
      lctx.fillStyle = "#000000";
      for (const w of walls) {
        const c0 = worldToScreen(w.minWx, w.minWy);
        const c1 = worldToScreen(w.maxWx, w.minWy);
        const c2 = worldToScreen(w.maxWx, w.maxWy);
        const c3 = worldToScreen(w.minWx, w.maxWy);
        lctx.beginPath();
        lctx.moveTo(c0.sx - camX, c0.sy - camY);
        lctx.lineTo(c1.sx - camX, c1.sy - camY);
        lctx.lineTo(c2.sx - camX, c2.sy - camY);
        lctx.lineTo(c3.sx - camX, c3.sy - camY);
        lctx.closePath();
        lctx.fill();
      }
      lctx.restore();
    }

    // Rising toxic green gas wisps drifting above the acid slick
    for (const n of nodes) {
      if (n.r < 4.5) continue;
      const baseY = n.uvy * ISO_SQUASH;
      const gPhase = timeSec * 0.95 + n.pool.seed * 0.6;
      const gCycle = gPhase - Math.floor(gPhase);
      const ang = n.pool.seed * 2.3 + Math.floor(gPhase) * 1.7;
      const dist = 0.35 * n.r * 0.55;
      const gx = n.sx + Math.cos(ang) * dist + Math.sin(timeSec * 3.2 + n.pool.seed) * 1.4;
      const gy = baseY + Math.sin(ang) * dist * ISO_SQUASH - 1.5 - gCycle * 10.5;
      const gr = 1.6 + gCycle * 2.2;
      const alpha = Math.sin(gCycle * Math.PI) * 0.32;
      if (alpha <= 0.02) continue;
      lctx.fillStyle = `rgba(116, 255, 138, ${alpha.toFixed(3)})`;
      lctx.beginPath();
      lctx.arc(gx, gy, gr, 0, Math.PI * 2);
      lctx.fill();
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.88;
    ctx.drawImage(this.acidLayerCanvas, 0, 0, artW, artH, 0, 0, artW * scale, artH * scale);
    ctx.restore();
  }
}
