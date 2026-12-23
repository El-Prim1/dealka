import { NextResponse, type NextRequest } from "next/server";
import { parseQueryWithAi, type Ai1ParseResult } from "@/lib/ai1";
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
  const parsedResult: Ai1ParseResult = query.trim()
    ? await parseQueryWithAi(query, currency)
    : { parsed: parseQuery(query, currency), source: "fallback" };

  const products = searchParsed(loadFeed(), parsedResult.parsed);

  await logSearch({ query, parsed: parsedResult.parsed, lang, resultsCount: products.length });

  return NextResponse.json({
    query: parsedResult.parsed,
    products,
  });
}
