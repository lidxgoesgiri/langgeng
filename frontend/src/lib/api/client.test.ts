import { afterEach, expect, it, vi } from "vitest";

import { api } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("checks the escaped JSON size before sending a CSV", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(api.validate('"'.repeat(2_200_000))).rejects.toMatchObject({ code: "CSV_TOO_LARGE" });
  expect(fetch).not.toHaveBeenCalled();
});

it("recognizes a non-JSON 413 from the hosting platform", async () => {
  vi.stubGlobal("fetch", async () => new Response("Too large", { status: 413 }));
  await expect(api.validate("csv")).rejects.toMatchObject({ code: "CSV_TOO_LARGE", status: 413 });
});

it("distinguishes server timeouts from caller cancellation", async () => {
  vi.stubGlobal("fetch", async (_url: string, { signal }: RequestInit) => signal?.throwIfAborted());
  const caller = new AbortController();
  caller.abort();
  await expect(api.validate("csv", caller.signal)).rejects.toMatchObject({ name: "AbortError" });
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort(new DOMException("Expired", "TimeoutError")));
  await expect(api.validate("csv")).rejects.toMatchObject({ code: "NETWORK" });
});
