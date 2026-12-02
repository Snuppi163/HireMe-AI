export interface Env {
  DB: D1Database;
  AI?: { run(model: string, input: { messages: { role: string; content: string }[]; max_tokens: number; temperature: number }): Promise<unknown> };
  PUBLIC_LIMIT: RateLimit;
  ADMIN_LIMIT: RateLimit;
  SITE_URL: string;
  DEV_ORIGIN?: string;
  AI_ENABLED?: string;
  ADMIN_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_ADMIN_CHAT?: string;
}
