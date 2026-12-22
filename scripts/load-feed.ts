/**
 * Loads data/feed.json into Supabase table `products`.
 *
 * Usage: npm run feed:load
 * Needs env vars SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 * Run supabase/schema.sql in the Supabase SQL editor first.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { validateFeed } from "../lib/feed";

const feedPath = path.join(process.cwd(), "data", "feed.json");
const raw = JSON.parse(readFileSync(feedPath, "utf8"));
const { ok, errors, products } = validateFeed(raw);

if (!ok) {
  console.error("Feed is invalid:");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to load the feed into Supabase.");
  process.exit(1);
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};

const rows = products.map((product) => ({
  id: product.id,
  title: product.title,
  brand: product.brand,
  seller: product.seller,
  store: product.store,
  price: product.price,
  old_price: product.oldPrice ?? null,
  rating: product.rating,
  reviews: product.reviews,
  url: product.url,
  image: product.image,
  delivery: product.delivery,
  specs: product.specs,
  description: product.description,
  partner: product.partner,
  updated_at: new Date().toISOString(),
}));

const upsert = await fetch(`${url}/rest/v1/products?on_conflict=id`, {
  method: "POST",
  headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
  body: JSON.stringify(rows),
});

if (!upsert.ok) {
  console.error(`Upsert failed: ${upsert.status} ${await upsert.text()}`);
  process.exit(1);
}

const ids = products.map((product) => product.id).join(",");
const remove = await fetch(`${url}/rest/v1/products?id=not.in.(${ids})`, {
  method: "DELETE",
  headers: { ...headers, Prefer: "return=minimal" },
});

if (!remove.ok) {
  console.error(`Cleanup failed: ${remove.status} ${await remove.text()}`);
  process.exit(1);
}

console.log(`Loaded ${rows.length} products into Supabase products table.`);
