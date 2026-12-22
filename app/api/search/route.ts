import { NextResponse, type NextRequest } from "next/server";
import { loadFeed } from "@/lib/feed";
import { searchProducts } from "@/lib/search";
import { logSearch } from "@/lib/searchLog";
import type { Currency, Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = params.get("q") ?? "";
  const lang: Lang = params.get("lang") === "EN" ? "EN" : "RU";
  const currency: Currency = params.get("currency") === "RUB" ? "RUB" : "KZT";

  const { parsed, products } = searchProducts(loadFeed(), query, { currency });

  await logSearch({ query, parsed, lang, resultsCount: products.length });

  return NextResponse.json({
    query: parsed,
    products,
  });
}
