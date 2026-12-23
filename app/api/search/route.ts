import { NextResponse, type NextRequest } from "next/server";
import { logAiError, type AiErrorLogEntry } from "@/lib/aiErrorLog";
import { parseQueryWithAi, type Ai1ParseResult } from "@/lib/ai1";
import { parseQueryWithCache } from "@/lib/cache";
import { loadFeed } from "@/lib/feed";
import { parseQuery } from "@/lib/query";
import { searchParsed } from "@/lib/search";
import { logSearch } from "@/lib/searchLog";
import type { Currency, Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = params.get("q") ?? "";
  const lang: Lang = params.get("lang") === "EN" ? "EN" : "RU";
  const currency: Currency = params.get("currency") === "RUB" ? "RUB" : "KZT";

  // AI #1 parses the query; on any failure it falls back to stage 2 rules
  // within the total time limit (task 3.4). An empty query skips AI.
  // Repeated queries use the Upstash cache instead of the LLM (task 3.6).
  // AI service errors (which provider failed and why) are logged to
  // Supabase or data/ai_error_logs.jsonl without secrets (task 3.7).
  const pendingLogs: Promise<void>[] = [];
  const parsedResult: Ai1ParseResult = query.trim()
    ? await parseQueryWithCache(query, currency, lang, {
        logError: (entry: AiErrorLogEntry) => {
          pendingLogs.push(logAiError(entry));
        },
      })
    : { parsed: parseQuery(query, currency), source: "fallback" };
  if (pendingLogs.length > 0) await Promise.all(pendingLogs);

  const products = searchParsed(loadFeed(), parsedResult.parsed);

  await logSearch({ query, parsed: parsedResult.parsed, lang, resultsCount: products.length });

  return NextResponse.json({
    query: parsedResult.parsed,
    products,
  });
}
