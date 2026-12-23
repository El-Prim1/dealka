# Dealka

AI мета-поиск товаров по магазинам СНГ (Kaspi, Ozon, Wildberries). Пользователь пишет запрос обычным языком — сервис находит самый дешёвый подходящий вариант с нормальными отзывами.

- **Слоган RU:** «Самый дешёвый нормальный вариант»
- **Слоган EN:** «The cheapest decent option»

Полная спецификация: [dealka-description.md](dealka-description.md). План разработки: [dealka-dev-plan.md](dealka-dev-plan.md).

## Стек

- Next.js 15 (App Router) + TypeScript + Tailwind CSS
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
lib/            поисковая логика, AI, кэш, rate limit, логи, источники данных
data/feed.json  ручной фид товаров (валидация: lib/feed.ts)
scripts/        feed:check, feed:load
supabase/       schema.sql
tests/          unit-тесты (node:test)
```

## Фид товаров

`data/feed.json` — ручной фид, который правит владелец. Формат описан в `data/README.md` и в `lib/feed.ts` (комментарий над `FeedFile`). Цены всегда в KZT. После правки: `npm run feed:check`, при необходимости `npm run feed:load`.

## Что не входит в MVP

Регистрация/авторизация, казахский язык, прямой парсинг маркетплейсов, Pinduoduo. Подробности — раздел 14 спецификации.
