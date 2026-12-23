import { KZT_PER_RUB } from "./format";
import type { Currency } from "./types";

/** A hard condition (must_have). Product text must match at least one pattern. */
export interface QueryConstraint {
  id: string;
  label: string;
  patterns: string[];
}

export interface ParsedQuery {
  raw: string;
  normalized: string;
  keywords: string[];
  constraints: QueryConstraint[];
  maxPrice?: { amount: number; currency: Currency };
  maxPriceKzt?: number;
  currency?: Currency;
}

const STOPWORDS = new Set([
  "для", "с", "со", "и", "в", "во", "на", "без", "под", "от", "не", "или", "а", "но", "до", "по",
  "the", "for", "with", "and", "in", "on", "at", "to", "or", "of", "a", "an",
  "купить", "недорогой", "недорого", "хороший", "лучший", "цена", "цены", "стоимость",
  "cheap", "best", "buy", "price", "under", "up",
]);

/** English query words mapped to Russian feed words (the feed is in Russian). */
const EN_TO_RU: [RegExp, string][] = [
  [/\brunning sneakers\b/g, "кроссовки для бега"],
  [/\bsneakers\b/g, "кроссовки"],
  [/\bfor running\b/g, "для бега"],
  [/\bhumidifier\b/g, "увлажнитель"],
  [/\blaptop\b/g, "ноутбук"],
  [/\brobot vacuum\b/g, "робот-пылесос"],
  [/\bvacuum\b/g, "пылесос"],
  [/\bcat\b/g, "кот"],
  [/\bquiet\b/g, "тихий"],
  [/\btop[-\s]?fill\b/g, "долив сверху"],
  [/\bfor bedroom\b/g, "для спальни"],
  [/\bbedroom\b/g, "спальня"],
  [/\bat home\b/g, "дома"],
  [/\bbike tube\b/g, "камера для велосипедной шины"],
  [/\bbicycle tube\b/g, "камера для велосипедной шины"],
  [/\bauto valve\b/g, "автомобильный ниппель"],
  [/\bup to\b/g, "до"],
];

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits text into unique search keywords: no stopwords, no one-letter words, no bare numbers. */
export function tokenizeKeywords(text: string): string[] {
  const words = normalizeText(text)
    .split(/[^a-zа-я0-9]+/)
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word) && !/^\d+$/.test(word));
  return Array.from(new Set(words));
}

interface Rule {
  id: string;
  label: string;
  detect: RegExp;
  need: string[];
}

const RULES: Rule[] = [
  {
    id: "top-fill",
    label: "долив сверху",
    detect: /долив\w*\s+(?:воды\s+)?сверху|верхн\w*\s+долив\w*/,
    need: ["долив\\w*\\s+(?:воды\\s+)?сверху", "верхн\\w*\\s+долив"],
  },
  {
    id: "quiet",
    label: "тихий",
    detect: /(^|[^а-я])тих[а-я]*|бесшумн[а-я]*|малошумн[а-я]*/,
    need: ["(^|[^а-я])тих", "бесшумн", "малошумн"],
  },
  {
    id: "bedroom",
    label: "для спальни",
    detect: /(?:для|в)\s+спальн[а-я]*|(^|[^а-я])спальн[а-я]*/,
    need: ["спальн"],
  },
  {
    id: "auto-valve",
    label: "автомобильный ниппель",
    detect: /автомобильн[а-я]*\s+ниппел[а-я]*|ниппел[а-я]*\s+автомобильн[а-я]*/,
    need: [
      "автомобильн[а-я]*\\s+ниппел",
      "ниппел[а-я]*\\s*(?:\\([^)]*\\)\\s*)?автомобильн",
      "ниппел[а-я]*\\s+av\\b",
    ],
  },
  {
    id: "pet",
    label: "для дома с котом или животными",
    detect:
      /(?:(?:для\s+)?дома|в\s+доме)\s+(?:есть\s+)?(?:кот(?:а|у|ом|е|ы|ов|ик[а-я]*|ен[а-я]*)?|кошк[а-я]*|питом[а-я]*|животн[а-я]*|шерст[а-я]*)|кот(?:а|у|ом|е|ы|ов|ик[а-я]*|ен[а-я]*)?\s+(?:для\s+)?(?:дома|в\s+доме)|кот(?:а|у|ом|е|ы|ов|ик[а-я]*|ен[а-я]*)?|кошк[а-я]*|питом[а-я]*|животн[а-я]*|шерст[а-я]*/,
    need: [
      "(^|[^а-я])кот(а|у|ом|е|ы|ов|ик|ен)?([^а-я]|$)",
      "кошк",
      "питом",
      "животн",
      "шерст",
    ],
  },
  {
    id: "running",
    label: "для бега",
    detect: /бег[а-я]*/,
    need: ["бег"],
  },
  {
    id: "wet",
    label: "влажная уборка",
    detect: /влажн[а-я]*\s+уборк[а-я]*/,
    need: ["влажн"],
  },
];

const CURRENCY_KZT_RE = /₸|тг\.?|тенге|kzt|tenge/;
const CURRENCY_RUB_RE = /₽|руб(?:лей|ля|ль)?\.?|rub(?:les?)?/;
const PRICE_WITH_CURRENCY_RE =
  /(\d[\d\s]*\d|\d)\s*(₸|тг\.?|тенге|kzt|tenge|₽|руб(?:лей|ля|ль)?\.?|rub(?:les?)?)/i;
const PRICE_AFTER_UP_TO_RE = /(?<![а-яa-z])(?:до|не\s+дороже|бюджет\w*|максимум|max)\s+(\d[\d\s]*\d|\d)/i;
/** A bare number like «25 000» or «25000»: treated as the max price when it is 100 or more. */
const PRICE_BARE_RE = /(?<![\d.,])(\d{1,3}(?: \d{3})+|\d{3,})(?![\d.,])/;
const SIZE_RE =
  /(?:размер[а-я]*|шины|шина|колеса|колесо|колес|диаметр[а-я]*)\s+(\d{2}(?:[.,]\d)?)|(\d{2})\s*(?:дюйм[а-я]*|"|″|'')/;
const BARE_SIZE_RE = /^(\d{2}(?:[.,]\d)?)$/;

/** Currency explicitly named in the query text, if any. */
export function detectQueryCurrency(rawQuery: string): Currency | undefined {
  return detectCurrency(normalizeText(rawQuery ?? ""));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Coarse stem for an unknown must_have word: Russian endings vary by case. */
function stemWord(word: string): string {
  return word.length >= 5 ? word.slice(0, word.length - 2) : word;
}

function sizeConstraint(size: string): QueryConstraint {
  return {
    id: `size-${size}`,
    label: `размер ${size}`,
    patterns: [`(^|[^0-9])${size.replace(".", "[.,]")}([^0-9]|$)`],
  };
}

/**
 * Builds must_have constraints from AI #1 labels. Known rules from parseQuery
 * are reused; other labels match all significant words (any word order).
 */
export function constraintsFromLabels(labels: string[]): QueryConstraint[] {
  const result: QueryConstraint[] = [];
  const seen = new Set<string>();
  const add = (constraint: QueryConstraint | null): void => {
    if (!constraint || seen.has(constraint.id)) return;
    seen.add(constraint.id);
    result.push(constraint);
  };

  for (const rawLabel of labels) {
    if (typeof rawLabel !== "string") continue;
    const label = normalizeText(rawLabel);
    if (!label) continue;

    let matchedRule = false;
    for (const rule of RULES) {
      if (rule.detect.test(label)) {
        matchedRule = true;
        add({ id: rule.id, label: rule.label, patterns: rule.need });
      }
    }
    if (matchedRule) continue;

    const sizeMatch = label.match(SIZE_RE) ?? label.match(BARE_SIZE_RE);
    if (sizeMatch) {
      add(sizeConstraint((sizeMatch[1] ?? sizeMatch[2]).replace(",", ".")));
      continue;
    }

    const words = label
      .split(/[^a-zа-я0-9]+/)
      .filter((word) => word.length >= 3 && !STOPWORDS.has(word));
    if (words.length === 0) continue;
    const stems = Array.from(new Set(words.map(stemWord)));
    const pattern = stems.map((stem) => `(?=[\\s\\S]*${escapeRegExp(stem)})`).join("");
    add({ id: `must-${stems.join("-")}`, label, patterns: [pattern] });
  }

  return result;
}

function parseAmount(digits: string): number {
  return Number(digits.replace(/\s/g, ""));
}

function detectCurrency(text: string): Currency | undefined {
  if (CURRENCY_KZT_RE.test(text)) return "KZT";
  if (CURRENCY_RUB_RE.test(text)) return "RUB";
  return undefined;
}

function removeFirst(text: string, match: RegExpMatchArray): string {
  const start = match.index ?? 0;
  return `${text.slice(0, start)} ${text.slice(start + match[0].length)}`.replace(/\s+/g, " ").trim();
}

/**
 * Rule-based query parser. This is the fallback for AI #1 (stage 3):
 * it extracts keywords, must_have constraints, max price and currency.
 */
export function parseQuery(rawQuery: string, defaultCurrency: Currency = "KZT"): ParsedQuery {
  const raw = rawQuery ?? "";
  let working = normalizeText(raw);
  for (const [pattern, replacement] of EN_TO_RU) {
    working = working.replace(pattern, replacement);
  }

  const queryCurrency = detectCurrency(working);
  let maxPrice: { amount: number; currency: Currency } | undefined;

  const currencyMatch = working.match(PRICE_WITH_CURRENCY_RE);
  if (currencyMatch) {
    const amount = parseAmount(currencyMatch[1]);
    if (Number.isFinite(amount) && amount > 0) {
      const currency = detectCurrency(currencyMatch[2]) ?? defaultCurrency;
      maxPrice = { amount, currency };
    }
    working = removeFirst(working, currencyMatch);
  } else {
    const upToMatch = working.match(PRICE_AFTER_UP_TO_RE);
    if (upToMatch) {
      const amount = parseAmount(upToMatch[1]);
      if (Number.isFinite(amount) && amount > 0) {
        maxPrice = { amount, currency: queryCurrency ?? defaultCurrency };
      }
      working = removeFirst(working, upToMatch);
    } else {
      const bareMatch = working.match(PRICE_BARE_RE);
      if (bareMatch) {
        const amount = parseAmount(bareMatch[1]);
        if (Number.isFinite(amount) && amount >= 100) {
          maxPrice = { amount, currency: queryCurrency ?? defaultCurrency };
        }
        working = removeFirst(working, bareMatch);
      }
    }
  }

  const constraints: QueryConstraint[] = [];

  for (const rule of RULES) {
    const match = working.match(rule.detect);
    if (!match) continue;
    working = removeFirst(working, match);
    constraints.push({ id: rule.id, label: rule.label, patterns: rule.need });
  }

  const sizeMatch = working.match(SIZE_RE);
  if (sizeMatch) {
    const size = (sizeMatch[1] ?? sizeMatch[2]).replace(",", ".");
    working = removeFirst(working, sizeMatch);
    constraints.push(sizeConstraint(size));
  }

  const keywords = tokenizeKeywords(working);

  const parsed: ParsedQuery = {
    raw,
    normalized: normalizeText(raw),
    keywords: Array.from(new Set(keywords)),
    constraints,
    maxPrice,
    currency: queryCurrency,
  };

  if (maxPrice) {
    const rate = maxPrice.currency === "RUB" ? KZT_PER_RUB : 1;
    parsed.maxPriceKzt = Math.round(maxPrice.amount * rate);
  }

  return parsed;
}
