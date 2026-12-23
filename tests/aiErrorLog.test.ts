import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { logAiError, sanitizeAiErrorText, type AiErrorLogEntry } from "../lib/aiErrorLog";
import { callAi1, parseQueryWithAi } from "../lib/ai1";

const ALL_KEYS: Record<string, string> = {
  GROQ_API_KEY: "gsk_groqSecretKey123456",
  CEREBRAS_API_KEY: "csk-cerebrasSecretKey123456",
};

function failResponse(status: number, body = "error"): Response {
  return new Response(body, { status });
}

test("3.7: every failed provider is reported with its id and reason", async () => {
  const entries: AiErrorLogEntry[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    if (String(input).includes("groq")) return failResponse(429, "rate limit");
    return failResponse(503, "server down");
  };

  const result = await parseQueryWithAi("ноутбук до 300 000 ₸", "KZT", {
    env: ALL_KEYS,
    fetchImpl,
    logger: () => {},
    logError: (entry) => entries.push(entry),
  });

  assert.equal(result.source, "fallback");
  const providerEvents = entries.filter((entry) => entry.event === "provider_failed");
  assert.deepEqual(providerEvents.map((entry) => entry.provider), ["groq", "cerebras"]);
  assert.ok(providerEvents[0].reason.includes("429"));
  assert.ok(providerEvents[1].reason.includes("503"));
  assert.ok(entries.every((entry) => entry.stage === "ai1" && entry.query === "ноутбук до 300 000 ₸"));
  const fallback = entries.find((entry) => entry.event === "fallback");
  assert.ok(fallback);
  assert.equal(fallback.provider, null);
});

test("3.7: an invalid AI answer is logged with the provider and schema error", async () => {
  const entries: AiErrorLogEntry[] = [];
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: '{"keywords":[]}' } }] }), { status: 200 });

  await assert.rejects(
    callAi1("ноутбук", {
      env: { GROQ_API_KEY: ALL_KEYS.GROQ_API_KEY },
      fetchImpl,
      logger: () => {},
      logError: (entry) => entries.push(entry),
    }),
  );

  assert.equal(entries.length, 1);
  assert.equal(entries[0].event, "invalid_answer");
  assert.equal(entries[0].provider, "groq");
  assert.ok(entries[0].reason.includes("missing field"));
});

test("3.7: log rows never contain secrets", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "dealka-ai-log-"));
  const file = path.join(dir, "ai_error_logs.jsonl");
  try {
    await logAiError(
      {
        stage: "ai1",
        event: "provider_failed",
        provider: "groq",
        reason: `HTTP 401 bad key ${ALL_KEYS.GROQ_API_KEY} gsk_leakedKeyInBody9876`,
        query: `ноутбук ${ALL_KEYS.GROQ_API_KEY}`,
      },
      { env: { GROQ_API_KEY: ALL_KEYS.GROQ_API_KEY }, file },
    );
    const content = await readFile(file, "utf8");
    assert.ok(!content.includes(ALL_KEYS.GROQ_API_KEY));
    assert.ok(!content.includes("gsk_leakedKeyInBody9876"));
    const row = JSON.parse(content.trim());
    assert.equal(row.stage, "ai1");
    assert.equal(row.event, "provider_failed");
    assert.equal(row.provider, "groq");
    assert.ok(row.reason.includes("HTTP 401"));
    assert.ok(row.reason.includes("***"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  assert.equal(sanitizeAiErrorText("key gsk_abcdefgh12345678", {}), "key ***");
});

test("3.7: Supabase is used when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set", async () => {
  const calls: { url: string; headers: Record<string, string>; body: string }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      headers: init?.headers as Record<string, string>,
      body: String(init?.body),
    });
    return new Response(null, { status: 201 });
  };

  await logAiError(
    { stage: "ai1", event: "fallback", provider: null, reason: "All LLM providers failed", query: "камера 29" },
    {
      env: { SUPABASE_URL: "https://example.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: "service-role-key-123456" },
      fetchImpl,
      file: "/nonexistent/should-not-be-used.jsonl",
    },
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.supabase.co/rest/v1/ai_error_logs");
  assert.equal(calls[0].headers.Authorization, "Bearer service-role-key-123456");
  const row = JSON.parse(calls[0].body);
  assert.equal(row.event, "fallback");
  assert.equal(row.reason, "All LLM providers failed");
  assert.equal(row.provider, null);
  assert.ok(row.created_at);
});
