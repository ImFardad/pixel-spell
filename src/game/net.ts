import type { HandSide, ShiftAbilityId, SpellId, SpellModeId } from "./spells";

export type ChannelKind = "none" | "hold" | "whip" | "release";

export interface NetHandState {
  spell: SpellId;
  mode: SpellModeId | null;
  charge: number;
  channelKind: ChannelKind;
  whipPhase: number;
  whipTimer: number;
  grabbingOrbId: number | null;
}

export interface NetPlayerSnapshot {
  id: string;
  label: string;
  hatColorIndex: number;
  sentAt: number;
  wx: number;
  wy: number;
  vx: number;
  vy: number;
  dirFx: number;
  dirFy: number;
  aimWx: number;
  aimWy: number;
  hasAim: boolean;
  hp: number;
  maxHp: number;
  isMoving: boolean;
  isCloaked: boolean;
  cloakTimer: number;
  timeBackMark: { wx: number; wy: number } | null;
  left: NetHandState;
  right: NetHandState;
  shiftAbility: ShiftAbilityId;
}

export type NetWizardAction =
  | {
      kind: "loadout";
      leftSpell: SpellId;
      leftMode: SpellModeId | null;
      rightSpell: SpellId;
      rightMode: SpellModeId | null;
      shiftAbility: ShiftAbilityId;
    }
  | {
      kind: "fire_molten";
      side: HandSide;
      startWx: number;
      startWy: number;
      targetWx: number;
      targetWy: number;
      startZ: number;
      chargeLevel: number;
      subDroplet?: boolean;
    }
  | {
      kind: "fire_acid_flask";
      side: HandSide;
      startWx: number;
      startWy: number;
      targetWx: number;
      targetWy: number;
      startZ: number;
      chargeLevel: number;
      subDroplet?: boolean;
    }
  | {
      kind: "fire_miasma_flask";
      side: HandSide;
      startWx: number;
      startWy: number;
      targetWx: number;
      targetWy: number;
      startZ: number;
      chargeLevel: number;
    }
  | {
      kind: "venom_spill";
      startWx: number;
      startWy: number;
      targetWx: number;
      targetWy: number;
      startZ: number;
      isFlung: boolean;
    }
  | {
      kind: "fire_skystrike";
      side: HandSide;
      targetWx: number;
      targetWy: number;
      chargeLevel: number;
      extraDelay: number;
    }
  | {
      kind: "fire_stormorb";
      side: HandSide;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
      zHeight: number;
      chargeLevel: number;
    }
  | { kind: "grab_orb"; side: HandSide; orbId: number }
  | { kind: "release_orb"; side: HandSide; orbId: number }
  | {
      kind: "fire_card";
      side: HandSide;
      path: { wx: number; wy: number }[];
      zHeight: number;
      chargeLevel: number;
    }
  | { kind: "ring_spin"; side: HandSide }
  | {
      kind: "fire_ring";
      side: HandSide;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
      zHeight: number;
      chargeLevel: number;
    }
  | {
      kind: "fire_blade";
      side: HandSide;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
      zHeight: number;
      chargeLevel: number;
    }
  | { kind: "recall_blades"; side: HandSide }
  | {
      kind: "wind_push";
      side: HandSide;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
      zHeight: number;
      chargeLevel: number;
    }
  | {
      kind: "wind_pull";
      side: HandSide;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
      zHeight: number;
      chargeLevel: number;
    }
  | {
      kind: "tornado_spawn";
      side: HandSide;
      tornadoId: number;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
    }
  | { kind: "tornado_release"; tornadoId: number }
  | {
      kind: "fire_fireball";
      side: HandSide;
      startWx: number;
      startWy: number;
      dirFx: number;
      dirFy: number;
      zHeight: number;
      chargeLevel: number;
    }
  | {
      kind: "blink";
      fromWx: number;
      fromWy: number;
      toWx: number;
      toWy: number;
      dirFx: number;
      dirFy: number;
    }
  | { kind: "cloak"; active: boolean; wx: number; wy: number }
  | { kind: "timeback_mark"; wx: number; wy: number }
  | {
      kind: "timeback_return";
      fromWx: number;
      fromWy: number;
      toWx: number;
      toWy: number;
      dirFx: number;
      dirFy: number;
    }
  | { kind: "summon_demons"; wx: number; wy: number }
  | { kind: "shield"; active: boolean; wx: number; wy: number }
  | { kind: "heal"; wx: number; wy: number };

export type NetServerMessage =
  | {
      type: "welcome";
      selfId: string;
      selfLabel: string;
      spawnWx: number;
      spawnWy: number;
      hatColorIndex: number;
      players: NetPlayerSnapshot[];
    }
  | { type: "player_joined"; player: NetPlayerSnapshot }
  | { type: "player_left"; playerId: string }
  | { type: "remote_state"; player: NetPlayerSnapshot }
  | { type: "remote_action"; playerId: string; action: NetWizardAction };

export interface LanClientCallbacks {
  onWelcome: (
    selfId: string,
    selfLabel: string,
    spawnWx: number,
    spawnWy: number,
    hatColorIndex: number,
    players: NetPlayerSnapshot[],
  ) => void;
  onPlayerJoined: (player: NetPlayerSnapshot) => void;
  onPlayerLeft: (playerId: string) => void;
  onRemoteState: (player: NetPlayerSnapshot) => void;
  onRemoteAction: (playerId: string, action: NetWizardAction) => void;
  onStatusChange?: (connected: boolean, selfLabel: string | null, count: number) => void;
}

export class LanClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private connected = false;
  private _selfId = "local";
  private _selfLabel = "P1";
  private readonly callbacks: LanClientCallbacks;
  private readonly getSnapshot: () => NetPlayerSnapshot;
  private playerCount = 1;

  constructor(
    getSnapshot: () => NetPlayerSnapshot,
    callbacks: LanClientCallbacks,
  ) {
    this.getSnapshot = getSnapshot;
    this.callbacks = callbacks;
    this.connect();
  }

  get selfId(): string {
    return this._selfId;
  }

  get selfLabel(): string {
    return this._selfLabel;
  }

  get isConnected(): boolean {
    return this.connected;
  }

  setPlayerCount(count: number): void {
    this.playerCount = Math.max(1, count);
    this.callbacks.onStatusChange?.(
      this.connected,
      this.connected ? this._selfLabel : null,
      this.playerCount,
    );
  }

  private connect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      ws.send(JSON.stringify({ type: "hello", player: this.getSnapshot() }));
      this.callbacks.onStatusChange?.(true, this._selfLabel, this.playerCount);
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      let msg: NetServerMessage;
      try {
        msg = JSON.parse(ev.data) as NetServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case "welcome":
          this._selfId = msg.selfId;
          this._selfLabel = msg.selfLabel;
          this.playerCount = 1 + msg.players.length;
          this.callbacks.onWelcome(
            msg.selfId,
            msg.selfLabel,
            msg.spawnWx,
            msg.spawnWy,
            msg.hatColorIndex ?? 0,
            msg.players,
          );
          this.callbacks.onStatusChange?.(true, this._selfLabel, this.playerCount);
          break;
        case "player_joined":
          this.callbacks.onPlayerJoined(msg.player);
          break;
        case "player_left":
          this.callbacks.onPlayerLeft(msg.playerId);
          break;
        case "remote_state":
          this.callbacks.onRemoteState(msg.player);
          break;
        case "remote_action":
          this.callbacks.onRemoteAction(msg.playerId, msg.action);
          break;
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.ws = null;
      this.callbacks.onStatusChange?.(false, null, 1);
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }

  sendState(snapshot: NetPlayerSnapshot): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: "state", player: snapshot }));
  }

  sendAction(action: NetWizardAction): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: "action", action }));
  }
}
