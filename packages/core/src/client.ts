import type { ChatRequest, ChatResult, Invitation, InviteRequest, Profile } from './schema';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export function createClient(base: string) {
  const root = base.replace(/\/+$/, '');
  const call = async <T>(path: string, method = 'GET', data?: unknown, token?: string): Promise<T> => {
    if (!root) throw new ApiError('Сервис пока недоступен.', 503);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(root + '/api' + path, {
        method,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string };
        throw new ApiError(error.error || 'Сервис временно недоступен.', response.status);
      }
      return await response.json() as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError('Не удалось подключиться к сервису.', 503);
    } finally {
      clearTimeout(timeout);
    }
  };
  return {
    enabled: Boolean(root),
    getProfile: () => call<Profile>('/profile'),
    talk: (request: ChatRequest) => call<ChatResult>('/chat', 'POST', request),
    invite: (request: InviteRequest) => call<{ id: string }>('/invitations', 'POST', request),
    invitations: (token: string, before?: string) => call<{ items: Invitation[]; next?: string }>('/admin/invitations' + (before ? '?before=' + encodeURIComponent(before) : ''), 'GET', undefined, token),
    saveProfile: (profile: Profile, resume: string, token: string) => call<Profile>('/admin/profile', 'PUT', { profile, resume }, token),
    resumeUrl: root ? root + '/api/resume.pdf' : '',
  };
}
