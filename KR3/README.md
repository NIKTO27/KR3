# Контрольная работа №3 — GameStore PWA

**Дисциплина:** Фронтенд и бэкенд разработка  
**Студент:** Фрасинюк Дмитрий  
**Тема:** Интернет-магазин видеоигр (аналог Steam, учебный масштаб)

---

## О проекте

В рамках КР3 реализовано **прогрессивное веб-приложение (PWA)** магазина видеоигр: список желаний с офлайн-доступом, установка на устройство, HTTPS, realtime через WebSocket и push-уведомления с напоминаниями о релизах.

Проект охватывает **практические занятия №13–17** и соответствует требованиям КР3 из методических указаний (Service Worker, Manifest, HTTPS + App Shell, WebSocket + Push, детализация Push).

Связь с **КР1**: та же тема «магазин видеоигр»; в КР1 — REST API + React-каталог, здесь — отдельное PWA с фокусом на офлайн и уведомления.

---

## Что было сделано

### Практика №13 — Service Worker

- Регистрация `sw.js` с событиями `install`, `activate`, `fetch`.
- Кэширование статики (Cache First) и страниц `content/*` (Network First с fallback).
- Список желаний в `localStorage` — работает офлайн (просмотр и добавление).

### Практика №14 — Web App Manifest

- `manifest.json`: `name`, `short_name`, `start_url`, `display: standalone`, цвета темы, иконки PNG (16–512 px).
- Мета-теги для Android/iOS, иконки в кэше SW.

### Практика №15 — HTTPS + App Shell

- Каркас в `index.html` (шапка, навигация, `#app-content`).
- Динамический контент: `content/games.html` (каталог), `content/home.html` (желания), `content/about.html`.
- Каталог 12 игр с ценой и описанием — как в КР1 (`data/games.json`, API `/api/games`).
- HTTPS при наличии сертификатов в `certs/`; HTTP→HTTPS редирект (порты 3001 → 3443).

### Практика №16 — WebSocket + Push

- Сервер: Express + Socket.IO + `web-push`, VAPID-ключи в `server/vapid.js`.
- События `newTask` / `taskAdded` — всплывающее уведомление во вкладках.
- Подписка на push: `/subscribe`, `/unsubscribe`, кнопки в интерфейсе.

### Практика №17 — Детализация Push

- Форма напоминания (игра + дата/время).
- Планирование push на сервере (`setTimeout`, Map напоминаний).
- В SW: кнопка «Отложить на 5 минут», `POST /snooze`.

---

## Структура проекта

```
KR3/
├── pwa/                 # Клиентское PWA
│   ├── index.html       # App Shell
│   ├── app.js
│   ├── sw.js
│   ├── manifest.json
│   ├── styles.css
│   ├── config.js        # публичный VAPID-ключ
│   ├── content/
│   └── icons/
├── server/              # Node.js: статика, Socket.IO, Push
│   ├── server.js
│   └── vapid.js
├── scripts/
│   ├── generate-icons.js
│   └── sync-vapid.js
├── certs/               # localhost.pem (не в git)
└── README.md
```

---

## Запуск

### 1. Зависимости

```bash
cd server
npm install
```

### 2. HTTPS (рекомендуется для PWA)

Установите [mkcert](https://github.com/FiloSottile/mkcert), затем в корне `KR3`:

```bash
mkcert -install
mkcert -key-file certs/localhost-key.pem -cert-file certs/localhost.pem localhost 127.0.0.1 ::1
```

Без сертификатов приложение доступно по **http://localhost:3001** (Service Worker на localhost обычно работает).

### 3. Иконки (если папка `pwa/icons` пуста)

```bash
node scripts/generate-icons.js
```

### 4. Старт сервера

```bash
cd server
npm start
```

- С HTTPS: **https://localhost:3443** (редирект с http://localhost:3001)
- Без HTTPS: **http://localhost:3001**

### 5. Проверка

1. DevTools → **Application** → Service Workers, Cache Storage, Manifest.
2. **Network** → Offline — страница и список желаний работают.
3. Две вкладки → добавить игру → toast (WebSocket) + push (если подписаны).
4. «Напоминание о релизе» с датой в будущем → push в указанное время.
5. **Lighthouse** → категория PWA (при HTTPS и активном SW).

---

## Сценарии для демонстрации

| Действие | Ожидаемый результат |
|----------|---------------------|
| Добавить игру в список | Сохранение в localStorage, событие Socket.IO |
| Вторая вкладка | Toast «Новая игра в списке» |
| Включить уведомления | Подписка push, системное уведомление при добавлении |
| Офлайн + перезагрузка | App Shell и данные из кэша/localStorage |
| Напоминание + snooze | Push с кнопкой «Отложить на 5 минут» |

---

## Перегенерация VAPID

```bash
cd server
npx web-push generate-vapid-keys
```

Скопируйте ключи в `server/vapid.js` и `pwa/config.js` (или выполните `node scripts/sync-vapid.js` после обновления `vapid.js`).

---

## Health-check

```
GET /api/health
```

Ответ: `{ "ok": true, "https": true/false, "subscriptions": N }`
