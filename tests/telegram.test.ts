import { webcrypto, timingSafeEqual } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultProfile } from '@hireme/core';
import type { Env } from '../apps/worker/src/bindings';
import { notifyInvitation, telegramWebhook } from '../apps/worker/src/telegram';

const webhookSecret = 'test-webhook-key';
const botToken = 'test-bot-token';
const sent: Record<string, unknown>[] = [];
const updates = new Set<unknown>();
let history = '';
const run = vi.fn();

const db = {
  prepare: (sql: string) => ({
    first: async () => null,
    bind: (...args: unknown[]) => ({
      async run() {
        run(sql, args);
        if (sql.startsWith('INSERT OR IGNORE INTO telegram_updates')) {
          if (updates.has(args[0])) return { meta: { changes: 0 } };
          updates.add(args[0]);
        }
        if (sql.startsWith('INSERT INTO telegram_sessions')) history = String(args[1]);
        if (sql.startsWith('DELETE FROM telegram_sessions')) history = '';
        return { meta: { changes: 1 } };
      },
      async first() {
        if (sql.startsWith('SELECT history')) return history || null;
        if (sql.startsWith('UPDATE invitations SET')) return { id: args[1] };
        return null;
      },
    }),
  }),
};
const env = {
  DB: db, AI_ENABLED: 'false', SITE_URL: 'https://example.com/HireMe-AI/',
  TELEGRAM_WEBHOOK_SECRET: webhookSecret, TELEGRAM_BOT_TOKEN: botToken,
  TELEGRAM_ADMIN_CHAT: '42', PUBLIC_LIMIT: { limit: async () => ({ success: true }) },
} as unknown as Env;

function webhook(id: number, text: string, secret = webhookSecret) {
  return telegramWebhook(new Request('https://worker.example.com/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({ update_id: id, message: { text, chat: { id: 100, type: 'private' } } }),
  }), env);
}

beforeEach(() => {
  sent.length = 0;
  updates.clear();
  history = '';
  run.mockClear();
  vi.stubGlobal('crypto', { subtle: {
    digest: webcrypto.subtle.digest.bind(webcrypto.subtle),
    timingSafeEqual: (left: ArrayBuffer, right: ArrayBuffer) => timingSafeEqual(new Uint8Array(left), new Uint8Array(right)),
  } });
  vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return Response.json({ ok: true });
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('проверяет webhook, команды, клавиатуру и дедупликацию', async () => {
  await expect(webhook(0, '/start', 'wrong')).rejects.toMatchObject({ status: 403 });
  for (const [index, command] of ['/start', 'Обо мне', '/projects', '/skills', '/resume', '/ai', '/interview', '/site'].entries()) {
    expect((await webhook(index + 1, command)).status).toBe(200);
  }
  await webhook(1, '/start');
  expect(sent).toHaveLength(8);
  expect(sent[0].reply_markup).toMatchObject({ resize_keyboard: true });
  expect(sent[0].text).toContain('Навыки, которые можно проверить');
  expect(sent[1].text).toContain(defaultProfile.name);
  expect(sent[1].text).toContain('25 лет · Самарская область');
  expect(sent[1].text).toContain(defaultProfile.workPreference);
  expect(sent[2].text).toContain('FishAI');
  expect(sent[4].text).toContain('https://worker.example.com/api/resume.pdf');
  expect(sent[6].text).toContain('https://example.com/HireMe-AI/#contact');
});

it('выводит контакты с кликабельными полями Telegram', async () => {
  await webhook(1, '/contacts');
  const { text, entities } = sent[0] as { text: string; entities: { type: string; offset: number; length: number; url?: string }[] };
  expect(entities).toHaveLength(defaultProfile.links.length);
  for (const [index, link] of defaultProfile.links.entries()) {
    const entity = entities[index];
    if (link.kind === 'phone' || link.kind === 'email') {
      expect(entity.type).toBe(link.kind === 'phone' ? 'phone_number' : 'email');
      expect(text.slice(entity.offset, entity.offset + entity.length)).toBe(link.url.split(':')[1]);
    } else {
      expect(entity).toMatchObject({ type: 'text_link', url: link.url });
    }
  }
});

it('запоминает вопросы в диалоге и очищает их по команде', async () => {
  await webhook(1, 'Что такое FishAI?');
  await webhook(2, 'А подробнее?');
  expect(sent[1].text).toMatch(/Режим поиска[\s\S]+FishAI/);
  expect(JSON.parse(history)).toHaveLength(2);
  await webhook(3, '/reset');
  expect(history).toBe('');
});

it('уведомляет администратора о приглашении по ID', async () => {
  await notifyInvitation(env, 'invite-1');
  expect(sent[0]).toMatchObject({ chat_id: '42', text: expect.stringContaining('invite-1') });
  expect(run).toHaveBeenCalledWith(expect.stringContaining('notified = -1'), ['invite-1']);
});
