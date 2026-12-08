import { listen } from "../../../packages/http/src/http.ts";
import { cartServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3572);
const catalogueUrl = process.env.CATALOGUE_URL ?? "http://localhost:3571";
const address = await listen(cartServer(catalogueUrl), port);
console.log(`cart: listening on ${address}, catalogue at ${catalogueUrl}`);
