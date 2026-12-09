import type { PixelFxInstance } from "@pixelfx/core/index.js";
import {
  HAT_COLORS,
  type CrystalAnchor,
  type CrystalAnchors,
  type CrystalColor,
  type LoadedStack,
  type StackRenderer,
} from "../engine/stackRenderer";
import type { VfxManager } from "../engine/vfx";
import { MiniDemon } from "./demon";
import type { DamageKind, DamageableTarget } from "./dummy";
import type { ChannelKind, NetHandState, NetPlayerSnapshot, NetWizardAction } from "./net";
import type { ProjectileManager } from "./projectiles";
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

const GOLDEN_SHIELD_SPRITE: readonly string[] = [
  "..OOOOO..",
  ".OGWWWGO.",
  "OGWWGGGAO",
  "OGWGCWGAO",
  "OGGGCGGAO",
  "OGGGCGGAO",
  "OGGGGGAAO",
  ".OGGGAAO.",
  "..OGAAO..",
  "...OAO...",
  "....O....",
];

function drawPixelKiteShield(
  ctx: CanvasRenderingContext2D,
  centerPxX: number,
  centerPxY: number,
  scale: number,
  widthFactor: number,
  isBack: boolean,
  flash: number,
): void {
  const rows = GOLDEN_SHIELD_SPRITE.length;
  const cols = GOLDEN_SHIELD_SPRITE[0].length;
  const wf = Math.max(0.36, Math.min(1, widthFactor));
  const halfW = (cols * wf) * 0.5;
  const halfH = rows * 0.5;

  for (let py = 0; py < rows; py++) {
    const row = GOLDEN_SHIELD_SPRITE[py];
    const sy = centerPxY + Math.round(py - halfH) * scale;
    let prevColX = Number.NaN;
    for (let px = 0; px < cols; px++) {
      const ch = row[px];
      if (ch === ".") continue;
      const sx = centerPxX + Math.round(px * wf - halfW) * scale;
      if (sx === prevColX && wf < 0.99 && ch === "O") continue;
      prevColX = sx;

      if (flash > 0.25 && ch !== "O") {
        ctx.fillStyle = "#fffbe6";
      } else if (ch === "O") {
        ctx.fillStyle = isBack ? "#120a03" : "#1c1004";
      } else if (ch === "W") {
        ctx.fillStyle = isBack ? "#f2d672" : "#fffbe0";
      } else if (ch === "C") {
        ctx.fillStyle = isBack ? "#ffe680" : "#ffffff";
      } else if (ch === "G") {
        ctx.fillStyle = isBack ? "#c98b1e" : "#ffd644";
      } else {
        ctx.fillStyle = isBack ? "#8f5410" : "#d4861a";
      }
      ctx.fillRect(sx, sy, scale, scale);
    }
  }
}

function drawOrbitingShieldsPass(
  ctx: CanvasRenderingContext2D,
  centerSx: number,
  centerSy: number,
  scale: number,
  timeSec: number,
  age: number,
  fadeOut: number,
  flash: number,
  integrity: number,
  frontPass: boolean,
): void {
  const gx = Math.round(centerSx);
  const gy = Math.round(centerSy);
  const deploy = Math.min(1, age / 0.26);
  const ease = 1 - Math.pow(1 - deploy, 3);
  const orbitR = 5 + 13.5 * ease;
  const spin = timeSec * 2.5 + (1 - ease) * 1.8;
  const count = Math.max(1, Math.min(4, Math.ceil(integrity * 4)));

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Soft additive golden aura around wizard + floor glow (rendered once in back pass)
  if (!frontPass) {
    const rMod = 0.4 + 0.6 * ease;
    const pulse = 0.85 + 0.15 * Math.sin(timeSec * 7.5);
    const auraR = (24 + flash * 5) * scale;
    const bodyAuraY = gy - 14 * scale;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = fadeOut * pulse;

    const floorGrad = ctx.createRadialGradient(gx, gy, 2 * scale, gx, gy, 18 * rMod * scale);
    floorGrad.addColorStop(0, flash > 0.2 ? "rgba(255, 244, 175, 0.3)" : "rgba(255, 206, 56, 0.22)");
    floorGrad.addColorStop(1, "rgba(255, 190, 40, 0)");
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 18 * rMod * scale, 9 * rMod * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyGrad = ctx.createRadialGradient(gx, bodyAuraY, 3 * scale, gx, bodyAuraY, auraR);
    bodyGrad.addColorStop(0, flash > 0.2 ? "rgba(255, 248, 195, 0.36)" : "rgba(255, 212, 68, 0.22)");
    bodyGrad.addColorStop(0.6, "rgba(244, 172, 32, 0.08)");
    bodyGrad.addColorStop(1, "rgba(244, 172, 32, 0)");
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(gx - auraR, bodyAuraY - auraR, auraR * 2, auraR * 2);
    ctx.restore();

    ctx.globalAlpha = fadeOut * 0.85;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2 + timeSec * 1.2;
      const rxPx = Math.round(Math.cos(a) * 15 * rMod);
      const ryPx = Math.round(Math.sin(a) * 7.5 * rMod);
      ctx.fillStyle = i % 8 === 0 ? "#fff8cc" : i % 2 === 0 ? "#ffd444" : "#a86814";
      ctx.fillRect(gx + rxPx * scale, gy + ryPx * scale, scale, scale);
    }
  }

  // Thin golden arcane tether ring connecting the shields at torso height
  ctx.globalAlpha = fadeOut * (frontPass ? 0.82 : 0.42);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + spin * 0.5;
    const isFront = Math.sin(a) >= 0;
    if (isFront !== frontPass) continue;
    const tx = Math.round(Math.cos(a) * orbitR);
    const ty = Math.round(-15 + Math.sin(a) * orbitR * 0.44);
    ctx.fillStyle = flash > 0.25 ? "#fffbe0" : i % 3 === 0 ? "#ffe678" : "#d4881c";
    ctx.fillRect(gx + tx * scale, gy + ty * scale, scale, scale);
  }

  // 8 Rising golden pixel motes & twinkle glints swirling around orbit
  for (let m = 0; m < 8; m++) {
    const u = (timeSec * 0.65 + m / 8) % 1;
    const ma = spin * 0.6 + m * ((Math.PI * 2) / 8);
    if ((Math.sin(ma) >= 0) !== frontPass) continue;
    const mx = gx + Math.round(Math.cos(ma) * (orbitR + 1.5 - u * 4)) * scale;
    const my = gy + Math.round(-4 - u * 28 + Math.sin(ma) * 4) * scale;
    const mAlpha = Math.sin(u * Math.PI) * fadeOut * (frontPass ? 0.92 : 0.55);
    if (mAlpha <= 0.08) continue;
    ctx.globalAlpha = mAlpha;
    ctx.fillStyle = m % 2 === 0 ? "#fffbe0" : "#ffd23f";
    ctx.fillRect(mx, my, scale, scale);
    if (m % 3 === 0 && u > 0.25 && u < 0.75) {
      ctx.globalAlpha = mAlpha * 0.55;
      ctx.fillStyle = "#ffe678";
      ctx.fillRect(mx - scale, my, scale, scale);
      ctx.fillRect(mx + scale, my, scale, scale);
      ctx.fillRect(mx, my - scale, scale, scale);
      ctx.fillRect(mx, my + scale, scale, scale);
    }
  }

  // Render active orbiting kite shields (4 -> 3 -> 2 -> 1 as integrity drops)
  const sortedIndices: Array<{ i: number; a: number; sinA: number }> = [];
  for (let i = 0; i < count; i++) {
    const a = spin + (i * Math.PI * 2) / 4;
    const sinA = Math.sin(a);
    if ((sinA >= 0) !== frontPass) continue;
    sortedIndices.push({ i, a, sinA });
  }
  sortedIndices.sort((p, q) => p.sinA - q.sinA);

  for (const { i, a, sinA } of sortedIndices) {
    const bob = Math.sin(timeSec * 4.2 + i * 1.6) * 1.5;
    const sx = gx + Math.round(Math.cos(a) * orbitR) * scale;
    const sy = gy + Math.round(-15 + sinA * orbitR * 0.44 + bob) * scale;

    // Soft additive halo behind each orbiting kite shield
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = fadeOut * (frontPass ? 1 : 0.65);
    const haloR = (flash > 0.2 ? 11.5 : 9) * scale;
    const haloGrad = ctx.createRadialGradient(sx, sy, 1 * scale, sx, sy, haloR);
    haloGrad.addColorStop(0, flash > 0.2 ? "rgba(255, 250, 200, 0.55)" : "rgba(255, 222, 92, 0.34)");
    haloGrad.addColorStop(1, "rgba(255, 196, 48, 0)");
    ctx.fillStyle = haloGrad;
    ctx.fillRect(sx - haloR, sy - haloR, haloR * 2, haloR * 2);
    ctx.restore();

    // 5 tapering golden sparkle trail particles behind each orbiting shield
    for (let t = 1; t <= 5; t++) {
      const ta = a - t * 0.13;
      const tx = gx + Math.round(Math.cos(ta) * orbitR) * scale;
      const ty = gy + Math.round(-15 + Math.sin(ta) * orbitR * 0.44 + bob - t * 0.35) * scale;
      ctx.globalAlpha = fadeOut * (frontPass ? 0.85 : 0.52) * (1 - t * 0.17);
      ctx.fillStyle =
        t === 1 ? "#ffffff" : t === 2 ? "#fff4b8" : t <= 4 ? "#ffd644" : "#e0961e";
      ctx.fillRect(tx, ty, scale, scale);
    }

    // 3D foreshortening as shield turns sideways around the edges
    const widthFactor = 0.42 + 0.58 * Math.abs(sinA);
    ctx.globalAlpha = fadeOut * (frontPass ? 1 : 0.78);
    drawPixelKiteShield(ctx, sx, sy, scale, widthFactor, !frontPass, flash);
  }

  ctx.restore();
}

function renderGoldenShieldBack(
  ctx: CanvasRenderingContext2D,
  centerSx: number,
  centerSy: number,
  scale: number,
  timeSec: number,
  age: number,
  fadeOut: number,
  flash: number,
  integrity: number,
): void {
  drawOrbitingShieldsPass(ctx, centerSx, centerSy, scale, timeSec, age, fadeOut, flash, integrity, false);
}

function renderGoldenShieldFront(
  ctx: CanvasRenderingContext2D,
  centerSx: number,
  centerSy: number,
  scale: number,
  timeSec: number,
  age: number,
  fadeOut: number,
  flash: number,
  integrity: number,
): void {
  drawOrbitingShieldsPass(ctx, centerSx, centerSy, scale, timeSec, age, fadeOut, flash, integrity, true);
}

function renderHealBack(
  ctx: CanvasRenderingContext2D,
  centerSx: number,
  centerSy: number,
  scale: number,
  timeSec: number,
  fadeOut: number,
  pulseFrac: number,
): void {
  const gx = Math.round(centerSx);
  const gy = Math.round(centerSy);
  const glow = 0.8 + 0.2 * Math.sin(timeSec * 8);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1) Rotating double rose-pink & white sacred pixel circle at feet
  ctx.globalAlpha = fadeOut * 0.88 * glow;
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 - timeSec * 1.4;
    const rx = Math.round(Math.cos(a) * 14);
    const ry = Math.round(Math.sin(a) * 7);
    ctx.fillStyle = i % 5 === 0 ? "#ffffff" : i % 2 === 0 ? "#ff85bc" : "#c73c7a";
    ctx.fillRect(gx + rx * scale, gy + ry * scale, scale, scale);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + timeSec * 2.0;
    const rx = Math.round(Math.cos(a) * 9.5);
    const ry = Math.round(Math.sin(a) * 4.8);
    ctx.fillStyle = i % 3 === 0 ? "#ffd6e9" : "#a82d65";
    ctx.fillRect(gx + rx * scale, gy + ry * scale, scale, scale);
  }

  // 2) Rear half (sin(a) < 0) of rising double-helix healing ribbons behind wizard
  for (let strand = 0; strand < 2; strand++) {
    const phase = strand * Math.PI + timeSec * 3.8;
    for (let s = 0; s < 18; s++) {
      const frac = s / 17;
      const a = frac * Math.PI * 2.2 - phase;
      if (Math.sin(a) >= 0) continue;
      const rad = 11.5 - frac * 2.0;
      const px = gx + Math.round(Math.cos(a) * rad) * scale;
      const py = gy + Math.round(-frac * 31 + Math.sin(a) * 4.2) * scale;
      ctx.globalAlpha = fadeOut * (0.35 + (1 - frac) * 0.45);
      ctx.fillStyle = s > 13 ? "#ffffff" : "#f25c98";
      ctx.fillRect(px, py, scale, scale);
    }
  }

  // 3) Rear half of rising tick-pulse ring sweeping upward on every +8 HP tick
  if (pulseFrac > 0) {
    const prog = 1 - pulseFrac;
    const ringZ = -prog * 32;
    const ringR = 13 - prog * 3;
    ctx.globalAlpha = fadeOut * pulseFrac * 0.85;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      if (Math.sin(a) >= 0) continue;
      const rx = gx + Math.round(Math.cos(a) * ringR) * scale;
      const ry = gy + Math.round(ringZ + Math.sin(a) * ringR * 0.45) * scale;
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#ff9ec8";
      ctx.fillRect(rx, ry, scale, scale);
    }
  }

  ctx.restore();
}

function renderHealFront(
  ctx: CanvasRenderingContext2D,
  centerSx: number,
  centerSy: number,
  scale: number,
  timeSec: number,
  fadeOut: number,
  pulseFrac: number,
): void {
  const gx = Math.round(centerSx);
  const gy = Math.round(centerSy);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1) Front half (sin(a) >= 0) of rising double-helix ribbons crossing in front of wizard
  for (let strand = 0; strand < 2; strand++) {
    const phase = strand * Math.PI + timeSec * 3.8;
    for (let s = 0; s < 18; s++) {
      const frac = s / 17;
      const a = frac * Math.PI * 2.2 - phase;
      if (Math.sin(a) < 0) continue;
      const rad = 11.5 - frac * 2.0;
      const px = gx + Math.round(Math.cos(a) * rad) * scale;
      const py = gy + Math.round(-frac * 31 + Math.sin(a) * 4.2) * scale;
      ctx.globalAlpha = fadeOut * (0.55 + (1 - frac) * 0.4);
      ctx.fillStyle = s % 4 === 0 ? "#ffffff" : "#ff8ec0";
      ctx.fillRect(px, py, scale, scale);
    }
  }

  // 2) Front half of rising +8 HP tick-pulse ring
  if (pulseFrac > 0) {
    const prog = 1 - pulseFrac;
    const ringZ = -prog * 32;
    const ringR = 13 - prog * 3;
    ctx.globalAlpha = fadeOut * pulseFrac;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      if (Math.sin(a) < 0) continue;
      const rx = gx + Math.round(Math.cos(a) * ringR) * scale;
      const ry = gy + Math.round(ringZ + Math.sin(a) * ringR * 0.45) * scale;
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#ffb8d8";
      ctx.fillRect(rx, ry, scale, scale);
    }
  }

  // 3) 6 crisp floating 3x3 pixel '+' crosses gently rising around the wizard
  for (let i = 0; i < 6; i++) {
    const u = (timeSec * 0.72 + i / 6) % 1;
    const ang = i * 1.15 + timeSec * 1.5;
    const px = gx + Math.round(Math.cos(ang) * (9 + (i % 2) * 3.5)) * scale;
    const py = gy + Math.round(-4 - u * 30) * scale;
    const alpha = Math.sin(u * Math.PI) * fadeOut;
    if (alpha <= 0.08) continue;

    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px, py, scale, scale);
    ctx.fillStyle = i % 2 === 0 ? "#ff8ec0" : "#ffd6e9";
    ctx.fillRect(px - scale, py, scale, scale);
    ctx.fillRect(px + scale, py, scale, scale);
    ctx.fillRect(px, py - scale, scale, scale);
    ctx.fillRect(px, py + scale, scale, scale);
  }

  ctx.restore();
}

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
  skyLeft: LoadedStack[];
  skyRight: LoadedStack[];
  skyBoth: LoadedStack[];
  lobLeft: LoadedStack[];
  lobRight: LoadedStack[];
  lobBoth: LoadedStack[];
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
  moltenThrowTimer: number;
  moltenThrowFromCharge: boolean;
  arcanaFlickTimer: number;
  arcanaFlickSign: number;
  ringSpinTimer: number;
  ringSpinPending: boolean;
  ringSpinCharge: number;
  chargeFx: PixelFxInstance | null;
  beamFx: PixelFxInstance | null;
  flameFx: PixelFxInstance | null;
  pourFx: PixelFxInstance | null;
  pourTimer: number;
  pourLastWx: number;
  pourLastWy: number;
  activeTornadoId: number | null;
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

interface RemotePoseSample {
  t: number;
  wx: number;
  wy: number;
  vwx: number;
  vwy: number;
  vx: number;
  vy: number;
  turn: number;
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
    moltenThrowTimer: 0,
    moltenThrowFromCharge: false,
    arcanaFlickTimer: 0,
    arcanaFlickSign: 1,
    ringSpinTimer: 0,
    ringSpinPending: false,
    ringSpinCharge: 0,
    chargeFx: null,
    beamFx: null,
    flameFx: null,
    pourFx: null,
    pourTimer: 0,
    pourLastWx: 0,
    pourLastWy: 0,
    activeTornadoId: null,
    sparkFx: null,
    curveRawPoints: [],
    curveLocked: false,
  };
}

export class Wizard implements DamageableTarget {
  playerId: string;
  label: string;
  hatColorIndex = Math.floor(Math.random() * HAT_COLORS.length);
  isRemote: boolean;
  onAction?: (action: NetWizardAction) => void;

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
  readonly radius = 0.42;
  readonly maxSpeed = 112;
  readonly accel = 980;
  readonly friction = 11;

  readonly maxHp = 250;
  hp = 250;
  private trailingHp = 250;
  private hitFlash = 0;
  private shockTimer = 0;
  private burnTimer = 0;
  private burnTickTimer = 0;
  private burnTickDamage = 0;
  private slowTimer = 0;
  private slowFactor = 1;
  private hitRegenDelay = 0;
  private damageNumbers: Array<{
    value: number;
    kind: DamageKind | "heal" | "shield";
    life: number;
    maxLife: number;
    ox: number;
    oy: number;
    isHeavy: boolean;
  }> = [];

  private remoteBuffer: RemotePoseSample[] = [];
  private remoteClockOffset: number | null = null;
  private readonly remoteInterpDelayMs = 68;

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
  readonly shieldMaxDuration = 3.0;
  readonly shieldMaxCooldown = 7.5;
  readonly shieldMaxHp = 65;
  shieldTimer = 0;
  shieldCooldown = 0;
  shieldHp = 0;
  private shieldHitFlash = 0;
  private pendingShieldBurst = 0;
  readonly healMaxDuration = 2.5;
  readonly healMaxCooldown = 10.5;
  healTimer = 0;
  healCooldown = 0;
  private healTickTimer = 0;
  private healPulseTimer = 0;
  private shiftAbility: ShiftAbilityId = "none";

  private leftHand: HandState = createHandState("none");
  private rightHand: HandState = createHandState("none");
  private dualFlameSmokeAcc = 0;
  private prevTurn = 0;
  private prevVx = 0;
  private prevVy = 0;
  private turnRate = 0;
  private jerkFx = 0;
  private jerkFy = 0;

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
  private readonly moltenThrowDuration = 0.36;
  private readonly arcanaFlickDuration = 0.28;
  private readonly ringSpinDuration = 0.22;
  private lobThrowTimer = 0;
  private lobThrowDirFx = 0;
  private lobThrowDirFy = 0;

  private crystalAnchors: {
    idle?: CrystalAnchors;
    castLeft?: CrystalAnchors;
    castRight?: CrystalAnchors;
    castBoth?: CrystalAnchors;
    skyLeft?: CrystalAnchors;
    skyRight?: CrystalAnchors;
    skyBoth?: CrystalAnchors;
    lobLeft?: CrystalAnchors;
    lobRight?: CrystalAnchors;
    lobBoth?: CrystalAnchors;
  } = {};

  setCrystalAnchors(
    idle: CrystalAnchors | undefined,
    castLeft: CrystalAnchors | undefined,
    castRight: CrystalAnchors | undefined,
    castBoth: CrystalAnchors | undefined,
    skyLeft?: CrystalAnchors,
    skyRight?: CrystalAnchors,
    skyBoth?: CrystalAnchors,
    lobLeft?: CrystalAnchors,
    lobRight?: CrystalAnchors,
    lobBoth?: CrystalAnchors,
  ): void {
    this.crystalAnchors = {
      idle,
      castLeft,
      castRight,
      castBoth,
      skyLeft,
      skyRight,
      skyBoth,
      lobLeft,
      lobRight,
      lobBoth,
    };
  }

  constructor(
    startWx = 0,
    startWy = 0,
    playerId = "local",
    isRemote = false,
    label = "P1",
  ) {
    this.wx = startWx;
    this.wy = startWy;
    this.playerId = playerId;
    this.isRemote = isRemote;
    this.label = label;
  }

  get ownerId(): string {
    return this.playerId;
  }

  get isCloakedTarget(): boolean {
    return this.isCloaked;
  }

  get isAlive(): boolean {
    return true;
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

  private emitLoadout(): void {
    if (this.isRemote) return;
    this.onAction?.({
      kind: "loadout",
      leftSpell: this.leftHand.spell,
      leftMode: this.getHandMode("left")?.id ?? null,
      rightSpell: this.rightHand.spell,
      rightMode: this.getHandMode("right")?.id ?? null,
      shiftAbility: this.shiftAbility,
    });
  }

  setShiftAbility(id: ShiftAbilityId, vfx?: VfxManager): void {
    this.shiftAbility = id;
    this.isCloaked = false;
    this.cloakTimer = 0;
    this.cloakCooldown = 0;
    this.demons = [];
    this.demonCooldown = 0;
    this.shieldTimer = 0;
    this.shieldCooldown = 0;
    this.shieldHp = 0;
    this.shieldHitFlash = 0;
    this.pendingShieldBurst = 0;
    this.healTimer = 0;
    this.healCooldown = 0;
    this.healTickTimer = 0;
    this.healPulseTimer = 0;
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
    this.emitLoadout();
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
    if (!this.isRemote) {
      this.onAction?.({ kind: "cloak", active: false, wx: this.wx, wy: this.wy });
    }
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
    this.emitLoadout();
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
    if (hand.pourFx && vfx) vfx.removeFx(hand.pourFx);
    if (hand.sparkFx && vfx) vfx.removeFx(hand.sparkFx);
    hand.chargeFx = null;
    hand.beamFx = null;
    hand.flameFx = null;
    hand.pourFx = null;
    hand.sparkFx = null;
    hand.pourTimer = 0;
    hand.isCharging = false;
    hand.isChanneling = false;
    hand.beamTimer = 0;
    hand.beamDamageTimer = 0;
    hand.grabbedOrbId = null;
    hand.activeTornadoId = null;
    hand.chargeLevel = 0;
    hand.poseTimer = 0;
    hand.ringSpinPending = false;
    hand.ringSpinTimer = 0;
    hand.ringSpinCharge = 0;
    hand.curveRawPoints = [];
    hand.curveLocked = false;
    this.emitLoadout();
  }

  takeDamage(
    amount: number,
    hitDirFx: number,
    hitDirFy: number,
    isHeavy: boolean,
    kind: DamageKind = "fire",
  ): void {
    const rawDmg = Math.max(1, Math.round(amount));
    let dmg = rawDmg;
    const kbScale = isHeavy ? 135 : 68;

    if (this.shieldTimer > 0 && this.shieldHp > 0) {
      const absorbed = Math.min(this.shieldHp, dmg);
      this.shieldHp -= absorbed;
      this.shieldHitFlash = 0.16;
      this.pendingShieldBurst = Math.max(this.pendingShieldBurst, this.shieldHp <= 0 ? 18 : 9);
      dmg -= absorbed;

      if (!this.isRemote && this.blinkAnimTime <= 0 && this.timeRewindAnimTime <= 0) {
        this.vx += hitDirFx * kbScale * 0.45;
        this.vy += hitDirFy * kbScale * 0.45;
      }

      if (this.shieldHp <= 0) {
        this.shieldTimer = 0;
        if (!this.isRemote) {
          this.shieldCooldown = this.shieldMaxCooldown;
          this.onAction?.({ kind: "shield", active: false, wx: this.wx, wy: this.wy });
        }
      }

      if (dmg <= 0) {
        this.damageNumbers.push({
          value: absorbed,
          kind: "shield",
          life: 0,
          maxLife: 0.55,
          ox: (Math.random() - 0.5) * 9,
          oy: -31 - Math.random() * 4,
          isHeavy: false,
        });
        return;
      }
    } else if (!this.isRemote && this.blinkAnimTime <= 0 && this.timeRewindAnimTime <= 0) {
      this.vx += hitDirFx * kbScale;
      this.vy += hitDirFy * kbScale;
    }

    this.hp = Math.max(1, this.hp - dmg);
    this.hitFlash = isHeavy ? 0.16 : 0.11;
    this.hitRegenDelay = 2.8;
    if (kind === "lightning") {
      this.shockTimer = Math.max(this.shockTimer, isHeavy ? 0.32 : 0.2);
    }
    this.damageNumbers.push({
      value: dmg,
      kind,
      life: 0,
      maxLife: 0.72,
      ox: (Math.random() - 0.5) * 9,
      oy: -29 - Math.random() * 5,
      isHeavy,
    });
  }

  applyBurn(duration: number, tickDamage: number): void {
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnTickDamage = Math.max(this.burnTickDamage, tickDamage);
    this.burnTickTimer = Math.min(this.burnTickTimer, 0.35);
  }

  applySlow(duration: number, factor: number): void {
    this.slowTimer = Math.max(this.slowTimer, duration);
    this.slowFactor = Math.min(this.slowFactor, factor);
  }

  applyKnockback(vx: number, vy: number): void {
    if (!this.isRemote && this.blinkAnimTime <= 0 && this.timeRewindAnimTime <= 0) {
      this.vx += vx;
      this.vy += vy;
    }
  }

  private updateCombatStatus(dt: number, world: IsoWorld): void {
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer <= 0) this.slowFactor = 1;
      if (Math.random() < dt * 10) {
        const pos = worldToScreen(this.wx, this.wy);
        world.spawnDust(
          pos.sx + (Math.random() - 0.5) * 8,
          pos.sy - 2,
          (Math.random() - 0.5) * 10,
          -6 - Math.random() * 8,
          Math.random() < 0.5 ? "#8eff52" : "#34cf42",
        );
      }
    }
    if (this.shockTimer > 0) {
      this.shockTimer = Math.max(0, this.shockTimer - dt);
      if (Math.random() < dt * 24) {
        const pos = worldToScreen(this.wx, this.wy);
        world.spawnDust(
          pos.sx + (Math.random() - 0.5) * 8,
          pos.sy - 6 - Math.random() * 14,
          (Math.random() - 0.5) * 28,
          -14 - Math.random() * 16,
          Math.random() < 0.45 ? "#ffffff" : "#8eeaff",
        );
      }
    }

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer -= dt;
      if (Math.random() < dt * 16) {
        const pos = worldToScreen(this.wx, this.wy);
        world.spawnDust(
          pos.sx + (Math.random() - 0.5) * 7,
          pos.sy - 5 - Math.random() * 12,
          (Math.random() - 0.5) * 14,
          -18 - Math.random() * 16,
          Math.random() < 0.45 ? "#ffcf52" : "#ff6820",
        );
      }
      if (this.burnTickTimer <= 0) {
        this.burnTickTimer = 0.55;
        if (this.burnTickDamage > 0 && !this.isRemote) {
          this.takeDamage(this.burnTickDamage, 0, 0, false, "burn");
        }
      }
    } else {
      this.burnTickDamage = 0;
    }

    if (this.pendingShieldBurst > 0) {
      const count = this.pendingShieldBurst;
      this.pendingShieldBurst = 0;
      const pos = worldToScreen(this.wx, this.wy);
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 28 + Math.random() * (count > 12 ? 52 : 34);
        world.spawnDust(
          pos.sx + Math.cos(a) * 12,
          pos.sy - 14 + Math.sin(a) * 7,
          Math.cos(a) * spd,
          Math.sin(a) * spd * 0.55 - 12 - Math.random() * 14,
          k % 3 === 0 ? "#ffffff" : k % 2 === 0 ? "#fff4b8" : "#ffd644",
        );
      }
    }

    if (this.shieldHitFlash > 0) {
      this.shieldHitFlash = Math.max(0, this.shieldHitFlash - dt);
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (Math.random() < dt * 18) {
        const pos = worldToScreen(this.wx, this.wy);
        const a = Math.random() * Math.PI * 2;
        world.spawnDust(
          pos.sx + Math.cos(a) * (12 + Math.random() * 6),
          pos.sy - 13 + Math.sin(a) * 8,
          Math.cos(a) * 12,
          -14 - Math.random() * 14,
          Math.random() < 0.35 ? "#ffffff" : Math.random() < 0.7 ? "#fff6c2" : "#ffd23f",
        );
      }
      if (this.shieldTimer <= 0) {
        this.shieldHp = 0;
        if (!this.isRemote) {
          this.shieldCooldown = this.shieldMaxCooldown;
          this.onAction?.({ kind: "shield", active: false, wx: this.wx, wy: this.wy });
        }
      }
    }

    if (this.healPulseTimer > 0) {
      this.healPulseTimer = Math.max(0, this.healPulseTimer - dt);
    }
    if (this.healTimer > 0) {
      this.healTimer = Math.max(0, this.healTimer - dt);
      if (Math.random() < dt * 14) {
        const pos = worldToScreen(this.wx, this.wy);
        const a = Math.random() * Math.PI * 2;
        world.spawnDust(
          pos.sx + Math.cos(a) * (6 + Math.random() * 6),
          pos.sy - 4 - Math.random() * 10,
          (Math.random() - 0.5) * 8,
          -16 - Math.random() * 14,
          Math.random() < 0.35 ? "#ffffff" : Math.random() < 0.7 ? "#ff9ec8" : "#f25c98",
        );
      }
      if (!this.isRemote) {
        this.healTickTimer -= dt;
        if (this.healTickTimer <= 0 && this.hp < this.maxHp) {
          this.healTickTimer += 0.5;
          this.healPulseTimer = 0.28;
          const prevHp = this.hp;
          this.hp = Math.min(this.maxHp, this.hp + 8);
          const gained = Math.round(this.hp - prevHp);
          if (gained > 0) {
            this.damageNumbers.push({
              value: gained,
              kind: "heal",
              life: 0,
              maxLife: 0.68,
              ox: (Math.random() - 0.5) * 10,
              oy: -30 - Math.random() * 4,
              isHeavy: false,
            });
          }
        }
        if (this.healTimer <= 0) {
          this.healCooldown = this.healMaxCooldown;
        }
      }
    }

    if (this.hitRegenDelay > 0) {
      this.hitRegenDelay = Math.max(0, this.hitRegenDelay - dt);
    } else if (!this.isRemote && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 16 * dt);
    }

    if (this.trailingHp > this.hp) {
      this.trailingHp = Math.max(this.hp, this.trailingHp - 55 * dt);
    } else {
      this.trailingHp = this.hp;
    }

    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      this.damageNumbers[i].life += dt;
      if (this.damageNumbers[i].life >= this.damageNumbers[i].maxLife) {
        this.damageNumbers.splice(i, 1);
      }
    }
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
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
  ): void {
    const limit = world.half - this.tileMargin;
    this.wx = Math.max(-limit, Math.min(limit, this.wx));
    this.wy = Math.max(-limit, Math.min(limit, this.wy));

    for (const d of dummies) {
      if (!d.isAlive || d.ownerId === this.playerId || d.isSolid === false) continue;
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

  private isSkyPose(side: HandSide): boolean {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    return (
      hand.spell === "lightning" &&
      this.getHandMode(side)?.id === "sky_strike" &&
      (hand.isCharging || hand.poseTimer > 0)
    );
  }

  private isOverhandLobMode(spell: SpellId, modeId?: SpellModeId | null): boolean {
    return (
      (spell === "fireball" && modeId === "molten_lob") ||
      (spell === "venom" && (modeId === "acid_flask" || modeId === "miasma_flask"))
    );
  }

  private getMoltenArmStage(side: HandSide): "none" | "back" | "overhead" | "forward" {
    const hand = side === "left" ? this.leftHand : this.rightHand;
    if (hand.isCharging && this.isOverhandLobMode(hand.spell, this.getHandMode(side)?.id)) {
      return "back";
    }
    if (hand.moltenThrowTimer > 0) {
      const p = 1 - hand.moltenThrowTimer / this.moltenThrowDuration;
      if (!hand.moltenThrowFromCharge && p < 0.18) return "back";
      if (p < (hand.moltenThrowFromCharge ? 0.28 : 0.4)) return "overhead";
      return "forward";
    }
    return "none";
  }

  private getVisualTurn(): number {
    let twist = 0;
    for (const side of ["left", "right"] as const) {
      const hand = side === "left" ? this.leftHand : this.rightHand;
      const sign = side === "left" ? -1 : 1;
      if (hand.isCharging && this.isOverhandLobMode(hand.spell, this.getHandMode(side)?.id)) {
        twist += sign * (0.18 + 0.22 * hand.chargeLevel);
      } else if (hand.moltenThrowTimer > 0) {
        const p = 1 - hand.moltenThrowTimer / this.moltenThrowDuration;
        if (p < 0.28) {
          const u = p / 0.28;
          twist += sign * 0.32 * Math.cos(u * Math.PI * 0.5);
        } else {
          const u = (p - 0.28) / 0.72;
          const swing =
            u < 0.25 ? Math.sin((u / 0.25) * Math.PI * 0.5) : Math.pow(1 - (u - 0.25) / 0.75, 1.6);
          twist -= sign * 0.28 * swing;
        }
      } else if (hand.ringSpinTimer > 0) {
        const p = 1 - hand.ringSpinTimer / this.ringSpinDuration;
        const eased = Math.pow(p, 0.85);
        const spinSign = side === "left" ? -1 : 1;
        twist += spinSign * Math.PI * 2 * eased;
      } else if (hand.arcanaFlickTimer > 0) {
        const p = 1 - hand.arcanaFlickTimer / this.arcanaFlickDuration;
        if (p < 0.28) {
          const u = p / 0.28;
          const flick = Math.sin(u * Math.PI - Math.PI * 0.5);
          // Start coiled (+0.40) and whip smoothly across 0 to follow-through (-0.56)
          twist += hand.arcanaFlickSign * (0.4 - 0.96 * ((flick + 1) * 0.5));
        } else {
          const u = (p - 0.28) / 0.72;
          twist -= hand.arcanaFlickSign * 0.56 * Math.pow(1 - u, 1.7);
        }
      } else if (
        hand.isCharging &&
        hand.spell === "arcana" &&
        (this.getHandMode(side)?.id === "curve_card" ||
          this.getHandMode(side)?.id === "recall_blade")
      ) {
        const coilSign = this.getHandMode(side)?.id === "curve_card" ? -sign : sign;
        twist += coilSign * (0.24 + 0.24 * hand.chargeLevel);
      }
    }
    return this.turn + twist;
  }

  /**
   * Computes the exact world-plane and screen-space tip of the raised left or right fist
   * matching StackRenderer's slice transform (z = 17.5, z = 24.2 cocked back, or z = 32.0 skyward).
   */
  private getHandTip(side: HandSide): {
    wx: number;
    wy: number;
    groundSy: number;
    screenSx: number;
    screenSy: number;
    zHeight: number;
  } {
    const moltenStage = this.getMoltenArmStage(side);
    const isSky = this.isSkyPose(side) || moltenStage === "overhead";
    const isBack = moltenStage === "back";
    const lx = isBack
      ? side === "left"
        ? 9.2
        : -9.2
      : isSky
        ? side === "left"
          ? 9.0
          : -9.0
        : side === "left"
          ? 8.2
          : -8.2;
    const ly = isBack ? -9.4 : isSky ? 1.4 : 10.6;
    const zSlice = isBack ? 24.2 : isSky ? 32.0 : 17.5;
    const hand = side === "left" ? this.leftHand : this.rightHand;
    const isLobCharge =
      hand.isCharging && this.isOverhandLobMode(hand.spell, this.getHandMode(side)?.id);
    const chargeLift = isLobCharge ? 0.5 + hand.chargeLevel * 0.8 : 0;
    return this.computeTipFromLocal(lx, ly, zSlice, this.getVisualTurn(), chargeLift);
  }

  private getMoltenReleaseTip(side: HandSide): {
    wx: number;
    wy: number;
    groundSy: number;
    screenSx: number;
    screenSy: number;
    zHeight: number;
  } {
    return this.computeTipFromLocal(side === "left" ? 9.0 : -9.0, 2.4, 32.0, this.turn, 0);
  }

  private computeTipFromLocal(
    lx: number,
    ly: number,
    zSlice: number,
    turn: number,
    extraLift: number,
  ): {
    wx: number;
    wy: number;
    groundSy: number;
    screenSx: number;
    screenSy: number;
    zHeight: number;
  } {
    const ct = Math.cos(turn);
    const st = Math.sin(turn);
    const rotX = lx * ct - ly * st;
    const rotY = lx * st + ly * ct;

    const tiltX = (this.vx / this.maxSpeed) * 1.15;
    const tiltY = (this.vy / this.maxSpeed) * 0.65;
    const tiltFactor = zSlice / 35;

    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vy) / this.maxSpeed);
    const hopY =
      (speedRatio > 0.05 ? Math.abs(Math.sin(this.walkPhase)) * 1.4 : 0.35) + extraLift;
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
    const leftStage = this.getMoltenArmStage("left");
    const rightStage = this.getMoltenArmStage("right");
    const backLeft = leftStage === "back";
    const backRight = rightStage === "back";
    const skyLeft = this.isSkyPose("left") || leftStage === "overhead";
    const skyRight = this.isSkyPose("right") || rightStage === "overhead";
    const castingLeft = this.leftHand.poseTimer > 0;
    const castingRight = this.rightHand.poseTimer > 0;
    let anchors: CrystalAnchors | undefined;
    if (backLeft && backRight) anchors = this.crystalAnchors.lobBoth ?? this.crystalAnchors.castBoth;
    else if (backLeft) anchors = this.crystalAnchors.lobLeft ?? this.crystalAnchors.castLeft;
    else if (backRight) anchors = this.crystalAnchors.lobRight ?? this.crystalAnchors.castRight;
    else if (skyLeft && skyRight) anchors = this.crystalAnchors.skyBoth ?? this.crystalAnchors.castBoth;
    else if (skyLeft) anchors = this.crystalAnchors.skyLeft ?? this.crystalAnchors.castLeft;
    else if (skyRight) anchors = this.crystalAnchors.skyRight ?? this.crystalAnchors.castRight;
    else if (castingLeft && castingRight) anchors = this.crystalAnchors.castBoth;
    else if (castingLeft) anchors = this.crystalAnchors.castLeft;
    else if (castingRight) anchors = this.crystalAnchors.castRight;
    else anchors = this.crystalAnchors.idle;
    anchors ??= this.crystalAnchors.idle;

    const anchor: CrystalAnchor = anchors
      ? side === "left"
        ? anchors.left
        : anchors.right
      : { lx: side === "left" ? 8.2 : -8.2, ly: 10.6, lz: 17.5 };

    const turn = this.getVisualTurn();
    const ct = Math.cos(turn);
    const st = Math.sin(turn);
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
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    mouseWorldSx: number,
    mouseWorldSy: number,
    onShake: (mag: number) => void,
    smoke?: SmokeManager,
  ): void {
    this.updateCombatStatus(dt, world);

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

    const isLobMode = (id?: SpellModeId): boolean =>
      id === "molten_lob" || id === "acid_flask" || id === "miasma_flask";
    const chargingMolten =
      (this.leftHand.isCharging && isLobMode(this.getHandMode("left")?.id)) ||
      (this.rightHand.isCharging && isLobMode(this.getHandMode("right")?.id));
    const streamingFlame =
      (this.leftHand.isChanneling && Boolean(this.leftHand.flameFx)) ||
      (this.rightHand.isChanneling && Boolean(this.rightHand.flameFx));
    const baseMaxSpeed = chargingMolten
      ? this.maxSpeed * 0.82
      : streamingFlame
        ? this.maxSpeed * 0.88
        : this.maxSpeed;
    const effectiveMaxSpeed =
      (this.timeDeployTimer > 0 ? baseMaxSpeed * 0.55 : baseMaxSpeed) *
      (this.slowTimer > 0 ? this.slowFactor : 1);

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
    if (this.shieldTimer <= 0 && this.shieldCooldown > 0) {
      this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    }
    if (this.healTimer <= 0 && this.healCooldown > 0) {
      this.healCooldown = Math.max(0, this.healCooldown - dt);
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
        this.onAction?.({ kind: "cloak", active: true, wx: this.wx, wy: this.wy });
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
        this.onAction?.({ kind: "timeback_mark", wx: this.wx, wy: this.wy });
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
        this.onAction?.({
          kind: "timeback_return",
          fromWx: this.wx,
          fromWy: this.wy,
          toWx: this.timeMarkWx,
          toWy: this.timeMarkWy,
          dirFx: -Math.sin(this.turn),
          dirFy: Math.cos(this.turn),
        });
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

        const imp = new MiniDemon(swx, swy, slot, this.playerId);
        this.demons.push(imp);
        this.demonCooldown = this.demonMaxCooldown;
        this.onAction?.({ kind: "summon_demons", wx: swx, wy: swy });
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
    } else if (input.shiftPressed && this.shiftAbility === "shield") {
      if (this.shieldTimer <= 0 && this.shieldCooldown <= 0) {
        this.shieldTimer = this.shieldMaxDuration;
        this.shieldHp = this.shieldMaxHp;
        this.shieldHitFlash = 0.18;
        this.onAction?.({ kind: "shield", active: true, wx: this.wx, wy: this.wy });
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + Math.random() * 0.3;
          const sp = 24 + Math.random() * 28;
          world.spawnDust(
            this.sx + Math.cos(a) * 10,
            this.sy - 12 + Math.sin(a) * 8,
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.55 - 10,
            k % 3 === 0 ? "#ffffff" : k % 2 === 0 ? "#ffe566" : "#f4bc26",
          );
        }
        onShake(0.8);
      }
    } else if (input.shiftPressed && this.shiftAbility === "heal") {
      if (this.healTimer <= 0 && this.healCooldown <= 0 && this.hp < this.maxHp) {
        this.healTimer = this.healMaxDuration;
        this.healTickTimer = 0.05;
        this.healPulseTimer = 0.28;
        this.onAction?.({ kind: "heal", wx: this.wx, wy: this.wy });
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + Math.random() * 0.3;
          const sp = 16 + Math.random() * 24;
          world.spawnDust(
            this.sx + Math.cos(a) * 8,
            this.sy - 6 + Math.sin(a) * 5,
            Math.cos(a) * sp,
            -16 - Math.random() * 16,
            k % 3 === 0 ? "#ffffff" : k % 2 === 0 ? "#ffb8d8" : "#f25c98",
          );
        }
      }
    }

    const invDt = 1 / Math.max(dt, 1e-3);
    const instTurnRate = wrapAngle(this.turn - this.prevTurn) * invDt;
    const instJerkFx = (this.vx - this.prevVx) * invDt;
    const instJerkFy = (this.vy - this.prevVy) * invDt;
    const smoothK = Math.min(1, 16 * dt);
    this.turnRate += (instTurnRate - this.turnRate) * smoothK;
    this.jerkFx += (instJerkFx - this.jerkFx) * smoothK;
    this.jerkFy += (instJerkFy - this.jerkFy) * smoothK;
    this.prevTurn = this.turn;
    this.prevVx = this.vx;
    this.prevVy = this.vy;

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
      smoke,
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
      smoke,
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

    this.cloakAlpha +=
      ((this.isCloaked ? (this.isRemote ? 0 : 0.18) : 1.0) - this.cloakAlpha) * Math.min(1, 12 * dt);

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
    if (hand.pourFx) {
      vfx.removeFx(hand.pourFx);
      hand.pourFx = null;
    }
    hand.isCharging = false;
    hand.isChanneling = false;
    hand.beamTimer = 0;
    hand.beamDamageTimer = 0;
    hand.pourTimer = 0;
    hand.grabbedOrbId = null;
    hand.activeTornadoId = null;
    hand.chargeLevel = 0;
    hand.poseTimer = 0;
    hand.ringSpinPending = false;
    hand.ringSpinTimer = 0;
    hand.ringSpinCharge = 0;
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
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
  ): {
    targetSx: number;
    targetSy: number;
    groundSy: number;
    lockedDummy: DamageableTarget | null;
    hitWall: boolean;
  } {
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);
    const maxDist = 215;

    // Auto-lock directly onto any visible living target within lightning strike range & aim cone
    let bestDummy: DamageableTarget | null = null;
    let bestScore = Infinity;
    for (const d of dummies) {
      if (!d.isAlive || d.ownerId === this.playerId || d.isCloakedTarget) continue;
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

  private executeWindWave(
    startWx: number,
    startWy: number,
    startSx: number,
    startSy: number,
    groundSy: number,
    zHeight: number,
    dirFx: number,
    dirFy: number,
    chargeLevel: number,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    targets: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    smoke?: SmokeManager,
    isPull = false,
  ): void {
    const c = Math.max(0, Math.min(1, chargeLevel));
    const power = 0.8 + c * 0.6;
    const rangePx = 112 + c * 56;
    const startHalfW = 14;
    const endHalfW = 42 + c * 18;
    const forceVel = isPull ? 440 + c * 320 : 680 + c * 460;

    vfx.spawnWindGust(
      startSx,
      startSy,
      startSx,
      groundSy,
      dirFx,
      dirFy,
      zHeight,
      power,
      Math.max(groundSy, this.sy + 1),
      walls,
      isPull,
    );

    for (let k = 0; k < 14; k++) {
      const spread = (Math.random() - 0.5) * 0.9;
      const ca = Math.cos(spread);
      const sa = Math.sin(spread);
      const ux = dirFx * ca - dirFy * sa;
      const uy = dirFx * sa + dirFy * ca;
      const spd = 85 + Math.random() * 95;
      const spawnDist = isPull ? 26 + Math.random() * 54 : 0;
      const dirSign = isPull ? -1 : 1;
      world.spawnDust(
        startSx + ux * spawnDist + (Math.random() - 0.5) * 6,
        startSy + uy * spawnDist * ISO_SQUASH + (Math.random() - 0.5) * 4,
        ux * spd * dirSign,
        uy * spd * ISO_SQUASH * dirSign - 6 - Math.random() * 8,
        k % 3 === 0 ? "#ffffff" : k % 2 === 0 ? "#b8fff8" : "#5ee8dc",
      );
    }

    smoke?.disperseCone(
      this.sx,
      this.sy,
      dirFx,
      dirFy,
      rangePx,
      startHalfW,
      endHalfW,
      240 + c * 140,
      walls,
      isPull,
    );
    projectiles.disperseMiasmaInCone(
      startWx,
      startWy,
      this.sx,
      this.sy,
      dirFx,
      dirFy,
      rangePx,
      startHalfW,
      endHalfW,
      walls,
      world,
      isPull,
    );

    for (const d of targets) {
      if (!d.isAlive || d.ownerId === this.playerId) continue;
      const dxF = d.sx - this.sx;
      const dyF = (d.sy - this.sy) / ISO_SQUASH;
      const proj = dxF * dirFx + dyF * dirFy;
      const perp = Math.abs(dxF * -dirFy + dyF * dirFx);
      if (proj < -6 || proj > rangePx) continue;
      const clampedProj = Math.max(0, proj);
      const maxHalfW = startHalfW + (clampedProj / rangePx) * (endHalfW - startHalfW);
      if (perp > maxHalfW + d.radius * 18) continue;
      if (this.isOccludedByWall(startWx, startWy, d.wx, d.wy, walls, 0.05)) continue;

      if (isPull) {
        const dist = Math.hypot(dxF, dyF);
        if (dist < 4) continue;
        // Pull directly toward caster; ease off at point-blank range to avoid overshooting behind caster
        const closeDamp = Math.min(1, dist / 28);
        const k = Math.max(0.55, 0.65 + 0.35 * (clampedProj / rangePx)) * closeDamp;
        d.applyKnockback?.((-dxF / dist) * forceVel * k, (-dyF / dist) * forceVel * k);
      } else {
        const k = Math.max(0.55, 1 - 0.35 * (clampedProj / rangePx));
        const sideOff = dxF * -dirFy + dyF * dirFx;
        const fanX = dirFx + -dirFy * (sideOff * 0.005);
        const fanY = dirFy + dirFx * (sideOff * 0.005);
        const flen = Math.hypot(fanX, fanY) || 1;
        d.applyKnockback?.((fanX / flen) * forceVel * k, (fanY / flen) * forceVel * k);
      }
    }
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
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    onShake: (mag: number) => void,
    smoke?: SmokeManager,
  ): void {
    const def = SPELLS[hand.spell];
    const mode = this.getHandMode(side);
    const charge = hand.chargeLevel;
    const isOverhandThrow = this.isOverhandLobMode(hand.spell, mode?.id);
    const wasOverhandCharging = isOverhandThrow && hand.isCharging && charge > 0.04;
    if (isOverhandThrow) {
      hand.isCharging = false;
    }

    if (hand.chargeFx) {
      vfx.removeFx(hand.chargeFx);
      hand.chargeFx = null;
    }

    const tip = isOverhandThrow ? this.getMoltenReleaseTip(side) : this.getHandTip(side);
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);

    if (
      (hand.spell === "fireball" && mode?.id === "molten_lob") ||
      (hand.spell === "venom" && (mode?.id === "acid_flask" || mode?.id === "miasma_flask"))
    ) {
      const target = this.computeLobTarget(
        hasMouseMoved,
        mouseWorldSx,
        mouseWorldSy,
        charge,
        world,
      );
      if (mode?.id === "miasma_flask") {
        projectiles.spawnMiasmaFlask(
          tip.wx,
          tip.wy,
          target.targetWx,
          target.targetWy,
          tip.zHeight,
          charge,
          vfx,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_miasma_flask",
          side,
          startWx: tip.wx,
          startWy: tip.wy,
          targetWx: target.targetWx,
          targetWy: target.targetWy,
          startZ: tip.zHeight,
          chargeLevel: charge,
        });
      } else if (hand.spell === "venom") {
        projectiles.spawnAcidFlask(
          tip.wx,
          tip.wy,
          target.targetWx,
          target.targetWy,
          tip.zHeight,
          charge,
          vfx,
          false,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_acid_flask",
          side,
          startWx: tip.wx,
          startWy: tip.wy,
          targetWx: target.targetWx,
          targetWy: target.targetWy,
          startZ: tip.zHeight,
          chargeLevel: charge,
        });
      } else {
        projectiles.spawnMoltenLob(
          tip.wx,
          tip.wy,
          target.targetWx,
          target.targetWy,
          tip.zHeight,
          charge,
          vfx,
          false,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_molten",
          side,
          startWx: tip.wx,
          startWy: tip.wy,
          targetWx: target.targetWx,
          targetWy: target.targetWy,
          startZ: tip.zHeight,
          chargeLevel: charge,
        });
      }
      this.lobThrowTimer = this.lobThrowDuration;
      this.lobThrowDirFx = dirFx;
      this.lobThrowDirFy = dirFy;
      if (isOverhandThrow) {
        hand.moltenThrowTimer = this.moltenThrowDuration;
        hand.moltenThrowFromCharge = wasOverhandCharging;
      }
    } else if (hand.spell === "wind" && (mode?.id === "wind_push" || mode?.id === "wind_pull")) {
      const isPull = mode.id === "wind_pull";
      this.executeWindWave(
        tip.wx,
        tip.wy,
        tip.screenSx,
        tip.screenSy,
        tip.groundSy,
        tip.zHeight,
        dirFx,
        dirFy,
        charge,
        world,
        vfx,
        projectiles,
        dummies,
        walls,
        smoke,
        isPull,
      );
      this.onAction?.({
        kind: isPull ? "wind_pull" : "wind_push",
        side,
        startWx: tip.wx,
        startWy: tip.wy,
        dirFx,
        dirFy,
        zHeight: tip.zHeight,
        chargeLevel: charge,
      });
    } else {
      projectiles.spawnFireball(
        tip.wx,
        tip.wy,
        dirFx,
        dirFy,
        tip.zHeight,
        charge,
        vfx,
        this.playerId,
      );
      this.onAction?.({
        kind: "fire_fireball",
        side,
        startWx: tip.wx,
        startWy: tip.wy,
        dirFx,
        dirFy,
        zHeight: tip.zHeight,
        chargeLevel: charge,
      });
    }

    hand.cooldown = def.tapCooldown + (def.chargedCooldown - def.tapCooldown) * charge;
    hand.regenDelayTimer = def.regenDelay + charge * 0.35;
    hand.poseTimer = def.followDuration + charge * 0.1;
    if (mode?.id === "molten_lob" || mode?.id === "acid_flask" || mode?.id === "miasma_flask") {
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
    dummies: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    onShake: (mag: number) => void,
    smoke?: SmokeManager,
  ): void {
    if (hand.cooldown > 0) {
      hand.cooldown = Math.max(0, hand.cooldown - dt);
    }
    if (hand.poseTimer > 0) {
      hand.poseTimer = Math.max(0, hand.poseTimer - dt);
    }
    if (hand.moltenThrowTimer > 0) {
      hand.moltenThrowTimer = Math.max(0, hand.moltenThrowTimer - dt);
    }
    if (hand.arcanaFlickTimer > 0) {
      hand.arcanaFlickTimer = Math.max(0, hand.arcanaFlickTimer - dt);
    }
    if (hand.ringSpinTimer > 0) {
      hand.ringSpinTimer = Math.max(0, hand.ringSpinTimer - dt);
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
        projectiles.spawnArcanaCard(path, tip.zHeight, charge, vfx, this.playerId);
        this.onAction?.({
          kind: "fire_card",
          side,
          path,
          zHeight: tip.zHeight,
          chargeLevel: charge,
        });

        hand.curveRawPoints = [];
        hand.curveLocked = false;
        hand.cooldown = def.tapCooldown + (def.chargedCooldown - def.tapCooldown) * charge;
        hand.regenDelayTimer = def.regenDelay + charge * 0.25;
        hand.poseTimer = def.followDuration + charge * 0.08;
        hand.arcanaFlickSign = side === "left" ? 1 : -1;
        hand.arcanaFlickTimer = this.arcanaFlickDuration;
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

      const releaseRing = (charge: number): void => {
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        const tip = this.getHandTip(side);
        const dirFx = -Math.sin(this.turn);
        const dirFy = Math.cos(this.turn);
        projectiles.spawnArcanaRing(
          side,
          tip.wx,
          tip.wy,
          dirFx,
          dirFy,
          tip.zHeight,
          charge,
          vfx,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_ring",
          side,
          startWx: tip.wx,
          startWy: tip.wy,
          dirFx,
          dirFy,
          zHeight: tip.zHeight,
          chargeLevel: charge,
        });

        hand.cooldown = ringTapCooldown + (ringChargedCooldown - ringTapCooldown) * charge;
        hand.regenDelayTimer = 0.35 + charge * 0.25;
        hand.poseTimer = 0.16 + charge * 0.08;
        hand.arcanaFlickSign = side === "left" ? 1 : -1;
        hand.arcanaFlickTimer = 0.16;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        onShake(0.6 + charge * 0.55);
      };

      const startRingSpin = (): void => {
        if (hand.chargeFx) {
          vfx.removeFx(hand.chargeFx);
          hand.chargeFx = null;
        }
        hand.ringSpinCharge = hand.chargeLevel;
        hand.isCharging = false;
        hand.chargeLevel = 0;
        hand.ringSpinPending = true;
        hand.ringSpinTimer = this.ringSpinDuration;
        hand.poseTimer = Math.max(hand.poseTimer, this.ringSpinDuration + 0.16);
        this.onAction?.({ kind: "ring_spin", side });
      };

      if (hand.ringSpinPending) {
        hand.poseTimer = Math.max(hand.poseTimer, 0.14);
        if (hand.ringSpinTimer > 0 && Math.random() < dt * 32) {
          world.spawnDust(
            this.sx + (Math.random() - 0.5) * 12,
            this.sy - 8 - Math.random() * 10,
            (Math.random() - 0.5) * 26,
            -10 - Math.random() * 12,
            Math.random() < 0.5 ? "#d88aff" : "#ffffff",
          );
        }
        if (hand.ringSpinTimer <= 0) {
          hand.ringSpinPending = false;
          releaseRing(hand.ringSpinCharge);
          hand.ringSpinCharge = 0;
        }
        return;
      }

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
          startRingSpin();
        }
      } else {
        const ringLocked = projectiles.hasLockedLoopRing(side, this.playerId);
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
            startRingSpin();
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
        projectiles.spawnRecallBlade(
          side,
          tip.wx,
          tip.wy,
          dirFx,
          dirFy,
          tip.zHeight,
          charge,
          vfx,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_blade",
          side,
          startWx: tip.wx,
          startWy: tip.wy,
          dirFx,
          dirFy,
          zHeight: tip.zHeight,
          chargeLevel: charge,
        });

        hand.cooldown = bladeTapCooldown + (bladeChargedCooldown - bladeTapCooldown) * charge;
        hand.regenDelayTimer = 0.36 + charge * 0.24;
        hand.poseTimer = 0.18 + charge * 0.08;
        hand.arcanaFlickSign = side === "left" ? -1 : 1;
        hand.arcanaFlickTimer = this.arcanaFlickDuration;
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

        if (tapped && projectiles.hasPlantedBlades(side, this.playerId) && this.blinkAnimTime <= 0) {
          projectiles.recallBlades(side, vfx, this.playerId);
          this.onAction?.({ kind: "recall_blades", side });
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
          !projectiles.hasPlantedBlades(side, this.playerId) &&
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
          if (!d.isAlive || d.ownerId === this.playerId) continue;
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
        projectiles.igniteMiasmaInCone(
          tip.wx,
          tip.wy,
          this.sx,
          this.sy,
          dirFx,
          dirFy,
          coneRange,
          isDualFlame ? 13 : 10,
          isDualFlame ? 47 : 36,
          this.playerId,
          world,
          vfx,
          smoke,
          dummies,
          walls,
          onShake,
        );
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

    if (hand.spell === "wind" && mode?.id === "wind_tornado") {
      const tornadoMinCost = 22;
      const tornadoDrainRate = 20;
      const tornadoCooldown = 0.35;
      const tornadoRegenDelay = 0.48;
      const tornadoFollow = 0.16;

      if (hand.isChanneling && hand.activeTornadoId !== null) {
        const aimW = screenToWorld(mouseWorldSx, mouseWorldSy);
        const stillAlive =
          held &&
          hand.capacity > 0 &&
          projectiles.steerTornado(hand.activeTornadoId, aimW.wx, aimW.wy, this.playerId);

        if (stillAlive) {
          hand.capacity = Math.max(0, hand.capacity - tornadoDrainRate * dt);
          hand.poseTimer = Math.max(hand.poseTimer, 0.08);
          hand.regenDelayTimer = tornadoRegenDelay;
        } else {
          projectiles.releaseTornado(hand.activeTornadoId, this.playerId);
          this.onAction?.({ kind: "tornado_release", tornadoId: hand.activeTornadoId });
          hand.activeTornadoId = null;
          hand.isChanneling = false;
          hand.cooldown = tornadoCooldown;
          hand.regenDelayTimer = tornadoRegenDelay;
          hand.poseTimer = tornadoFollow;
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
          hand.capacity >= tornadoMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - tornadoMinCost);
          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          const dirFy = Math.cos(this.turn);
          const tornadoId = projectiles.spawnTornado(
            tip.wx,
            tip.wy,
            dirFx,
            dirFy,
            vfx,
            this.playerId,
          );
          this.onAction?.({
            kind: "tornado_spawn",
            side,
            tornadoId,
            startWx: tip.wx,
            startWy: tip.wy,
            dirFx,
            dirFy,
          });
          if (held) {
            hand.activeTornadoId = tornadoId;
            hand.isChanneling = true;
            hand.poseTimer = 0.1;
          } else {
            projectiles.releaseTornado(tornadoId, this.playerId);
            this.onAction?.({ kind: "tornado_release", tornadoId });
            hand.activeTornadoId = null;
            hand.isChanneling = false;
            hand.cooldown = tornadoCooldown;
            hand.regenDelayTimer = tornadoRegenDelay;
            hand.poseTimer = tornadoFollow;
          }
          onShake(0.45);
        }
      }
      return;
    }

    if (hand.spell === "venom" && mode?.id === "venom_pour") {
      const pourMinCost = 8;
      const pourTapDuration = 0.22;
      const pourDrainRate = 24;
      const pourCooldown = 0.16;
      const pourRegenDelay = 0.42;
      const pourFollow = 0.14;
      const pourInterval = 0.22;

      const clampSpillToWorld = (rawWx: number, rawWy: number): { wx: number; wy: number } => {
        const lim = world.half - 0.35;
        let wx = Math.max(-lim, Math.min(lim, rawWx));
        let wy = Math.max(-lim, Math.min(lim, rawWy));
        for (const w of walls) {
          const hit = w.raycast(this.wx, this.wy, wx - this.wx, wy - this.wy, 0.16);
          if (hit && hit.t < 1) {
            wx = Math.max(-lim, Math.min(lim, hit.hitWx + hit.nx * 0.18));
            wy = Math.max(-lim, Math.min(lim, hit.hitWy + hit.ny * 0.18));
          }
        }
        return { wx, wy };
      };

      const emitSpill = (
        tipPos: { wx: number; wy: number; zHeight: number },
        targetWx: number,
        targetWy: number,
        isFlung: boolean,
      ): void => {
        const clamped = clampSpillToWorld(targetWx, targetWy);
        projectiles.spawnVenomSpill(
          tipPos.wx,
          tipPos.wy,
          clamped.wx,
          clamped.wy,
          tipPos.zHeight,
          isFlung,
          vfx,
          walls,
          this.playerId,
        );
        this.onAction?.({
          kind: "venom_spill",
          startWx: tipPos.wx,
          startWy: tipPos.wy,
          targetWx: clamped.wx,
          targetWy: clamped.wy,
          startZ: tipPos.zHeight,
          isFlung,
        });
      };

      if (hand.isChanneling) {
        hand.beamTimer = Math.max(0, hand.beamTimer - dt);
        const keepAlive = hand.beamTimer > 0 || (held && hand.capacity > 0);

        if (keepAlive) {
          if (hand.beamTimer <= 0 && held) {
            hand.capacity = Math.max(0, hand.capacity - pourDrainRate * dt);
          }
          hand.poseTimer = Math.max(hand.poseTimer, 0.08);
          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          const dirFy = Math.cos(this.turn);
          const tanFx = -Math.cos(this.turn);
          const tanFy = -Math.sin(this.turn);
          const spinBend = Math.max(-14, Math.min(14, this.turnRate * 2.2));
          const flingX = Math.max(-16, Math.min(16, tanFx * spinBend + this.jerkFx * 0.02 + dirFx * 3.5));
          const flingY = Math.max(-9, Math.min(9, tanFy * spinBend + this.jerkFy * 0.02 + dirFy * 3.5));
          const sortY = tip.groundSy;

          if (hand.pourFx) {
            hand.pourFx.options.x = Math.round(tip.screenSx);
            hand.pourFx.options.y = Math.round(tip.screenSy);
            hand.pourFx.options.groundDy = tip.zHeight;
            hand.pourFx.options.flingX = flingX;
            hand.pourFx.options.flingY = flingY;
            hand.pourFx.options.facingX =
              Math.abs(dirFx) > 0.08 ? dirFx : side === "left" ? 1 : -1;
            vfx.setSortY(hand.pourFx, sortY);
          }

          hand.pourTimer -= dt;
          const moveDist = Math.hypot(tip.wx - hand.pourLastWx, tip.wy - hand.pourLastWy);
          if (hand.pourTimer <= 0 || moveDist >= 0.46) {
            const jx = (Math.random() - 0.5) * 0.18;
            const jy = (Math.random() - 0.5) * 0.18;
            emitSpill(tip, tip.wx + jx, tip.wy + jy, false);
            hand.pourLastWx = tip.wx;
            hand.pourLastWy = tip.wy;
            hand.pourTimer = pourInterval;
          }

          hand.beamDamageTimer = Math.max(0, hand.beamDamageTimer - dt);
          const speedWhip = Math.abs(this.turnRate) > 2.2 || Math.hypot(this.jerkFx, this.jerkFy) > 230;
          if (speedWhip && hand.beamDamageTimer <= 0) {
            hand.beamDamageTimer = 0.095;
            const fxRaw = tanFx * (this.turnRate * 0.42) + this.jerkFx * 0.0045 + dirFx * 0.75;
            const fyRaw = tanFy * (this.turnRate * 0.42) + this.jerkFy * 0.0045 + dirFy * 0.75;
            const len = Math.hypot(fxRaw, fyRaw) || 1;
            const ux = fxRaw / len;
            const uy = fyRaw / len;
            const flingDistPx = 22 + Math.random() * 24;
            const off = screenToWorld(ux * flingDistPx, uy * flingDistPx * ISO_SQUASH);
            emitSpill(tip, tip.wx + off.wx, tip.wy + off.wy, true);
          }
        } else {
          if (hand.pourFx) {
            vfx.removeFx(hand.pourFx);
            hand.pourFx = null;
          }
          hand.isChanneling = false;
          hand.pourTimer = 0;
          hand.beamDamageTimer = 0;
          hand.cooldown = pourCooldown;
          hand.regenDelayTimer = pourRegenDelay;
          hand.poseTimer = pourFollow;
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
          hand.capacity >= pourMinCost &&
          this.blinkAnimTime <= 0
        ) {
          hand.capacity = Math.max(0, hand.capacity - pourMinCost);
          hand.isChanneling = true;
          hand.beamTimer = pourTapDuration;
          hand.pourTimer = pourInterval;
          hand.beamDamageTimer = 0;
          hand.poseTimer = pourTapDuration + pourFollow;

          const tip = this.getHandTip(side);
          const dirFx = -Math.sin(this.turn);
          hand.pourLastWx = tip.wx;
          hand.pourLastWy = tip.wy;
          const sortY = tip.groundSy;
          hand.pourFx = vfx.spawnVenomPour(tip.screenSx, tip.screenSy, tip.zHeight, 0.82, sortY);
          hand.pourFx.options.facingX =
            Math.abs(dirFx) > 0.08 ? dirFx : side === "left" ? 1 : -1;
          emitSpill(tip, tip.wx, tip.wy, false);
          onShake(0.25);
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
        hand.poseTimer = 0.32;
        const tip = this.getHandTip(side);
        const target = this.computeSkyStrikeTarget(
          hasMouseMoved,
          mouseWorldSx,
          mouseWorldSy,
          world,
          walls,
        );
        projectiles.spawnSkyStrike(
          target.targetWx,
          target.targetWy,
          charge,
          vfx,
          walls,
          0,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_skystrike",
          side,
          targetWx: target.targetWx,
          targetWy: target.targetWy,
          chargeLevel: charge,
          extraDelay: 0,
        });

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
            const extraDelay = 0.22 * (k + 1);
            projectiles.spawnSkyStrike(sxW, syW, 0.35, vfx, walls, extraDelay, this.playerId);
            this.onAction?.({
              kind: "fire_skystrike",
              side,
              targetWx: sxW,
              targetWy: syW,
              chargeLevel: 0.35,
              extraDelay,
            });
          }
        }

        vfx.spawnCrystalSpark(
          tip.screenSx,
          tip.screenSy,
          this.getHandCrystalColor(side),
          Math.max(tip.groundSy, this.sy + 1),
        );
        hand.cooldown = skyTapCooldown + (skyChargedCooldown - skyTapCooldown) * charge;
        hand.regenDelayTimer = 0.48 + charge * 0.32;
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
            vfx.setSortY(hand.chargeFx, Math.max(tip.groundSy, this.sy + 1));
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
              Math.max(tip.groundSy, this.sy + 1),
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
        projectiles.spawnStormOrb(
          tip.wx,
          tip.wy,
          dirFx,
          dirFy,
          tip.zHeight,
          charge,
          vfx,
          this.playerId,
        );
        this.onAction?.({
          kind: "fire_stormorb",
          side,
          startWx: tip.wx,
          startWy: tip.wy,
          dirFx,
          dirFy,
          zHeight: tip.zHeight,
          chargeLevel: charge,
        });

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
              this.playerId,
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
            this.onAction?.({ kind: "release_orb", side, orbId: hand.grabbedOrbId });
            projectiles.releaseStormOrb(hand.grabbedOrbId, side, world, this.playerId);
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
            this.onAction?.({ kind: "grab_orb", side, orbId: foundOrb.id });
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
                this.playerId,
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
          if (hand.spell === "fireball" && mode?.id === "molten_lob") {
            hand.chargeFx.options.groundDy = tip.zHeight;
          }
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
          dummies,
          walls,
          onShake,
          smoke,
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
            dummies,
            walls,
            onShake,
            smoke,
          );
        } else {
          hand.isCharging = true;
          hand.poseTimer = 0.08;
          const tip = this.getHandTip(side);
          hand.chargeFx =
            hand.spell === "fireball" && mode?.id === "molten_lob"
              ? vfx.spawnMoltenCharge(tip.screenSx, tip.screenSy, tip.zHeight, 0.85, tip.groundSy)
              : hand.spell === "venom" &&
                  (mode?.id === "acid_flask" || mode?.id === "miasma_flask")
                ? vfx.spawnFlaskCharge(
                    tip.screenSx,
                    tip.screenSy,
                    mode.id === "miasma_flask",
                    0.85,
                    tip.groundSy,
                  )
                : vfx.spawnHandCharge(
                    tip.screenSx,
                    tip.screenSy,
                    0.85,
                    tip.groundSy,
                    hand.spell === "venom"
                      ? "venom"
                      : hand.spell === "wind"
                        ? "wind"
                        : "fire",
                  );
        }
      }
    }
  }

  private startBlink(
    ix: number,
    iy: number,
    world: IsoWorld,
    dummies: readonly DamageableTarget[],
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
      if (!d.isAlive || d.ownerId === this.playerId || d.isSolid === false) continue;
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
    this.onAction?.({
      kind: "blink",
      fromWx: this.blinkStartWx,
      fromWy: this.blinkStartWy,
      toWx: endWx,
      toWy: endWy,
      dirFx,
      dirFy,
    });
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

    // Wind-up backward lean when charging Molten Lob / Acid Flask, then sharp forward heave on throw
    const isLobRender = (id?: SpellModeId): boolean =>
      id === "molten_lob" || id === "acid_flask" || id === "miasma_flask";
    const leftChargeLob =
      this.leftHand.isCharging && isLobRender(this.getHandMode("left")?.id)
        ? this.leftHand.chargeLevel
        : -1;
    const rightChargeLob =
      this.rightHand.isCharging && isLobRender(this.getHandMode("right")?.id)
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

    if (!isZipping) {
      for (const side of ["left", "right"] as const) {
        const h = side === "left" ? this.leftHand : this.rightHand;
        if (h.arcanaFlickTimer > 0) {
          const p = 1 - h.arcanaFlickTimer / this.arcanaFlickDuration;
          const snap =
            p < 0.26 ? Math.sin((p / 0.26) * Math.PI * 0.5) : Math.pow(1 - (p - 0.26) / 0.74, 1.6);
          // Slide side-step lean + subtle forward frisbee flick follow-through
          const latFx = -aimFy * h.arcanaFlickSign;
          const latFy = aimFx * h.arcanaFlickSign;
          extraTiltX += (latFx * 1.45 + aimFx * 0.85) * snap;
          extraTiltY += (latFy * 1.45 + aimFy * 0.85) * ISO_SQUASH * snap;
          extraHopY += 0.7 * snap;
        }
        if (h.ringSpinTimer > 0) {
          const p = 1 - h.ringSpinTimer / this.ringSpinDuration;
          const hop = Math.sin(p * Math.PI);
          extraHopY += hop * 2.2;
          bodySpacing = Math.max(bodySpacing, 1 + 0.05 * hop);
        }
      }
    }

    const hopY = baseHopY + extraHopY;
    const tiltX = baseTiltX + extraTiltX;
    const tiltY = baseTiltY + extraTiltY;

    const leftStage = this.getMoltenArmStage("left");
    const rightStage = this.getMoltenArmStage("right");
    const backLeft = leftStage === "back";
    const backRight = rightStage === "back";
    const skyLeft = this.isSkyPose("left") || leftStage === "overhead";
    const skyRight = this.isSkyPose("right") || rightStage === "overhead";
    const castingLeft = this.leftHand.poseTimer > 0;
    const castingRight = this.rightHand.poseTimer > 0;
    const frameIdx = this.currentFrame % frames.length;
    let activeSet: LoadedStack[];
    if (backLeft && backRight) {
      activeSet = castStacks.lobBoth;
    } else if (backLeft) {
      activeSet = castStacks.lobLeft;
    } else if (backRight) {
      activeSet = castStacks.lobRight;
    } else if (skyLeft && skyRight) {
      activeSet = castStacks.skyBoth;
    } else if (skyLeft) {
      activeSet = castStacks.skyLeft;
    } else if (skyRight) {
      activeSet = castStacks.skyRight;
    } else if (castingLeft && castingRight) {
      activeSet = castStacks.both;
    } else if (castingLeft) {
      activeSet = castStacks.left;
    } else if (castingRight) {
      activeSet = castStacks.right;
    } else {
      activeSet = frames;
    }
    const activeStack = activeSet[frameIdx % activeSet.length];
    const hiddenRemote =
      this.isRemote && this.cloakAlpha <= 0.03 && this.hitFlash <= 0 && this.shockTimer <= 0;
    if (hiddenRemote) return;

    const renderTurn = isZipping ? this.turn : this.getVisualTurn();

    // Crisp pixel-art cast shadow of the golem's current pose onto the isometric floor
    renderer.drawProjectedShadow(ctx, activeStack, {
      x: (posSx - camX) * scale,
      y: (posSy - camY) * scale,
      scale,
      turn: renderTurn,
      squash: ISO_SQUASH,
      spacing: bodySpacing,
      hopY,
      alpha: (isZipping ? 0.18 : 0.42) * this.cloakAlpha,
    });

    const shAge = this.shieldMaxDuration - this.shieldTimer;
    const shFade = this.shieldTimer < 0.35 ? Math.max(0.25, this.shieldTimer / 0.35) : 1;
    const shFlash = this.shieldHitFlash > 0 ? this.shieldHitFlash / 0.16 : 0;
    const shIntegrity = this.shieldMaxHp > 0 ? this.shieldHp / this.shieldMaxHp : 1;
    const healFade = this.healTimer < 0.35 ? Math.max(0.2, this.healTimer / 0.35) : 1;
    const healPulse = this.healPulseTimer > 0 ? this.healPulseTimer / 0.28 : 0;

    if (this.shieldTimer > 0) {
      renderGoldenShieldBack(
        ctx,
        (posSx - camX) * scale,
        (posSy - camY) * scale,
        scale,
        timeSec,
        shAge,
        shFade,
        shFlash,
        shIntegrity,
      );
    }
    if (this.healTimer > 0) {
      renderHealBack(
        ctx,
        (posSx - camX) * scale,
        (posSy - camY) * scale,
        scale,
        timeSec,
        healFade,
        healPulse,
      );
    }

    if (isZipping) {
      renderer.draw(ctx, activeStack, {
        x: (posSx - camX) * scale,
        y: (posSy - camY) * scale,
        scale,
        turn: renderTurn,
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
        turn: renderTurn,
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
          turn: renderTurn,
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

      if (this.hitFlash > 0 || this.shockTimer > 0) {
        const flashK = this.hitFlash > 0 ? this.hitFlash / 0.16 : 0.45;
        renderer.draw(ctx, activeStack, {
          x: (posSx - camX) * scale,
          y: (posSy - camY) * scale,
          scale,
          turn: renderTurn,
          squash: ISO_SQUASH,
          spacing: bodySpacing,
          hopY,
          tiltX,
          tiltY,
          outline: false,
          tintHex: this.shockTimer > 0 && this.hitFlash <= 0 ? "#8ef6ff" : "#ffffff",
          alpha: Math.min(0.8, Math.max(0.22, flashK * 0.85)),
        });
      }

      if (this.blinkColorTimer > 0) {
        const k = this.blinkColorTimer / (this.blinkColorDuration - this.blinkAnimDuration);
        const flashAlpha = Math.min(0.85, Math.max(0, k * 0.85));
        renderer.draw(ctx, activeStack, {
          x: (posSx - camX) * scale,
          y: (posSy - camY) * scale,
          scale,
          turn: renderTurn,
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
          turn: renderTurn,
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

    // Front half of 3D Shield barrier & Heal spirals wrapping over wizard body
    if (this.shieldTimer > 0) {
      renderGoldenShieldFront(
        ctx,
        (posSx - camX) * scale,
        (posSy - camY) * scale,
        scale,
        timeSec,
        shAge,
        shFade,
        shFlash,
        shIntegrity,
      );
    }

    if (this.healTimer > 0) {
      renderHealFront(
        ctx,
        (posSx - camX) * scale,
        (posSy - camY) * scale,
        scale,
        timeSec,
        healFade,
        healPulse,
      );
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

      const isMoltenPreview = hand.spell === "fireball" && modeId === "molten_lob";
      const isAcidPreview = hand.spell === "venom" && modeId === "acid_flask";
      const isMiasmaPreview = hand.spell === "venom" && modeId === "miasma_flask";
      if (!isMoltenPreview && !isAcidPreview && !isMiasmaPreview) continue;

      const tip = this.getMoltenReleaseTip(side);
      const target = this.computeLobTarget(
        hasMouseMoved,
        mouseWorldSx,
        mouseWorldSy,
        hand.chargeLevel,
        world,
      );

      const pulse = 0.78 + 0.22 * Math.sin(timeSec * 12);
      const splashScreenRx = isMiasmaPreview
        ? (1.65 + hand.chargeLevel * 0.75) * 22.6
        : (0.95 + hand.chargeLevel * 0.55) * 22.6;
      const rx = splashScreenRx * scale;
      const ry = rx * ISO_SQUASH;
      const tx = Math.round((target.targetSx - camX) * scale);
      const ty = Math.round((target.targetSy - camY) * scale);

      ctx.save();
      ctx.strokeStyle = isMiasmaPreview
        ? hand.chargeLevel >= 0.55
          ? `rgba(176, 255, 224, ${(0.84 * pulse).toFixed(3)})`
          : `rgba(52, 232, 162, ${(0.74 * pulse).toFixed(3)})`
        : isAcidPreview
          ? hand.chargeLevel >= 0.55
            ? `rgba(182, 255, 102, ${(0.84 * pulse).toFixed(3)})`
            : `rgba(74, 232, 72, ${(0.74 * pulse).toFixed(3)})`
          : hand.chargeLevel >= 0.45
            ? `rgba(255, 206, 86, ${(0.82 * pulse).toFixed(3)})`
            : `rgba(255, 118, 42, ${(0.72 * pulse).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, scale * 0.7);
      ctx.setLineDash([3 * scale, 2.5 * scale]);
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = isMiasmaPreview
        ? "rgba(42, 212, 148, 0.14)"
        : isAcidPreview
          ? "rgba(68, 224, 62, 0.16)"
          : "rgba(255, 110, 36, 0.16)";
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dotted parabolic arc rising smoothly from hand tip to landing ring
      const startZ = tip.zHeight;
      const peakZ =
        isAcidPreview || isMiasmaPreview
          ? Math.max(startZ + 38, 62 + hand.chargeLevel * 22)
          : Math.max(startZ + 40, 66 + hand.chargeLevel * 26);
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
        ctx.fillStyle = isMiasmaPreview
          ? i % 2 === 0
            ? "rgba(182, 255, 228, 0.82)"
            : "rgba(46, 218, 152, 0.72)"
          : isAcidPreview
            ? i % 2 === 0
              ? "rgba(212, 255, 118, 0.82)"
              : "rgba(64, 226, 72, 0.72)"
            : i % 2 === 0
              ? "rgba(255, 214, 108, 0.78)"
              : "rgba(255, 112, 38, 0.68)";
        ctx.fillRect(px - scale * 0.5, py - scale * 0.5, scale, scale);
      }
      ctx.restore();
    }
  }

  renderOverlay(ctx: CanvasRenderingContext2D, camX: number, camY: number, scale: number): void {
    const pos = worldToScreen(this.wx, this.wy);
    const sx = Math.round((pos.sx - camX) * scale);
    const sy = Math.round((pos.sy - camY) * scale);

    const hideHud =
      this.isRemote && this.isCloaked && this.hitFlash <= 0 && this.shockTimer <= 0;

    if (!hideHud) {
      const barW = 24 * scale;
      const barH = 3 * scale;
      const bx = Math.round(sx - barW * 0.5);
      const by = Math.round((pos.sy - 39 - camY) * scale);
      const hpRounded = Math.round(this.hp);
      const isBurn = this.burnTimer > 0;
      const isShock = this.shockTimer > 0;

      ctx.save();
      ctx.fillStyle = "#0b0d16";
      ctx.fillRect(bx - scale, by - scale, barW + scale * 2, barH + scale * 2);

      ctx.fillStyle = "#1b1f30";
      ctx.fillRect(bx, by, barW, barH);

      const trailW = Math.round((this.trailingHp / this.maxHp) * barW);
      if (trailW > 0) {
        ctx.fillStyle = "#fff1c7";
        ctx.fillRect(bx, by, trailW, barH);
      }

      const hpW = Math.round((this.hp / this.maxHp) * barW);
      if (hpW > 0) {
        ctx.fillStyle = isBurn
          ? "#ff7b29"
          : isShock
            ? "#4cc9ff"
            : this.isRemote
              ? "#e34f44"
              : "#3ce68a";
        ctx.fillRect(bx, by, hpW, barH);
      }

      if (this.shieldTimer > 0 && this.shieldHp > 0) {
        const shW = Math.round((this.shieldHp / this.shieldMaxHp) * barW);
        const sby = by - barH - scale;
        ctx.fillStyle = "#0b0d16";
        ctx.fillRect(bx - scale, sby - scale, barW + scale * 2, barH + scale);
        ctx.fillStyle = "#2b2410";
        ctx.fillRect(bx, sby, barW, barH - 1);
        ctx.fillStyle = this.shieldHitFlash > 0 ? "#fffbe0" : "#ffd644";
        ctx.fillRect(bx, sby, shW, barH - 1);
      }

      if (this.isRemote) {
        ctx.font = `bold ${Math.max(10, 4 * scale)}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        const label = isBurn
          ? `${this.label} · ${hpRounded} BURN`
          : isShock
            ? `${this.label} · ${hpRounded} SHOCK`
            : `${this.label} · ${hpRounded}/${this.maxHp}`;
        ctx.fillStyle = "#080a12";
        ctx.fillText(label, sx + 1, by - 3 * scale + 1);
        ctx.fillStyle = isBurn ? "#ffb454" : isShock ? "#8ae8ff" : "#eef2ff";
        ctx.fillText(label, sx, by - 3 * scale);
      }
      ctx.restore();
    }

    if (this.damageNumbers.length > 0) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const n of this.damageNumbers) {
        const u = n.life / n.maxLife;
        const alpha = Math.max(0, 1 - Math.pow(u, 2));
        const ny = sy + (n.oy - u * 16) * scale;
        const nx = sx + n.ox * scale;
        const fontSize = Math.round(n.isHeavy ? 6 * scale : 4.5 * scale);
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${fontSize}px ui-monospace, monospace`;
        ctx.fillStyle = "#080a12";
        const labelTxt =
          n.kind === "heal" ? `+${n.value}` : n.kind === "shield" ? `[${n.value}]` : String(n.value);
        ctx.fillText(labelTxt, nx + 2, ny + 2);
        ctx.fillStyle =
          n.kind === "heal"
            ? "#ff9ec8"
            : n.kind === "shield"
              ? "#ffe066"
              : n.kind === "lightning"
                ? "#8ce8ff"
                : n.kind === "arcane"
                  ? "#de9eff"
                  : n.kind === "poison"
                    ? n.isHeavy
                      ? "#d4ff6b"
                      : "#84ff4d"
                    : n.kind === "burn"
                      ? "#ff9e44"
                      : n.isHeavy
                        ? "#ffe066"
                        : "#ff7252";
        ctx.fillText(labelTxt, nx, ny);
      }
      ctx.restore();
    }
  }

  private serializeHand(side: HandSide, hand: HandState): NetHandState {
    const mode = this.getHandMode(side);
    let channelKind: ChannelKind = "none";
    if (hand.isChanneling) {
      channelKind = hand.flameFx ? "whip" : "hold";
    }
    return {
      spell: hand.spell,
      mode: mode?.id ?? null,
      charge: hand.isCharging ? hand.chargeLevel : 0,
      channelKind,
      whipPhase: 0,
      whipTimer: hand.beamTimer,
      grabbingOrbId: hand.grabbedOrbId,
    };
  }

  getNetSnapshot(
    hasMouseMoved: boolean,
    mouseWorldSx: number,
    mouseWorldSy: number,
  ): NetPlayerSnapshot {
    const aimW = screenToWorld(mouseWorldSx, mouseWorldSy);
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);
    return {
      id: this.playerId,
      label: this.label,
      hatColorIndex: this.hatColorIndex,
      sentAt: performance.now(),
      wx: this.wx,
      wy: this.wy,
      vx: this.vx,
      vy: this.vy,
      dirFx,
      dirFy,
      aimWx: aimW.wx,
      aimWy: aimW.wy,
      hasAim: hasMouseMoved,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      isMoving: Math.hypot(this.vx, this.vy) > 10,
      isCloaked: this.isCloaked,
      cloakTimer: this.cloakTimer,
      timeBackMark:
        this.timeMarkActive || this.timeDeployTimer > 0
          ? { wx: this.timeMarkWx, wy: this.timeMarkWy }
          : null,
      left: this.serializeHand("left", this.leftHand),
      right: this.serializeHand("right", this.rightHand),
      shiftAbility: this.shiftAbility,
    };
  }

  setLoadoutFromNet(
    leftSpell: SpellId,
    leftMode: SpellModeId | null,
    rightSpell: SpellId,
    rightMode: SpellModeId | null,
    shiftAbility: ShiftAbilityId,
    vfx: VfxManager,
  ): void {
    const applySide = (side: HandSide, hand: HandState, spell: SpellId, modeId: SpellModeId | null) => {
      if (hand.spell !== spell) {
        this.setHandSpell(side, spell, vfx);
      }
      if (modeId) {
        const modes = SPELLS[hand.spell].modes;
        const idx = modes.findIndex((m) => m.id === modeId);
        if (idx >= 0 && hand.modeIndex !== idx) {
          hand.modeIndex = idx;
          const pos = this.getHandCrystalScreenPos(side);
          vfx.spawnCrystalSpark(
            pos.screenSx,
            pos.screenSy,
            this.getHandCrystalColor(side),
            pos.isInFront ? this.sy + 2 : this.sy - 1,
          );
        }
      }
    };
    applySide("left", this.leftHand, leftSpell, leftMode);
    applySide("right", this.rightHand, rightSpell, rightMode);
    if (this.shiftAbility !== shiftAbility) {
      this.setShiftAbility(shiftAbility, vfx);
    }
  }

  applyRemoteAction(
    action: NetWizardAction,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    walls: readonly StoneWall[],
    targets: readonly DamageableTarget[] = [],
    smoke?: SmokeManager,
  ): void {
    switch (action.kind) {
      case "loadout":
        this.setLoadoutFromNet(
          action.leftSpell,
          action.leftMode,
          action.rightSpell,
          action.rightMode,
          action.shiftAbility,
          vfx,
        );
        break;
      case "fire_molten": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, this.lobThrowDuration);
        if (!action.subDroplet) {
          hand.moltenThrowFromCharge = action.chargeLevel > 0.04;
          hand.moltenThrowTimer = this.moltenThrowDuration;
        }
        this.lobThrowTimer = this.lobThrowDuration;
        this.lobThrowDirFx = -Math.sin(this.turn);
        this.lobThrowDirFy = Math.cos(this.turn);
        projectiles.spawnMoltenLob(
          action.startWx,
          action.startWy,
          action.targetWx,
          action.targetWy,
          action.startZ,
          action.chargeLevel,
          vfx,
          Boolean(action.subDroplet),
          this.playerId,
        );
        break;
      }
      case "fire_acid_flask": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, this.lobThrowDuration);
        if (!action.subDroplet) {
          hand.moltenThrowFromCharge = action.chargeLevel > 0.04;
          hand.moltenThrowTimer = this.moltenThrowDuration;
        }
        this.lobThrowTimer = this.lobThrowDuration;
        this.lobThrowDirFx = -Math.sin(this.turn);
        this.lobThrowDirFy = Math.cos(this.turn);
        projectiles.spawnAcidFlask(
          action.startWx,
          action.startWy,
          action.targetWx,
          action.targetWy,
          action.startZ,
          action.chargeLevel,
          vfx,
          Boolean(action.subDroplet),
          this.playerId,
        );
        break;
      }
      case "fire_miasma_flask": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, this.lobThrowDuration);
        hand.moltenThrowFromCharge = action.chargeLevel > 0.04;
        hand.moltenThrowTimer = this.moltenThrowDuration;
        this.lobThrowTimer = this.lobThrowDuration;
        this.lobThrowDirFx = -Math.sin(this.turn);
        this.lobThrowDirFy = Math.cos(this.turn);
        projectiles.spawnMiasmaFlask(
          action.startWx,
          action.startWy,
          action.targetWx,
          action.targetWy,
          action.startZ,
          action.chargeLevel,
          vfx,
          this.playerId,
        );
        break;
      }
      case "venom_spill": {
        projectiles.spawnVenomSpill(
          action.startWx,
          action.startWy,
          action.targetWx,
          action.targetWy,
          action.startZ,
          action.isFlung,
          vfx,
          walls,
          this.playerId,
        );
        break;
      }
      case "tornado_spawn": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.2);
        hand.activeTornadoId = projectiles.spawnTornado(
          action.startWx,
          action.startWy,
          action.dirFx,
          action.dirFy,
          vfx,
          this.playerId,
          action.tornadoId,
        );
        break;
      }
      case "tornado_release": {
        projectiles.releaseTornado(action.tornadoId, this.playerId);
        if (this.leftHand.activeTornadoId === action.tornadoId) {
          this.leftHand.activeTornadoId = null;
        }
        if (this.rightHand.activeTornadoId === action.tornadoId) {
          this.rightHand.activeTornadoId = null;
        }
        break;
      }
      case "wind_push":
      case "wind_pull": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.24);
        const startPos = worldToScreen(action.startWx, action.startWy);
        this.executeWindWave(
          action.startWx,
          action.startWy,
          startPos.sx,
          startPos.sy - action.zHeight,
          startPos.sy,
          action.zHeight,
          action.dirFx,
          action.dirFy,
          action.chargeLevel,
          world,
          vfx,
          projectiles,
          targets,
          walls,
          smoke,
          action.kind === "wind_pull",
        );
        break;
      }
      case "fire_fireball": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.24);
        projectiles.spawnFireball(
          action.startWx,
          action.startWy,
          action.dirFx,
          action.dirFy,
          action.zHeight,
          action.chargeLevel,
          vfx,
          this.playerId,
        );
        break;
      }
      case "fire_skystrike": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.3);
        projectiles.spawnSkyStrike(
          action.targetWx,
          action.targetWy,
          action.chargeLevel,
          vfx,
          walls,
          action.extraDelay,
          this.playerId,
        );
        break;
      }
      case "fire_stormorb": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.26);
        projectiles.spawnStormOrb(
          action.startWx,
          action.startWy,
          action.dirFx,
          action.dirFy,
          action.zHeight,
          action.chargeLevel,
          vfx,
          this.playerId,
        );
        break;
      }
      case "grab_orb": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.grabbedOrbId = action.orbId;
        break;
      }
      case "release_orb": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        projectiles.releaseStormOrb(action.orbId, action.side, world, this.playerId);
        hand.grabbedOrbId = null;
        break;
      }
      case "fire_card": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.24);
        hand.arcanaFlickSign = action.side === "left" ? 1 : -1;
        hand.arcanaFlickTimer = this.arcanaFlickDuration;
        projectiles.spawnArcanaCard(
          action.path,
          action.zHeight,
          action.chargeLevel,
          vfx,
          this.playerId,
        );
        break;
      }
      case "ring_spin": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.ringSpinTimer = this.ringSpinDuration;
        hand.poseTimer = Math.max(hand.poseTimer, this.ringSpinDuration + 0.16);
        break;
      }
      case "fire_ring": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.22);
        hand.ringSpinTimer = 0;
        hand.arcanaFlickSign = action.side === "left" ? 1 : -1;
        hand.arcanaFlickTimer = 0.16;
        projectiles.spawnArcanaRing(
          action.side,
          action.startWx,
          action.startWy,
          action.dirFx,
          action.dirFy,
          action.zHeight,
          action.chargeLevel,
          vfx,
          this.playerId,
        );
        break;
      }
      case "fire_blade": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.24);
        hand.arcanaFlickSign = action.side === "left" ? -1 : 1;
        hand.arcanaFlickTimer = this.arcanaFlickDuration;
        projectiles.spawnRecallBlade(
          action.side,
          action.startWx,
          action.startWy,
          action.dirFx,
          action.dirFy,
          action.zHeight,
          action.chargeLevel,
          vfx,
          this.playerId,
        );
        break;
      }
      case "recall_blades": {
        const hand = action.side === "left" ? this.leftHand : this.rightHand;
        hand.poseTimer = Math.max(hand.poseTimer, 0.24);
        projectiles.recallBlades(action.side, vfx, this.playerId);
        break;
      }
      case "blink": {
        this.blinkStartWx = action.fromWx;
        this.blinkStartWy = action.fromWy;
        this.blinkEndWx = action.toWx;
        this.blinkEndWy = action.toWy;
        this.blinkAnimTime = this.blinkAnimDuration;
        this.blinkColorTimer = this.blinkColorDuration;
        this.blinkTrailSpawned = 0;
        const p = worldToScreen(action.fromWx, action.fromWy);
        vfx.spawnBlinkSpark(p.sx, p.sy, 0.65);
        break;
      }
      case "cloak": {
        this.isCloaked = action.active;
        const prevWx = this.wx;
        const prevWy = this.wy;
        this.wx = action.wx;
        this.wy = action.wy;
        if (!action.active) {
          this.spawnCloakSparkles(world, vfx, 14);
        } else {
          this.spawnCloakSparkles(world, vfx, 12);
        }
        this.wx = prevWx;
        this.wy = prevWy;
        break;
      }
      case "timeback_mark": {
        this.timeMarkWx = action.wx;
        this.timeMarkWy = action.wy;
        this.timeDeployTimer = this.timeDeployDuration;
        if (this.timeMarkFx) vfx.removeFx(this.timeMarkFx);
        const mp = worldToScreen(action.wx, action.wy);
        this.timeMarkFx = vfx.spawnTimeMark(mp.sx, mp.sy, this.timeDeployDuration);
        vfx.spawnTimeSpark(mp.sx, mp.sy, 0.55);
        break;
      }
      case "timeback_return": {
        this.timeRewindStartWx = action.fromWx;
        this.timeRewindStartWy = action.fromWy;
        this.timeMarkWx = action.toWx;
        this.timeMarkWy = action.toWy;
        this.timeRewindAnimTime = this.timeRewindDuration;
        this.timeRewindTrailSpawned = 0;
        this.timeColorTimer = 0.28;
        this.timeMarkActive = false;
        const fp = worldToScreen(action.fromWx, action.fromWy);
        vfx.spawnTimeSpark(fp.sx, fp.sy, 0.85);
        break;
      }
      case "summon_demons": {
        if (this.demons.length < this.maxDemons) {
          const usedSlots = new Set(this.demons.map((d) => d.slotIndex));
          let slot = 0;
          while (usedSlots.has(slot) && slot < this.maxDemons) slot++;
          const imp = new MiniDemon(action.wx, action.wy, slot, this.playerId);
          this.demons.push(imp);
          vfx.spawnFireImpact(imp.sx, imp.sy, 0.55, imp.sy, 0.45, 6, walls);
        }
        break;
      }
      case "shield": {
        this.shieldTimer = action.active ? this.shieldMaxDuration : 0;
        this.shieldHp = action.active ? this.shieldMaxHp : 0;
        this.shieldHitFlash = 0.18;
        if (action.active) {
          const sp = worldToScreen(action.wx, action.wy);
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2 + Math.random() * 0.3;
            const spd = 24 + Math.random() * 28;
            world.spawnDust(
              sp.sx + Math.cos(a) * 10,
              sp.sy - 12 + Math.sin(a) * 8,
              Math.cos(a) * spd,
              Math.sin(a) * spd * 0.55 - 10,
              k % 3 === 0 ? "#ffffff" : k % 2 === 0 ? "#ffe566" : "#f4bc26",
            );
          }
        }
        break;
      }
      case "heal": {
        this.healTimer = this.healMaxDuration;
        this.healPulseTimer = 0.28;
        const sp = worldToScreen(action.wx, action.wy);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + Math.random() * 0.3;
          const spd = 16 + Math.random() * 24;
          world.spawnDust(
            sp.sx + Math.cos(a) * 8,
            sp.sy - 6 + Math.sin(a) * 5,
            Math.cos(a) * spd,
            -16 - Math.random() * 16,
            k % 3 === 0 ? "#ffffff" : k % 2 === 0 ? "#ffb8d8" : "#f25c98",
          );
        }
        break;
      }
    }
  }

  private updateRemoteHandVisuals(
    dt: number,
    side: HandSide,
    hand: HandState,
    netHand: NetHandState,
    snap: NetPlayerSnapshot,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    targets: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    smoke?: SmokeManager,
  ): void {
    if (hand.poseTimer > 0) {
      hand.poseTimer = Math.max(0, hand.poseTimer - dt);
    }
    if (hand.moltenThrowTimer > 0) {
      hand.moltenThrowTimer = Math.max(0, hand.moltenThrowTimer - dt);
    }
    if (hand.arcanaFlickTimer > 0) {
      hand.arcanaFlickTimer = Math.max(0, hand.arcanaFlickTimer - dt);
    }
    if (hand.ringSpinTimer > 0) {
      hand.ringSpinTimer = Math.max(0, hand.ringSpinTimer - dt);
    }

    const tip = this.getHandTip(side);
    const dirFx = -Math.sin(this.turn);
    const dirFy = Math.cos(this.turn);
    const aimScr = worldToScreen(snap.aimWx, snap.aimWy);

    // Charge glow
    if (netHand.charge > 0.02) {
      hand.isCharging = true;
      hand.chargeLevel = netHand.charge;
      hand.poseTimer = Math.max(hand.poseTimer, 0.06);
      const chargeTip = this.getHandTip(side);
      const chargeSortY = this.isSkyPose(side)
        ? Math.max(chargeTip.groundSy, this.sy + 1)
        : chargeTip.groundSy;
      if (!hand.chargeFx) {
        if (netHand.spell === "fireball" && netHand.mode === "molten_lob") {
          hand.chargeFx = vfx.spawnMoltenCharge(
            chargeTip.screenSx,
            chargeTip.screenSy,
            chargeTip.zHeight,
            0.85,
            chargeSortY,
          );
        } else if (
          netHand.spell === "venom" &&
          (netHand.mode === "acid_flask" || netHand.mode === "miasma_flask")
        ) {
          hand.chargeFx = vfx.spawnFlaskCharge(
            chargeTip.screenSx,
            chargeTip.screenSy,
            netHand.mode === "miasma_flask",
            0.85,
            chargeSortY,
          );
        } else {
          const theme =
            netHand.spell === "lightning"
              ? "lightning"
              : netHand.spell === "arcana"
                ? "arcane"
                : netHand.spell === "venom"
                  ? "venom"
                  : netHand.spell === "wind"
                    ? "wind"
                    : undefined;
          hand.chargeFx = vfx.spawnHandCharge(
            chargeTip.screenSx,
            chargeTip.screenSy,
            0.85,
            chargeSortY,
            theme,
          );
        }
      }
      hand.chargeFx.options.x = Math.round(chargeTip.screenSx);
      hand.chargeFx.options.y = Math.round(chargeTip.screenSy);
      hand.chargeFx.options.charge = netHand.charge;
      if (netHand.spell === "fireball" && netHand.mode === "molten_lob") {
        hand.chargeFx.options.groundDy = chargeTip.zHeight;
      }
      vfx.setSortY(hand.chargeFx, chargeSortY);
    } else {
      hand.isCharging = false;
      hand.chargeLevel = 0;
      if (hand.chargeFx) {
        vfx.removeFx(hand.chargeFx);
        hand.chargeFx = null;
      }
    }

    // Flamethrower stream
    const isFlamethrower =
      netHand.spell === "fireball" &&
      netHand.mode === "flamethrower" &&
      netHand.channelKind === "whip";
    if (isFlamethrower) {
      hand.isChanneling = true;
      hand.poseTimer = Math.max(hand.poseTimer, 0.08);
      const otherHand = side === "left" ? this.rightHand : this.leftHand;
      const otherChannel = side === "left" ? snap.right : snap.left;
      const isDualFlame =
        otherChannel.spell === "fireball" &&
        otherChannel.mode === "flamethrower" &&
        otherChannel.channelKind === "whip" &&
        Boolean(otherHand.flameFx);
      const reachGroundSy = this.sy + dirFy * (isDualFlame ? 81 : 54) * ISO_SQUASH;
      const sortY =
        tip.groundSy < this.sy && reachGroundSy < this.sy
          ? Math.max(tip.groundSy, reachGroundSy)
          : Math.max(tip.groundSy, reachGroundSy, this.sy + 1);

      if (!hand.flameFx) {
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
      }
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

      hand.beamDamageTimer -= dt;
      if (hand.beamDamageTimer <= 0) {
        hand.beamDamageTimer = 0.13;
        const coneRange = isDualFlame ? 162 : 108;
        for (const d of targets) {
          if (!d.isAlive || d.ownerId === this.playerId) continue;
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
          d.takeDamage(tickDmg, dirFx, dirFy, closeness >= 0.6, "fire");
          d.applyBurn(isDualFlame ? 3.6 : 2.8, isDualFlame ? 6 : 4);
        }
        projectiles.igniteMiasmaInCone(
          tip.wx,
          tip.wy,
          this.sx,
          this.sy,
          dirFx,
          dirFy,
          coneRange,
          isDualFlame ? 13 : 10,
          isDualFlame ? 47 : 36,
          this.playerId,
          world,
          vfx,
          smoke,
          targets,
          walls,
          () => {},
        );
      }
    } else if (hand.flameFx) {
      hand.flameFx.options.active = false;
      hand.flameFx.stop();
      hand.flameFx = null;
    }

    // Venom Pour bottle stream
    const isVenomPour =
      netHand.spell === "venom" &&
      netHand.mode === "venom_pour" &&
      netHand.channelKind === "hold";
    if (isVenomPour) {
      hand.isChanneling = true;
      hand.poseTimer = Math.max(hand.poseTimer, 0.08);
      const sortY = tip.groundSy;
      if (!hand.pourFx) {
        hand.pourFx = vfx.spawnVenomPour(tip.screenSx, tip.screenSy, tip.zHeight, 0.82, sortY);
      }
      hand.pourFx.options.x = Math.round(tip.screenSx);
      hand.pourFx.options.y = Math.round(tip.screenSy);
      hand.pourFx.options.groundDy = tip.zHeight;
      hand.pourFx.options.flingX = dirFx * 3.5;
      hand.pourFx.options.flingY = dirFy * 3.5;
      hand.pourFx.options.facingX = Math.abs(dirFx) > 0.08 ? dirFx : side === "left" ? 1 : -1;
      vfx.setSortY(hand.pourFx, sortY);
    } else if (hand.pourFx) {
      vfx.removeFx(hand.pourFx);
      hand.pourFx = null;
    }

    // Wind Tornado remote steering
    const isTornadoSteer =
      netHand.spell === "wind" &&
      netHand.mode === "wind_tornado" &&
      netHand.channelKind === "hold" &&
      hand.activeTornadoId !== null;
    if (isTornadoSteer && hand.activeTornadoId !== null) {
      hand.isChanneling = true;
      hand.poseTimer = Math.max(hand.poseTimer, 0.08);
      projectiles.steerTornado(hand.activeTornadoId, snap.aimWx, snap.aimWy, this.playerId);
    }

    // Lightning Beam / Orb Grab
    const isBeam =
      netHand.spell === "lightning" &&
      netHand.mode === "beam" &&
      netHand.channelKind === "hold";
    if (isBeam) {
      hand.isChanneling = true;
      hand.poseTimer = Math.max(hand.poseTimer, 0.08);
      let grabbedPos: { sx: number; sy: number; groundSy: number; zHeight: number } | null = null;
      if (hand.grabbedOrbId !== null) {
        grabbedPos = projectiles.dragStormOrb(
          hand.grabbedOrbId,
          side,
          this.sx,
          this.sy,
          snap.hasAim,
          aimScr.sx,
          aimScr.sy,
          dirFx,
          dirFy,
          dt,
          world,
          walls,
          this.playerId,
        );
      }

      if (grabbedPos) {
        if (!hand.beamFx) {
          hand.beamFx = vfx.spawnLightningBeam(
            tip.screenSx,
            tip.screenSy,
            grabbedPos.sx - tip.screenSx,
            grabbedPos.sy - tip.screenSy,
            1.1,
            Math.max(tip.groundSy, grabbedPos.groundSy + 0.5, this.sy + 1),
          );
        }
        hand.beamFx.options.x = Math.round(tip.screenSx);
        hand.beamFx.options.y = Math.round(tip.screenSy);
        hand.beamFx.options.dx = Math.round(grabbedPos.sx - tip.screenSx);
        hand.beamFx.options.dy = Math.round(grabbedPos.sy - tip.screenSy);
        vfx.setSortY(
          hand.beamFx,
          Math.max(tip.groundSy, grabbedPos.groundSy + 0.5, this.sy + 1),
        );
      } else {
        const target = this.computeBeamTarget(
          tip,
          snap.hasAim,
          aimScr.sx,
          aimScr.sy,
          world,
          targets,
          walls,
        );
        if (!hand.beamFx) {
          hand.beamFx = vfx.spawnLightningBeam(
            tip.screenSx,
            tip.screenSy,
            target.targetSx - tip.screenSx,
            target.targetSy - tip.screenSy,
            1.0,
            Math.max(tip.groundSy, target.groundSy, this.sy + 1),
          );
        }
        hand.beamFx.options.x = Math.round(tip.screenSx);
        hand.beamFx.options.y = Math.round(tip.screenSy);
        hand.beamFx.options.dx = Math.round(target.targetSx - tip.screenSx);
        hand.beamFx.options.dy = Math.round(target.targetSy - tip.screenSy);
        vfx.setSortY(
          hand.beamFx,
          Math.max(tip.groundSy, target.groundSy, this.sy + 1),
        );

        hand.beamDamageTimer -= dt;
        if (hand.beamDamageTimer <= 0) {
          hand.beamDamageTimer = 0.15;
          if (target.lockedDummy) {
            target.lockedDummy.takeDamage(7, dirFx, dirFy, false, "lightning");
          }
        }
      }
    } else {
      if (hand.grabbedOrbId !== null) {
        projectiles.releaseStormOrb(hand.grabbedOrbId, side, world, this.playerId);
        hand.grabbedOrbId = null;
      }
      if (hand.beamFx) {
        vfx.removeFx(hand.beamFx);
        hand.beamFx = null;
      }
    }

    if (!isFlamethrower && !isBeam && !isVenomPour && !isTornadoSteer) {
      hand.isChanneling = false;
      hand.beamDamageTimer = 0;
    }
  }

  pushRemoteSnapshot(snap: NetPlayerSnapshot, localNowMs: number): void {
    const rawOffset = localNowMs - snap.sentAt;
    if (this.remoteClockOffset === null || Math.abs(rawOffset - this.remoteClockOffset) > 250) {
      this.remoteClockOffset = rawOffset;
    } else if (rawOffset < this.remoteClockOffset) {
      this.remoteClockOffset += (rawOffset - this.remoteClockOffset) * 0.25;
    } else {
      this.remoteClockOffset += (rawOffset - this.remoteClockOffset) * 0.04;
    }

    let sampleT = snap.sentAt + this.remoteClockOffset;
    const prev = this.remoteBuffer[this.remoteBuffer.length - 1];
    if (prev) {
      if (Math.hypot(snap.wx - prev.wx, snap.wy - prev.wy) > 2.2) {
        this.remoteBuffer.length = 0;
      } else if (sampleT <= prev.t) {
        sampleT = prev.t + 1;
      }
    }

    const vWorld = screenToWorld(snap.vx, snap.vy * ISO_SQUASH);
    const turn = Math.atan2(-snap.dirFx, snap.dirFy);
    this.remoteBuffer.push({
      t: sampleT,
      wx: snap.wx,
      wy: snap.wy,
      vwx: vWorld.wx,
      vwy: vWorld.wy,
      vx: snap.vx,
      vy: snap.vy,
      turn,
    });
    if (this.remoteBuffer.length > 16) {
      this.remoteBuffer.splice(0, this.remoteBuffer.length - 16);
    }
  }

  updateRemote(
    dt: number,
    snap: NetPlayerSnapshot,
    world: IsoWorld,
    vfx: VfxManager,
    projectiles: ProjectileManager,
    targets: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    smoke?: SmokeManager,
  ): void {
    this.label = snap.label;
    this.updateCombatStatus(dt, world);

    if (this.blinkColorTimer > 0) this.blinkColorTimer = Math.max(0, this.blinkColorTimer - dt);
    if (this.timeColorTimer > 0) this.timeColorTimer = Math.max(0, this.timeColorTimer - dt);
    if (this.lobThrowTimer > 0) this.lobThrowTimer = Math.max(0, this.lobThrowTimer - dt);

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
        const ep = worldToScreen(this.wx, this.wy);
        vfx.spawnBlinkSpark(ep.sx, ep.sy, 0.8);
        this.remoteBuffer = [
          {
            t: performance.now(),
            wx: this.wx,
            wy: this.wy,
            vwx: 0,
            vwy: 0,
            vx: 0,
            vy: 0,
            turn: this.turn,
          },
        ];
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
        const ep = worldToScreen(this.wx, this.wy);
        vfx.spawnTimeSpark(ep.sx, ep.sy, 0.9);
        this.remoteBuffer = [
          {
            t: performance.now(),
            wx: this.wx,
            wy: this.wy,
            vwx: 0,
            vwy: 0,
            vx: 0,
            vy: 0,
            turn: this.turn,
          },
        ];
      }
    } else {
      const nowMs = performance.now();
      const renderTime = nowMs - this.remoteInterpDelayMs;
      const buf = this.remoteBuffer;

      if (buf.length > 0) {
        if (renderTime <= buf[0].t) {
          const s = buf[0];
          this.wx = s.wx;
          this.wy = s.wy;
          this.vx = s.vx;
          this.vy = s.vy;
          const diff = wrapAngle(s.turn - this.turn);
          this.turn = wrapAngle(this.turn + diff * Math.min(1, 20 * dt));
        } else if (renderTime <= buf[buf.length - 1].t) {
          let i = buf.length - 2;
          while (i > 0 && buf[i].t > renderTime) i--;
          const s0 = buf[i];
          const s1 = buf[i + 1];
          const dtSec = Math.max(1e-4, (s1.t - s0.t) / 1000);
          const u = Math.max(0, Math.min(1, (renderTime - s0.t) / (s1.t - s0.t)));
          const u2 = u * u;
          const u3 = u2 * u;

          const h00 = 2 * u3 - 3 * u2 + 1;
          const h10 = u3 - 2 * u2 + u;
          const h01 = -2 * u3 + 3 * u2;
          const h11 = u3 - u2;

          this.wx = h00 * s0.wx + h10 * dtSec * s0.vwx + h01 * s1.wx + h11 * dtSec * s1.vwx;
          this.wy = h00 * s0.wy + h10 * dtSec * s0.vwy + h01 * s1.wy + h11 * dtSec * s1.vwy;
          this.vx = s0.vx + (s1.vx - s0.vx) * u;
          this.vy = s0.vy + (s1.vy - s0.vy) * u;

          const targetTurn = wrapAngle(s0.turn + wrapAngle(s1.turn - s0.turn) * u);
          const diff = wrapAngle(targetTurn - this.turn);
          this.turn = wrapAngle(this.turn + diff * Math.min(1, 22 * dt));

          if (i > 2) {
            buf.splice(0, i - 1);
          }
        } else {
          const last = buf[buf.length - 1];
          const extrapSec = Math.min(0.14, Math.max(0, (renderTime - last.t) / 1000));
          const damp = Math.exp(-5 * extrapSec);
          const decayDist = (1 - damp) / 5;
          let wx = last.wx + last.vwx * decayDist;
          let wy = last.wy + last.vwy * decayDist;
          const lim = world.half - this.tileMargin;
          wx = Math.max(-lim, Math.min(lim, wx));
          wy = Math.max(-lim, Math.min(lim, wy));
          for (const w of walls) {
            const res = w.resolveCircle(wx, wy, 0.42);
            if (res.hit) {
              wx = res.wx;
              wy = res.wy;
            }
          }
          this.wx = wx;
          this.wy = wy;
          this.vx = last.vx * damp;
          this.vy = last.vy * damp;
          const diff = wrapAngle(last.turn - this.turn);
          this.turn = wrapAngle(this.turn + diff * Math.min(1, 20 * dt));
        }
      }
    }

    if (this.timeDeployTimer > 0) {
      this.timeDeployTimer = Math.max(0, this.timeDeployTimer - dt);
      if (this.timeDeployTimer <= 0) this.timeMarkActive = true;
    }

    this.hp = Math.max(1, snap.hp);
    this.isCloaked = snap.isCloaked;
    this.cloakTimer = snap.cloakTimer;
    this.cloakAlpha += ((this.isCloaked ? 0 : 1.0) - this.cloakAlpha) * Math.min(1, 12 * dt);

    this.setLoadoutFromNet(
      snap.left.spell,
      snap.left.mode,
      snap.right.spell,
      snap.right.mode,
      snap.shiftAbility,
      vfx,
    );

    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 10 && this.blinkAnimTime <= 0 && this.timeRewindAnimTime <= 0) {
      this.walkPhase = (this.walkPhase + (speed / this.maxSpeed) * 11 * dt) % (Math.PI * 2);
      this.currentFrame = Math.floor((this.walkPhase / (Math.PI * 2)) * 4) % 4;
      this.dustTimer -= dt;
      if (this.dustTimer <= 0 && !this.isCloaked) {
        this.dustTimer = 0.095;
        world.spawnDust(
          this.sx + (Math.random() - 0.5) * 8,
          this.sy + (Math.random() - 0.5) * 4,
          -this.vx * 0.2 + (Math.random() - 0.5) * 12,
          -this.vy * 0.1 - 5,
        );
      }
    } else if (this.blinkAnimTime <= 0 && this.timeRewindAnimTime <= 0) {
      this.walkPhase = 0;
      this.currentFrame = 0;
      this.dustTimer = 0;
    }

    this.updateRemoteHandVisuals(
      dt,
      "left",
      this.leftHand,
      snap.left,
      snap,
      world,
      vfx,
      projectiles,
      targets,
      walls,
      smoke,
    );
    this.updateRemoteHandVisuals(
      dt,
      "right",
      this.rightHand,
      snap.right,
      snap,
      world,
      vfx,
      projectiles,
      targets,
      walls,
      smoke,
    );

    const dualFlame =
      this.leftHand.isChanneling &&
      Boolean(this.leftHand.flameFx) &&
      this.rightHand.isChanneling &&
      Boolean(this.rightHand.flameFx);
    if (dualFlame && smoke) {
      this.dualFlameSmokeAcc += dt * 45;
      const dirFx = -Math.sin(this.turn);
      const dirFy = Math.cos(this.turn);
      while (this.dualFlameSmokeAcc >= 1) {
        this.dualFlameSmokeAcc -= 1;
        const dist = 36 + Math.random() * 120;
        const targetSx = this.sx + dirFx * dist;
        const targetSy = this.sy + dirFy * dist * ISO_SQUASH;
        smoke.spawnFlameSmoke(targetSx, targetSy, 5, dirFx, dirFy, walls);
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life += dt;
      if (this.afterimages[i].life >= this.afterimages[i].maxLife) {
        this.afterimages.splice(i, 1);
      }
    }

    for (let i = this.demons.length - 1; i >= 0; i--) {
      const imp = this.demons[i];
      imp.update(dt, this.wx, this.wy, targets, walls, this.demons, world);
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

  destroyRemote(vfx: VfxManager): void {
    this.cancelHandCharge(this.leftHand, vfx);
    this.cancelHandCharge(this.rightHand, vfx);
    if (this.leftHand.sparkFx) {
      vfx.removeFx(this.leftHand.sparkFx);
      this.leftHand.sparkFx = null;
    }
    if (this.rightHand.sparkFx) {
      vfx.removeFx(this.rightHand.sparkFx);
      this.rightHand.sparkFx = null;
    }
    if (this.timeMarkFx) {
      vfx.removeFx(this.timeMarkFx);
      this.timeMarkFx = null;
    }
    this.demons = [];
  }
}
