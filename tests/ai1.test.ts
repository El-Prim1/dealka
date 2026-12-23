import { test } from "node:test";
import assert from "node:assert/strict";
import rawFeed from "../data/feed.json";
import { validateFeed } from "../lib/feed";
import {
  AI1_JSON_SCHEMA,
  aiQueryToParsed,
  buildAi1Messages,
  callAi1,
  parseAiQueryJson,
  parseQueryWithAi,
  validateAiQuery,
} from "../lib/ai1";
import { LlmError } from "../lib/llm";
import { constraintsFromLabels, parseQuery } from "../lib/query";
import { matchesConstraints, searchParsed, searchProducts, withinBudget } from "../lib/search";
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

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p-1",
    title: "Увлажнитель воздуха, 4 л, тихий, долив сверху, для спальни",
    brand: "Brand",
    seller: "Seller",
    store: "Kaspi",
    price: 10000,
    rating: 4.5,
    reviews: 20,
    url: "https://kaspi.kz/shop/p/1/",
    image: null,
    delivery: "завтра",
    specs: [{ name: "Долив", value: "сверху" }],
    description: "",
    partner: false,
    ...overrides,
  };
}

test("3.2: schema declares the four fields and the prompt asks for strict JSON", () => {
  assert.deepEqual(AI1_JSON_SCHEMA.required, ["keywords", "must_have", "max_price", "currency"]);
  assert.equal(AI1_JSON_SCHEMA.additionalProperties, false);

  const messages = buildAi1Messages("тихий увлажнитель до 25 000 ₸");
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "system");
  assert.ok(messages[0].content.includes("keywords"));
  assert.ok(messages[0].content.includes("must_have"));
  assert.ok(messages[0].content.includes("max_price"));
  assert.ok(messages[0].content.includes("currency"));
  assert.equal(messages[1].role, "user");
  assert.equal(messages[1].content, "тихий увлажнитель до 25 000 ₸");
});

test("3.2: valid JSON is accepted from plain text, a code fence and surrounding words", () => {
  const json =
    '{"keywords":["Увлажнитель","воздуха"],"must_have":["Долив СВЕРХУ","размер 29"],"max_price":25000,"currency":"kzt"}';

  for (const text of [json, "```json\n" + json + "\n```", `Вот ответ: ${json} — готово`]) {
    const result = parseAiQueryJson(text);
    assert.equal(result.ok, true, text);
    if (!result.ok) continue;
    assert.deepEqual(result.value, {
      keywords: ["увлажнитель", "воздуха"],
      mustHave: ["долив сверху", "размер 29"],
      maxPrice: 25000,
      currency: "KZT",
    });
  }

  const empty = parseAiQueryJson('{"keywords":["ноутбук"],"must_have":[],"max_price":null,"currency":null}');
  assert.equal(empty.ok, true);
  if (empty.ok) assert.deepEqual(empty.value, {
    keywords: ["ноутбук"],
    mustHave: [],
    maxPrice: null,
    currency: null,
  });
});

test("3.2: schema rejects broken answers", () => {
  const good = {
    keywords: ["ноутбук"],
    must_have: [],
    max_price: 450000,
    currency: "KZT",
  };
  assert.equal(validateAiQuery(good).ok, true);

  const bad: [unknown, string][] = [
    [null, "object"],
    [[], "object"],
    [{ ...good, extra: 1 }, "unknown field"],
    [{ keywords: ["a"], must_have: [], max_price: 1 }, "missing field"],
    [{ ...good, keywords: [] }, "not be empty"],
    [{ ...good, keywords: "ноутбук" }, "array"],
    [{ ...good, keywords: [1] }, "strings"],
    [{ ...good, keywords: ["   "] }, "empty"],
    [{ ...good, keywords: new Array(9).fill("слово") }, "8 items"],
    [{ ...good, keywords: ["для"] }, "no search words"],
    [{ ...good, must_have: "кот" }, "array"],
    [{ ...good, must_have: [null] }, "strings"],
    [{ ...good, must_have: new Array(11).fill("кот") }, "10 items"],
    [{ ...good, max_price: "25000" }, "positive number"],
    [{ ...good, max_price: 0 }, "positive number"],
    [{ ...good, max_price: -5 }, "positive number"],
    [{ ...good, currency: "USD" }, "KZT, RUB"],
    [{ ...good, currency: 123 }, "KZT, RUB"],
  ];
  for (const [value, hint] of bad) {
    const result = validateAiQuery(value);
    assert.equal(result.ok, false, JSON.stringify(value));
    if (!result.ok) assert.ok(result.error.includes(hint), `${result.error} should include ${hint}`);
  }

  assert.equal(parseAiQueryJson("не json").ok, false);
  assert.equal(parseAiQueryJson("{broken").ok, false);
  assert.equal(parseAiQueryJson('["array"]').ok, false);
});

test("3.2: keywords and must_have become a ParsedQuery usable by search", () => {
  const parsed = aiQueryToParsed(
    "тихий увлажнитель для спальни, долив сверху, до 25 000 ₸",
    {
      keywords: ["увлажнитель"],
      mustHave: ["тихий для спальни", "долив сверху"],
      maxPrice: 25000,
      currency: "KZT",
    },
    "RUB",
  );

  assert.deepEqual(parsed.keywords, ["увлажнитель"]);
  assert.deepEqual(parsed.constraints.map((c) => c.id), ["quiet", "bedroom", "top-fill"]);
  assert.deepEqual(parsed.maxPrice, { amount: 25000, currency: "KZT" });
  assert.equal(parsed.maxPriceKzt, 25000);
  assert.equal(parsed.currency, "KZT");

  const topFill = { ...product(), title: "Увлажнитель, тихий, долив сверху, для спальни", specs: [] };
  const bottomFill = { ...product(), title: "Увлажнитель, тихий, долив снизу, для спальни", specs: [] };
  const noisy = { ...product(), title: "Увлажнитель, шумный, долив сверху, для спальни", specs: [] };
  const constraints = constraintsFromLabels(["тихий для спальни", "долив сверху"]);
  assert.equal(matchesConstraints(topFill, constraints), true);
  assert.equal(matchesConstraints(bottomFill, constraints), false);
  assert.equal(matchesConstraints(noisy, constraints), false);
  assert.equal(withinBudget({ ...product(), price: 27500 }, parsed.maxPriceKzt), true);
  assert.equal(withinBudget({ ...product(), price: 27501 }, parsed.maxPriceKzt), false);
});

test("3.2: currency rules — query currency wins, RUB converts to KZT, absent currency uses the switcher", () => {
  const rub = aiQueryToParsed("ноутбук до 50 000 ₽", {
    keywords: ["ноутбук"],
    mustHave: [],
    maxPrice: 50000,
    currency: "RUB",
  });
  assert.deepEqual(rub.maxPrice, { amount: 50000, currency: "RUB" });
  assert.equal(rub.maxPriceKzt, 270000);
  assert.equal(rub.currency, "RUB");

  const noCurrency = aiQueryToParsed(
    "ноутбук до 450 000",
    { keywords: ["ноутбук"], mustHave: [], maxPrice: 450000, currency: null },
    "RUB",
  );
  assert.deepEqual(noCurrency.maxPrice, { amount: 450000, currency: "RUB" });
  assert.equal(noCurrency.currency, undefined);

  // AI missed the currency, but the query text has it: the text wins over the switcher.
  const missed = aiQueryToParsed(
    "ноутбук до 50 000 ₽",
    { keywords: ["ноутбук"], mustHave: [], maxPrice: 50000, currency: null },
    "KZT",
  );
  assert.equal(missed.currency, "RUB");
  assert.equal(missed.maxPriceKzt, 270000);

  const noPrice = aiQueryToParsed("робот-пылесос, дома кот", {
    keywords: ["робот", "пылесос"],
    mustHave: ["дома кот"],
    maxPrice: null,
    currency: null,
  });
  assert.equal(noPrice.maxPrice, undefined);
  assert.deepEqual(noPrice.constraints.map((c) => c.id), ["pet"]);
});

test("3.2: sizes and unknown must_have labels become constraints", () => {
  const size = constraintsFromLabels(["размер 29"]);
  assert.deepEqual(size.map((c) => c.id), ["size-29"]);
  assert.equal(matchesConstraints(product({ title: "Камера 29 дюймов" }), size), true);
  assert.equal(matchesConstraints(product({ title: "Камера 26 дюймов" }), size), false);

  const bareSize = constraintsFromLabels(["29"]);
  assert.deepEqual(bareSize.map((c) => c.id), ["size-29"]);

  const generic = constraintsFromLabels(["тихая работа"]);
  assert.equal(generic.length, 1);
  assert.equal(matchesConstraints(product({ title: "Увлажнитель, тихая работа" }), generic), true);
  assert.equal(matchesConstraints(product({ title: "Увлажнитель, громкий" }), generic), false);

  const unknown = constraintsFromLabels(["подставка из дерева"]);
  assert.equal(matchesConstraints(product({ title: "Подставка из дерева для ноутбука" }), unknown), true);
  assert.equal(matchesConstraints(product({ title: "Подставка из пластика" }), unknown), false);

  assert.deepEqual(constraintsFromLabels(["", "для"]), []);
});

test("3.2: a valid AI answer is used and keeps the provider name", async () => {
  let sent = "";
  const fetchImpl: typeof fetch = async (_input, init) => {
    sent = String(init?.body);
    const content = JSON.stringify({
      keywords: ["камера", "велосипедной", "шины"],
      must_have: ["размер 29", "автомобильный ниппель"],
      max_price: 700,
      currency: "KZT",
    });
    return okResponse(content);
  };

  const result = await parseQueryWithAi("камера 29, ниппель AV, до 700 тенге", "KZT", {
    env: GROQ_ENV,
    fetchImpl,
    logger: () => {},
  });

  assert.equal(result.source, "ai");
  assert.equal(result.provider, "groq");
  assert.deepEqual(result.parsed.keywords, ["камера", "велосипедной", "шины"]);
  assert.deepEqual(result.parsed.constraints.map((c) => c.id), ["size-29", "auto-valve"]);
  assert.equal(result.parsed.maxPriceKzt, 700);
  assert.ok(sent.includes("камера 29, ниппель AV, до 700 тенге"));

  // The AI-parsed query finds the same tubes as the rule-based query.
  const aiConstraints = result.parsed.constraints;
  const matches = feed.filter(
    (item) =>
      item.title.toLowerCase().includes("камера") &&
      matchesConstraints(item, aiConstraints),
  );
  assert.ok(matches.length >= 5);
  assert.ok(matches.every((item) => !item.id.includes("-26-")));
});

test("3.2: router failure or invalid JSON falls back to the stage 2 parser", async () => {
  const logs: string[] = [];
  const query = "тихий увлажнитель для спальни, долив сверху, до 25 000 ₸";

  const noKeys = await parseQueryWithAi(query, "KZT", { env: {}, fetchImpl: async () => okResponse("x"), logger: (line) => logs.push(line) });
  assert.equal(noKeys.source, "fallback");
  assert.deepEqual(noKeys.parsed, parseQuery(query, "KZT"));
  assert.ok(logs.some((line) => line.includes("No LLM provider is configured")));

  const badLogs: string[] = [];
  const badJson = await parseQueryWithAi(query, "KZT", {
    env: GROQ_ENV,
    fetchImpl: async () => okResponse('{"keywords":["увлажнитель"],"must_have":[]}'),
    logger: (line) => badLogs.push(line),
  });
  assert.equal(badJson.source, "fallback");
  assert.deepEqual(badJson.parsed, parseQuery(query, "KZT"));
  assert.ok(badLogs.some((line) => line.includes("[ai1] groq returned invalid answer")));
  assert.ok(badLogs.some((line) => line.includes("[ai1] fallback to rule parser")));
  assert.ok(!badLogs.join("\n").includes(GROQ_ENV.GROQ_API_KEY));

  const providerLogs: string[] = [];
  const providerFail = await parseQueryWithAi(query, "KZT", {
    env: GROQ_ENV,
    fetchImpl: async () => new Response("server error", { status: 500 }),
    logger: (line) => providerLogs.push(line),
  });
  assert.equal(providerFail.source, "fallback");
  assert.deepEqual(providerFail.parsed, parseQuery(query, "KZT"));
  assert.ok(providerLogs.some((line) => line.includes("[llm] groq failed: HTTP 500")));

  await assert.rejects(
    callAi1(query, {
      env: GROQ_ENV,
      fetchImpl: async () => new Response("server error", { status: 500 }),
      logger: () => {},
    }),
    LlmError,
  );
});

test("3.4: total time limit aborts hanging providers and falls back quickly", async () => {
  const logs: string[] = [];
  let aborted = 0;
  const hangingFetch: typeof fetch = (_input, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        aborted += 1;
        reject(new Error("aborted"));
      });
    });
  const query = "тихий увлажнитель для спальни, долив сверху, до 25 000 ₸";
  const started = Date.now();

  const result = await parseQueryWithAi(query, "KZT", {
    env: { GROQ_API_KEY: GROQ_ENV.GROQ_API_KEY, CEREBRAS_API_KEY: "csk-cerebrasSecretKey123456" },
    fetchImpl: hangingFetch,
    providerTimeoutMs: 5000,
    totalTimeoutMs: 40,
    logger: (line) => logs.push(line),
  });

  assert.ok(Date.now() - started < 1500, "fallback must not wait for provider timeouts");
  assert.equal(aborted, 1);
  assert.equal(result.source, "fallback");
  assert.deepEqual(result.parsed, parseQuery(query, "KZT"));
  assert.ok(logs.some((line) => line.includes("[llm] groq failed: total time limit reached")));
  assert.ok(logs.some((line) => line.includes("[ai1] fallback to rule parser")));
});

test("3.4: AI parsed query runs through searchParsed and gives the same products as rules", async () => {
  const query = "камера для велосипедной шины 29, автомобильный ниппель до 700 ₸";
  const fetchImpl: typeof fetch = async () =>
    okResponse(
      JSON.stringify({
        keywords: ["камера", "велосипедной", "шины"],
        must_have: ["размер 29", "автомобильный ниппель"],
        max_price: 700,
        currency: "KZT",
      }),
    );

  const ai = await parseQueryWithAi(query, "KZT", {
    env: GROQ_ENV,
    fetchImpl,
    logger: () => {},
    providerTimeoutMs: 1000,
    totalTimeoutMs: 2000,
  });
  assert.equal(ai.source, "ai");

  const aiIds = searchParsed(feed, ai.parsed).map((p) => p.id);
  const ruleIds = searchProducts(feed, query).products.map((p) => p.id);
  assert.ok(aiIds.length > 0);
  assert.deepEqual(aiIds, ruleIds);
  assert.ok(!aiIds.includes("tube-29-auto-ozon-790"));
});
