// How the cart sends a quote by email (SV-10): the PDF file attached to
// an email, through a mail server it reaches by SMTP (Simple Mail
// Transfer Protocol), as the sign-in service sends its codes. In docker
// compose that is Mailpit, which keeps every email and sends none on.

import { createTransport } from "nodemailer";
import type { SendQuote } from "./quote-emails.ts";

export type MailServer = { host: string; port: number };

export function quoteMailerFor(server: MailServer): SendQuote {
  const transport = createTransport({
    host: server.host,
    port: server.port,
    secure: false,
    // A mail server that does not answer fails the job within 5 seconds
    // each, not after nodemailer's own limits of up to 10 minutes
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 5_000,
    dnsTimeout: 5_000,
  });
  return async (email, quote) => {
    await transport.sendMail({
      from: "ShopLab <no-reply@shoplab.example>",
      to: email,
      subject: "Your ShopLab quote",
      text: "Your quote is attached. Its prices hold for 7 days.\n",
      attachments: [
        {
          filename: quote.fileName,
          content: Buffer.from(quote.content),
          contentType: "application/pdf",
        },
      ],
    });
  };
}
