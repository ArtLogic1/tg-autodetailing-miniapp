# AutoDetailing

Telegram Mini App для записи на автомойку и детейлинг. Клиент выбирает бокс, услуги и время заезда, получает расчёт стоимости и уведомление в Telegram. Администратор управляет записями, прайсом и доступными часами.

## Демо

https://github.com/ArtLogic1/tg-autodetailing-miniapp/issues/1#issue-6802104644

## Функционал

- Выбор одного из трёх боксов, нескольких услуг и даты на ближайшие семь дней.
- Расчёт цены в тенге по типу кузова: седан x1, кроссовер x1.2, внедорожник x1.4. Для повышающих коэффициентов цена каждой услуги округляется до 500 тенге.
- Проверка доступности времени в интерфейсе с учётом длительности услуг, занятых и закрытых слотов.
- Ввод телефона и необязательного описания автомобиля. Телефон сохраняется в localStorage браузера.
- Просмотр и отмена своих активных записей. Для клиента действует лимит в две активные записи.
- Админка: активные записи, архив прошедших записей, количество броней и ожидаемая выручка.
- Добавление и удаление услуг, изменение базовой цены.
- Закрытие отдельных часов или всего дня для выбранного бокса.
- Бот на aiogram: команда `/start`, кнопка Mini App, уведомления клиенту и администратору о записи, сообщение администратору об отмене.
- Фоновая проверка напоминаний раз в минуту. Бот отправляет напоминание в течение двух часов до записи.
- Проверка HMAC-подписи Telegram initData на backend. ID администраторов задаются через окружение.

## Стек и структура

Backend: Python 3.14, FastAPI, Pydantic, aiogram 3, SQLite, Uvicorn.
Frontend: JavaScript, React 19, Vite 8, Tailwind CSS 4, Lucide React, Telegram WebApp API.

```text
backend/
  main.py          # API, схема SQLite, бот и напоминания
  config.py        # переменные окружения
src/
  App.jsx          # клиентский интерфейс и админка
  main.jsx         # точка входа React
  index.css        # подключение Tailwind CSS
.env.example       # пустой шаблон настроек
requirements.txt   # зависимости Python
package.json       # зависимости и команды frontend
package-lock.json  # зафиксированные зависимости npm
vite.config.js     # проксирование /api на backend
```

## Локальный запуск

Нужны Python 3.14 и Node.js 24 с npm. Команды ниже рассчитаны на Bash или WSL Ubuntu.

```bash
git clone https://github.com/ArtLogic1/tg-autodetailing-miniapp.git
cd tg-autodetailing-miniapp
cp .env.example .env
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
```

В `.env` заполните `BOT_TOKEN`, `ADMIN_CHAT_ID`, `ADMIN_IDS` и `WEBAPP_URL`. В `ADMIN_IDS` укажите Telegram ID администраторов через запятую. `WEBAPP_URL` нужен для кнопки бота, для открытия в Telegram укажите публичный HTTPS-адрес приложения.

Остальные параметры необязательны. `DATABASE_PATH` задаёт путь к SQLite, по умолчанию используется `backend/bookings.db`. `LOCAL_ADMIN_NAME` задаёт имя для локального режима. `VITE_BUSINESS_ADDRESS`, `VITE_BUSINESS_MAP_URL` и `VITE_BUSINESS_PHONE` задают контакты в интерфейсе. Значения `VITE_*` входят в браузерную сборку, секреты туда помещать нельзя.

Запустите backend из корня проекта:

```bash
source .venv/bin/activate
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8003
```

В другом терминале запустите frontend:

```bash
npm run dev
```

Откройте `http://localhost:5173`. Vite перенаправляет `/api` на порт `8003`. При старте backend создаёт таблицы SQLite и начальный список услуг. Бот использует long polling, для его работы нужен доступ к Telegram API.

Для проверки внутри Telegram соберите frontend:

```bash
npm run build
```

Перезапустите backend после сборки. Он отдаёт `dist/` вместе с API на порту `8003`. Направьте на этот порт HTTPS-туннель или reverse proxy, укажите его адрес в `WEBAPP_URL` и снова запустите backend. Откройте бота и отправьте `/start`.

Для запросов с localhost без initData и заголовков прокси включается локальный режим администратора. При использовании reverse proxy передавайте `X-Forwarded-For`.

Ограничения текущей версии:

- Backend принимает итоговую цену от клиента. Пересечения по длительности проверяет интерфейс, сервер проверяет только совпадение начала записи.
- Доступ к своим записям также возможен по переданному номеру телефона без подтверждения номера. У initData проверяется подпись, срок действия не проверяется.
- Начальные данные backend содержат также услуги категории `barber`. Интерфейс использует только категорию `detailing`.
