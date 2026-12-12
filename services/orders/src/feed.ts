// The order feed: a WebSocket that a page, such as the shop's staff
// page, keeps open to see each order the moment it is placed. Every
// open connection gets each event as one text message. A connection
// gets only what happens while it is open: nothing is sent again.

import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { OrderPlaced } from "./order.ts";

export const feedPath = "/api/v1/orders/feed";

export type OrderFeed = { send(event: OrderPlaced): void; close(): void };

export function orderFeed(server: Server): OrderFeed {
  const sockets = new WebSocketServer({ server, path: feedPath });
  return {
    send(event) {
      const message = JSON.stringify(event);
      for (const socket of sockets.clients) {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(message);
        }
      }
    },
    close() {
      for (const socket of sockets.clients) {
        socket.terminate();
      }
      sockets.close();
    },
  };
}
