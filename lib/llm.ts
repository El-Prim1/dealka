/**
 * Fallback LLM router (stage 3, task 3.1).
 *
 * Tries providers in a fixed order: Groq → Cerebras → SambaNova →
 * GitHub Models → OpenRouter free. A provider is skipped when its API key
 * env var is empty. On any error (HTTP error, 429 rate limit, timeout,
 * network error, empty answer) the router logs a short line without secrets
 * and moves to the next provider at once.
 *
 * All providers use the OpenAI-compatible /chat/completions endpoint.
 */

export type LlmRole = "system" | "user" | "assistant";

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmProvider {
  id: string;
  label: string;
  /** Env var with the API key. */
  envKey: string;
  /** Env var to override the model (optional). */
  modelEnv: string;
  defaultModel: string;
  url: string;
}

export const LLM_PROVIDERS: LlmProvider[] = [
  {
    id: "groq",
    label: "Groq",
    envKey: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    defaultModel: "openai/gpt-oss-120b",
    url: "https://api.groq.com/openai/v1/chat/completions",
  },
  {
    id: "cerebras",
    label: "Cerebras",
    envKey: "CEREBRAS_API_KEY",
    modelEnv: "CEREBRAS_MODEL",
    defaultModel: "gpt-oss-120b",
    url: "https://api.cerebras.ai/v1/chat/completions",
  },
  {
    id: "sambanova",
    label: "SambaNova",
    envKey: "SAMBANOVA_API_KEY",
    modelEnv: "SAMBANOVA_MODEL",
    defaultModel: "Meta-Llama-3.3-70B-Instruct",
    url: "https://api.sambanova.ai/v1/chat/completions",
  },
  {
    id: "github",
    label: "GitHub Models",
    envKey: "GITHUB_MODELS_TOKEN",
    modelEnv: "GITHUB_MODELS_MODEL",
    defaultModel: "openai/gpt-4o-mini",
    url: "https://models.github.ai/inference/chat/completions",
  },
  {
    id: "openrouter",
    label: "OpenRouter free",
    envKey: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    defaultModel: "openrouter/free",
    url: "https://openrouter.ai/api/v1/chat/completions",
  },
];

export interface LlmAttempt {
  provider: string;
  ok: boolean;
  /** Short reason for a failed attempt (no secrets). */
  error?: string;
}

export interface LlmResult {
  text: string;
  provider: string;
  model: string;
  attempts: LlmAttempt[];
}

export interface CallLlmOptions {
  /** Timeout for one provider, in ms. Default: 8000. */
  timeoutMs?: number;
  /** Optional external abort signal (used for an overall time limit). */
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  /** Error logger. Default: console.warn. Must never get secrets. */
  logger?: (line: string) => void;
  /** Called for every failed provider with a short safe reason (task 3.7). */
  onProviderError?: (info: { provider: string; error: string }) => void;
}

/** Raised when every configured provider failed (or none is configured). */
export class LlmError extends Error {
  attempts: LlmAttempt[];

  constructor(message: string, attempts: LlmAttempt[]) {
    super(message);
    this.name = "LlmError";
    this.attempts = attempts;
  }
}

const DEFAULT_TIMEOUT_MS = 8000;

/** Removes API keys and key-like tokens from a log line. */
export function scrubSecrets(text: string, secrets: string[]): string {
  let result = text;
  for (const secret of secrets) {
    if (secret && secret.length >= 4) result = result.split(secret).join("***");
  }
  return result.replace(/\b(?:sk|gsk_|csk-|r8_|ghp_|github_pat_)[A-Za-z0-9_-]{8,}\b/g, "***");
}

function shortText(text: string, max = 160): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
}

/** Providers that have no key in `env` are skipped. */
export function getConfiguredProviders(env: Record<string, string | undefined> = process.env): LlmProvider[] {
  return LLM_PROVIDERS.filter((provider) => Boolean(env[provider.envKey]?.trim()));
}

function modelFor(provider: LlmProvider, env: Record<string, string | undefined>): string {
  return env[provider.modelEnv]?.trim() || provider.defaultModel;
}

function contentFromResponse(payload: unknown): string {
  const data = payload as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  // Some free models return content as an array of parts.
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  return "";
}

/**
 * Sends `messages` to the first provider that answers and returns its text.
 * Throws LlmError when all configured providers fail, so callers can fall back
 * to the rule-based parser/search. Never throws on logging failures.
 */
export async function callLlm(messages: LlmMessage[], options: CallLlmOptions = {}): Promise<LlmResult> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger = options.logger ?? ((line: string) => console.warn(line));
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const providers = getConfiguredProviders(env);
  const secrets = providers
    .map((provider) => env[provider.envKey]?.trim() ?? "")
    .filter((secret) => secret.length >= 4);
  const attempts: LlmAttempt[] = [];

  if (providers.length === 0) {
    throw new LlmError("No LLM provider is configured", attempts);
  }

  const outerSignal = options.signal;

  for (const provider of providers) {
    if (outerSignal?.aborted) break;
    const key = env[provider.envKey]!.trim();
    const model = modelFor(provider, env);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onOuterAbort = (): void => controller.abort();
    outerSignal?.addEventListener("abort", onOuterAbort, { once: true });

    const fail = (reason: string): void => {
      const safe = shortText(scrubSecrets(reason, secrets));
      attempts.push({ provider: provider.id, ok: false, error: safe });
      try {
        logger(`[llm] ${provider.id} failed: ${safe}`);
      } catch {
        // logging must never break the fallback chain
      }
      try {
        options.onProviderError?.({ provider: provider.id, error: safe });
      } catch {
        // error logging must never break the fallback chain
      }
    };

    try {
      const response = await fetchImpl(provider.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: options.temperature ?? 0,
          max_tokens: options.maxTokens ?? 700,
          stream: false,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let body = "";
        try {
          body = (await response.text()).slice(0, 300);
        } catch {
          // ignore body read errors
        }
        fail(`HTTP ${response.status}${body ? ` ${body}` : ""}`);
        continue;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        fail("invalid JSON response");
        continue;
      }

      const text = contentFromResponse(payload);
      if (!text) {
        fail("empty answer");
        continue;
      }

      attempts.push({ provider: provider.id, ok: true });
      return { text, provider: provider.id, model, attempts };
    } catch (error) {
      if (outerSignal?.aborted) {
        fail("total time limit reached");
        break;
      }
      if (controller.signal.aborted) {
        fail(`timeout after ${timeoutMs} ms`);
      } else {
        fail(error instanceof Error ? error.message : String(error));
      }
    } finally {
      clearTimeout(timer);
      outerSignal?.removeEventListener("abort", onOuterAbort);
    }
  }

  if (attempts.length === 0 && outerSignal?.aborted) {
    throw new LlmError("LLM request aborted", attempts);
  }
  throw new LlmError("All LLM providers failed", attempts);
}
