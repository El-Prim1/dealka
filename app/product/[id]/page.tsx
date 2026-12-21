"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Heart, ImageOff, Truck } from "lucide-react";
import { useApp } from "@/components/Providers";
import { T } from "@/lib/i18n";
import { discountPercent, formatPrice, formatRating, formatReviews } from "@/lib/format";
import { getProductById, STORE_DOT } from "@/lib/data";

export default function ProductPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? decodeURIComponent(params.id) : "";
  const { lang, currency, isFavorite, toggleFavorite } = useApp();
  const t = T[lang];
  const product = getProductById(id, lang);

  if (!product) {
    return (
      <section className="py-24 text-center">
        <h1 className="text-2xl font-extrabold">{t.productNotFound}</h1>
        <Link
          href="/"
          className="mt-6 inline-block rounded-2xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)]"
        >
          {t.backHome}
        </Link>
      </section>
    );
  }

  const favorite = isFavorite(product.id);
  const discount = discountPercent(product.price, product.oldPrice);

  return (
    <article className="grid gap-6 pb-24 pt-6 sm:pt-8 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] md:gap-10">
      <div
        className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-2xl ${
          product.noPhoto ? "bg-[#ECEEF1]" : product.gradient
        }`}
      >
        {product.noPhoto ? (
          <div className="flex flex-col items-center gap-2 text-[#9AA1AD]">
            <ImageOff className="h-12 w-12" aria-hidden />
            <span className="text-sm font-medium">{t.noPhoto}</span>
          </div>
        ) : (
          <span className="text-[140px] leading-none sm:text-[180px]" aria-hidden>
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
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[32px] font-bold leading-tight text-[var(--text)]">
            {formatPrice(product.price, currency)}
          </span>
          {discount > 0 && product.oldPrice && (
            <>
              <span className="text-[17px] text-[#9AA1AD] line-through">
                {formatPrice(product.oldPrice, currency)}
              </span>
              <span className="rounded-md bg-[var(--discount)] px-2 py-0.5 text-sm font-bold text-white">
                −{discount}%
              </span>
            </>
          )}
        </div>

        <p className="mt-2 text-[13px] text-[var(--muted)]">
          <span className="text-[#F5A623]">★</span> {formatRating(product.rating, lang)} ·{" "}
          {formatReviews(product.reviews, lang)} {t.reviews}
        </p>

        <h1 className="mt-3 text-xl font-bold leading-7 text-[var(--text)] [overflow-wrap:anywhere] sm:text-2xl sm:leading-8">
          {product.title}
        </h1>

        <p className="mt-3 flex items-center gap-1.5 text-sm text-[var(--muted)]">
          <Truck className="h-4 w-4 shrink-0" aria-hidden />
          {t.delivery}: {product.delivery}
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center rounded-xl bg-[var(--accent)] py-3 text-[15px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          >
            {t.toStore}
          </a>
          <button
            type="button"
            aria-label={t.favorites}
            aria-pressed={favorite}
            onClick={() => toggleFavorite(product)}
            className="group flex items-center justify-center rounded-xl px-5 py-3 ring-1 ring-inset ring-[var(--line)] transition hover:bg-white"
          >
            <Heart
              className={`h-5 w-5 transition group-hover:fill-[#E11D48] group-hover:text-[#E11D48] ${
                favorite ? "fill-[#E11D48] text-[#E11D48]" : "fill-none text-[#9AA1AD]"
              }`}
            />
          </button>
        </div>

        {product.specs.length > 0 && (
          <section className="mt-8">
            <h2 className="text-base font-bold">{t.specsTitle}</h2>
            <dl className="mt-3 overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.03]">
              {product.specs.map((spec, index) => (
                <div
                  key={spec.name}
                  className={`flex flex-wrap gap-x-4 px-4 py-3 text-sm ${
                    index > 0 ? "border-t border-[var(--line)]" : ""
                  }`}
                >
                  <dt className="w-48 text-[var(--muted)]">{spec.name}</dt>
                  <dd className="min-w-0 flex-1 text-[var(--text)]">{spec.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {product.description && (
          <section className="mt-8">
            <h2 className="text-base font-bold">{t.descriptionTitle}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{product.description}</p>
          </section>
        )}
      </div>
    </article>
  );
}
