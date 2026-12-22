import { test } from "node:test";
import assert from "node:assert/strict";
import rawFeed from "../data/feed.json";
import { validateFeed } from "../lib/feed";
import { parseQuery } from "../lib/query";
import {
  BUDGET_TOLERANCE,
  dedupeProducts,
  matchesConstraints,
  rankProducts,
  searchProducts,
  withinBudget,
} from "../lib/search";
import type { Product } from "../lib/types";

const feedResult = validateFeed(rawFeed);
assert.equal(feedResult.ok, true, `feed must be valid: ${feedResult.errors.join("; ")}`);
const feed = feedResult.products;

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p-1",
    title: "Увлажнитель воздуха, 4 л, тихий, долив сверху, для спальни",
    brand: "Brand",
    seller: "Seller",
    store: "Kaspi",
    price: 10000,
    rating: 4.5,
    reviews: 20,
    url: "https://kaspi.kz/shop/p/1/",
    image: null,
    delivery: "завтра",
    specs: [{ name: "Долив", value: "сверху" }],
    description: "",
    partner: false,
    ...overrides,
  };
}

const ids = (products: Product[]) => products.map((p) => p.id);

test("2.1: feed schema validation rejects a broken product", () => {
  const bad = validateFeed({
    version: 1,
    products: [
      { ...product(), id: "bad id", price: -1, rating: 7, url: "ftp://x", specs: [{ name: "", value: 1 }] },
    ],
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes("id")));
  assert.ok(bad.errors.some((e) => e.includes("price")));
  assert.ok(bad.errors.some((e) => e.includes("rating")));
  assert.ok(bad.errors.some((e) => e.includes("url")));
  assert.ok(bad.errors.some((e) => e.includes("specs")));

  const duplicate = validateFeed({
    version: 1,
    products: [product(), product()],
  });
  assert.equal(duplicate.ok, false);
  assert.ok(duplicate.errors.some((e) => e.includes("duplicate id")));
});

test("2.3/2.4: spec query «тихий увлажнитель для спальни, долив сверху, до 25 000 ₸»", () => {
  const q = parseQuery("тихий увлажнитель для спальни, долив сверху, до 25 000 ₸");
  assert.deepEqual(q.keywords, ["увлажнитель"]);
  assert.deepEqual(q.constraints.map((c) => c.id).sort(), ["bedroom", "quiet", "top-fill"]);
  assert.deepEqual(q.maxPrice, { amount: 25000, currency: "KZT" });
  assert.equal(q.maxPriceKzt, 25000);
  assert.equal(q.currency, "KZT");
});

test("2.3: currency in query wins over the switcher and converts RUB to KZT", () => {
  const q = parseQuery("ноутбук до 50 000 ₽", "KZT");
  assert.deepEqual(q.maxPrice, { amount: 50000, currency: "RUB" });
  assert.equal(q.maxPriceKzt, 270000);
  assert.equal(q.currency, "RUB");

  const words = parseQuery("увлажнитель до 20 000 тенге");
  assert.equal(words.currency, "KZT");
  assert.equal(words.maxPriceKzt, 20000);

  const noCurrency = parseQuery("ноутбук до 450 000", "RUB");
  assert.equal(noCurrency.maxPrice?.currency, "RUB");
  assert.equal(noCurrency.currency, undefined);
});

test("2.3: bare budget without «до» works like «до N»", () => {
  const bare = parseQuery("Кроссовки 25 000");
  assert.deepEqual(bare.keywords, ["кроссовки"]);
  assert.deepEqual(bare.maxPrice, { amount: 25000, currency: "KZT" });
  assert.equal(bare.maxPriceKzt, 25000);

  const plain = parseQuery("кроссовки 25000", "RUB");
  assert.deepEqual(plain.maxPrice, { amount: 25000, currency: "RUB" });

  const withCurrency = parseQuery("кроссовки 25 000 ₽");
  assert.deepEqual(withCurrency.maxPrice, { amount: 25000, currency: "RUB" });
  assert.equal(withCurrency.maxPriceKzt, 135000);

  const byUpTo = searchProducts(feed, "кроссовки до 25 000");
  const byBare = searchProducts(feed, "кроссовки 25 000");
  assert.deepEqual(ids(byBare.products), ids(byUpTo.products));
  assert.ok(byBare.products.every((p) => p.price <= 25000 * 1.1));

  const size = parseQuery("камера для велосипедной шины 29");
  assert.equal(size.maxPrice, undefined);
});

test("2.4: spec query «камера для велосипедной шины 29, автомобильный ниппель»", () => {
  const q = parseQuery("камера для велосипедной шины 29, автомобильный ниппель");
  assert.deepEqual(q.constraints.map((c) => c.id).sort(), ["auto-valve", "size-29"]);
  assert.ok(q.keywords.includes("камера"));
  assert.ok(q.keywords.includes("велосипедной"));
  assert.ok(!q.keywords.includes("29"));
  assert.ok(!q.keywords.includes("ниппель"));
});

test("2.4: spec queries «ноутбук до 450 000 ₸» and «робот-пылесос, дома кот»", () => {
  const laptop = parseQuery("ноутбук до 450 000 ₸");
  assert.deepEqual(laptop.keywords, ["ноутбук"]);
  assert.deepEqual(laptop.constraints, []);
  assert.equal(laptop.maxPriceKzt, 450000);

  const robot = parseQuery("робот-пылесос, дома кот");
  assert.deepEqual(robot.constraints.map((c) => c.id), ["pet"]);
  assert.deepEqual(robot.keywords, ["робот", "пылесос"]);

  const running = parseQuery("кроссовки для бега");
  assert.deepEqual(running.constraints.map((c) => c.id), ["running"]);
  assert.deepEqual(running.keywords, ["кроссовки"]);
});

test("2.4: English chips are understood", () => {
  const humid = parseQuery("Humidifier up to 25 000 ₸");
  assert.deepEqual(humid.keywords, ["увлажнитель"]);
  assert.equal(humid.maxPriceKzt, 25000);
  const robot = parseQuery("Robot vacuum, cat at home");
  assert.deepEqual(robot.constraints.map((c) => c.id), ["pet"]);
  const laptop = parseQuery("Laptop up to 450 000 ₸");
  assert.deepEqual(laptop.keywords, ["ноутбук"]);
});

test("2.5: hard filter cuts by must_have and by budget +10%", () => {
  const topFill = parseQuery("увлажнитель долив сверху").constraints;
  assert.equal(matchesConstraints(product({ title: "Увлажнитель, долив сверху" }), topFill), true);
  assert.equal(
    matchesConstraints(product({ title: "Увлажнитель, долив снизу", specs: [] }), topFill),
    false,
  );

  assert.equal(BUDGET_TOLERANCE, 1.1);
  assert.equal(withinBudget(product({ price: 11000 }), 10000), true);
  assert.equal(withinBudget(product({ price: 11001 }), 10000), false);
  assert.equal(withinBudget(product({ price: 999999 }), undefined), true);
});

test("2.5/2.6: dedupe removes full duplicates only", () => {
  const base = product();
  const same = product();
  assert.equal(dedupeProducts([base, same]).length, 1);

  const otherSeller = product({ id: "p-2", seller: "Other" });
  const otherPrice = product({ id: "p-3", price: 10500 });
  const otherBrand = product({ id: "p-4", brand: "Other" });
  const otherDelivery = product({ id: "p-5", delivery: "через 2 дня" });
  const otherTitle = product({ id: "p-6", title: "Другой товар" });
  const result = dedupeProducts([base, same, otherSeller, otherPrice, otherBrand, otherDelivery, otherTitle]);
  assert.deepEqual(ids(result), ["p-1", "p-2", "p-3", "p-4", "p-5", "p-6"]);
});

test("2.7: ranking puts first tier first, then price, partner, rating", () => {
  const cheapLowRating = product({ id: "low-rating", price: 100, rating: 3.9, reviews: 50 });
  const fewReviews = product({ id: "few-reviews", price: 150, rating: 4.9, reviews: 4 });
  const tier1Expensive = product({ id: "t1-expensive", price: 900, rating: 4.0, reviews: 5 });
  const tier1Cheap = product({ id: "t1-cheap", price: 500, rating: 4.0, reviews: 5 });
  const tiePartner = product({ id: "tie-partner", price: 500, rating: 4.1, reviews: 10, partner: true });
  const tieHighRating = product({ id: "tie-high", price: 500, rating: 4.9, reviews: 100 });

  const ranked = rankProducts([
    cheapLowRating,
    fewReviews,
    tier1Expensive,
    tier1Cheap,
    tiePartner,
    tieHighRating,
  ]);
  assert.deepEqual(ids(ranked), [
    "tie-partner",
    "tie-high",
    "t1-cheap",
    "t1-expensive",
    "low-rating",
    "few-reviews",
  ]);
});

test("2.7: partner boost does not lift a more expensive product", () => {
  const cheap = product({ id: "cheap", price: 100, rating: 4.5 });
  const partnerExpensive = product({ id: "partner", price: 200, rating: 4.9, partner: true });
  assert.deepEqual(ids(rankProducts([partnerExpensive, cheap])), ["cheap", "partner"]);
});

test("2.8: MiniSearch cuts irrelevant products", () => {
  const laptops = searchProducts(feed, "ноутбук до 450 000 ₸");
  assert.ok(laptops.products.every((p) => p.title.startsWith("Ноутбук")));
  assert.ok(!ids(laptops.products).includes("tablet-ozon-129990"));

  const humidifiers = searchProducts(feed, "увлажнитель");
  assert.ok(!ids(humidifiers.products).includes("heater-ozon-8990"));

  const robots = searchProducts(feed, "робот-пылесос");
  assert.ok(!ids(robots.products).includes("vacuum-car-ozon-12990"));
});

test("2.9: query «камера для велосипедной шины 29» finds the tube with expected order", () => {
  const { products } = searchProducts(feed, "камера для велосипедной шины 29");
  assert.deepEqual(ids(products), [
    "tube-29-presta-450",
    "tube-29-auto-kaspi-500",
    "tube-29-auto-wb-650-partner",
    "tube-29-auto-wb-650",
    "tube-29-auto-ozon-790",
    "tube-29-auto-wb-420-low",
  ]);
  assert.ok(!ids(products).includes("tube-26-auto-400"));
});

test("2.4/2.5/2.7: full query «камера для велосипедной шины 29, автомобильный ниппель»", () => {
  const { products } = searchProducts(feed, "камера для велосипедной шины 29, автомобильный ниппель");
  assert.deepEqual(ids(products), [
    "tube-29-auto-kaspi-500",
    "tube-29-auto-wb-650-partner",
    "tube-29-auto-wb-650",
    "tube-29-auto-ozon-790",
    "tube-29-auto-wb-420-low",
  ]);
});

test("2.5/2.7: humidifier query cuts must_have, budget +10% and puts low rating second", () => {
  const { products } = searchProducts(feed, "тихий увлажнитель для спальни, долив сверху, до 25 000 ₸");
  assert.deepEqual(ids(products), [
    "humid-top-ozon-18990",
    "humid-top-kaspi-21990",
    "humid-top-kaspi-26500",
    "humid-top-wb-23500",
  ]);
  assert.ok(!ids(products).includes("humid-top-ozon-29990"));
  assert.ok(!ids(products).includes("humid-bottom-kaspi-15990"));
  assert.ok(!ids(products).includes("humid-noisy-ozon-14000"));
});

test("2.5/2.7: laptop query keeps budget +10% and moves rating below 4.0 to the end", () => {
  const { products } = searchProducts(feed, "ноутбук до 450 000 ₸");
  assert.deepEqual(ids(products), [
    "laptop-ozon-389990",
    "laptop-kaspi-429990",
    "laptop-kaspi-469990",
    "laptop-wb-449990",
  ]);
});

test("2.5/2.7: robot vacuum for a home with a cat", () => {
  const { products } = searchProducts(feed, "робот-пылесос, дома кот");
  assert.deepEqual(ids(products), ["robot-wb-44990", "robot-kaspi-54990", "robot-ozon-69990"]);
  assert.ok(!ids(products).includes("robot-nocat-ozon-39990"));
  assert.ok(!ids(products).includes("vacuum-car-ozon-12990"));
});

test("2.4/2.7: running sneakers", () => {
  const { products } = searchProducts(feed, "кроссовки для бега");
  assert.deepEqual(ids(products), ["sneakers-wb-22990", "sneakers-kaspi-24990", "sneakers-ozon-27990"]);
  assert.ok(!ids(products).includes("sneakers-gym-kaspi-19990"));
});

test("2.8: fallback sorting is price then rating", () => {
  const { products } = searchProducts(feed, "камера для велосипедной шины 29", { fallbackSort: true });
  assert.deepEqual(ids(products), [
    "tube-29-auto-wb-420-low",
    "tube-29-presta-450",
    "tube-29-auto-kaspi-500",
    "tube-29-auto-wb-650",
    "tube-29-auto-wb-650-partner",
    "tube-29-auto-ozon-790",
  ]);
});

test("2.9: unknown query gives an empty result", () => {
  const { products } = searchProducts(feed, "синхрофазотрон");
  assert.deepEqual(products, []);
});

test("2.9: English chips find products in the Russian feed", () => {
  const humid = searchProducts(feed, "Humidifier up to 25 000 ₸");
  assert.ok(humid.products.length > 0);
  const robot = searchProducts(feed, "Robot vacuum, cat at home");
  assert.equal(robot.products.length, 3);
  const laptop = searchProducts(feed, "Laptop up to 450 000 ₸");
  assert.equal(laptop.products.length, 4);
});
