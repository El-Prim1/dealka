import { NextResponse, type NextRequest } from "next/server";
import { filterWithAi2 } from "@/lib/ai2";
import { logAiError, type AiErrorLogEntry } from "@/lib/aiErrorLog";
import type { Ai1ParseResult } from "@/lib/ai1";
import { parseQueryWithCache } from "@/lib/cache";
import { loadFeed } from "@/lib/feed";
import { parseQuery } from "@/lib/query";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/rateLimit";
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
  // Rate limit: 12 AI queries per hour from one IP (task 3.5). After the
  // limit the search continues with the rule parser and returns a warning.
  const ip = clientIpFromHeaders(request.headers);
  const rate = ip && query.trim() ? await checkRateLimit(ip) : null;
  const rateLimited = rate?.enabled === true && !rate.allowed;
  const useAi = query.trim().length > 0 && !rateLimited;

  const pendingLogs: Promise<void>[] = [];
  const logError = (entry: AiErrorLogEntry): void => {
    pendingLogs.push(logAiError(entry));
  };

  const parsedResult: Ai1ParseResult = useAi
    ? await parseQueryWithCache(query, currency, lang, { logError })
    : { parsed: parseQuery(query, currency), source: "fallback" };

  let products = searchParsed(loadFeed(), parsedResult.parsed);

  // AI #2 only removes junk out of up to 36 candidates (task 3.3). It never
  // sorts: the products keep the stage 2 order. On failure the stage 2
  // result stays unchanged.
  if (useAi && products.length > 1) {
    const filtered = await filterWithAi2(query, parsedResult.parsed, products, { logError });
    products = filtered.products;
  }

  if (pendingLogs.length > 0) await Promise.all(pendingLogs);

  await logSearch({ query, parsed: parsedResult.parsed, lang, resultsCount: products.length });

  return NextResponse.json({
    query: parsedResult.parsed,
    products,
    ...(rateLimited ? { warning: "rate_limit" } : {}),
  });
}
