import type { PixelFxInstance } from "@pixelfx/core/index.js";
import type {
  CrystalAnchor,
  CrystalAnchors,
  CrystalColor,
  LoadedStack,
  StackRenderer,
} from "../engine/stackRenderer";
import type { VfxManager } from "../engine/vfx";
import { MiniDemon } from "./demon";
import type { ProjectileManager } from "./projectiles";
import type { StrawDummy } from "./dummy";
import type { SmokeInteractor, SmokeManager } from "./smoke";
import type { StoneWall } from "./wall";
import {
  SPELLS,
  type HandSide,
  type ShiftAbilityId,
  type SpellId,
  type SpellModeDef,
  type SpellModeId,
} from "./spells";
import { ISO_SQUASH, screenToWorld, worldToScreen, type IsoWorld } from "./world";

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  shiftPressed: boolean;
  leftFireHeld: boolean;
  rightFireHeld: boolean;
  leftFireTapped: boolean;
  rightFireTapped: boolean;
  mouseScreenX: number;
  mouseScreenY: number;
  hasMouseMoved: boolean;
}

export interface CastStacks {
  left: LoadedStack[];
  right: LoadedStack[];
  both: LoadedStack[];
}

export interface HandHudState {
  spell: SpellId;
  modeId: SpellModeId | null;
  modeLabel: string | null;
  capacity: number;
  maxCapacity: number;
  chargeLevel: number;
  isCharging: boolean;
  isChanneling: boolean;
}

interface HandState {
  spell: SpellId;
  modeIndex: number;
  capacity: number;
  regenDelayTimer: number;
  isCharging: boolean;
  isChanneling: boolean;
  beamTimer: number;
  beamDamageTimer: number;
  beamTargetSx: number;
  beamTargetSy: number;
  grabbedOrbId: number | null;
  chargeLevel: number;
  cooldown: number;
  poseTimer: number;
  chargeFx: PixelFxInstance | null;
  beamFx: PixelFxInstance | null;
  flameFx: PixelFxInstance | null;
  sparkFx: PixelFxInstance | null;
  curveRawPoints: Array<{ sx: number; sy: number }>;
  curveLocked: boolean;
}

interface Afterimage {
  sx: number;
  sy: number;
  turn: number;
  frameIndex: number;
  tintHex: string;
  spacing: number;
  life: number;
  maxLife: number;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function createHandState(initialSpell: SpellId): HandState {
  const def = SPELLS[initialSpell];
  return {
    spell: initialSpell,
    modeIndex: 0,
    capacity: def.maxCapacity,
    regenDelayTimer: 0,
    isCharging: false,
    isChanneling: false,
    beamTimer: 0,
    beamDamageTimer: 0,
    beamTargetSx: 0,
    beamTargetSy: 0,
    grabbedOrbId: null,
    chargeLevel: 0,
    cooldown: 0,
    poseTimer: 0,
    chargeFx: null,
    beamFx: null,
    flameFx: null,
    sparkFx: null,
    curveRawPoints: [],
    curveLocked: false,
  };
}

export class Wizard {
  /** Ground-plane tile coordinates inside the isometric diamond [-half, +half]. */
  wx: number;
  wy: number;
  /** Velocity in un-squashed screen-plane art pixels / sec. */
  vx = 0;
  vy = 0;
  /** Stack rotation in radians (0 = front/+y faces down, -PI/2 = right). */
  turn = 0;
  turntableMode = false;

  /** Tile margin from outer edge of the isometric platform. */
  readonly tileMargin = 0.72;
  readonly maxSpeed = 112;
  readonly accel = 980;
  readonly friction = 11;

  readonly blinkDistance = 92;
  readonly blinkMaxCooldown = 1.4;
  blinkCooldown = 0;
  readonly cloakMaxDuration = 5.0;
  readonly cloakMaxCooldown = 4.0;
  isCloaked = false;
  cloakTimer = 0;
  cloakCooldown = 0;
  private cloakAlpha = 1.0;
  readonly timeDeployDuration = 0.45;
  readonly timeRewindDuration = 0.14;
  readonly timeMaxCooldown = 5.5;
  timeMarkActive = false;
  timeDeployTimer = 0;
  timeCooldown = 0;
  private timeMarkWx = 0;
  private timeMarkWy = 0;
  private timeMarkFx: PixelFxInstance | null = null;
  private timeRewindAnimTime = 0;
  private timeRewindStartWx = 0;
  private timeRewindStartWy = 0;
  private readonly timeRewindTrailCount = 8;
  private timeRewindTrailSpawned = 0;
  private timeColorTimer = 0;
  readonly maxDemons = 3;
  readonly demonMaxCooldown = 2.2;
  demonCooldown = 0;
  private demons: MiniDemon[] = [];
  private shiftAbility: ShiftAbilityId = "blink";

  private leftHand: HandState = createHandState("fireball");
  private rightHand: HandState = createHandState("fireball");
  private dualFlameSmokeAcc = 0;

  private readonly blinkAnimDuration = 0.095;
  private readonly blinkColorDuration = 0.26;
  private blinkAnimTime = 0;
  private blinkColorTimer = 0;
  private blinkStartWx = 0;
  private blinkStartWy = 0;
  private blinkEndWx = 0;
  private blinkEndWy = 0;
  private blinkTrailCount = 6;
  private blinkTrailSpawned = 0;

  private walkPhase = 0;
  private dustTimer = 0;
  private currentFrame = 0;
  private afterimages: Afterimage[] = [];

  private readonly lobThrowDuration = 0.34;
  private lobThrowTimer = 0;
  private lobThrowDirFx = 0;
  private lobThrowDirFy = 0;

  private crystalAnchors: {
    idle?: CrystalAnchors;
    castLeft?: CrystalAnchors;
    castRight?: CrystalAnchors;
    castBoth?: CrystalAnchors;
  } = {};

  setCrystalAnchors(
    idle: CrystalAnchors | undefined,
    castLeft: CrystalAnchors | undefined,
    castRight: CrystalAnchors | undefined,
    castBoth: CrystalAnchors | undefined,
  ): void {
    this.crystalAnchors = { idle, castLeft, castRight, castBoth };
  }

  constructor(startWx = 0, startWy = 0) {
    this.wx = startWx;
    this.wy = startWy;
  }

  get sx(): number {
    return worldToScreen(this.wx, this.wy).sx;
  }

  get sy(): number {
    return worldToScreen(this.wx, this.wy).sy;
  }

  get isBlinking(): boolean {
    return this.blinkAnimTime > 0 || this.timeRewindAnimTime > 0;
  }

  getHandSpell(side: HandSide): SpellId {
    return (side === "left" ? this.leftHand : this.rightHand).spell;
  }

  getShiftAbility(): ShiftAbilityId {
    return this.shiftAbility;
  }

  get demonCount(): number {
    return this.demons.length;
  }

  getDemons(): readonly MiniDemon[] {
    return this.demons;
  }

  setShiftAbility(id: ShiftAbilityId, vfx?: VfxManager): void {
    this.shiftAbility = id;
    this.isCloaked = false;
    this.cloakTimer = 0;
    this.cloakCooldown = 0;
    this.demons = [];
    this.demonCooldown = 0;
    if (this.timeMarkFx && vfx) {
      vfx.removeFx(this.timeMarkFx);
    }
    this.timeMarkFx = null;
    this.timeMarkActive = false;
    this.timeDeployTimer = 0;
    this.timeCooldown = 0;
    this.timeRewindAnimTime = 0;
    this.timeColorTimer = 0;
    if (id === "none") {
      this.blinkCooldown = 0;
    }
  }

  private spawnCloakSparkles(world: IsoWorld, vfx: VfxManager, count: number): void {
    const whiteSpark: CrystalColor = {
      outer: [224, 240, 255],
      core: [255, 255, 255],
    };
    const offsets = [
      { dx: -15, dy: -10, sort: this.sy + 3 },
      { dx: 15, dy: -11, sort: this.sy + 3 },
      { dx: -11, dy: -22, sort: this.sy - 2 },
      { dx: 12, dy: -5, sort: this.sy + 3 },
    ];
    for (const o of offsets) {
      const jx = (Math.random() - 0.5) * 4;
      const jy = (Math.random() - 0.5) * 3;
      vfx.spawnCrystalSpark(this.sx + o.dx + jx, this.sy + o.dy + jy, whiteSpark, o.sort);
    }
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + Math.random() * 0.45;
      const ringR = 12 + Math.random() * 9;
      const spd = 26 + Math.random() * 26;
      world.spawnDust(
        this.sx + Math.cos(ang) * ringR,
        this.sy - 13 + Math.sin(ang) * ringR * 0.72,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd * 0.58 - 10 - Math.random() * 8,
        k % 3 === 0 ? "#eef7ff" : "#ffffff",
      );
    }
  }

  private breakCloak(world: IsoWorld, vfx: VfxManager, fullCooldown = false): void {
    if (!this.isCloaked) return;
    this.isCloaked = false;
    if (fullCooldown) {
      this.cloakCooldown = this.cloakMaxCooldown;
    } else {
      const usedFrac = 1 - this.cloakTimer / this.cloakMaxDuration;
      this.cloakCooldown = 1.2 + usedFrac * (this.cloakMaxCooldown - 1.2);
    }
    this.cloakTimer = 0;
    this.spawnCloakSparkles(world, vfx, 14);
  }

  getHandMode(side: HandSide): SpellModeDef | null {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    const modes = SPELLS[hand.spell].modes;
    if (modes.length === 0) return null;
    return modes[hand.modeIndex % modes.length];
  }

  getHandCrystalColor(side: HandSide): CrystalColor {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    const mode = this.getHandMode(side);
    return mode?.crystalColor ?? SPELLS[hand.spell].crystalColor;
  }

  cycleHandMode(side: HandSide, vfx: VfxManager): SpellModeDef | null {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    const modes = SPELLS[hand.spell].modes;
    if (modes.length <= 1) return this.getHandMode(side);

    this.cancelHandCharge(hand, vfx);
    if (hand.sparkFx) {
      vfx.removeFx(hand.sparkFx);
      hand.sparkFx = null;
    }
    hand.modeIndex = (hand.modeIndex + 1) % modes.length;
    const pos = this.getHandCrystalScreenPos(side);
    hand.sparkFx = vfx.spawnCrystalSpark(
      pos.screenSx,
      pos.screenSy,
      this.getHandCrystalColor(side),
      pos.isInFront ? this.sy + 2 : this.sy - 1,
    );
    return modes[hand.modeIndex];
  }

  getHandHudState(side: HandSide): HandHudState {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    const def = SPELLS[hand.spell];
    const mode = this.getHandMode(side);
    return {
      spell: hand.spell,
      modeId: mode?.id ?? null,
      modeLabel: mode?.shortLabel ?? null,
      capacity: hand.capacity,
      maxCapacity: def.maxCapacity,
      chargeLevel: hand.chargeLevel,
      isCharging: hand.isCharging,
      isChanneling: hand.isChanneling,
    };
  }

  setHandSpell(side: HandSide, spell: SpellId, vfx?: VfxManager): void {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    hand.spell = spell;
    hand.modeIndex = 0;
    const def = SPELLS[spell];
    hand.capacity = def.maxCapacity;
    hand.regenDelayTimer = 0;
    if (hand.chargeFx && vfx) vfx.removeFx(hand.chargeFx);
    if (hand.beamFx && vfx) vfx.removeFx(hand.beamFx);
    if (hand.flameFx) {
      hand.flameFx.options.active = false;
      hand.flameFx.stop();
    }
    if (hand.sparkFx && vfx) vfx.removeFx(hand.sparkFx);
    hand.chargeFx = null;
    hand.beamFx = null;
    hand.flameFx = null;
    hand.sparkFx = null;
    hand.isCharging = false;
    hand.isChanneling = false;
    hand.beamTimer = 0;
    hand.beamDamageTimer = 0;
    hand.grabbedOrbId = null;
    hand.chargeLevel = 0;
    hand.poseTimer = 0;
    hand.curveRawPoints = [];
    hand.curveLocked = false;
  }

  getBeamSmokeInteractors(): SmokeInteractor[] {
    const out: SmokeInteractor[] = [];
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);
    const dualFlame =
      this.leftHand.isChanneling &&
      Boolean(this.leftHand.flameFx) &&
      this.rightHand.isChanneling &&
      Boolean(this.rightHand.flameFx);
    for (const hand of [this.leftHand, this.rightHand]) {
      if (!hand.isChanneling) continue;
      if (hand.beamFx) {
        out.push({
          sx: hand.beamTargetSx,
          sy: hand.beamTargetSy,
          vx: dirFx * 140,
          vy: dirFy * 140 * ISO_SQUASH,
          radius: 12,
          strength: 0.9,
        });
      }
      if (hand.flameFx) {
        const reach = dualFlame ? 64 : 42;
        const reachSx = this.sx + dirFx * reach;
        const reachSy = this.sy + dirFy * reach * ISO_SQUASH;
        out.push({
          sx: reachSx,
          sy: reachSy - 10,
          groundSy: reachSy,
          vx: dirFx * (dualFlame ? 235 : 175),
          vy: dirFy * (dualFlame ? 235 : 175) * ISO_SQUASH,
          radius: dualFlame ? 26 : 20,
          strength: dualFlame ? 1.75 : 1.4,
        });
      }
    }
    return out;
  }

  private clampToArena(
    world: IsoWorld,
    dummies: readonly StrawDummy[],
    walls: readonly StoneWall[],
  ): void {
    const limit = world.half - this.tileMargin;
    this.wx = Math.max(-limit, Math.min(limit, this.wx));
    this.wy = Math.max(-limit, Math.min(limit, this.wy));

    for (const d of dummies) {
      if (!d.isAlive) continue;
      const dx = this.wx - d.wx;
      const dy = this.wy - d.wy;
      const dist = Math.hypot(dx, dy);
      const minDist = d.radius + 0.42;
      if (dist < minDist) {
        if (dist > 0.001) {
          const push = minDist - dist;
          this.wx += (dx / dist) * push;
          this.wy += (dy / dist) * push;
        } else {
          this.wx += minDist;
        }
      }
    }

    for (const w of walls) {
      const res = w.resolveCircle(this.wx, this.wy, 0.42);
      if (res.hit) {
        this.wx = res.wx;
        this.wy = res.wy;
      }
    }

    this.wx = Math.max(-limit, Math.min(limit, this.wx));
    this.wy = Math.max(-limit, Math.min(limit, this.wy));
  }

  /**
   * Computes the exact world-plane and screen-space tip of the raised left or right fist
   * matching StackRenderer's slice transform (z = 17.5).
   */
  private getHandTip(side: HandSide): {
    wx: number;
    wy: number;
    groundSy: number;
    screenSx: number;
    screenSy: number;
    zHeight: number;
  } {
    const lx = side === "left" ? 8.2 : -8.2;
    const ly = 10.6;
    const zSlice = 17.5;
    const ct = Math.cos(this.turn);
    const st = Math.sin(this.turn);
    const rotX = lx * ct - ly * st;
    const rotY = lx * st + ly * ct;

    const tiltX = (this.vx / this.maxSpeed) * 1.15;
    const tiltY = (this.vy / this.maxSpeed) * 0.65;
    const tiltFactor = zSlice / 35;

    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vy) / this.maxSpeed);
    const hand = side === "left" ? this.leftHand : this.rightHand;
    const isMoltenCharge =
      hand.isCharging && this.getHandMode(side)?.id === "molten_lob";
    const chargeLift = isMoltenCharge ? 1.2 + hand.chargeLevel * 2.0 : 0;
    const hopY =
      (speedRatio > 0.05 ? Math.abs(Math.sin(this.walkPhase)) * 1.4 : 0.35) + chargeLift;
    const zHeight = zSlice + hopY;

    const offsetTile = screenToWorld(rotX + tiltX * tiltFactor, rotY * ISO_SQUASH + tiltY * tiltFactor);
    const tipWx = this.wx + offsetTile.wx;
    const tipWy = this.wy + offsetTile.wy;
    const groundPos = worldToScreen(tipWx, tipWy);

    return {
      wx: tipWx,
      wy: tipWy,
      groundSy: groundPos.sy,
      screenSx: groundPos.sx,
      screenSy: groundPos.sy - zHeight,
      zHeight,
    };
  }

  private getHandCrystalScreenPos(side: HandSide): {
    screenSx: number;
    screenSy: number;
    isInFront: boolean;
  } {
    const castingLeft = this.leftHand.poseTimer > 0;
    const castingRight = this.rightHand.poseTimer > 0;
    let anchors: CrystalAnchors | undefined;
    if (castingLeft && castingRight) anchors = this.crystalAnchors.castBoth;
    else if (castingLeft) anchors = this.crystalAnchors.castLeft;
    else if (castingRight) anchors = this.crystalAnchors.castRight;
    else anchors = this.crystalAnchors.idle;
    anchors ??= this.crystalAnchors.idle;

    const anchor: CrystalAnchor = anchors
      ? side === "left"
        ? anchors.left
        : anchors.right
      : { lx: side === "left" ? 8.2 : -8.2, ly: 10.6, lz: 17.5 };

    const ct = Math.cos(this.turn);
    const st = Math.sin(this.turn);
    const rotX = anchor.lx * ct - anchor.ly * st;
    const rotY = anchor.lx * st + anchor.ly * ct;
    const tiltX = (this.vx / this.maxSpeed) * 1.15;
    const tiltY = (this.vy / this.maxSpeed) * 0.65;
    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vy) / this.maxSpeed);
    const hopY =
      this.blinkAnimTime > 0
        ? 2.2
        : speedRatio > 0.05
          ? Math.abs(Math.sin(this.walkPhase)) * 1.4
          : 0.35;
    const t = anchor.lz / 35;

    return {
      screenSx: this.sx + rotX + tiltX * t,
      screenSy: this.sy + rotY * ISO_SQUASH - anchor.lz - hopY + tiltY * t,
      isInFront: rotY >= -1.0,
    };
  }

  update(
    dt: number,
    input: InputState,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    dummies: readonly StrawDummy[],
    walls: readonly StoneWall[],
    mouseWorldSx: number,
    mouseWorldSy: number,
    onShake: (mag: number) => void,
    smoke?: SmokeManager,
  ): void {
    // 1) Screen-space input normalized in un-squashed isometric ground plane
    let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    if (this.blinkColorTimer > 0) {
      this.blinkColorTimer = Math.max(0, this.blinkColorTimer - dt);
    }
    if (this.timeColorTimer > 0) {
      this.timeColorTimer = Math.max(0, this.timeColorTimer - dt);
    }
    if (this.lobThrowTimer > 0) {
      this.lobThrowTimer = Math.max(0, this.lobThrowTimer - dt);
    }

    const chargingMolten =
      (this.leftHand.isCharging && this.getHandMode("left")?.id === "molten_lob") ||
      (this.rightHand.isCharging && this.getHandMode("right")?.id === "molten_lob");
    const streamingFlame =
      (this.leftHand.isChanneling && Boolean(this.leftHand.flameFx)) ||
      (this.rightHand.isChanneling && Boolean(this.rightHand.flameFx));
    const baseMaxSpeed = chargingMolten
      ? this.maxSpeed * 0.82
      : streamingFlame
        ? this.maxSpeed * 0.88
        : this.maxSpeed;
    const effectiveMaxSpeed = this.timeDeployTimer > 0 ? baseMaxSpeed * 0.55 : baseMaxSpeed;

    // Active multi-frame Blink zip
    if (this.blinkAnimTime > 0) {
      this.blinkAnimTime = Math.max(0, this.blinkAnimTime - dt);
      const progress = 1 - this.blinkAnimTime / this.blinkAnimDuration;
      const eased = 1 - Math.pow(1 - progress, 2.2);
      this.wx = this.blinkStartWx + (this.blinkEndWx - this.blinkStartWx) * eased;
      this.wy = this.blinkStartWy + (this.blinkEndWy - this.blinkStartWy) * eased;

      const targetSpawned = Math.min(
        this.blinkTrailCount,
        Math.floor(progress * this.blinkTrailCount) + 1,
      );
      while (this.blinkTrailSpawned < targetSpawned) {
        const idx = this.blinkTrailSpawned;
        const frac = idx / this.blinkTrailCount;
        const fx = this.blinkStartWx + (this.blinkEndWx - this.blinkStartWx) * frac;
        const fy = this.blinkStartWy + (this.blinkEndWy - this.blinkStartWy) * frac;
        const pos = worldToScreen(fx, fy);
        this.afterimages.push({
          sx: pos.sx,
          sy: pos.sy,
          turn: this.turn,
          frameIndex: (this.currentFrame + idx) % 4,
          tintHex: idx % 2 === 0 ? "#7ef9ff" : "#b980ff",
          spacing: 1.08,
          life: 0,
          maxLife: 0.25,
        });
        this.blinkTrailSpawned++;
      }

      if (this.blinkAnimTime <= 0) {
        this.wx = this.blinkEndWx;
        this.wy = this.blinkEndWy;
        const endPos = worldToScreen(this.wx, this.wy);
        vfx.spawnBlinkSpark(endPos.sx, endPos.sy, 0.8);
      }
    } else if (this.timeRewindAnimTime > 0) {
      this.timeRewindAnimTime = Math.max(0, this.timeRewindAnimTime - dt);
      const progress = 1 - this.timeRewindAnimTime / this.timeRewindDuration;
      const eased = 1 - Math.pow(1 - progress, 2.2);
      this.wx = this.timeRewindStartWx + (this.timeMarkWx - this.timeRewindStartWx) * eased;
      this.wy = this.timeRewindStartWy + (this.timeMarkWy - this.timeRewindStartWy) * eased;

      const targetSpawned = Math.min(
        this.timeRewindTrailCount,
        Math.floor(progress * this.timeRewindTrailCount) + 1,
      );
      while (this.timeRewindTrailSpawned < targetSpawned) {
        const idx = this.timeRewindTrailSpawned;
        const frac = idx / this.timeRewindTrailCount;
        const fx = this.timeRewindStartWx + (this.timeMarkWx - this.timeRewindStartWx) * frac;
        const fy = this.timeRewindStartWy + (this.timeMarkWy - this.timeRewindStartWy) * frac;
        const pos = worldToScreen(fx, fy);
        this.afterimages.push({
          sx: pos.sx,
          sy: pos.sy,
          turn: this.turn,
          frameIndex: (this.currentFrame + idx) % 4,
          tintHex: idx % 2 === 0 ? "#7effb2" : "#22d476",
          spacing: 1.08,
          life: 0,
          maxLife: 0.3,
        });
        this.timeRewindTrailSpawned++;
      }

      if (this.timeRewindAnimTime <= 0) {
        this.wx = this.timeMarkWx;
        this.wy = this.timeMarkWy;
        if (this.timeMarkFx) {
          vfx.removeFx(this.timeMarkFx);
          this.timeMarkFx = null;
        }
        const endPos = worldToScreen(this.wx, this.wy);
        vfx.spawnTimeSpark(endPos.sx, endPos.sy, 0.9);
      }
    } else {
      if (ix !== 0 || iy !== 0) {
        this.vx += ix * this.accel * dt;
        this.vy += iy * this.accel * dt;
        const spd = Math.hypot(this.vx, this.vy);
        if (spd > effectiveMaxSpeed) {
          this.vx = (this.vx / spd) * effectiveMaxSpeed;
          this.vy = (this.vy / spd) * effectiveMaxSpeed;
        }
      } else {
        const damp = Math.exp(-this.friction * dt);
        this.vx *= damp;
        this.vy *= damp;
        if (Math.hypot(this.vx, this.vy) < 2) {
          this.vx = 0;
          this.vy = 0;
        }
      }

      const delta = screenToWorld(this.vx * dt, this.vy * dt * ISO_SQUASH);
      this.wx += delta.wx;
      this.wy += delta.wy;
      this.clampToArena(world, dummies, walls);
    }

    // 2) Aim / Turntable facing in un-squashed isometric space
    const curSx = this.sx;
    const curSy = this.sy;
    if (this.turntableMode) {
      this.turn = wrapAngle(this.turn + 1.85 * dt);
    } else {
      let targetTurn = this.turn;
      if (input.hasMouseMoved) {
        const fx = mouseWorldSx - curSx;
        const fy = (mouseWorldSy - curSy) / ISO_SQUASH;
        if (fx * fx + fy * fy > 4) {
          targetTurn = Math.atan2(-fx, fy);
        }
      } else if (ix !== 0 || iy !== 0) {
        targetTurn = Math.atan2(-ix, iy);
      }
      const diff = wrapAngle(targetTurn - this.turn);
      this.turn = wrapAngle(this.turn + diff * Math.min(1, 18 * dt));
    }

    // 3) Walk stride & footstep dust
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 10 && this.blinkAnimTime <= 0) {
      this.walkPhase = (this.walkPhase + (speed / this.maxSpeed) * 11 * dt) % (Math.PI * 2);
      this.currentFrame = Math.floor((this.walkPhase / (Math.PI * 2)) * 4) % 4;
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.095;
        world.spawnDust(
          curSx + (Math.random() - 0.5) * 8,
          curSy + (Math.random() - 0.5) * 4,
          -this.vx * 0.2 + (Math.random() - 0.5) * 12,
          -this.vy * 0.1 - 5,
        );
      }
    } else if (this.blinkAnimTime <= 0) {
      this.walkPhase = 0;
      this.currentFrame = 0;
      this.dustTimer = 0;
    }

    // 4) Shift ability trigger (Blink, Shadow Cloak, Time Back, Demon Summon)
    if (this.blinkCooldown > 0) {
      this.blinkCooldown = Math.max(0, this.blinkCooldown - dt);
    }
    if (this.demonCooldown > 0) {
      this.demonCooldown = Math.max(0, this.demonCooldown - dt);
    }
    if (this.timeDeployTimer > 0) {
      this.timeDeployTimer = Math.max(0, this.timeDeployTimer - dt);
      if (this.timeDeployTimer <= 0) {
        this.timeMarkActive = true;
      }
    } else if (!this.timeMarkActive && this.timeCooldown > 0) {
      this.timeCooldown = Math.max(0, this.timeCooldown - dt);
    }
    if (this.isCloaked) {
      this.cloakTimer = Math.max(0, this.cloakTimer - dt);
      if (this.cloakTimer <= 0) {
        this.breakCloak(world, vfx, true);
      }
    } else if (this.cloakCooldown > 0) {
      this.cloakCooldown = Math.max(0, this.cloakCooldown - dt);
    }

    if (
      input.shiftPressed &&
      this.shiftAbility === "blink" &&
      this.blinkCooldown <= 0 &&
      this.blinkAnimTime <= 0
    ) {
      this.cancelHandCharge(this.leftHand, vfx);
      this.cancelHandCharge(this.rightHand, vfx);
      this.startBlink(ix, iy, world, dummies, walls, vfx);
      onShake(2.4);
    } else if (input.shiftPressed && this.shiftAbility === "cloak") {
      if (this.isCloaked) {
        this.breakCloak(world, vfx);
      } else if (this.cloakCooldown <= 0) {
        this.isCloaked = true;
        this.cloakTimer = this.cloakMaxDuration;
        this.spawnCloakSparkles(world, vfx, 16);
      }
    } else if (input.shiftPressed && this.shiftAbility === "timeback") {
      if (
        !this.timeMarkActive &&
        this.timeDeployTimer <= 0 &&
        this.timeCooldown <= 0 &&
        this.timeRewindAnimTime <= 0
      ) {
        this.timeMarkWx = this.wx;
        this.timeMarkWy = this.wy;
        this.timeDeployTimer = this.timeDeployDuration;
        if (this.timeMarkFx) {
          vfx.removeFx(this.timeMarkFx);
        }
        this.timeMarkFx = vfx.spawnTimeMark(this.sx, this.sy, this.timeDeployDuration);
        vfx.spawnTimeSpark(this.sx, this.sy, 0.55);
      } else if (this.timeMarkActive && this.timeRewindAnimTime <= 0) {
        this.cancelHandCharge(this.leftHand, vfx);
        this.cancelHandCharge(this.rightHand, vfx);
        this.timeRewindStartWx = this.wx;
        this.timeRewindStartWy = this.wy;
        this.timeRewindAnimTime = this.timeRewindDuration;
        this.timeRewindTrailSpawned = 0;
        this.timeColorTimer = 0.28;
        this.timeMarkActive = false;
        this.timeCooldown = this.timeMaxCooldown;
        vfx.spawnTimeSpark(this.sx, this.sy, 0.85);
        onShake(2.6);
      }
    } else if (input.shiftPressed && this.shiftAbility === "demon") {
      if (this.demonCooldown <= 0 && this.demons.length < this.maxDemons) {
        const usedSlots = new Set(this.demons.map((d) => d.slotIndex));
        let slot = 0;
        while (usedSlots.has(slot) && slot < this.maxDemons) slot++;

        const ang = (slot / this.maxDemons) * Math.PI * 2 + 0.5;
        const lim = world.half - 0.35;
        let swx = Math.max(-lim, Math.min(lim, this.wx + Math.cos(ang) * 0.85));
        let swy = Math.max(-lim, Math.min(lim, this.wy + Math.sin(ang) * 0.85));
        for (const w of walls) {
          const res = w.resolveCircle(swx, swy, 0.24);
          if (res.hit) {
            swx = res.wx;
            swy = res.wy;
          }
        }

        const imp = new MiniDemon(swx, swy, slot);
        this.demons.push(imp);
        this.demonCooldown = this.demonMaxCooldown;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.random() * 0.4;
          const sp = 22 + Math.random() * 34;
          world.spawnDust(
            imp.sx + (Math.random() - 0.5) * 4,
            imp.sy - 6 + (Math.random() - 0.5) * 4,
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.55 - 12,
            k % 2 === 0 ? "#ff4d5a" : "#ffe082",
          );
        }
        vfx.spawnFireImpact(imp.sx, imp.sy, 0.55, imp.sy, 0.45, 6, walls);
        onShake(0.9);
      }
    }

    // 5) Update both hands independently (LMB -> Left Hand, RMB -> Right Hand)
    this.updateHand(
      dt,
      "left",
      this.leftHand,
      input.leftFireHeld,
      input.leftFireTapped,
      input.hasMouseMoved,
      mouseWorldSx,
      mouseWorldSy,
      world,
      vfx,
      projectiles,
      dummies,
      walls,
      onShake,
    );
    this.updateHand(
      dt,
      "right",
      this.rightHand,
      input.rightFireHeld,
      input.rightFireTapped,
      input.hasMouseMoved,
      mouseWorldSx,
      mouseWorldSy,
      world,
      vfx,
      projectiles,
      dummies,
      walls,
      onShake,
    );

    if (
      this.isCloaked &&
      (this.leftHand.isCharging ||
        this.leftHand.isChanneling ||
        this.leftHand.poseTimer > 0 ||
        Boolean(this.leftHand.sparkFx) ||
        this.rightHand.isCharging ||
        this.rightHand.isChanneling ||
        this.rightHand.poseTimer > 0 ||
        Boolean(this.rightHand.sparkFx))
    ) {
      this.breakCloak(world, vfx);
    }

    this.cloakAlpha += ((this.isCloaked ? 0.18 : 1.0) - this.cloakAlpha) * Math.min(1, 12 * dt);

    // 5b) Keep crystal mode-switch sparkles anchored directly on the crystal centroid with torso occlusion
    for (const side of ["left", "right"] as const) {
      const hand = side === "left" ? this.leftHand : this.rightHand;
      if (!hand.sparkFx) continue;
      if (hand.sparkFx.done()) {
        hand.sparkFx = null;
      } else {
        const pos = this.getHandCrystalScreenPos(side);
        hand.sparkFx.options.x = Math.round(pos.screenSx);
        hand.sparkFx.options.y = Math.round(pos.screenSy);
        vfx.setSortY(hand.sparkFx, pos.isInFront ? this.sy + 2 : this.sy - 1);
      }
    }

    // 5c) Dual Flamethrower synergy: flood forward inferno with billowing volumetric smoke clouds
    const dualFlameActive =
      this.leftHand.isChanneling &&
      Boolean(this.leftHand.flameFx) &&
      this.rightHand.isChanneling &&
      Boolean(this.rightHand.flameFx);
    if (dualFlameActive && smoke) {
      this.dualFlameSmokeAcc += dt * 72;
      const dirFx = -Math.sin(this.turn);
      const dirFy = Math.cos(this.turn);
      while (this.dualFlameSmokeAcc >= 1) {
        this.dualFlameSmokeAcc -= 1;
        const dist = 34 + Math.random() * 140;
        const spreadW = 18 + (dist / 162) * 52;
        const lat = (Math.random() - 0.5) * 2 * spreadW;
        const targetSx = this.sx + dirFx * dist + -dirFy * lat;
        const targetSy = this.sy + (dirFy * dist + dirFx * lat) * ISO_SQUASH;
        const targetW = screenToWorld(targetSx, targetSy);
        let bestHit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null =
          null;
        for (const w of walls) {
          const hit = w.raycast(
            this.wx,
            this.wy,
            targetW.wx - this.wx,
            targetW.wy - this.wy,
            0.12,
          );
          if (hit && hit.t < 1 && (!bestHit || hit.t < bestHit.t)) {
            bestHit = hit;
          }
        }
        const spawnPos = bestHit
          ? worldToScreen(bestHit.hitWx + bestHit.nx * 0.14, bestHit.hitWy + bestHit.ny * 0.14)
          : { sx: targetSx, sy: targetSy };
        smoke.spawnFlameSmoke(spawnPos.sx, spawnPos.sy, 4 + Math.random() * 5, dirFx, dirFy, walls);
      }
    } else {
      this.dualFlameSmokeAcc = 0;
    }

    // 6) Fade Blink afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life += dt;
      if (this.afterimages[i].life >= this.afterimages[i].maxLife) {
        this.afterimages.splice(i, 1);
      }
    }

    // 7) Update summoned crimson Mini Demons
    for (let i = this.demons.length - 1; i >= 0; i--) {
      const imp = this.demons[i];
      imp.update(dt, this.wx, this.wy, dummies, walls, this.demons, world);
      if (!imp.isAlive) {
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + Math.random() * 0.4;
          const sp = 18 + Math.random() * 28;
          world.spawnDust(
            imp.sx,
            imp.sy - 7,
            Math.cos(ang) * sp,
            Math.sin(ang) * sp * 0.55 - 10,
            k % 2 === 0 ? "#ff4d5a" : "#ff9e22",
          );
        }
        this.demons.splice(i, 1);
      }
    }
  }

  private cancelHandCharge(hand: HandState, vfx: VfxManager): void {
    if (hand.chargeFx) {
      vfx.removeFx(hand.chargeFx);
      hand.chargeFx = null;
    }
    if (hand.beamFx) {
      vfx.removeFx(hand.beamFx);
      hand.beamFx = null;
    }
    if (hand.flameFx) {
      hand.flameFx.options.active = false;
      hand.flameFx.stop();
      hand.flameFx = null;
    }
    hand.isCharging = false;
    hand.isChanneling = false;
    hand.beamTimer = 0;
    hand.beamDamageTimer = 0;
    hand.grabbedOrbId = null;
    hand.chargeLevel = 0;
    hand.poseTimer = 0;
    hand.curveRawPoints = [];
    hand.curveLocked = false;
  }

  private isOccludedByWall(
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

  private computeBeamTarget(
    tip: { wx: number; wy: number },
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    world: IsoWorld,
    dummies: readonly StrawDummy[],
    walls: readonly StoneWall[],
  ): {
    targetSx: number;
    targetSy: number;
    groundSy: number;
    lockedDummy: StrawDummy | null;
    hitWall: boolean;
  } {
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);
    const maxDist = 215;

    // Auto-lock directly onto any visible living target within lightning strike range & aim cone
    let bestDummy: StrawDummy | null = null;
    let bestScore = Infinity;
    for (const d of dummies) {
      if (!d.isAlive) continue;
      const dxF = d.sx - this.sx;
      const dyF = (d.sy - this.sy) / ISO_SQUASH;
      const proj = dxF * dirFx + dyF * dirFy;
      const perp = Math.abs(dxF * -dirFy + dyF * dirFx);
      const dist = Math.hypot(dxF, dyF);
      if (dist > maxDist + 14) continue;

      let cursorNear = false;
      let cursorDist = Infinity;
      if (hasMouseMoved) {
        const mdxF = d.sx - mouseWorldSx;
        const mdyF = (d.sy - 12 - mouseWorldSy) / ISO_SQUASH;
        cursorDist = Math.hypot(mdxF, mdyF);
        cursorNear = cursorDist <= 38 && proj > -10;
      }

      const inCone = proj > 4 && perp <= 34;
      if (!inCone && !cursorNear) continue;

      if (this.isOccludedByWall(tip.wx, tip.wy, d.wx, d.wy, walls, 0.05)) continue;

      const score = cursorNear ? cursorDist * 0.5 : perp + dist * 0.12;
      if (score < bestScore) {
        bestScore = score;
        bestDummy = d;
      }
    }

    if (bestDummy) {
      return {
        targetSx: bestDummy.sx,
        targetSy: bestDummy.sy - 15,
        groundSy: bestDummy.sy,
        lockedDummy: bestDummy,
        hitWall: false,
      };
    }

    let dist = 145;
    if (hasMouseMoved) {
      const mFx = mouseWorldSx - this.sx;
      const mFy = (mouseWorldSy - this.sy) / ISO_SQUASH;
      const proj = mFx * dirFx + mFy * dirFy;
      dist = Math.max(26, Math.min(maxDist, proj > 0 ? proj : Math.hypot(mFx, mFy)));
    }

    const rawDelta = screenToWorld(dirFx * dist, dirFy * dist * ISO_SQUASH);
    const limit = world.half - 0.25;
    let tMax = 1.0;
    if (rawDelta.wx > 1e-5) tMax = Math.min(tMax, (limit - tip.wx) / rawDelta.wx);
    else if (rawDelta.wx < -1e-5) tMax = Math.min(tMax, (-limit - tip.wx) / rawDelta.wx);
    if (rawDelta.wy > 1e-5) tMax = Math.min(tMax, (limit - tip.wy) / rawDelta.wy);
    else if (rawDelta.wy < -1e-5) tMax = Math.min(tMax, (-limit - tip.wy) / rawDelta.wy);
    tMax = Math.max(0.05, tMax);

    let targetWx = tip.wx + rawDelta.wx * tMax;
    let targetWy = tip.wy + rawDelta.wy * tMax;

    // Terminate normal lightning beam cleanly on any stone wall along the ray
    let hitWall = false;
    let bestWallT = 2;
    let wallHitWx = targetWx;
    let wallHitWy = targetWy;
    for (const w of walls) {
      const hit = w.raycast(tip.wx, tip.wy, targetWx - tip.wx, targetWy - tip.wy, 0.04);
      if (hit && hit.t < bestWallT) {
        bestWallT = hit.t;
        wallHitWx = hit.hitWx;
        wallHitWy = hit.hitWy;
        hitWall = true;
      }
    }

    if (hitWall) {
      targetWx = wallHitWx;
      targetWy = wallHitWy;
      const hitPos = worldToScreen(targetWx, targetWy);
      return {
        targetSx: hitPos.sx,
        targetSy: hitPos.sy - 14,
        groundSy: hitPos.sy,
        lockedDummy: null,
        hitWall: true,
      };
    }

    const groundPos = worldToScreen(targetWx, targetWy);
    return {
      targetSx: groundPos.sx,
      targetSy: groundPos.sy - 3,
      groundSy: groundPos.sy,
      lockedDummy: null,
      hitWall: false,
    };
  }

  private computeLobTarget(
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    chargeLevel: number,
    world: IsoWorld,
  ): { targetWx: number; targetWy: number; targetSx: number; targetSy: number } {
    const minRange = 36;
    const maxRange = 155 + chargeLevel * 70;
    let fx: number;
    let fy: number;

    if (hasMouseMoved) {
      fx = mouseWorldSx - this.sx;
      fy = (mouseWorldSy - this.sy) / ISO_SQUASH;
      const dist = Math.hypot(fx, fy);
      if (dist < 1e-4) {
        fx = -Math.sin(this.turn) * 115;
        fy = Math.cos(this.turn) * 115;
      } else if (dist < minRange) {
        fx = (fx / dist) * minRange;
        fy = (fy / dist) * minRange;
      } else if (dist > maxRange) {
        fx = (fx / dist) * maxRange;
        fy = (fy / dist) * maxRange;
      }
    } else {
      fx = -Math.sin(this.turn) * 115;
      fy = Math.cos(this.turn) * 115;
    }

    const offset = screenToWorld(fx, fy * ISO_SQUASH);
    const limit = world.half - 0.55;
    const targetWx = Math.max(-limit, Math.min(limit, this.wx + offset.wx));
    const targetWy = Math.max(-limit, Math.min(limit, this.wy + offset.wy));
    const screen = worldToScreen(targetWx, targetWy);
    return {
      targetWx,
      targetWy,
      targetSx: screen.sx,
      targetSy: screen.sy,
    };
  }

  private computeSkyStrikeTarget(
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    world: IsoWorld,
    walls: readonly StoneWall[],
  ): { targetWx: number; targetWy: number; targetSx: number; targetSy: number } {
    const minRange = 24;
    const maxRange = 215;
    let fx: number;
    let fy: number;

    if (hasMouseMoved) {
      fx = mouseWorldSx - this.sx;
      fy = (mouseWorldSy - this.sy) / ISO_SQUASH;
      const dist = Math.hypot(fx, fy);
      if (dist < 1e-4) {
        fx = -Math.sin(this.turn) * 125;
        fy = Math.cos(this.turn) * 125;
      } else if (dist < minRange) {
        fx = (fx / dist) * minRange;
        fy = (fy / dist) * minRange;
      } else if (dist > maxRange) {
        fx = (fx / dist) * maxRange;
        fy = (fy / dist) * maxRange;
      }
    } else {
      fx = -Math.sin(this.turn) * 125;
      fy = Math.cos(this.turn) * 125;
    }

    const offset = screenToWorld(fx, fy * ISO_SQUASH);
    const limit = world.half - 0.55;
    let targetWx = Math.max(-limit, Math.min(limit, this.wx + offset.wx));
    let targetWy = Math.max(-limit, Math.min(limit, this.wy + offset.wy));

    for (const w of walls) {
      const res = w.resolveCircle(targetWx, targetWy, 0.25);
      if (res.hit) {
        targetWx = Math.max(-limit, Math.min(limit, res.wx));
        targetWy = Math.max(-limit, Math.min(limit, res.wy));
      }
    }

    const screen = worldToScreen(targetWx, targetWy);
    return {
      targetWx,
      targetWy,
      targetSx: screen.sx,
      targetSy: screen.sy,
    };
  }

  private fitCleanCardFloorCurve(
    tip: { screenSx: number; groundSy: number },
    rawPoints: readonly { sx: number; sy: number }[],
  ): Array<{ fx: number; fy: number }> {
    const p0 = { fx: tip.screenSx, fy: tip.groundSy / ISO_SQUASH };
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);

    let dragLen = 0;
    for (let i = 1; i < rawPoints.length; i++) {
      const a = rawPoints[i - 1];
      const b = rawPoints[i];
      dragLen += Math.hypot(b.sx - a.sx, (b.sy - a.sy) / ISO_SQUASH);
    }

    if (dragLen < 18 || rawPoints.length < 2) {
      return [p0, { fx: p0.fx + dirFx * 240, fy: p0.fy + dirFy * 240 }];
    }

    const lastRaw = rawPoints[rawPoints.length - 1];
    const p2 = { fx: lastRaw.sx, fy: lastRaw.sy / ISO_SQUASH };
    const cx = p2.fx - p0.fx;
    const cy = p2.fy - p0.fy;
    const chordLen = Math.hypot(cx, cy);

    if (chordLen < 16) {
      return [p0, { fx: p0.fx + dirFx * 240, fy: p0.fy + dirFy * 240 }];
    }

    const ux = cx / chordLen;
    const uy = cy / chordLen;
    const nx = -uy;
    const ny = ux;

    let maxAbsDev = 0;
    let maxDevPt = { fx: (p0.fx + p2.fx) * 0.5, fy: (p0.fy + p2.fy) * 0.5 };
    let accum = 0;
    let arcMidPt = maxDevPt;
    const halfDrag = dragLen * 0.5;
    let foundMid = false;

    for (let i = 0; i < rawPoints.length; i++) {
      const pt = { fx: rawPoints[i].sx, fy: rawPoints[i].sy / ISO_SQUASH };
      if (i > 0) {
        const prev = rawPoints[i - 1];
        accum += Math.hypot(pt.fx - prev.sx, pt.fy - prev.sy / ISO_SQUASH);
        if (!foundMid && accum >= halfDrag) {
          arcMidPt = pt;
          foundMid = true;
        }
      }
      const absDev = Math.abs((pt.fx - p0.fx) * nx + (pt.fy - p0.fy) * ny);
      if (absDev > maxAbsDev) {
        maxAbsDev = absDev;
        maxDevPt = pt;
      }
    }

    let midX = maxDevPt.fx * 0.75 + arcMidPt.fx * 0.25;
    let midY = maxDevPt.fy * 0.75 + arcMidPt.fy * 0.25;

    const chordMidX = (p0.fx + p2.fx) * 0.5;
    const chordMidY = (p0.fy + p2.fy) * 0.5;
    const dPerp = (midX - chordMidX) * nx + (midY - chordMidY) * ny;
    const maxAllowed = chordLen * 0.85;
    if (Math.abs(dPerp) > maxAllowed) {
      const clampedPerp = Math.sign(dPerp) * maxAllowed;
      const dAlong = (midX - chordMidX) * ux + (midY - chordMidY) * uy;
      midX = chordMidX + ux * dAlong + nx * clampedPerp;
      midY = chordMidY + uy * dAlong + ny * clampedPerp;
    }

    const p1x = 2 * midX - 0.5 * (p0.fx + p2.fx);
    const p1y = 2 * midY - 0.5 * (p0.fy + p2.fy);

    const out: Array<{ fx: number; fy: number }> = [];
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const inv = 1 - u;
      out.push({
        fx: inv * inv * p0.fx + 2 * inv * u * p1x + u * u * p2.fx,
        fy: inv * inv * p0.fy + 2 * inv * u * p1y + u * u * p2.fy,
      });
    }

    let tx = p2.fx - p1x;
    let ty = p2.fy - p1y;
    const tLen = Math.hypot(tx, ty);
    if (tLen < 1e-3) {
      tx = ux;
      ty = uy;
    } else {
      tx /= tLen;
      ty /= tLen;
    }
    out.push({ fx: p2.fx + tx * 55, fy: p2.fy + ty * 55 });
    return out;
  }

  private buildCleanCardCurve(
    tip: { screenSx: number; groundSy: number },
    rawPoints: readonly { sx: number; sy: number }[],
    world: IsoWorld,
  ): Array<{ wx: number; wy: number }> {
    const floorPts = this.fitCleanCardFloorCurve(tip, rawPoints);
    const limit = world.half + 0.5;
    return floorPts.map((pt) => {
      const w = screenToWorld(pt.fx, pt.fy * ISO_SQUASH);
      return {
        wx: Math.max(-limit, Math.min(limit, w.wx)),
        wy: Math.max(-limit, Math.min(limit, w.wy)),
      };
    });
  }

  private releaseHandSpell(
    side: HandSide,
    hand: HandState,
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    onShake: (mag: number) => void,
  ): void {
    const def = SPELLS[hand.spell];
    const mode = this.getHandMode(side);
    const charge = hand.chargeLevel;

    if (hand.chargeFx) {
      vfx.removeFx(hand.chargeFx);
      hand.chargeFx = null;
    }

    const tip = this.getHandTip(side);
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);

    if (hand.spell === "fireball" && mode?.id === "molten_lob") {
      const target = this.computeLobTarget(
        hasMouseMoved,
        mouseWorldSx,
        mouseWorldSy,
        charge,
        world,
      );
      projectiles.spawnMoltenLob(
        tip.wx,
        tip.wy,
        target.targetWx,
        target.targetWy,
        tip.zHeight,
        charge,
        vfx,
      );
      this.lobThrowTimer = this.lobThrowDuration;
      this.lobThrowDirFx = dirFx;
      this.lobThrowDirFy = dirFy;
    } else {
      projectiles.spawnFireball(tip.wx, tip.wy, dirFx, dirFy, tip.zHeight, charge, vfx);
    }

    hand.cooldown = def.tapCooldown + (def.chargedCooldown - def.tapCooldown) * charge;
    hand.regenDelayTimer = def.regenDelay + charge * 0.35;
    hand.poseTimer = def.followDuration + charge * 0.1;
    if (hand.spell === "fireball" && mode?.id === "molten_lob") {
      hand.poseTimer = Math.max(hand.poseTimer, this.lobThrowDuration);
    }
    hand.isCharging = false;
    hand.chargeLevel = 0;
    onShake(0.75 + charge * 1.9);
  }

  private updateHand(
    dt: number,
    side: HandSide,
    hand: HandState,
    held: boolean,
    tapped: boolean,
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    dummies: readonly StrawDummy[],
    walls: readonly StoneWall[],
    onShake: (mag: number) => void,
  ): void {
    if (hand.cooldown > 0) {
      hand.cooldown = Math.max(0, hand.cooldown - dt);
    }
    if (hand.poseTimer > 0) {
      hand.poseTimer = Math.max(0, hand.poseTimer - dt);
    }

    if (hand.spell === "none") {
      if (hand.isCharging || hand.chargeFx || hand.isChanneling || hand.beamFx || hand.flameFx) {
        this.cancelHandCharge(hand, vfx);
      }
      return;
    }

    const def = SPELLS[hand.spell];
    const mode = this.getHandMode(side);

    if (hand.spell === "arcana" && mode?.id === "curve_card") {
      const extraCost = Math.max(1, def.maxCost - def.minCost);

      const releaseCard = (): void => {
        const charge = hand.chargeLevel;
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        const tip = this.getHandTip(side);
        const path = this.buildCleanCardCurve(tip, hand.curveRawPoints, world);
        projectiles.spawnArcanaCard(path, tip.zHeight, charge, vfx);

        hand.curveRawPoints = [];
        hand.curveLocked = false;
        hand.cooldown = def.tapCooldown + (def.chargedCooldown - def.tapCooldown) * charge;
        hand.regenDelayTimer = def.regenDelay + charge * 0.25;
        hand.poseTimer = def.followDuration + charge * 0.08;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        onShake(0.55 + charge * 0.45);
      };

      if (hand.isCharging) {
        if (held) {
          hand.poseTimer = Math.max(hand.poseTimer, 0.05);
          if (hand.chargeLevel < 1 && hand.capacity > 0 && def.chargeTime > 0) {
            const maxGainByCap = hand.capacity / extraCost;
            const deltaCharge = Math.min(
              1 - hand.chargeLevel,
              dt / def.chargeTime,
              maxGainByCap,
            );
            hand.chargeLevel += deltaCharge;
            hand.capacity = Math.max(0, hand.capacity - deltaCharge * extraCost);
          }

          if (hasMouseMoved && !hand.curveLocked) {
            const pts = hand.curveRawPoints;
            if (pts.length === 0) {
              pts.push({ sx: mouseWorldSx, sy: mouseWorldSy });
            } else {
              const last = pts[pts.length - 1];
              const stepFloor = Math.hypot(
                mouseWorldSx - last.sx,
                (mouseWorldSy - last.sy) / ISO_SQUASH,
              );
              let totalLen = 0;
              for (let i = 1; i < pts.length; i++) {
                totalLen += Math.hypot(
                  pts[i].sx - pts[i - 1].sx,
                  (pts[i].sy - pts[i - 1].sy) / ISO_SQUASH,
                );
              }
              if (stepFloor >= 8) {
                pts.push({ sx: mouseWorldSx, sy: mouseWorldSy });
                totalLen += stepFloor;
                if (totalLen >= 260) {
                  hand.curveLocked = true;
                }
              }
            }
          }

          const tip = this.getHandTip(side);
          if (hand.chargeFx) {
            hand.chargeFx.options.x = Math.round(tip.screenSx);
            hand.chargeFx.options.y = Math.round(tip.screenSy);
            hand.chargeFx.options.charge = hand.chargeLevel;
            vfx.setSortY(hand.chargeFx, tip.groundSy);
          }
        } else {
          releaseCard();
        }
      } else {
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        const wantsCast = held || tapped;
        if (
          wantsCast &&
          hand.cooldown <= 0 &&
          hand.capacity >= def.minCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - def.minCost);
          hand.chargeLevel = 0;
          hand.curveLocked = false;
          const tip = this.getHandTip(side);
          hand.curveRawPoints = hasMouseMoved
            ? [{ sx: mouseWorldSx, sy: mouseWorldSy }]
            : [{ sx: tip.screenSx, sy: tip.groundSy }];

          if (!held && tapped) {
            releaseCard();
          } else {
            hand.isCharging = true;
            hand.poseTimer = 0.08;
            hand.chargeFx = vfx.spawnHandCharge(
              tip.screenSx,
              tip.screenSy,
              0.88,
              tip.groundSy,
              "arcane",
            );
          }
        }
      }
      return;
    }

    if (hand.spell === "arcana" && mode?.id === "ricochet_ring") {
      const ringMinCost = 14;
      const ringMaxCost = 45;
      const ringChargeTime = 0.8;
      const ringTapCooldown = 0.18;
      const ringChargedCooldown = 0.34;
      const ringExtraCost = ringMaxCost - ringMinCost;

      const releaseRing = (): void => {
        const charge = hand.chargeLevel;
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        const tip = this.getHandTip(side);
        const dirFx = -Math.sin(this.turn);
        const dirFy = Math.cos(this.turn);
        projectiles.spawnArcanaRing(side, tip.wx, tip.wy, dirFx, dirFy, tip.zHeight, charge, vfx);

        hand.cooldown = ringTapCooldown + (ringChargedCooldown - ringTapCooldown) * charge;
        hand.regenDelayTimer = 0.35 + charge * 0.25;
        hand.poseTimer = 0.16 + charge * 0.08;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        onShake(0.6 + charge * 0.55);
      };

      if (hand.isCharging) {
        if (held) {
          hand.poseTimer = Math.max(hand.poseTimer, 0.05);
          if (hand.chargeLevel < 1 && hand.capacity > 0) {
            const maxGainByCap = hand.capacity / ringExtraCost;
            const deltaCharge = Math.min(
              1 - hand.chargeLevel,
              dt / ringChargeTime,
              maxGainByCap,
            );
            hand.chargeLevel += deltaCharge;
            hand.capacity = Math.max(0, hand.capacity - deltaCharge * ringExtraCost);
          }
          const tip = this.getHandTip(side);
          if (hand.chargeFx) {
            hand.chargeFx.options.x = Math.round(tip.screenSx);
            hand.chargeFx.options.y = Math.round(tip.screenSy);
            hand.chargeFx.options.charge = hand.chargeLevel;
            vfx.setSortY(hand.chargeFx, tip.groundSy);
          }
        } else {
          releaseRing();
        }
      } else {
        const ringLocked = projectiles.hasLockedLoopRing(side);
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (!ringLocked && hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        const wantsCast = held || tapped;
        if (
          wantsCast &&
          !ringLocked &&
          hand.cooldown <= 0 &&
          hand.capacity >= ringMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - ringMinCost);
          hand.chargeLevel = 0;
          if (!held && tapped) {
            releaseRing();
          } else {
            hand.isCharging = true;
            hand.poseTimer = 0.08;
            const tip = this.getHandTip(side);
            hand.chargeFx = vfx.spawnHandCharge(
              tip.screenSx,
              tip.screenSy,
              0.88,
              tip.groundSy,
              "arcane",
            );
          }
        }
      }
      return;
    }

    if (hand.spell === "arcana" && mode?.id === "recall_blade") {
      const bladeMinCost = 16;
      const bladeMaxCost = 46;
      const bladeChargeTime = 0.72;
      const bladeTapCooldown = 0.2;
      const bladeChargedCooldown = 0.35;
      const bladeExtraCost = bladeMaxCost - bladeMinCost;

      const releaseBladeThrow = (): void => {
        const charge = hand.chargeLevel;
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        const tip = this.getHandTip(side);
        const dirFx = -Math.sin(this.turn);
        const dirFy = Math.cos(this.turn);
        projectiles.spawnRecallBlade(side, tip.wx, tip.wy, dirFx, dirFy, tip.zHeight, charge, vfx);

        hand.cooldown = bladeTapCooldown + (bladeChargedCooldown - bladeTapCooldown) * charge;
        hand.regenDelayTimer = 0.36 + charge * 0.24;
        hand.poseTimer = 0.18 + charge * 0.08;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        onShake(0.65 + charge * 0.55);
      };

      if (hand.isCharging) {
        if (held) {
          hand.poseTimer = Math.max(hand.poseTimer, 0.05);
          if (hand.chargeLevel < 1 && hand.capacity > 0) {
            const maxGainByCap = hand.capacity / bladeExtraCost;
            const deltaCharge = Math.min(
              1 - hand.chargeLevel,
              dt / bladeChargeTime,
              maxGainByCap,
            );
            hand.chargeLevel += deltaCharge;
            hand.capacity = Math.max(0, hand.capacity - deltaCharge * bladeExtraCost);
          }
          const tip = this.getHandTip(side);
          if (hand.chargeFx) {
            hand.chargeFx.options.x = Math.round(tip.screenSx);
            hand.chargeFx.options.y = Math.round(tip.screenSy);
            hand.chargeFx.options.charge = hand.chargeLevel;
            vfx.setSortY(hand.chargeFx, tip.groundSy);
          }
        } else {
          releaseBladeThrow();
        }
      } else {
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        if (tapped && projectiles.hasPlantedBlades(side) && this.blinkAnimTime <= 0) {
          projectiles.recallBlades(side, vfx);
          const pos = this.getHandCrystalScreenPos(side);
          vfx.spawnCrystalSpark(
            pos.screenSx,
            pos.screenSy,
            this.getHandCrystalColor(side),
            pos.isInFront ? this.sy + 2 : this.sy - 1,
          );
          hand.poseTimer = 0.24;
          hand.cooldown = 0.22;
          hand.regenDelayTimer = Math.max(hand.regenDelayTimer, 0.25);
          onShake(0.85);
          return;
        }

        const wantsCast = held || tapped;
        if (
          wantsCast &&
          !projectiles.hasPlantedBlades(side) &&
          hand.cooldown <= 0 &&
          hand.capacity >= bladeMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - bladeMinCost);
          hand.chargeLevel = 0;
          if (!held && tapped) {
            releaseBladeThrow();
          } else {
            hand.isCharging = true;
            hand.poseTimer = 0.08;
            const tip = this.getHandTip(side);
            hand.chargeFx = vfx.spawnHandCharge(
              tip.screenSx,
              tip.screenSy,
              0.88,
              tip.groundSy,
              "arcane",
            );
          }
        }
      }
      return;
    }

    if (hand.spell === "fireball" && mode?.id === "flamethrower") {
      const flameMinCost = 10;
      const flameTapDuration = 0.18;
      const flameDrainRate = 34;
      const flameCooldown = 0.16;
      const flameRegenDelay = 0.4;
      const flameFollow = 0.14;
      const otherSide: HandSide = side === "left" ? "right" : "left";
      const otherHand = otherSide === "left" ? this.leftHand : this.rightHand;
      const isDualFlame =
        otherHand.spell === "fireball" &&
        this.getHandMode(otherSide)?.id === "flamethrower" &&
        otherHand.isChanneling &&
        Boolean(otherHand.flameFx);
      const coneRange = isDualFlame ? 162 : 108;

      const dealFlameConeDamage = (
        tip: { wx: number; wy: number },
        dirFx: number,
        dirFy: number,
      ): void => {
        for (const d of dummies) {
          if (!d.isAlive) continue;
          const dxF = d.sx - this.sx;
          const dyF = (d.sy - this.sy) / ISO_SQUASH;
          const proj = dxF * dirFx + dyF * dirFy;
          const perp = Math.abs(dxF * -dirFy + dyF * dirFx);
          if (proj <= 6 || proj > coneRange) continue;
          const maxHalfW =
            (isDualFlame ? 13 : 10) + (proj / coneRange) * (isDualFlame ? 34 : 26);
          if (perp > maxHalfW) continue;
          if (this.isOccludedByWall(tip.wx, tip.wy, d.wx, d.wy, walls, 0.05)) continue;
          const closeness = Math.max(0, Math.min(1, 1 - (proj - 16) / (coneRange - 16)));
          const tickDmg = Math.round((3 + closeness * 6) * (isDualFlame ? 1.45 : 1));
          const isCloseHit = closeness >= (isDualFlame ? 0.45 : 0.65);
          d.takeDamage(tickDmg, dirFx, dirFy, isCloseHit, "fire");
          d.applyBurn(
            isDualFlame ? 3.6 : 2.8,
            isDualFlame ? (closeness >= 0.5 ? 9 : 6) : closeness >= 0.55 ? 6 : 4,
          );
        }
      };

      const computeFlameSortY = (tipGroundSy: number, dirFy: number): number => {
        const reachGroundSy = this.sy + dirFy * (isDualFlame ? 81 : 54) * ISO_SQUASH;
        return tipGroundSy < this.sy && reachGroundSy < this.sy
          ? Math.max(tipGroundSy, reachGroundSy)
          : Math.max(tipGroundSy, reachGroundSy, this.sy + 1);
      };

      if (hand.isChanneling) {
        hand.beamTimer = Math.max(0, hand.beamTimer - dt);
        const keepAlive = hand.beamTimer > 0 || (held && hand.capacity > 0);

        if (keepAlive) {
          if (hand.beamTimer <= 0 && held) {
            hand.capacity = Math.max(0, hand.capacity - flameDrainRate * dt);
          }
          hand.poseTimer = Math.max(hand.poseTimer, 0.06);

          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          const dirFy = Math.cos(this.turn);
          const sortY = computeFlameSortY(tip.groundSy, dirFy);

          if (hand.flameFx) {
            hand.flameFx.options.x = Math.round(tip.screenSx);
            hand.flameFx.options.y = Math.round(tip.screenSy);
            hand.flameFx.options.originSx = tip.screenSx;
            hand.flameFx.options.originSy = tip.groundSy;
            hand.flameFx.options.zHeight = tip.zHeight;
            hand.flameFx.options.dirFx = dirFx;
            hand.flameFx.options.dirFy = dirFy;
            hand.flameFx.options.active = true;
            hand.flameFx.options.boosted = isDualFlame;
            hand.flameFx.options.walls = walls;
            vfx.setSortY(hand.flameFx, sortY);
          }

          hand.beamDamageTimer -= dt;
          if (hand.beamDamageTimer <= 0) {
            hand.beamDamageTimer = 0.13;
            dealFlameConeDamage(tip, dirFx, dirFy);
          }
          if (held) onShake(isDualFlame ? 0.58 : 0.32);
        } else {
          if (hand.flameFx) {
            hand.flameFx.options.active = false;
            hand.flameFx.stop();
            hand.flameFx = null;
          }
          hand.isChanneling = false;
          hand.beamDamageTimer = 0;
          hand.cooldown = flameCooldown;
          hand.regenDelayTimer = flameRegenDelay;
          hand.poseTimer = flameFollow;
        }
      } else {
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        const wantsCast = held || tapped;
        if (
          wantsCast &&
          hand.cooldown <= 0 &&
          hand.capacity >= flameMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - flameMinCost);
          hand.isChanneling = true;
          hand.beamTimer = flameTapDuration;
          hand.beamDamageTimer = 0.13;
          hand.poseTimer = flameTapDuration + flameFollow;

          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          const dirFy = Math.cos(this.turn);
          const sortY = computeFlameSortY(tip.groundSy, dirFy);

          hand.flameFx = vfx.spawnFlamethrower(
            tip.screenSx,
            tip.screenSy,
            tip.screenSx,
            tip.groundSy,
            tip.zHeight,
            dirFx,
            dirFy,
            sortY,
            walls,
          );
          hand.flameFx.options.boosted = isDualFlame;
          dealFlameConeDamage(tip, dirFx, dirFy);
          onShake(isDualFlame ? 0.78 : 0.55);
        }
      }
      return;
    }

    if (hand.spell === "lightning" && mode?.id === "sky_strike") {
      const skyMinCost = 24;
      const skyMaxCost = 85;
      const skyChargeTime = 0.9;
      const skyTapCooldown = 0.32;
      const skyChargedCooldown = 0.6;
      const skyExtraCost = skyMaxCost - skyMinCost;

      const triggerSkyCalldown = (): void => {
        const charge = hand.chargeLevel;
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        const tip = this.getHandTip(side);
        const target = this.computeSkyStrikeTarget(
          hasMouseMoved,
          mouseWorldSx,
          mouseWorldSy,
          world,
          walls,
        );
        projectiles.spawnSkyStrike(target.targetWx, target.targetWy, charge, vfx, walls, 0);

        if (charge >= 0.72) {
          const limit = world.half - 0.55;
          const baseAng = Math.random() * Math.PI * 2;
          for (let k = 0; k < 2; k++) {
            const ang = baseAng + k * Math.PI + (Math.random() - 0.5) * 0.7;
            const rad = 0.85 + Math.random() * 0.5;
            let sxW = Math.max(-limit, Math.min(limit, target.targetWx + Math.cos(ang) * rad));
            let syW = Math.max(-limit, Math.min(limit, target.targetWy + Math.sin(ang) * rad));
            for (const w of walls) {
              const res = w.resolveCircle(sxW, syW, 0.25);
              if (res.hit) {
                sxW = Math.max(-limit, Math.min(limit, res.wx));
                syW = Math.max(-limit, Math.min(limit, res.wy));
              }
            }
            projectiles.spawnSkyStrike(sxW, syW, 0.35, vfx, walls, 0.22 * (k + 1));
          }
        }

        vfx.spawnCrystalSpark(
          tip.screenSx,
          tip.screenSy,
          this.getHandCrystalColor(side),
          tip.groundSy + 1,
        );
        hand.cooldown = skyTapCooldown + (skyChargedCooldown - skyTapCooldown) * charge;
        hand.regenDelayTimer = 0.48 + charge * 0.32;
        hand.poseTimer = 0.32;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        onShake(0.6 + charge * 0.7);
      };

      if (hand.isCharging) {
        if (held) {
          hand.poseTimer = Math.max(hand.poseTimer, 0.06);
          if (hand.chargeLevel < 1 && hand.capacity > 0) {
            const maxGainByCap = hand.capacity / skyExtraCost;
            const deltaCharge = Math.min(
              1 - hand.chargeLevel,
              dt / skyChargeTime,
              maxGainByCap,
            );
            hand.chargeLevel += deltaCharge;
            hand.capacity = Math.max(0, hand.capacity - deltaCharge * skyExtraCost);
          }

          const tip = this.getHandTip(side);
          if (hand.chargeFx) {
            hand.chargeFx.options.x = Math.round(tip.screenSx);
            hand.chargeFx.options.y = Math.round(tip.screenSy);
            hand.chargeFx.options.charge = hand.chargeLevel;
            vfx.setSortY(hand.chargeFx, tip.groundSy);
          }
        } else {
          triggerSkyCalldown();
        }
      } else {
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        const wantsCast = held || tapped;
        if (
          wantsCast &&
          hand.cooldown <= 0 &&
          hand.capacity >= skyMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - skyMinCost);
          hand.chargeLevel = 0;
          if (!held && tapped) {
            triggerSkyCalldown();
          } else {
            hand.isCharging = true;
            hand.poseTimer = 0.08;
            const tip = this.getHandTip(side);
            hand.chargeFx = vfx.spawnHandCharge(
              tip.screenSx,
              tip.screenSy,
              0.88,
              tip.groundSy,
              "lightning",
            );
          }
        }
      }
      return;
    }

    if (hand.spell === "lightning" && mode?.id === "storm_orb") {
      const orbMinCost = 20;
      const orbMaxCost = 85;
      const orbChargeTime = 0.95;
      const orbTapCooldown = 0.35;
      const orbChargedCooldown = 0.6;
      const orbExtraCost = orbMaxCost - orbMinCost;

      const releaseStormOrb = (): void => {
        const charge = hand.chargeLevel;
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        const tip = this.getHandTip(side);
        const dirFx = -Math.sin(this.turn);
        const dirFy = Math.cos(this.turn);
        projectiles.spawnStormOrb(tip.wx, tip.wy, dirFx, dirFy, tip.zHeight, charge, vfx);

        hand.cooldown = orbTapCooldown + (orbChargedCooldown - orbTapCooldown) * charge;
        hand.regenDelayTimer = 0.45 + charge * 0.35;
        hand.poseTimer = 0.22 + charge * 0.1;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        onShake(0.65 + charge * 1.15);
      };

      if (hand.isCharging) {
        if (held) {
          hand.poseTimer = Math.max(hand.poseTimer, 0.05);
          if (hand.chargeLevel < 1 && hand.capacity > 0) {
            const maxGainByCap = hand.capacity / orbExtraCost;
            const deltaCharge = Math.min(
              1 - hand.chargeLevel,
              dt / orbChargeTime,
              maxGainByCap,
            );
            hand.chargeLevel += deltaCharge;
            hand.capacity = Math.max(0, hand.capacity - deltaCharge * orbExtraCost);
          }
          const tip = this.getHandTip(side);
          if (hand.chargeFx) {
            hand.chargeFx.options.x = Math.round(tip.screenSx);
            hand.chargeFx.options.y = Math.round(tip.screenSy);
            hand.chargeFx.options.charge = hand.chargeLevel;
            vfx.setSortY(hand.chargeFx, tip.groundSy);
          }
        } else {
          releaseStormOrb();
        }
      } else {
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        const wantsCast = held || tapped;
        if (
          wantsCast &&
          hand.cooldown <= 0 &&
          hand.capacity >= orbMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - orbMinCost);
          hand.chargeLevel = 0;
          if (!held && tapped) {
            releaseStormOrb();
          } else {
            hand.isCharging = true;
            hand.poseTimer = 0.08;
            const tip = this.getHandTip(side);
            hand.chargeFx = vfx.spawnHandCharge(
              tip.screenSx,
              tip.screenSy,
              0.88,
              tip.groundSy,
              "lightning",
            );
          }
        }
      }
      return;
    }

    if (def.kind === "beam_channel") {
      if (hand.isChanneling) {
        hand.beamTimer = Math.max(0, hand.beamTimer - dt);
        const keepAlive =
          (hand.grabbedOrbId === null && hand.beamTimer > 0) || (held && hand.capacity > 0);

        if (keepAlive) {
          const isSustained = hand.beamTimer <= 0 && held;
          if (isSustained) {
            hand.capacity = Math.max(0, hand.capacity - def.drainRate * dt);
          }
          hand.poseTimer = Math.max(hand.poseTimer, 0.06);

          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          const dirFy = Math.cos(this.turn);

          if (hand.grabbedOrbId === null) {
            const foundOrb = projectiles.findGrabbableStormOrb(
              tip.wx,
              tip.wy,
              this.sx,
              this.sy,
              dirFx,
              dirFy,
              hasMouseMoved,
              mouseWorldSx,
              mouseWorldSy,
              walls,
            );
            if (foundOrb) {
              hand.grabbedOrbId = foundOrb.id;
            }
          }

          let grabbedPos: { sx: number; sy: number; groundSy: number; zHeight: number } | null = null;
          if (hand.grabbedOrbId !== null) {
            grabbedPos = projectiles.dragStormOrb(
              hand.grabbedOrbId,
              side,
              this.sx,
              this.sy,
              hasMouseMoved,
              mouseWorldSx,
              mouseWorldSy,
              dirFx,
              dirFy,
              dt,
              world,
              walls,
            );
            if (!grabbedPos) {
              hand.grabbedOrbId = null;
            }
          }

          if (grabbedPos) {
            hand.beamTargetSx = grabbedPos.sx;
            hand.beamTargetSy = grabbedPos.sy;
            if (hand.beamFx) {
              hand.beamFx.options.x = Math.round(tip.screenSx);
              hand.beamFx.options.y = Math.round(tip.screenSy);
              hand.beamFx.options.dx = Math.round(grabbedPos.sx - tip.screenSx);
              hand.beamFx.options.dy = Math.round(grabbedPos.sy - tip.screenSy);
              hand.beamFx.options.power = 1.15;
              const sortY = Math.max(tip.groundSy, grabbedPos.groundSy + 0.5, this.sy + 1);
              vfx.setSortY(hand.beamFx, sortY);
            }
            if (held) onShake(0.35);
          } else {
            const target = this.computeBeamTarget(
              tip,
              hasMouseMoved,
              mouseWorldSx,
              mouseWorldSy,
              world,
              dummies,
              walls,
            );
            hand.beamTargetSx = target.targetSx;
            hand.beamTargetSy = target.targetSy;

            if (target.hitWall && Math.random() < dt * 26) {
              const ang = Math.random() * Math.PI * 2;
              world.spawnDust(
                target.targetSx + (Math.random() - 0.5) * 4,
                target.targetSy + (Math.random() - 0.5) * 3,
                Math.cos(ang) * 26,
                Math.sin(ang) * 14 - 8,
                Math.random() < 0.45 ? "#ffffff" : "#9af2ff",
              );
            }

            if (isSustained) {
              hand.beamDamageTimer -= dt;
              if (hand.beamDamageTimer <= 0) {
                hand.beamDamageTimer = 0.15;
                if (target.lockedDummy) {
                  target.lockedDummy.takeDamage(7, dirFx, dirFy, false, "lightning");
                }
              }
            }

            if (hand.beamFx) {
              hand.beamFx.options.x = Math.round(tip.screenSx);
              hand.beamFx.options.y = Math.round(tip.screenSy);
              hand.beamFx.options.dx = Math.round(target.targetSx - tip.screenSx);
              hand.beamFx.options.dy = Math.round(target.targetSy - tip.screenSy);
              hand.beamFx.options.power = isSustained ? 1.05 : 0.85;
              const baseSort =
                tip.groundSy < this.sy && target.groundSy < this.sy
                  ? Math.max(tip.groundSy, target.groundSy)
                  : Math.max(tip.groundSy, target.groundSy, this.sy + 1);
              const sortY =
                target.lockedDummy || target.hitWall
                  ? Math.max(baseSort, target.groundSy + 0.5)
                  : baseSort;
              vfx.setSortY(hand.beamFx, sortY);
            }
            if (held) onShake(0.45);
          }
        } else {
          if (hand.grabbedOrbId !== null) {
            projectiles.releaseStormOrb(hand.grabbedOrbId, side, world);
            hand.grabbedOrbId = null;
          }
          if (hand.beamFx) {
            vfx.removeFx(hand.beamFx);
            hand.beamFx = null;
          }
          hand.isChanneling = false;
          hand.beamDamageTimer = 0;
          hand.cooldown = def.tapCooldown;
          hand.regenDelayTimer = def.regenDelay;
          hand.poseTimer = def.followDuration;
        }
      } else {
        if (hand.regenDelayTimer > 0) {
          hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
        } else if (hand.capacity < def.maxCapacity) {
          hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
        }

        const wantsCast = held || tapped;
        if (wantsCast && hand.cooldown <= 0 && hand.capacity >= def.minCost && this.blinkAnimTime <= 0) {
          hand.capacity = Math.max(0, hand.capacity - def.minCost);
          hand.isChanneling = true;
          hand.beamTimer = def.tapDuration;
          hand.beamDamageTimer = 0.15;
          hand.poseTimer = def.tapDuration + def.followDuration;

          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          const dirFy = Math.cos(this.turn);

          const foundOrb = projectiles.findGrabbableStormOrb(
            tip.wx,
            tip.wy,
            this.sx,
            this.sy,
            dirFx,
            dirFy,
            hasMouseMoved,
            mouseWorldSx,
            mouseWorldSy,
            walls,
          );

          if (foundOrb) {
            hand.grabbedOrbId = foundOrb.id;
            const grabbedPos =
              projectiles.dragStormOrb(
                foundOrb.id,
                side,
                this.sx,
                this.sy,
                hasMouseMoved,
                mouseWorldSx,
                mouseWorldSy,
                dirFx,
                dirFy,
                dt,
                world,
                walls,
              ) ?? foundOrb;
            hand.beamTargetSx = grabbedPos.sx;
            hand.beamTargetSy = grabbedPos.sy;
            const sortY = Math.max(tip.groundSy, grabbedPos.groundSy + 0.5, this.sy + 1);
            hand.beamFx = vfx.spawnLightningBeam(
              tip.screenSx,
              tip.screenSy,
              grabbedPos.sx - tip.screenSx,
              grabbedPos.sy - tip.screenSy,
              1.1,
              sortY,
            );
            onShake(1.0);
          } else {
            const target = this.computeBeamTarget(
              tip,
              hasMouseMoved,
              mouseWorldSx,
              mouseWorldSy,
              world,
              dummies,
              walls,
            );
            hand.beamTargetSx = target.targetSx;
            hand.beamTargetSy = target.targetSy;

            if (target.lockedDummy) {
              target.lockedDummy.takeDamage(12, dirFx, dirFy, false, "lightning");
            } else if (target.hitWall) {
              for (let k = 0; k < 2; k++) {
                const ang = Math.random() * Math.PI * 2;
                world.spawnDust(
                  target.targetSx,
                  target.targetSy,
                  Math.cos(ang) * 30,
                  Math.sin(ang) * 16 - 10,
                  k === 0 ? "#ffffff" : "#9af2ff",
                );
              }
            }

            const baseSort =
              tip.groundSy < this.sy && target.groundSy < this.sy
                ? Math.max(tip.groundSy, target.groundSy)
                : Math.max(tip.groundSy, target.groundSy, this.sy + 1);
            const sortY =
              target.lockedDummy || target.hitWall
                ? Math.max(baseSort, target.groundSy + 0.5)
                : baseSort;

            hand.beamFx = vfx.spawnLightningBeam(
              tip.screenSx,
              tip.screenSy,
              target.targetSx - tip.screenSx,
              target.targetSy - tip.screenSy,
              0.9,
              sortY,
            );
            onShake(1.15);
          }
        }
      }
      return;
    }

    const extraCost = Math.max(1, def.maxCost - def.minCost);

    if (hand.isCharging) {
      if (held) {
        hand.poseTimer = Math.max(hand.poseTimer, 0.05);
        if (hand.chargeLevel < 1 && hand.capacity > 0 && def.chargeTime > 0) {
          const maxGainByCap = hand.capacity / extraCost;
          const deltaCharge = Math.min(1 - hand.chargeLevel, dt / def.chargeTime, maxGainByCap);
          hand.chargeLevel += deltaCharge;
          hand.capacity = Math.max(0, hand.capacity - deltaCharge * extraCost);
        }

        const tip = this.getHandTip(side);
        if (hand.chargeFx) {
          hand.chargeFx.options.x = Math.round(tip.screenSx);
          hand.chargeFx.options.y = Math.round(tip.screenSy);
          hand.chargeFx.options.charge = hand.chargeLevel;
          vfx.setSortY(hand.chargeFx, tip.groundSy);
        }
      } else {
        this.releaseHandSpell(
          side,
          hand,
          hasMouseMoved,
          mouseWorldSx,
          mouseWorldSy,
          world,
          vfx,
          projectiles,
          onShake,
        );
      }
    } else {
      // Regenerate capacity when idle after regen delay
      if (hand.regenDelayTimer > 0) {
        hand.regenDelayTimer = Math.max(0, hand.regenDelayTimer - dt);
      } else if (hand.capacity < def.maxCapacity) {
        hand.capacity = Math.min(def.maxCapacity, hand.capacity + def.regenRate * dt);
      }

      const wantsCast = held || tapped;
      if (wantsCast && hand.cooldown <= 0 && hand.capacity >= def.minCost && this.blinkAnimTime <= 0) {
        hand.capacity = Math.max(0, hand.capacity - def.minCost);
        hand.chargeLevel = 0;

        if (!held && tapped) {
          // Ultra-fast tap released within 1 frame -> fire quick mini spell immediately
          this.releaseHandSpell(
            side,
            hand,
            hasMouseMoved,
            mouseWorldSx,
            mouseWorldSy,
            world,
            vfx,
            projectiles,
            onShake,
          );
        } else {
          hand.isCharging = true;
          hand.poseTimer = 0.08;
          const tip = this.getHandTip(side);
          hand.chargeFx = vfx.spawnHandCharge(tip.screenSx, tip.screenSy, 0.85, tip.groundSy);
        }
      }
    }
  }

  private startBlink(
    ix: number,
    iy: number,
    world: IsoWorld,
    dummies: readonly StrawDummy[],
    walls: readonly StoneWall[],
    vfx: VfxManager,
  ): void {
    const startPos = worldToScreen(this.wx, this.wy);
    const dirFx = ix !== 0 || iy !== 0 ? ix : -Math.sin(this.turn);
    const dirFy = ix !== 0 || iy !== 0 ? iy : Math.cos(this.turn);

    const stepDelta = screenToWorld(
      dirFx * this.blinkDistance,
      dirFy * this.blinkDistance * ISO_SQUASH,
    );

    const limit = world.half - this.tileMargin;
    this.blinkStartWx = this.wx;
    this.blinkStartWy = this.wy;
    let endWx = Math.max(-limit, Math.min(limit, this.wx + stepDelta.wx));
    let endWy = Math.max(-limit, Math.min(limit, this.wy + stepDelta.wy));

    for (const d of dummies) {
      if (!d.isAlive) continue;
      const dx = endWx - d.wx;
      const dy = endWy - d.wy;
      const dist = Math.hypot(dx, dy);
      const minDist = d.radius + 0.45;
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const ny = dist > 0.001 ? dy / dist : 0;
        endWx = Math.max(-limit, Math.min(limit, d.wx + nx * minDist));
        endWy = Math.max(-limit, Math.min(limit, d.wy + ny * minDist));
      }
    }

    for (const w of walls) {
      const res = w.resolveCircle(endWx, endWy, 0.42);
      if (res.hit) {
        endWx = Math.max(-limit, Math.min(limit, res.wx));
        endWy = Math.max(-limit, Math.min(limit, res.wy));
      }
    }

    this.blinkEndWx = endWx;
    this.blinkEndWy = endWy;

    this.blinkAnimTime = this.blinkAnimDuration;
    this.blinkColorTimer = this.blinkColorDuration;
    this.blinkTrailSpawned = 0;
    this.blinkCooldown = this.blinkMaxCooldown;

    vfx.spawnBlinkSpark(startPos.sx, startPos.sy, 0.65);
  }

  render(
    ctx: CanvasRenderingContext2D,
    renderer: StackRenderer,
    frames: LoadedStack[],
    castStacks: CastStacks,
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
  ): void {
    // 1) Multi-frame Blink afterimages along the teleport path
    for (const ghost of this.afterimages) {
      const alpha = Math.max(0, 1 - ghost.life / ghost.maxLife) * 0.58;
      const ghostStack = frames[ghost.frameIndex % frames.length];
      renderer.draw(ctx, ghostStack, {
        x: (ghost.sx - camX) * scale,
        y: (ghost.sy - camY) * scale,
        scale,
        turn: ghost.turn,
        squash: ISO_SQUASH,
        spacing: ghost.spacing,
        outline: false,
        tintHex: ghost.tintHex,
        alpha,
      });
    }

    const posSx = this.sx;
    const posSy = this.sy;
    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vy) / this.maxSpeed);
    const isZipping = this.blinkAnimTime > 0 || this.timeRewindAnimTime > 0;
    const baseHopY = isZipping
      ? 2.2
      : speedRatio > 0.05
        ? Math.abs(Math.sin(this.walkPhase)) * 1.4
        : Math.sin(timeSec * 2.6) * 0.35 + 0.35;

    const baseTiltX = (this.vx / this.maxSpeed) * 1.15;
    const baseTiltY = (this.vy / this.maxSpeed) * 0.65;

    // Wind-up backward lean when charging Molten Lob, then sharp forward heave on throw
    const leftChargeLob =
      this.leftHand.isCharging && this.getHandMode("left")?.id === "molten_lob"
        ? this.leftHand.chargeLevel
        : -1;
    const rightChargeLob =
      this.rightHand.isCharging && this.getHandMode("right")?.id === "molten_lob"
        ? this.rightHand.chargeLevel
        : -1;
    const maxLobCharge = Math.max(leftChargeLob, rightChargeLob);

    const aimFx = -Math.sin(this.turn);
    const aimFy = Math.cos(this.turn);
    let extraTiltX = 0;
    let extraTiltY = 0;
    let extraHopY = 0;
    let bodySpacing = 1;

    if (maxLobCharge >= 0 && !isZipping) {
      const pull = 0.6 + maxLobCharge * 1.4;
      extraTiltX -= aimFx * pull;
      extraTiltY -= aimFy * ISO_SQUASH * pull;
      extraHopY += 0.5 + maxLobCharge * 0.8;
    }

    if (this.lobThrowTimer > 0 && !isZipping) {
      const p = 1 - this.lobThrowTimer / this.lobThrowDuration;
      let snap: number;
      if (p < 0.32) {
        snap = Math.sin((p / 0.32) * Math.PI * 0.5);
      } else {
        const u = (p - 0.32) / 0.68;
        snap = (1 - u) * (1 - u);
      }
      extraTiltX += this.lobThrowDirFx * 2.6 * snap;
      extraTiltY += this.lobThrowDirFy * ISO_SQUASH * 2.6 * snap;
      extraHopY += 2.2 * snap;
      bodySpacing = 1 + 0.08 * snap;
    }

    const hopY = baseHopY + extraHopY;
    const tiltX = baseTiltX + extraTiltX;
    const tiltY = baseTiltY + extraTiltY;

    const castingLeft = this.leftHand.poseTimer > 0;
    const castingRight = this.rightHand.poseTimer > 0;
    const frameIdx = this.currentFrame % frames.length;
    let activeSet: LoadedStack[];
    if (castingLeft && castingRight) {
      activeSet = castStacks.both;
    } else if (castingLeft) {
      activeSet = castStacks.left;
    } else if (castingRight) {
      activeSet = castStacks.right;
    } else {
      activeSet = frames;
    }
    const activeStack = activeSet[frameIdx % activeSet.length];

    // Crisp pixel-art cast shadow of the golem's current pose onto the isometric floor
    renderer.drawProjectedShadow(ctx, activeStack, {
      x: (posSx - camX) * scale,
      y: (posSy - camY) * scale,
      scale,
      turn: this.turn,
      squash: ISO_SQUASH,
      spacing: bodySpacing,
      hopY,
      alpha: (isZipping ? 0.18 : 0.42) * this.cloakAlpha,
    });

    if (isZipping) {
      renderer.draw(ctx, activeStack, {
        x: (posSx - camX) * scale,
        y: (posSy - camY) * scale,
        scale,
        turn: this.turn,
        squash: ISO_SQUASH,
        spacing: 1.12,
        hopY,
        tiltX,
        tiltY,
        outline: false,
        tintHex: this.timeRewindAnimTime > 0 ? "#9effc6" : "#aefaff",
        alpha: 0.92,
      });
    } else {
      renderer.draw(ctx, activeStack, {
        x: (posSx - camX) * scale,
        y: (posSy - camY) * scale,
        scale,
        turn: this.turn,
        squash: ISO_SQUASH,
        spacing: bodySpacing,
        hopY,
        tiltX,
        tiltY,
        outline: this.cloakAlpha > 0.55,
        alpha: this.cloakAlpha,
      });

      if (this.cloakAlpha < 0.95) {
        renderer.draw(ctx, activeStack, {
          x: (posSx - camX) * scale,
          y: (posSy - camY) * scale,
          scale,
          turn: this.turn,
          squash: ISO_SQUASH,
          spacing: bodySpacing,
          hopY,
          tiltX,
          tiltY,
          outline: false,
          tintHex: "#b8dcff",
          alpha: (1 - this.cloakAlpha) * 0.12,
        });
      }

      if (this.blinkColorTimer > 0) {
        const k = this.blinkColorTimer / (this.blinkColorDuration - this.blinkAnimDuration);
        const flashAlpha = Math.min(0.85, Math.max(0, k * 0.85));
        renderer.draw(ctx, activeStack, {
          x: (posSx - camX) * scale,
          y: (posSy - camY) * scale,
          scale,
          turn: this.turn,
          squash: ISO_SQUASH,
          spacing: bodySpacing,
          hopY,
          tiltX,
          tiltY,
          outline: false,
          tintHex: k > 0.55 ? "#9bf8ff" : "#a978ff",
          alpha: flashAlpha,
        });
      }

      if (this.timeColorTimer > 0) {
        const k = this.timeColorTimer / 0.28;
        const flashAlpha = Math.min(0.85, Math.max(0, k * 0.85));
        renderer.draw(ctx, activeStack, {
          x: (posSx - camX) * scale,
          y: (posSy - camY) * scale,
          scale,
          turn: this.turn,
          squash: ISO_SQUASH,
          spacing: bodySpacing,
          hopY,
          tiltX,
          tiltY,
          outline: false,
          tintHex: k > 0.55 ? "#a6ffcb" : "#2be37d",
          alpha: flashAlpha,
        });
      }
    }
  }

  renderAimPreview(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
    world: IsoWorld,
    walls: readonly StoneWall[],
  ): void {
    for (const side of ["left", "right"] as const) {
      const hand = side === "left" ? this.leftHand : this.rightHand;
      if (!hand.isCharging) continue;
      const modeId = this.getHandMode(side)?.id;

      if (hand.spell === "arcana" && modeId === "curve_card") {
        const tip = this.getHandTip(side);
        const ptsInput =
          !hand.curveLocked && hasMouseMoved
            ? [...hand.curveRawPoints, { sx: mouseWorldSx, sy: mouseWorldSy }]
            : hand.curveRawPoints;
        const floorPts = this.fitCleanCardFloorCurve(tip, ptsInput);
        if (floorPts.length >= 2) {
          let dragLen = 0;
          for (let i = 1; i < ptsInput.length; i++) {
            const a = ptsInput[i - 1];
            const b = ptsInput[i];
            dragLen += Math.hypot(b.sx - a.sx, (b.sy - a.sy) / ISO_SQUASH);
          }
          const progress = Math.min(1, dragLen / 260);

          // Split curve against solid walls to show clean clear span + wall impact X
          const clearPts: Array<{ fx: number; fy: number }> = [floorPts[0]];
          const blockedPts: Array<{ fx: number; fy: number }> = [];
          let wallClip: { sx: number; sy: number } | null = null;
          for (let i = 1; i < floorPts.length; i++) {
            if (wallClip) {
              blockedPts.push(floorPts[i]);
              continue;
            }
            const a = floorPts[i - 1];
            const b = floorPts[i];
            const wa = screenToWorld(a.fx, a.fy * ISO_SQUASH);
            const wb = screenToWorld(b.fx, b.fy * ISO_SQUASH);
            let bestHit: { t: number; hitWx: number; hitWy: number } | null = null;
            for (const w of walls) {
              const hit = w.raycast(wa.wx, wa.wy, wb.wx - wa.wx, wb.wy - wa.wy, 0.12);
              if (hit && hit.t < 1 && (!bestHit || hit.t < bestHit.t)) {
                bestHit = hit;
              }
            }
            if (bestHit) {
              const hp = worldToScreen(bestHit.hitWx, bestHit.hitWy);
              wallClip = hp;
              const hitFloor = { fx: hp.sx, fy: hp.sy / ISO_SQUASH };
              clearPts.push(hitFloor);
              blockedPts.push(hitFloor, b);
            } else {
              clearPts.push(b);
            }
          }

          const pulse = 0.78 + 0.22 * Math.sin(timeSec * 14);
          const locked = hand.curveLocked;
          const isVolley = hand.chargeLevel >= 0.55;
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          // Convert clearPts to canvas pixel coordinates & precompute arc-length sampler
          const scrPts = clearPts.map((pt) => ({
            x: (pt.fx - camX) * scale,
            y: (pt.fy * ISO_SQUASH - camY) * scale,
          }));
          const cumDist: number[] = [0];
          for (let i = 1; i < scrPts.length; i++) {
            cumDist.push(
              cumDist[i - 1] + Math.hypot(scrPts[i].x - scrPts[i - 1].x, scrPts[i].y - scrPts[i - 1].y),
            );
          }
          const totalDist = cumDist[cumDist.length - 1];

          const sampleAt = (s: number): { x: number; y: number; ang: number } => {
            const clamped = Math.max(0, Math.min(totalDist, s));
            let idx = 1;
            while (idx < cumDist.length - 1 && cumDist[idx] < clamped) idx++;
            const segStart = cumDist[idx - 1];
            const segEnd = cumDist[idx];
            const denom = Math.max(1e-4, segEnd - segStart);
            const u = (clamped - segStart) / denom;
            const a = scrPts[idx - 1];
            const b = scrPts[idx];
            return {
              x: a.x + (b.x - a.x) * u,
              y: a.y + (b.y - a.y) * u,
              ang: Math.atan2(b.y - a.y, b.x - a.x),
            };
          };

          const traceClear = (): void => {
            ctx.beginPath();
            for (let i = 0; i < scrPts.length; i++) {
              if (i === 0) ctx.moveTo(scrPts[i].x, scrPts[i].y);
              else ctx.lineTo(scrPts[i].x, scrPts[i].y);
            }
          };

          const drawDiamond = (
            cx: number,
            cy: number,
            r: number,
            fill: string,
            stroke?: string,
          ): void => {
            ctx.beginPath();
            ctx.moveTo(cx, cy - r * 0.8);
            ctx.lineTo(cx + r, cy);
            ctx.lineTo(cx, cy + r * 0.8);
            ctx.lineTo(cx - r, cy);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            if (stroke) {
              ctx.strokeStyle = stroke;
              ctx.lineWidth = Math.max(1, scale * 0.45);
              ctx.stroke();
            }
          };

          // 1) Faded clipped tail behind a wall obstacle
          if (blockedPts.length >= 2) {
            ctx.strokeStyle = "rgba(255, 88, 122, 0.22)";
            ctx.lineWidth = Math.max(1, scale * 0.55);
            ctx.setLineDash([2 * scale, 2.8 * scale]);
            ctx.beginPath();
            for (let i = 0; i < blockedPts.length; i++) {
              const px = (blockedPts[i].fx - camX) * scale;
              const py = (blockedPts[i].fy * ISO_SQUASH - camY) * scale;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // 2) Soft arcane floor illumination halo beneath the clear ribbon
          if (totalDist > 2) {
            ctx.strokeStyle = isVolley
              ? `rgba(220, 118, 255, ${(0.18 * pulse).toFixed(3)})`
              : "rgba(156, 52, 255, 0.16)";
            ctx.lineWidth = Math.max(4, scale * 3.1);
            traceClear();
            ctx.stroke();
          }

          if (locked) {
            // 3A) LOCKED: Luminous solid multi-layer arcane energy ribbon + gliding sparkles
            ctx.strokeStyle = isVolley
              ? `rgba(255, 198, 112, ${(0.42 * pulse).toFixed(3)})`
              : `rgba(202, 92, 255, ${(0.45 * pulse).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.5, scale * 1.65);
            traceClear();
            ctx.stroke();

            ctx.strokeStyle = isVolley ? "#fff0ff" : "#f2c4ff";
            ctx.lineWidth = Math.max(1.2, scale * 0.7);
            traceClear();
            ctx.stroke();

            // 4 fast-streaming sparkle diamonds gliding smoothly along the locked ribbon
            if (totalDist > 12) {
              for (let k = 0; k < 4; k++) {
                const phase = ((timeSec * 1.85 + k * 0.25) % 1) * totalDist;
                const sp = sampleAt(phase);
                drawDiamond(
                  sp.x,
                  sp.y,
                  2.1 * scale,
                  isVolley ? "#ffe89e" : "#ffffff",
                  "#7a26d4",
                );
              }
            }
          } else {
            // 3B) DRAWING: Delicate violet guide thread + marching arcane chevrons & diamond pips
            ctx.strokeStyle = isVolley
              ? "rgba(232, 148, 255, 0.36)"
              : "rgba(182, 86, 255, 0.32)";
            ctx.lineWidth = Math.max(1, scale * 0.52);
            traceClear();
            ctx.stroke();

            if (totalDist > 8) {
              const step = 11 * scale;
              const phase = (timeSec * 44 * scale) % step;
              let idx = 0;
              for (let d = phase + 4 * scale; d < totalDist - 4 * scale; d += step) {
                const pt = sampleAt(d);
                const wave = 0.65 + 0.35 * Math.sin(timeSec * 10 - idx * 0.85);
                if (idx % 2 === 0) {
                  // Crisp directional chevron pointing forward along curve tangent
                  const len = 2.6 * scale;
                  ctx.strokeStyle = "#3a1069";
                  ctx.lineWidth = Math.max(2, scale * 1.1);
                  ctx.beginPath();
                  ctx.moveTo(
                    pt.x - Math.cos(pt.ang - 0.68) * len,
                    pt.y - Math.sin(pt.ang - 0.68) * len,
                  );
                  ctx.lineTo(pt.x, pt.y);
                  ctx.lineTo(
                    pt.x - Math.cos(pt.ang + 0.68) * len,
                    pt.y - Math.sin(pt.ang + 0.68) * len,
                  );
                  ctx.stroke();

                  ctx.strokeStyle = isVolley
                    ? `rgba(255, 224, 148, ${wave.toFixed(3)})`
                    : `rgba(244, 186, 255, ${wave.toFixed(3)})`;
                  ctx.lineWidth = Math.max(1.2, scale * 0.62);
                  ctx.stroke();
                } else {
                  drawDiamond(
                    pt.x,
                    pt.y,
                    1.55 * scale * (0.85 + 0.2 * wave),
                    isVolley ? "#ff92ee" : "#d87cff",
                    "#4a1482",
                  );
                }
                idx++;
              }
            }
          }

          // 4) Endpoint Crest: Wall impact star, Locked Arcane Crest, or Drawing Sigil + Gauge
          const end = scrPts[scrPts.length - 1];
          const ex = Math.round(end.x);
          const ey = Math.round(end.y);

          if (wallClip) {
            const cr = 3.5 * scale;
            const ringR = 5.2 * scale;
            ctx.strokeStyle = "rgba(255, 90, 118, 0.55)";
            ctx.lineWidth = Math.max(1, scale * 0.55);
            ctx.beginPath();
            ctx.ellipse(ex, ey, ringR, ringR * ISO_SQUASH, 0, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = "#3b0a18";
            ctx.lineWidth = Math.max(2, scale * 1.15);
            ctx.beginPath();
            ctx.moveTo(ex - cr, ey - cr * 0.65);
            ctx.lineTo(ex + cr, ey + cr * 0.65);
            ctx.moveTo(ex + cr, ey - cr * 0.65);
            ctx.lineTo(ex - cr, ey + cr * 0.65);
            ctx.stroke();

            ctx.strokeStyle = "#ff6882";
            ctx.lineWidth = Math.max(1.3, scale * 0.68);
            ctx.stroke();
            drawDiamond(ex, ey, 1.8 * scale, "#ffe0b2");
          } else if (locked) {
            const rot = timeSec * 2.4;
            const tickR = 6.2 * scale;
            // 4 orbiting outer glint ticks around locked diamond crest
            for (let k = 0; k < 4; k++) {
              const a = rot + (k * Math.PI) / 2;
              const gx0 = ex + Math.cos(a) * (tickR * 0.72);
              const gy0 = ey + Math.sin(a) * (tickR * 0.72) * ISO_SQUASH;
              const gx1 = ex + Math.cos(a) * tickR;
              const gy1 = ey + Math.sin(a) * tickR * ISO_SQUASH;
              ctx.strokeStyle = isVolley ? "#ffe694" : "#f5c4ff";
              ctx.lineWidth = Math.max(1.2, scale * 0.6);
              ctx.beginPath();
              ctx.moveTo(gx0, gy0);
              ctx.lineTo(gx1, gy1);
              ctx.stroke();
            }
            drawDiamond(
              ex,
              ey,
              4.2 * scale,
              isVolley ? "#ffe694" : "#f5b8ff",
              "#541499",
            );
            drawDiamond(ex, ey, 1.9 * scale, "#ffffff");
          } else {
            const rr = 4.0 * scale;
            const rot = -timeSec * 2.2;
            // Faint isometric inner target ring + rotating compass ticks
            ctx.strokeStyle = "rgba(232, 160, 255, 0.55)";
            ctx.lineWidth = Math.max(1, scale * 0.48);
            ctx.beginPath();
            ctx.ellipse(ex, ey, rr, rr * ISO_SQUASH, 0, 0, Math.PI * 2);
            ctx.stroke();

            for (let k = 0; k < 4; k++) {
              const a = rot + (k * Math.PI) / 2;
              ctx.strokeStyle = "rgba(246, 200, 255, 0.85)";
              ctx.lineWidth = Math.max(1, scale * 0.5);
              ctx.beginPath();
              ctx.moveTo(ex + Math.cos(a) * rr * 0.8, ey + Math.sin(a) * rr * 0.8 * ISO_SQUASH);
              ctx.lineTo(ex + Math.cos(a) * rr * 1.25, ey + Math.sin(a) * rr * 1.25 * ISO_SQUASH);
              ctx.stroke();
            }

            // Smooth outer draw budget arc (lavender -> warm gold near lock)
            const rem = Math.max(0.04, 1 - progress);
            ctx.strokeStyle = rem > 0.28 ? "#e8a8ff" : "#ffd66b";
            ctx.lineWidth = Math.max(1.5, scale * 0.72);
            ctx.beginPath();
            ctx.ellipse(
              ex,
              ey,
              rr * 1.55,
              rr * 1.55 * ISO_SQUASH,
              0,
              -Math.PI * 0.5,
              -Math.PI * 0.5 + Math.PI * 2 * rem,
            );
            ctx.stroke();
          }
          ctx.restore();
        }
        continue;
      }

      if (hand.spell === "arcana" && modeId === "ricochet_ring") {
        const tip = this.getHandTip(side);
        let curWx = tip.wx;
        let curWy = tip.wy;
        let dirFx = -Math.sin(this.turn);
        let dirFy = Math.cos(this.turn);
        const maxBounces = hand.chargeLevel >= 0.45 ? 2 : 1;
        const legFloorLen = 170;
        const edgeLimit = world.half - 0.15;

        const pathPts: Array<{ x: number; y: number }> = [
          { x: (tip.screenSx - camX) * scale, y: (tip.groundSy - camY) * scale },
        ];
        const bounceNodes: Array<{ x: number; y: number }> = [];

        for (let leg = 0; leg <= maxBounces; leg++) {
          const dW = screenToWorld(dirFx * legFloorLen, dirFy * legFloorLen * ISO_SQUASH);
          let hit: { t: number; hitWx: number; hitWy: number; nx: number; ny: number } | null = null;

          for (const w of walls) {
            const h = w.raycast(curWx, curWy, dW.wx, dW.wy, 0.16);
            if (h && h.t < 1 && (!hit || h.t < hit.t)) {
              hit = h;
            }
          }

          const checkEdge = (t: number, nx: number, ny: number): void => {
            if (t < 0 || t > 1) return;
            if (!hit || t < hit.t) {
              hit = { t, hitWx: curWx + dW.wx * t, hitWy: curWy + dW.wy * t, nx, ny };
            }
          };
          const endWx = curWx + dW.wx;
          const endWy = curWy + dW.wy;
          if (dW.wx < -1e-6 && endWx <= -edgeLimit) checkEdge((-edgeLimit - curWx) / dW.wx, 1, 0);
          else if (dW.wx > 1e-6 && endWx >= edgeLimit) checkEdge((edgeLimit - curWx) / dW.wx, -1, 0);
          if (dW.wy < -1e-6 && endWy <= -edgeLimit) checkEdge((-edgeLimit - curWy) / dW.wy, 0, 1);
          else if (dW.wy > 1e-6 && endWy >= edgeLimit) checkEdge((edgeLimit - curWy) / dW.wy, 0, -1);

          if (hit) {
            const bWx = hit.hitWx + hit.nx * 0.12;
            const bWy = hit.hitWy + hit.ny * 0.12;
            const bPos = worldToScreen(bWx, bWy);
            const sx = (bPos.sx - camX) * scale;
            const sy = (bPos.sy - camY) * scale;
            pathPts.push({ x: sx, y: sy });
            if (leg < maxBounces) {
              bounceNodes.push({ x: sx, y: sy });
              const nfx = (hit.nx - hit.ny) * Math.SQRT1_2;
              const nfy = (hit.nx + hit.ny) * Math.SQRT1_2;
              const dot = dirFx * nfx + dirFy * nfy;
              if (dot < 0) {
                dirFx -= 2 * dot * nfx;
                dirFy -= 2 * dot * nfy;
                const dLen = Math.hypot(dirFx, dirFy) || 1;
                dirFx /= dLen;
                dirFy /= dLen;
              }
              curWx = hit.hitWx + hit.nx * 0.18;
              curWy = hit.hitWy + hit.ny * 0.18;
            } else {
              break;
            }
          } else {
            const endPos = worldToScreen(endWx, endWy);
            pathPts.push({ x: (endPos.sx - camX) * scale, y: (endPos.sy - camY) * scale });
            break;
          }
        }

        if (pathPts.length >= 2) {
          const pulse = 0.78 + 0.22 * Math.sin(timeSec * 14);
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          // Floor halo & guide thread across bank-shot legs
          ctx.strokeStyle = `rgba(218, 86, 255, ${(0.18 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(4, scale * 2.8);
          ctx.beginPath();
          for (let i = 0; i < pathPts.length; i++) {
            if (i === 0) ctx.moveTo(pathPts[i].x, pathPts[i].y);
            else ctx.lineTo(pathPts[i].x, pathPts[i].y);
          }
          ctx.stroke();

          ctx.strokeStyle = "rgba(242, 138, 255, 0.42)";
          ctx.lineWidth = Math.max(1, scale * 0.55);
          ctx.stroke();

          // Marching arcane chevrons along each segment
          const step = 13 * scale;
          const phase = (timeSec * 48 * scale) % step;
          for (let i = 1; i < pathPts.length; i++) {
            const a = pathPts[i - 1];
            const b = pathPts[i];
            const segLen = Math.hypot(b.x - a.x, b.y - a.y);
            const ang = Math.atan2(b.y - a.y, b.x - a.x);
            for (let d = phase + 4 * scale; d < segLen - 4 * scale; d += step) {
              const u = d / segLen;
              const px = a.x + (b.x - a.x) * u;
              const py = a.y + (b.y - a.y) * u;
              const len = 2.4 * scale;
              ctx.strokeStyle = "#f7ccff";
              ctx.lineWidth = Math.max(1.2, scale * 0.6);
              ctx.beginPath();
              ctx.moveTo(px - Math.cos(ang - 0.65) * len, py - Math.sin(ang - 0.65) * len);
              ctx.lineTo(px, py);
              ctx.lineTo(px - Math.cos(ang + 0.65) * len, py - Math.sin(ang + 0.65) * len);
              ctx.stroke();
            }
          }

          // Glowing diamond node at each wall bounce point
          for (const node of bounceNodes) {
            const dr = 3.4 * scale;
            ctx.fillStyle = "#ffe082";
            ctx.strokeStyle = "#62159e";
            ctx.lineWidth = Math.max(1, scale * 0.5);
            ctx.beginPath();
            ctx.moveTo(node.x, node.y - dr * 0.78);
            ctx.lineTo(node.x + dr, node.y);
            ctx.lineTo(node.x, node.y + dr * 0.78);
            ctx.lineTo(node.x - dr, node.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }

          ctx.restore();
        }
        continue;
      }

      if (hand.spell === "lightning" && modeId === "sky_strike") {
        const target = this.computeSkyStrikeTarget(
          hasMouseMoved,
          mouseWorldSx,
          mouseWorldSy,
          world,
          walls,
        );
        const pulse = 0.78 + 0.22 * Math.sin(timeSec * 14);
        const radiusPx = (0.85 + hand.chargeLevel * 0.55) * 22.6;
        const rx = radiusPx * scale;
        const ry = rx * ISO_SQUASH;
        const tx = Math.round((target.targetSx - camX) * scale);
        const ty = Math.round((target.targetSy - camY) * scale);

        ctx.save();
        ctx.strokeStyle =
          hand.chargeLevel >= 0.72
            ? `rgba(210, 248, 255, ${(0.88 * pulse).toFixed(3)})`
            : `rgba(146, 128, 255, ${(0.78 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, scale * 0.7);
        ctx.setLineDash([3 * scale, 2.5 * scale]);
        ctx.beginPath();
        ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(116, 134, 255, 0.14)";
        ctx.beginPath();
        ctx.ellipse(tx, ty, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();

        // Faint vertical storm sightline rising upward from targeted spot
        const lineH = (42 + hand.chargeLevel * 22) * scale;
        ctx.strokeStyle = `rgba(148, 232, 255, ${(0.42 * pulse).toFixed(3)})`;
        ctx.setLineDash([2 * scale, 3 * scale]);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx, ty - lineH);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (hand.spell !== "fireball" || modeId !== "molten_lob") continue;

      const tip = this.getHandTip(side);
      const target = this.computeLobTarget(
        hasMouseMoved,
        mouseWorldSx,
        mouseWorldSy,
        hand.chargeLevel,
        world,
      );

      const pulse = 0.78 + 0.22 * Math.sin(timeSec * 12);
      const splashScreenRx = (0.95 + hand.chargeLevel * 0.55) * 22.6;
      const rx = splashScreenRx * scale;
      const ry = rx * ISO_SQUASH;
      const tx = Math.round((target.targetSx - camX) * scale);
      const ty = Math.round((target.targetSy - camY) * scale);

      ctx.save();
      ctx.strokeStyle =
        hand.chargeLevel >= 0.45
          ? `rgba(255, 206, 86, ${(0.82 * pulse).toFixed(3)})`
          : `rgba(255, 118, 42, ${(0.72 * pulse).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, scale * 0.7);
      ctx.setLineDash([3 * scale, 2.5 * scale]);
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255, 110, 36, 0.16)";
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dotted parabolic arc rising smoothly from hand tip to landing ring
      const startZ = tip.zHeight;
      const peakZ = Math.max(startZ + 40, 66 + hand.chargeLevel * 26);
      const vzTerm = Math.sqrt(2 * (peakZ - startZ));
      const s = vzTerm + Math.sqrt(2 * peakZ);
      const steps = 9;
      for (let i = 1; i < steps; i++) {
        const u = i / steps;
        const tNorm = u * s;
        const z = Math.max(0, startZ + vzTerm * tNorm - 0.5 * tNorm * tNorm);
        const curSx = tip.screenSx + (target.targetSx - tip.screenSx) * u;
        const curGroundSy = tip.groundSy + (target.targetSy - tip.groundSy) * u;
        const px = Math.round((curSx - camX) * scale);
        const py = Math.round((curGroundSy - z - camY) * scale);
        ctx.fillStyle = i % 2 === 0 ? "rgba(255, 214, 108, 0.78)" : "rgba(255, 112, 38, 0.68)";
        ctx.fillRect(px - scale * 0.5, py - scale * 0.5, scale, scale);
      }
      ctx.restore();
    }
  }
}
