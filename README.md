# Tayyor Obed

Корпоративные обеды по 45 000 сум за порцию. Публичный лендинг перенесён из оригинальных исходников Sites V6 (`e652efe9cbd862b860cab962d08c49201033a7e2`). Компоненты, CSS, тексты, Onest и графика взяты из этой версии. Лицензия шрифта находится в `public/fonts`.

[Сайт на русском](https://tayyorobed.uz/) · [O‘zbekcha](https://tayyorobed.uz/uz/)

## Локальный запуск

Нужен Node.js 24.13.1 или совместимый Node.js 24.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
npm run preview
```

`npm run build` создаёт `dist/index.html` и `dist/uz/index.html` вместе с ресурсами. Для сборки и просмотра с префиксом установите `PAGES_BASE_PATH=/tayyor-obed/` в обеих командах. Используйте `VITE_SITE_URL` с окончательным публичным HTTPS-адресом для canonical, hreflang и Open Graph. `VITE_LEADS_API_URL` содержит только адрес Worker с путём `/api/leads`. Без него форма выдаёт локализованное сообщение о недоступности и сохраняет значения в памяти.

## GitHub Pages

В **Settings → Pages → Build and deployment** выберите **GitHub Actions**. Workflow в `.github/workflows/pages.yml` запускается при push в `main` или через **Run workflow**. Он устанавливает зависимости с lockfile, проверяет типы, запускает тесты и публикует только `dist`. Путь проекта берётся из конфигурации Pages. Для собственного домена укажите его HTTPS-адрес в репозиторной переменной `VITE_SITE_URL`.

Когда Worker проверен, задайте репозиторную **Actions variable** `VITE_LEADS_API_URL` и запустите workflow повторно. У токена бота, ID группы и ключа хеширования нет доступа к сборке Pages.

## Cloudflare Worker и Telegram

Worker, D1 и триггер по расписанию работают на Workers Free в пределах лимитов тарифа. Менеджеры получают сообщения в закрытой группе Telegram. D1 хранит запись доставки и временную копию на срок, заданный через `LEAD_RETENTION_DAYS`. Перед включением приёма владелец согласует юрисдикцию базы, круг доступа, срок хранения и применимые условия обработки. Автоочистка удаляет активные строки D1 по сроку. Копии Cloudflare Time Travel и сообщения группы подчиняются отдельным правилам хранения.

1. Войдите в Cloudflare через `npx wrangler@4.168.0 login --use-keyring` или, если обратный переход в CLI недоступен, добавьте `--device`. Для ограниченного входа нужны `account:read user:read d1:write workers:write workers_scripts:write`. Для включения `workers.dev` может понадобиться выбрать поддомен аккаунта в Workers & Pages.
2. Создайте базу через `npx wrangler@4.168.0 d1 create tayyor-obed-leads --jurisdiction=eu`, если с владельцем согласован ЕС. Скопируйте `server/wrangler.example.toml` в `server/wrangler.toml`. Заполните `database_id`, добавьте `jurisdiction = "eu"` в блок D1, укажите согласованный срок и точные `ALLOWED_ORIGINS` через запятую. Для project Pages origin задаётся без пути и завершающего слеша.
3. Примените миграции: `npx wrangler@4.168.0 d1 migrations apply tayyor-obed-leads --remote --config server/wrangler.toml`.
4. Добавьте бота в группу и проверьте разрешение на отправку. В Cloudflare Workers Secrets задайте `TELEGRAM_BOT_TOKEN`, числовой `TELEGRAM_CHAT_ID` и стойкий случайный `LEADS_HASH_KEY` длиной не менее 32 байт. Для первого запуска временно уберите блок `[secrets]`, выключите `workers_dev` и триггер, разверните приватный Worker и загрузите ключи через Workers Secrets или `wrangler secret bulk --config server/wrangler.toml` через stdin. Верните блок `[secrets]`, `workers_dev` и триггер перед публичным деплоем. Сохраняйте `LEADS_HASH_KEY` при обновлении бота, потому что он нужен для сопоставления уже сохранённых заявок.
5. Разверните Worker: `npx wrangler@4.168.0 deploy --config server/wrangler.toml`. Сначала проверьте HTTPS и разрешённый preflight с origin Pages. Отправьте одну заявку с вымышленными контактами и именем «Тестовая заявка» только в согласованную группу. Проверьте сообщение в Telegram и ответ `delivery: delivered`. Повтор с тем же `clientRequestId` должен вернуть чек без второго сообщения. Затем опубликуйте публичный адрес API через переменную Pages.

API принимает `POST /api/leads` с `name`, `phone1`, `phone2`, `portions`, `company`, `locale`, `clientRequestId` и пустым полем `website`. Ответ `200` с `delivery: delivered` означает подтверждение Telegram. `202` подтверждает сохранение и сообщает статус доставки. Ошибки имеют стабильный `errorCode` и при необходимости `errorCodes` по полям. Формат сообщения одинаков на двух языках, время вычисляется в Asia/Tashkent. API не предоставляет чтение заявок.

Очередь автоматически повторяет отправку после явного ответа Telegram `429`. Если Telegram мог принять сообщение, а подтверждение потерялось, статус `uncertain` оставляется для сверки с группой. При явной ошибке прав или токена статус `failed`. После сверки с группой и исправления причины администратор D1 может вернуть конкретную запись в `pending`, сбросив попытки, аренду и время следующей отправки. При найденном сообщении зафиксируйте `delivered`, `telegram_message_id` и `delivered_at`. Для обзора достаточно `SELECT status, failure_code, count(*) FROM leads GROUP BY status, failure_code`. `failure_code` содержит только служебный код, пригодный для диагностики. Записи и служебные выгрузки остаются приватными.

## Проверки

Ход переноса и результаты проверки описаны в [QA.md](QA.md).

`npm test` запускает валидаторы V6 и Worker с SQLite-схемой и тестовой заменой Telegram API. Включены формат и дата, конкурентная отправка, повтор после ограничения Telegram, сетевой сбой, превышение лимитов, очистка и восстановление после перезапуска.

Для браузерной сверки установите Playwright через `npx playwright install chromium webkit`. Соберите сайт с префиксом и тестовым `VITE_LEADS_API_URL=http://127.0.0.1:4173/api/leads`, запустите `npm run preview`, затем `node scripts/visual-qa.mjs`. Сценарий перехватывает отправки на обеих страницах, сохраняет PNG и отчёт в `.qa`. `QA_WIDTHS` задаёт список ширин через запятую. Pixel 7 и iPhone 13 проверяются через эмуляцию Chromium и WebKit.

Документация платформ: [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Cloudflare D1](https://developers.cloudflare.com/d1/configuration/data-location/), [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage).
