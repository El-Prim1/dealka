export type Lang = "RU" | "EN";
export type Currency = "KZT" | "RUB";

export interface ProductSpec {
  name: string;
  value: string;
}

/** Product in the feed format (stage 2). Prices are always in KZT. */
export interface Product {
  id: string;
  title: string;
  brand: string;
  seller: string;
  price: number; // in KZT
  oldPrice?: number; // in KZT
  rating: number;
  reviews: number;
  store: string;
  delivery: string;
  url: string;
  image: string | null;
  description: string;
  specs: ProductSpec[];
  partner: boolean;
}

export interface FavoriteEntry {
  product: Product;
  addedAt: number;
}
