import { Lights, P, Particles, Rng, TAU, hex, mix, scale } from "@pixelfx/core/index.js";

export const meta = {
  name: "Crystal spark",
  desc: "Tight crystal-anchored sparkle glint tinted cleanly to the target spell mode's crystal color.",
  size: [48, 48],
  origin: [24, 24],
  duration: 0.42,
  loop: false,
  fps: 30,
  bg: "dark",
  options: { outerHex: "#f85c18", coreHex: "#ffe480", seed: 19 },
};

export function create(o: { outerHex?: string; coreHex?: string; seed: number }) {
  const outer = hex(o.outerHex ?? "#f85c18");
  const core = hex(o.coreHex ?? "#ffe480");
  const deep = scale(outer, 0.65);
  const mid = mix(outer, core, 0.5);

  const R = new Rng(o.seed);
  const ps = new Particles({
    rng: R,
    ground: () => 0,
    sparks: [core, mid, outer, deep],
  });
  const lights = new Lights();

  lights.add(0, 0, 18, outer, 0.78, 0.2);
  lights.add(0, 0, 9, core, 0.72, 0.1);

  const cols = [core, mid, outer];
  for (let i = 0; i < 10; i++) {
    const a = R.range(0, TAU);
    const sp = R.range(14, 38);
    ps.spawn(
      i % 2 === 0 ? P.STAR : P.MOTE,
      R.range(-1.5, 1.5),
      R.range(-1.5, 1.5),
      Math.cos(a) * sp,
      Math.sin(a) * sp * 0.75 - 4,
      R.range(0.18, 0.36),
      R.pick(cols),
      R.range(0.65, 1.05),
    );
  }

  for (let i = 0; i < 5; i++) {
    const a = R.range(0, TAU);
    const sp = R.range(24, 48);
    ps.spawn(
      P.SPARK,
      R.range(-1.0, 1.0),
      R.range(-1.0, 1.0),
      Math.cos(a) * sp,
      Math.sin(a) * sp * 0.7 - 3,
      R.range(0.14, 0.28),
      R.pick([core, mid, outer]),
    );
  }

  let t = 0;
  return {
    update(dt: number) {
      t += dt;
      ps.update(dt);
      lights.update(dt);
    },
    draw(p: {
      dot(x: number, y: number, c: number, a?: number): void;
      circle(x: number, y: number, r: number, c: number, a?: number): void;
      glow(x: number, y: number, r: number, c: number, k: number): void;
    }) {
      const fade = Math.max(0, 1 - t / 0.3);
      if (fade > 0) {
        const twinkle = 0.7 + 0.3 * Math.sin(t * 42);
        const a = fade * twinkle;
        p.circle(0, 0, 1.6 * fade + 0.4, outer, 0.65 * fade);
        p.dot(0, 0, core, a);
        const arm = Math.round(2.5 * twinkle);
        if (arm >= 1) {
          p.dot(-arm, 0, mid, 0.8 * a);
          p.dot(arm, 0, mid, 0.8 * a);
          p.dot(0, -arm, core, 0.85 * a);
          p.dot(0, arm, core, 0.85 * a);
        }
        p.glow(0, 0, 12, outer, 0.45 * fade);
        p.glow(0, 0, 5.5, core, 0.38 * fade);
      }
      ps.draw(p);
      lights.draw(p);
    },
  };
}
