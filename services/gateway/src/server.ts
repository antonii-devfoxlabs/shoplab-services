// The gateway: one address for the whole shop's API. It passes each
// request to the service that owns the path, so a client (the Level 1
// suite, for one) needs to know only one address.

import { createServer, type IncomingMessage } from "node:http";

export type Routes = {
  catalogueUrl: string;
  cartUrl: string;
  // The sign-in service (SV-6), when the shop runs one
  signInUrl?: string;
  // The orders service (SV-14), when the shop runs one
  ordersUrl?: string;
};

function serviceFor(path: string, routes: Routes): string | undefined {
  if (
    path.startsWith("/api/v1/products") ||
    path.startsWith("/api/v1/categories") ||
    // The catalogue's test door (SV-11); the catalogue keeps it shut
    // unless its environment opens it
    path === "/api/v1/test/products" ||
    // The catalogue's GraphQL door (SV-12)
    path === "/graphql"
  ) {
    return routes.catalogueUrl;
  }
  // The cart service also keeps the shop's settings (SV-9)
  if (path.startsWith("/api/v1/cart") || path === "/api/v1/settings") {
    return routes.cartUrl;
  }
  if (path.startsWith("/api/v1/auth/")) {
    return routes.signInUrl;
  }
  if (path === "/api/v1/orders") {
    return routes.ordersUrl;
  }
  return undefined;
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

// How long the gateway waits for a service to answer before it gives up
const defaultTimeLimitMs = 10_000;

export function gatewayServer(
  routes: Routes,
  timeLimitMs = defaultTimeLimitMs,
) {
  return createServer(async (request, response) => {
    const path = request.url ?? "/";
    if (path === "/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ status: "ok" }));
      return;
    }
    const service = serviceFor(path, routes);
    if (service === undefined) {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          error: {
            code: "not_found",
            message: "There is nothing at this address",
          },
        }),
      );
      return;
    }
    const body = await readBody(request);
    try {
      const answer = await fetch(`${service}${path}`, {
        method: request.method,
        headers: {
          "content-type": request.headers["content-type"] ?? "",
          // The cart ignores a cookie it does not know: an equivalent mutant
          // Stryker disable next-line StringLiteral
          cookie: request.headers.cookie ?? "",
        },
        body: body.length === 0 ? undefined : new Uint8Array(body),
        signal: AbortSignal.timeout(timeLimitMs),
      });
      const headers: Record<string, string> = {
        "content-type":
          answer.headers.get("content-type") ?? "application/json",
      };
      // The headers a customer needs from a service: a file to download
      // names itself in content-disposition, the cart's cookie comes in
      // set-cookie, and a job started in the background says where its
      // status is in location
      for (const name of ["content-disposition", "set-cookie", "location"]) {
        const value = answer.headers.get(name);
        if (value !== null) {
          headers[name] = value;
        }
      }
      response.writeHead(answer.status, headers);
      response.end(Buffer.from(await answer.arrayBuffer()));
    } catch (problem) {
      if (
        problem instanceof DOMException &&
        problem.name === "TimeoutError"
      ) {
        response.writeHead(504, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            error: {
              code: "service_timeout",
              message: "A service of the shop took too long to answer",
            },
          }),
        );
        return;
      }
      response.writeHead(502, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          error: {
            code: "service_unavailable",
            message: "A service of the shop did not answer",
          },
        }),
      );
    }
  });
}
