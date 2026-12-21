export type Lang = "RU" | "EN";
export type Currency = "KZT" | "RUB";
export type Category = "humidifier" | "laptop" | "sneakers" | "robot";

export interface ProductSpec {
  name: string;
  value: string;
}

export interface Product {
  id: string;
  title: string;
  price: number; // in KZT
  oldPrice?: number; // in KZT
  rating: number;
  reviews: number;
  store: string;
  delivery: string;
  emoji: string;
  gradient: string;
  noPhoto: boolean;
  url: string;
  description: string;
  specs: ProductSpec[];
}

export interface FavoriteEntry {
  product: Product;
  addedAt: number;
}
