import type { LoadedStack, StackRenderer } from "../engine/stackRenderer";
import { ISO_SQUASH, worldToScreen, type IsoWorld } from "./world";

export type DamageKind = "fire" | "burn" | "lightning" | "arcane" | "poison";

export interface DamageableTarget {
  readonly ownerId?: string;
  readonly isCloakedTarget?: boolean;
  readonly isSolid?: boolean;
  readonly wx: number;
  readonly wy: number;
  readonly sx: number;
  readonly sy: number;
  readonly radius: number;
  readonly isAlive: boolean;
  takeDamage(
    amount: number,
    hitDirFx: number,
    hitDirFy: number,
    isHeavy: boolean,
    kind?: DamageKind,
  ): void;
  applyBurn(duration: number, tickDamage: number): void;
  applySlow?(duration: number, factor: number): void;
  applyKnockback?(vx: number, vy: number): void;
}

interface FloatingNumber {
  sx: number;
  sy: number;
  vy: number;
  text: string;
  color: string;
  heavy: boolean;
  life: number;
  maxLife: number;
}

/**
 * Targetable Fake-3D Straw Training Dummy with spring recoil, Burn DoT,
 * Lightning shock, hit flash, pixel-art HP bar, floating damage numbers, and auto-reset.
 */
export class StrawDummy implements DamageableTarget {
  readonly wx: number;
  readonly wy: number;
  readonly radius = 0.65;
  readonly turn = 0.45;
  readonly maxHp = 200;

  hp = 200;
  private trailingHp = 200;
  private hitFlashTimer = 0;
  private hitFlashColor = "#ffffff";
  private resetTimer = 0;

  // Damped spring tilt when struck
  private wobbleX = 0;
  private wobbleY = 0;
  private wobbleVx = 0;
  private wobbleVy = 0;

  // Burn DoT state
  private burnTimer = 0;
  private burnTickTimer = 0;
  private burnTickDamage = 4;
  private emberSpawnTimer = 0;

  // Shock state from lightning
  private shockTimer = 0;
  private shockPhase = 0;
  private shockSparkTimer = 0;

  private numbers: FloatingNumber[] = [];

  constructor(wx: number, wy: number) {
    this.wx = wx;
    this.wy = wy;
  }

  get sx(): number {
    return worldToScreen(this.wx, this.wy).sx;
  }

  get sy(): number {
    return worldToScreen(this.wx, this.wy).sy;
  }

  get isAlive(): boolean {
    return this.hp > 0;
  }

  takeDamage(
    amount: number,
    hitDirFx: number,
    hitDirFy: number,
    isHeavy: boolean,
    kind: DamageKind = "fire",
  ): void {
    if (this.hp <= 0) return;

    const isBurn = kind === "burn";
    const isLightning = kind === "lightning";
    const isArcane = kind === "arcane";
    const isPoison = kind === "poison";

    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = isBurn ? 0.045 : isLightning ? 0.08 : isArcane ? 0.085 : isPoison ? 0.085 : 0.095;
    this.hitFlashColor = isLightning
      ? "#9ceeff"
      : isArcane
        ? "#c77dff"
        : isPoison
          ? "#9cff70"
          : "#ffffff";

    if (isLightning) {
      this.shockTimer = 0.24;
      const kick = 22;
      this.wobbleVx += hitDirFx * kick + (Math.random() - 0.5) * 18;
      this.wobbleVy += hitDirFy * kick * ISO_SQUASH + (Math.random() - 0.5) * 9;
    } else if (!isBurn) {
      const kick = isHeavy ? 54 : isArcane ? 24 : 26;
      this.wobbleVx += hitDirFx * kick;
      this.wobbleVy += hitDirFy * kick * ISO_SQUASH;
    } else {
      this.wobbleVx += (Math.random() - 0.5) * 10;
    }

    const pos = worldToScreen(this.wx, this.wy);
    this.numbers.push({
      sx: pos.sx + (Math.random() - 0.5) * 10,
      sy: pos.sy - 32 - Math.random() * 4,
      vy: isHeavy ? -32 : isLightning ? -28 : isArcane ? -27 : -24,
      text: `${amount}`,
      color: isBurn
        ? "#ff8b3d"
        : isLightning
          ? "#9af2ff"
          : isPoison
            ? isHeavy
              ? "#d4ff6b"
              : "#84ff4d"
            : isArcane
              ? isHeavy
                ? "#f8d4ff"
                : "#e09eff"
              : isHeavy
                ? "#ffe169"
                : "#ffffff",
      heavy: isHeavy,
      life: 0,
      maxLife: isHeavy ? 0.95 : 0.72,
    });

    if (this.hp <= 0) {
      this.burnTimer = 0;
      this.shockTimer = 0;
      this.resetTimer = 1.15;
    }
  }

  applyBurn(duration: number, tickDamage: number): void {
    if (this.hp <= 0) return;
    const wasBurning = this.burnTimer > 0;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnTickDamage = Math.max(this.burnTickDamage, tickDamage);
    if (!wasBurning) {
      this.burnTickTimer = 0.45;
    }
  }

  applyKnockback(vx: number, vy: number): void {
    if (this.hp <= 0) return;
    const len = Math.hypot(vx, vy) || 1;
    const impulse = Math.min(26, len * 0.08);
    this.wobbleVx += (vx / len) * impulse * 8.5;
    this.wobbleVy += (vy / len) * impulse * 8.5;
    this.hitFlashColor = "#b8fff8";
    this.hitFlashTimer = Math.max(this.hitFlashTimer, 0.07);
  }

  update(dt: number, world: IsoWorld): void {
    // 1) Spring wobble physics
    const stiffness = 175;
    const damping = 10.5;
    this.wobbleVx += (-stiffness * this.wobbleX - damping * this.wobbleVx) * dt;
    this.wobbleVy += (-stiffness * this.wobbleY - damping * this.wobbleVy) * dt;
    this.wobbleX += this.wobbleVx * dt;
    this.wobbleY += this.wobbleVy * dt;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    // Smooth white trailing damage bar
    if (this.trailingHp > this.hp) {
      this.trailingHp = Math.max(this.hp, this.trailingHp - 95 * dt);
    } else {
      this.trailingHp = this.hp;
    }

    // 2) Burn DoT ticks & rising embers
    if (this.burnTimer > 0 && this.hp > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer -= dt;
      if (this.burnTickTimer <= 0) {
        this.burnTickTimer = 0.5;
        this.takeDamage(this.burnTickDamage, 0, 0, false, "burn");
      }

      this.emberSpawnTimer -= dt;
      if (this.emberSpawnTimer <= 0) {
        this.emberSpawnTimer = 0.08;
        const pos = worldToScreen(this.wx, this.wy);
        world.spawnDust(
          pos.sx + (Math.random() - 0.5) * 10,
          pos.sy - 8 - Math.random() * 14,
          (Math.random() - 0.5) * 14,
          -18 - Math.random() * 18,
          Math.random() < 0.5 ? "#ff9234" : "#ffe070",
        );
      }
    }

    // 2b) Lightning Shock shiver & crackling cyan sparks
    if (this.shockTimer > 0 && this.hp > 0) {
      this.shockTimer = Math.max(0, this.shockTimer - dt);
      this.shockPhase += dt * 78;
      this.shockSparkTimer -= dt;
      if (this.shockSparkTimer <= 0) {
        this.shockSparkTimer = 0.055;
        const pos = worldToScreen(this.wx, this.wy);
        const angle = Math.random() * Math.PI * 2;
        world.spawnDust(
          pos.sx + (Math.random() - 0.5) * 12,
          pos.sy - 10 - Math.random() * 16,
          Math.cos(angle) * 28,
          Math.sin(angle) * 14 - 8,
          Math.random() < 0.45 ? "#ffffff" : "#a8f4ff",
        );
      }
    } else {
      this.shockTimer = 0;
    }

    // 3) Auto-reset defeated dummy
    if (this.hp <= 0 && this.resetTimer > 0) {
      this.resetTimer -= dt;
      if (this.resetTimer <= 0) {
        this.hp = this.maxHp;
        this.trailingHp = this.maxHp;
        this.wobbleVx = 18;
        const pos = worldToScreen(this.wx, this.wy);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          world.spawnDust(
            pos.sx + Math.cos(a) * 6,
            pos.sy - 4,
            Math.cos(a) * 28,
            Math.sin(a) * 14 - 12,
            "#d9b25f",
          );
        }
      }
    }

    // 4) Float & fade damage numbers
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
  }

  renderBody(
    ctx: CanvasRenderingContext2D,
    renderer: StackRenderer,
    stack: LoadedStack,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    const posSx = this.sx;
    const posSy = this.sy;
    const alpha = this.hp <= 0 ? 0.32 : 1;

    renderer.drawProjectedShadow(ctx, stack, {
      x: (posSx - camX) * scale,
      y: (posSy - camY) * scale,
      scale,
      turn: this.turn,
      squash: ISO_SQUASH,
      spacing: 1,
      alpha: this.hp <= 0 ? 0.16 : 0.4,
    });

    const shockShiver = this.shockTimer > 0 ? Math.sin(this.shockPhase) * 1.15 : 0;

    renderer.draw(ctx, stack, {
      x: (posSx - camX) * scale,
      y: (posSy - camY) * scale,
      scale,
      turn: this.turn,
      squash: ISO_SQUASH,
      spacing: 1,
      tiltX: this.wobbleX + shockShiver,
      tiltY: this.wobbleY,
      outline: true,
      alpha,
    });

    if (this.hitFlashTimer > 0) {
      renderer.draw(ctx, stack, {
        x: (posSx - camX) * scale,
        y: (posSy - camY) * scale,
        scale,
        turn: this.turn,
        squash: ISO_SQUASH,
        spacing: 1,
        tiltX: this.wobbleX + shockShiver,
        tiltY: this.wobbleY,
        outline: false,
        tintHex: this.hitFlashColor,
        alpha: 0.72,
      });
    }
  }

  renderOverlay(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    const sx = Math.round((this.sx - camX) * scale);
    const sy = Math.round((this.sy - 39 - camY) * scale);

    // Compact pixel-art HP bar above the Straw Dummy
    const barW = 24 * scale;
    const barH = 3 * scale;
    const bx = Math.round(sx - barW * 0.5);
    const by = sy;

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

    const isBurn = this.burnTimer > 0;
    const isShock = this.shockTimer > 0;

    const hpW = Math.round((this.hp / this.maxHp) * barW);
    if (hpW > 0) {
      ctx.fillStyle = isBurn ? "#ff7b29" : isShock ? "#4cc9ff" : "#e34f44";
      ctx.fillRect(bx, by, hpW, barH);
    }

    // Crisp HP / Status label
    ctx.font = `bold ${Math.max(10, 4 * scale)}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#080a12";
    const label =
      this.hp <= 0
        ? "RESPAWN"
        : isBurn
          ? `${this.hp} BURN`
          : isShock
            ? `${this.hp} SHOCK`
            : `${this.hp}/${this.maxHp}`;
    ctx.fillText(label, sx + 1, by - 3 * scale + 1);
    ctx.fillStyle = isBurn ? "#ffb454" : isShock ? "#8ae8ff" : "#eef2ff";
    ctx.fillText(label, sx, by - 3 * scale);

    // Floating damage numbers
    for (const n of this.numbers) {
      const alpha = Math.max(0, 1 - Math.pow(n.life / n.maxLife, 2));
      const nx = Math.round((n.sx - camX) * scale);
      const ny = Math.round((n.sy - camY) * scale);
      const pxSize = n.heavy ? 6 * scale : 4.5 * scale;
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(pxSize)}px ui-monospace, monospace`;
      ctx.fillStyle = "#080a12";
      ctx.fillText(n.text, nx + 2, ny + 2);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, nx, ny);
    }
    ctx.restore();
  }
}
