"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { useApp } from "./Providers";
import { T } from "@/lib/i18n";
import { convertMoneyText } from "@/lib/format";

interface SearchBarProps {
  query?: string;
}

export function SearchBar({ query = "" }: SearchBarProps) {
  const router = useRouter();
  const { lang, currency } = useApp();
  const t = T[lang];
  const [value, setValue] = useState(query);

  useEffect(() => {
    setValue(query);
  }, [query]);

  const placeholder = convertMoneyText(t.placeholder, currency);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextQuery = value.trim() || placeholder;
    router.push(`/search?q=${encodeURIComponent(nextQuery)}`);
  };

  return (
    <form
      className="mx-auto flex h-14 w-full max-w-[720px] items-center gap-2 rounded-2xl bg-[var(--card)] p-1.5 shadow-[0_2px_16px_rgba(15,17,21,0.08)] ring-1 ring-[var(--line)] focus-within:ring-2 focus-within:ring-[var(--focus)]"
      onSubmit={submit}
    >
      <Search className="ml-2.5 h-5 w-5 shrink-0 text-[#9AA1AD]" aria-hidden />
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-label={t.search}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text)] outline-none [overflow-wrap:anywhere]"
      />
      {value && (
        <button
          type="button"
          aria-label={t.close}
          onClick={() => setValue("")}
          className="shrink-0 rounded-full p-1.5 text-[#9AA1AD] transition hover:bg-[var(--bg)] hover:text-[var(--text)]"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      <button
        type="submit"
        className="h-full shrink-0 rounded-xl bg-[var(--search-bg)] px-4 text-[15px] font-semibold text-[var(--search-text)] transition hover:bg-[var(--search-hover)] active:scale-[0.98] sm:px-7"
      >
        {t.search}
      </button>
    </form>
  );
}
