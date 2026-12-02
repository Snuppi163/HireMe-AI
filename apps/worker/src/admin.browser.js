import { contactKinds, createClient, defaultProfile, profileSchema } from '@hireme/core';
import { createResume } from './pdf';

const api = createClient(location.origin);

const find = id => document.getElementById(id);
const login = find('login');
const desk = find('desk');
const form = find('profile');
const status = find('status');
const more = find('more');
const invitations = find('invitations');
let token = '';
let next;
let operation = 0;

function node(tag, text) {
  const value = document.createElement(tag);
  if (text) value.textContent = text;
  return value;
}

function button(text, callback) {
  const element = node('button', text);
  element.type = 'button';
  element.className = 'quiet';
  element.addEventListener('click', callback);
  return element;
}

const title = ['title', 'Название'];
const description = ['description', 'Описание', 'textarea'];
const contactLabels = { telegram: 'Telegram', phone: 'Телефон', email: 'Email', max: 'MAX', github: 'GitHub' };
const groups = [
  ['skills', 'Компетенции', [title, description, ['tags', 'Теги, по одному на строку', 'list']]],
  ['experience', 'Практический опыт', [title, description, ['period', 'Период (необязательно)', 'optional']]],
  ['projects', 'Проекты', [['id','ID (латиница, цифры и дефис)'], title, ['subtitle','Подзаголовок'], description, ['tags','Теги, по одному на строку','list'], ['features','Возможности, по одной на строку','list'], ['url','Ссылка (необязательно)','url-optional']]],
  ['links', 'Контакты и ссылки', [['kind','Тип контакта','contact-kind'], ['label','Подпись'], ['text','Текст ссылки (необязательно)','optional'], ['url','Адрес','url']]],
];

function field([key, label, kind], value, parent) {
  const wrapper = node('label', label);
  const input = node(kind === 'contact-kind' ? 'select' : ['list', 'textarea', 'textarea-optional'].includes(kind) ? 'textarea' : 'input');
  if (kind === 'contact-kind') {
    input.append(new Option('Обычная ссылка', ''));
    contactKinds.forEach(type => input.append(new Option(contactLabels[type], type)));
  }
  if (kind?.startsWith('url')) input.type = 'url';
  if (kind === 'number-optional') {
    input.type = 'number';
    input.min = '0';
    input.max = '130';
  }
  input.required = !kind?.includes('optional') && kind !== 'list' && kind !== 'contact-kind';
  input.value = Array.isArray(value) ? value.join('\n') : value ?? '';
  wrapper.append(input);
  parent.append(wrapper);
  return () => {
    const text = input.value.trim();
    const result = kind === 'list' ? text.split('\n').map(row => row.trim()).filter(Boolean) :
      kind === 'number-optional' && text ? Number(text) : text || undefined;
    return [key, result];
  };
}

function renderProfile(profile) {
  const target = find('fields');
  target.replaceChildren();
  const scalars = [
    ['name','Имя (необязательно)','optional'], ['age','Возраст (необязательно)','number-optional'],
    ['location','Регион (необязательно)','optional'], ['headline','Специализация'],
    ['welcome','Приветствие','textarea'], ['about','Обо мне','textarea'],
    ['workPreference','Формат работы (необязательно)','textarea-optional'],
  ]
    .map(config => field(config, profile[config[0]], target));
  const arrays = groups.map(([key, label, fields]) => {
    const container = node('fieldset');
    container.append(node('legend', label));
    const rows = new Map();
    const list = node('div');
    function add(value = {}) {
      if (rows.size >= 12) return;
      const row = node('fieldset');
      const read = fields.map(config => field(config, value[config[0]], row));
      rows.set(row, () => Object.fromEntries(read.map(reader => reader())));
      row.append(button('Удалить запись', () => { rows.delete(row); row.remove(); }));
      list.append(row);
    }
    profile[key].forEach(add);
    container.append(list, button('Добавить запись', () => add()));
    target.append(container);
    return () => [key, [...rows.values()].map(read => read())];
  });
  return () => Object.fromEntries([...scalars, ...arrays].map(read => read()));
}

function showInvitations({ items, next: cursor }, append = false) {
  if (!append) invitations.replaceChildren();
  for (const item of items) {
    const card = node('article');
    card.append(node('strong', [item.name, item.company].filter(Boolean).join(' · ')),
      node('p', item.contact), node('p', item.message),
      node('small', new Date(item.createdAt).toLocaleString('ru-RU')));
    invitations.append(card);
  }
  if (!append && items.length === 0) invitations.append(node('p', 'Приглашений пока нет.'));
  next = cursor;
  more.hidden = !cursor;
}
let readProfile;
login.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = login.querySelector('button');
  submit.disabled = true;
  token = find('token').value.trim();
  status.textContent = 'Выполняется вход…';
  try {
    const data = await api.invitations(token);
    const profile = await api.getProfile();
    readProfile = renderProfile(profile);
    showInvitations(data);
    desk.hidden = false;
    login.hidden = true;
    status.textContent = '';
  } catch (error) {
    token = '';
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
    find('token').value = '';
  }
});

find('use-default-profile').addEventListener('click', () => {
  const { name, age, location, about, workPreference, links } = defaultProfile;
  readProfile = renderProfile({ ...readProfile(), name, age, location, about, workPreference, links });
  status.textContent = 'Био и контакты подставлены. Проверьте их и сохраните профиль.';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const current = operation;
  const submit = event.submitter;
  submit.disabled = true;
  status.textContent = 'Сохраняю профиль…';
  try {
    const checked = profileSchema.safeParse(readProfile());
    if (!checked.success) {
      const issue = checked.error.issues[0];
      throw new Error(issue.path.join('.') + ' — ' + issue.message);
    }
    const draft = checked.data;
    const bytes = await createResume(draft);
    let content = '';
    for (const byte of bytes) content += String.fromCharCode(byte);
    const profile = await api.saveProfile(draft, btoa(content), token);
    if (current === operation) {
      readProfile = renderProfile(profile);
      status.textContent = 'Профиль сохранён.';
    }
  } catch (error) {
    if (current === operation) status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});
more.addEventListener('click', async () => {
  const current = operation;
  more.disabled = true;
  try {
    const data = await api.invitations(token, next);
    if (current === operation) showInvitations(data, true);
  } catch (error) {
    if (current === operation) status.textContent = error.message;
  } finally {
    more.disabled = false;
  }
});
find('logout').addEventListener('click', () => {
  operation++;
  token = '';
  desk.hidden = true;
  login.hidden = false;
  invitations.replaceChildren();
  find('fields').replaceChildren();
  status.textContent = '';
});
