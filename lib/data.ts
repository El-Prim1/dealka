import type { Category, Lang, Product, ProductSpec } from "./types";

export const PAGE_SIZE = 18;
const PRODUCTS_PER_CATEGORY = 36; // two batches of 18

export const STORES = ["Kaspi", "Ozon", "Wildberries"] as const;

export const STORE_DOT: Record<string, string> = {
  Kaspi: "#F14635",
  Ozon: "#005BFF",
  Wildberries: "#CB11AB",
};

export const STORE_URL: Record<string, string> = {
  Kaspi: "https://kaspi.kz",
  Ozon: "https://ozon.ru",
  Wildberries: "https://wildberries.ru",
};

const DELIVERIES: Record<Lang, string[]> = {
  RU: ["завтра", "послезавтра", "сегодня", "через 2 дня"],
  EN: ["tomorrow", "in 2 days", "today", "in 2 days"],
};

const GRADIENTS = [
  "bg-gradient-to-br from-sky-100 via-blue-50 to-white",
  "bg-gradient-to-br from-teal-100 via-emerald-50 to-white",
  "bg-gradient-to-br from-violet-100 via-purple-50 to-white",
  "bg-gradient-to-br from-amber-100 via-orange-50 to-white",
  "bg-gradient-to-br from-rose-100 via-pink-50 to-white",
  "bg-gradient-to-br from-indigo-100 via-slate-50 to-white",
];

interface CategoryContent {
  emojis: string[];
  titles: string[];
  prices: number[];
  specs: Record<Lang, ProductSpec[]>;
  description: Record<Lang, string>;
}

const CATALOG: Record<Category, CategoryContent> = {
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
    specs: {
      RU: [
        { name: "Объём бака", value: "4 л" },
        { name: "Долив", value: "сверху" },
        { name: "Уровень шума", value: "до 28 дБ" },
        { name: "Автоотключение", value: "есть" },
      ],
      EN: [
        { name: "Tank volume", value: "4 L" },
        { name: "Filling", value: "top" },
        { name: "Noise level", value: "up to 28 dB" },
        { name: "Auto shut-off", value: "yes" },
      ],
    },
    description: {
      RU: "Ультразвуковой увлажнитель для квартиры и спальни. Даёт ровный мелкий пар, не оставляет влажных пятен и тихо работает ночью.",
      EN: "Ultrasonic humidifier for a flat or bedroom. It gives a steady fine mist, leaves no wet spots and runs quietly at night.",
    },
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
    specs: {
      RU: [
        { name: "Экран", value: "15,6″" },
        { name: "Процессор", value: "Intel Core i5" },
        { name: "Оперативная память", value: "16 ГБ" },
        { name: "Накопитель", value: "SSD 512 ГБ" },
      ],
      EN: [
        { name: "Screen", value: "15.6″" },
        { name: "Processor", value: "Intel Core i5" },
        { name: "RAM", value: "16 GB" },
        { name: "Storage", value: "512 GB SSD" },
      ],
    },
    description: {
      RU: "Ноутбук для учёбы, работы и браузера. Металлический корпус, подсветка клавиатуры и быстрая зарядка через USB-C.",
      EN: "Laptop for study, work and browsing. Metal body, backlit keyboard and fast USB-C charging.",
    },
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
    specs: {
      RU: [
        { name: "Материал верха", value: "сетка" },
        { name: "Подошва", value: "EVA" },
        { name: "Размеры", value: "40–46" },
        { name: "Назначение", value: "бег и зал" },
      ],
      EN: [
        { name: "Upper material", value: "mesh" },
        { name: "Sole", value: "EVA" },
        { name: "Sizes", value: "40–46" },
        { name: "Use", value: "running and gym" },
      ],
    },
    description: {
      RU: "Беговые кроссовки с мягкой амортизацией. Лёгкая дышащая сетка и прочная подошва для ежедневных тренировок.",
      EN: "Running sneakers with soft cushioning. Light breathable mesh and a durable sole for daily training.",
    },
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
    specs: {
      RU: [
        { name: "Тип уборки", value: "сухая и влажная" },
        { name: "Мощность всасывания", value: "4000 Па" },
        { name: "Управление", value: "с телефона" },
        { name: "Ёмкость контейнера", value: "400 мл" },
      ],
      EN: [
        { name: "Cleaning type", value: "dry and wet" },
        { name: "Suction power", value: "4000 Pa" },
        { name: "Control", value: "from a phone" },
        { name: "Dust bin volume", value: "400 mL" },
      ],
    },
    description: {
      RU: "Робот-пылесос с лидаром и влажной уборкой. Строит карту комнат, объезжает мебель и не путается в шерсти животных.",
      EN: "Robot vacuum with LiDAR and wet cleaning. It maps rooms, avoids furniture and does not tangle in pet hair.",
    },
  },
};

const ROUND_SUFFIX: Record<Lang, [string, string]> = {
  RU: ["обновлённая версия", "новая партия"],
  EN: ["updated version", "new batch"],
};

/** Fake catalog for stage 1. Replaced by real feeds in stage 2. */
export function buildProducts(category: Category, lang: Lang): Product[] {
  const cat = CATALOG[category];
  const deliveries = DELIVERIES[lang];
  return Array.from({ length: PRODUCTS_PER_CATEGORY }, (_, i) => {
    const base = i % cat.titles.length;
    const round = Math.floor(i / cat.titles.length); // 0, 1, 2
    const price = Math.round((cat.prices[base] * (1 + round * 0.05)) / 10) * 10;
    const discountPct = 18 + ((i * 7) % 28); // 18–45%
    const oldPrice = Math.round(price / (1 - discountPct / 100) / 10) * 10;
    const store = STORES[(i + round) % STORES.length];
    const suffix = round === 0 ? "" : ` · ${ROUND_SUFFIX[lang][Math.min(round, 2) - 1]}`;
    return {
      id: `${category}-${i}`,
      title: `${cat.titles[base]}${suffix}`,
      price,
      oldPrice,
      rating: Math.round((4.5 + ((i * 13) % 5) * 0.1) * 10) / 10,
      reviews: 140 + ((i * 337 + 211) % 2600),
      store,
      delivery: deliveries[i % deliveries.length],
      emoji: cat.emojis[i % cat.emojis.length],
      gradient: GRADIENTS[i % GRADIENTS.length],
      noPhoto: i === 7,
      url: STORE_URL[store],
      description: cat.description[lang],
      specs: cat.specs[lang],
    };
  });
}

export function detectCategory(query: string): Category {
  const q = query.toLowerCase();
  if (q.includes("ноутбук") || q.includes("laptop")) return "laptop";
  if (q.includes("кроссов") || q.includes("sneaker") || q.includes("running")) return "sneakers";
  if (
    q.includes("робот") ||
    q.includes("пылесос") ||
    q.includes("robot") ||
    q.includes("vacuum") ||
    q.includes("кот") ||
    q.includes("cat")
  ) {
    return "robot";
  }
  return "humidifier";
}

export function getProductById(id: string, lang: Lang): Product | null {
  const match = /^([a-z]+)-(\d+)$/.exec(id);
  if (!match) return null;
  const category = match[1] as Category;
  if (!(category in CATALOG)) return null;
  const products = buildProducts(category, lang);
  return products[Number(match[2])] ?? null;
}

/** Returns the product in the current language; keeps stored data as a fallback. */
export function localizeProduct(product: Product, lang: Lang): Product {
  return getProductById(product.id, lang) ?? product;
}
