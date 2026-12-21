"use client";

import Link from "next/link";
import { Heart, ImageOff, Truck } from "lucide-react";
import { useApp } from "./Providers";
import { T } from "@/lib/i18n";
import { discountPercent, formatPrice, formatRating, formatReviews } from "@/lib/format";
import { STORE_DOT } from "@/lib/data";
import type { Product } from "@/lib/types";

interface ProductCardProps {
  product: Product;
  onPreview: (product: Product) => void;
}

export function ProductCard({ product: p, onPreview }: ProductCardProps) {
  const { lang, currency, isFavorite, toggleFavorite } = useApp();
  const t = T[lang];
  const favorite = isFavorite(p.id);
  const discount = discountPercent(p.price, p.oldPrice);

  return (
    <article className="flex flex-col rounded-2xl bg-[var(--card)] p-3 shadow-[0_1px_4px_rgba(15,17,21,0.05)] ring-1 ring-black/[0.03] transition hover:shadow-[0_8px_28px_rgba(15,17,21,0.10)]">
      <div
        className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl ${
          p.noPhoto ? "bg-[#ECEEF1]" : p.gradient
        }`}
      >
        <button
          type="button"
          onClick={() => onPreview(p)}
          aria-label={p.title}
          className="flex h-full w-full items-center justify-center"
        >
          {p.noPhoto ? (
            <span className="flex flex-col items-center gap-2 text-[#9AA1AD]">
              <ImageOff className="h-9 w-9" aria-hidden />
              <span className="text-xs font-medium">{t.noPhoto}</span>
            </span>
          ) : (
            <span className="text-[64px] leading-none drop-shadow-sm sm:text-[72px]" aria-hidden>
              {p.emoji}
            </span>
          )}
        </button>

        {discount > 0 && (
          <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-[var(--discount)] px-1.5 py-0.5 text-xs font-bold text-white">
            −{discount}%
          </span>
        )}

        <span className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[var(--text)] backdrop-blur">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: STORE_DOT[p.store] }}
            aria-hidden
          />
          {p.store}
        </span>

        <button
          type="button"
          aria-label={t.favorites}
          aria-pressed={favorite}
          onClick={() => toggleFavorite(p)}
          className="group absolute right-2 top-2 rounded-full bg-white/90 p-2 shadow-sm backdrop-blur transition hover:scale-110 active:scale-95"
        >
          <Heart
            className={`h-[18px] w-[18px] transition group-hover:fill-[#E11D48] group-hover:text-[#E11D48] ${
              favorite ? "fill-[#E11D48] text-[#E11D48]" : "fill-white text-[#9AA1AD]"
            }`}
          />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
        <span className="text-[20px] font-bold leading-6 text-[var(--text)]">
          {formatPrice(p.price, currency)}
        </span>
        {discount > 0 && p.oldPrice && (
          <span className="text-[13px] text-[#9AA1AD] line-through">
            {formatPrice(p.oldPrice, currency)}
          </span>
        )}
      </div>

      <p className="mt-1 text-xs text-[var(--muted)]">
        <span className="text-[#F5A623]">★</span> {formatRating(p.rating, lang)} ·{" "}
        {formatReviews(p.reviews, lang)} {t.reviews}
      </p>

      <h2 className="mt-1.5 line-clamp-2 min-h-[40px] text-sm leading-5 text-[var(--text)] [overflow-wrap:anywhere]">
        <button type="button" onClick={() => onPreview(p)} className="text-left">
          {p.title}
        </button>
      </h2>

      <p className="mt-1 flex items-center gap-1 text-xs text-[var(--muted)]">
        <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {t.delivery}: {p.delivery}
      </p>

      <div className="mt-auto flex flex-col gap-2 pt-3">
        <a
          href={p.url}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-center text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] active:scale-[0.98]"
        >
          {t.toStore}
        </a>
        <Link
          href={`/product/${p.id}`}
          className="w-full rounded-xl py-2.5 text-center text-sm font-semibold text-[var(--accent-ink)] ring-1 ring-inset ring-[#7A5D04]/40 transition hover:bg-[#EAB308]/15 active:scale-[0.98]"
        >
          {t.details}
        </Link>
      </div>
    </article>
  );
}
