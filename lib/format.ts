import type { Currency, Lang } from "./types";

export const KZT_PER_RUB = 5.4;

export function formatPrice(kzt: number, currency: Currency): string {
  if (currency === "KZT") {
    return `${Math.round(kzt).toLocaleString("ru-RU")} ₸`;
  }
  const rub = Math.round(kzt / KZT_PER_RUB / 10) * 10;
  return `${rub.toLocaleString("ru-RU")} ₽`;
}

/** Converts amounts like "25 000 ₸" in example texts to rubles when RUB is selected. */
export function convertMoneyText(text: string, currency: Currency): string {
  if (currency === "KZT") return text;
  return text.replace(/(\d[\d\s\u00A0]*)\s*₸/g, (match, digits: string) => {
    const kzt = Number(digits.replace(/[\s\u00A0]/g, ""));
    if (!Number.isFinite(kzt)) return match;
    const rub = Math.round(kzt / KZT_PER_RUB / 10) * 10;
    return `${rub.toLocaleString("ru-RU")} ₽`;
  });
}

export function discountPercent(price: number, oldPrice?: number): number {
  if (!oldPrice || oldPrice <= price) return 0;
  return Math.round((1 - price / oldPrice) * 100);
}

export function formatRating(rating: number, lang: Lang): string {
  const fixed = rating.toFixed(1);
  return lang === "RU" ? fixed.replace(".", ",") : fixed;
}

export function formatReviews(count: number, lang: Lang): string {
  return count.toLocaleString(lang === "RU" ? "ru-RU" : "en-US");
}
