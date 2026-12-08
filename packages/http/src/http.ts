// What every service needs to answer HTTP requests with JSON, in the
// shape ShopLab's API documentation gives (/docs/api): a JSON body,
// and on an error {"error": {"code", "message"}}.

import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

export type Reply = {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
};

export type Handler = (request: IncomingMessage) => Promise<Reply>;

export function json(status: number, body: unknown): Reply {
  return { status, body };
}

export function error(status: number, code: string, message: string): Reply {
  return { status, body: { error: { code, message } } };
}

// Reads a JSON body; undefined when there is none or it is not JSON
export async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text === "") {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function send(response: ServerResponse, reply: Reply): void {
  response.writeHead(reply.status, {
    "content-type": "application/json",
    ...reply.headers,
  });
  response.end(JSON.stringify(reply.body));
}

export function serve(handler: Handler): Server {
  return createServer((request, response) => {
    handler(request).then(
      (reply) => send(response, reply),
      () =>
        send(
          response,
          error(500, "internal_error", "Something went wrong on our side"),
        ),
    );
  });
}

// Starts a server and gives back its address. Port 0 lets the system
// pick a free port, which tests use so that runs never collide.
export function listen(server: Server, port: number): Promise<string> {
  return new Promise((resolve) => {
    server.listen(port, () => {
      const address = server.address() as AddressInfo;
      resolve(`http://localhost:${address.port}`);
    });
  });
}

export function close(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((problem) => (problem ? reject(problem) : resolve()));
  });
}
