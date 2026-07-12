import { Server, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { GameRoom } from "./rooms/GameRoom.js";

const port = Number(process.env.PORT) || 2567;

const transport = new WebSocketTransport();
const app = transport.getExpressApp();

const server = new Server({ transport });

server.define("game", GameRoom);

app.get("/rooms", async (_req, res) => {
  try {
    const rooms = await matchMaker.query({ name: "game" });
    const result = rooms.map((r) => ({
      roomId: r.roomId,
      clients: r.clients,
      maxClients: r.maxClients,
      metadata: r.metadata,
    }));
    res.json(result);
  } catch {
    res.json([]);
  }
});

server.listen(port).then(() => {
  console.log(`Slayer King server listening on ws://localhost:${port}`);
});
