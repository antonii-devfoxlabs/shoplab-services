import { listen } from "../../../packages/http/src/http.ts";
import { gatewayServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3570);
const routes = {
  catalogueUrl: process.env.CATALOGUE_URL ?? "http://localhost:3571",
  cartUrl: process.env.CART_URL ?? "http://localhost:3572",
  signInUrl: process.env.SIGN_IN_URL ?? "http://localhost:3575",
  ordersUrl: process.env.ORDERS_URL ?? "http://localhost:3578",
};
const address = await listen(gatewayServer(routes), port);
console.log(`gateway: listening on ${address}`);
