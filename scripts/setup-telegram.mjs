const { TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, HIREME_WORKER_URL } = process.env;

if (!/^\d+:[A-Za-z0-9_-]+$/.test(TELEGRAM_BOT_TOKEN || '') ||
    !/^[A-Za-z0-9_-]{32,256}$/.test(TELEGRAM_WEBHOOK_SECRET || '') ||
    !HIREME_WORKER_URL) {
  console.error('Задайте TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET и HIREME_WORKER_URL.');
  process.exit(1);
}
const worker = new URL(HIREME_WORKER_URL);
if (worker.protocol !== 'https:' || worker.username || worker.password) {
  console.error('HIREME_WORKER_URL должен быть HTTPS-адресом Worker.');
  process.exit(1);
}
const url = new URL('/telegram/webhook', worker).href;

async function call(method, body) {
  const response = await fetch('https://api.telegram.org/bot' + TELEGRAM_BOT_TOKEN + '/' + method, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(12_000),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(method + ' вернул HTTP ' + response.status);
  return result.result;
}

try {
  await call('setMyCommands', { commands: [
    { command: 'start', description: 'Главное меню' },
    { command: 'about', description: 'Обо мне' },
    { command: 'projects', description: 'Мои проекты' },
    { command: 'skills', description: 'Мои навыки' },
    { command: 'resume', description: 'Получить резюме' },
    { command: 'ai', description: 'Задать вопрос AI-ассистенту' },
    { command: 'interview', description: 'Пригласить на собеседование' },
    { command: 'contacts', description: 'Контакты' },
    { command: 'site', description: 'Открыть сайт' },
    { command: 'reset', description: 'Очистить диалог' },
  ] });
  await call('setWebhook', { url, secret_token: TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'], max_connections: 1 });
  const info = await call('getWebhookInfo');
  if (info.url !== url) throw new Error('Webhook указывает на другой адрес');
  console.log('Webhook подтверждён. Проверьте /start в личном чате с ботом.');
} catch (error) {
  console.error('Telegram: ' + (error instanceof Error && !error.message.startsWith('fetch failed') ? error.message : 'ошибка запроса'));
  process.exitCode = 1;
}
