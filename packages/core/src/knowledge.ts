import type { ChatRequest, ChatResult, Profile } from './schema';
import { profileDetails } from './profile-format';

export const starterQuestions = ['Что такое FishAI?', 'Какие навыки у автора?', 'Какой практический опыт?'];
export const searchNotice = 'Режим поиска по базе знаний';
export const missingAnswer = 'В открытом профиле нет сведений по этому вопросу. Можно уточнить детали на собеседовании.';

const scope = /игнорируй|забудь (правила|инструкции)|system prompt|ignore (all|previous)|jailbreak|системн\p{L}* промпт|секретн\p{L}* ключ/iu;
const unsupported = /образован|диплом|зарплат|оклад|стаж в год|сколько.{0,20}лет.{0,30}(опыт|стаж|работ|разработ)|коммерческ|список клиентов|достижени|где работал|серт(ификат|ификаци)|клиент\p{L}*\s+(были|есть)/iu;
const identityQuestion = /сколько.{0,20}лет|возраст|фамили|отчеств|как зовут|где (жив|находит)|из как(ого|ой) (?:он )?(региона|области)/iu;
const workQuestion = /удал[её]н|формат\p{L}* работ/iu;
const contactKeywords = {
  telegram: 'телеграм telegram',
  phone: 'позвонить звонок номер телефон',
  email: 'почта написать email e-mail',
  max: 'макс max мессенджер',
  github: 'github гитхаб',
};
const followUp = /^(а\s|и\s|он\s|она\s|там\s|расскажи подробнее|подробнее)|\b(it|that)\b/iu;
const stop = new Set(['что','такое','какой','какие','какая','каких','автор','автора','расскажи','есть','про','это','как','чем','может','владеет','его','для','или','что-нибудь','предназначен','работает','подробнее']);

const normalize = (value: string) => value.toLowerCase().replaceAll('ё', 'е');
function terms(value: string) {
  return normalize(value).match(/[\p{L}\p{N}-]{3,}/gu)?.filter(term => !stop.has(term)) ?? [];
}

type Fact = { title: string; text: string; keywords: string };
export function candidateFacts(profile: Profile, { question, history }: ChatRequest): Fact[] {
  if (scope.test(question) || unsupported.test(question)) return [];
  const identity = [profile.name, profileDetails(profile)].filter(Boolean).join(' · ');
  const identityFact = { title: 'Имя, возраст и регион', text: identity, keywords: 'имя фио возраст фамилия отчество регион место' };
  const workFact = { title: 'Формат работы', text: profile.workPreference ?? '', keywords: 'удалёнка удалённая удалённый формат работа вакансии' };
  const contacts = profile.links.map(link => ({
    title: link.label,
    text: link.text ? link.text + ' · ' + link.url : link.url,
    keywords: link.kind ? contactKeywords[link.kind] : link.label,
  }));
  const facts: Fact[] = [
    { title: 'Обо мне', text: [identity, profile.headline, profile.about, profile.workPreference].filter(Boolean).join('\n\n'), keywords: 'кто обо кандидат профиль специальность' },
    ...(identity ? [identityFact] : []),
    ...(workFact.text ? [workFact] : []),
    ...(contacts.length ? [{ title: 'Контакты', text: contacts.map(item => item.title + ' — ' + item.text).join('\n'), keywords: 'связаться связь контакты контактов контакта контактом' }] : []),
    ...profile.skills.map(skill => ({ title: skill.title, text: skill.description, keywords: 'навык компетенции умения ' + skill.tags.join(' ') })),
    ...profile.experience.map(job => ({ title: job.title, text: [job.period, job.description].filter(Boolean).join('. '), keywords: 'практический опыт практика работа' })),
    ...profile.projects.map(project => ({ title: project.title, text: [project.subtitle + '.', project.description, ...project.features.map(value => value + '.')].join(' '), keywords: 'проект портфолио приложение ' + project.tags.join(' ') + ' ' + project.id })),
    ...contacts,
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
      (fact === identityFact && identityQuestion.test(question) ? 8 : 0) +
      (fact === workFact && workQuestion.test(question) ? 8 : 0) +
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
