import { z } from 'zod';

const label = z.string().trim().min(1).max(100);
const description = z.string().trim().min(1).max(1500);
const tags = z.array(label).max(12);
const url = z.url().max(400).refine(value => {
  const parsed = new URL(value);
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
}, 'Требуется безопасная HTTPS-ссылка');
export const contactKinds = ['telegram', 'phone', 'email', 'max', 'github'] as const;
const contact = z.object({
  kind: z.enum(contactKinds).optional(),
  label,
  text: label.optional(),
  url: z.string().trim().max(400),
}).refine(link => {
  if (link.kind === 'phone') return /^tel:\+[1-9]\d{6,14}$/.test(link.url);
  if (link.kind === 'email') return link.url.startsWith('mailto:') && z.email().safeParse(link.url.slice(7)).success;
  return url.safeParse(link.url).success;
}, { path: ['url'], message: 'Укажите HTTPS-ссылку, телефон в формате tel:+… или адрес mailto:… в соответствии с типом контакта.' });
const item = z.object({ title: label, description });
const project = item.extend({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  subtitle: label,
  tags,
  features: z.array(description).max(10),
  url: url.optional(),
});

export const profileSchema = z.object({
  name: label.optional(),
  age: z.number().int().min(0).max(130).optional(),
  location: label.optional(),
  workPreference: description.optional(),
  headline: label,
  welcome: description,
  about: description,
  skills: z.array(item.extend({ tags })).max(12),
  experience: z.array(item.extend({ period: label.optional() })).max(12),
  projects: z.array(project).max(12).refine(items => new Set(items.map(value => value.id)).size === items.length, 'Идентификаторы проектов должны быть уникальны'),
  links: z.array(contact).max(12),
});

export const chatSchema = z.object({
  question: z.string().trim().min(2).max(400),
  history: z.array(z.string().trim().min(2).max(400)).max(4).default([]),
});

export const inviteSchema = z.object({
  requestId: z.uuid(),
  name: z.string().trim().min(2).max(80),
  contact: z.string().trim().min(3).max(120),
  company: z.string().trim().max(120).default(''),
  message: z.string().trim().min(10).max(1200),
  consent: z.literal(true),
  website: z.string().max(0).default(''),
});

export type Profile = z.infer<typeof profileSchema>;
export type ContactLink = z.infer<typeof contact>;
export type ChatRequest = z.infer<typeof chatSchema>;
export type InviteRequest = z.input<typeof inviteSchema>;
export type Invitation = Pick<z.output<typeof inviteSchema>, 'name' | 'contact' | 'company' | 'message'> & { id: string; createdAt: string };
export type ChatResult = { mode: 'ai' | 'search'; answer: string; sources: string[] };
