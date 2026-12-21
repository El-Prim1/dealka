"use client";

import Link from "next/link";
import { Heart, Mail } from "lucide-react";
import { useApp } from "./Providers";
import { T } from "@/lib/i18n";
import type { Currency, Lang } from "@/lib/types";

export function Header() {
  const { lang, setLang, currency, setCurrency, favorites, email, openEmailModal } = useApp();
  const t = T[lang];
  const favCount = Object.keys(favorites).length;

  return (
    <header className="sticky top-0 z-30 bg-[#F6F7F9]/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 xl:px-10">
        <Link href="/" className="text-[22px] font-extrabold tracking-tight text-black">
          Dealka
          <span className="ml-1 inline-block h-2.5 w-2.5 rounded-full bg-[#EAB308] align-baseline" aria-hidden />
        </Link>

        <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-4">
          <div className="flex items-center text-sm font-medium" role="group" aria-label="Language">
            {(["RU", "EN"] as Lang[]).map((l, i) => (
              <span key={l} className="flex items-center">
                {i > 0 && <span className="mx-1 text-[#C9CED6]">|</span>}
                <button
                  type="button"
                  onClick={() => setLang(l)}
                  aria-pressed={lang === l}
                  className={
                    lang === l
                      ? "rounded-md bg-[var(--accent)] px-1.5 py-0.5 font-bold text-[var(--accent-text)]"
                      : "rounded-md px-1.5 py-0.5 text-[#9AA1AD] hover:text-[var(--accent-ink)]"
                  }
                >
                  {l}
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center text-sm font-medium" role="group" aria-label="Currency">
            {(["KZT", "RUB"] as Currency[]).map((c, i) => (
              <span key={c} className="flex items-center">
                {i > 0 && <span className="mx-1 text-[#C9CED6]">|</span>}
                <button
                  type="button"
                  onClick={() => setCurrency(c)}
                  aria-pressed={currency === c}
                  className={
                    currency === c
                      ? "rounded-md bg-[var(--accent)] px-1.5 py-0.5 font-bold text-[var(--accent-text)]"
                      : "rounded-md px-1.5 py-0.5 text-[#9AA1AD] hover:text-[var(--accent-ink)]"
                  }
                >
                  {c}
                </button>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={openEmailModal}
            className="flex max-w-[180px] items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium ring-1 ring-[var(--line)] transition hover:ring-[#7A5D04]/50"
          >
            <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" aria-hidden />
            <span className="truncate">{email ?? t.bindEmail}</span>
          </button>

          <Link
            href="/favorites"
            className="group relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition hover:bg-white"
          >
            <span className="relative">
              <Heart
                className={`h-5 w-5 text-[#E11D48] transition group-hover:fill-[#E11D48] ${
                  favCount ? "fill-[#E11D48]" : "fill-none"
                }`}
              />
              {favCount > 0 && (
                <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E11D48] px-0.5 text-[10px] font-bold leading-none text-white">
                  {favCount}
                </span>
              )}
            </span>
            <span className="hidden sm:inline">{t.favorites}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
