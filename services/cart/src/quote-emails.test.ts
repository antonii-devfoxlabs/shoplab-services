import { afterEach, describe, expect, test, vi } from "vitest";
import {
  noMailServer,
  quoteEmailJobs,
  readQuoteEmail,
  type QuoteFile,
} from "./quote-emails.ts";

const quote: QuoteFile = {
  fileName: "shoplab-quote-2026-12-10.pdf",
  content: new Uint8Array([37, 80, 68, 70]),
};

afterEach(() => {
  vi.useRealTimers();
});

describe("a quote email's request", () => {
  test("takes an address with an @ in it", { tags: ["SV-10"] }, () => {
    expect(readQuoteEmail({ email: "kofi@example.com" })).toEqual({
      email: "kofi@example.com",
    });
  });

  test("refuses anything else", { tags: ["SV-10"] }, () => {
    for (const body of [undefined, {}, { email: 42 }, { email: "kofi" }]) {
      expect(readQuoteEmail(body)).toEqual({
        problem: "Send the address as email, with an @ in it",
      });
    }
  });
});

describe("a quote email's job", () => {
  test(
    "is pending at once, and sent once its work is done",
    { tags: ["SV-10"] },
    async () => {
      vi.useFakeTimers();
      const sent: string[] = [];
      const jobs = quoteEmailJobs(async (email, file) => {
        sent.push(`${email} ${file.fileName}`);
      }, 2000);

      const job = jobs.start("kofi@example.com", async () => quote);

      expect(job.status).toBe("pending");
      await vi.advanceTimersByTimeAsync(1999);
      expect(jobs.find(job.id)?.status).toBe("pending");
      await vi.advanceTimersByTimeAsync(1);
      expect(jobs.find(job.id)?.status).toBe("sent");
      expect(sent).toEqual(["kofi@example.com shoplab-quote-2026-12-10.pdf"]);
    },
  );

  test(
    "stays pending while its email is on its way",
    { tags: ["SV-10"] },
    async () => {
      vi.useFakeTimers();
      const jobs = quoteEmailJobs(() => new Promise(() => {}), 0);

      const job = jobs.start("kofi@example.com", async () => quote);
      await vi.advanceTimersByTimeAsync(0);

      expect(jobs.find(job.id)?.status).toBe("pending");
    },
  );

  test("that cannot send says why", { tags: ["SV-10"] }, async () => {
    vi.useFakeTimers();
    const jobs = quoteEmailJobs(noMailServer, 0);

    const job = jobs.start("kofi@example.com", async () => quote);
    await vi.advanceTimersByTimeAsync(0);

    expect(jobs.find(job.id)).toEqual({
      id: job.id,
      email: "kofi@example.com",
      status: "failed",
      problem: "No mail server is set up for quotes",
    });
  });

  test("nobody started has no status", { tags: ["SV-10"] }, () => {
    expect(quoteEmailJobs(noMailServer, 0).find("no-such-job")).toBe(
      undefined,
    );
  });
});
