import { z } from 'zod';

export const sampleRequest = 'Имя: Марина Тестова\nEmail: marina@example.com\nТема: Не запускается ноутбук\nСообщение: После обновления ноутбук зависает при включении. Срочно нужна диагностика до пятницы.';

export function analyzeRequest(input: string) {
  const text = input.trim();
  if (text.length < 10 || text.length > 2500) throw new Error('Введите заявку длиной от 10 до 2500 символов.');
  const contact = text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0] ??
    text.match(/(?:\+7|8)[\s()-]*\d{3}[\s()-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/)?.[0] ?? '';
  const name = text.match(/^\s*(?:имя|клиент|контактное лицо)\s*:\s*([^\r\n]+)/im)?.[1]?.trim() ?? '';
  const subject = text.match(/^\s*(?:тема|заголовок)\s*:\s*([^\r\n]+)/im)?.[1]?.trim() ?? '';
  const category = /ноутбук|компьютер|диагностик|ремонт|сини[йе] экран/i.test(text) ? 'Техническая поддержка' :
    /оплат|цен[ау]|смет|счет|счёт/i.test(text) ? 'Оплата и цены' : 'Общий вопрос';
  return {
    name, contact, subject, category,
    priority: /срочн|критич|простой|сегодня/i.test(text) ? 'Высокий' : 'Обычный',
    details: text,
    missing: [!name && 'Имя', !contact && 'Контакт', !subject && 'Тема'].filter(Boolean),
  };
}

export const catalog = [
  { id: 'diagnostics', name: 'Диагностика ноутбука', rubles: 1200 },
  { id: 'setup', name: 'Установка системы', rubles: 2400 },
  { id: 'backup', name: 'Резервное копирование', rubles: 1800 },
] as const;

export type EstimateRow = { id: typeof catalog[number]['id']; quantity: number; price: number };
export const sampleEstimate: EstimateRow[] = [
  { id: 'diagnostics', quantity: 1, price: 1200 },
  { id: 'setup', quantity: 2, price: 2600 },
];

export function calculateEstimate(rows: EstimateRow[], discount: number) {
  if (!rows.length || rows.length > 20 || !Number.isInteger(discount) || discount < 0 || discount > 100) {
    throw new Error('Добавьте от 1 до 20 позиций и укажите целую скидку от 0 до 100%.');
  }
  const lines = rows.map(row => {
    const item = catalog.find(value => value.id === row.id);
    if (!item || !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 100 ||
        !Number.isFinite(row.price) || row.price < 0 || row.price > 1_000_000 ||
        Math.abs(Math.round(row.price * 100) / 100 - row.price) > 1e-8) {
      throw new Error('Количество должно быть от 1 до 100, цена — от 0 до 1 000 000 ₽ с точностью до копейки.');
    }
    const price = Math.round(row.price * 100);
    return { ...row, name: item.name, catalogPrice: item.rubles, difference: (price - item.rubles * 100) / 100, kopecks: price * row.quantity };
  });
  const subtotal = lines.reduce((total, line) => total + line.kopecks, 0);
  const savings = Math.round(subtotal * discount / 100);
  return { lines, subtotal, savings, total: subtotal - savings, discount };
}

export function estimateCsv(result: ReturnType<typeof calculateEstimate>) {
  const money = (kopecks: number) => (kopecks / 100).toFixed(2).replace('.', ',');
  return '\uFEFF' + [
    'Позиция;Количество;Цена, ₽;По каталогу, ₽;Разница, ₽;Сумма, ₽',
    ...result.lines.map(line => [line.name, line.quantity, money(Math.round(line.price * 100)), money(line.catalogPrice * 100), money(Math.round(line.difference * 100)), money(line.kopecks)].join(';')),
    'Подытог;;;;;' + money(result.subtotal),
    'Скидка ' + result.discount + '%;;;;;' + money(result.savings),
    'Итого;;;;;' + money(result.total),
  ].join('\r\n');
}

export const demoRecords = [
  { id: 'demo-100', title: 'Диагностика ноутбука', category: 'support' },
  { id: 'demo-101', title: 'Смета на настройку рабочих мест', category: 'estimate' },
  { id: 'demo-102', title: 'Проверка резервной копии', category: 'support' },
];
export const recordSchema = z.object({
  id: z.string().regex(/^demo-[0-9]{1,6}$/),
  title: z.string().trim().min(3).max(100),
  category: z.enum(['support', 'estimate']),
}).strict();
export const toolsDefinition = {
  search_records: {
    title: 'Поиск записей',
    description: 'Поиск по названию, категории и ID в вымышленном каталоге.',
    input: z.object({ query: z.string().trim().min(1).max(100) }).strict(),
  },
  validate_record: {
    title: 'Проверка записи',
    description: 'Проверка полей записи по схеме учебного каталога.',
    input: z.object({ record: z.unknown() }).strict(),
  },
  preview_import: {
    title: 'Пробная загрузка',
    description: 'Проверка пакета на ошибки и повторы без записи данных.',
    input: z.object({ records: z.array(z.unknown()).min(1).max(20) }).strict(),
  },
};
export type ToolName = keyof typeof toolsDefinition;

export function runTool(name: ToolName, input: unknown): object {
  switch (name) {
    case 'search_records': {
      const { query } = toolsDefinition[name].input.parse(input);
      const normalized = query.toLowerCase();
      return { matches: demoRecords.filter(row => [row.id, row.title, row.category].some(value => value.toLowerCase().includes(normalized))) };
    }
    case 'validate_record': {
      const { record } = toolsDefinition[name].input.parse(input);
      const result = recordSchema.safeParse(record);
      return result.success ? { valid: true, record: result.data } :
        { valid: false, issues: result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) };
    }
    case 'preview_import': {
      const { records } = toolsDefinition[name].input.parse(input);
      const seen = new Set(demoRecords.map(row => row.id));
      const report = records.map((record, index) => {
        const result = recordSchema.safeParse(record);
        if (!result.success) return { row: index + 1, status: 'invalid', fields: result.error.issues.map(issue => issue.path.join('.')) };
        if (seen.has(result.data.id)) return { row: index + 1, status: 'duplicate', id: result.data.id };
        seen.add(result.data.id);
        return { row: index + 1, status: 'ready', id: result.data.id };
      });
      return { dryRun: true, uploaded: 0, ready: report.filter(row => row.status === 'ready').length, report };
    }
  }
}
