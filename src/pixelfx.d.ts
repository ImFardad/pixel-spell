declare module "@pixelfx/core/index.js" {
  export interface PixelFxFrame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    color: Uint32Array;
    light: Uint32Array;
    dirtyX0: number;
    dirtyY0: number;
    dirtyX1: number;
    dirtyY1: number;
  }

  export interface PixelFxInstance {
    meta: {
      name?: string;
      size?: [number, number];
      origin?: [number, number];
      duration?: number;
      loop?: boolean;
    };
    options: Record<string, unknown>;
    readonly t: number;
    update(dt: number): void;
    draw(frame: PixelFxFrame, layer?: "back" | "front"): void;
    stop(): void;
    done(): boolean;
  }

  export const PAL: Record<string, readonly string[]>;
  export const TAU: number;
  export const WHITE: number;
  export const P: {
    STAR: number;
    MOTE: number;
    SPARK: number;
    STREAK: number;
    EMBER: number;
    FIRE: number;
    SMOKE: number;
    DUST: number;
    BRAND: number;
    GRIT: number;
  };
  export const PF: {
    SMOKES: number;
    BIG: number;
  };
  export const B: {
    SHARD: number;
    CHUNK: number;
    DRIP: number;
  };
  export class Rng {
    constructor(seed?: number);
    range(a: number, b: number): number;
    int(a: number, b: number): number;
    pick<T>(list: readonly T[]): T;
    chance(p: number): boolean;
    sign(): number;
  }
  export class Particles {
    constructor(opts: {
      rng: Rng;
      ground?: () => number;
      sparks?: readonly number[];
      onLand?: (x: number, y: number) => void;
    });
    spawn(
      type: number,
      x: number,
      y: number,
      vx: number,
      vy: number,
      life: number,
      color?: number,
      size?: number,
      delay?: number,
      flags?: number,
    ): void;
    update(dt: number): void;
    draw(p: unknown, layer?: "back" | "front"): void;
  }
  export class Bits {
    list: Array<{
      x: number;
      y: number;
      rest: boolean;
      dusted?: boolean;
      [key: string]: unknown;
    }>;
    constructor(opts?: { ground?: (x: number) => number });
    add(b: Record<string, unknown>): void;
    update(dt: number): void;
    draw(p: unknown): void;
  }
  export class Lights {
    constructor();
    add(x: number, y: number, radius: number, color: number, intensity: number, life: number): void;
    update(dt: number): void;
    draw(p: unknown): void;
  }
  export function band(
    p: unknown,
    cx: number,
    cy: number,
    r: number,
    sy: number,
    th: number,
    k: number,
    ramp: readonly (number | string)[],
    keep?: (g: number) => boolean,
    hot?: boolean,
  ): void;
  export function rgb(r: number, g: number, b: number): number;
  export function mix(a: number, b: number, t: number): number;
  export function scale(c: number, k: number): number;
  export function hex(h: string | number): number;
  export function rng(...seeds: number[]): Rng;
  export function fit(palette: readonly (string | number)[], n: number): number[];
  export function cycle(
    t: number,
    d: number,
    count: number,
    seed: number,
    life: number | ((rng: { range(a: number, b: number): number }) => number),
    fn: (
      age: number,
      life: number,
      rng: {
        range(a: number, b: number): number;
        pick<T>(list: readonly T[]): T;
        chance(p: number): boolean;
      },
    ) => void,
  ): void;
  export function smooth(a: number, b: number, x: number): number;
  export const ease: {
    outQuad(t: number): number;
    outCubic(t: number): number;
  };
  export function sparkle(
    p: unknown,
    x: number,
    y: number,
    r: number,
    c: number,
    glowColor?: number,
    glowK?: number,
  ): void;
  export function createFrame(w: number, h: number, ox?: number, oy?: number): PixelFxFrame;
  export function clearFrame(f: PixelFxFrame): PixelFxFrame;
  export function createFx(mod: unknown, options?: Record<string, unknown>): PixelFxInstance;
  export function composite(
    frame: PixelFxFrame,
    out: Uint8ClampedArray,
    bg?: number | Uint32Array | null,
    lightK?: number,
  ): Uint8ClampedArray;
  export function compositeRect(
    frame: PixelFxFrame,
    out32: Uint32Array,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    lightK?: number,
  ): void;
}

declare module "@pixelfx/fx/arcane/_lib.js" {
  export function floorRing(
    p: unknown,
    cx: number,
    cy: number,
    r: number,
    sy: number,
    c: number | ((g: number) => number),
    a?: number | ((g: number) => number),
    keep?: ((g: number) => boolean) | null,
  ): void;
  export function glyph(
    p: unknown,
    index: number,
    x: number,
    y: number,
    c: number,
    a?: number,
    glowColor?: number,
  ): void;
  export function mote(
    p: unknown,
    x: number,
    y: number,
    vx: number,
    vy: number,
    c: number,
    size?: number,
    k?: number,
    glow?: number,
  ): void;
}

declare module "@pixelfx/fx/arcane/mana-burst.js" {
  export const meta: Record<string, unknown>;
  export function create(o: Record<string, unknown>): unknown;
}

declare module "@pixelfx/fx/arcane/rune-circle.js" {
  export const meta: Record<string, unknown>;
  export function drawBack(p: unknown, t: number, o: Record<string, unknown>): void;
  export function draw(p: unknown, t: number, o: Record<string, unknown>): void;
}

declare module "@pixelfx/fx/fire/fireball.js" {
  export const meta: Record<string, unknown>;
  export function draw(p: unknown, t: number, o: Record<string, unknown>): void;
}

declare module "@pixelfx/fx/lightning/_lib.js" {
  import type { Rng } from "@pixelfx/core/index.js";
  export const VOLT: readonly string[];
  export const PLASMA: readonly string[];
  export function zigzag(
    r: Rng,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    jag?: number,
    forks?: number,
    w?: number,
    depth?: number,
  ): { paths: Array<{ pts: Array<[number, number]>; w: number }> };
  export function stroke(
    p: unknown,
    b: { paths: Array<{ pts: Array<[number, number]>; w: number }> },
    k: number,
    C: readonly number[],
    s?: number,
    o?: Record<string, unknown>,
  ): void;
}
