import { test } from "node:test";
import assert from "node:assert/strict";
import { callLlm, getConfiguredProviders, LlmError, LLM_PROVIDERS, scrubSecrets } from "../lib/llm";

const ALL_KEYS: Record<string, string> = {
  GROQ_API_KEY: "gsk_groqSecretKey123456",
  CEREBRAS_API_KEY: "csk-cerebrasSecretKey123456",
  SAMBANOVA_API_KEY: "sambaSecretKey123456",
  GITHUB_MODELS_TOKEN: "github_pat_modelsSecret123456",
  OPENROUTER_API_KEY: "sk-or-openrouterSecret123456",
};

const messages = [{ role: "user" as const, content: "привет" }];

function okResponse(text: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function failResponse(status: number, body = "error"): Response {
  return new Response(body, { status });
}

test("3.1: providers follow the plan order and skip providers without a key", () => {
  assert.deepEqual(
    LLM_PROVIDERS.map((p) => p.id),
    ["groq", "cerebras", "sambanova", "github", "openrouter"],
  );
  const configured = getConfiguredProviders({ ...ALL_KEYS, CEREBRAS_API_KEY: "  ", SAMBANOVA_API_KEY: undefined });
  assert.deepEqual(configured.map((p) => p.id), ["groq", "github", "openrouter"]);
});

test("3.1: 429 and errors move to the next provider at once", async () => {
  const calls: { url: string; model: string; auth: string | null }[] = [];
  const logs: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const headers = init?.headers as Record<string, string>;
    const body = JSON.parse(String(init?.body));
    calls.push({ url: String(input), model: body.model, auth: headers.Authorization });
    if (calls.length === 1) return failResponse(429, "rate limit");
    if (calls.length === 2) return failResponse(500, "server error");
    if (calls.length === 3) return failResponse(200, "not json");
    if (calls.length === 4) return okResponse("   ");
    return okResponse('{"ok":true}');
  };

  const result = await callLlm(messages, { env: ALL_KEYS, fetchImpl, logger: (line) => logs.push(line) });
  assert.equal(result.provider, "openrouter");
  assert.equal(result.model, "openrouter/free");
  assert.equal(result.text, '{"ok":true}');
  assert.deepEqual(
    calls.map((c) => c.url),
    LLM_PROVIDERS.map((p) => p.url),
  );
  assert.equal(calls[0].auth, `Bearer ${ALL_KEYS.GROQ_API_KEY}`);
  assert.deepEqual(
    result.attempts.map((a) => a.ok),
    [false, false, false, false, true],
  );
  assert.equal(logs.length, 4);
  assert.ok(logs[0].includes("groq") && logs[0].includes("429"));
  assert.ok(logs[2].includes("sambanova") && logs[2].includes("invalid JSON"));
  assert.ok(logs[3].includes("github") && logs[3].includes("empty answer"));
});

test("3.1: stops at the first working provider", async () => {
  let count = 0;
  const fetchImpl: typeof fetch = async () => {
    count += 1;
    return okResponse('{"keywords":["кроссовки"]}');
  };
  const result = await callLlm(messages, { env: { GROQ_API_KEY: "gsk_test_key_1234" }, fetchImpl, logger: () => {} });
  assert.equal(result.provider, "groq");
  assert.equal(count, 1);
  assert.equal(result.model, "openai/gpt-oss-120b");
});

test("3.1: model can be overridden by env", async () => {
  let model = "";
  const fetchImpl: typeof fetch = async (_input, init) => {
    model = JSON.parse(String(init?.body)).model;
    return okResponse("ok");
  };
  await callLlm(messages, {
    env: { GROQ_API_KEY: "gsk_test_key_1234", GROQ_MODEL: "llama-3.1-8b-instant" },
    fetchImpl,
    logger: () => {},
  });
  assert.equal(model, "llama-3.1-8b-instant");
});

test("3.1: a hanging provider times out and the next one answers", async () => {
  const logs: string[] = [];
  const fetchImpl: typeof fetch = (_input, init) => {
    const signal = init?.signal;
    return new Promise<Response>((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
  };
  const started = Date.now();
  await assert.rejects(
    callLlm(messages, {
      env: { GROQ_API_KEY: ALL_KEYS.GROQ_API_KEY, CEREBRAS_API_KEY: ALL_KEYS.CEREBRAS_API_KEY },
      fetchImpl,
      timeoutMs: 30,
      logger: (line) => logs.push(line),
    }),
    (error: unknown) => error instanceof LlmError && error.attempts.length === 2,
  );
  assert.ok(Date.now() - started < 2000);
  assert.ok(logs.every((line) => line.includes("timeout")));
});

test("3.1: no keys gives LlmError, and secrets never reach logs or errors", async () => {
  await assert.rejects(callLlm(messages, { env: {}, fetchImpl: async () => okResponse("x"), logger: () => {} }), LlmError);

  const logs: string[] = [];
  const fetchImpl: typeof fetch = async () => failResponse(401, `bad key ${ALL_KEYS.GROQ_API_KEY} gsk_leakedKeyInBody9876`);
  await assert.rejects(
    callLlm(messages, { env: { GROQ_API_KEY: ALL_KEYS.GROQ_API_KEY }, fetchImpl, logger: (line) => logs.push(line) }),
    (error: unknown) => {
      if (!(error instanceof LlmError)) return false;
      const text = JSON.stringify(error.attempts) + error.message;
      return !text.includes(ALL_KEYS.GROQ_API_KEY) && !text.includes("gsk_leakedKeyInBody9876");
    },
  );
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].includes(ALL_KEYS.GROQ_API_KEY));
  assert.ok(!logs[0].includes("gsk_leakedKeyInBody9876"));
  assert.ok(logs[0].includes("HTTP 401"));
  assert.equal(scrubSecrets("key=gsk_abcdefgh12345678", []), "key=***");
});

test("3.1: a thrown logger does not break the chain", async () => {
  let count = 0;
  const fetchImpl: typeof fetch = async () => {
    count += 1;
    return count === 1 ? failResponse(503) : okResponse("ok");
  };
  const result = await callLlm(messages, {
    env: { GROQ_API_KEY: ALL_KEYS.GROQ_API_KEY, CEREBRAS_API_KEY: ALL_KEYS.CEREBRAS_API_KEY },
    fetchImpl,
    logger: () => {
      throw new Error("logger broken");
    },
  });
  assert.equal(result.provider, "cerebras");
});
