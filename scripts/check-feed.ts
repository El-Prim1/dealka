/**
 * Validates data/feed.json and prints a short summary.
 * Usage: npm run feed:check
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { validateFeed } from "../lib/feed";

const feedPath = path.join(process.cwd(), "data", "feed.json");
let raw: unknown;
try {
  raw = JSON.parse(readFileSync(feedPath, "utf8"));
} catch (error) {
  console.error(`Cannot read ${feedPath}:`, error instanceof Error ? error.message : error);
  process.exit(1);
}

const { ok, errors, products } = validateFeed(raw);

if (!ok) {
  console.error("Feed is invalid:");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const stores = new Map<string, number>();
for (const product of products) {
  stores.set(product.store, (stores.get(product.store) ?? 0) + 1);
}

console.log(`Feed OK: ${products.length} products`);
for (const [store, count] of stores) {
  console.log(`  ${store}: ${count}`);
}
