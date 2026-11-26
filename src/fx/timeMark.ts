import { Rng, TAU, WHITE, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Time Mark",
  desc: "Emerald 2:1 isometric temporal clock seal with deploy animation and counter-clockwise spinning hands.",
  size: [84, 60],
  origin: [42, 34],
  duration: 999,
  loop: true,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#093b22", "#147544", "#22b866", "#3ce88a", "#8cffbf", "#c9ffe0", "#ffffff", "#ffffff"],
    deployDur: 0.45,
    seed: 223,
  },
};

interface TimeMote {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  bright: boolean;
}

export function create(o: {
  palette?: readonly (string | number)[];
  deployDur?: number;
  seed: number;
}) {
  const R = new Rng(o.seed);
  const DeployDur = Math.max(0.2, o.deployDur ?? 0.45);

  const COL_DARK = hex("#0f6b3a");
  const COL_EMERALD = hex("#22d476");
  const COL_MINT = hex("#8effc1");

  const motes: TimeMote[] = [];
  let age = 0;
  let flashDone = false;
  let moteAcc = 0;

  const drawIsoRing = (
    p: { line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void },
    rx: number,
    col: number,
    alpha: number,
    segs = 28,
  ): void => {
    if (rx < 1 || alpha <= 0.02) return;
    const ry = rx * ISO_SQUASH;
    let px0 = rx;
    let py0 = 0;
    for (let i = 1; i <= segs; i++) {
      const a = (i / segs) * TAU;
      const px1 = Math.cos(a) * rx;
      const py1 = Math.sin(a) * ry;
      p.line(px0, py0, px1, py1, col, alpha);
      px0 = px1;
      py0 = py1;
    }
  };

  return {
    update(dt: number) {
      age += dt;
      if (age >= DeployDur && !flashDone) {
        flashDone = true;
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * TAU + R.range(-0.15, 0.15);
          const dist = R.range(6, 16);
          motes.push({
            x: Math.cos(a) * dist,
            y: Math.sin(a) * dist * ISO_SQUASH,
            vy: -R.range(22, 42),
            life: 0,
            maxLife: R.range(0.25, 0.45),
            bright: k % 2 === 0,
          });
        }
      }

      moteAcc += dt * (age < DeployDur ? 22 : 14);
      while (moteAcc >= 1) {
        moteAcc -= 1;
        const a = R.range(0, TAU);
        const dist = R.range(4, 15.5);
        motes.push({
          x: Math.cos(a) * dist,
          y: Math.sin(a) * dist * ISO_SQUASH,
          vy: -R.range(12, 26),
          life: 0,
          maxLife: R.range(0.32, 0.6),
          bright: R.chance(0.35),
        });
      }

      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          motes.splice(i, 1);
          continue;
        }
        m.y += m.vy * dt;
      }
    },
    draw(p: {
      ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a?: number): void;
      line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
      dot(x: number, y: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const outerR = 16;
      const innerR = 10;

      if (age < DeployDur) {
        const u = age / DeployDur;
        const easeOut = 1 - Math.pow(1 - u, 2.5);

        // Rapidly expanding ground lockwave
        const waveR = outerR * (0.25 + easeOut * 1.15);
        drawIsoRing(p, waveR, u > 0.72 ? WHITE : COL_MINT, (1 - u * 0.45) * 0.85, 24);
        drawIsoRing(p, outerR * easeOut, COL_EMERALD, 0.85 * easeOut, 28);

        // 12 clock ticks snapping sequentially onto the dial
        const shownTicks = Math.floor(u * 12.99);
        for (let i = 0; i < shownTicks; i++) {
          const a = (i / 12) * TAU - Math.PI * 0.5;
          const isNew = i === shownTicks - 1;
          p.line(
            Math.cos(a) * (outerR - 2.6),
            Math.sin(a) * (outerR - 2.6) * ISO_SQUASH,
            Math.cos(a) * (outerR + 0.6),
            Math.sin(a) * (outerR + 0.6) * ISO_SQUASH,
            isNew ? WHITE : COL_MINT,
            0.95,
          );
        }

        // Fast counter-clockwise spinning temporal hands locking in
        const minA = -age * 16 - Math.PI * 0.5;
        const hrA = -age * 7 - Math.PI * 0.5;
        p.line(0, 0, Math.cos(hrA) * 6.5 * easeOut, Math.sin(hrA) * 6.5 * easeOut * ISO_SQUASH, COL_MINT, 0.9);
        p.line(0, 0, Math.cos(minA) * 10.5 * easeOut, Math.sin(minA) * 10.5 * easeOut * ISO_SQUASH, WHITE, 0.95);
        p.dot(0, 0, WHITE, 1);

        for (const m of motes) {
          const mf = 1 - m.life / m.maxLife;
          p.dot(m.x, m.y, m.bright ? WHITE : COL_MINT, mf * 0.9);
        }
        p.glow(0, 0, 22, COL_EMERALD, 0.25 + 0.4 * u);
        return;
      }

      // Post-deploy crisp flash settling smoothly into idle active clock seal
      const postAge = age - DeployDur;
      const flash = postAge < 0.18 ? 1 - postAge / 0.18 : 0;
      const pulse = 0.82 + 0.18 * Math.sin(postAge * 6.2);

      if (flash > 0.02) {
        drawIsoRing(p, outerR * (1 + (1 - flash) * 0.65), WHITE, flash * 0.9, 28);
      }

      p.ellipse(0, 0, outerR * 0.92, outerR * 0.92 * ISO_SQUASH, COL_DARK, 0.2 * pulse);
      drawIsoRing(p, outerR, flash > 0.3 ? WHITE : COL_EMERALD, 0.92 * pulse, 28);
      drawIsoRing(p, innerR, COL_DARK, 0.72 * pulse, 20);

      // 12 dial ticks with quarter cardinal emphasis
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI * 0.5;
        const rIn = i % 3 === 0 ? outerR - 3.2 : outerR - 1.9;
        p.line(
          Math.cos(a) * rIn,
          Math.sin(a) * rIn * ISO_SQUASH,
          Math.cos(a) * outerR,
          Math.sin(a) * outerR * ISO_SQUASH,
          i % 3 === 0 ? WHITE : COL_MINT,
          0.9 * pulse,
        );
      }

      // Counter-clockwise rotating clock hands (time-rewind motif)
      const minA = -postAge * 3.6 - Math.PI * 0.5;
      const hrA = -postAge * 1.15 - Math.PI * 0.5;
      p.line(0, 0, Math.cos(hrA) * 6.5, Math.sin(hrA) * 6.5 * ISO_SQUASH, COL_MINT, 0.92);
      p.line(0, 0, Math.cos(minA) * 11, Math.sin(minA) * 11 * ISO_SQUASH, WHITE, 0.98);
      p.dot(0, 0, WHITE, 1);

      for (const m of motes) {
        const mf = 1 - m.life / m.maxLife;
        p.dot(m.x, m.y, m.bright ? WHITE : COL_MINT, mf * 0.85);
      }

      p.glow(0, 0, 24, COL_EMERALD, 0.34 * pulse + flash * 0.35);
      if (flash > 0.05) {
        p.glow(0, 0, 14, WHITE, flash * 0.45);
      }
    },
  };
}
