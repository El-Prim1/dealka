import { validateFeed, type FeedFile } from "./feed";
import type { Product, ProductSpec } from "./types";

/**
 * Stage 4.1: unified source adapter.
 *
 * One adapter loads raw products from one source (Gdeslon, Wildberries, SERP for
 * Kaspi/Ozon, ...) and returns drafts. This layer converts the drafts into the
 * stage 2 feed format (Product) and checks every product with the stage 2 feed
 * validator, so the rest of the app does not change.
 *
 * Stage 4.5: sources are isolated. When one adapter fails (for example HTTP 403),
 * returns an error or takes too long, the other sources keep loading and their
 * products are returned.
 *
 * Stage 4.7: partner flag. An adapter sets `partner: true` only for products
 * from partner links. The stage 2 ranking uses the flag only as a tie-breaker
 * at equal price.
 */

/** Delivery text for source products when the source gives no delivery info. */
export const DEFAULT_DELIVERY = "уточняйте у продавца";
/** Brand text for source products when the source gives no brand. */
export const DEFAULT_BRAND = "Не указан";
/** Time limit for one source; the slow source is skipped, the others keep working. */
export const SOURCE_TIMEOUT_MS = 15000;

/**
 * Raw product draft from a source. Required stage 2 fields must be filled by
 * the adapter. The rest are optional: the layer fills defaults and drops bad
 * optional values (oldPrice, rating, reviews, specs, image).
 */
export interface SourceProductDraft {
  id: string;
  title: string;
  store: string;
  price: number;
  url: string;
  brand?: string;
  seller?: string;
  oldPrice?: number;
  rating?: number;
  reviews?: number;
  image?: string | null;
  delivery?: string;
  specs?: ProductSpec[];
  description?: string;
  partner?: boolean;
}

/** Everything an adapter may use: HTTP client, clock and environment variables. */
export interface SourceContext {
  fetch: typeof fetch;
  now: Date;
  env: Record<string, string | undefined>;
}

/** A source adapter: one source -> list of product drafts. */
export interface SourceAdapter {
  /** Source name, latin letters, digits and dashes. Used as the product id prefix. */
  name: string;
  /** Loads products from the source. Throw on an HTTP error (see SourceHttpError). */
  load(ctx: SourceContext): Promise<SourceProductDraft[]>;
}

export interface SourceReport {
  source: string;
  /** false when the adapter failed (error, HTTP 403, timeout); the other sources still load. */
  ok: boolean;
  /** Products that passed the stage 2 feed format. */
  loaded: number;
  /** Drafts rejected by the feed format or skipped as duplicate ids. */
  skipped: number;
  error?: string;
}

export interface SourcesResult {
  feed: FeedFile;
  reports: SourceReport[];
}

/** HTTP failure of a source request. The message has no URL, so no keys leak. */
export class SourceHttpError extends Error {
  readonly source: string;
  readonly status: number;

  constructor(source: string, status: number) {
    super(`${source}: HTTP ${status}`);
    this.name = "SourceHttpError";
    this.source = source;
    this.status = status;
  }
}

/** Makes an id part of the stage 2 id format: a-z, 0-9 and dashes only. */
export function normalizeProductId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Product id in the feed: source prefix + source id, e.g. "gdeslon-12345". */
export function sourceProductId(source: string, rawId: string): string {
  const prefix = normalizeProductId(source);
  const id = normalizeProductId(rawId);
  if (!prefix || !id) return "";
  return id.startsWith(`${prefix}-`) ? id : `${prefix}-${id}`;
}

export type DraftResult = { ok: true; product: Product } | { ok: false; error: string };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalizeSpecs(value: unknown): ProductSpec[] {
  if (!Array.isArray(value)) return [];
  const specs: ProductSpec[] = [];
  for (const spec of value) {
    if (typeof spec !== "object" || spec === null) continue;
    const record = spec as Record<string, unknown>;
    const name = text(record.name);
    const valueText = text(record.value);
    if (name && valueText) specs.push({ name, value: valueText });
  }
  return specs;
}

/**
 * Converts one source draft into a stage 2 feed product.
 * Fills defaults, drops bad optional values and checks the result with the
 * stage 2 feed validator. A product without the required fields is rejected.
 */
export function toFeedProduct(source: string, draft: SourceProductDraft): DraftResult {
  const input: Record<string, unknown> =
    typeof draft === "object" && draft !== null ? (draft as unknown as Record<string, unknown>) : {};

  const rawId = text(input.id);
  const id = sourceProductId(source, rawId);
  if (!id) return { ok: false, error: "id must be a non-empty string" };

  const title = text(input.title);
  if (!title) return { ok: false, error: `${id}: title must be a non-empty string` };

  const store = text(input.store);
  if (!store) return { ok: false, error: `${id}: store must be a non-empty string` };

  const price = finiteNumber(input.price);
  if (price === undefined || price <= 0) {
    return { ok: false, error: `${id}: price must be a number greater than 0` };
  }

  const url = text(input.url);
  if (!/^https?:\/\//.test(url)) {
    return { ok: false, error: `${id}: url must start with http:// or https://` };
  }

  const brand = text(input.brand) || DEFAULT_BRAND;
  const seller = text(input.seller) || store;
  const delivery = text(input.delivery) || DEFAULT_DELIVERY;

  const rawRating = finiteNumber(input.rating);
  const rating = rawRating !== undefined && rawRating >= 0 && rawRating <= 5 ? rawRating : 0;

  const rawReviews = finiteNumber(input.reviews);
  const reviews =
    rawReviews !== undefined && Number.isInteger(rawReviews) && rawReviews >= 0 ? rawReviews : 0;

  const rawOldPrice = finiteNumber(input.oldPrice);
  const oldPrice = rawOldPrice !== undefined && rawOldPrice > price ? rawOldPrice : undefined;

  const product: Product = {
    id,
    title,
    brand,
    seller,
    store,
    price,
    ...(oldPrice !== undefined ? { oldPrice } : {}),
    rating,
    reviews,
    url,
    image: text(input.image) || null,
    delivery,
    specs: normalizeSpecs(input.specs),
    description: typeof input.description === "string" ? input.description.trim() : "",
    partner: input.partner === true,
  };

  const check = validateFeed({ version: 1, products: [product] });
  if (!check.ok) return { ok: false, error: `${id}: ${check.errors.join("; ")}` };
  return { ok: true, product: check.products[0] };
}

/** Hides query strings and token-like values in a source error message. */
export function sanitizeSourceError(message: string): string {
  return message
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]*/g, "$1?***")
    .replace(/\b(?:sk|gsk|pk|ghp|token|api[_-]?key)[=_-][A-Za-z0-9_-]{8,}\b/gi, "***");
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}

async function loadWithTimeout(
  adapter: SourceAdapter,
  ctx: SourceContext,
  timeoutMs: number,
): Promise<SourceProductDraft[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${adapter.name}: timeout after ${timeoutMs} ms`)), timeoutMs);
  });
  const load = Promise.resolve().then(() => adapter.load(ctx));
  // A late failure after a timeout must not crash the process.
  load.catch(() => undefined);
  try {
    return await Promise.race([load, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface RunSourcesOptions {
  adapters: SourceAdapter[];
  /** HTTP client for the adapters; defaults to the global fetch. */
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  now?: Date;
  timeoutMs?: number;
  onReport?: (report: SourceReport) => void;
}

/**
 * Runs all adapters in parallel (each source is isolated), converts the drafts
 * into the stage 2 feed format and returns one feed plus a report per source.
 * A failed or slow source gives an error report with 0 products; the products
 * of the other sources are kept.
 */
export async function runSources(options: RunSourcesOptions): Promise<SourcesResult> {
  const timeoutMs = options.timeoutMs ?? SOURCE_TIMEOUT_MS;
  const ctx: SourceContext = {
    fetch: options.fetch ?? fetch,
    now: options.now ?? new Date(),
    env: options.env ?? process.env,
  };

  const loaded = await Promise.all(
    options.adapters.map(async (adapter) => {
      try {
        const drafts = await loadWithTimeout(adapter, ctx, timeoutMs);
        if (!Array.isArray(drafts)) {
          return {
            adapter,
            drafts: [] as SourceProductDraft[],
            error: `${adapter.name}: load must return an array of products`,
          };
        }
        return { adapter, drafts, error: undefined };
      } catch (error) {
        return { adapter, drafts: [] as SourceProductDraft[], error: errorMessage(error) };
      }
    }),
  );

  const products: Product[] = [];
  const seen = new Set<string>();
  const reports: SourceReport[] = [];

  for (const { adapter, drafts, error } of loaded) {
    const source = adapter.name;
    let report: SourceReport;

    if (error) {
      report = { source, ok: false, loaded: 0, skipped: 0, error: sanitizeSourceError(error) };
    } else {
      let count = 0;
      let skipped = 0;
      for (const draft of drafts) {
        const result = toFeedProduct(source, draft);
        if (!result.ok) {
          skipped += 1;
          continue;
        }
        if (seen.has(result.product.id)) {
          skipped += 1;
          continue;
        }
        seen.add(result.product.id);
        products.push(result.product);
        count += 1;
      }
      report = { source, ok: true, loaded: count, skipped };
    }

    reports.push(report);
    options.onReport?.(report);
  }

  return { feed: { version: 1, products }, reports };
}
