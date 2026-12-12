// The catalogue's gRPC door (SV-13), for the shop's other services. The
// schema is catalogue.proto; a status code from gRPC's own list says
// what went wrong, as an HTTP status does for the JSON API.

import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import type { Product } from "./products.ts";

const definition = protoLoader.loadSync(
  new URL("./catalogue.proto", import.meta.url).pathname,
);
const loaded = grpc.loadPackageDefinition(definition) as unknown as {
  shoplab: {
    catalogue: {
      v1: { Catalogue: grpc.ServiceClientConstructor };
    };
  };
};
const catalogueService = loaded.shoplab.catalogue.v1.Catalogue.service;

type GetProductRequest = { id: number };

export function getProduct(
  products: Product[],
  id: number,
): { product: Product } | { status: grpc.status; details: string } {
  if (id < 1) {
    return {
      status: grpc.status.INVALID_ARGUMENT,
      details: "The id must be a positive whole number",
    };
  }
  const product = products.find((known) => known.id === id);
  if (product === undefined) {
    return {
      status: grpc.status.NOT_FOUND,
      details: "No product has this id",
    };
  }
  return { product };
}

export function catalogueGrpcServer(products: Product[]): grpc.Server {
  const server = new grpc.Server();
  server.addService(catalogueService, {
    getProduct: (
      call: grpc.ServerUnaryCall<GetProductRequest, unknown>,
      callback: grpc.sendUnaryData<unknown>,
    ) => {
      const found = getProduct(products, call.request.id);
      if ("status" in found) {
        callback({ code: found.status, details: found.details });
        return;
      }
      const { product } = found;
      callback(null, {
        id: product.id,
        slug: product.slug,
        name: product.name,
        category: product.category,
        priceCents: product.priceCents,
        inStock: product.inStock,
      });
    },
  });
  return server;
}

// Starts the server on a port (0: any free one); resolves with the port
export function listenGrpc(server: grpc.Server, port: number) {
  return new Promise<number>((resolve, reject) => {
    server.bindAsync(
      `0.0.0.0:${port}`,
      grpc.ServerCredentials.createInsecure(),
      (problem, boundPort) => {
        if (problem !== null) {
          reject(problem);
          return;
        }
        resolve(boundPort);
      },
    );
  });
}
