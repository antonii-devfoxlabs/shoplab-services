import { listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3571);
// The test door opens only where the environment says so: never in
// production
const testHooks = process.env.TEST_HOOKS === "on";
const address = await listen(catalogueServer({ testHooks }), port);
console.log(
  `catalogue: listening on ${address}, test hooks ${testHooks ? "on" : "off"}`,
);
