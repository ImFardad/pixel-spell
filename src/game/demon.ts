import type { DamageKind, DamageableTarget } from "./dummy";
import type { StoneWall } from "./wall";
import { ISO_SQUASH, screenToWorld, worldToScreen, type IsoWorld } from "./world";

interface DemonFloatingNumber {
  sx: number;
  sy: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  heavy: boolean;
}

/**
 * Compact crimson pixel-art imp summoned by the Demon Summon chest ability.
 * Follows within a leash radius of the wizard, rushes/slashes enemies, and can be killed.
 */
export class MiniDemon implements DamageableTarget {
  wx: number;
  wy: number;
  vx = 0;
  vy = 0;
  readonly ownerId: string;
  readonly slotIndex: number;
  readonly radius = 0.24;
  readonly isSolid = false;
  readonly maxHp = 75;
  hp = 75;
  private trailingHp = 75;
  readonly maxLife = 25;
  life = 0;
  spawnAge = 0;
  facingX: 1 | -1 = 1;
  walkPhase = 0;
  attackCooldown = 0;
  attackAnimTimer = 0;
  lungeX = 0;
  lungeY = 0;
  private firstStrikeReady = true;
  private dashTimer = 0;
  private dashDirUx = 0;
  private dashDirUy = 0;
  private dashTarget: DamageableTarget | null = null;
  private sparkAcc = 0;
  private hitFlashTimer = 0;
  private hitFlashColor = "#ffffff";
  private burnTimer = 0;
  private burnTickTimer = 0;
  private burnTickDamage = 0;
  private shockTimer = 0;
  private slowTimer = 0;
  private slowFactor = 1;
  private numbers: DemonFloatingNumber[] = [];

  constructor(wx: number, wy: number, slotIndex: number, ownerId = "local") {
    this.wx = wx;
    this.wy = wy;
    this.slotIndex = slotIndex;
    this.ownerId = ownerId;
  }

  get sx(): number {
    return worldToScreen(this.wx, this.wy).sx;
  }

  get sy(): number {
    return worldToScreen(this.wx, this.wy).sy;
  }

  get isAlive(): boolean {
    return this.hp > 0 && this.life < this.maxLife;
  }

  takeDamage(
    amount: number,
    hitDirFx: number,
    hitDirFy: number,
    isHeavy: boolean,
    kind: DamageKind = "fire",
  ): void {
    if (this.hp <= 0) return;
    const dmg = Math.max(1, Math.round(amount));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashTimer = isHeavy ? 0.16 : 0.11;
    this.hitFlashColor =
      kind === "lightning"
        ? "#8ae8ff"
        : kind === "arcane"
          ? "#ebb3ff"
          : kind === "poison"
            ? "#9cff70"
            : isHeavy
              ? "#fff3b0"
              : "#ffffff";
    if (kind === "lightning") {
      this.shockTimer = Math.max(this.shockTimer, isHeavy ? 0.3 : 0.18);
    }

    const kb = isHeavy ? 140 : 75;
    this.vx += hitDirFx * kb;
    this.vy += hitDirFy * kb;

    const pos = worldToScreen(this.wx, this.wy);
    this.numbers.push({
      sx: pos.sx + (Math.random() - 0.5) * 6,
      sy: pos.sy - 15,
      vy: isHeavy ? -34 : -24,
      text: `${dmg}`,
      color:
        kind === "burn"
          ? "#ff9e44"
          : kind === "lightning"
            ? "#8ce8ff"
            : kind === "arcane"
              ? "#de9eff"
              : kind === "poison"
                ? isHeavy
                  ? "#d4ff6b"
                  : "#84ff4d"
                : isHeavy
                  ? "#ffe066"
                  : "#ff7252",
      life: 0,
      maxLife: isHeavy ? 0.85 : 0.65,
      heavy: isHeavy,
    });
  }

  applyBurn(duration: number, tickDamage: number): void {
    if (this.hp <= 0) return;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnTickDamage = Math.max(this.burnTickDamage, tickDamage);
    this.burnTickTimer = Math.min(this.burnTickTimer, 0.35);
  }

  applySlow(duration: number, factor: number): void {
    if (this.hp <= 0) return;
    this.slowTimer = Math.max(this.slowTimer, duration);
    this.slowFactor = Math.min(this.slowFactor, factor);
  }

  applyKnockback(vx: number, vy: number): void {
    if (this.hp <= 0) return;
    this.vx += vx * 1.15;
    this.vy += vy * 1.15;
    this.hitFlashColor = "#b8fff8";
    this.hitFlashTimer = Math.max(this.hitFlashTimer, 0.08);
  }

  private static hasLineOfSight(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    walls: readonly StoneWall[],
  ): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    for (const w of walls) {
      const hit = w.raycast(x0, y0, dx, dy, 0.05);
      if (hit && hit.t < 1) return false;
    }
    return true;
  }

  update(
    dt: number,
    wizardWx: number,
    wizardWy: number,
    targets: readonly DamageableTarget[],
    walls: readonly StoneWall[],
    siblings: readonly MiniDemon[],
    world: IsoWorld,
  ): void {
    this.life += dt;
    this.spawnAge += dt;
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.shockTimer > 0) this.shockTimer = Math.max(0, this.shockTimer - dt);
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer <= 0) this.slowFactor = 1;
    }
    if (this.trailingHp > this.hp) {
      this.trailingHp = Math.max(this.hp, this.trailingHp - 42 * dt);
    } else {
      this.trailingHp = this.hp;
    }

    const impScreen = worldToScreen(this.wx, this.wy);
    if (this.burnTimer > 0 && this.hp > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer -= dt;
      if (Math.random() < dt * 14) {
        world.spawnDust(
          impScreen.sx + (Math.random() - 0.5) * 6,
          impScreen.sy - 5 - Math.random() * 6,
          (Math.random() - 0.5) * 12,
          -14 - Math.random() * 14,
          Math.random() < 0.45 ? "#ffcf52" : "#ff6820",
        );
      }
      if (this.burnTickTimer <= 0) {
        this.burnTickTimer = 0.55;
        if (this.burnTickDamage > 0) {
          this.takeDamage(this.burnTickDamage, 0, 0, false, "burn");
        }
      }
    } else {
      this.burnTickDamage = 0;
    }

    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.life += dt;
      if (n.life >= n.maxLife) {
        this.numbers.splice(i, 1);
        continue;
      }
      n.sy += n.vy * dt;
      n.vy *= Math.exp(-3.2 * dt);
    }

    // Ambient rising crimson summon sparks around the imp
    this.sparkAcc += dt * 9;
    while (this.sparkAcc >= 1) {
      this.sparkAcc -= 1;
      const a = Math.random() * Math.PI * 2;
      const rr = 3 + Math.random() * 5;
      world.spawnDust(
        impScreen.sx + Math.cos(a) * rr,
        impScreen.sy - 6 - Math.random() * 6,
        Math.cos(a) * (6 + Math.random() * 10),
        -12 - Math.random() * 16,
        Math.random() < 0.18 ? "#ffd27d" : Math.random() < 0.55 ? "#ff2e4c" : "#ff6b3d",
      );
    }

    // 1) Aggro check: nearest visible enemy within imp sight range & wizard leash radius
    let target: DamageableTarget | null = null;
    let bestDist = Infinity;
    for (const d of targets) {
      if (!d.isAlive || d.ownerId === this.ownerId || d.isCloakedTarget) continue;
      const distImp = Math.hypot(d.wx - this.wx, d.wy - this.wy);
      const distWiz = Math.hypot(d.wx - wizardWx, d.wy - wizardWy);
      if (distImp > 4.8 || distWiz > 5.8) continue;
      if (!MiniDemon.hasLineOfSight(this.wx, this.wy, d.wx, d.wy, walls)) continue;
      if (distImp < bestDist) {
        bestDist = distImp;
        target = d;
      }
    }

    const myPos = worldToScreen(this.wx, this.wy);
    let desiredVx = 0;
    let desiredVy = 0;

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const dtgt = this.dashTarget;
      if (!dtgt || !dtgt.isAlive) {
        this.dashTimer = 0;
        this.dashTarget = null;
      } else {
        const tPos = worldToScreen(dtgt.wx, dtgt.wy);
        const dxF = tPos.sx - myPos.sx;
        const dyF = (tPos.sy - myPos.sy) / ISO_SQUASH;
        const distF = Math.hypot(dxF, dyF) || 1;
        this.dashDirUx = dxF / distF;
        this.dashDirUy = dyF / distF;
        if (Math.abs(this.dashDirUx) > 0.12) this.facingX = this.dashDirUx >= 0 ? 1 : -1;

        desiredVx = this.dashDirUx * 320;
        desiredVy = this.dashDirUy * 320;
        this.vx = desiredVx;
        this.vy = desiredVy;

        world.spawnDust(
          myPos.sx + (Math.random() - 0.5) * 5,
          myPos.sy - 6 - Math.random() * 5,
          -this.dashDirUx * (24 + Math.random() * 20),
          -this.dashDirUy * 14 - 8,
          Math.random() < 0.45 ? "#ffe082" : "#ff3b52",
        );

        const dDist = Math.hypot(dtgt.wx - this.wx, dtgt.wy - this.wy);
        if (dDist <= dtgt.radius + 0.72 || this.dashTimer <= 0) {
          if (dDist <= dtgt.radius + 0.95) {
            dtgt.takeDamage(18, this.dashDirUx, this.dashDirUy, true, "fire");
            for (let k = 0; k < 14; k++) {
              const ang = Math.atan2(this.dashDirUy, this.dashDirUx) + (Math.random() - 0.5) * 1.9;
              const spd = 48 + Math.random() * 62;
              world.spawnDust(
                tPos.sx + (Math.random() - 0.5) * 6,
                tPos.sy - 11 + (Math.random() - 0.5) * 6,
                Math.cos(ang) * spd,
                Math.sin(ang) * spd * 0.55 - 12 - Math.random() * 10,
                k < 4 ? "#ffffff" : k < 8 ? "#ffe082" : k % 2 === 0 ? "#ff3b52" : "#ff7a33",
              );
            }
          }
          this.firstStrikeReady = false;
          this.dashTimer = 0;
          this.dashTarget = null;
          this.attackCooldown = 0.75;
          this.attackAnimTimer = 0.32;
          this.lungeX = this.dashDirUx;
          this.lungeY = this.dashDirUy;
        }
      }
    } else if (target) {
      const tPos = worldToScreen(target.wx, target.wy);
      const dxF = tPos.sx - myPos.sx;
      const dyF = (tPos.sy - myPos.sy) / ISO_SQUASH;
      const distF = Math.hypot(dxF, dyF) || 1;
      const ux = dxF / distF;
      const uy = dyF / distF;
      if (Math.abs(ux) > 0.12) this.facingX = ux >= 0 ? 1 : -1;

      if (this.firstStrikeReady && this.attackCooldown <= 0 && bestDist <= target.radius + 2.5) {
        this.dashTimer = 0.24;
        this.dashDirUx = ux;
        this.dashDirUy = uy;
        this.dashTarget = target;
        desiredVx = ux * 320;
        desiredVy = uy * 320;
        this.vx = desiredVx;
        this.vy = desiredVy;
        for (let k = 0; k < 8; k++) {
          world.spawnDust(
            myPos.sx + (Math.random() - 0.5) * 6,
            myPos.sy - 6 - Math.random() * 4,
            -ux * (30 + Math.random() * 30) + (Math.random() - 0.5) * 18,
            -uy * 16 - 8 - Math.random() * 8,
            k % 2 === 0 ? "#ffe082" : "#ff3b52",
          );
        }
      } else if (bestDist <= target.radius + 0.58) {
        if (this.attackCooldown <= 0) {
          this.attackCooldown = 0.65;
          this.attackAnimTimer = 0.28;
          this.lungeX = ux;
          this.lungeY = uy;
          target.takeDamage(9, ux, uy, false, "fire");
          for (let k = 0; k < 8; k++) {
            const ang = Math.atan2(uy, ux) + (Math.random() - 0.5) * 1.6;
            const spd = 34 + Math.random() * 44;
            world.spawnDust(
              tPos.sx + (Math.random() - 0.5) * 6,
              tPos.sy - 11 + (Math.random() - 0.5) * 6,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd * 0.55 - 10 - Math.random() * 8,
              k < 2 ? "#ffffff" : k < 4 ? "#ffe082" : k % 2 === 0 ? "#ff3b52" : "#ff7a33",
            );
          }
        }
      } else {
        const rushSpd = 115;
        desiredVx = ux * rushSpd;
        desiredVy = uy * rushSpd;
      }
    } else {
      // 2) Follow around wizard in radial companion slots
      const slotAngle = (this.slotIndex / 3) * Math.PI * 2 + 0.5;
      const goalWx = wizardWx + Math.cos(slotAngle) * 1.35;
      const goalWy = wizardWy + Math.sin(slotAngle) * 1.35;
      const distGoal = Math.hypot(goalWx - this.wx, goalWy - this.wy);
      const distWiz = Math.hypot(wizardWx - this.wx, wizardWy - this.wy);

      if (distGoal > 0.35) {
        const gPos = worldToScreen(goalWx, goalWy);
        const dxF = gPos.sx - myPos.sx;
        const dyF = (gPos.sy - myPos.sy) / ISO_SQUASH;
        const lenF = Math.hypot(dxF, dyF) || 1;
        const followSpd = distWiz > 5.5 ? 140 : 94;
        const ux = dxF / lenF;
        const uy = dyF / lenF;
        desiredVx = ux * followSpd;
        desiredVy = uy * followSpd;
        if (Math.abs(ux) > 0.12) this.facingX = ux >= 0 ? 1 : -1;
      }
    }

    // Smooth steering + gentle separation from sibling imps
    const slowMult = this.slowTimer > 0 ? this.slowFactor : 1;
    if (this.slowTimer > 0 && Math.random() < dt * 10) {
      world.spawnDust(
        myPos.sx + (Math.random() - 0.5) * 6,
        myPos.sy - 2,
        (Math.random() - 0.5) * 10,
        -6 - Math.random() * 8,
        Math.random() < 0.5 ? "#8eff52" : "#34cf42",
      );
    }
    const steer = 1 - Math.exp(-10 * dt);
    this.vx += (desiredVx * slowMult - this.vx) * steer;
    this.vy += (desiredVy * slowMult - this.vy) * steer;

    const delta = screenToWorld(this.vx * dt, this.vy * dt * ISO_SQUASH);
    this.wx += delta.wx;
    this.wy += delta.wy;

    for (const sib of siblings) {
      if (sib === this || !sib.isAlive) continue;
      const sdx = this.wx - sib.wx;
      const sdy = this.wy - sib.wy;
      const sd = Math.hypot(sdx, sdy);
      const minSep = 0.65;
      if (sd < minSep) {
        const push = (minSep - sd) * 0.5;
        if (sd > 1e-4) {
          this.wx += (sdx / sd) * push;
          this.wy += (sdy / sd) * push;
        } else {
          this.wx += (this.slotIndex - 1) * 0.12;
        }
      }
    }

    const lim = world.half - 0.35;
    this.wx = Math.max(-lim, Math.min(lim, this.wx));
    this.wy = Math.max(-lim, Math.min(lim, this.wy));

    for (const w of walls) {
      const res = w.resolveCircle(this.wx, this.wy, this.radius);
      if (res.hit) {
        this.wx = res.wx;
        this.wy = res.wy;
        if (this.dashTimer > 0) {
          this.dashTimer = 0;
          this.dashTarget = null;
        }
      }
    }

    const curSpd = Math.hypot(this.vx, this.vy);
    if (curSpd > 8) {
      this.walkPhase += dt * (9 + (curSpd / 115) * 6);
    } else {
      this.walkPhase = 0;
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
  ): void {
    const pos = worldToScreen(this.wx, this.wy);
    const fadeOut = this.life > this.maxLife - 0.5 ? Math.max(0, (this.maxLife - this.life) / 0.5) : 1;
    const riseFrac = this.spawnAge < 0.38 ? Math.min(1, this.spawnAge / 0.32) : 1;
    if (fadeOut <= 0.02) return;

    const sx = Math.round((pos.sx - camX) * scale);
    const sy = Math.round((pos.sy - camY) * scale);
    const glowPulse = 0.84 + 0.16 * Math.sin(timeSec * 8 + this.slotIndex * 2.1);

    ctx.save();

    // 1) Cast floor shadow + crimson underglow & summon ripple on spawn
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, ISO_SQUASH);
    const floorGlowR = 11.5 * scale * riseFrac;
    const floorGrad = ctx.createRadialGradient(0, 0, scale, 0, 0, floorGlowR);
    floorGrad.addColorStop(0, `rgba(255, 42, 68, ${(0.28 * fadeOut * glowPulse).toFixed(3)})`);
    floorGrad.addColorStop(1, "rgba(255, 24, 48, 0)");
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.arc(0, 0, floorGlowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(18, 4, 8, ${(0.34 * fadeOut * riseFrac).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, 4.6 * scale, 0, Math.PI * 2);
    ctx.fill();

    if (this.spawnAge < 0.38) {
      const su = this.spawnAge / 0.38;
      ctx.strokeStyle = `rgba(255, 76, 92, ${(0.88 * fadeOut * (1 - su)).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, scale * 0.8);
      ctx.beginPath();
      ctx.arc(0, 0, (4 + su * 10) * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 2) Two-phase pounce lunge (wind-up coil -> snappy forward pounce)
    const hop = Math.abs(Math.sin(this.walkPhase)) * 1.8 + (1 - riseFrac) * -5;
    let lungeOffset = 0;
    let pounceHop = 0;
    let slashU = -1;
    if (this.attackAnimTimer > 0) {
      const u = 1 - this.attackAnimTimer / 0.28;
      if (u < 0.28) {
        const w = Math.sin((u / 0.28) * Math.PI * 0.5);
        lungeOffset = -2.4 * w;
        pounceHop = 0.8 * w;
      } else {
        const pU = (u - 0.28) / 0.72;
        const strike = Math.sin((1 - pU) * Math.PI * 0.5);
        lungeOffset = 6.2 * strike;
        pounceHop = Math.sin(pU * Math.PI) * 2.4;
        slashU = pU;
      }
    }
    const ox = Math.round(this.lungeX * lungeOffset * scale);
    const oy = Math.round((this.lungeY * ISO_SQUASH * lungeOffset - hop - pounceHop) * scale);
    const bx = sx + ox;
    const by = sy + oy;
    const dir = this.facingX;
    const p = Math.max(1, Math.round(scale));

    // Soft crimson spectral glow halo behind the imp torso
    const auraR = 13.5 * scale * riseFrac;
    const auraGrad = ctx.createRadialGradient(bx, by - 6 * p, p, bx, by - 6 * p, auraR);
    auraGrad.addColorStop(0, `rgba(255, 42, 68, ${(0.34 * fadeOut * glowPulse).toFixed(3)})`);
    auraGrad.addColorStop(0.55, `rgba(220, 20, 48, ${(0.16 * fadeOut * glowPulse).toFixed(3)})`);
    auraGrad.addColorStop(1, "rgba(220, 20, 48, 0)");
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(bx, by - 6 * p, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 3) Slightly transparent crimson pixel-art imp silhouette
    ctx.save();
    ctx.globalAlpha = fadeOut * 0.76;

    const px = (lx: number, ly: number, w: number, h: number, col: string): void => {
      ctx.fillStyle = col;
      const rx = dir >= 0 ? bx + lx * p : bx - (lx + w) * p;
      ctx.fillRect(rx, by + ly * p, w * p, h * p);
    };

    // Dark outline silhouette behind body
    px(-4, -10, 8, 9, "#26070d");
    px(-5, -8, 10, 5, "#26070d");

    // Fluttering dark-crimson mini bat wings (flared slightly during pounce windup)
    const wingLift =
      slashU >= 0
        ? -2
        : this.attackAnimTimer > 0
          ? -3
          : Math.round(Math.sin(timeSec * 16 + this.slotIndex * 1.9) * 1.3);
    px(-6, -8 + wingLift, 3, 3, "#7a0f20");
    px(-7, -9 + wingLift, 2, 2, "#590916");

    // Wagging barbed imp tail
    const tailWag = Math.round(Math.sin(timeSec * 12 + this.slotIndex) * 1.1);
    px(-6, -3 + tailWag, 3, 1, "#851022");
    px(-7, -4 + tailWag, 2, 1, "#c91f37");

    // Chunky imp torso + shaded belly + short legs
    px(-3, -9, 6, 7, "#c91f37");
    px(-2, -9, 4, 2, "#ef3b4a");
    px(-1, -7, 4, 3, "#ef3b4a");
    px(-3, -4, 6, 2, "#851022");
    const step = this.walkPhase > 0 ? (Math.sin(this.walkPhase) >= 0 ? 1 : 0) : 0;
    px(-2, -2, 2, 2 - step, "#851022");
    px(1, -2, 2, 1 + step, "#851022");

    // Curved horns
    px(-3, -12, 2, 3, "#26070d");
    px(1, -12, 2, 3, "#26070d");
    px(-3, -11, 1, 2, "#f0d4b2");
    px(2, -11, 1, 2, "#f0d4b2");

    if (this.hitFlashTimer > 0) {
      ctx.globalAlpha = fadeOut * 0.72;
      px(-3, -9, 6, 7, this.hitFlashColor);
      px(-4, -8, 8, 4, this.hitFlashColor);
    }
    ctx.restore();

    // Bright glowing yellow eyes & layered claw slash sparkles rendered at full crispness
    ctx.globalAlpha = fadeOut;
    px(0, -7, 1, 1, "#ffe866");
    px(2, -7, 1, 1, "#ffe866");

    if (slashU >= 0) {
      const aAlpha = Math.max(0, Math.min(1, (1 - slashU) * 1.25));
      const sweep = 1.05;
      const sx0 = bx + dir * 3.5 * p;
      const sy0 = by - 6 * p;
      const a0 = dir >= 0 ? -sweep : Math.PI - sweep;
      const a1 = dir >= 0 ? sweep : Math.PI + sweep;
      const rOuter = (6.8 + slashU * 1.8) * p;

      ctx.lineCap = "round";
      // Crimson outer claw slash
      ctx.strokeStyle = `rgba(255, 52, 78, ${(aAlpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, scale * 1.8);
      ctx.beginPath();
      ctx.arc(sx0, sy0, rOuter, a0, a1);
      ctx.stroke();

      // Warm gold mid claw slash
      ctx.strokeStyle = `rgba(255, 198, 92, ${(aAlpha * 0.88).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, scale * 1.15);
      ctx.beginPath();
      ctx.arc(sx0, sy0, rOuter * 0.92, a0 + 0.12, a1 - 0.12);
      ctx.stroke();

      // Crisp incandescent white inner scratch
      ctx.strokeStyle = `rgba(255, 255, 255, ${aAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, scale * 0.65);
      ctx.beginPath();
      ctx.arc(sx0, sy0, rOuter * 0.84, a0 + 0.25, a1 - 0.25);
      ctx.stroke();

      // 4 twinkling diamond sparkles popping along the slash arc
      for (let s = 0; s < 4; s++) {
        const ang = a0 + ((s + 0.4) / 4) * (a1 - a0);
        const spX = sx0 + Math.cos(ang) * (rOuter + (s % 2) * 1.5 * p);
        const spY = sy0 + Math.sin(ang) * (rOuter + (s % 2) * 1.5 * p) * 0.85;
        ctx.fillStyle =
          s % 2 === 0
            ? `rgba(255, 255, 255, ${aAlpha.toFixed(3)})`
            : `rgba(255, 214, 110, ${aAlpha.toFixed(3)})`;
        ctx.fillRect(Math.round(spX - 1.5 * p), Math.round(spY - 0.5 * p), 3 * p, p);
        ctx.fillRect(Math.round(spX - 0.5 * p), Math.round(spY - 1.5 * p), p, 3 * p);
      }
    }

    ctx.restore();
  }

  renderOverlay(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    const pos = worldToScreen(this.wx, this.wy);
    const fadeOut = this.life > this.maxLife - 0.5 ? Math.max(0, (this.maxLife - this.life) / 0.5) : 1;
    if (fadeOut <= 0.02) return;

    const sx = Math.round((pos.sx - camX) * scale);
    const barW = 14 * scale;
    const barH = 2 * scale;
    const bx = Math.round(sx - barW * 0.5);
    const by = Math.round((pos.sy - 16 - camY) * scale);

    ctx.save();
    ctx.globalAlpha = fadeOut;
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
      ctx.fillStyle =
        this.burnTimer > 0
          ? "#ff7b29"
          : this.shockTimer > 0
            ? "#4cc9ff"
            : "#e34f44";
      ctx.fillRect(bx, by, hpW, barH);
    }

    for (const n of this.numbers) {
      const alpha = Math.max(0, 1 - Math.pow(n.life / n.maxLife, 2));
      const nx = Math.round((n.sx - camX) * scale);
      const ny = Math.round((n.sy - camY) * scale);
      const pxSize = n.heavy ? 5.5 * scale : 4 * scale;
      ctx.globalAlpha = alpha * fadeOut;
      ctx.font = `bold ${Math.round(pxSize)}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#080a12";
      ctx.fillText(n.text, nx + 2, ny + 2);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, nx, ny);
    }
    ctx.restore();
  }
}
