import rawFeed from "../data/feed.json";
import type { Product, ProductSpec } from "./types";

/**
 * Manual feed format (stage 2).
 *
 * File: data/feed.json
 *   { "version": 1, "products": FeedProduct[] }
 *
 * Fields of one product:
 *   id          string, unique, latin letters, digits and dashes (used in /product/[id])
 *   title       string, product name
 *   brand       string, brand or company
 *   seller      string, seller name
 *   store       string, marketplace name (Kaspi, Ozon, Wildberries)
 *   price       number > 0, price in KZT
 *   oldPrice    number, optional, old price in KZT (must be > price)
 *   rating      number 0..5
 *   reviews     integer >= 0
 *   url         string, link to the product in the store (http or https)
 *   image       string (URL or /public path) or null when there is no photo
 *   delivery    string, delivery text shown on the card
 *   specs       array of { name, value }, may be empty
 *   description string, may be empty
 *   partner     boolean, optional (default false); used only as a tie-breaker at equal price
 */

export interface FeedFile {
  version: number;
  products: Product[];
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  products: Product[];
}

const ID_RE = /^[a-z0-9-]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateFeed(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const products: Product[] = [];

  if (!isRecord(raw)) {
    return { ok: false, errors: ["feed must be an object with version and products"], products };
  }
  if (raw.version !== 1) errors.push("version must be 1");
  if (!Array.isArray(raw.products)) {
    errors.push("products must be an array");
    return { ok: false, errors, products };
  }

  const seenIds = new Set<string>();

  raw.products.forEach((item, index) => {
    const at = `products[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${at}: must be an object`);
      return;
    }

    const id = item.id;
    if (!isNonEmptyString(id) || !ID_RE.test(id)) {
      errors.push(`${at}: id must be a non-empty string of a-z, 0-9 and "-"`);
    } else if (seenIds.has(id)) {
      errors.push(`${at}: duplicate id "${id}"`);
    } else {
      seenIds.add(id);
    }

    const label = isNonEmptyString(id) ? `${at} (${id})` : at;

    for (const field of ["title", "brand", "seller", "store", "delivery"] as const) {
      if (!isNonEmptyString(item[field])) errors.push(`${label}: ${field} must be a non-empty string`);
    }

    const price = item.price;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
      errors.push(`${label}: price must be a number greater than 0`);
    }

    const oldPrice = item.oldPrice;
    if (oldPrice !== undefined) {
      if (typeof oldPrice !== "number" || !Number.isFinite(oldPrice) || oldPrice <= 0) {
        errors.push(`${label}: oldPrice must be a number greater than 0`);
      } else if (typeof price === "number" && oldPrice <= price) {
        errors.push(`${label}: oldPrice must be greater than price`);
      }
    }

    const rating = item.rating;
    if (typeof rating !== "number" || !Number.isFinite(rating) || rating < 0 || rating > 5) {
      errors.push(`${label}: rating must be a number from 0 to 5`);
    }

    const reviews = item.reviews;
    if (typeof reviews !== "number" || !Number.isInteger(reviews) || reviews < 0) {
      errors.push(`${label}: reviews must be an integer 0 or more`);
    }

    const url = item.url;
    if (typeof url !== "string" || !/^https?:\/\//.test(url)) {
      errors.push(`${label}: url must start with http:// or https://`);
    }

    const image = item.image;
    if (image !== null && !isNonEmptyString(image)) {
      errors.push(`${label}: image must be a non-empty string or null`);
    }

    if (typeof item.description !== "string") {
      errors.push(`${label}: description must be a string`);
    }

    const specs: ProductSpec[] = [];
    if (!Array.isArray(item.specs)) {
      errors.push(`${label}: specs must be an array`);
    } else {
      item.specs.forEach((spec, specIndex) => {
        if (!isRecord(spec) || !isNonEmptyString(spec.name) || !isNonEmptyString(spec.value)) {
          errors.push(`${label}: specs[${specIndex}] must have non-empty name and value`);
        } else {
          specs.push({ name: spec.name.trim(), value: spec.value.trim() });
        }
      });
    }

    if (item.partner !== undefined && typeof item.partner !== "boolean") {
      errors.push(`${label}: partner must be a boolean`);
    }

    if (errors.length === 0) {
      products.push({
        id: id as string,
        title: (item.title as string).trim(),
        brand: (item.brand as string).trim(),
        seller: (item.seller as string).trim(),
        store: (item.store as string).trim(),
        price: price as number,
        oldPrice: oldPrice as number | undefined,
        rating: rating as number,
        reviews: reviews as number,
        url: url as string,
        image: image as string | null,
        delivery: (item.delivery as string).trim(),
        specs,
        description: (item.description as string).trim(),
        partner: item.partner === true,
      });
    }
  });

  return { ok: errors.length === 0, errors, products };
}

let cached: Product[] | null = null;

/** Validated products from the manual feed. Throws when the feed is broken. */
export function loadFeed(): Product[] {
  if (cached) return cached;
  const result = validateFeed(rawFeed);
  if (!result.ok) {
    throw new Error(`Invalid data/feed.json:\n${result.errors.join("\n")}`);
  }
  cached = result.products;
  return cached;
}

export function getFeedProduct(id: string): Product | null {
  return loadFeed().find((product) => product.id === id) ?? null;
}
