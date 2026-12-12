// Service tests of the catalogue's gRPC door (SV-13): the server started
// on its own, called by a client built from catalogue.proto, as the
// shop's other services call it

import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { catalogueGrpcServer, listenGrpc } from "../src/grpc.ts";
import { products } from "../src/products.ts";

type Answer = { status: grpc.status; details?: string; product?: unknown };

const definition = protoLoader.loadSync(
  new URL("../src/catalogue.proto", import.meta.url).pathname,
  { defaults: true },
);
const { Catalogue } = (
  grpc.loadPackageDefinition(definition) as unknown as {
    shoplab: {
      catalogue: { v1: { Catalogue: grpc.ServiceClientConstructor } };
    };
  }
).shoplab.catalogue.v1;

const server = catalogueGrpcServer(products);
let client: grpc.Client & {
  getProduct: (
    request: { id: number },
    options: grpc.CallOptions,
    callback: (problem: grpc.ServiceError | null, product?: unknown) => void,
  ) => void;
};

beforeAll(async () => {
  const port = await listenGrpc(server, 0);
  client = new Catalogue(
    `localhost:${port}`,
    grpc.credentials.createInsecure(),
  ) as unknown as typeof client;
});

afterAll(() => {
  client.close();
  server.forceShutdown();
});

function getProduct(id: number) {
  return new Promise<Answer>((resolve) => {
    client.getProduct(
      { id },
      { deadline: Date.now() + 2000 },
      (problem, product) => {
        resolve(
          problem === null
            ? { status: grpc.status.OK, product }
            : { status: problem.code, details: problem.details },
        );
      },
    );
  });
}

describe("the catalogue over gRPC", { tags: ["SV-13"] }, () => {
  test("returns Desk Mat with its price in cents", async () => {
    expect(await getProduct(11)).toEqual({
      status: grpc.status.OK,
      product: {
        id: 11,
        slug: "desk-mat",
        name: "Desk Mat",
        category: "desk",
        priceCents: 2200,
        inStock: true,
      },
    });
  });

  test("a product out of stock says so, as false", async () => {
    const answer = await getProduct(21);
    expect(answer.product).toMatchObject({
      name: "Seed Box",
      inStock: false,
    });
  });

  test("an id no product has gets NOT_FOUND", async () => {
    expect(await getProduct(999)).toEqual({
      status: grpc.status.NOT_FOUND,
      details: "No product has this id",
    });
  });

  test("an id under 1 gets INVALID_ARGUMENT", async () => {
    expect(await getProduct(0)).toEqual({
      status: grpc.status.INVALID_ARGUMENT,
      details: "The id must be a positive whole number",
    });
  });
});
