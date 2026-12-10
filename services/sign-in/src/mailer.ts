// How the sign-in service sends a code: an email, through a mail server
// it reaches by SMTP (Simple Mail Transfer Protocol). In production that is
// the shop's mail provider. In docker compose it is Mailpit, which keeps
// every email in one inbox and sends none on.

import { createTransport } from "nodemailer";

export type MailServer = { host: string; port: number };

export type SendCode = (email: string, code: string) => Promise<void>;

export function mailerFor(server: MailServer): SendCode {
  const transport = createTransport({
    host: server.host,
    port: server.port,
    secure: false,
  });
  return async (email, code) => {
    await transport.sendMail({
      from: "ShopLab <no-reply@shoplab.example>",
      to: email,
      subject: "Your ShopLab sign-in code",
      text: `Your sign-in code is ${code}.\nIt works once, for 10 minutes.\n`,
    });
  };
}
