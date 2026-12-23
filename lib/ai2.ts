/**
 * AI #2: filters junk out of the candidates (stage 3, task 3.3).
 *
 * AI #2 gets the query and up to 36 candidates already found by stage 2 and
 * answers with a strict JSON object:
 *   { "keep": ["id1", "id2"] }
 * It only removes junk: it must not sort, rank or promote brands. The order
 * of the remaining products is always the stage 2 order.
 *
 * Any failure (no LLM keys, router error, invalid JSON, schema error, time
 * limit) falls back to the stage 2 rules: the candidate list stays unchanged.
 */

import type { AiErrorLogEntry } from "./aiErrorLog";
import { callLlm, scrubSecrets, type CallLlmOptions, type LlmMessage } from "./llm";
import type { ParsedQuery } from "./query";
import type { Product } from "./types";

/** Spec 5.6: AI #2 looks at no more than 36 candidates. */
export const AI2_MAX_CANDIDATES = 36;
/** Total time for AI #2 across all providers, in ms (task 3.4: search must not hang). */
export const AI2_TOTAL_TIMEOUT_MS = 4000;
/** Time for one provider, in ms. */
export const AI2_PROVIDER_TIMEOUT_MS = 2500;

/** JSON Schema of the AI #2 answer (for docs and validation tests). */
export const AI2_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["keep"],
  properties: {
    keep: { type: "array", minItems: 1, maxItems: AI2_MAX_CANDIDATES, items: { type: "string" } },
  },
} as const;

export type Ai2AnswerValidation =
  | { ok: true; keep: string[] }
  | { ok: false; error: string };

/** Raised when the LLM answered, but the JSON does not match the schema. */
export class Ai2AnswerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Ai2AnswerError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function oneLine(text: string, max: number): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/**
 * Strict check of a parsed AI #2 answer against AI2_JSON_SCHEMA.
 * Only ids from the candidate list are kept; unknown ids are ignored.
 * An answer with no matching candidate id is invalid (fallback is safer).
 */
export function validateAi2Answer(value: unknown, candidateIds: readonly string[]): Ai2AnswerValidation {
  if (!isRecord(value)) return { ok: false, error: "answer must be a JSON object" };

  for (const key of Object.keys(value)) {
    if (key !== "keep") return { ok: false, error: `unknown field "${key}"` };
  }
  if (!("keep" in value)) return { ok: false, error: 'missing field "keep"' };

  const rawKeep = value.keep;
  if (!Array.isArray(rawKeep)) return { ok: false, error: "keep must be an array" };
  if (rawKeep.length === 0) return { ok: false, error: "keep must not be empty" };
  if (rawKeep.length > AI2_MAX_CANDIDATES) {
    return { ok: false, error: `keep must have ${AI2_MAX_CANDIDATES} items or fewer` };
  }
  if (!rawKeep.every((item) => typeof item === "string" && item.trim().length > 0)) {
    return { ok: false, error: "keep must be non-empty strings" };
  }

  const allowed = new Set(candidateIds);
  const keep = Array.from(new Set(rawKeep.map((item) => (item as string).trim()))).filter((id) => allowed.has(id));
  if (keep.length === 0) return { ok: false, error: "keep has no candidate ids" };

  return { ok: true, keep };
}

/** Extracts the JSON object from the LLM text (plain, fenced or with extra words) and validates it. */
export function parseAi2Json(text: string, candidateIds: readonly string[]): Ai2AnswerValidation {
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
  return validateAi2Answer(raw, candidateIds);
}

const AI2_SYSTEM_PROMPT = `Ты — фильтр мусора в мета-поиске товаров (Казахстан, Россия, Беларусь).
Тебе дают запрос пользователя и список товаров-кандидатов. Оставь только товары, которые подходят под запрос, и убери мусор: другие типы товаров, неподходящие модели, аксессуары вместо товара, товары не по условиям запроса.
Не сортируй товары и не продвигай бренды: порядок задаёт алгоритм.
Не придумывай id: используй только id из списка кандидатов.
Ответь ТОЛЬКО одним JSON-объектом ровно с одним полем keep:
{"keep":["id1","id2"]}`;

function candidateLine(product: Product): string {
  const specs = product.specs.map((spec) => `${spec.name} ${spec.value}`).join("; ");
  const parts = [
    product.id,
    oneLine(product.title, 110),
    oneLine(product.brand, 40),
    product.store,
    `${product.price} ₸`,
    `рейтинг ${product.rating}`,
  ];
  if (specs) parts.push(oneLine(specs, 110));
  return parts.join(" | ");
}

/** Builds the AI #2 messages. Only the first 36 candidates are sent. */
export function buildAi2Messages(rawQuery: string, parsed: ParsedQuery, candidates: Product[]): LlmMessage[] {
  const list = candidates.slice(0, AI2_MAX_CANDIDATES);
  const lines: string[] = [];
  lines.push(`Запрос: ${rawQuery ?? ""}`);
  if (parsed.keywords.length > 0) lines.push(`Ключевые слова: ${parsed.keywords.join(", ")}`);
  if (parsed.constraints.length > 0) {
    lines.push(`Обязательные условия: ${parsed.constraints.map((constraint) => constraint.label).join("; ")}`);
  }
  if (parsed.maxPriceKzt !== undefined) lines.push(`Максимальная цена: ${parsed.maxPriceKzt} ₸`);
  lines.push("");
  lines.push("Кандидаты (id | название | бренд | магазин | цена | рейтинг | характеристики):");
  for (const product of list) lines.push(candidateLine(product));

  return [
    { role: "system", content: AI2_SYSTEM_PROMPT },
    { role: "user", content: lines.join("\n") },
  ];
}

export interface Ai2CallOptions extends CallLlmOptions {
  /** Total time for all providers together, in ms. Default: 4000. */
  totalTimeoutMs?: number;
  /** Time for one provider, in ms. Default: 2500. */
  providerTimeoutMs?: number;
  /** Receives AI error records (task 3.7). No persistent log by default. */
  logError?: (entry: AiErrorLogEntry) => void;
}

export interface Ai2CallResult {
  keep: string[];
  provider: string;
  model: string;
}

/** Calls the LLM router and returns the validated keep list. Throws on any problem. */
export async function callAi2(
  rawQuery: string,
  parsed: ParsedQuery,
  candidates: Product[],
  options: Ai2CallOptions = {},
): Promise<Ai2CallResult> {
  const {
    totalTimeoutMs: _totalTimeoutMs,
    providerTimeoutMs,
    logError,
    ...llmOptions
  } = options;
  const list = candidates.slice(0, AI2_MAX_CANDIDATES);
  const candidateIds = list.map((product) => product.id);
  const logger = llmOptions.logger ?? ((line: string) => console.warn(line));
  const totalTimeoutMs = options.totalTimeoutMs ?? AI2_TOTAL_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), totalTimeoutMs);

  try {
    const result = await callLlm(buildAi2Messages(rawQuery, parsed, list), {
      ...llmOptions,
      timeoutMs: providerTimeoutMs ?? llmOptions.timeoutMs ?? AI2_PROVIDER_TIMEOUT_MS,
      maxTokens: llmOptions.maxTokens ?? 500,
      temperature: llmOptions.temperature ?? 0,
      signal: controller.signal,
      onProviderError: logError
        ? ({ provider, error }) => {
            try {
              logError({ stage: "ai2", event: "provider_failed", provider, reason: error, query: rawQuery });
            } catch {
              // error logging must never break the fallback
            }
          }
        : undefined,
    });

    const validation = parseAi2Json(result.text, candidateIds);
    if (!validation.ok) {
      const line = scrubSecrets(`[ai2] ${result.provider} returned invalid answer: ${validation.error}`, []);
      try {
        logger(line);
      } catch {
        // logging must never break the fallback
      }
      try {
        logError?.({
          stage: "ai2",
          event: "invalid_answer",
          provider: result.provider,
          reason: validation.error,
          query: rawQuery,
        });
      } catch {
        // error logging must never break the fallback
      }
      throw new Ai2AnswerError(validation.error);
    }

    return { keep: validation.keep, provider: result.provider, model: result.model };
  } finally {
    clearTimeout(timer);
  }
}

export interface Ai2FilterResult {
  products: Product[];
  source: "ai" | "fallback";
  /** Ids removed by AI #2. Empty on fallback. */
  dropped: string[];
  provider?: string;
  error?: string;
}

/**
 * Filters the candidates with AI #2. Only the first 36 products are checked;
 * the rest stay after them. AI #2 never changes the order. On any failure the
 * products are returned unchanged (stage 2 rules). Never throws.
 */
export async function filterWithAi2(
  rawQuery: string,
  parsed: ParsedQuery,
  products: Product[],
  options: Ai2CallOptions = {},
): Promise<Ai2FilterResult> {
  const candidates = products.slice(0, AI2_MAX_CANDIDATES);
  const rest = products.slice(AI2_MAX_CANDIDATES);
  if (candidates.length < 2) {
    // Nothing to filter: keep the stage 2 result without a LLM call.
    return { products, source: "fallback", dropped: [] };
  }

  const logger = options.logger ?? ((line: string) => console.warn(line));
  try {
    const { keep, provider } = await callAi2(rawQuery, parsed, candidates, options);
    const keepSet = new Set(keep);
    const kept = candidates.filter((product) => keepSet.has(product.id));
    const dropped = candidates.filter((product) => !keepSet.has(product.id)).map((product) => product.id);
    return { products: [...kept, ...rest], source: "ai", dropped, provider };
  } catch (error) {
    const safe = scrubSecrets(error instanceof Error ? error.message : String(error), []);
    try {
      logger(`[ai2] fallback to stage 2 rules: ${safe}`);
    } catch {
      // logging must never break the fallback
    }
    try {
      options.logError?.({ stage: "ai2", event: "fallback", provider: null, reason: safe, query: rawQuery });
    } catch {
      // error logging must never break the fallback
    }
    return { products, source: "fallback", dropped: [], error: safe };
  }
}
