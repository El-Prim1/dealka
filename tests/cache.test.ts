import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_CACHE_TTL_SECONDS, aiCacheKey, getAiCache, parseQueryWithCache, setAiCache } from "../lib/cache";

const UPSTASH_ENV = {
  UPSTASH_REDIS_REST_URL: "https://eu1-test.upstash.io/",
  UPSTASH_REDIS_REST_TOKEN: "upstash-token-123456",
  GROQ_API_KEY: "gsk_groqSecretKey123456",
};

// Answer in the LLM JSON shape (stored in Redis as text).
const AI_ANSWER = {
  keywords: ["увлажнитель"],
  must_have: ["долив сверху"],
  max_price: 25000,
  currency: "KZT" as const,
};

// The same answer in the validated AiQuery shape (returned by the cache).
const AI_QUERY = {
  keywords: ["увлажнитель"],
  mustHave: ["долив сверху"],
  maxPrice: 25000,
  currency: "KZT" as const,
};

test("3.6: cache key uses normalized query, currency and language; TTL is 6-12 hours", () => {
  const base = aiCacheKey("увлажнитель воздуха до 25000", "KZT", "RU");
  assert.ok(base.includes("увлажнитель воздуха до 25000"));
  assert.ok(base.includes(":KZT:RU"));
  assert.notEqual(base, aiCacheKey("увлажнитель воздуха до 25000", "RUB", "RU"));
  assert.notEqual(base, aiCacheKey("увлажнитель воздуха до 25000", "KZT", "EN"));
  assert.ok(AI_CACHE_TTL_SECONDS >= 6 * 3600 && AI_CACHE_TTL_SECONDS <= 12 * 3600);
});

test("3.6: cache is off without Upstash keys", async () => {
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    return new Response(JSON.stringify({ result: JSON.stringify(AI_ANSWER) }), { status: 200 });
  };
  assert.equal(await getAiCache("k", { env: {}, fetchImpl }), null);
  await setAiCache("k", AI_QUERY, { env: {}, fetchImpl });
  assert.equal(called, false);
});

test("3.6: set sends the answer with TTL and get reads it back", async () => {
  const calls: { url: string; method: string; auth: string; body: string | null }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const auth = (init?.headers as Record<string, string>)?.Authorization ?? "";
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      auth,
      body: init?.body ? String(init.body) : null,
    });
    return new Response(JSON.stringify({ result: JSON.stringify(AI_ANSWER) }), { status: 200 });
  };

  const key = aiCacheKey("увлажнитель", "KZT", "RU");
  await setAiCache(key, AI_QUERY, { env: UPSTASH_ENV, fetchImpl });
  const got = await getAiCache(key, { env: UPSTASH_ENV, fetchImpl });

  assert.equal(calls[0].method, "POST");
  assert.equal(
    calls[0].url,
    `https://eu1-test.upstash.io/set/${encodeURIComponent(key)}?EX=${AI_CACHE_TTL_SECONDS}`,
  );
  assert.equal(calls[0].auth, "Bearer upstash-token-123456");
  assert.deepEqual(JSON.parse(calls[0].body!), AI_QUERY);
  assert.equal(calls[1].method, "GET");
  assert.equal(calls[1].url, `https://eu1-test.upstash.io/get/${encodeURIComponent(key)}`);
  assert.deepEqual(got, AI_QUERY);
});

test("3.6: cache errors and bad stored data return null and never throw", async () => {
  const env = UPSTASH_ENV;
  assert.equal(await getAiCache("k", { env, fetchImpl: async () => new Response("no", { status: 500 }) }), null);
  assert.equal(
    await getAiCache("k", { env, fetchImpl: async () => new Response(JSON.stringify({ result: null }), { status: 200 }) }),
    null,
  );
  assert.equal(
    await getAiCache("k", {
      env,
      fetchImpl: async () => new Response(JSON.stringify({ result: '{"keywords":[]}' }), { status: 200 }),
    }),
    null,
  );
  assert.equal(
    await getAiCache("k", {
      env,
      fetchImpl: async () => {
        throw new Error("network down");
      },
    }),
    null,
  );
  await setAiCache("k", AI_QUERY, {
    env,
    fetchImpl: async () => {
      throw new Error("network down");
    },
  });
});

test("3.6: a repeated query answers from the cache without calling the LLM", async () => {
  let llmCalls = 0;
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("upstash")) {
      if (url.includes("/get/")) return new Response(JSON.stringify({ result: null }), { status: 200 });
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }
    llmCalls += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(AI_ANSWER) } }] }), {
      status: 200,
    });
  };

  const options = { env: UPSTASH_ENV, fetchImpl, logger: () => {} };
  const first = await parseQueryWithCache("увлажнитель до 25 000 ₸", "KZT", "RU", options);
  assert.equal(first.source, "ai");
  assert.equal(first.provider, "groq");
  assert.equal(first.cached, undefined);
  assert.equal(llmCalls, 1);

  // Second call: the cache now has the answer (same fake Upstash in this test).
  const saved = JSON.stringify(AI_ANSWER);
  const cachedFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("upstash")) {
      if (url.includes("/get/")) return new Response(JSON.stringify({ result: saved }), { status: 200 });
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }
    llmCalls += 1;
    return new Response("should not call llm", { status: 500 });
  };
  const second = await parseQueryWithCache("увлажнитель до 25 000 ₸", "KZT", "RU", {
    env: UPSTASH_ENV,
    fetchImpl: cachedFetch,
    logger: () => {},
  });
  assert.equal(second.source, "ai");
  assert.equal(second.provider, "cache");
  assert.equal(second.cached, true);
  assert.equal(llmCalls, 1);
  assert.deepEqual(second.parsed.keywords, ["увлажнитель"]);
  assert.equal(second.parsed.maxPriceKzt, 25000);
  assert.deepEqual(second.parsed.constraints.map((c) => c.id), ["top-fill"]);
});

test("3.6: a fallback answer is not saved to the cache", async () => {
  const sets: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("upstash")) {
      if (url.includes("/get/")) return new Response(JSON.stringify({ result: null }), { status: 200 });
      sets.push(url);
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }
    return new Response("rate limit", { status: 429 });
  };

  const result = await parseQueryWithCache("ноутбук", "KZT", "RU", {
    env: UPSTASH_ENV,
    fetchImpl,
    logger: () => {},
  });
  assert.equal(result.source, "fallback");
  assert.equal(sets.length, 0);
});
