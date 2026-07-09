import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

const port = Number(process.env.PORT) || 2567;

const server = new Server({
  transport: new WebSocketTransport(),
});

server.listen(port).then(() => {
  console.log(`Slayer King server listening on ws://localhost:${port}`);
});
