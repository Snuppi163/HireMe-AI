# Публикация с бюджетом 0 ₽

## Проверенные лимиты

Лимиты проверены 2 декабря 2026 года. На Cloudflare используйте Workers Free. Это ограничивает потребление квотой вместо тарификации превышения. Для GitHub Pages с GitHub Free нужен публичный репозиторий.

| Компонент | Бесплатные условия |
| --- | --- |
| GitHub Pages | Публичный репозиторий, опубликованный сайт до 1 ГБ, мягкий лимит трафика 100 ГБ в месяц. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |
| GitHub Actions | Стандартный GitHub-hosted runner в публичном репозитории. [GitHub Actions](https://docs.github.com/en/actions/concepts/billing-and-usage) |
| Workers Free | 100 000 запросов в день, 10 мс CPU на вызов, 50 исходящих подзапросов на вызов. [Workers](https://developers.cloudflare.com/workers/platform/limits/) |
| D1 Free | 5 млн строк чтения и 100 000 строк записи в день, до 5 ГБ суммарно, до 500 МБ на базу. [Тариф](https://developers.cloudflare.com/d1/platform/pricing/) · [Лимиты](https://developers.cloudflare.com/d1/platform/limits/) |
| Workers AI | 10 000 Neurons в сутки на аккаунт, сброс в 00:00 UTC. Проект использует `@cf/openai/gpt-oss-20b` и собственный лимит 100 вызовов в сутки. При исчерпании квоты доступен поиск. [Тариф](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Модель](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/) |
| Telegram | Bot API со стандартным webhook без платной рассылки, отдельный сервер не требуется. [Bot API](https://core.telegram.org/bots/api#setwebhook) · [FAQ](https://core.telegram.org/bots/faq) |
| Android | Локальная сборка Expo и Gradle, установка APK напрямую. [Expo](https://docs.expo.dev/guides/local-app-development/) · [Gradle для Android](https://developer.android.com/studio/build/building-cmdline) |

GigaChat и Open-Meteo описаны как части проекта FishAI. Платформа HireMe AI не подключается к ним.

## 1. Опубликуйте статический сайт

1. Установите GitHub Pages Source в **Settings → Pages → GitHub Actions**.
2. Объедините ветку с основным кодом в `main`. При изменении `main` запустится workflow **GitHub Pages**. Его также можно запустить вручную из **Actions → GitHub Pages → Run workflow** для `main`.
3. Откройте URL из успешного задания **deploy**. Для данного репозитория ожидается `https://snuppi163.github.io/HireMe-AI/`. Пока URL API не настроен, будут доступны статические разделы, PDF, демо и поиск по профилю.

## 2. Подключите Cloudflare Worker и D1

Используйте бесплатный Cloudflare-аккаунт и встроенный поддомен `workers.dev`. Для этой платформы персональный домен необязателен.

```bash
npm ci
cd apps/worker
npx wrangler login
npx wrangler d1 create hireme-ai --binding DB --update-config
```

Проверьте `wrangler.jsonc`. В привязке `DB` должен появиться UUID созданной базы вместо нулевого значения. Если CLI добавил вторую привязку, оставьте одну запись `DB` с реальным UUID. В `SITE_URL` укажите полный публичный адрес сайта с завершающим слешем. Оставьте `AI_ENABLED: "false"` для первого запуска.

```bash
npx wrangler d1 migrations apply DB --remote
npm run deploy
```

Сгенерируйте 32 случайных байта командой `openssl rand -hex 32`. Сохраните результат в менеджере паролей и введите его в интерактивном приглашении Wrangler.

```bash
npx wrangler secret put ADMIN_TOKEN
```

Проверьте `/api/health`, `/api/profile`, `/api/resume.pdf` и `/admin` по адресу из команды deploy. Переменная `VITE_API_URL` в **Settings → Secrets and variables → Actions → Variables** должна содержать корневой HTTPS-адрес Worker. Перезапустите workflow Pages и отправьте одно тестовое приглашение со страницы. Оно должно появиться в кабинете.

Для Workers AI установите `AI_ENABLED: "true"` в настройках проекта и повторите `npm run deploy` из `apps/worker`. Спросите о FishAI. При рабочей модели интерфейс покажет «Подбор фактов Workers AI». Для отключения верните `AI_ENABLED: "false"` и повторите развёртывание.

## 3. Подключите Telegram

1. Создайте бота через [BotFather](https://t.me/BotFather), сохраните выданный токен и отправьте `/start` боту из вашего личного чата.
2. Пока webhook не установлен, прочитайте результат `getUpdates` через локальный скрипт ниже. Возьмите `message.chat.id` именно из сообщения своего личного чата. Скрипт выводит только ID.
3. Сгенерируйте отдельный секрет webhook через `openssl rand -hex 32`. Из `apps/worker` выполните `npx wrangler secret put TELEGRAM_BOT_TOKEN`, затем `npx wrangler secret put TELEGRAM_WEBHOOK_SECRET` и `npx wrangler secret put TELEGRAM_ADMIN_CHAT`. Введите значения в приглашениях команд.
4. В корне запустите настройку webhook и списка команд. Повторите `/start`, проверьте меню и отправьте тестовое приглашение через сайт.

Получение ID чата до установки webhook:

```bash
read -rsp 'Токен бота: ' TELEGRAM_BOT_TOKEN
printf '\n'
export TELEGRAM_BOT_TOKEN
node --input-type=module -e '
const token = process.env.TELEGRAM_BOT_TOKEN;
const response = await fetch("https://api.telegram.org/bot" + token + "/getUpdates");
const envelope = await response.json();
if (!envelope.ok) process.exit(1);
for (const item of envelope.result) {
  if (item.message?.chat.type === "private" && item.message.text === "/start") console.log(item.message.chat.id);
}'
unset TELEGRAM_BOT_TOKEN
```

Установка webhook из корня репозитория:

```bash
read -rsp 'Токен бота: ' TELEGRAM_BOT_TOKEN
printf '\n'
read -rsp 'Секрет webhook: ' TELEGRAM_WEBHOOK_SECRET
printf '\n'
read -rp 'HTTPS-адрес Worker: ' HIREME_WORKER_URL
export TELEGRAM_BOT_TOKEN TELEGRAM_WEBHOOK_SECRET HIREME_WORKER_URL
node scripts/setup-telegram.mjs
unset TELEGRAM_BOT_TOKEN TELEGRAM_WEBHOOK_SECRET HIREME_WORKER_URL
```

## 4. Соберите Android APK бесплатно локально

Установите Android Studio, JDK 21 и Android SDK. Выберите Android SDK Platform 37.0, Build-Tools 37.0.0, Platform-Tools, NDK 27.1.12297006 и CMake 3.22.1. При обновлении Expo сверяйте версии с React Native и сгенерированным Gradle-проектом. Установите `JAVA_HOME` и `ANDROID_HOME` по месту установки. Ключи Cloudflare и Telegram приложению не нужны.

Создайте `apps/mobile/.env` по образцу `.env.example` и установите `EXPO_PUBLIC_API_URL` и `EXPO_PUBLIC_SITE_URL`. Пустой URL API включает офлайн-режим. Для эмулятора Android адрес хоста по умолчанию — `10.0.2.2`, для рабочего HTTP-тестирования в приложении используйте HTTPS-адрес развёрнутого Worker.

```bash
npm ci
npm run resume
npm run prebuild -w @hireme/mobile -- --no-install
cd apps/mobile/android
./gradlew :app:assembleRelease
```

В Windows используйте `gradlew.bat :app:assembleRelease`. Expo-шаблон подписывает эту локальную release-сборку отладочным ключом. APK со встроенным JS находится в `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`. Его можно установить через `adb install -r app/build/outputs/apk/release/app-release.apk` из Android-каталога. Для устойчивого обновления приложения на чужих устройствах используйте собственный закрытый ключ подписи. Для этой локальной сборки аккаунты EAS и Google Play необязательны.
