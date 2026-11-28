import { test } from "node:test";
import assert from "node:assert/strict";
import { api, ApiError } from "./api";
test("session writes send CSRF and same-origin credentials; authorization failures are surfaced", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init?: RequestInit }[] = [];
  try {
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(
        JSON.stringify(
          calls.length === 1
            ? { csrfToken: "test-token", user: null }
            : { revision: 1 },
        ),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };
    await api("auth/session/");
    await api("workspace/", "PUT", { revision: 0 });
    assert.equal(calls[1].url, "/api/workspace/");
    assert.equal(calls[1].init?.credentials, "same-origin");
    assert.equal(
      (calls[1].init?.headers as Record<string, string>)["X-CSRFToken"],
      "test-token",
    );
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ detail: "Not authorized" }), {
        status: 403,
      });
    await assert.rejects(
      () => api("workspace/"),
      (error) => error instanceof ApiError && error.status === 403,
    );
    globalThis.fetch = async () => {
      throw new TypeError("offline");
    };
    await assert.rejects(
      () => api("workspace/"),
      (error) => error instanceof ApiError && error.status === 0,
    );
  } finally {
    globalThis.fetch = original;
  }
});
