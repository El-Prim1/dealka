import { appendFile } from "node:fs/promises";
import path from "node:path";
import type { ParsedQuery } from "./query";

export interface SearchLogEntry {
  query: string;
  parsed: ParsedQuery;
  lang: string;
  resultsCount: number;
}

const LOG_FILE = path.join(process.cwd(), "data", "search_logs.jsonl");

/**
 * Writes one search to Supabase table `search_logs` when SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY are set; otherwise appends a JSON line to
 * data/search_logs.jsonl (local development). Never throws to the caller.
 */
export async function logSearch(entry: SearchLogEntry): Promise<void> {
  const row = {
    query: entry.query,
    normalized_query: entry.parsed.normalized,
    keywords: entry.parsed.keywords,
    must_have: entry.parsed.constraints.map((constraint) => ({ id: constraint.id, label: constraint.label })),
    max_price_kzt: entry.parsed.maxPriceKzt ?? null,
    currency: entry.parsed.currency ?? null,
    lang: entry.lang,
    results_count: entry.resultsCount,
    created_at: new Date().toISOString(),
  };

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (url && key) {
    try {
      const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/search_logs`, {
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
        console.error(`search_logs insert failed: ${response.status} ${await response.text()}`);
      }
    } catch (error) {
      console.error("search_logs insert failed:", error instanceof Error ? error.message : error);
    }
    return;
  }

  try {
    await appendFile(LOG_FILE, `${JSON.stringify(row)}\n`, "utf8");
  } catch (error) {
    console.error("search log file write failed:", error instanceof Error ? error.message : error);
  }
}
