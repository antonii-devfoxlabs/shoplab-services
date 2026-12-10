import pg from "pg";
import { listen } from "../../../packages/http/src/http.ts";
import { memoryCartStore } from "./cart-store.ts";
import {
  createCartTables,
  postgresCartStore,
} from "./postgres-cart-store.ts";
import { noMailServer, quoteEmailJobs } from "./quote-emails.ts";
import { quoteMailerFor } from "./quote-mailer.ts";
import { cartServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3572);
const catalogueUrl = process.env.CATALOGUE_URL ?? "http://localhost:3571";
const databaseUrl = process.env.DATABASE_URL;
const mailHost = process.env.MAIL_HOST;
const mailPort = Number(process.env.MAIL_PORT ?? 1025);
// How long a quote email's job waits before its work (SV-10)
const quoteEmailWorkMs = Number(process.env.QUOTE_EMAIL_WORK_MS ?? 2000);

// With DATABASE_URL the carts outlive a restart; without it they live
// in memory, which is enough to run the cart on its own
let store = memoryCartStore();
if (databaseUrl !== undefined) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  await createCartTables(pool);
  store = postgresCartStore(pool);
}

// Without MAIL_HOST, every quote email's job fails and says why
const sendQuote =
  mailHost === undefined
    ? noMailServer
    : quoteMailerFor({ host: mailHost, port: mailPort });
const quoteEmails = quoteEmailJobs(sendQuote, quoteEmailWorkMs);

const address = await listen(
  cartServer(catalogueUrl, store, quoteEmails),
  port,
);
const keptIn = databaseUrl === undefined ? "memory" : "Postgres";
console.log(
  `cart: listening on ${address}, catalogue at ${catalogueUrl}, ` +
    `carts kept in ${keptIn}`,
);
