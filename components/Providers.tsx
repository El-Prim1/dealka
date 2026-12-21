"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Currency, FavoriteEntry, Lang, Product } from "@/lib/types";
import { loadFavorites, saveFavorites } from "@/lib/favorites";

const LANG_KEY = "dealka:lang";
const CURRENCY_KEY = "dealka:currency";
const EMAIL_KEY = "dealka:email";
const EMAIL_PROMPT_KEY = "dealka:email-prompt-seen";

interface AppContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  favorites: Record<string, FavoriteEntry>;
  isFavorite: (id: string) => boolean;
  toggleFavorite: (product: Product) => void;
  email: string | null;
  linkEmail: (email: string) => void;
  emailModalOpen: boolean;
  openEmailModal: () => void;
  closeEmailModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage is blocked — settings stay in memory */
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [lang, setLang] = useState<Lang>("RU");
  const [currency, setCurrency] = useState<Currency>("KZT");
  const [favorites, setFavorites] = useState<Record<string, FavoriteEntry>>({});
  const [email, setEmail] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  /* load saved settings; show the e-mail modal only on the first visit */
  useEffect(() => {
    const storedLang = readStorage(LANG_KEY);
    if (storedLang === "RU" || storedLang === "EN") setLang(storedLang);
    const storedCurrency = readStorage(CURRENCY_KEY);
    if (storedCurrency === "KZT" || storedCurrency === "RUB") setCurrency(storedCurrency);
    const storedEmail = readStorage(EMAIL_KEY);
    if (storedEmail) setEmail(storedEmail);
    setFavorites(loadFavorites());
    if (!storedEmail && !readStorage(EMAIL_PROMPT_KEY)) setEmailModalOpen(true);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) writeStorage(LANG_KEY, lang);
  }, [hydrated, lang]);

  useEffect(() => {
    if (hydrated) writeStorage(CURRENCY_KEY, currency);
  }, [hydrated, currency]);

  useEffect(() => {
    if (!hydrated) return;
    if (email) writeStorage(EMAIL_KEY, email);
  }, [hydrated, email]);

  useEffect(() => {
    if (hydrated) saveFavorites(favorites);
  }, [hydrated, favorites]);

  const toggleFavorite = useCallback((product: Product) => {
    setFavorites((prev) => {
      const next = { ...prev };
      if (next[product.id]) {
        delete next[product.id];
      } else {
        next[product.id] = { product, addedAt: Date.now() };
      }
      return next;
    });
  }, []);

  const isFavorite = useCallback((id: string) => Boolean(favorites[id]), [favorites]);

  const linkEmail = useCallback((value: string) => {
    const next = value.trim();
    if (!next.includes("@")) return;
    setEmail(next);
  }, []);

  const openEmailModal = useCallback(() => setEmailModalOpen(true), []);

  /* closing the modal counts as a refusal: do not ask again on the next visit */
  const closeEmailModal = useCallback(() => {
    setEmailModalOpen(false);
    writeStorage(EMAIL_PROMPT_KEY, "1");
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      currency,
      setCurrency,
      favorites,
      isFavorite,
      toggleFavorite,
      email,
      linkEmail,
      emailModalOpen,
      openEmailModal,
      closeEmailModal,
    }),
    [
      lang,
      currency,
      favorites,
      isFavorite,
      toggleFavorite,
      email,
      linkEmail,
      emailModalOpen,
      openEmailModal,
      closeEmailModal,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside Providers");
  return ctx;
}
