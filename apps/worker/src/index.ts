import { chatSchema, inviteSchema, profileSchema } from '@hireme/core';
import { answerQuestion } from './assistant';
import type { Env } from './bindings';
import { getProfile, listInvitations, saveInvitation, saveProfile } from './data';
import { endpointLimit, equalSecret, HttpError, jsonBody } from './http';
import { notifyInvitation, telegramWebhook } from './telegram';
import adminHtml from './admin.html';
import adminClient from './assets/admin.bundle.txt';
import baseResume from '../../web/public/resume.pdf';

const day = 86_400_000;

function baseHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  };
}

function validOrigin(origin: string, env: Env) {
  return origin === new URL(env.SITE_URL).origin || origin === env.DEV_ORIGIN;
}

function checked<T>(result: { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }) {
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, 'Проверьте данные. ' + (issue.path.length ? issue.path.join('.') + ' — ' : '') + issue.message);
  }
  return result.data;
}

async function route(request: Request, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method;
  const origin = request.headers.get('Origin');
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const adminApi = pathname.startsWith('/api/admin/');
  const adminPage = pathname === '/admin' || pathname === '/admin.js';
  if (origin && origin !== url.origin && (adminApi || adminPage || !validOrigin(origin, env))) {
    throw new HttpError(403, 'Источник запроса не разрешён.');
  }
  if (method === 'OPTIONS' && origin && !adminApi && pathname.startsWith('/api/')) return new Response(null, { status: 204 });

  if (pathname === '/admin' && method === 'GET') {
    return new Response(adminHtml, { headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    } });
  }
  if (pathname === '/admin.js' && method === 'GET') {
    return new Response(adminClient, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
  }
  if (adminApi) {
    await endpointLimit(env.ADMIN_LIMIT, ip);
    if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 32) throw new HttpError(503, 'Вход в кабинет ещё не настроен.');
    const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] || '';
    if (!await equalSecret(token, env.ADMIN_TOKEN)) throw new HttpError(401, 'Неверный ключ администратора.');
    if (pathname === '/api/admin/profile' && method === 'PUT') {
      const body = await jsonBody(request, 425_000) as { profile?: unknown; resume?: unknown } | null;
      const profile = checked(profileSchema.safeParse(body?.profile));
      const encoded = body?.resume;
      if (typeof encoded !== 'string' || encoded.length > 350_000 || !encoded.startsWith('JVBERi0')) {
        throw new HttpError(400, 'Не удалось подготовить PDF профиля.');
      }
      let resume: Uint8Array<ArrayBuffer>;
      try { resume = Uint8Array.from(atob(encoded), char => char.charCodeAt(0)); }
      catch { throw new HttpError(400, 'Некорректный PDF профиля.'); }
      return Response.json(await saveProfile(env, profile, resume.buffer));
    }
    if (pathname === '/api/admin/invitations' && method === 'GET') {
      return Response.json(await listInvitations(env, url.searchParams.get('before')));
    }
  }

  if (pathname === '/api/health' && method === 'GET') return Response.json({ ok: true });
  if (pathname === '/api/profile' && method === 'GET') return Response.json(await getProfile(env));
  if (pathname === '/api/resume.pdf' && method === 'GET') {
    await endpointLimit(env.PUBLIC_LIMIT, 'resume:' + ip);
    const stored = await env.DB.prepare('SELECT resume FROM profile WHERE id = 1').first<number[]>('resume');
    return new Response(stored ? Uint8Array.from(stored) : baseResume, { headers: {
      'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="hireme-resume.pdf"',
    } });
  }
  if (pathname === '/api/chat' && method === 'POST') {
    await endpointLimit(env.PUBLIC_LIMIT, 'chat:' + ip);
    const input = checked(chatSchema.safeParse(await jsonBody(request)));
    return Response.json(await answerQuestion(env, await getProfile(env), input));
  }
  if (pathname === '/api/invitations' && method === 'POST') {
    await endpointLimit(env.PUBLIC_LIMIT, 'invite:' + ip);
    const input = checked(inviteSchema.safeParse(await jsonBody(request)));
    const saved = await saveInvitation(env, input);
    if (saved.inserted) ctx.waitUntil(notifyInvitation(env, saved.id).catch(() => {}));
    return Response.json({ id: saved.id }, { status: saved.inserted ? 201 : 200 });
  }
  if (pathname === '/telegram/webhook' && method === 'POST') return telegramWebhook(request, env);
  throw new HttpError(404, 'Страница не найдена.');
}

export default {
  async fetch(request, env, ctx) {
    let response: Response;
    try { response = await route(request, env, ctx); }
    catch (error) {
      response = error instanceof HttpError ? Response.json({ error: error.message }, { status: error.status, headers: error.status === 429 ? { 'Retry-After': '60' } : {} }) :
        Response.json({ error: 'Сервис временно недоступен.' }, { status: 503 });
    }
    const origin = request.headers.get('Origin');
    const url = new URL(request.url);
    for (const [name, value] of Object.entries(baseHeaders())) response.headers.set(name, value);
    if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/admin/')) {
      response.headers.set('Vary', 'Origin');
      if (origin && validOrigin(origin, env)) {
        response.headers.set('Access-Control-Allow-Origin', origin);
        response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
        response.headers.set('Access-Control-Max-Age', '600');
      }
    }
    return response;
  },
  async scheduled(_event, env) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM invitations WHERE created_at < ?').bind(new Date(now - 90 * day).toISOString()),
      env.DB.prepare('DELETE FROM telegram_sessions WHERE updated_at < ?').bind(now - day),
      env.DB.prepare('DELETE FROM telegram_updates WHERE updated_at < ?').bind(now - day),
      env.DB.prepare('DELETE FROM ai_quota WHERE day < ?').bind(new Date(now - day).toISOString().slice(0, 10)),
    ]);
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_CHAT) return;
    const { results } = await env.DB.prepare('SELECT id FROM invitations WHERE notified >= 0 AND notified <= ? AND notification_attempts < 6 LIMIT 10').bind(now).all<{ id: string }>();
    for (const item of results) await notifyInvitation(env, item.id);
  },
} satisfies ExportedHandler<Env>;
