import { defineConfig, type Plugin } from "vite";
import path from "node:path";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";

interface ConnectedPeer {
  id: string;
  label: string;
  slot: number;
  hatColorIndex: number;
  snapshot: Record<string, unknown> | null;
}

const HAT_COLOR_COUNT = 8;

function getSpawnForSlot(slot: number): { wx: number; wy: number } {
  if (slot === 0) return { wx: 0, wy: 0 };
  const angle = slot * 2.399963229728653;
  const radius = 1.65;
  return {
    wx: Number((Math.cos(angle) * radius).toFixed(2)),
    wy: Number((Math.sin(angle) * radius).toFixed(2)),
  };
}

function attachLanRelay(
  httpServer: {
    on(
      event: "upgrade",
      listener: (req: IncomingMessage, socket: Duplex, head: Buffer) => void,
    ): unknown;
  } | null,
): void {
  if (!httpServer) return;
  const wss = new WebSocketServer({ noServer: true });
  const peers = new Map<WebSocket, ConnectedPeer>();
  const usedSlots = new Set<number>();
  let nextCounter = 1;

  const broadcast = (sender: WebSocket, payload: unknown): void => {
    const raw = JSON.stringify(payload);
    for (const [ws] of peers) {
      if (ws !== sender && ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  };

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = (req.url ?? "").split("?")[0];
    if (pathname !== "/ws") return;
    if ("setNoDelay" in socket && typeof socket.setNoDelay === "function") {
      socket.setNoDelay(true);
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (ws) => {
    let slot = 0;
    while (usedSlots.has(slot)) slot++;
    usedSlots.add(slot);

    const num = nextCounter++;
    const id = `p${num}`;
    const label = `P${num}`;
    const spawn = getSpawnForSlot(slot);
    const usedColors = new Set<number>();
    for (const other of peers.values()) {
      usedColors.add(other.hatColorIndex);
    }
    const availableColors: number[] = [];
    for (let c = 0; c < HAT_COLOR_COUNT; c++) {
      if (!usedColors.has(c)) availableColors.push(c);
    }
    const hatColorIndex =
      availableColors.length > 0
        ? availableColors[Math.floor(Math.random() * availableColors.length)]
        : Math.floor(Math.random() * HAT_COLOR_COUNT);

    const peer: ConnectedPeer = { id, label, slot, hatColorIndex, snapshot: null };
    peers.set(ws, peer);

    const existingSnapshots: Record<string, unknown>[] = [];
    for (const [otherWs, other] of peers) {
      if (otherWs !== ws && other.snapshot) {
        existingSnapshots.push(other.snapshot);
      }
    }

    ws.send(
      JSON.stringify({
        type: "welcome",
        selfId: id,
        selfLabel: label,
        spawnWx: spawn.wx,
        spawnWy: spawn.wy,
        hatColorIndex,
        players: existingSnapshots,
      }),
    );

    ws.on("message", (data) => {
      let msg: { type?: string; player?: Record<string, unknown>; action?: unknown };
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      if (msg.type === "hello" && msg.player) {
        const snapshot = {
          ...msg.player,
          id,
          label,
          hatColorIndex: peer.hatColorIndex,
          wx: spawn.wx,
          wy: spawn.wy,
        };
        peer.snapshot = snapshot;
        broadcast(ws, { type: "player_joined", player: snapshot });
      } else if (msg.type === "state" && msg.player) {
        const snapshot = {
          ...msg.player,
          id,
          label,
          hatColorIndex: peer.hatColorIndex,
        };
        peer.snapshot = snapshot;
        broadcast(ws, { type: "remote_state", player: snapshot });
      } else if (msg.type === "action" && msg.action) {
        broadcast(ws, { type: "remote_action", playerId: id, action: msg.action });
      }
    });

    ws.on("close", () => {
      usedSlots.delete(peer.slot);
      peers.delete(ws);
      broadcast(ws, { type: "player_left", playerId: id });
    });
  });
}

function lanMultiplayerPlugin(): Plugin {
  return {
    name: "spellstack-lan-relay",
    configureServer(server) {
      attachLanRelay(server.httpServer);
    },
    configurePreviewServer(server) {
      attachLanRelay(server.httpServer);
    },
  };
}

export default defineConfig({
  plugins: [lanMultiplayerPlugin()],
  resolve: {
    alias: {
      "@pixelfx": path.resolve(__dirname, "vendor/pixelfx/src"),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
