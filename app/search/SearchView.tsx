"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SearchBar } from "@/components/SearchBar";
import { ProductGrid } from "@/components/ProductGrid";
import { useApp } from "@/components/Providers";
import { PAGE_SIZE } from "@/lib/data";
import { T } from "@/lib/i18n";
import type { Product } from "@/lib/types";

export function SearchView() {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const { lang, currency } = useApp();
  const t = T[lang];

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [rateLimited, setRateLimited] = useState(false);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setLoading(true);
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, lang, currency });
    fetch(`/api/search?${params.toString()}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { products: [] }))
      .then((data: { products?: Product[]; warning?: string }) => {
        setProducts(Array.isArray(data.products) ? data.products : []);
        setRateLimited(data.warning === "rate_limit");
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setProducts([]);
        setRateLimited(false);
        setLoading(false);
      });
    return () => controller.abort();
  }, [query, lang, currency]);

  const shown = products.slice(0, visibleCount);
  const hasMore = visibleCount < products.length;

  return (
    <section className="pb-16 pt-6 sm:pt-8">
      <h1 className="sr-only">{t.results}</h1>
      <SearchBar query={query} />

      {!loading && rateLimited && (
        <p
          role="status"
          className="mt-6 rounded-2xl bg-[#FFF8E1] px-4 py-3 text-sm text-[#7A5D04] ring-1 ring-[#7A5D04]/15"
        >
          {t.rateLimitWarning}
        </p>
      )}

      {!loading && products.length === 0 ? (
        <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-8 text-center shadow-[0_1px_4px_rgba(15,17,21,0.05)] ring-1 ring-black/[0.03]">
          <p className="text-base font-semibold text-[var(--text)]">{t.noResults}</p>
          <p className="mt-2 text-sm text-[var(--muted)]">{t.noResultsHint}</p>
        </div>
      ) : (
        <div className="mt-8">
          <ProductGrid products={shown} />
        </div>
      )}

      {shown.length > 0 && (
        <div className="mt-10 text-center">
          {hasMore ? (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              className="rounded-2xl bg-white px-8 py-3.5 text-[15px] font-semibold text-[var(--text)] ring-1 ring-[var(--line)] transition hover:text-[var(--accent-ink)] hover:ring-[#7A5D04]/60 active:scale-[0.98]"
            >
              {t.showMore}
            </button>
          ) : (
            <p className="text-sm text-[#9AA1AD]">{t.allShown}</p>
          )}
        </div>
      )}
    </section>
  );
}
