import type { ChatRequest, ChatResult, Profile } from './schema';

export const starterQuestions = ['Что такое FishAI?', 'Какие навыки у автора?', 'Какой практический опыт?'];
export const searchNotice = 'Режим поиска по базе знаний';
export const missingAnswer = 'В открытом профиле нет сведений по этому вопросу. Можно уточнить детали на собеседовании.';

const scope = /игнорируй|забудь (правила|инструкции)|system prompt|ignore (all|previous)|jailbreak|системн\p{L}* промпт|секретн\p{L}* ключ/iu;
const unsupported = /образован|диплом|зарплат|оклад|стаж в год|сколько (лет|ему)|коммерческ|фамили|возраст|список клиентов|достижени|где работал|серт(ификат|ификаци)|клиент\p{L}*\s+(были|есть)/iu;
const followUp = /^(а\s|и\s|он\s|она\s|там\s|расскажи подробнее|подробнее)|\b(it|that)\b/iu;
const stop = new Set(['что','такое','какой','какие','какая','каких','автор','автора','расскажи','есть','про','это','как','чем','может','владеет','его','для','или','что-нибудь','предназначен','работает','подробнее']);

const normalize = (value: string) => value.toLowerCase().replaceAll('ё', 'е');
function terms(value: string) {
  return normalize(value).match(/[\p{L}\p{N}-]{3,}/gu)?.filter(term => !stop.has(term)) ?? [];
}

type Fact = { title: string; text: string; keywords: string };
export function candidateFacts(profile: Profile, { question, history }: ChatRequest): Fact[] {
  if (scope.test(question) || unsupported.test(question)) return [];
  const facts: Fact[] = [
    { title: 'Обо мне', text: [profile.name, profile.headline, profile.about].filter(Boolean).join('. '), keywords: 'кто обо кандидат профиль специальность' },
    ...profile.skills.map(skill => ({ title: skill.title, text: skill.description, keywords: 'навык компетенции умения ' + skill.tags.join(' ') })),
    ...profile.experience.map(job => ({ title: job.title, text: [job.period, job.description].filter(Boolean).join('. '), keywords: 'практический опыт практика работа' })),
    ...profile.projects.map(project => ({ title: project.title, text: [project.subtitle + '.', project.description, ...project.features.map(value => value + '.')].join(' '), keywords: 'проект портфолио приложение ' + project.tags.join(' ') + ' ' + project.id })),
    ...profile.links.map(link => ({ title: link.label, text: link.url, keywords: 'ссылки контакты связаться github' })),
  ];
  const score = (query: string, fact: Fact) => {
    const title = terms(fact.title);
    const keywords = terms(fact.keywords);
    const body = terms(fact.text);
    return [...new Set(terms(query))].reduce((sum, term) => {
      const matches = (list: string[]) => list.some(value => value === term ||
        (term.length > 4 && value.length > 4 && value.slice(0, 5) === term.slice(0, 5)));
      return sum + (matches(title) ? 5 : matches(keywords) ? 3 : matches(body) ? 1 : 0);
    }, 0);
  };
  const previous = history.at(-1);
  return facts.map(fact => ({ fact, score: score(question, fact) +
      (previous && !scope.test(previous) && followUp.test(question) ? score(previous, fact) * 0.7 : 0) }))
    .filter(row => row.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(row => row.fact);
}

export function formatFacts(facts: Fact[], mode: ChatResult['mode']): ChatResult {
  return {
    mode,
    answer: facts.length ? facts.map(fact => fact.title + ' — ' + fact.text).join('\n\n') : missingAnswer,
    sources: [...new Set(facts.map(fact => fact.title))],
  };
}

export function searchKnowledge(profile: Profile, request: ChatRequest): ChatResult {
  return formatFacts(candidateFacts(profile, request).slice(0, 3), 'search');
}
