import { listen } from "../../../packages/http/src/http.ts";
import { deliveryServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3573);
const courierUrl = process.env.COURIER_URL;
const apiKey = process.env.COURIER_API_KEY;

// No default on purpose. A default would be the courier's real API, and a
// run that forgot the setting would book real deliveries.
if (courierUrl === undefined || apiKey === undefined) {
  throw new Error("Set COURIER_URL and COURIER_API_KEY: the courier to book");
}

const courier = { url: courierUrl, apiKey, timeLimitMs: 5_000 };
const address = await listen(deliveryServer(courier), port);
console.log(`delivery: listening on ${address}, courier at ${courierUrl}`);
