import { listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3571);
const address = await listen(catalogueServer(), port);
console.log(`catalogue: listening on ${address}`);
