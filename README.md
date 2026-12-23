# Dealka

AI мета-поиск товаров по магазинам СНГ (Kaspi, Ozon, Wildberries). Пользователь пишет запрос обычным языком — сервис находит самый дешёвый подходящий вариант с нормальными отзывами.

- **Слоган RU:** «Самый дешёвый нормальный вариант»
- **Слоган EN:** «The cheapest decent option»

Полная спецификация: [dealka-description.md](dealka-description.md). План разработки: [dealka-dev-plan.md](dealka-dev-plan.md).

## Статус: проект остановлен на этапе 4

Готовы этапы 1–3 и три задачи этапа 4. Работа остановлена 23.12.2026: для остатка этапа 4 нужны ключи внешних сервисов, а публичный API Wildberries закрыт (403) и по правилам плана не обходится.

Тесты: 75/75 pass. `npx tsc --noEmit` — 0 ошибок. `npm run build` проходит на Next.js 16.5.3.

Без ключей LLM, Upstash, Supabase и источников живая работа AI, кэша, лимитов и реальных магазинов не проверялась.

## План реализации и что сделано

### Этап 1. Каркас и дизайн на фейковых товарах — готово

1.1–1.11: Next.js App Router + TypeScript + Tailwind, компоненты и страницы (`/`, `/search`, `/product/[id]`, `/favorites`), карточка товара, избранное в localStorage, модалка e-mail, RU/EN и KZT/RUB.

### Этап 2. Ручные фиды и поиск алгоритмами — готово

2.1–2.10: формат фида и валидация (`lib/feed.ts`), ручной фид `data/feed.json` (30 демо-товаров), скрипты `feed:check` и `feed:load`, нормализация запроса, must_have-отсев, дедупликация, два эшелона ранжирования, поиск на MiniSearch, лог поиска.

### Этап 3. AI сверху — готово, без живых ключей

3.1–3.7: роутер LLM (Groq → Cerebras → SambaNova → GitHub Models → OpenRouter free), AI №1, AI №2, fallback на правила, rate limit 12 запросов/час на IP через Upstash, кэш AI-ответов в Upstash, лог ошибок AI. При отключённых ключах поиск работает на правилах.

### Этап 4. Источники этапа 2 — в работе, остановлено

| # | Задача | Статус |
|---|--------|--------|
| 4.1 | Единый адаптер источника | Готово: `lib/sources.ts` |
| 4.2 | Gdeslon (CPA API) | Не начато: нет ключа |
| 4.3 | Wildberries (API/фид) | Проверено: публичный API каталога даёт 403, бесплатного доступа ко всему каталогу нет. Нужен платный SERP API, токен продавца (только свои товары) или ручной фид |
| 4.4 | SERP для Kaspi/Ozon | Не начато: нет ключа |
| 4.5 | Изоляция источников (таймаут 15 с, ошибка одного не ломает остальные) | Готово |
| 4.6 | GitHub Actions раз в сутки | Не начато |
| 4.7 | Флаг партнёрского товара и буст при равной цене | Готово: флаг передаётся из источника, буст в `rankProducts` |

### Этап 5. Почта, избранное, Supabase, логи — не начато

5.1–5.6: схема Supabase для избранного, синхронизация избранного, письма о скидках через Resend, отписка, `/go/[product_id]` с логом клика, партнёрские ссылки.

## Что нужно, чтобы продолжить

1. Ключи LLM-провайдеров (хотя бы один) — проверить AI №1 и AI №2 на живых запросах.
2. `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` — включить кэш и rate limit.
3. `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — писать логи в Supabase вместо `data/*.jsonl`.
4. Ключ Gdeslon CPA API (задача 4.2) и ключ поискового SERP API для Kaspi/Ozon (задача 4.4).
5. Решение по Wildberries (задача 4.3): платный SERP API, токен продавца или ручной фид.
6. Secrets для GitHub Actions (задача 4.6).

Порядок работ: 4.2 и 4.4 после появления ключей → 4.3 по выбранному варианту → 4.6 → этап 5. После каждого шага: `npm test`, `npx tsc --noEmit`, `npm run build`.

## Стек

- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- MiniSearch — полнотекстовый поиск по фиду
- node:test + tsx — тесты
- Supabase — логи поисков и ошибок AI (опционально)
- Upstash Redis — кэш AI-ответов и rate limit (опционально)

## Быстрый старт

```bash
npm install
npm run dev
```

Открыть http://localhost:3000.

## Команды

| Команда | Назначение |
|---|---|
| `npm run dev` | dev-сервер Next.js |
| `npm run build` | production-сборка |
| `npm start` | запуск production-сборки |
| `npm test` | все тесты (`tests/*.test.ts`) |
| `npm run feed:check` | валидация `data/feed.json` |
| `npm run feed:load` | загрузка фида в Supabase (`products`) |

## Поиск

`GET /api/search?q=...&lang=RU|EN&currency=KZT|RUB`

Конвейер:

1. **AI №1** (`lib/ai1.ts`) — разбирает запрос в JSON: keywords, must_have, max_price, currency. При любой ошибке — fallback на правила (`lib/query.ts`).
2. **MiniSearch** (`lib/search.ts`) — релевантность → жёсткий отсев (must_have, бюджет +10%) → дедупликация → ранжирование: два эшелона (рейтинг ≥4.0 и отзывов ≥5), внутри — по цене, партнёрский буст при равной цене.
3. **AI №2** (`lib/ai2.ts`) — отсекает мусор из первых 36 кандидатов, не меняет порядок.

LLM-роутер (`lib/llm.ts`): Groq → Cerebras → SambaNova → GitHub Models → OpenRouter free. Провайдер без ключа пропускается; при ошибке/429/таймауте — следующий.

## Переменные окружения

Все опциональны: без них поиск работает на правилах, логи пишутся в `data/*.jsonl`.

| Переменная | Назначение |
|---|---|
| `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `SAMBANOVA_API_KEY`, `GITHUB_MODELS_TOKEN`, `OPENROUTER_API_KEY` | ключи LLM-провайдеров |
| `GROQ_MODEL`, `CEREBRAS_MODEL`, `SAMBANOVA_MODEL`, `GITHUB_MODELS_MODEL`, `OPENROUTER_MODEL` | переопределение моделей |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | кэш AI-ответов (TTL 8 ч) и rate limit (12 AI-запросов/час с IP) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | запись логов в Supabase вместо JSONL |

Схема БД: `supabase/schema.sql` (таблицы `products`, `search_logs`, `ai_error_logs`).

## Структура

```
app/            страницы и API-роуты (/, /search, /product/[id], /favorites, /api/search)
components/     UI-компоненты и глобальный контекст (Providers)
lib/            поисковая логика, AI, кэш, rate limit, логи, источники данных (lib/sources.ts)
data/feed.json  ручной фид товаров (валидация: lib/feed.ts)
scripts/        feed:check, feed:load
supabase/       schema.sql
tests/          unit-тесты (node:test)
```

## Фид товаров

`data/feed.json` — ручной фид, который правит владелец. Формат описан в `data/README.md` и в `lib/feed.ts` (комментарий над `FeedFile`). Цены всегда в KZT. После правки: `npm run feed:check`, при необходимости `npm run feed:load`.

## Что не входит в MVP

Регистрация/авторизация, казахский язык, прямой парсинг маркетплейсов, Pinduoduo. Подробности — раздел 14 спецификации.
