import type { CrystalColor } from "../engine/stackRenderer";

export type SpellId = "none" | "fireball" | "lightning" | "arcana" | "venom" | "wind";
export type SpellKind = "none" | "charge_projectile" | "beam_channel";
export type SpellModeId =
  | "bolt"
  | "molten_lob"
  | "flamethrower"
  | "beam"
  | "sky_strike"
  | "storm_orb"
  | "curve_card"
  | "ricochet_ring"
  | "recall_blade"
  | "acid_flask"
  | "miasma_flask"
  | "venom_pour"
  | "wind_push"
  | "wind_tornado"
  | "wind_pull";
export type HandSide = "left" | "right";
export type ShiftAbilityId = "none" | "blink" | "cloak" | "timeback" | "demon" | "shield" | "heal";

export interface SpellModeDef {
  id: SpellModeId;
  label: string;
  shortLabel: string;
  crystalColor?: CrystalColor;
}

export interface SpellDef {
  id: SpellId;
  kind: SpellKind;
  label: string;
  crystalColor: CrystalColor;
  modes: readonly SpellModeDef[];
  maxCapacity: number;
  minCost: number;
  maxCost: number;
  chargeTime: number;
  drainRate: number;
  tapDuration: number;
  regenRate: number;
  regenDelay: number;
  tapCooldown: number;
  chargedCooldown: number;
  followDuration: number;
}

export interface ShiftAbilityDef {
  id: ShiftAbilityId;
  label: string;
  cooldown: number;
  crystalColor: CrystalColor;
  auraRgb: string;
}

const DORMANT_CRYSTAL: CrystalColor = {
  outer: [58, 66, 92],
  core: [88, 100, 134],
};

export const SPELLS: Record<SpellId, SpellDef> = {
  none: {
    id: "none",
    kind: "none",
    label: "None",
    crystalColor: DORMANT_CRYSTAL,
    modes: [],
    maxCapacity: 100,
    minCost: 0,
    maxCost: 0,
    chargeTime: 0,
    drainRate: 0,
    tapDuration: 0,
    regenRate: 100,
    regenDelay: 0,
    tapCooldown: 0,
    chargedCooldown: 0,
    followDuration: 0,
  },
  fireball: {
    id: "fireball",
    kind: "charge_projectile",
    label: "Fireball",
    crystalColor: {
      outer: [248, 92, 24],
      core: [255, 228, 128],
    },
    modes: [
      { id: "bolt", label: "Fireball", shortLabel: "BOLT" },
      {
        id: "molten_lob",
        label: "Molten Lob",
        shortLabel: "LOB",
        crystalColor: {
          outer: [212, 46, 18],
          core: [255, 194, 72],
        },
      },
      {
        id: "flamethrower",
        label: "Flamethrower",
        shortLabel: "FLAME",
        crystalColor: {
          outer: [255, 132, 24],
          core: [255, 250, 178],
        },
      },
    ],
    maxCapacity: 100,
    minCost: 18,
    maxCost: 100,
    chargeTime: 0.95,
    drainRate: 0,
    tapDuration: 0,
    regenRate: 28,
    regenDelay: 0.45,
    tapCooldown: 0.16,
    chargedCooldown: 0.45,
    followDuration: 0.16,
  },
  lightning: {
    id: "lightning",
    kind: "beam_channel",
    label: "Lightning",
    crystalColor: {
      outer: [76, 124, 255],
      core: [224, 248, 255],
    },
    modes: [
      { id: "beam", label: "Arc Beam", shortLabel: "BEAM" },
      {
        id: "sky_strike",
        label: "Sky Strike",
        shortLabel: "SKY",
        crystalColor: {
          outer: [128, 86, 255],
          core: [232, 246, 255],
        },
      },
      {
        id: "storm_orb",
        label: "Storm Orb",
        shortLabel: "ORB",
        crystalColor: {
          outer: [42, 206, 255],
          core: [236, 255, 255],
        },
      },
    ],
    maxCapacity: 100,
    minCost: 16,
    maxCost: 100,
    chargeTime: 0,
    drainRate: 38,
    tapDuration: 0.16,
    regenRate: 30,
    regenDelay: 0.4,
    tapCooldown: 0.2,
    chargedCooldown: 0.25,
    followDuration: 0.12,
  },
  arcana: {
    id: "arcana",
    kind: "charge_projectile",
    label: "Arcana",
    crystalColor: {
      outer: [168, 56, 255],
      core: [248, 210, 255],
    },
    modes: [
      { id: "curve_card", label: "Curve Card", shortLabel: "CARD" },
      {
        id: "ricochet_ring",
        label: "Ricochet Ring",
        shortLabel: "RING",
        crystalColor: {
          outer: [212, 62, 232],
          core: [255, 224, 255],
        },
      },
      {
        id: "recall_blade",
        label: "Recall Blade",
        shortLabel: "BLADE",
        crystalColor: {
          outer: [148, 44, 255],
          core: [255, 226, 255],
        },
      },
    ],
    maxCapacity: 100,
    minCost: 14,
    maxCost: 42,
    chargeTime: 0.75,
    drainRate: 0,
    tapDuration: 0,
    regenRate: 34,
    regenDelay: 0.35,
    tapCooldown: 0.14,
    chargedCooldown: 0.28,
    followDuration: 0.14,
  },
  venom: {
    id: "venom",
    kind: "charge_projectile",
    label: "Venom",
    crystalColor: {
      outer: [52, 214, 62],
      core: [224, 255, 168],
    },
    modes: [
      { id: "acid_flask", label: "Acid Flask", shortLabel: "FLASK" },
      {
        id: "miasma_flask",
        label: "Miasma Flask",
        shortLabel: "GAS",
        crystalColor: {
          outer: [28, 186, 126],
          core: [198, 255, 228],
        },
      },
      {
        id: "venom_pour",
        label: "Venom Pour",
        shortLabel: "POUR",
        crystalColor: {
          outer: [108, 238, 48],
          core: [240, 255, 198],
        },
      },
    ],
    maxCapacity: 100,
    minCost: 22,
    maxCost: 68,
    chargeTime: 0.78,
    drainRate: 0,
    tapDuration: 0,
    regenRate: 30,
    regenDelay: 0.42,
    tapCooldown: 0.24,
    chargedCooldown: 0.48,
    followDuration: 0.26,
  },
  wind: {
    id: "wind",
    kind: "charge_projectile",
    label: "Wind",
    crystalColor: {
      outer: [72, 226, 214],
      core: [232, 255, 252],
    },
    modes: [
      { id: "wind_push", label: "Gale Push", shortLabel: "GALE" },
      {
        id: "wind_tornado",
        label: "Cyclone",
        shortLabel: "TORNADO",
        crystalColor: {
          outer: [108, 242, 232],
          core: [242, 255, 254],
        },
      },
      {
        id: "wind_pull",
        label: "Gale Pull",
        shortLabel: "PULL",
        crystalColor: {
          outer: [92, 198, 245],
          core: [228, 252, 255],
        },
      },
    ],
    maxCapacity: 100,
    minCost: 22,
    maxCost: 58,
    chargeTime: 0.65,
    drainRate: 0,
    tapDuration: 0,
    regenRate: 34,
    regenDelay: 0.36,
    tapCooldown: 0.24,
    chargedCooldown: 0.44,
    followDuration: 0.2,
  },
};

export const SHIFT_ABILITIES: Record<ShiftAbilityId, ShiftAbilityDef> = {
  none: {
    id: "none",
    label: "None",
    cooldown: 0,
    crystalColor: DORMANT_CRYSTAL,
    auraRgb: "0, 0, 0",
  },
  blink: {
    id: "blink",
    label: "Blink",
    cooldown: 1.4,
    crystalColor: {
      outer: [48, 212, 248],
      core: [215, 254, 255],
    },
    auraRgb: "92, 238, 255",
  },
  cloak: {
    id: "cloak",
    label: "Invis",
    cooldown: 4.0,
    crystalColor: {
      outer: [132, 168, 224],
      core: [228, 244, 255],
    },
    auraRgb: "168, 212, 255",
  },
  timeback: {
    id: "timeback",
    label: "Time",
    cooldown: 5.5,
    crystalColor: {
      outer: [34, 214, 118],
      core: [212, 255, 224],
    },
    auraRgb: "56, 238, 138",
  },
  demon: {
    id: "demon",
    label: "Demon",
    cooldown: 2.2,
    crystalColor: {
      outer: [216, 28, 48],
      core: [255, 198, 120],
    },
    auraRgb: "240, 48, 68",
  },
  shield: {
    id: "shield",
    label: "Shield",
    cooldown: 7.5,
    crystalColor: {
      outer: [244, 188, 38],
      core: [255, 248, 192],
    },
    auraRgb: "255, 208, 64",
  },
  heal: {
    id: "heal",
    label: "Heal",
    cooldown: 10.5,
    crystalColor: {
      outer: [242, 92, 152],
      core: [255, 226, 242],
    },
    auraRgb: "245, 118, 174",
  },
};

export const SPELL_LIST: readonly SpellDef[] = [
  SPELLS.none,
  SPELLS.fireball,
  SPELLS.lightning,
  SPELLS.arcana,
  SPELLS.venom,
  SPELLS.wind,
];
export const SHIFT_ABILITY_LIST: readonly ShiftAbilityDef[] = [
  SHIFT_ABILITIES.none,
  SHIFT_ABILITIES.blink,
  SHIFT_ABILITIES.cloak,
  SHIFT_ABILITIES.timeback,
  SHIFT_ABILITIES.demon,
  SHIFT_ABILITIES.shield,
  SHIFT_ABILITIES.heal,
];
