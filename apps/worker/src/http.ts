export class HttpError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export async function jsonBody(request: Request, limit = 8192): Promise<unknown> {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Ожидается JSON.');
  }
  if (Number(request.headers.get('Content-Length')) > limit) throw new HttpError(413, 'Запрос слишком большой.');
  const stream = request.body?.getReader();
  if (!stream) throw new HttpError(400, 'Заполните тело запроса.');
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    const { done, value } = await stream.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await stream.cancel();
      throw new HttpError(413, 'Запрос слишком большой.');
    }
    text += decoder.decode(value, { stream: true });
  }
  try { return JSON.parse(text + decoder.decode()); }
  catch { throw new HttpError(400, 'Некорректный JSON.'); }
}

export async function equalSecret(provided: string, secret: string | undefined) {
  if (!secret || provided.length > 512) return false;
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([provided, secret].map(value => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  return crypto.subtle.timingSafeEqual(a, b);
}

export function endpointLimit(binding: RateLimit, key: string) {
  return binding.limit({ key }).then(({ success }) => {
    if (!success) throw new HttpError(429, 'Слишком много запросов. Повторите через минуту.');
  });
}
