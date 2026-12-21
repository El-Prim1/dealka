"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Heart, ImageOff, Truck, X } from "lucide-react";
import { useApp } from "./Providers";
import { T } from "@/lib/i18n";
import { discountPercent, formatPrice, formatRating, formatReviews } from "@/lib/format";
import { STORE_DOT } from "@/lib/data";
import type { Product } from "@/lib/types";

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
}

/** Quick look at the product. "Подробнее" opens the full product page. */
export function ProductModal({ product, onClose }: ProductModalProps) {
  const { lang, currency, isFavorite, toggleFavorite } = useApp();
  const t = T[lang];

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const favorite = isFavorite(product.id);
  const discount = discountPercent(product.price, product.oldPrice);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-4 pb-6 pt-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
      onClick={onClose}
    >
      <div className="flex min-h-full items-center justify-center">
        <div
          className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div
            className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl ${
              product.noPhoto ? "bg-[#ECEEF1]" : product.gradient
            }`}
          >
            {product.noPhoto ? (
              <div className="flex flex-col items-center gap-2 text-[#9AA1AD]">
                <ImageOff className="h-10 w-10" aria-hidden />
                <span className="text-sm font-medium">{t.noPhoto}</span>
              </div>
            ) : (
              <span className="text-[96px] leading-none" aria-hidden>
                {product.emoji}
              </span>
            )}
            <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: STORE_DOT[product.store] }}
                aria-hidden
              />
              {product.store}
            </span>
            <button
              type="button"
              aria-label={t.close}
              onClick={onClose}
              className="absolute right-3 top-3 rounded-full bg-white/90 p-2 shadow-sm transition hover:scale-105"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5">
            <span className="text-[26px] font-bold leading-8">
              {formatPrice(product.price, currency)}
            </span>
            {discount > 0 && product.oldPrice && (
              <>
                <span className="text-[15px] text-[#9AA1AD] line-through">
                  {formatPrice(product.oldPrice, currency)}
                </span>
                <span className="rounded-md bg-[var(--discount)] px-1.5 py-0.5 text-xs font-bold text-white">
                  −{discount}%
                </span>
              </>
            )}
          </div>

          <p className="mt-1 text-[13px] text-[var(--muted)]">
            <span className="text-[#F5A623]">★</span> {formatRating(product.rating, lang)} ·{" "}
            {formatReviews(product.reviews, lang)} {t.reviews}
          </p>

          <h2 className="mt-2 text-base font-medium leading-6 [overflow-wrap:anywhere]">
            {product.title}
          </h2>

          <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--muted)]">
            <Truck className="h-4 w-4 shrink-0" aria-hidden />
            {t.delivery}: {product.delivery}
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                aria-label={t.favorites}
                aria-pressed={favorite}
                onClick={() => toggleFavorite(product)}
                className="group flex items-center justify-center rounded-xl px-4 py-3 ring-1 ring-inset ring-[var(--line)] transition hover:bg-[var(--bg)]"
              >
                <Heart
                  className={`h-5 w-5 transition group-hover:fill-[#E11D48] group-hover:text-[#E11D48] ${
                    favorite ? "fill-[#E11D48] text-[#E11D48]" : "fill-none text-[#9AA1AD]"
                  }`}
                />
              </button>
              <a
                href={product.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-1 items-center justify-center rounded-xl bg-[var(--accent)] py-3 text-center text-[15px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] active:scale-[0.98]"
              >
                {t.toStore}
              </a>
            </div>
            <Link
              href={`/product/${product.id}`}
              onClick={onClose}
              className="w-full rounded-xl py-3 text-center text-sm font-semibold text-[var(--accent-ink)] ring-1 ring-inset ring-[#7A5D04]/40 transition hover:bg-[#EAB308]/15 active:scale-[0.98]"
            >
              {t.details}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
