import MiniSearch from "minisearch";
import type { Product } from "./types";
import { normalizeText, parseQuery, type ParsedQuery, type QueryConstraint } from "./query";

/** Budget tolerance from spec 5.3: price above budget +10% is cut. */
export const BUDGET_TOLERANCE = 1.1;
/** Ranking thresholds from spec 5.5: rating >= 4.0 AND reviews >= 5 go to the first tier. */
export const TOP_TIER_MIN_RATING = 4.0;
export const TOP_TIER_MIN_REVIEWS = 5;

/** Text used for MiniSearch relevance and must_have checks. */
export function productText(product: Product): string {
  return normalizeText(
    [
      product.title,
      product.brand,
      product.description,
      ...product.specs.map((spec) => `${spec.name} ${spec.value}`),
    ].join(" | "),
  );
}

function compile(patterns: string[]): RegExp[] {
  return patterns.map((pattern) => new RegExp(pattern));
}

export function matchesConstraints(product: Product, constraints: QueryConstraint[]): boolean {
  if (constraints.length === 0) return true;
  const text = productText(product);
  return constraints.every((constraint) => compile(constraint.patterns).some((re) => re.test(text)));
}

export function withinBudget(product: Product, maxPriceKzt?: number): boolean {
  if (maxPriceKzt === undefined) return true;
  return product.price <= maxPriceKzt * BUDGET_TOLERANCE;
}

/**
 * Full duplicate key from spec 5.4: product + brand + seller + price (+ delivery,
 * because a different delivery is a different offer).
 */
export function dedupeKey(product: Product): string {
  return [
    normalizeText(product.title),
    normalizeText(product.brand),
    normalizeText(product.seller),
    String(product.price),
    normalizeText(product.delivery),
  ].join("|");
}

/** Removes full duplicates; the first offer in the list stays. */
export function dedupeProducts(products: Product[]): Product[] {
  const seen = new Set<string>();
  const result: Product[] = [];
  for (const product of products) {
    const key = dedupeKey(product);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(product);
  }
  return result;
}

export function rankTier(product: Product): 0 | 1 {
  return product.rating >= TOP_TIER_MIN_RATING && product.reviews >= TOP_TIER_MIN_REVIEWS ? 0 : 1;
}

/**
 * Spec 5.5: first tier (rating >= 4.0 and reviews >= 5), then second tier.
 * Inside a tier: price ascending, then partner, then higher rating.
 */
export function rankProducts(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const tierDiff = rankTier(a) - rankTier(b);
    if (tierDiff !== 0) return tierDiff;
    if (a.price !== b.price) return a.price - b.price;
    if (a.partner !== b.partner) return a.partner ? -1 : 1;
    if (a.rating !== b.rating) return b.rating - a.rating;
    if (a.reviews !== b.reviews) return b.reviews - a.reviews;
    return a.id.localeCompare(b.id);
  });
}

/** Spec 5.6 fallback for AI #2: price first, then rating. */
export function sortByPriceThenRating(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    if (a.rating !== b.rating) return b.rating - a.rating;
    return a.id.localeCompare(b.id);
  });
}

interface IndexDoc {
  id: string;
  title: string;
  brand: string;
  seller: string;
  store: string;
  description: string;
  specs: string;
}

function buildIndex(products: Product[]): MiniSearch<IndexDoc> {
  const index = new MiniSearch<IndexDoc>({
    fields: ["title", "brand", "seller", "store", "description", "specs"],
    storeFields: ["id"],
    processTerm: (term) => normalizeText(term),
    searchOptions: {
      combineWith: "AND",
      prefix: true,
      fuzzy: 0.2,
      boost: { title: 2 },
    },
  });
  index.addAll(
    products.map((product) => ({
      id: product.id,
      title: product.title,
      brand: product.brand,
      seller: product.seller,
      store: product.store,
      description: product.description,
      specs: product.specs.map((spec) => `${spec.name} ${spec.value}`).join(" "),
    })),
  );
  return index;
}

/** MiniSearch relevance cut (fallback for AI #2). Returns candidates in feed order. */
export function relevantCandidates(products: Product[], keywords: string[]): Product[] {
  if (keywords.length === 0) return products;
  const index = buildIndex(products);
  const hits = index.search(keywords.join(" "));
  if (hits.length === 0) return [];
  const hitIds = new Set(hits.map((hit) => String(hit.id)));
  return products.filter((product) => hitIds.has(product.id));
}

export interface SearchResult {
  parsed: ParsedQuery;
  products: Product[];
}

/**
 * Runs the search with an already parsed query (from AI #1 or from the rule
 * parser): MiniSearch relevance cut -> hard filter (must_have, budget +10%)
 * -> dedupe -> ranking.
 */
export function searchParsed(
  feed: Product[],
  parsed: ParsedQuery,
  options: { fallbackSort?: boolean } = {},
): Product[] {
  const candidates = relevantCandidates(feed, parsed.keywords);
  const filtered = candidates.filter(
    (product) =>
      matchesConstraints(product, parsed.constraints) && withinBudget(product, parsed.maxPriceKzt),
  );
  const unique = dedupeProducts(filtered);
  return options.fallbackSort ? sortByPriceThenRating(unique) : rankProducts(unique);
}

/**
 * Stage 2 search without AI:
 * parse query -> searchParsed.
 */
export function searchProducts(
  feed: Product[],
  rawQuery: string,
  options: { currency?: "KZT" | "RUB"; fallbackSort?: boolean } = {},
): SearchResult {
  const parsed = parseQuery(rawQuery, options.currency ?? "KZT");
  return { parsed, products: searchParsed(feed, parsed, { fallbackSort: options.fallbackSort }) };
}
