"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useApp } from "./Providers";
import { T } from "@/lib/i18n";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function EmailModal() {
  const { lang, email, emailModalOpen, linkEmail, closeEmailModal } = useApp();
  const t = T[lang];
  const [value, setValue] = useState("");

  useEffect(() => {
    if (emailModalOpen) setValue("");
  }, [emailModalOpen]);

  useEffect(() => {
    if (!emailModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeEmailModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [emailModalOpen, closeEmailModal]);

  if (!emailModalOpen) return null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidEmail(value)) return;
    linkEmail(value);
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-4 pb-6 pt-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.emailTitle}
      onClick={closeEmailModal}
    >
      <div className="flex min-h-full items-center justify-center">
        <div
          className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-lg font-bold">{t.emailTitle}</h2>
            <button
              type="button"
              aria-label={t.close}
              onClick={closeEmailModal}
              className="shrink-0 rounded-full p-1 text-[#9AA1AD] transition hover:bg-[var(--bg)] hover:text-[var(--text)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1.5 text-sm leading-5 text-[var(--muted)]">{t.emailText}</p>

          {email ? (
            <>
              <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 [overflow-wrap:anywhere]">
                {t.emailDone} {email}
              </p>
              <button
                type="button"
                onClick={closeEmailModal}
                className="mt-5 w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)]"
              >
                {t.close}
              </button>
            </>
          ) : (
            <form onSubmit={submit}>
              <input
                type="email"
                required
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={t.emailPlaceholder}
                aria-label="E-mail"
                className="mt-5 h-12 w-full rounded-xl bg-[var(--bg)] px-4 text-[15px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-[var(--focus)]"
              />
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!isValidEmail(value)}
                  className="w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
                >
                  {t.emailSubmit}
                </button>
                <button
                  type="button"
                  onClick={closeEmailModal}
                  className="w-full rounded-xl py-3 text-sm font-semibold ring-1 ring-inset ring-[var(--line)] transition hover:bg-[var(--bg)]"
                >
                  {t.emailContinue}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
