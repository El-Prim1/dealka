import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AI_RATE_LIMIT,
  AI_RATE_WINDOW_SECONDS,
  checkRateLimit,
  clientIpFromHeaders,
  rateLimitKey,
} from "../lib/rateLimit";

const UPSTASH_ENV = {
  UPSTASH_REDIS_REST_URL: "https://eu1-test.upstash.io/",
  UPSTASH_REDIS_REST_TOKEN: "upstash-token-123456",
};

test("3.5: limit is 12 requests per hour", () => {
  assert.equal(AI_RATE_LIMIT, 12);
  assert.equal(AI_RATE_WINDOW_SECONDS, 3600);
  assert.equal(rateLimitKey("203.0.113.7"), "dealka:ratelimit:v1:203.0.113.7");
});

test("3.5: limit is off without Upstash keys", async () => {
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    return new Response(JSON.stringify([{ result: 999 }]), { status: 200 });
  };
  const result = await checkRateLimit("203.0.113.7", { env: {}, fetchImpl });
  assert.equal(called, false);
  assert.equal(result.enabled, false);
  assert.equal(result.allowed, true);
});

test("3.5: counts the request per IP with an hourly window", async () => {
  const calls: { url: string; method: string; auth: string; body: string }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      auth: (init?.headers as Record<string, string>)?.Authorization ?? "",
      body: String(init?.body ?? ""),
    });
    return new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 });
  };

  const result = await checkRateLimit("203.0.113.7", { env: UPSTASH_ENV, fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://eu1-test.upstash.io/pipeline");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].auth, "Bearer upstash-token-123456");
  assert.deepEqual(JSON.parse(calls[0].body), [
    ["INCR", "dealka:ratelimit:v1:203.0.113.7"],
    ["EXPIRE", "dealka:ratelimit:v1:203.0.113.7", 3600, "NX"],
  ]);
  assert.equal(result.enabled, true);
  assert.equal(result.allowed, true);
  assert.equal(result.remaining, 11);
});

test("3.5: 12th request is allowed, 13th is not (search goes on without AI)", async () => {
  const fetchWithCount = (count: number): typeof fetch => async () =>
    new Response(JSON.stringify([{ result: count }, { result: 1 }]), { status: 200 });

  const twelfth = await checkRateLimit("203.0.113.7", { env: UPSTASH_ENV, fetchImpl: fetchWithCount(12) });
  assert.equal(twelfth.allowed, true);
  assert.equal(twelfth.remaining, 0);

  const thirteenth = await checkRateLimit("203.0.113.7", { env: UPSTASH_ENV, fetchImpl: fetchWithCount(13) });
  assert.equal(thirteenth.enabled, true);
  assert.equal(thirteenth.allowed, false);
  assert.equal(thirteenth.remaining, 0);
});

test("3.5: Redis errors let the request pass and never throw", async () => {
  const status500: typeof fetch = async () => new Response("no", { status: 500 });
  const networkDown: typeof fetch = async () => {
    throw new Error("network down");
  };
  const badPayload: typeof fetch = async () => new Response(JSON.stringify({ oops: true }), { status: 200 });

  for (const fetchImpl of [status500, networkDown, badPayload]) {
    const result = await checkRateLimit("203.0.113.7", { env: UPSTASH_ENV, fetchImpl });
    assert.equal(result.allowed, true);
    assert.equal(result.enabled, false);
  }
});

test("3.5: IP comes from x-forwarded-for first, then x-real-ip", () => {
  assert.equal(
    clientIpFromHeaders(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "x-real-ip": "198.51.100.2" })),
    "203.0.113.7",
  );
  assert.equal(clientIpFromHeaders(new Headers({ "x-real-ip": "198.51.100.2" })), "198.51.100.2");
  assert.equal(clientIpFromHeaders(new Headers()), null);
});
