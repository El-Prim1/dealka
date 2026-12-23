/**
 * AI #1 answer cache on Upstash Redis (stage 3, task 3.6).
 *
 * Key = normalized query + currency + language, TTL = 8 hours (spec: 6–12).
 * A repeated query gets the saved AI answer and does not call the LLM.
 * Only a successful AI answer is saved; rule-parser fallbacks are not.
 *
 * Without UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN the cache is off
 * and search works as before. Cache errors never break search.
 */

import { validateAiQuery, aiQueryToParsed, parseQueryWithAi, type Ai1CallOptions, type Ai1ParseResult, type AiQuery } from "./ai1";
import type { CallLlmOptions } from "./llm";
import { normalizeText } from "./query";
import type { Currency, Lang } from "./types";

/** 8 hours, inside the 6–12 hour range from the plan. */
export const AI_CACHE_TTL_SECONDS = 8 * 60 * 60;

export interface AiCacheOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  ttlSeconds?: number;
}

/** Cache key: normalized query + currency + language. */
export function aiCacheKey(normalizedQuery: string, currency: Currency, lang: Lang): string {
  return `dealka:ai1:v1:${normalizedQuery}:${currency}:${lang}`;
}

function upstashConfig(env: Record<string, string | undefined>): { url: string; token: string } | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

/** Reads a saved AI answer. Returns null on a miss, no config or any error. */
export async function getAiCache(key: string, options: AiCacheOptions = {}): Promise<AiQuery | null> {
  const env = options.env ?? process.env;
  const config = upstashConfig(env);
  if (!config) return null;

  try {
    const fetchImpl = options.fetchImpl ?? fetch;
    const response = await fetchImpl(`${config.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${config.token}` },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { result?: unknown };
    if (typeof payload?.result !== "string" || !payload.result) return null;
    const checked = validateAiQuery(JSON.parse(payload.result));
    return checked.ok ? checked.value : null;
  } catch {
    return null;
  }
}

/** Saves an AI answer with TTL. Never throws. */
export async function setAiCache(key: string, value: AiQuery, options: AiCacheOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const config = upstashConfig(env);
  if (!config) return;

  const ttl = options.ttlSeconds ?? AI_CACHE_TTL_SECONDS;
  try {
    const fetchImpl = options.fetchImpl ?? fetch;
    const response = await fetchImpl(`${config.url}/set/${encodeURIComponent(key)}?EX=${ttl}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(value),
    });
    if (!response.ok) {
      console.error(`ai cache set failed: ${response.status}`);
    }
  } catch (error) {
    console.error("ai cache set failed:", error instanceof Error ? error.message : error);
  }
}

export interface CachedParseOptions extends AiCacheOptions, CallLlmOptions {
  defaultCurrency?: Currency;
  lang?: Lang;
  totalTimeoutMs?: number;
  providerTimeoutMs?: number;
  logError?: Ai1CallOptions["logError"];
}

/**
 * Parses the query with the cache: a hit returns the saved AI answer without
 * calling the LLM; a miss calls AI #1 and saves a successful answer.
 * On any failure it falls back to the stage 2 rules like parseQueryWithAi.
 */
export async function parseQueryWithCache(
  rawQuery: string,
  defaultCurrency: Currency = "KZT",
  lang: Lang = "RU",
  options: CachedParseOptions = {},
): Promise<Ai1ParseResult> {
  const key = aiCacheKey(normalizeText(rawQuery), defaultCurrency, lang);
  const cached = await getAiCache(key, options);
  if (cached) {
    return {
      parsed: aiQueryToParsed(rawQuery, cached, defaultCurrency),
      source: "ai",
      provider: "cache",
      cached: true,
      query: cached,
    };
  }

  const result = await parseQueryWithAi(rawQuery, defaultCurrency, options);
  if (result.source === "ai" && result.query) {
    await setAiCache(key, result.query, options);
  }
  return result;
}
