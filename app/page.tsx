"use client";

import { useRouter } from "next/navigation";
import { SearchBar } from "@/components/SearchBar";
import { useApp } from "@/components/Providers";
import { T } from "@/lib/i18n";
import { convertMoneyText } from "@/lib/format";

export default function HomePage() {
  const router = useRouter();
  const { lang, currency } = useApp();
  const t = T[lang];

  return (
    <section className="pb-24 pt-14 sm:pt-24">
      <h1 className="text-center text-[clamp(32px,6vw,52px)] font-extrabold leading-tight tracking-tight">
        {t.title}
      </h1>
      <p className="mt-3 text-center text-[15px] text-[#6B7280] sm:text-base">{t.slogan}</p>

      <div className="mt-8">
        <SearchBar />
      </div>

      <div className="mx-auto mt-5 flex max-w-[720px] flex-wrap justify-center gap-2">
        {t.chips.map((chip) => {
          const text = convertMoneyText(chip, currency);
          return (
            <button
              key={chip}
              type="button"
              onClick={() => router.push(`/search?q=${encodeURIComponent(text)}`)}
              className="rounded-full bg-white px-4 py-2 text-sm text-[var(--text)] shadow-sm ring-1 ring-[var(--line)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-text)] hover:ring-[var(--accent)] active:scale-[0.98]"
            >
              {text}
            </button>
          );
        })}
      </div>
    </section>
  );
}
