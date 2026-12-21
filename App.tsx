import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Heart,
  Home,
  ImageOff,
  LayoutGrid,
  Mail,
  Search,
  Store,
  Truck,
  X,
} from "lucide-react";

/* ---------------------------------- types --------------------------------- */

type Lang = "RU" | "EN";
type Currency = "KZT" | "RUB";
type View = "home" | "results";
type Category = "humidifier" | "laptop" | "sneakers" | "robot";

interface Product {
  id: string;
  title: string;
  price: number; // in KZT
  oldPrice: number; // in KZT
  rating: number;
  reviews: number;
  store: string;
  delivery: string;
  emoji: string;
  gradient: string;
  noPhoto: boolean;
}

interface FavoriteEntry {
  recordId: string;
  product: Product;
}

/* ---------------------------------- data ---------------------------------- */

const STORES = ["Kaspi", "Ozon", "Wildberries"];
const STORE_DOT: Record<string, string> = {
  Kaspi: "#F14635",
  Ozon: "#005BFF",
  Wildberries: "#CB11AB",
};
const DELIVERIES_RU = ["завтра", "послезавтра", "сегодня", "через 2 дня"];
const DELIVERIES_EN = ["tomorrow", "in 2 days", "today", "in 2 days"];
const GRADIENTS = [
  "bg-gradient-to-br from-sky-100 via-blue-50 to-white",
  "bg-gradient-to-br from-teal-100 via-emerald-50 to-white",
  "bg-gradient-to-br from-violet-100 via-purple-50 to-white",
  "bg-gradient-to-br from-amber-100 via-orange-50 to-white",
  "bg-gradient-to-br from-rose-100 via-pink-50 to-white",
  "bg-gradient-to-br from-indigo-100 via-slate-50 to-white",
];

const CATALOG: Record<
  Category,
  { emojis: string[]; titles: string[]; prices: number[] }
> = {
  humidifier: {
    emojis: ["💧", "🌫️", "🫧", "💨"],
    titles: [
      "Увлажнитель воздуха ультразвуковой, 4 л, долив сверху, тихий, для спальни",
      "Увлажнитель воздуха с гигрометром и пультом, бак 5 л, ночной режим",
      "Компактный увлажнитель для детской комнаты, 2,5 л, автоотключение",
      "Увлажнитель воздуха паровой, тёплый и холодный пар, 3,5 л",
      "Увлажнитель с ароматизацией и подсветкой, верхний долив, 4,2 л",
      "Тихий увлажнитель 26 дБ, керамический фильтр, бак 3 л",
      "Увлажнитель воздуха напольный, 6 л, на комнату до 40 м²",
      "Мини-увлажнитель USB для рабочего стола, 500 мл",
      "Увлажнитель с ионизацией воздуха и дисплеем влажности, 4,5 л",
      "Увлажнитель воздуха умный, управление с телефона, 5 л",
      "Увлажнитель для растений и спальни, регулировка пара, 3,8 л",
      "Увлажнитель воздуха с функцией очистки, HEPA-фильтр, 4 л",
    ],
    prices: [24990, 18990, 12990, 21990, 16990, 14990, 32990, 5990, 27990, 29990, 13990, 34990],
  },
  laptop: {
    emojis: ["💻", "🖥️", "⌨️", "💻"],
    titles: [
      "Ноутбук 15,6″, Intel Core i5, 16 ГБ ОЗУ, SSD 512 ГБ",
      "Ноутбук 14″ лёгкий, AMD Ryzen 5, 16 ГБ, SSD 512 ГБ, подсветка",
      "Ноутбук игровой 15,6″ 144 Гц, RTX 4050, 16 ГБ, SSD 1 ТБ",
      "Ноутбук 13,3″ ультрабук, 16 ГБ, SSD 256 ГБ, вес 1,2 кг",
      "Ноутбук 15,6″ для учёбы, Core i3, 8 ГБ, SSD 256 ГБ",
      "Ноутбук 16″, Ryzen 7, 32 ГБ, SSD 1 ТБ, экран 2,5K",
      "Ноутбук 14″ трансформер с сенсорным экраном, стилус в комплекте",
      "Ноутбук 15,6″, Core i7, 16 ГБ, SSD 512 ГБ, металлический корпус",
      "Ноутбук игровой 17,3″, RTX 4060, 32 ГБ, SSD 1 ТБ",
      "Ноутбук 14″, Core i5, 8 ГБ, SSD 512 ГБ, сканер отпечатка",
      "Ноутбук 15,6″ с большим экраном и цифровой клавиатурой, 16 ГБ",
      "Ноутбук 13″ для путешествий, 16 ГБ, SSD 512 ГБ, зарядка USB-C",
    ],
    prices: [429990, 389990, 549990, 449990, 249990, 529990, 399990, 479990, 699990, 359990, 319990, 469990],
  },
  sneakers: {
    emojis: ["👟", "🏃", "👟", "⚡"],
    titles: [
      "Кроссовки для бега с амортизацией, лёгкая сетка, унисекс",
      "Кроссовки беговые с карбоновой пластиной, для марафона",
      "Кроссовки для бега по асфальту, мягкая подошва EVA",
      "Кроссовки трейловые с протектором, водоотталкивающая пропитка",
      "Кроссовки для ежедневных тренировок, дышащий верх",
      "Кроссовки беговые женские, поддержка свода стопы",
      "Кроссовки мужские для бега, усиленный задник, отражатели",
      "Кроссовки лёгкие для зала и бега, вес 220 г",
      "Кроссовки для бега с гелевой вставкой в пятке",
      "Кроссовки беговые с широкой колодкой, размерный ряд 40–46",
      "Кроссовки для интервальных тренировок, отзывчивая пена",
      "Кроссовки беговые с бесшовным верхом, не натирают",
    ],
    prices: [34990, 79990, 29990, 42990, 27990, 32990, 36990, 24990, 39990, 31990, 45990, 28990],
  },
  robot: {
    emojis: ["🤖", "🧹", "🐱", "🤖"],
    titles: [
      "Робот-пылесос с влажной уборкой, не путается в шерсти, лидар",
      "Робот-пылесос с базой самоочистки, для дома с котом",
      "Робот-пылесос тихий, управление с телефона, карты комнат",
      "Робот-пылесос с турбощёткой против шерсти животных",
      "Робот-пылесос с мойкой пола и подъёмом салфеток на ковре",
      "Робот-пылесос компактный, для квартиры до 80 м²",
      "Робот-пылесос с камерой объезда препятствий и игрушек",
      "Робот-пылесос с большим контейнером 600 мл, для шерсти",
      "Робот-пылесос умный, зоны запрета, уборка по расписанию",
      "Робот-пылесос с базой мойки салфеток и сушкой",
      "Робот-пылесос бюджетный, гироскоп, влажная уборка",
      "Робот-пылесос премиум, лидар, 8000 Па, для ковров",
    ],
    prices: [89990, 149990, 69990, 79990, 119990, 54990, 99990, 64990, 84990, 179990, 44990, 199990],
  },
};

function buildProducts(category: Category, lang: Lang): Product[] {
  const cat = CATALOG[category];
  const deliveries = lang === "RU" ? DELIVERIES_RU : DELIVERIES_EN;
  return Array.from({ length: 18 }, (_, i) => {
    const base = i % 12;
    const round = Math.floor(i / 12);
    const price = Math.round((cat.prices[base] * (round ? 1.07 : 1)) / 10) * 10 - 0;
    const discountPct = 18 + ((i * 7) % 28); // 18–45%
    const oldPrice = Math.round(price / (1 - discountPct / 100) / 10) * 10;
    return {
      id: `${category}-${i}`,
      title: round
        ? `${cat.titles[base]}${lang === "RU" ? " · обновлённая версия" : " · updated version"}`
        : cat.titles[base],
      price,
      oldPrice,
      rating: Math.round((4.5 + ((i * 13) % 5) * 0.1) * 10) / 10,
      reviews: 140 + ((i * 337 + 211) % 2600),
      store: STORES[(i + round) % STORES.length],
      delivery: deliveries[i % deliveries.length],
      emoji: cat.emojis[i % cat.emojis.length],
      gradient: GRADIENTS[i % GRADIENTS.length],
      noPhoto: i === 7,
    };
  });
}

function detectCategory(query: string): Category {
  const q = query.toLowerCase();
  if (q.includes("ноутбук") || q.includes("laptop")) return "laptop";
  if (q.includes("кроссов") || q.includes("sneaker") || q.includes("running")) return "sneakers";
  if (q.includes("робот") || q.includes("пылесос") || q.includes("robot") || q.includes("vacuum") || q.includes("кот") || q.includes("cat"))
    return "robot";
  return "humidifier";
}

/* ----------------------------------- i18n ---------------------------------- */

const T = {
  RU: {
    home: "Главная",
    results: "Результаты",
    favorites: "Избранное",
    bindEmail: "Привязать e-mail",
    title: "Что ты ищешь?",
    slogan: "Самый дешёвый нормальный вариант",
    placeholder: "Тихий увлажнитель для спальни, долив сверху, до 25 000 ₸",
    search: "Найти",
    chips: [
      "Увлажнитель до 25 000 ₸",
      "Ноутбук до 450 000 ₸",
      "Кроссовки для бега",
      "Робот-пылесос, дома кот",
    ],
    reviews: "отзывов",
    delivery: "Доставка",
    toStore: "В магазин →",
    details: "Подробнее",
    showMore: "Показать ещё",
    allShown: "Это все товары",
    noPhoto: "Нет фото",
    onlyFavorites: "Только избранное",
    noFavorites: "В избранном пока пусто — нажми сердечко на карточке.",
    emailTitle: "Привязать e-mail",
    emailText: "Пришлём письмо, когда цена на товар из избранного снизится.",
    emailPlaceholder: "you@example.com",
    emailSubmit: "Привязать",
    emailDone: "E-mail привязан.",
    emailError: "Не удалось сохранить — сервис недоступен в предпросмотре.",
    cancel: "Отмена",
    close: "Закрыть",
    storeDemo: (store: string) => `Демо: переход в ${store}`,
    tokens:
      "bg #F6F7F9 · card #FFFFFF · text #0F1115 · accent #EAB308 · discount #F91155 · radius 16px · поиск 56px / max 720px · Inter/system",
  },
  EN: {
    home: "Home",
    results: "Results",
    favorites: "Favorites",
    bindEmail: "Link e-mail",
    title: "What are you looking for?",
    slogan: "The cheapest decent option",
    placeholder: "Quiet bedroom humidifier, top-fill, up to 25 000 ₸",
    search: "Search",
    chips: [
      "Humidifier up to 25 000 ₸",
      "Laptop up to 450 000 ₸",
      "Running sneakers",
      "Robot vacuum, cat at home",
    ],
    reviews: "reviews",
    delivery: "Delivery",
    toStore: "To store →",
    details: "Details",
    showMore: "Show more",
    allShown: "That's all",
    noPhoto: "No photo",
    onlyFavorites: "Favorites only",
    noFavorites: "No favorites yet — tap the heart on a card.",
    emailTitle: "Link e-mail",
    emailText: "We'll email you when a favorite item drops in price.",
    emailPlaceholder: "you@example.com",
    emailSubmit: "Link",
    emailDone: "E-mail linked.",
    emailError: "Could not save — the service is unavailable in preview.",
    cancel: "Cancel",
    close: "Close",
    storeDemo: (store: string) => `Demo: opening ${store}`,
    tokens:
      "bg #F6F7F9 · card #FFFFFF · text #0F1115 · accent #EAB308 · discount #F91155 · radius 16px · search 56px / max 720px · Inter/system",
  },
} as const;

/* --------------------------------- records --------------------------------- */

async function callApi(action: string, args: Record<string, unknown>) {
  const res = await fetch("actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    data?: unknown;
    error?: string;
  };
  if (!res.ok || json.error) throw new Error(json.error || `HTTP ${res.status}`);
  return json.data;
}

/* ----------------------------------- app ----------------------------------- */

export default function App() {
  const [view, setView] = useState<View>("home");
  const [lang, setLang] = useState<Lang>("RU");
  const [currency, setCurrency] = useState<Currency>("KZT");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(12);
  const [favorites, setFavorites] = useState<Record<string, FavoriteEntry>>({});
  const [favOnly, setFavOnly] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [detail, setDetail] = useState<Product | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const t = T[lang];
  const safeAreaShellStyle = {
    boxSizing: "border-box",
    paddingTop: "var(--safe-area-inset-top)",
  } as CSSProperties;
  const favCount = Object.keys(favorites).length;

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };

  /* load saved favorites */
  useEffect(() => {
    document.title = "Dealka";
    let cancelled = false;
    (async () => {
      try {
        const data = (await callApi("records.list", {
          collection: "favorites",
          limit: 100,
        })) as { records: { id: string; value: { product?: Product } }[] };
        if (cancelled || !data?.records) return;
        const map: Record<string, FavoriteEntry> = {};
        for (const r of data.records) {
          if (r.value?.product?.id) map[r.value.product.id] = { recordId: r.id, product: r.value.product };
        }
        setFavorites((prev) => ({ ...map, ...prev }));
      } catch {
        /* API unavailable in preview — demo still works in memory */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const category = detectCategory(submittedQuery || query);
  const products = useMemo(() => buildProducts(category, lang), [category, lang]);
  const shownProducts = favOnly
    ? Object.values(favorites).map((f) => f.product)
    : products.slice(0, visibleCount);

  const fmt = (kzt: number) => {
    if (currency === "KZT") return `${kzt.toLocaleString("ru-RU")} ₸`;
    const rub = Math.round(kzt / 5.4 / 10) * 10;
    return `${rub.toLocaleString("ru-RU")} ₽`;
  };

  const moneyText = (s: string) =>
    currency === "KZT"
      ? s
      : s.replace("25 000 ₸", "4 600 ₽").replace("450 000 ₸", "83 000 ₽");

  const goResults = (q: string) => {
    const finalQuery = q.trim() || t.placeholder;
    setQuery(finalQuery);
    setSubmittedQuery(finalQuery);
    setVisibleCount(12);
    setFavOnly(false);
    setView("results");
  };

  const toggleFavorite = async (product: Product) => {
    const existing = favorites[product.id];
    if (existing) {
      setFavorites((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      if (!existing.recordId.startsWith("local:")) {
        try {
          await callApi("records.delete", { collection: "favorites", id: existing.recordId });
        } catch {
          /* keep local demo state */
        }
      }
    } else {
      setFavorites((prev) => ({
        ...prev,
        [product.id]: { recordId: `local:${product.id}`, product },
      }));
      try {
        const rec = (await callApi("records.create", {
          collection: "favorites",
          value: { product },
          idempotency_key: `fav-${product.id}`,
        })) as { id: string };
        if (rec?.id) {
          setFavorites((prev) =>
            prev[product.id]
              ? { ...prev, [product.id]: { recordId: rec.id, product } }
              : prev,
          );
        }
      } catch {
        /* preview without backend — favorite stays for this session */
      }
    }
  };

  const submitEmail = async () => {
    if (!email.includes("@") || emailState === "busy") return;
    setEmailState("busy");
    try {
      await callApi("records.create", {
        collection: "email_bindings",
        value: { email: email.trim() },
        idempotency_key: `email-${email.trim().toLowerCase()}`,
      });
      setEmailState("done");
    } catch {
      setEmailState("error");
    }
  };

  const openFavorites = () => {
    if (view === "results" && favOnly) {
      setFavOnly(false);
      return;
    }
    if (!submittedQuery) {
      setQuery(t.placeholder);
      setSubmittedQuery(t.placeholder);
    }
    setFavOnly(true);
    setView("results");
  };

  /* ------------------------------- search bar ------------------------------ */
  const searchBar = (
    <form
      className="mx-auto flex h-14 w-full max-w-[720px] items-center gap-2 rounded-2xl bg-[var(--card)] p-1.5 shadow-[0_2px_16px_rgba(15,17,21,0.08)] ring-1 ring-[var(--line)] focus-within:ring-2 focus-within:ring-[var(--focus)]"
      onSubmit={(e) => {
        e.preventDefault();
        goResults(query);
      }}
    >
      <Search className="ml-2.5 h-5 w-5 shrink-0 text-[#9AA1AD]" aria-hidden />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={moneyText(t.placeholder)}
        aria-label={t.search}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text)] outline-none [overflow-wrap:anywhere]"
      />
      {query && (
        <button
          type="button"
          aria-label={t.close}
          onClick={() => setQuery("")}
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

  /* --------------------------------- card ---------------------------------- */
  const renderCard = (p: Product) => {
    const isFav = Boolean(favorites[p.id]);
    const discount = Math.round((1 - p.price / p.oldPrice) * 100);
    return (
      <article
        key={p.id}
        className="flex flex-col rounded-2xl bg-[var(--card)] p-3 shadow-[0_1px_4px_rgba(15,17,21,0.05)] ring-1 ring-black/[0.03] transition hover:shadow-[0_8px_28px_rgba(15,17,21,0.10)]"
      >
        <div
          className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl ${
            p.noPhoto ? "bg-[#ECEEF1]" : p.gradient
          }`}
        >
          {p.noPhoto ? (
            <div className="flex flex-col items-center gap-2 text-[#9AA1AD]">
              <ImageOff className="h-9 w-9" aria-hidden />
              <span className="text-xs font-medium">{t.noPhoto}</span>
            </div>
          ) : (
            <span className="text-[64px] leading-none drop-shadow-sm sm:text-[72px]" aria-hidden>
              {p.emoji}
            </span>
          )}
          <span className="absolute left-2 top-2 rounded-md bg-[var(--discount)] px-1.5 py-0.5 text-xs font-bold text-white">
            −{discount}%
          </span>
          <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[var(--text)] backdrop-blur">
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
            aria-pressed={isFav}
            onClick={() => toggleFavorite(p)}
            className="group absolute right-2 top-2 rounded-full bg-white/90 p-2 shadow-sm backdrop-blur transition hover:scale-110 active:scale-95"
          >
            <Heart
              className={`h-[18px] w-[18px] transition group-hover:fill-[#E11D48] group-hover:text-[#E11D48] ${
                isFav ? "fill-[#E11D48] text-[#E11D48]" : "fill-white text-[#9AA1AD]"
              }`}
            />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
          <span className="text-[20px] font-bold leading-6 text-[var(--text)]">{fmt(p.price)}</span>
          <span className="text-[13px] text-[#9AA1AD] line-through">{fmt(p.oldPrice)}</span>
        </div>
        <p className="mt-1 text-xs text-[var(--muted)]">
          <span className="text-[#F5A623]">★</span> {p.rating.toFixed(1).replace(".", ",")} ·{" "}
          {p.reviews.toLocaleString("ru-RU")} {t.reviews}
        </p>
        <h2 className="mt-1.5 line-clamp-2 min-h-[40px] text-sm leading-5 text-[var(--text)] [overflow-wrap:anywhere]">
          {p.title}
        </h2>
        <p className="mt-1 flex items-center gap-1 text-xs text-[var(--muted)]">
          <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {t.delivery}: {p.delivery}
        </p>

        <div className="mt-auto flex flex-col gap-2 pt-3">
          <button
            type="button"
            onClick={() => showToast(t.storeDemo(p.store))}
            className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          >
            {t.toStore}
          </button>
          <button
            type="button"
            onClick={() => setDetail(p)}
            className="w-full rounded-xl py-2.5 text-sm font-semibold text-[var(--accent-ink)] ring-1 ring-inset ring-[var(--accent-ink)]/40 transition hover:bg-[var(--focus)]/15 active:scale-[0.98]"
          >
            {t.details}
          </button>
        </div>
      </article>
    );
  };

  /* --------------------------------- layout -------------------------------- */
  return (
    <div
      data-safe-area-inset-root
      className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--text)]"
      style={safeAreaShellStyle}
    >
      {/* home / results tabs */}
      <div className="mx-auto flex max-w-[1440px] flex-col items-center px-4 pt-5 sm:px-6 lg:px-10">
        <div className="flex rounded-full bg-white p-1 shadow-sm ring-1 ring-[var(--line)]" role="tablist">
          {(
            [
              { key: "home", label: t.home, Icon: Home },
              { key: "results", label: t.results, Icon: LayoutGrid },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => {
                if (key === "results" && !submittedQuery) {
                  setQuery(t.placeholder);
                  setSubmittedQuery(t.placeholder);
                }
                if (key === "results") setFavOnly(false);
                setView(key);
              }}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition sm:px-5 ${
                view === key
                  ? "bg-[var(--text)] text-white"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* header */}
      <header
        data-safe-area-sticky-top
        className="sticky z-30 mt-4 bg-[var(--bg)]/90 backdrop-blur"
        style={{ top: "var(--safe-area-inset-top)" }}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-10">
          <button
            type="button"
            onClick={() => setView("home")}
            className="text-[22px] font-extrabold tracking-tight text-black"
          >
            Dealka
            <span
              className="ml-1 inline-block h-2.5 w-2.5 rounded-full bg-[#EAB308] align-baseline"
              aria-hidden
            />
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-4">
            <div className="flex items-center text-sm font-medium" aria-label="Language">
              {(["RU", "EN"] as Lang[]).map((l, i) => (
                <span key={l} className="flex items-center">
                  {i > 0 && <span className="mx-1 text-[#C9CED6]">|</span>}
                  <button
                    type="button"
                    onClick={() => setLang(l)}
                    className={lang === l ? "rounded-md bg-[var(--accent)] px-1.5 py-0.5 font-bold text-[var(--accent-text)]" : "rounded-md px-1.5 py-0.5 text-[#9AA1AD] hover:text-[var(--accent-ink)]"}
                  >
                    {l}
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center text-sm font-medium" aria-label="Currency">
              {(["KZT", "RUB"] as Currency[]).map((c, i) => (
                <span key={c} className="flex items-center">
                  {i > 0 && <span className="mx-1 text-[#C9CED6]">|</span>}
                  <button
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={currency === c ? "rounded-md bg-[var(--accent)] px-1.5 py-0.5 font-bold text-[var(--accent-text)]" : "rounded-md px-1.5 py-0.5 text-[#9AA1AD] hover:text-[var(--accent-ink)]"}
                  >
                    {c}
                  </button>
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setEmailState("idle");
                setEmailOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium ring-1 ring-[var(--line)] transition hover:ring-[var(--accent-ink)]/50"
            >
              <Mail className="h-3.5 w-3.5 text-[var(--accent-ink)]" aria-hidden />
              {t.bindEmail}
            </button>

            <button
              type="button"
              onClick={openFavorites}
              aria-pressed={favOnly}
              className={`group relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                favOnly
                  ? "bg-[var(--accent)] text-[var(--accent-text)]"
                  : "hover:bg-white"
              }`}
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
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {view === "home" ? (
          <section className="pb-24 pt-14 sm:pt-24">
            <h1 className="text-center text-[clamp(32px,6vw,52px)] font-extrabold leading-tight tracking-tight">
              {t.title}
            </h1>
            <p className="mt-3 text-center text-[15px] text-[#6B7280] sm:text-base">
              {t.slogan}
            </p>
            <div className="mt-8">{searchBar}</div>
            <div className="mx-auto mt-5 flex max-w-[720px] flex-wrap justify-center gap-2">
              {t.chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => goResults(moneyText(chip))}
                  className="rounded-full bg-white px-4 py-2 text-sm text-[var(--text)] shadow-sm ring-1 ring-[var(--line)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-text)] hover:ring-[var(--accent)] active:scale-[0.98]"
                >
                  {moneyText(chip)}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section className="pb-16 pt-6 sm:pt-8">
            <h1 className="sr-only">{t.results}</h1>
            {searchBar}

            {favOnly && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={() => setFavOnly(false)}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-semibold text-[var(--accent-text)]"
                >
                  <Heart className="h-4 w-4 fill-[#E11D48] text-[#E11D48]" aria-hidden />
                  {t.onlyFavorites} · {favCount}
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            )}

            {shownProducts.length === 0 ? (
              <p className="py-20 text-center text-[15px] text-[var(--muted)]">{t.noFavorites}</p>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {shownProducts.map(renderCard)}
              </div>
            )}

            {!favOnly && shownProducts.length > 0 && (
              <div className="mt-10 text-center">
                {visibleCount < products.length ? (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(products.length)}
                    className="rounded-2xl bg-white px-8 py-3.5 text-[15px] font-semibold text-[var(--text)] ring-1 ring-[var(--line)] transition hover:text-[var(--accent-ink)] hover:ring-[var(--accent-ink)]/60 active:scale-[0.98]"
                  >
                    {t.showMore}
                  </button>
                ) : (
                  <p className="text-sm text-[#9AA1AD]">{t.allShown}</p>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="mx-auto max-w-[1440px] px-4 pb-8 sm:px-6 lg:px-10">
        <p className="border-t border-[var(--line)] pt-5 text-center font-mono text-[11px] leading-5 text-[#9AA1AD] [overflow-wrap:anywhere]">
          {t.tokens}
        </p>
      </footer>

      {/* toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--text)] px-5 py-3 text-sm font-medium text-white shadow-xl">
          <Store className="h-4 w-4" aria-hidden />
          {toast}
        </div>
      )}

      {/* e-mail dialog */}
      {emailOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-4 pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <div className="flex min-h-full items-center justify-center">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-lg font-bold">{t.emailTitle}</h2>
                <button
                  type="button"
                  aria-label={t.close}
                  onClick={() => setEmailOpen(false)}
                  className="rounded-full p-1 text-[#9AA1AD] transition hover:bg-[var(--bg)] hover:text-[var(--text)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-1.5 text-sm leading-5 text-[var(--muted)]">{t.emailText}</p>
              {emailState === "done" ? (
                <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                  {t.emailDone} {email}
                </p>
              ) : (
                <>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    aria-label="E-mail"
                    className="mt-5 h-12 w-full rounded-xl bg-[var(--bg)] px-4 text-[15px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-[var(--focus)]"
                  />
                  {emailState === "error" && (
                    <p className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                      {t.emailError}
                    </p>
                  )}
                  <div className="mt-5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEmailOpen(false)}
                      className="flex-1 rounded-xl py-3 text-sm font-semibold ring-1 ring-inset ring-[var(--line)] transition hover:bg-[var(--bg)]"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={!email.includes("@") || emailState === "busy"}
                      onClick={submitEmail}
                      className="flex-1 rounded-xl bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
                    >
                      {emailState === "busy" ? "…" : t.emailSubmit}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* product details dialog */}
      {detail && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-4 pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <div className="flex min-h-full items-center justify-center">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
              <div
                className={`relative flex aspect-[4/3] items-center justify-center rounded-xl ${
                  detail.noPhoto ? "bg-[#ECEEF1]" : detail.gradient
                }`}
              >
                {detail.noPhoto ? (
                  <div className="flex flex-col items-center gap-2 text-[#9AA1AD]">
                    <ImageOff className="h-10 w-10" aria-hidden />
                    <span className="text-sm font-medium">{t.noPhoto}</span>
                  </div>
                ) : (
                  <span className="text-[96px] leading-none" aria-hidden>
                    {detail.emoji}
                  </span>
                )}
                <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: STORE_DOT[detail.store] }}
                    aria-hidden
                  />
                  {detail.store}
                </span>
                <button
                  type="button"
                  aria-label={t.close}
                  onClick={() => setDetail(null)}
                  className="absolute right-3 top-3 rounded-full bg-white/90 p-2 shadow-sm transition hover:scale-105"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5">
                <span className="text-[26px] font-bold leading-8">{fmt(detail.price)}</span>
                <span className="text-[15px] text-[#9AA1AD] line-through">{fmt(detail.oldPrice)}</span>
                <span className="rounded-md bg-[var(--discount)] px-1.5 py-0.5 text-xs font-bold text-white">
                  −{Math.round((1 - detail.price / detail.oldPrice) * 100)}%
                </span>
              </div>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                <span className="text-[#F5A623]">★</span>{" "}
                {detail.rating.toFixed(1).replace(".", ",")} ·{" "}
                {detail.reviews.toLocaleString("ru-RU")} {t.reviews}
              </p>
              <h2 className="mt-2 text-base font-medium leading-6 [overflow-wrap:anywhere]">
                {detail.title}
              </h2>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--muted)]">
                <Truck className="h-4 w-4" aria-hidden />
                {t.delivery}: {detail.delivery}
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  aria-label={t.favorites}
                  aria-pressed={Boolean(favorites[detail.id])}
                  onClick={() => toggleFavorite(detail)}
                  className="group flex items-center justify-center rounded-xl px-4 py-3 ring-1 ring-inset ring-[var(--line)] transition hover:bg-[var(--bg)]"
                >
                  <Heart
                    className={`h-5 w-5 transition group-hover:fill-[#E11D48] group-hover:text-[#E11D48] ${
                      favorites[detail.id]
                        ? "fill-[#E11D48] text-[#E11D48]"
                        : "fill-none text-[#9AA1AD]"
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => showToast(t.storeDemo(detail.store))}
                  className="flex-1 rounded-xl bg-[var(--accent)] py-3 text-[15px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                >
                  {t.toStore}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
