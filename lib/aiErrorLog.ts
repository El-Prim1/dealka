import { appendFile } from "node:fs/promises";
import path from "node:path";
import { LLM_PROVIDERS, scrubSecrets } from "./llm";

/**
 * AI service error log (stage 3, task 3.7).
 *
 * Records which step failed, which LLM provider failed and why, without
 * secrets. Rows go to the Supabase table `ai_error_logs` when SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY are set; otherwise each row is appended as a JSON
 * line to data/ai_error_logs.jsonl. Never throws to the caller.
 */

export type AiErrorStage = "ai1" | "ai2";
export type AiErrorEvent = "provider_failed" | "invalid_answer" | "fallback";

export interface AiErrorLogEntry {
  stage: AiErrorStage;
  event: AiErrorEvent;
  /** Provider id, e.g. "groq". Null when no provider was chosen. */
  provider: string | null;
  /** Short reason, e.g. "HTTP 429 ..." or "timeout after 3000 ms". */
  reason: string;
  /** User query that caused the error (optional, scrubbed). */
  query?: string | null;
}

export interface AiErrorLogOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  /** File path for the local mode. Default: data/ai_error_logs.jsonl. */
  file?: string;
}

const LOG_FILE = path.join(process.cwd(), "data", "ai_error_logs.jsonl");
const MAX_TEXT = 500;

/** All configured LLM keys, so they can be removed from a log line. */
function secretsFromEnv(env: Record<string, string | undefined>): string[] {
  return LLM_PROVIDERS.map((provider) => env[provider.envKey]?.trim() ?? "").filter((secret) => secret.length >= 4);
}

/** Short one-line text with API keys replaced by "***". */
export function sanitizeAiErrorText(
  text: string,
  env: Record<string, string | undefined> = process.env,
  max = MAX_TEXT,
): string {
  const safe = scrubSecrets(text ?? "", secretsFromEnv(env)).replace(/\s+/g, " ").trim();
  return safe.length > max ? `${safe.slice(0, max)}…` : safe;
}

/** Writes one AI error row to Supabase or to the local JSONL file. Never throws. */
export async function logAiError(entry: AiErrorLogEntry, options: AiErrorLogOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const row = {
    stage: entry.stage,
    event: entry.event,
    provider: entry.provider,
    reason: sanitizeAiErrorText(entry.reason, env),
    query: entry.query ? sanitizeAiErrorText(entry.query, env) : null,
    created_at: new Date().toISOString(),
  };

  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;

  if (url && key) {
    try {
      const fetchImpl = options.fetchImpl ?? fetch;
      const response = await fetchImpl(`${url.replace(/\/$/, "")}/rest/v1/ai_error_logs`, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(row),
      });
      if (!response.ok) {
        console.error(`ai_error_logs insert failed: ${response.status} ${await response.text()}`);
      }
    } catch (error) {
      console.error("ai_error_logs insert failed:", error instanceof Error ? error.message : error);
    }
    return;
  }

  try {
    await appendFile(options.file ?? LOG_FILE, `${JSON.stringify(row)}\n`, "utf8");
  } catch (error) {
    console.error("ai error log file write failed:", error instanceof Error ? error.message : error);
  }
}
