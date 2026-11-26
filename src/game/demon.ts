import type { StrawDummy } from "./dummy";
import type { StoneWall } from "./wall";
import { ISO_SQUASH, screenToWorld, worldToScreen, type IsoWorld } from "./world";

/**
 * Compact crimson pixel-art imp summoned by the Demon Summon chest ability.
 * Follows within a leash radius of the wizard and rushes/slashes enemies within aggro range.
 */
export class MiniDemon {
  wx: number;
  wy: number;
  vx = 0;
  vy = 0;
  readonly slotIndex: number;
  readonly radius = 0.24;
  readonly maxLife = 25;
  life = 0;
  spawnAge = 0;
  facingX: 1 | -1 = 1;
  walkPhase = 0;
  attackCooldown = 0;
  attackAnimTimer = 0;
  lungeX = 0;
  lungeY = 0;
  private sparkAcc = 0;

  constructor(wx: number, wy: number, slotIndex: number) {
    this.wx = wx;
    this.wy = wy;
    this.slotIndex = slotIndex;
  }

  get sx(): number {
    return worldToScreen(this.wx, this.wy).sx;
  }

  get sy(): number {
    return worldToScreen(this.wx, this.wy).sy;
  }

  get isAlive(): boolean {
    return this.life < this.maxLife;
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
    dummies: readonly StrawDummy[],
    walls: readonly StoneWall[],
    siblings: readonly MiniDemon[],
    world: IsoWorld,
  ): void {
    this.life += dt;
    this.spawnAge += dt;
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);

    // Ambient rising crimson summon sparks around the imp
    this.sparkAcc += dt * 9;
    const impScreen = worldToScreen(this.wx, this.wy);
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
    let target: StrawDummy | null = null;
    let bestDist = Infinity;
    for (const d of dummies) {
      if (!d.isAlive) continue;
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

    if (target) {
      const tPos = worldToScreen(target.wx, target.wy);
      const dxF = tPos.sx - myPos.sx;
      const dyF = (tPos.sy - myPos.sy) / ISO_SQUASH;
      const distF = Math.hypot(dxF, dyF) || 1;
      const ux = dxF / distF;
      const uy = dyF / distF;
      if (Math.abs(ux) > 0.12) this.facingX = ux >= 0 ? 1 : -1;

      if (bestDist <= target.radius + 0.58) {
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
    const steer = 1 - Math.exp(-10 * dt);
    this.vx += (desiredVx - this.vx) * steer;
    this.vy += (desiredVy - this.vy) * steer;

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
}
