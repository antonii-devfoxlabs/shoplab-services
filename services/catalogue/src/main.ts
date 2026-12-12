import { listen } from "../../../packages/http/src/http.ts";
import { catalogueGrpcServer, listenGrpc } from "./grpc.ts";
import { products as knownProducts } from "./products.ts";
import { catalogueServer } from "./server.ts";
import { testHooksOn } from "./test-door.ts";

const port = Number(process.env.PORT ?? 3571);
const grpcPort = Number(process.env.GRPC_PORT ?? 3577);
const testHooks = testHooksOn(process.env);
// One list for both doors: a product the test door makes is in both
const products = [...knownProducts];
const address = await listen(catalogueServer({ testHooks, products }), port);
const boundGrpcPort = await listenGrpc(
  catalogueGrpcServer(products),
  grpcPort,
);
console.log(
  `catalogue: listening on ${address}, gRPC on port ${boundGrpcPort}, ` +
    `test hooks ${testHooks ? "on" : "off"}`,
);
