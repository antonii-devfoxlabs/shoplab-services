import { listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "./server.ts";
import { testHooksOn } from "./test-door.ts";

const port = Number(process.env.PORT ?? 3571);
const testHooks = testHooksOn(process.env);
const address = await listen(catalogueServer({ testHooks }), port);
console.log(
  `catalogue: listening on ${address}, test hooks ${testHooks ? "on" : "off"}`,
);
