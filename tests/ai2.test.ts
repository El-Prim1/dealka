import { test } from "node:test";
import assert from "node:assert/strict";
import rawFeed from "../data/feed.json";
import {
  AI2_JSON_SCHEMA,
  AI2_MAX_CANDIDATES,
  buildAi2Messages,
  callAi2,
  filterWithAi2,
  parseAi2Json,
  validateAi2Answer,
} from "../lib/ai2";
import type { AiErrorLogEntry } from "../lib/aiErrorLog";
import { validateFeed } from "../lib/feed";
import { parseQuery } from "../lib/query";
import { searchProducts } from "../lib/search";
import type { Product } from "../lib/types";

const feedResult = validateFeed(rawFeed);
assert.equal(feedResult.ok, true, `feed must be valid: ${feedResult.errors.join("; ")}`);
const feed = feedResult.products;

const GROQ_ENV = { GROQ_API_KEY: "gsk_groqSecretKey123456" };

function okResponse(text: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function product(index: number, overrides: Partial<Product> = {}): Product {
  return {
    id: `p-${index}`,
    title: `Увлажнитель воздуха ${index}`,
    brand: "Brand",
    seller: "Seller",
    store: "Kaspi",
    price: 10000 + index,
    rating: 4.5,
    reviews: 20,
    url: `https://kaspi.kz/shop/p/${index}/`,
    image: null,
    delivery: "завтра",
    specs: [{ name: "Долив", value: "сверху" }],
    description: "",
    partner: false,
    ...overrides,
  };
}

const ids = (products: Product[]) => products.map((p) => p.id);

test("3.3: schema, 36 candidate cap and the prompt (no sorting, keep only)", () => {
  assert.equal(AI2_MAX_CANDIDATES, 36);
  assert.deepEqual(AI2_JSON_SCHEMA.required, ["keep"]);
  assert.equal(AI2_JSON_SCHEMA.additionalProperties, false);

  const many = Array.from({ length: 40 }, (_, i) => product(i + 1));
  const parsed = parseQuery("увлажнитель до 25 000 ₸");
  const messages = buildAi2Messages("увлажнитель до 25 000 ₸", parsed, many);

  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "system");
  assert.ok(messages[0].content.includes("keep"));
  assert.ok(messages[0].content.includes("Не сортируй"));
  assert.ok(messages[0].content.includes("бренды"));
  assert.equal(messages[1].role, "user");

  const user = messages[1].content;
  assert.ok(user.includes("увлажнитель до 25 000 ₸"));
  assert.ok(user.includes("p-1"));
  assert.ok(user.includes("p-36"));
  assert.ok(!user.includes("p-37"));
  assert.ok(!user.includes("p-40"));
  assert.ok(user.includes("Максимальная цена: 25000 ₸"));
});

test("3.3: valid JSON is accepted from plain text, a code fence and surrounding words", () => {
  const json = '{"keep":["p-1","p-2"]}';
  for (const text of [json, "```json\n" + json + "\n```", `Вот ответ: ${json} — готово`]) {
    const result = parseAi2Json(text, ["p-1", "p-2", "p-3"]);
    assert.equal(result.ok, true, text);
    if (result.ok) assert.deepEqual(result.keep, ["p-1", "p-2"]);
  }

  // Unknown ids are ignored, duplicates are removed.
  const checked = validateAi2Answer({ keep: ["p-1", "p-1", "p-999"] }, ["p-1", "p-2"]);
  assert.equal(checked.ok, true);
  if (checked.ok) assert.deepEqual(checked.keep, ["p-1"]);
});

test("3.3: schema rejects broken answers", () => {
  const candidateIds = ["p-1", "p-2"];
  assert.equal(validateAi2Answer({ keep: ["p-1"] }, candidateIds).ok, true);

  const bad: [unknown, string][] = [
    [null, "object"],
    [["p-1"], "object"],
    [{ keep: ["p-1"], sorted: ["p-1"] }, "unknown field"],
    [{ drop: ["p-2"] }, "unknown field"],
    [{ keep: "p-1" }, "array"],
    [{ keep: [] }, "not be empty"],
    [{ keep: [1] }, "strings"],
    [{ keep: ["  "] }, "strings"],
    [{ keep: new Array(37).fill("p-1") }, "36 items"],
    [{ keep: ["p-999"] }, "no candidate ids"],
  ];
  for (const [value, hint] of bad) {
    const result = validateAi2Answer(value, candidateIds);
    assert.equal(result.ok, false, JSON.stringify(value));
    if (!result.ok) assert.ok(result.error.includes(hint), `${result.error} should include ${hint}`);
  }

  assert.equal(parseAi2Json("не json", candidateIds).ok, false);
  assert.equal(parseAi2Json("{broken", candidateIds).ok, false);
  assert.equal(parseAi2Json('["p-1"]', candidateIds).ok, false);
});

test("3.3: a valid AI answer removes junk but keeps the stage 2 order", async () => {
  const products = [product(1), product(2, { title: "Чехол для увлажнителя" }), product(3), product(4)];
  const parsed = parseQuery("увлажнитель");
  let sent = "";
  const fetchImpl: typeof fetch = async (_input, init) => {
    sent = String(init?.body);
    // The model even returns ids in a different order: the result must stay in stage 2 order.
    return okResponse('{"keep":["p-3","p-1"]}');
  };

  const result = await filterWithAi2("увлажнитель", parsed, products, {
    env: GROQ_ENV,
    fetchImpl,
    logger: () => {},
  });

  assert.equal(result.source, "ai");
  assert.equal(result.provider, "groq");
  assert.deepEqual(ids(result.products), ["p-1", "p-3"]);
  assert.deepEqual(result.dropped, ["p-2", "p-4"]);
  assert.ok(sent.includes("p-1"));
  assert.ok(sent.includes("Чехол для увлажнителя"));
});

test("3.3: only the first 36 candidates go to AI #2; the rest stay after them", async () => {
  const products = Array.from({ length: 40 }, (_, i) => product(i + 1));
  const parsed = parseQuery("увлажнитель");
  let sent = "";
  const keep = ["p-2", "p-1"];
  const fetchImpl: typeof fetch = async (_input, init) => {
    sent = String(init?.body);
    return okResponse(JSON.stringify({ keep }));
  };

  const result = await filterWithAi2("увлажнитель", parsed, products, {
    env: GROQ_ENV,
    fetchImpl,
    logger: () => {},
  });

  assert.equal(result.source, "ai");
  assert.ok(!sent.includes("p-37"));
  assert.deepEqual(ids(result.products), ["p-1", "p-2", ...Array.from({ length: 4 }, (_, i) => `p-${37 + i}`)]);
  assert.equal(result.dropped.length, 34);
  assert.ok(!result.dropped.includes("p-37"));
});

test("3.3: no keys, provider errors or invalid JSON fall back to stage 2 (products unchanged)", async () => {
  const products = [product(1), product(2), product(3)];
  const parsed = parseQuery("увлажнитель");
  const query = "увлажнитель";
  const cases: { env: Record<string, string>; fetchImpl: typeof fetch; hint: string }[] = [
    { env: {}, fetchImpl: async () => okResponse('{"keep":["p-1"]}'), hint: "No LLM provider is configured" },
    {
      env: GROQ_ENV,
      fetchImpl: async () => new Response("server error", { status: 500 }),
      hint: "All LLM providers failed",
    },
    { env: GROQ_ENV, fetchImpl: async () => okResponse('{"keep":[]}'), hint: "keep must not be empty" },
    { env: GROQ_ENV, fetchImpl: async () => okResponse("не json"), hint: "not a JSON object" },
    { env: GROQ_ENV, fetchImpl: async () => okResponse('{"drop":["p-1"]}'), hint: "unknown field" },
  ];

  for (const { env, fetchImpl, hint } of cases) {
    const logs: string[] = [];
    const entries: AiErrorLogEntry[] = [];
    const result = await filterWithAi2(query, parsed, products, {
      env,
      fetchImpl,
      logger: (line) => logs.push(line),
      logError: (entry) => entries.push(entry),
    });
    assert.equal(result.source, "fallback", hint);
    assert.deepEqual(ids(result.products), ["p-1", "p-2", "p-3"]);
    assert.deepEqual(result.dropped, []);
    assert.ok(result.error?.includes(hint), `${result.error} should include ${hint}`);
    assert.ok(logs.some((line) => line.includes("[ai2] fallback")), hint);
    assert.ok(entries.every((entry) => entry.stage === "ai2"), hint);
    assert.ok(entries.some((entry) => entry.event === "fallback"), hint);
    assert.ok(!logs.join("\n").includes(GROQ_ENV.GROQ_API_KEY), "no secrets in logs");
  }

  // Provider failure and invalid answer are logged for task 3.7.
  const entries: AiErrorLogEntry[] = [];
  await filterWithAi2(query, parsed, products, {
    env: GROQ_ENV,
    fetchImpl: async () => new Response("server error", { status: 500 }),
    logger: () => {},
    logError: (entry) => entries.push(entry),
  });
  assert.ok(entries.some((entry) => entry.event === "provider_failed" && entry.provider === "groq"));

  const invalidEntries: AiErrorLogEntry[] = [];
  await filterWithAi2(query, parsed, products, {
    env: GROQ_ENV,
    fetchImpl: async () => okResponse('{"keep":[]}'),
    logger: () => {},
    logError: (entry) => invalidEntries.push(entry),
  });
  assert.ok(invalidEntries.some((entry) => entry.event === "invalid_answer" && entry.provider === "groq"));
});

test("3.3: a hanging provider is aborted by the time limit and the fallback is fast", async () => {
  const products = [product(1), product(2)];
  const parsed = parseQuery("увлажнитель");
  let aborted = 0;
  const hangingFetch: typeof fetch = (_input, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        aborted += 1;
        reject(new Error("aborted"));
      });
    });

  const started = Date.now();
  const result = await filterWithAi2("увлажнитель", parsed, products, {
    env: GROQ_ENV,
    fetchImpl: hangingFetch,
    providerTimeoutMs: 5000,
    totalTimeoutMs: 40,
    logger: () => {},
  });

  assert.ok(Date.now() - started < 1500, "fallback must not wait for provider timeouts");
  assert.equal(aborted, 1);
  assert.equal(result.source, "fallback");
  assert.deepEqual(ids(result.products), ["p-1", "p-2"]);
});

test("3.3: a single candidate is not sent to AI #2", async () => {
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    return okResponse('{"keep":["p-1"]}');
  };
  const result = await filterWithAi2("увлажнитель", parseQuery("увлажнитель"), [product(1)], {
    env: GROQ_ENV,
    fetchImpl,
    logger: () => {},
  });
  assert.equal(called, false);
  assert.equal(result.source, "fallback");
  assert.deepEqual(ids(result.products), ["p-1"]);
});

test("3.3: callAi2 throws on a failed router", async () => {
  await assert.rejects(
    callAi2("увлажнитель", parseQuery("увлажнитель"), [product(1), product(2)], {
      env: GROQ_ENV,
      fetchImpl: async () => new Response("server error", { status: 500 }),
      logger: () => {},
    }),
  );
});

test("3.3: filterWithAi2 runs on real feed search results and keeps their order", async () => {
  const query = "тихий увлажнитель для спальни, долив сверху, до 25 000 ₸";
  const parsed = parseQuery(query);
  const base = searchProducts(feed, query).products;
  assert.ok(base.length >= 3);

  // AI marks the first and the last product as junk; the order of the rest stays.
  const keep = base.filter((_, index) => index !== 0 && index !== base.length - 1).map((p) => p.id);
  const result = await filterWithAi2(query, parsed, base, {
    env: GROQ_ENV,
    fetchImpl: async () => okResponse(JSON.stringify({ keep })),
    logger: () => {},
  });

  assert.equal(result.source, "ai");
  assert.deepEqual(ids(result.products), ids(base.slice(1, -1)));
  assert.deepEqual(result.dropped, [base[0].id, base[base.length - 1].id]);
});
