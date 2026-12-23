/**
 * AI #1: parses a user query into keywords, must_have conditions, max price
 * and currency (stage 3, task 3.2).
 *
 * The LLM must answer with a strict JSON object:
 *   { "keywords": string[], "must_have": string[], "max_price": number|null, "currency": "KZT"|"RUB"|null }
 * The answer is checked against the schema below. Any router failure, bad JSON
 * or schema error switches to the rule-based parser from stage 2 (task 3.4).
 */

import { KZT_PER_RUB } from "./format";
import { callLlm, scrubSecrets, type CallLlmOptions, type LlmMessage } from "./llm";
import {
  constraintsFromLabels,
  detectQueryCurrency,
  normalizeText,
  parseQuery,
  tokenizeKeywords,
  type ParsedQuery,
} from "./query";
import type { AiErrorLogEntry } from "./aiErrorLog";
import type { Currency } from "./types";

/** JSON Schema of the AI #1 answer (for docs and validation tests). */
export const AI1_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["keywords", "must_have", "max_price", "currency"],
  properties: {
    keywords: { type: "array", minItems: 1, maxItems: 8, items: { type: "string" } },
    must_have: { type: "array", maxItems: 10, items: { type: "string" } },
    max_price: { type: ["number", "null"], exclusiveMinimum: 0 },
    currency: { enum: ["KZT", "RUB", null] },
  },
} as const;

export interface AiQuery {
  keywords: string[];
  mustHave: string[];
  maxPrice: number | null;
  currency: Currency | null;
}

export type AiQueryValidation = { ok: true; value: AiQuery } | { ok: false; error: string };

/** Raised when the LLM answered, but the JSON does not match the schema. */
export class AiQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiQueryError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const AI1_KEYS = ["keywords", "must_have", "max_price", "currency"] as const;

/** Strict check of a parsed AI #1 answer against AI1_JSON_SCHEMA. */
export function validateAiQuery(value: unknown): AiQueryValidation {
  if (!isRecord(value)) return { ok: false, error: "answer must be a JSON object" };

  const keys = Object.keys(value);
  for (const key of keys) {
    if (!(AI1_KEYS as readonly string[]).includes(key)) {
      return { ok: false, error: `unknown field "${key}"` };
    }
  }
  for (const key of AI1_KEYS) {
    if (!(key in value)) return { ok: false, error: `missing field "${key}"` };
  }

  const rawKeywords = value.keywords;
  if (!Array.isArray(rawKeywords)) return { ok: false, error: "keywords must be an array" };
  if (rawKeywords.length === 0) return { ok: false, error: "keywords must not be empty" };
  if (rawKeywords.length > 8) return { ok: false, error: "keywords must have 8 items or fewer" };
  if (!rawKeywords.every((item) => typeof item === "string" && item.trim().length > 0)) {
    return { ok: false, error: "keywords must be non-empty strings" };
  }
  const keywords = Array.from(new Set(rawKeywords.flatMap((item) => tokenizeKeywords(item)))).slice(0, 12);
  if (keywords.length === 0) return { ok: false, error: "keywords have no search words" };

  const rawMustHave = value.must_have;
  if (!Array.isArray(rawMustHave)) return { ok: false, error: "must_have must be an array" };
  if (rawMustHave.length > 10) return { ok: false, error: "must_have must have 10 items or fewer" };
  if (!rawMustHave.every((item) => typeof item === "string" && item.trim().length > 0)) {
    return { ok: false, error: "must_have must be non-empty strings" };
  }
  const mustHave = rawMustHave.map((item) => normalizeText(item));

  const rawMaxPrice = value.max_price;
  let maxPrice: number | null = null;
  if (rawMaxPrice !== null) {
    if (typeof rawMaxPrice !== "number" || !Number.isFinite(rawMaxPrice) || rawMaxPrice <= 0) {
      return { ok: false, error: "max_price must be a positive number or null" };
    }
    maxPrice = Math.round(rawMaxPrice);
  }

  const rawCurrency = value.currency;
  let currency: Currency | null = null;
  if (rawCurrency !== null) {
    if (typeof rawCurrency !== "string") return { ok: false, error: "currency must be KZT, RUB or null" };
    const upper = rawCurrency.trim().toUpperCase();
    if (upper !== "KZT" && upper !== "RUB") return { ok: false, error: "currency must be KZT, RUB or null" };
    currency = upper;
  }

  return { ok: true, value: { keywords, mustHave, maxPrice, currency } };
}

/**
 * Extracts the JSON object from the LLM text (plain JSON, a ```json fence,
 * or JSON surrounded by extra words) and validates it.
 */
export function parseAiQueryJson(text: string): AiQueryValidation {
  let body = (text ?? "").trim();
  const fence = body.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) body = fence[1].trim();
  if (!body.startsWith("{")) {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start === -1 || end <= start) return { ok: false, error: "answer is not a JSON object" };
    body = body.slice(start, end + 1);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return { ok: false, error: "invalid JSON" };
  }
  return validateAiQuery(raw);
}

const AI1_SYSTEM_PROMPT = `Ты — разборщик поисковых запросов для мета-поиска товаров (Казахстан, Россия, Беларусь).
Из запроса пользователя извлеки:
- keywords: 1–8 ключевых слов для поиска товара на русском языке (английские слова переведи на русский), без цены, валюты и условий must_have;
- must_have: жёсткие условия, без которых товар не подходит (примеры: «размер 29», «автомобильный ниппель», «долив сверху», «тихий для спальни»); пустой массив, если условий нет;
- max_price: максимальная цена числом, если она указана в запросе, иначе null;
- currency: «KZT» или «RUB», если валюта указана в запросе (₸, тг, тенге, ₽, руб, рублей), иначе null.
Не придумывай цену и валюту, если их нет в запросе. Не добавляй пояснений.
Ответь ТОЛЬКО одним JSON-объектом ровно с этими четырьмя полями:
{"keywords":["..."],"must_have":["..."],"max_price":25000,"currency":"KZT"}`;

export function buildAi1Messages(rawQuery: string): LlmMessage[] {
  return [
    { role: "system", content: AI1_SYSTEM_PROMPT },
    { role: "user", content: rawQuery ?? "" },
  ];
}

/** Converts a validated AI #1 answer into the ParsedQuery shape used by search. */
export function aiQueryToParsed(
  rawQuery: string,
  ai: AiQuery,
  defaultCurrency: Currency = "KZT",
): ParsedQuery {
  const raw = rawQuery ?? "";
  // Currency in the query text wins over the switcher and over a missing AI field.
  const currency: Currency | undefined = ai.currency ?? detectQueryCurrency(raw);
  const maxPrice = ai.maxPrice !== null ? { amount: ai.maxPrice, currency: currency ?? defaultCurrency } : undefined;

  const parsed: ParsedQuery = {
    raw,
    normalized: normalizeText(raw),
    keywords: ai.keywords,
    constraints: constraintsFromLabels(ai.mustHave),
    maxPrice,
    currency,
  };

  if (maxPrice) {
    const rate = maxPrice.currency === "RUB" ? KZT_PER_RUB : 1;
    parsed.maxPriceKzt = Math.round(maxPrice.amount * rate);
  }

  return parsed;
}

/** Total time for AI #1 across all providers, in ms (task 3.4: search must not hang). */
export const AI1_TOTAL_TIMEOUT_MS = 5500;
/** Time for one provider, in ms. Lets a second provider start inside the total limit. */
export const AI1_PROVIDER_TIMEOUT_MS = 3000;

export interface Ai1CallOptions extends CallLlmOptions {
  /** Currency from the UI switcher: used when the query has no currency. */
  defaultCurrency?: Currency;
  /** Total time for all providers together, in ms. Default: 5500. */
  totalTimeoutMs?: number;
  /** Time for one provider, in ms. Default: 3000. */
  providerTimeoutMs?: number;
  /** Receives AI error records (task 3.7). No persistent log by default. */
  logError?: (entry: AiErrorLogEntry) => void;
}

export interface Ai1CallResult {
  query: AiQuery;
  provider: string;
  model: string;
}

/** Calls the LLM router and returns the validated AI #1 answer. Throws on any problem. */
export async function callAi1(rawQuery: string, options: Ai1CallOptions = {}): Promise<Ai1CallResult> {
  const {
    defaultCurrency: _defaultCurrency,
    totalTimeoutMs: _totalTimeoutMs,
    providerTimeoutMs,
    logError,
    ...llmOptions
  } = options;
  const logger = llmOptions.logger ?? ((line: string) => console.warn(line));
  const result = await callLlm(buildAi1Messages(rawQuery), {
    ...llmOptions,
    timeoutMs: providerTimeoutMs ?? llmOptions.timeoutMs ?? AI1_PROVIDER_TIMEOUT_MS,
    maxTokens: llmOptions.maxTokens ?? 250,
    temperature: llmOptions.temperature ?? 0,
    onProviderError: logError
      ? ({ provider, error }) => {
          try {
            logError({ stage: "ai1", event: "provider_failed", provider, reason: error, query: rawQuery });
          } catch {
            // error logging must never break the fallback
          }
        }
      : undefined,
  });

  const validation = parseAiQueryJson(result.text);
  if (!validation.ok) {
    const line = scrubSecrets(`[ai1] ${result.provider} returned invalid answer: ${validation.error}`, []);
    try {
      logger(line);
    } catch {
      // logging must never break the fallback
    }
    try {
      logError?.({
        stage: "ai1",
        event: "invalid_answer",
        provider: result.provider,
        reason: validation.error,
        query: rawQuery,
      });
    } catch {
      // error logging must never break the fallback
    }
    throw new AiQueryError(validation.error);
  }

  return { query: validation.value, provider: result.provider, model: result.model };
}

export interface Ai1ParseResult {
  parsed: ParsedQuery;
  source: "ai" | "fallback";
  provider?: string;
  error?: string;
  /** Validated AI answer when source is "ai" (used by the cache, task 3.6). */
  query?: AiQuery;
  /** True when the answer came from the cache, not from the LLM. */
  cached?: boolean;
}

/**
 * Parses the query with AI #1. If the LLM is not configured, fails, gives an
 * invalid answer or exceeds the total time limit, the rule-based parser from
 * stage 2 is used instead. Never throws and never waits longer than
 * `totalTimeoutMs`.
 */
export async function parseQueryWithAi(
  rawQuery: string,
  defaultCurrency: Currency = "KZT",
  options: Ai1CallOptions = {},
): Promise<Ai1ParseResult> {
  const logger = options.logger ?? ((line: string) => console.warn(line));
  const totalTimeoutMs = options.totalTimeoutMs ?? AI1_TOTAL_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), totalTimeoutMs);

  try {
    const { query, provider } = await callAi1(rawQuery, {
      ...options,
      defaultCurrency,
      signal: controller.signal,
    });
    return { parsed: aiQueryToParsed(rawQuery, query, defaultCurrency), source: "ai", provider, query };
  } catch (error) {
    const safe = scrubSecrets(error instanceof Error ? error.message : String(error), []);
    try {
      logger(`[ai1] fallback to rule parser: ${safe}`);
    } catch {
      // logging must never break the fallback
    }
    try {
      options.logError?.({ stage: "ai1", event: "fallback", provider: null, reason: safe, query: rawQuery });
    } catch {
      // error logging must never break the fallback
    }
    return { parsed: parseQuery(rawQuery, defaultCurrency), source: "fallback", error: safe };
  } finally {
    clearTimeout(timer);
  }
}
