import { expect, test } from '@playwright/test';
import branding from '../packages/core/src/branding.json' with { type: 'json' };
import defaultProfile from '../packages/core/src/profile.json' with { type: 'json' };

const worker = 'http://127.0.0.1:8788';
const secret = process.env.HIREME_TEST_TOKEN!;

test('работает без API: навигация, темы, вопросы и локальное резюме', async ({ page }) => {
  await page.route(worker + '/**', route => route.abort());
  await page.goto('/');
  await expect(page).toHaveTitle(branding.title);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(branding.title);
  await expect(page.getByText(branding.subtitle, { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: defaultProfile.name, exact: true })).toBeVisible();
  await expect(page.getByText('25 лет · Самарская область')).toBeVisible();
  await expect(page.getByText(defaultProfile.workPreference)).toBeVisible();
  const contacts = page.getByRole('list', { name: 'Способы связи' });
  for (const link of defaultProfile.links) {
    const contact = contacts.getByRole('link', { name: new RegExp(link.label) });
    await expect(contact).toHaveAttribute('href', link.url);
    await expect(contact.getByText(link.text)).toBeVisible();
    await expect(contact.locator('svg').first()).toBeVisible();
  }
  await expect(page.getByText('Если вы здесь', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Светлая тема' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('link', { name: 'Смотреть проекты' }).click();
  await expect(page).toHaveURL(/#projects/);
  await page.getByText('Возможности проекта').first().click();
  await expect(page.getByText('Интерактивные карты и дневник уловов', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Что такое FishAI?' }).click();
  await expect(page.getByRole('log')).toContainText('Режим поиска по базе знаний');
  await expect(page.getByRole('log')).toContainText('Open-Meteo');
  await page.getByRole('button', { name: 'Очистить диалог' }).click();
  await expect(page.getByRole('log')).not.toContainText('Open-Meteo');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Резюме PDF' }).first().click();
  expect((await download).suggestedFilename()).toBe('hireme-resume.pdf');
});

test('все три демо выполняются и выгружают файлы', async ({ page }) => {
  await page.goto('/#demos');
  await page.getByRole('button', { name: /Разбор заявок/ }).click();
  await page.getByRole('button', { name: 'Сформировать карточку' }).click();
  await expect(page.getByText('marina@example.com', { exact: true })).toBeVisible();
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать JSON' }).click();
  expect((await download).suggestedFilename()).toBe('crm-card.json');
  await page.getByRole('button', { name: /Расчёт сметы/ }).click();
  await page.getByRole('button', { name: 'Рассчитать смету' }).click();
  await expect(page.getByText(/Итого 5.760,00/)).toBeVisible();
  await expect(page.getByText(/выше каталога/)).toBeVisible();
  await page.getByRole('button', { name: 'Добавить позицию' }).click();
  await page.getByRole('button', { name: 'Удалить позицию 3' }).click();
  await page.getByRole('button', { name: 'Рассчитать смету' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Выгрузить CSV' }).click();
  expect((await download).suggestedFilename()).toBe('estimate.csv');
  await page.getByRole('button', { name: /MCP-песочница/ }).click();
  await page.getByRole('button', { name: 'Выполнить инструмент' }).click();
  await expect(page.getByText(/demo-100/, { exact: false }).last()).toBeVisible();
  await page.getByLabel('Инструмент', { exact: true }).selectOption('validate_record');
  await page.getByRole('button', { name: 'Выполнить инструмент' }).click();
  await expect(page.locator('pre')).toContainText('"valid": true');
  await page.getByLabel('Инструмент', { exact: true }).selectOption('preview_import');
  await page.getByRole('button', { name: 'Выполнить инструмент' }).click();
  await expect(page.locator('pre')).toContainText('"uploaded": 0');
});

test('адаптивная навигация работает в мобильной и планшетной ширине', async ({ page }) => {
  for (const width of [320, 390, 768, 850, 1024, 1440]) {
    if (width === 320) await page.route('**/*.woff2', route => route.abort());
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const layout = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      const overflowing = scrollWidth <= clientWidth ? [] : [...document.querySelectorAll('h1,h2,p,main,section,input,button,a')]
        .filter(element => element.getBoundingClientRect().right > clientWidth || element.scrollWidth > element.clientWidth + 1)
        .map(element => (element.closest('section')?.id || element.tagName) + ' · ' + element.textContent?.trim().slice(0, 45));
      return { scrollWidth, overflowing };
    });
    expect(layout.scrollWidth, layout.overflowing.join(' | ')).toBeLessThanOrEqual(width);
    if (width <= 950) await page.getByRole('button', { name: 'Открыть меню' }).click();
    await page.getByRole('navigation').getByRole('link', { name: 'Демонстрации' }).click();
    await expect(page).toHaveURL(/#demos/);
    if (width === 320) await page.unroute('**/*.woff2');
  }
});

test('отправка приглашения, авторизация и редактирование с обновлением PDF', async ({ page, request }) => {
  await page.goto('/#contact');
  await page.getByLabel('Ваше имя').fill('Тестовый кандидат');
  await page.getByLabel('Компания').fill('Учебная компания');
  await page.getByLabel('Контакт для ответа').fill('candidate@example.com');
  await page.getByLabel('О роли или задаче').fill('Приглашение на тестовое собеседование');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Отправить приглашение' }).click();
  await expect(page.getByRole('status')).toContainText('Приглашение отправлено');

  await page.goto(worker + '/admin');
  await page.getByLabel('Ключ администратора').fill('0'.repeat(48));
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('status')).toContainText('Неверный ключ');
  await page.getByLabel('Ключ администратора').fill(secret);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByText('candidate@example.com')).toBeVisible();
  await page.getByLabel('Имя (необязательно)').fill('Тестовый инженер');
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await expect(page.getByRole('status')).toHaveText('Профиль сохранён.');
  const saved = await (await request.get(worker + '/api/profile')).json();
  expect(saved).toMatchObject({ name: 'Тестовый инженер', age: 25, links: defaultProfile.links });
  await page.getByLabel('Специализация', { exact: true }).fill('Инженер по автоматизации');
  await page.getByRole('button', { name: 'Подставить био и контакты из репозитория' }).click();
  await expect(page.getByLabel('Имя (необязательно)')).toHaveValue(defaultProfile.name);
  await expect(page.getByLabel('Специализация', { exact: true })).toHaveValue('Инженер по автоматизации');
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await expect(page.getByRole('status')).toHaveText('Профиль сохранён.');
  const pdf = await request.get(worker + '/api/resume.pdf');
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByText('candidate@example.com')).not.toBeVisible();
});

test('API обрабатывает ошибки, проверяет доступ, лимит и повторную отправку', async ({ request }) => {
  expect((await request.get(worker + '/api/admin/invitations')).status()).toBe(401);
  expect((await request.post(worker + '/telegram/webhook', { data: {} })).status()).toBe(403);
  expect((await request.get(worker + '/api/profile', { headers: { Origin: 'https://example.com' } })).status()).toBe(403);
  expect((await request.post(worker + '/api/chat', { data: { question: 'x' } })).status()).toBe(400);
  expect((await request.post(worker + '/api/chat', { data: { question: 'x'.repeat(10000) } })).status()).toBe(413);
  const data = { requestId: crypto.randomUUID(), name: 'Тест', contact: 'test@example.com', message: 'Проверка повторной доставки', consent: true };
  expect((await request.post(worker + '/api/invitations', { data })).status()).toBe(201);
  expect((await request.post(worker + '/api/invitations', { data })).status()).toBe(200);
  const result = await request.get(worker + '/api/admin/invitations', { headers: { Authorization: 'Bearer ' + secret } });
  expect((await result.json()).items.filter((item: { id: string }) => item.id === data.requestId)).toHaveLength(1);
  const response = await request.post(worker + '/api/chat', { data: { question: 'Что такое FishAI?' } });
  expect((await response.json()).mode).toBe('search');
  let limited = false;
  for (let attempt = 0; attempt < 14; attempt++) {
    if ((await request.post(worker + '/api/chat', { data: { question: 'Что такое FishAI?' } })).status() === 429) {
      limited = true;
      break;
    }
  }
  expect(limited).toBe(true);
});
