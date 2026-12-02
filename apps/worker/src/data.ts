import { defaultProfile, profileSchema } from '@hireme/core';
import type { Invitation, InviteRequest, Profile } from '@hireme/core';
import type { Env } from './bindings';
import { HttpError } from './http';

export async function getProfile(env: Env): Promise<Profile> {
  const data = await env.DB.prepare('SELECT data FROM profile WHERE id = 1').first<string>('data');
  return data ? profileSchema.parse(JSON.parse(data)) : defaultProfile;
}

export async function saveProfile(env: Env, profile: Profile, resume: ArrayBuffer) {
  await env.DB.prepare('INSERT INTO profile (id, data, resume) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, resume = excluded.resume')
    .bind(JSON.stringify(profile), resume).run();
  return profile;
}

export async function saveInvitation(env: Env, data: InviteRequest) {
  const createdAt = new Date().toISOString();
  const startOfDay = createdAt.slice(0, 10) + 'T00:00:00.000Z';
  const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO invitations
    (id, name, contact, company, message, created_at)
    SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM invitations WHERE created_at >= ?) < 100`)
    .bind(data.requestId, data.name, data.contact, data.company ?? '', data.message, createdAt, startOfDay).run();
  if (inserted.meta.changes > 0) return { id: data.requestId, inserted: true };
  const existing = await env.DB.prepare('SELECT id FROM invitations WHERE id = ?').bind(data.requestId).first();
  if (!existing) throw new HttpError(429, 'Суточный лимит приглашений исчерпан. Повторите завтра.');
  return { id: data.requestId, inserted: false };
}

const selectInvitations = 'SELECT id, name, contact, company, message, created_at AS createdAt FROM invitations';
export async function listInvitations(env: Env, before: string | null) {
  const cursor = before?.split('_');
  if (cursor && (cursor.length !== 2 || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(cursor[0]) ||
    !/^[a-f0-9-]{36}$/i.test(cursor[1]))) throw new HttpError(400, 'Некорректный курсор.');
  const prepared = env.DB.prepare(selectInvitations + (cursor ? ' WHERE (created_at,id) < (?,?)' : '') + ' ORDER BY created_at DESC,id DESC LIMIT 31');
  const { results } = await (cursor ? prepared.bind(...cursor) : prepared).all<Invitation>();
  const items = results.slice(0, 30);
  const last = items.at(-1);
  return { items, next: results.length > 30 && last ? last.createdAt + '_' + last.id : undefined };
}

export async function reserveAiCall(env: Env) {
  const day = new Date().toISOString().slice(0, 10);
  const result = await env.DB.prepare(`INSERT INTO ai_quota (day,count) VALUES (?,1)
    ON CONFLICT(day) DO UPDATE SET count = count + 1 WHERE count < 100 RETURNING count`)
    .bind(day).first<number>('count');
  return result !== null;
}
