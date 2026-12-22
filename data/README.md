# Ручной фид Dealka

Товары лежат в `data/feed.json`. Владелец добавляет и правит товары прямо в этом файле.

## Формат

```json
{
  "version": 1,
  "products": [
    {
      "id": "tube-29-auto-kaspi-500",
      "title": "Камера для велосипедной шины 29\", автомобильный ниппель",
      "brand": "Vee Rubber",
      "seller": "VeloShop",
      "store": "Kaspi",
      "price": 500,
      "oldPrice": 900,
      "rating": 4.5,
      "reviews": 24,
      "url": "https://kaspi.kz/shop/p/...",
      "image": "/feed/tube.png",
      "delivery": "завтра",
      "specs": [{ "name": "Диаметр", "value": "29 дюймов" }],
      "description": "Камера для велосипедной шины 29 дюймов с автомобильным ниппелем.",
      "partner": false
    }
  ]
}
```

| Поле | Обязательно | Правило |
|------|-------------|---------|
| `id` | да | уникальный, только `a-z`, `0-9` и `-`; попадает в `/product/[id]` |
| `title` | да | непустая строка |
| `brand` | да | бренд или фирма, непустая строка |
| `seller` | да | продавец, непустая строка |
| `store` | да | магазин: `Kaspi`, `Ozon`, `Wildberries` |
| `price` | да | число больше 0, в тенге (KZT) |
| `oldPrice` | нет | число больше `price`, в тенге |
| `rating` | да | число от 0 до 5 |
| `reviews` | да | целое число от 0 |
| `url` | да | ссылка на товар в магазине, `http://` или `https://` |
| `image` | да | путь к фото (например `/feed/tube.png`) или `null`, если фото нет |
| `delivery` | да | текст доставки на карточке |
| `specs` | да | массив `{ "name", "value" }`, может быть пустым |
| `description` | да | строка, может быть пустой |
| `partner` | нет | `true`/`false`, по умолчанию `false`; поднимает товар только при равной цене |

Фото из фида лежат в `public/feed/`.

## Проверка и загрузка в Supabase

```bash
npm run feed:check   # проверить файл
npm run feed:load    # загрузить в Supabase (нужны SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY)
```

Перед первой загрузкой выполните `supabase/schema.sql` в SQL-редакторе Supabase.
