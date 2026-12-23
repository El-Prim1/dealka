import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFeed } from "../lib/feed";
import { rankProducts, searchProducts } from "../lib/search";
import {
  DEFAULT_BRAND,
  DEFAULT_DELIVERY,
  SourceHttpError,
  normalizeProductId,
  runSources,
  sanitizeSourceError,
  sourceProductId,
  toFeedProduct,
  type SourceAdapter,
  type SourceProductDraft,
} from "../lib/sources";

function draft(overrides: Partial<SourceProductDraft> = {}): SourceProductDraft {
  return {
    id: "sku-1",
    title: "Увлажнитель воздуха, 4 л, тихий, долив сверху, для спальни",
    store: "Kaspi",
    price: 14990,
    url: "https://kaspi.kz/shop/p/1/",
    ...overrides,
  };
}

const ids = (products: { id: string }[]) => products.map((p) => p.id);

test("4.1: adapter drafts become stage 2 feed products with defaults", async () => {
  const adapter: SourceAdapter = {
    name: "demo",
    load: async () => [draft({ id: "SKU 1" })],
  };

  const { feed, reports } = await runSources({ adapters: [adapter] });
  assert.equal(feed.version, 1);
  assert.equal(validateFeed(feed).ok, true);
  assert.deepEqual(reports, [{ source: "demo", ok: true, loaded: 1, skipped: 0 }]);

  const product = feed.products[0];
  assert.equal(product.id, "demo-sku-1");
  assert.equal(product.brand, DEFAULT_BRAND);
  assert.equal(product.seller, "Kaspi");
  assert.equal(product.delivery, DEFAULT_DELIVERY);
  assert.equal(product.oldPrice, undefined);
  assert.equal(product.rating, 0);
  assert.equal(product.reviews, 0);
  assert.equal(product.image, null);
  assert.deepEqual(product.specs, []);
  assert.equal(product.description, "");
  assert.equal(product.partner, false);
});

test("4.1: source input goes through fetch, output works with the stage 2 search unchanged", async () => {
  const requests: { url: string; key: string | null }[] = [];
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    requests.push({ url: String(input), key: headers.get("x-demo-key") });
    return new Response(
      JSON.stringify({
        items: [
          { sku: "A-1", name: "Увлажнитель воздуха, 4 л, долив сверху", cost: 18990, link: "https://shop.example/a-1" },
          { sku: "A-2", name: "Увлажнитель воздуха, 4 л, долив сверху", cost: 12990, link: "https://shop.example/a-2" },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  const adapter: SourceAdapter = {
    name: "demo",
    load: async (ctx) => {
      const response = await ctx.fetch("https://supplier.example/api/products", {
        headers: { "x-demo-key": ctx.env.DEMO_KEY ?? "" },
      });
      if (!response.ok) throw new SourceHttpError("demo", response.status);
      const data = (await response.json()) as {
        items: { sku: string; name: string; cost: number; link: string }[];
      };
      return data.items.map((item) => ({
        id: item.sku,
        title: item.name,
        store: "Kaspi",
        price: item.cost,
        url: item.link,
        brand: "DemoBrand",
        rating: 4.5,
        reviews: 12,
      }));
    },
  };

  const { feed } = await runSources({
    adapters: [adapter],
    fetch: fakeFetch,
    env: { DEMO_KEY: "test-key" },
  });

  assert.deepEqual(requests, [{ url: "https://supplier.example/api/products", key: "test-key" }]);
  assert.equal(validateFeed(feed).ok, true);
  assert.deepEqual(ids(feed.products), ["demo-a-1", "demo-a-2"]);

  const found = searchProducts(feed.products, "увлажнитель долив сверху");
  assert.deepEqual(ids(found.products), ["demo-a-2", "demo-a-1"]);
});

test("4.1: bad drafts are skipped, good drafts stay", async () => {
  const adapter: SourceAdapter = {
    name: "demo",
    load: async () => [
      draft({ id: "ok" }),
      draft({ id: "bad-price", price: -5 }),
      draft({ id: "bad-url", url: "ftp://shop.example/1" }),
      draft({ id: "no-title", title: "  " }),
      draft({ id: "no-store", store: "" }),
      draft({ id: "", title: "No id" }),
    ],
  };

  const { feed, reports } = await runSources({ adapters: [adapter] });
  assert.deepEqual(ids(feed.products), ["demo-ok"]);
  assert.deepEqual(reports, [{ source: "demo", ok: true, loaded: 1, skipped: 5 }]);
  assert.equal(validateFeed(feed).ok, true);
});

test("4.1: bad optional values are dropped, not rejected", () => {
  const result = toFeedProduct(
    "demo",
    draft({
      id: "1",
      oldPrice: 100, // not greater than price
      rating: 7,
      reviews: 2.5,
      image: "  ",
      specs: [{ name: "Диаметр", value: "29" }, { name: "", value: "x" }],
      partner: true,
    }),
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.product.oldPrice, undefined);
  assert.equal(result.product.rating, 0);
  assert.equal(result.product.reviews, 0);
  assert.equal(result.product.image, null);
  assert.deepEqual(result.product.specs, [{ name: "Диаметр", value: "29" }]);
  assert.equal(result.product.partner, true);
});

test("4.1: duplicate ids are skipped, ids of different sources do not clash", async () => {
  const one: SourceAdapter = {
    name: "first",
    load: async () => [draft({ id: "42" }), draft({ id: "42", price: 15990 })],
  };
  const two: SourceAdapter = {
    name: "second",
    load: async () => [draft({ id: "42", store: "Ozon" })],
  };

  const { feed, reports } = await runSources({ adapters: [one, two] });
  assert.deepEqual(ids(feed.products), ["first-42", "second-42"]);
  assert.deepEqual(reports, [
    { source: "first", ok: true, loaded: 1, skipped: 1 },
    { source: "second", ok: true, loaded: 1, skipped: 0 },
  ]);
  assert.equal(validateFeed(feed).ok, true);
});

test("4.1: id helpers keep the stage 2 id format", () => {
  assert.equal(normalizeProductId("  AbC_12/34!! "), "abc-12-34");
  assert.equal(sourceProductId("gdeslon", "Offer 777"), "gdeslon-offer-777");
  assert.equal(sourceProductId("gdeslon", "gdeslon-777"), "gdeslon-777");
  assert.equal(sourceProductId("gdeslon", " "), "");
});

test("4.5: a 403 source does not stop the other sources", async () => {
  const forbidden: SourceAdapter = {
    name: "serp",
    load: async () => {
      throw new SourceHttpError("serp", 403);
    },
  };
  const working: SourceAdapter = {
    name: "wildberries",
    load: async () => [draft({ id: "11", store: "Wildberries", price: 12990 })],
  };

  const { feed, reports } = await runSources({ adapters: [forbidden, working] });
  assert.deepEqual(ids(feed.products), ["wildberries-11"]);
  assert.deepEqual(reports, [
    { source: "serp", ok: false, loaded: 0, skipped: 0, error: "serp: HTTP 403" },
    { source: "wildberries", ok: true, loaded: 1, skipped: 0 },
  ]);
  assert.equal(validateFeed(feed).ok, true);
  assert.equal(searchProducts(feed.products, "увлажнитель").products.length, 1);
});

test("4.5: a throwing or hanging source is isolated, the other source still works", async () => {
  const broken: SourceAdapter = {
    name: "gdeslon",
    load: async () => {
      throw new Error("socket hang up");
    },
  };
  const hanging: SourceAdapter = {
    name: "slow",
    load: () => new Promise<SourceProductDraft[]>(() => undefined),
  };
  const working: SourceAdapter = {
    name: "wildberries",
    load: async () => [draft({ id: "11" })],
  };

  const { feed, reports } = await runSources({
    adapters: [broken, hanging, working],
    timeoutMs: 30,
  });

  assert.deepEqual(ids(feed.products), ["wildberries-11"]);
  assert.equal(reports[0].ok, false);
  assert.equal(reports[0].error, "socket hang up");
  assert.equal(reports[1].ok, false);
  assert.match(reports[1].error ?? "", /timeout after 30 ms/);
  assert.deepEqual(reports[2], { source: "wildberries", ok: true, loaded: 1, skipped: 0 });
});

test("4.5: source errors hide query strings and tokens", () => {
  const hidden = sanitizeSourceError(
    "request failed: https://api.example.com/v1/offers?api_key=SECRET123&page=2 (token=ghp_1234567890abcdef)",
  );
  assert.ok(!hidden.includes("SECRET123"));
  assert.ok(!hidden.includes("1234567890abcdef"));
  assert.ok(hidden.includes("https://api.example.com/v1/offers?***"));
  assert.equal(sanitizeSourceError("serp: HTTP 403"), "serp: HTTP 403");
});

test("4.7: partner flag comes only from the source data", async () => {
  const adapter: SourceAdapter = {
    name: "gdeslon",
    load: async () => [
      draft({ id: "partner", partner: true }),
      draft({ id: "plain", partner: false }),
      draft({ id: "empty" }),
      draft({ id: "string", partner: "true" as unknown as boolean }),
    ],
  };

  const { feed } = await runSources({ adapters: [adapter] });
  const flags = Object.fromEntries(feed.products.map((p) => [p.id, p.partner]));
  assert.deepEqual(flags, {
    "gdeslon-partner": true,
    "gdeslon-plain": false,
    "gdeslon-empty": false,
    "gdeslon-string": false,
  });
});

test("4.7: partner flag boosts only at equal price in the stage 2 ranking", async () => {
  const adapter: SourceAdapter = {
    name: "gdeslon",
    load: async () => [
      draft({ id: "partner-tie", price: 10000, rating: 4.1, reviews: 10, partner: true }),
      draft({ id: "plain-tie", price: 10000, rating: 4.9, reviews: 100 }),
      draft({ id: "cheap", price: 9000, rating: 4.2, reviews: 10 }),
      draft({ id: "partner-expensive", price: 11000, rating: 4.9, reviews: 100, partner: true }),
    ],
  };

  const { feed } = await runSources({ adapters: [adapter] });
  assert.deepEqual(ids(rankProducts(feed.products)), [
    "gdeslon-cheap",
    "gdeslon-partner-tie",
    "gdeslon-plain-tie",
    "gdeslon-partner-expensive",
  ]);
});
