import "./style.css";
import {
  HAT_COLORS,
  StackRenderer,
  cloneLoadedStack,
  loadStack,
  recolorStackCrystals,
  recolorStackHat,
  type LoadedStack,
} from "./engine/stackRenderer";
import { VfxManager } from "./engine/vfx";
import { ProjectileManager } from "./game/projectiles";
import { StrawDummy, type DamageableTarget } from "./game/dummy";
import { LanClient, type NetPlayerSnapshot } from "./game/net";
import { SmokeManager, type SmokeInteractor } from "./game/smoke";
import { StoneWall } from "./game/wall";
import {
  SHIFT_ABILITIES,
  SHIFT_ABILITY_LIST,
  SPELLS,
  SPELL_LIST,
  type HandSide,
} from "./game/spells";
import { ISO_SQUASH, IsoWorld } from "./game/world";
import { Wizard, type CastStacks, type InputState } from "./game/wizard";

const SCALE = 3;

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("2D canvas context unavailable");
  const ctx: CanvasRenderingContext2D = maybeCtx;

  const turntableEl = document.getElementById("turntable-state")!;
  const netBadgeEl = document.getElementById("net-badge");
  const shiftHudEl = document.getElementById("shift-hud")!;
  const shiftLabelEl = document.getElementById("shift-label")!;
  const blinkStatusEl = document.getElementById("blink-status")!;
  const blinkFillEl = document.getElementById("blink-fill") as HTMLDivElement;

  const capRowLeft = document.getElementById("cap-row-left")!;
  const capFillLeft = document.getElementById("cap-fill-left") as HTMLDivElement;
  const capStatusLeft = document.getElementById("cap-status-left")!;
  const modeLeftEl = document.getElementById("mode-left") as HTMLButtonElement;

  const capRowRight = document.getElementById("cap-row-right")!;
  const capFillRight = document.getElementById("cap-fill-right") as HTMLDivElement;
  const capStatusRight = document.getElementById("cap-status-right")!;
  const modeRightEl = document.getElementById("mode-right") as HTMLButtonElement;

  const loadAnimSet = async (prefix: string): Promise<LoadedStack[]> => {
    const [f0, f1, f3] = await Promise.all(
      ["f0", "f1", "f3"].map((f) =>
        loadStack(
          `/assets/slices/${prefix}_${f}.png`,
          36,
          `/assets/slices/${prefix}_${f}_emissive.png`,
        ),
      ),
    );
    return [f0, f1, f0, f3];
  };

  const [
    golemFrames,
    castLeft,
    castRight,
    castBoth,
    skyLeft,
    skyRight,
    skyBoth,
    lobLeft,
    lobRight,
    lobBoth,
    dummyStack,
  ] = await Promise.all([
    loadAnimSet("golem_wizard"),
    loadAnimSet("golem_wizard_cast_left"),
    loadAnimSet("golem_wizard_cast_right"),
    loadAnimSet("golem_wizard_cast_both"),
    loadAnimSet("golem_wizard_sky_left"),
    loadAnimSet("golem_wizard_sky_right"),
    loadAnimSet("golem_wizard_sky_both"),
    loadAnimSet("golem_wizard_lob_left"),
    loadAnimSet("golem_wizard_lob_right"),
    loadAnimSet("golem_wizard_lob_both"),
    loadStack("/assets/slices/straw_dummy.png", 34),
  ]);

  interface PlayerVisualRig {
    frames: LoadedStack[];
    castStacks: CastStacks;
    uniqueStacks: LoadedStack[];
  }

  const cloneAnimSet = (src: LoadedStack[]): LoadedStack[] => {
    const c0 = cloneLoadedStack(src[0]);
    const c1 = cloneLoadedStack(src[1]);
    const c3 = cloneLoadedStack(src[3]);
    return [c0, c1, c0, c3];
  };

  const createPlayerVisualRig = (): PlayerVisualRig => {
    const frames = cloneAnimSet(golemFrames);
    const left = cloneAnimSet(castLeft);
    const right = cloneAnimSet(castRight);
    const both = cloneAnimSet(castBoth);
    const sLeft = cloneAnimSet(skyLeft);
    const sRight = cloneAnimSet(skyRight);
    const sBoth = cloneAnimSet(skyBoth);
    const lLeft = cloneAnimSet(lobLeft);
    const lRight = cloneAnimSet(lobRight);
    const lBoth = cloneAnimSet(lobBoth);
    return {
      frames,
      castStacks: {
        left,
        right,
        both,
        skyLeft: sLeft,
        skyRight: sRight,
        skyBoth: sBoth,
        lobLeft: lLeft,
        lobRight: lRight,
        lobBoth: lBoth,
      },
      uniqueStacks: Array.from(
        new Set([
          ...frames,
          ...left,
          ...right,
          ...both,
          ...sLeft,
          ...sRight,
          ...sBoth,
          ...lLeft,
          ...lRight,
          ...lBoth,
        ]),
      ),
    };
  };

  const syncWizardCrystals = (targetWizard: Wizard, rig: PlayerVisualRig): void => {
    const leftCol = targetWizard.getHandCrystalColor("left");
    const rightCol = targetWizard.getHandCrystalColor("right");
    const chestCol = SHIFT_ABILITIES[targetWizard.getShiftAbility()].crystalColor;
    for (const stack of rig.uniqueStacks) {
      recolorStackCrystals(stack, leftCol, rightCol, chestCol);
    }
  };

  const syncWizardHat = (targetWizard: Wizard, rig: PlayerVisualRig): void => {
    const rgb = HAT_COLORS[Math.abs(targetWizard.hatColorIndex) % HAT_COLORS.length];
    for (const stack of rig.uniqueStacks) {
      recolorStackHat(stack, rgb);
    }
  };

  const localRig = createPlayerVisualRig();
  const renderer = new StackRenderer();
  const vfx = new VfxManager();
  const projectiles = new ProjectileManager();
  const smoke = new SmokeManager();
  const world = new IsoWorld();
  const wizard = new Wizard(0, 0, "local", false, "P1");
  const dummies = [
    new StrawDummy(5.5, -2.0),
    new StrawDummy(-5.5, 2.0),
    new StrawDummy(0.5, -6.0),
  ];
  const walls = [
    new StoneWall(2, 2, -4, -2),
    new StoneWall(-3, -3, 1, 3),
    new StoneWall(-5, -3, -5, -5),
    new StoneWall(3, 5, 4, 4),
    new StoneWall(-1, 0, 6, 6),
  ];

  const syncAllCrystalColors = (): void => {
    syncWizardCrystals(wizard, localRig);
  };
  syncAllCrystalColors();
  syncWizardHat(wizard, localRig);
  wizard.setCrystalAnchors(
    localRig.frames[0].crystalAnchors,
    localRig.castStacks.left[0].crystalAnchors,
    localRig.castStacks.right[0].crystalAnchors,
    localRig.castStacks.both[0].crystalAnchors,
    localRig.castStacks.skyLeft[0].crystalAnchors,
    localRig.castStacks.skyRight[0].crystalAnchors,
    localRig.castStacks.skyBoth[0].crystalAnchors,
    localRig.castStacks.lobLeft[0].crystalAnchors,
    localRig.castStacks.lobRight[0].crystalAnchors,
    localRig.castStacks.lobBoth[0].crystalAnchors,
  );

  interface RemotePlayerEntry {
    wizard: Wizard;
    rig: PlayerVisualRig;
    snapshot: NetPlayerSnapshot;
    loadoutKey: string;
  }

  const getSnapshotLoadoutKey = (snap: NetPlayerSnapshot): string =>
    `${snap.left.spell}:${snap.left.mode}|${snap.right.spell}:${snap.right.mode}|${snap.shiftAbility}`;

  const remotePlayers = new Map<string, RemotePlayerEntry>();

  const upsertRemotePlayer = (snap: NetPlayerSnapshot): RemotePlayerEntry => {
    const existing = remotePlayers.get(snap.id);
    if (existing) {
      existing.snapshot = snap;
      existing.wizard.pushRemoteSnapshot(snap, performance.now());
      const nextHat = snap.hatColorIndex ?? existing.wizard.hatColorIndex;
      if (existing.wizard.hatColorIndex !== nextHat) {
        existing.wizard.hatColorIndex = nextHat;
        syncWizardHat(existing.wizard, existing.rig);
      }
      const nextKey = getSnapshotLoadoutKey(snap);
      if (nextKey !== existing.loadoutKey) {
        existing.wizard.setLoadoutFromNet(
          snap.left.spell,
          snap.left.mode,
          snap.right.spell,
          snap.right.mode,
          snap.shiftAbility,
          vfx,
        );
        syncWizardCrystals(existing.wizard, existing.rig);
        existing.loadoutKey = nextKey;
      }
      return existing;
    }

    const remoteWiz = new Wizard(snap.wx, snap.wy, snap.id, true, snap.label);
    remoteWiz.hatColorIndex = snap.hatColorIndex ?? Math.floor(Math.random() * HAT_COLORS.length);
    remoteWiz.pushRemoteSnapshot(snap, performance.now());
    const rig = createPlayerVisualRig();
    syncWizardCrystals(remoteWiz, rig);
    syncWizardHat(remoteWiz, rig);
    remoteWiz.setCrystalAnchors(
      rig.frames[0].crystalAnchors,
      rig.castStacks.left[0].crystalAnchors,
      rig.castStacks.right[0].crystalAnchors,
      rig.castStacks.both[0].crystalAnchors,
      rig.castStacks.skyLeft[0].crystalAnchors,
      rig.castStacks.skyRight[0].crystalAnchors,
      rig.castStacks.skyBoth[0].crystalAnchors,
      rig.castStacks.lobLeft[0].crystalAnchors,
      rig.castStacks.lobRight[0].crystalAnchors,
      rig.castStacks.lobBoth[0].crystalAnchors,
    );
    remoteWiz.setLoadoutFromNet(
      snap.left.spell,
      snap.left.mode,
      snap.right.spell,
      snap.right.mode,
      snap.shiftAbility,
      vfx,
    );
    syncWizardCrystals(remoteWiz, rig);
    const entry: RemotePlayerEntry = {
      wizard: remoteWiz,
      rig,
      snapshot: snap,
      loadoutKey: getSnapshotLoadoutKey(snap),
    };
    remotePlayers.set(snap.id, entry);
    return entry;
  };

  // Ambient arcane rune circle centered at isometric (0, 0)
  vfx.spawnRuneCircle(0, 0);

  // Build interactive Loadout Menu (Left Hand, Right Hand, Shift Ability)
  const pillGroups = document.querySelectorAll<HTMLElement>(".pill-group[data-hand]");
  const shiftGroup = document.querySelector<HTMLElement>(".pill-group[data-shift]");

  const renderLoadoutMenu = (): void => {
    pillGroups.forEach((group) => {
      const side = group.dataset.hand as HandSide;
      const activeSpell = wizard.getHandSpell(side);
      group.innerHTML = "";
      for (const spell of SPELL_LIST) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `spell-pill${activeSpell === spell.id ? " active" : ""}`;
        btn.dataset.spell = spell.id;
        btn.textContent = spell.label;
        btn.addEventListener("click", () => {
          wizard.setHandSpell(side, spell.id, vfx);
          syncAllCrystalColors();
          renderLoadoutMenu();
        });
        group.appendChild(btn);
      }
    });

    if (shiftGroup) {
      const activeShift = wizard.getShiftAbility();
      shiftGroup.innerHTML = "";
      for (const ability of SHIFT_ABILITY_LIST) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `spell-pill${activeShift === ability.id ? " active" : ""}`;
        btn.dataset.shift = ability.id;
        btn.textContent = ability.label;
        btn.addEventListener("click", () => {
          wizard.setShiftAbility(ability.id, vfx);
          syncAllCrystalColors();
          renderLoadoutMenu();
        });
        shiftGroup.appendChild(btn);
      }
    }
  };
  renderLoadoutMenu();

  const handleCycleMode = (side: HandSide): void => {
    const modes = SPELLS[wizard.getHandSpell(side)].modes;
    if (modes.length <= 1) return;
    wizard.cycleHandMode(side, vfx);
    syncAllCrystalColors();
    renderLoadoutMenu();
  };

  modeLeftEl.addEventListener("click", () => handleCycleMode("left"));
  modeRightEl.addEventListener("click", () => handleCycleMode("right"));

  const input: InputState = {
    up: false,
    down: false,
    left: false,
    right: false,
    shiftPressed: false,
    leftFireHeld: false,
    rightFireHeld: false,
    leftFireTapped: false,
    rightFireTapped: false,
    mouseScreenX: window.innerWidth / 2,
    mouseScreenY: window.innerHeight / 2 + 80,
    hasMouseMoved: false,
  };

  let eHeld = false;
  let camX = wizard.sx - window.innerWidth / (2 * SCALE);
  let camY = wizard.sy - window.innerHeight / (2 * SCALE);
  let shakeMag = 0;
  let hitFreezeTimer = 0;
  let blastFlashAlpha = 0;

  const lanClient = new LanClient(
    () =>
      wizard.getNetSnapshot(
        input.hasMouseMoved,
        camX + input.mouseScreenX / SCALE,
        camY + input.mouseScreenY / SCALE,
      ),
    {
      onWelcome(selfId, selfLabel, spawnWx, spawnWy, hatColorIndex, players) {
        wizard.playerId = selfId;
        wizard.label = selfLabel;
        wizard.hatColorIndex = hatColorIndex;
        syncWizardHat(wizard, localRig);
        wizard.wx = spawnWx;
        wizard.wy = spawnWy;
        camX = wizard.sx - window.innerWidth / (2 * SCALE);
        camY = wizard.sy - window.innerHeight / (2 * SCALE);
        for (const [id, entry] of remotePlayers) {
          if (!players.some((p) => p.id === id)) {
            projectiles.cleanupOwner(id, vfx);
            entry.wizard.destroyRemote(vfx);
            remotePlayers.delete(id);
          }
        }
        for (const p of players) {
          upsertRemotePlayer(p);
        }
        lanClient.setPlayerCount(1 + remotePlayers.size);
      },
      onPlayerJoined(player) {
        upsertRemotePlayer(player);
        lanClient.setPlayerCount(1 + remotePlayers.size);
      },
      onPlayerLeft(playerId) {
        const entry = remotePlayers.get(playerId);
        if (entry) {
          projectiles.cleanupOwner(playerId, vfx);
          entry.wizard.destroyRemote(vfx);
          remotePlayers.delete(playerId);
        }
        lanClient.setPlayerCount(1 + remotePlayers.size);
      },
      onRemoteState(player) {
        upsertRemotePlayer(player);
      },
      onRemoteAction(playerId, action) {
        const entry = remotePlayers.get(playerId);
        if (!entry) return;
        const actionTargets: DamageableTarget[] = [
          wizard,
          ...dummies,
          ...wizard.getDemons(),
          ...Array.from(remotePlayers.values(), (e) => [e.wizard, ...e.wizard.getDemons()]).flat(),
        ];
        entry.wizard.applyRemoteAction(action, world, vfx, projectiles, walls, actionTargets, smoke);
        if (action.kind === "loadout") {
          syncWizardCrystals(entry.wizard, entry.rig);
          entry.loadoutKey = getSnapshotLoadoutKey(entry.snapshot);
        }
      },
      onStatusChange(connected, selfLabel, count) {
        if (!netBadgeEl) return;
        netBadgeEl.textContent = connected
          ? `LAN · ${selfLabel ?? "P1"} (${count})`
          : "LAN · OFFLINE";
      },
    },
  );
  wizard.onAction = (action) => lanClient.sendAction(action);

  function addShake(mag: number): void {
    shakeMag = Math.max(shakeMag, mag);
  }

  function handleImpact(mag: number, chargeLevel: number): void {
    addShake(mag);
    if (chargeLevel >= 0.45) {
      hitFreezeTimer = Math.max(hitFreezeTimer, 0.03 + chargeLevel * 0.025);
      blastFlashAlpha = Math.max(blastFlashAlpha, 0.13 + chargeLevel * 0.14);
    }
  }

  function resize(): void {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (code === "KeyW" || code === "ArrowUp") input.up = true;
    if (code === "KeyS" || code === "ArrowDown") input.down = true;
    if (code === "KeyA" || code === "ArrowLeft") input.left = true;
    if (code === "KeyD" || code === "ArrowRight") input.right = true;
    if (code === "KeyE") eHeld = true;
    if (code === "ShiftLeft" || code === "ShiftRight") {
      e.preventDefault();
      if (!e.repeat) {
        input.shiftPressed = true;
      }
    }
    if (code === "KeyR" && !e.repeat) {
      wizard.turntableMode = !wizard.turntableMode;
      turntableEl.textContent = wizard.turntableMode ? "ON" : "OFF";
    }
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "KeyW" || code === "ArrowUp") input.up = false;
    if (code === "KeyS" || code === "ArrowDown") input.down = false;
    if (code === "KeyA" || code === "ArrowLeft") input.left = false;
    if (code === "KeyD" || code === "ArrowRight") input.right = false;
    if (code === "KeyE") eHeld = false;
  });

  window.addEventListener("mousemove", (e) => {
    input.mouseScreenX = e.clientX;
    input.mouseScreenY = e.clientY;
    input.hasMouseMoved = true;
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  canvas.addEventListener("mousedown", (e) => {
    input.mouseScreenX = e.clientX;
    input.mouseScreenY = e.clientY;
    input.hasMouseMoved = true;
    if (eHeld) {
      if (e.button === 0) handleCycleMode("left");
      if (e.button === 2) handleCycleMode("right");
      return;
    }
    if (e.button === 0) {
      input.leftFireHeld = true;
      input.leftFireTapped = true;
    }
    if (e.button === 2) {
      input.rightFireHeld = true;
      input.rightFireTapped = true;
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) input.leftFireHeld = false;
    if (e.button === 2) input.rightFireHeld = false;
  });

  window.addEventListener("blur", () => {
    eHeld = false;
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
    input.leftFireHeld = false;
    input.rightFireHeld = false;
    input.leftFireTapped = false;
    input.rightFireTapped = false;
  });

  function updateHandHud(
    side: HandSide,
    rowEl: HTMLElement,
    fillEl: HTMLDivElement,
    statusEl: HTMLElement,
    modeEl: HTMLButtonElement,
  ): void {
    const state = wizard.getHandHudState(side);
    modeEl.className = "mode-badge";
    if (state.spell === "none") {
      modeEl.textContent = "--";
      modeEl.classList.add("empty");
      rowEl.classList.add("disabled");
      fillEl.style.width = "0%";
      fillEl.classList.remove("charging", "low", "lightning", "arcana", "venom", "wind");
      statusEl.textContent = "--";
      return;
    }

    modeEl.textContent = state.modeLabel ?? "--";
    if (state.modeId) {
      modeEl.classList.add(`mode-${state.modeId}`);
    } else {
      modeEl.classList.add("empty");
    }

    rowEl.classList.remove("disabled");
    const pct = Math.round((state.capacity / state.maxCapacity) * 100);
    const active = state.isCharging || state.isChanneling;
    fillEl.style.width = `${pct}%`;
    fillEl.classList.toggle("lightning", state.spell === "lightning");
    fillEl.classList.toggle("arcana", state.spell === "arcana");
    fillEl.classList.toggle("venom", state.spell === "venom");
    fillEl.classList.toggle("wind", state.spell === "wind");
    fillEl.classList.toggle("charging", active);
    fillEl.classList.toggle("low", !active && state.capacity < SPELLS[state.spell].minCost);

    if (state.isChanneling) {
      statusEl.textContent = state.spell === "fireball" ? "BURN!" : "ZAP!";
    } else if (state.isCharging) {
      const chgPct = Math.round(state.chargeLevel * 100);
      statusEl.textContent = chgPct >= 99 ? "MAX!" : `CHG ${chgPct}%`;
    } else if (state.capacity < SPELLS[state.spell].minCost) {
      statusEl.textContent = "LOW";
    } else {
      statusEl.textContent = `${pct}%`;
    }
  }

  let lastTime = performance.now();
  let elapsed = 0;
  let netStateAcc = 0;

  function frame(now: number): void {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (blastFlashAlpha > 0.005) {
      blastFlashAlpha = Math.max(0, blastFlashAlpha - rawDt * 1.9);
    } else {
      blastFlashAlpha = 0;
    }

    let dt = rawDt;
    if (hitFreezeTimer > 0) {
      hitFreezeTimer = Math.max(0, hitFreezeTimer - rawDt);
      dt = 0;
    }

    elapsed += dt;

    const viewArtW = canvas.width / SCALE;
    const viewArtH = canvas.height / SCALE;

    const mouseWorldSx = camX + input.mouseScreenX / SCALE;
    const mouseWorldSy = camY + input.mouseScreenY / SCALE;

    const casterPosMap = new Map<
      string,
      { wx: number; wy: number; sx: number; sy: number }
    >();

    if (dt > 0) {
      const allTargets: DamageableTarget[] = [
        ...dummies,
        wizard,
        ...wizard.getDemons(),
        ...Array.from(remotePlayers.values(), (entry) => entry.wizard),
        ...Array.from(remotePlayers.values(), (entry) => entry.wizard.getDemons()).flat(),
      ];

      wizard.update(
        dt,
        input,
        world,
        vfx,
        projectiles,
        allTargets,
        walls,
        mouseWorldSx,
        mouseWorldSy,
        addShake,
        smoke,
      );
      input.shiftPressed = false;
      input.leftFireTapped = false;
      input.rightFireTapped = false;

      for (const entry of remotePlayers.values()) {
        entry.wizard.updateRemote(
          dt,
          entry.snapshot,
          world,
          vfx,
          projectiles,
          allTargets,
          walls,
          smoke,
        );
      }

      casterPosMap.set(wizard.playerId, {
        wx: wizard.wx,
        wy: wizard.wy,
        sx: wizard.sx,
        sy: wizard.sy,
      });
      for (const entry of remotePlayers.values()) {
        casterPosMap.set(entry.wizard.playerId, {
          wx: entry.wizard.wx,
          wy: entry.wizard.wy,
          sx: entry.wizard.sx,
          sy: entry.wizard.sy,
        });
      }

      projectiles.update(dt, world, vfx, smoke, allTargets, walls, handleImpact, casterPosMap);
      for (const d of dummies) d.update(dt, world);
      world.update(dt);
      vfx.update(dt);

      const smokeInteractors: SmokeInteractor[] = [
        {
          sx: wizard.sx,
          sy: wizard.sy - 10,
          groundSy: wizard.sy,
          vx: wizard.vx,
          vy: wizard.vy * ISO_SQUASH,
          radius: wizard.isBlinking ? 22 : 17,
          strength: wizard.isBlinking ? 2.4 : 1.15,
        },
        ...Array.from(remotePlayers.values(), (entry) => ({
          sx: entry.wizard.sx,
          sy: entry.wizard.sy - 10,
          groundSy: entry.wizard.sy,
          vx: entry.wizard.vx,
          vy: entry.wizard.vy * ISO_SQUASH,
          radius: entry.wizard.isBlinking ? 22 : 17,
          strength: entry.wizard.isBlinking ? 2.4 : 1.15,
        })),
        ...projectiles.getSmokeInteractors(),
        ...wizard.getBeamSmokeInteractors(),
        ...Array.from(remotePlayers.values(), (e) => e.wizard.getBeamSmokeInteractors()).flat(),
        ...wizard.getDemons().map((imp) => ({
          sx: imp.sx,
          sy: imp.sy - 6,
          groundSy: imp.sy,
          vx: imp.vx,
          vy: imp.vy * ISO_SQUASH,
          radius: 10,
          strength: 0.6,
        })),
        ...Array.from(remotePlayers.values(), (e) => e.wizard.getDemons())
          .flat()
          .map((imp) => ({
            sx: imp.sx,
            sy: imp.sy - 6,
            groundSy: imp.sy,
            vx: imp.vx,
            vy: imp.vy * ISO_SQUASH,
            radius: 10,
            strength: 0.6,
          })),
      ];
      smoke.update(dt, smokeInteractors, walls);
    } else {
      casterPosMap.set(wizard.playerId, {
        wx: wizard.wx,
        wy: wizard.wy,
        sx: wizard.sx,
        sy: wizard.sy,
      });
      for (const entry of remotePlayers.values()) {
        casterPosMap.set(entry.wizard.playerId, {
          wx: entry.wizard.wx,
          wy: entry.wizard.wy,
          sx: entry.wizard.sx,
          sy: entry.wizard.sy,
        });
      }
    }

    netStateAcc += rawDt;
    if (netStateAcc >= 0.033) {
      netStateAcc = 0;
      lanClient.sendState(wizard.getNetSnapshot(input.hasMouseMoved, mouseWorldSx, mouseWorldSy));
    }

    // Smooth camera follow with gentle mouse look-ahead
    const wizSx = wizard.sx;
    const wizSy = wizard.sy;
    const lookX = input.hasMouseMoved ? (mouseWorldSx - wizSx) * 0.12 : 0;
    const lookY = input.hasMouseMoved ? (mouseWorldSy - wizSy) * 0.12 : 0;
    const targetCamX = wizSx + lookX - viewArtW * 0.5;
    const targetCamY = wizSy + lookY - viewArtH * 0.5;
    const follow = 1 - Math.exp(-9 * rawDt);
    camX += (targetCamX - camX) * follow;
    camY += (targetCamY - camY) * follow;

    if (shakeMag > 0.05) {
      shakeMag *= Math.exp(-14 * rawDt);
    } else {
      shakeMag = 0;
    }
    const shakeX = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const renderCamX = camX + shakeX;
    const renderCamY = camY + shakeY;

    // Clear outer void
    ctx.fillStyle = "#0c0e17";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. 2:1 Isometric stone courtyard with 3D cliff walls & obstacle shadows
    world.renderGround(ctx, renderCamX, renderCamY, SCALE);
    for (const w of walls) {
      w.renderGroundShadow(ctx, renderCamX, renderCamY, SCALE);
    }

    // 2. Ground-layer pixelfx (exact 2:1 isometric rune circle flush on the floor)
    vfx.render(ctx, renderCamX, renderCamY, viewArtW, viewArtH, SCALE, "ground");

    // 3. Fireball ground light pools, lob shadows, tether lines, and Molten Lob / Arcana aim previews
    projectiles.renderFloorGlow(
      ctx,
      renderCamX,
      renderCamY,
      SCALE,
      elapsed,
      casterPosMap,
      walls,
      wizard.playerId,
    );
    wizard.renderAimPreview(
      ctx,
      renderCamX,
      renderCamY,
      SCALE,
      elapsed,
      input.hasMouseMoved,
      mouseWorldSx,
      mouseWorldSy,
      world,
      walls,
    );

    // 4. Footstep dust
    world.renderDust(ctx, renderCamX, renderCamY, SCALE);

    // 5-7. Generalized depth-sort across actors, wall segments, and Y-sorted Spell VFX
    const drawables: Array<{ sy: number; draw: () => void }> = [
      {
        sy: wizSy,
        draw: () =>
          wizard.render(
            ctx,
            renderer,
            localRig.frames,
            localRig.castStacks,
            renderCamX,
            renderCamY,
            SCALE,
            elapsed,
          ),
      },
      ...Array.from(remotePlayers.values()).map((entry) => ({
        sy: entry.wizard.sy,
        draw: () =>
          entry.wizard.render(
            ctx,
            renderer,
            entry.rig.frames,
            entry.rig.castStacks,
            renderCamX,
            renderCamY,
            SCALE,
            elapsed,
          ),
      })),
      ...dummies.map((d) => ({
        sy: d.sy,
        draw: () => d.renderBody(ctx, renderer, dummyStack, renderCamX, renderCamY, SCALE),
      })),
      ...wizard.getDemons().map((imp) => ({
        sy: imp.sy,
        draw: () => imp.render(ctx, renderCamX, renderCamY, SCALE, elapsed),
      })),
      ...Array.from(remotePlayers.values(), (e) => e.wizard.getDemons())
        .flat()
        .map((imp) => ({
          sy: imp.sy,
          draw: () => imp.render(ctx, renderCamX, renderCamY, SCALE, elapsed),
        })),
      ...walls.flatMap((w) =>
        w.segments.map((seg) => ({
          sy: seg.sy,
          draw: () => seg.renderBody(ctx, renderCamX, renderCamY, SCALE),
        })),
      ),
    ].sort((a, b) => a.sy - b.sy);

    let prevSy: number | undefined;
    for (const item of drawables) {
      const slice = { minY: prevSy, maxY: item.sy };
      vfx.render(ctx, renderCamX, renderCamY, viewArtW, viewArtH, SCALE, "over", slice);
      smoke.render(ctx, renderCamX, renderCamY, viewArtW, viewArtH, SCALE, slice);
      item.draw();
      prevSy = item.sy;
    }
    const tailSlice = { minY: prevSy };
    vfx.render(ctx, renderCamX, renderCamY, viewArtW, viewArtH, SCALE, "over", tailSlice);
    smoke.render(ctx, renderCamX, renderCamY, viewArtW, viewArtH, SCALE, tailSlice);

    // 8. Dummy, demon & player HP bars, labels & floating damage numbers crisp on top
    for (const d of dummies) {
      d.renderOverlay(ctx, renderCamX, renderCamY, SCALE);
    }
    for (const imp of wizard.getDemons()) {
      imp.renderOverlay(ctx, renderCamX, renderCamY, SCALE);
    }
    for (const entry of remotePlayers.values()) {
      for (const imp of entry.wizard.getDemons()) {
        imp.renderOverlay(ctx, renderCamX, renderCamY, SCALE);
      }
      entry.wizard.renderOverlay(ctx, renderCamX, renderCamY, SCALE);
    }
    wizard.renderOverlay(ctx, renderCamX, renderCamY, SCALE);

    // Subtle warm blast flash overlay on Mega Fireball impacts
    if (blastFlashAlpha > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 198, 128, ${blastFlashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    // 9. Isometric floor aim reticle
    if (!wizard.turntableMode && input.hasMouseMoved) {
      const aimDist = 24;
      const aimFx = -Math.sin(wizard.turn) * aimDist;
      const aimFy = Math.cos(wizard.turn) * aimDist * ISO_SQUASH;
      const ax = Math.round((wizSx + aimFx - renderCamX) * SCALE);
      const ay = Math.round((wizSy + aimFy - renderCamY) * SCALE);
      ctx.fillStyle = "rgba(128, 248, 255, 0.75)";
      ctx.fillRect(ax - SCALE, ay - SCALE, SCALE * 2, SCALE * 2);
    }

    // Update Shift Ability & Hand Capacity HUDs
    const shiftId = wizard.getShiftAbility();
    if (shiftId === "none") {
      shiftHudEl.classList.add("disabled");
      shiftLabelEl.textContent = "SHIFT · NONE";
      blinkStatusEl.textContent = "--";
      blinkFillEl.style.width = "0%";
    } else if (shiftId === "cloak") {
      shiftHudEl.classList.remove("disabled");
      shiftLabelEl.textContent = "SHADOW CLOAK";
      if (wizard.isCloaked) {
        const pct = (wizard.cloakTimer / wizard.cloakMaxDuration) * 100;
        blinkStatusEl.textContent = `${wizard.cloakTimer.toFixed(1)}s`;
        blinkFillEl.style.width = `${pct.toFixed(1)}%`;
      } else if (wizard.cloakCooldown <= 0) {
        blinkStatusEl.textContent = "READY";
        blinkFillEl.style.width = "100%";
      } else {
        const pct = (1 - wizard.cloakCooldown / wizard.cloakMaxCooldown) * 100;
        blinkStatusEl.textContent = `${wizard.cloakCooldown.toFixed(1)}s`;
        blinkFillEl.style.width = `${pct.toFixed(1)}%`;
      }
    } else if (shiftId === "timeback") {
      shiftHudEl.classList.remove("disabled");
      shiftLabelEl.textContent = "TIME BACK";
      if (wizard.timeDeployTimer > 0) {
        const pct = (1 - wizard.timeDeployTimer / wizard.timeDeployDuration) * 100;
        blinkStatusEl.textContent = "MARK...";
        blinkFillEl.style.width = `${pct.toFixed(1)}%`;
      } else if (wizard.timeMarkActive) {
        blinkStatusEl.textContent = "REWIND";
        blinkFillEl.style.width = "100%";
      } else if (wizard.timeCooldown <= 0) {
        blinkStatusEl.textContent = "READY";
        blinkFillEl.style.width = "100%";
      } else {
        const pct = (1 - wizard.timeCooldown / wizard.timeMaxCooldown) * 100;
        blinkStatusEl.textContent = `${wizard.timeCooldown.toFixed(1)}s`;
        blinkFillEl.style.width = `${pct.toFixed(1)}%`;
      }
    } else if (shiftId === "demon") {
      shiftHudEl.classList.remove("disabled");
      shiftLabelEl.textContent = "DEMON SUMMON";
      if (wizard.demonCount >= wizard.maxDemons) {
        blinkStatusEl.textContent = `${wizard.demonCount}/${wizard.maxDemons} MAX`;
        blinkFillEl.style.width = "100%";
      } else if (wizard.demonCooldown <= 0) {
        blinkStatusEl.textContent = `${wizard.demonCount}/${wizard.maxDemons} READY`;
        blinkFillEl.style.width = "100%";
      } else {
        const pct = (1 - wizard.demonCooldown / wizard.demonMaxCooldown) * 100;
        blinkStatusEl.textContent = `${wizard.demonCount}/${wizard.maxDemons} · ${wizard.demonCooldown.toFixed(1)}s`;
        blinkFillEl.style.width = `${pct.toFixed(1)}%`;
      }
    } else {
      shiftHudEl.classList.remove("disabled");
      shiftLabelEl.textContent = "ARCANE BLINK";
      if (wizard.blinkCooldown <= 0) {
        blinkStatusEl.textContent = "READY";
        blinkFillEl.style.width = "100%";
      } else {
        const pct = (1 - wizard.blinkCooldown / wizard.blinkMaxCooldown) * 100;
        blinkStatusEl.textContent = `${wizard.blinkCooldown.toFixed(1)}s`;
        blinkFillEl.style.width = `${pct.toFixed(1)}%`;
      }
    }

    updateHandHud("left", capRowLeft, capFillLeft, capStatusLeft, modeLeftEl);
    updateHandHud("right", capRowRight, capFillRight, capStatusRight, modeRightEl);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error(err);
});
