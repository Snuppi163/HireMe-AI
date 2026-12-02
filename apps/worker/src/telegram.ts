import { branding, chatSchema, profileDetails } from '@hireme/core';
import type { Profile } from '@hireme/core';
import type { Env } from './bindings';
import { answerQuestion } from './assistant';
import { getProfile } from './data';
import { equalSecret, HttpError, jsonBody } from './http';

const commands = {
  start: 'Главное меню', about: 'Обо мне', projects: 'Мои проекты', skills: 'Мои навыки',
  resume: 'Получить резюме', ai: 'Задать вопрос AI-ассистенту', interview: 'Пригласить на собеседование',
  contacts: 'Контакты', site: 'Открыть сайт', reset: 'Очистить диалог',
} as const;
type Command = keyof typeof commands;
const keyboard = {
  keyboard: [['about','projects'],['skills','resume'],['ai','contacts'],['interview','site']].map(row => row.map(key => ({ text: commands[key as Command] }))),
  resize_keyboard: true, is_persistent: true,
};

export async function telegramCall(token: string, method: string, payload: object) {
  const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
  });
  const result = await response.json() as { ok: boolean };
  if (!response.ok || !result.ok) throw new Error('Telegram API rejected request');
}

export async function notifyInvitation(env: Env, id: string) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_CHAT) return;
  const claimed = await env.DB.prepare(`UPDATE invitations SET
    notification_attempts = notification_attempts + 1, notified = ?
    WHERE id = ? AND notified >= 0 AND notified <= ? AND notification_attempts < 6 RETURNING id`)
    .bind(Date.now() + 60_000, id, Date.now()).first();
  if (!claimed) return;
  try {
    await telegramCall(env.TELEGRAM_BOT_TOKEN, 'sendMessage', {
      chat_id: env.TELEGRAM_ADMIN_CHAT,
      text: branding.title + ' · Новое приглашение на собеседование. Откройте кабинет администратора. ID: ' + id,
    });
    await env.DB.prepare('UPDATE invitations SET notified = -1 WHERE id = ?').bind(id).run();
  } catch {
    // The temporary lease expires before the next cron attempt.
  }
}

type TelegramUpdate = { update_id?: number; message?: { text?: string; chat?: { id?: number; type?: string } } };
export async function telegramWebhook(request: Request, env: Env) {
  if (!await equalSecret(request.headers.get('x-telegram-bot-api-secret-token') || '', env.TELEGRAM_WEBHOOK_SECRET) ||
      !env.TELEGRAM_BOT_TOKEN) throw new HttpError(403, 'Доступ запрещён.');
  const update = await jsonBody(request, 25600) as TelegramUpdate | null;
  const chat = update?.message?.chat;
  const text = update?.message?.text;
  const updateId = update?.update_id;
  if (chat?.type !== 'private' || !Number.isSafeInteger(chat.id) || !Number.isSafeInteger(updateId) || typeof text !== 'string') {
    return Response.json({ ok: true });
  }

  const reserved = await env.DB.prepare('INSERT OR IGNORE INTO telegram_updates (id,updated_at) VALUES (?,?)').bind(updateId, Date.now()).run();
  if (!reserved.meta.changes) return Response.json({ ok: true });
  const chatId = String(chat.id);
  try {
    if ((await env.PUBLIC_LIMIT.limit({ key: 'telegram:' + chatId })).success) {
      const reply = await telegramReply(env, await getProfile(env), chatId, text.trim(), new URL(request.url).origin);
      const message = typeof reply === 'string' ? { text: reply.slice(0, 4000) } : reply;
      await telegramCall(env.TELEGRAM_BOT_TOKEN, 'sendMessage', {
        chat_id: chat.id, ...message, reply_markup: keyboard, link_preview_options: { is_disabled: true },
      });
    }
  } catch (error) {
    await env.DB.prepare('DELETE FROM telegram_updates WHERE id = ?').bind(updateId).run();
    throw error;
  }
  return Response.json({ ok: true });
}

type ContactEntity = { offset: number; length: number } &
  ({ type: 'text_link'; url: string } | { type: 'email' | 'phone_number' });

function telegramContacts(profile: Profile) {
  let text = '';
  const entities: ContactEntity[] = [];
  for (const link of profile.links) {
    if (text) text += '\n';
    if (link.kind === 'phone' || link.kind === 'email') {
      const address = link.url.slice(link.url.indexOf(':') + 1);
      text += link.label + ' — ';
      entities.push({ type: link.kind === 'phone' ? 'phone_number' : 'email', offset: text.length, length: address.length });
      text += address;
    } else {
      const label = link.text ? link.label + ' — ' + link.text : link.label;
      entities.push({ type: 'text_link', offset: text.length, length: label.length, url: link.url });
      text += label;
    }
  }
  return text ? { text, entities } : 'В профиле пока нет контактов.';
}

async function telegramReply(env: Env, profile: Profile, chatId: string, text: string, workerUrl: string) {
  const site = env.SITE_URL;
  const slash = text.match(/^\/([a-z]+)(?:@[a-z0-9_]+)?$/i)?.[1]?.toLowerCase();
  const command = slash || Object.keys(commands).find(key => commands[key as Command] === text);

  switch (command) {
    case 'start': return [branding.title, branding.subtitle, profile.welcome].join('\n\n') + '\n\nВыберите пункт меню. Любой текстовый вопрос отправляется ассистенту. Последние четыре вопроса хранятся до суток. /reset очищает историю.';
    case 'about': return [[profile.name, profileDetails(profile)].filter(Boolean).join(' · '), profile.about, profile.workPreference].filter(Boolean).join('\n\n');
    case 'contacts': return telegramContacts(profile);
    case 'projects': return profile.projects.map(project => project.title + ' — ' + project.description).join('\n\n') || 'В профиле пока нет проектов.';
    case 'skills': return profile.skills.map(skill => skill.title + ' — ' + skill.description).join('\n\n') || 'В профиле пока нет компетенций.';
    case 'resume': return 'Резюме PDF\n' + new URL('/api/resume.pdf', workerUrl);
    case 'site': return site;
    case 'interview': return 'Заполните форму приглашения\n' + new URL('#contact', site);
    case 'ai': return 'Напишите вопрос о проектах или практическом опыте. Открытая база профиля — источник ответа.';
    case 'reset':
      await env.DB.prepare('DELETE FROM telegram_sessions WHERE chat_id = ?').bind(chatId).run();
      return 'История очищена.';
  }
  if (text.startsWith('/')) return 'Выберите команду из меню /start.';
  const previous = await env.DB.prepare('SELECT history FROM telegram_sessions WHERE chat_id = ? AND updated_at > ?')
    .bind(chatId, Date.now() - 86_400_000).first<string>('history');
  const request = chatSchema.safeParse({ question: text, history: previous ? JSON.parse(previous) : [] });
  if (!request.success) return 'Вопрос должен содержать от 2 до 400 символов.';
  const result = await answerQuestion(env, profile, request.data);
  await env.DB.prepare(`INSERT INTO telegram_sessions (chat_id,history,updated_at) VALUES (?,?,?)
    ON CONFLICT(chat_id) DO UPDATE SET history = excluded.history, updated_at = excluded.updated_at`)
    .bind(chatId, JSON.stringify([...request.data.history, text].slice(-4)), Date.now()).run();
  return (result.mode === 'search' ? 'Режим поиска по базе знаний.\n\n' : '') + result.answer;
}
