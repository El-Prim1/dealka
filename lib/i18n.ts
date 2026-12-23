import type { Lang } from "./types";

interface Translations {
  results: string;
  favorites: string;
  bindEmail: string;
  title: string;
  slogan: string;
  placeholder: string;
  search: string;
  chips: string[];
  reviews: string;
  delivery: string;
  toStore: string;
  details: string;
  showMore: string;
  allShown: string;
  noPhoto: string;
  noFavorites: string;
  emailTitle: string;
  emailText: string;
  emailPlaceholder: string;
  emailSubmit: string;
  emailDone: string;
  emailContinue: string;
  close: string;
  emailSectionTitle: string;
  emailSectionText: string;
  emailLinked: string;
  specsTitle: string;
  descriptionTitle: string;
  productNotFound: string;
  backHome: string;
  noResults: string;
  noResultsHint: string;
  rateLimitWarning: string;
}

export const T: Record<Lang, Translations> = {
  RU: {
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
    noFavorites: "В избранном пока пусто — нажми сердечко на карточке.",
    emailTitle: "Оставь почту — сообщим о скидках на избранное",
    emailText: "Пришлём письмо, когда цена на товар из избранного снизится. Почта нужна только для этого.",
    emailPlaceholder: "you@example.com",
    emailSubmit: "Привязать",
    emailDone: "E-mail привязан.",
    emailContinue: "Продолжить без почты",
    close: "Закрыть",
    emailSectionTitle: "Уведомления о скидках",
    emailSectionText: "Привяжи e-mail — пришлём письмо, когда цена на товар из избранного снизится.",
    emailLinked: "E-mail привязан:",
    specsTitle: "Характеристики",
    descriptionTitle: "Описание",
    productNotFound: "Товар не найден",
    backHome: "На главную",
    noResults: "По этому запросу ничего не нашлось",
    noResultsHint: "Попробуй изменить запрос или бюджет.",
    rateLimitWarning: "Лимит запросов с AI на этот час исчерпан. Ищем по простым правилам — результат может быть чуть менее точным.",
  },
  EN: {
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
    noFavorites: "No favorites yet — tap the heart on a card.",
    emailTitle: "Leave your e-mail — we'll tell you about discounts on favorites",
    emailText: "We'll email you when a favorite item drops in price. We use your e-mail only for this.",
    emailPlaceholder: "you@example.com",
    emailSubmit: "Link",
    emailDone: "E-mail linked.",
    emailContinue: "Continue without e-mail",
    close: "Close",
    emailSectionTitle: "Discount alerts",
    emailSectionText: "Link an e-mail and we'll email you when a favorite item drops in price.",
    emailLinked: "E-mail linked:",
    specsTitle: "Specs",
    descriptionTitle: "Description",
    productNotFound: "Product not found",
    backHome: "Go home",
    noResults: "Nothing found for this query",
    noResultsHint: "Try changing the query or the budget.",
    rateLimitWarning: "The AI request limit for this hour is reached. Searching with simple rules — results may be a bit less exact.",
  },
};
