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

// A reply's body is JSON, or the bytes of a file (a Uint8Array), which
// go out as they are, with the content-type the reply's headers give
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

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

// Reads a JSON body; undefined when there is none or it is not JSON
export async function readJson(request: IncomingMessage): Promise<unknown> {
  const text = (await readBody(request)).toString("utf8");
  if (text === "") {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// Reads a form a browser sends with files in it (multipart/form-data);
// undefined when the body is not one. Node's own Request reads it.
export async function readForm(
  request: IncomingMessage,
): Promise<FormData | undefined> {
  const body = await readBody(request);
  try {
    return await new Request("http://form", {
      method: "POST",
      headers: { "content-type": request.headers["content-type"] ?? "" },
      body: new Uint8Array(body),
    }).formData();
  } catch {
    return undefined;
  }
}

function send(response: ServerResponse, reply: Reply): void {
  response.writeHead(reply.status, {
    "content-type": "application/json",
    ...reply.headers,
  });
  if (reply.body instanceof Uint8Array) {
    response.end(reply.body);
    return;
  }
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
