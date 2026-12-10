// Emailing a quote (SV-10) is a background job. The cart answers at
// once that the job is queued, and the email goes later, when the job
// runs. The job's status says where it is: queued, sending, then sent,
// or failed with the problem.

import { randomBytes } from "node:crypto";

export type QuoteEmailStatus = "queued" | "sending" | "sent" | "failed";

export type QuoteEmailJob = {
  id: string;
  email: string;
  status: QuoteEmailStatus;
  // Why a failed job failed, in the mail server's words
  problem?: string;
};

// The quote as a file to attach: its name and its bytes
export type QuoteFile = { fileName: string; content: Uint8Array };

// Sends one quote by email. It throws when the email cannot go.
export type SendQuote = (email: string, quote: QuoteFile) => Promise<void>;

// Without a mail server no quote email can go: each job fails, and its
// status says why
export const noMailServer: SendQuote = async () => {
  throw new Error("No mail server is set up for quotes");
};

export type QuoteEmailRequest = { email: string } | { problem: string };

// Reads the address from a request's body: text with an @ in it
export function readQuoteEmail(body: unknown): QuoteEmailRequest {
  const email = (body as { email?: unknown } | undefined)?.email;
  if (typeof email !== "string" || !email.includes("@")) {
    return { problem: "Send the address as email, with an @ in it" };
  }
  return { email };
}

export type QuoteEmailJobs = {
  start(email: string, makeQuote: () => Promise<QuoteFile>): QuoteEmailJob;
  find(id: string): QuoteEmailJob | undefined;
};

// The jobs, kept in memory: a restart of the service forgets them, as
// it forgets the shop's settings. Each job waits `workMs` before its
// work, as a job waits behind others in a real queue.
export function quoteEmailJobs(
  sendQuote: SendQuote,
  workMs: number,
): QuoteEmailJobs {
  const jobs = new Map<string, QuoteEmailJob>();

  async function run(
    job: QuoteEmailJob,
    makeQuote: () => Promise<QuoteFile>,
  ) {
    job.status = "sending";
    try {
      await sendQuote(job.email, await makeQuote());
      job.status = "sent";
    } catch (failure) {
      job.status = "failed";
      job.problem = failure instanceof Error ? failure.message : "Unknown";
    }
  }

  return {
    start(email, makeQuote) {
      const job: QuoteEmailJob = {
        id: randomBytes(9).toString("base64url"),
        email,
        status: "queued",
      };
      jobs.set(job.id, job);
      // The job runs after the answer has gone back to the customer. It
      // never throws: a failure is written into the job's status.
      setTimeout(() => {
        void run(job, makeQuote);
      }, workMs);
      return { ...job };
    },
    find(id) {
      const job = jobs.get(id);
      return job === undefined ? undefined : { ...job };
    },
  };
}
