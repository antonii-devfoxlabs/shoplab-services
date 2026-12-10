import { listen } from "../../../packages/http/src/http.ts";
import { mailerFor } from "./mailer.ts";
import { signInServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3575);
const mailHost = process.env.MAIL_HOST;
const mailPort = process.env.MAIL_PORT;

// No default on purpose. A default would be a real mail server, and a run
// that forgot the setting would email real people.
if (mailHost === undefined || mailPort === undefined) {
  throw new Error("Set MAIL_HOST and MAIL_PORT: the mail server to send by");
}

const sendCode = mailerFor({ host: mailHost, port: Number(mailPort) });
const address = await listen(signInServer(sendCode), port);
console.log(`sign-in: listening on ${address}, mail by ${mailHost}`);
