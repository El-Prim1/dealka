"use client";

import { useMemo } from "react";
import { Mail } from "lucide-react";
import { useApp } from "@/components/Providers";
import { ProductGrid } from "@/components/ProductGrid";
import { localizeProduct } from "@/lib/data";
import { T } from "@/lib/i18n";

export default function FavoritesPage() {
  const { lang, favorites, email, openEmailModal } = useApp();
  const t = T[lang];

  const products = useMemo(
    () =>
      Object.values(favorites)
        .sort((a, b) => b.addedAt - a.addedAt)
        .map((entry) => localizeProduct(entry.product, lang)),
    [favorites, lang],
  );

  return (
    <section className="pb-24 pt-6 sm:pt-8">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t.favorites}</h1>

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_4px_rgba(15,17,21,0.05)] ring-1 ring-black/[0.03]">
        <Mail className="h-5 w-5 shrink-0 text-[var(--accent-ink)]" aria-hidden />
        <div className="min-w-0 flex-1">
          {email ? (
            <p className="text-sm text-[var(--text)] [overflow-wrap:anywhere]">
              {t.emailLinked} <span className="font-semibold">{email}</span>
            </p>
          ) : (
            <>
              <p className="text-sm font-semibold text-[var(--text)]">{t.emailSectionTitle}</p>
              <p className="mt-0.5 text-sm text-[var(--muted)]">{t.emailSectionText}</p>
            </>
          )}
        </div>
        {!email && (
          <button
            type="button"
            onClick={openEmailModal}
            className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[var(--text)] ring-1 ring-[var(--line)] transition hover:ring-[#7A5D04]/50"
          >
            {t.bindEmail}
          </button>
        )}
      </div>

      {products.length === 0 ? (
        <p className="py-20 text-center text-[15px] text-[var(--muted)]">{t.noFavorites}</p>
      ) : (
        <div className="mt-6">
          <ProductGrid products={products} />
        </div>
      )}
    </section>
  );
}
