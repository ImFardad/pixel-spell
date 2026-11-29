import { PAL, Rng, TAU, fit, hex } from "@pixelfx/core/index.js";
import { ISO_SQUASH } from "../game/world";

export const meta = {
  name: "Wind Tornado",
  desc: "Swirling pixel-art funnel cyclone that pulls targets and smoke inside and tints emerald when infused with Miasma gas.",
  size: [108, 108],
  origin: [54, 82],
  duration: 1.0,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.fire,
    hasGas: false,
    hasSmoke: false,
    lifeFrac: 0,
    seed: 211,
  },
};

interface DebrisMote {
  phase: number;
  heightFrac: number;
  orbitMul: number;
  speed: number;
}

export function create(o: {
  palette: readonly (string | number)[];
  hasGas?: boolean;
  hasSmoke?: boolean;
  lifeFrac?: number;
  seed: number;
}) {
  fit(o.palette, 8);
  const R = new Rng(o.seed);

  const WIND_WHITE = hex("#e8fcfb");
  const WIND_BRIGHT = hex("#9cf2ea");
  const WIND_MID = hex("#52cfc8");
  const WIND_DEEP = hex("#22878c");

  const GAS_CORE = hex("#d4ffea");
  const GAS_BRIGHT = hex("#4ef29c");
  const GAS_MID = hex("#1ea866");
  const GAS_DARK = hex("#0d4a34");

  const SMOKE_LIGHT = hex("#8a95a5");
  const SMOKE_DARK = hex("#3e4652");

  const motes: DebrisMote[] = [];
  for (let i = 0; i < 16; i++) {
    motes.push({
      phase: R.range(0, TAU),
      heightFrac: R.range(0.08, 0.96),
      orbitMul: R.range(0.75, 1.25),
      speed: R.range(7.5, 13.5),
    });
  }

  let t = 0;
  return {
    update(dt: number) {
      t += dt;
    },
    draw(
      p: {
        line(x0: number, y0: number, x1: number, y1: number, c: number, a?: number): void;
        circle(cx: number, cy: number, r: number, c: number, a?: number): void;
        dot(x: number, y: number, c: number, a?: number): void;
        glow(x: number, y: number, r: number, c: number, k: number): void;
      },
      _t?: number,
      opts?: { hasGas?: boolean; hasSmoke?: boolean; lifeFrac?: number },
    ) {
      const hasGas = Boolean(opts?.hasGas ?? o.hasGas);
      const hasSmoke = Boolean(opts?.hasSmoke ?? o.hasSmoke);
      const lifeFrac = Math.max(0, Math.min(1, opts?.lifeFrac ?? o.lifeFrac ?? 0));

      const spawnScale = Math.min(1, t / 0.25);
      const fadeScale = lifeFrac > 0.8 ? Math.max(0, (1 - lifeFrac) / 0.2) : 1;
      const scale = spawnScale * (0.4 + 0.6 * fadeScale);
      const alphaMul = fadeScale;
      if (alphaMul <= 0.02) return;

      const wobbleX = Math.sin(t * 5.2) * 1.8;

      // 1) Multi-tiered spinning funnel rings from floor (z=2) to top (z=48)
      const tiers = 11;
      for (let i = 0; i < tiers; i++) {
        const hFrac = i / (tiers - 1);
        const z = (2 + hFrac * 46) * scale;
        const baseR = (4.5 + Math.pow(hFrac, 1.25) * 19.5) * scale;
        const swayX = wobbleX * hFrac + Math.sin(t * 8.5 - hFrac * 4.2) * (1.2 + hFrac * 2.2);
        const spin = t * (10.5 - hFrac * 2.5) + i * 0.9;

        // Draw 2 sweeping crescent arcs per tier
        for (let arc = 0; arc < 2; arc++) {
          const aStart = spin + arc * Math.PI;
          const arcLen = Math.PI * (0.72 + (i % 2) * 0.22);
          const segs = 4;
          for (let s = 0; s < segs; s++) {
            const a0 = aStart + (s / segs) * arcLen;
            const a1 = aStart + ((s + 1) / segs) * arcLen;
            const x0 = swayX + Math.cos(a0) * baseR;
            const y0 = Math.sin(a0) * baseR * ISO_SQUASH - z;
            const x1 = swayX + Math.cos(a1) * baseR;
            const y1 = Math.sin(a1) * baseR * ISO_SQUASH - z;

            let col = i % 3 === 0 ? WIND_WHITE : i % 2 === 0 ? WIND_BRIGHT : WIND_MID;
            if (hasGas) {
              col = (i + arc) % 3 === 0 ? GAS_CORE : (i + arc) % 2 === 0 ? GAS_BRIGHT : GAS_MID;
            } else if (hasSmoke && (i + arc) % 3 === 1) {
              col = i > 5 ? SMOKE_LIGHT : SMOKE_DARK;
            }
            const a = ((hasGas ? 0.52 : 0.34) + 0.22 * Math.sin(a0)) * alphaMul;
            p.line(x0, y0, x1, y1, col, Math.max(0.14, a));
          }
        }

        // Soft swirling mist puffs inside gas/smoke-infused funnel
        if (hasGas) {
          for (let gp = 0; gp < 2; gp++) {
            const ga = spin * 0.85 + gp * Math.PI + i * 0.5;
            const px = swayX + Math.cos(ga) * baseR * 0.58;
            const py = Math.sin(ga) * baseR * 0.58 * ISO_SQUASH - z;
            p.circle(
              px,
              py,
              (3.4 + hFrac * 3.8) * scale,
              gp === 0 && i % 2 === 0 ? GAS_MID : GAS_DARK,
              0.46 * alphaMul,
            );
          }
        } else if (hasSmoke && i % 2 === 1) {
          const px = swayX + Math.cos(spin * 0.8) * baseR * 0.65;
          const py = Math.sin(spin * 0.8) * baseR * 0.65 * ISO_SQUASH - z;
          p.circle(px, py, (2.8 + hFrac * 3.2) * scale, SMOKE_DARK, 0.28 * alphaMul);
        }
      }

      // 2) Spiraling air/gas motes inside the funnel
      for (const m of motes) {
        const hf = (m.heightFrac + t * 0.38) % 1;
        const z = (3 + hf * 46) * scale;
        const r = (4 + Math.pow(hf, 1.2) * 19) * m.orbitMul * scale;
        const ang = m.phase + t * m.speed;
        const mx = wobbleX * hf + Math.cos(ang) * r;
        const my = Math.sin(ang) * r * ISO_SQUASH - z;
        const dotCol = hasGas ? GAS_CORE : WIND_WHITE;
        p.dot(Math.round(mx), Math.round(my), dotCol, (hasGas ? 0.94 : 0.72) * alphaMul);
      }

      p.glow(
        0,
        -12 * scale,
        (hasGas ? 29 : 24) * scale,
        hasGas ? GAS_BRIGHT : WIND_DEEP,
        (hasGas ? 0.52 : 0.2) * alphaMul,
      );
    },
  };
}
