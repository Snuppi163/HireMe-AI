import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowDownToLine, ArrowRight, Braces, Calculator, ClipboardList, FlaskConical, Plus, X } from 'lucide-react';
import { analyzeRequest, calculateEstimate, catalog, estimateCsv, runTool, sampleEstimate, sampleRequest, toolsDefinition } from '@hireme/demos';
import type { EstimateRow, ToolName } from '@hireme/demos';

const descriptions = [
  { title: 'Разбор заявок', description: 'Из текста обращения — в готовую карточку CRM.', icon: ClipboardList },
  { title: 'Расчёт сметы', description: 'Позиции, скидки и сверка с каталогом цен.', icon: Calculator },
  { title: 'MCP-песочница', description: 'Поиск, валидация и пробная загрузка записей.', icon: Braces },
];
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });

function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Crm() {
  const [input, setInput] = useState(sampleRequest);
  const [result, setResult] = useState<ReturnType<typeof analyzeRequest>>();
  const [error, setError] = useState('');
  return <form className="demo-form" onSubmit={event => {
    event.preventDefault();
    try { setResult(analyzeRequest(input)); setError(''); } catch (error) { setResult(undefined); setError((error as Error).message); }
  }}>
    <label>Текст заявки<textarea rows={5} value={input} maxLength={2500} onChange={event => { setInput(event.target.value); setResult(undefined); }} /></label>
    <button className="button primary">Сформировать карточку</button>
    {error && <p role="alert" className="error">{error}</p>}
    {result && <div className="demo-result" aria-live="polite">
      <dl>{[['Имя',result.name],['Контакт',result.contact],['Тема',result.subject],['Категория',result.category],['Приоритет',result.priority]].map(([title, value]) =>
        <div key={title}><dt>{title}</dt><dd>{value || 'Требует уточнения'}</dd></div>)}</dl>
      <button type="button" className="button secondary" onClick={() => download(JSON.stringify(result, null, 2), 'crm-card.json', 'application/json')}><ArrowDownToLine size={15} /> Скачать JSON</button>
    </div>}
  </form>;
}

function Estimate() {
  const [rows, setRows] = useState(sampleEstimate);
  const [discount, setDiscount] = useState(10);
  const [result, setResult] = useState<ReturnType<typeof calculateEstimate>>();
  const [error, setError] = useState('');
  function change(index: number, patch: Partial<EstimateRow>) {
    setRows(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
    setResult(undefined);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    try { setResult(calculateEstimate(rows, discount)); setError(''); } catch (error) { setResult(undefined); setError((error as Error).message); }
  }
  return <form className="demo-form" onSubmit={submit}>
    {rows.map((row, index) => <div className="estimate-row" key={index}>
      <label>Позиция<select value={row.id} onChange={event => { const item = catalog.find(item => item.id === event.target.value)!; change(index, { id: item.id, price: item.rubles }); }}>
        {catalog.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>Количество<input aria-label={'Количество ' + (index + 1)} type="number" min={1} max={100} required value={Number.isNaN(row.quantity) ? '' : row.quantity} onChange={event => change(index, { quantity: event.target.valueAsNumber })} /></label>
      <label>Цена, ₽<input aria-label={'Цена ' + (index + 1)} type="number" step="0.01" min={0} max={1000000} required value={Number.isNaN(row.price) ? '' : row.price} onChange={event => change(index, { price: event.target.valueAsNumber })} /></label>
      <button type="button" className="icon-button" aria-label={'Удалить позицию ' + (index + 1)} onClick={() => { setRows(rows.filter((_, i) => i !== index)); setResult(undefined); }}><X size={16} /></button>
    </div>)}
    <div className="estimate-actions">
      <button type="button" className="button secondary" disabled={rows.length >= 20} onClick={() => { setRows([...rows, { id:'backup', quantity:1, price:1800 }]); setResult(undefined); }}><Plus size={16} /> Добавить позицию</button>
      <label>Скидка, %<input type="number" min={0} max={100} required value={Number.isNaN(discount) ? '' : discount} onChange={event => { setDiscount(event.target.valueAsNumber); setResult(undefined); }} /></label>
    </div>
    <button className="button primary" disabled={!rows.length}>Рассчитать смету</button>
    {error && <p role="alert" className="error">{error}</p>}
    {result && <div className="demo-result" aria-live="polite">
      <p>Подытог {money.format(result.subtotal / 100)} · скидка {money.format(result.savings / 100)}</p>
      <strong>Итого {money.format(result.total / 100)}</strong>
      {result.lines.map((line, index) => line.difference !== 0 && <p key={index}>{line.name}: цена за единицу {line.difference > 0 ? 'выше' : 'ниже'} каталога на {money.format(Math.abs(line.difference))}.</p>)}
      <button type="button" className="button secondary" onClick={() => download(estimateCsv(result), 'estimate.csv', 'text/csv;charset=utf-8')}><ArrowDownToLine size={15} /> Выгрузить CSV</button>
    </div>}
  </form>;
}

const sampleRecord = { id: 'demo-201', title: 'Проверка тестовой записи', category: 'support' };
const samples: Record<ToolName, object> = {
  search_records: { query: 'ноутбук' },
  validate_record: { record: sampleRecord },
  preview_import: { records: [sampleRecord, { ...sampleRecord, id: 'demo-100' }, { id:'invalid' }] },
};
const pretty = (value: unknown) => JSON.stringify(value, null, 2);

function Mcp() {
  const [name, setName] = useState<ToolName>('search_records');
  const [input, setInput] = useState(pretty(samples.search_records));
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  return <form className="demo-form" onSubmit={event => {
    event.preventDefault();
    try { setResult(pretty(runTool(name, JSON.parse(input)))); setError(''); } catch (error) { setResult(''); setError('Проверьте JSON и поля инструмента. ' + (error instanceof SyntaxError ? '' : (error as Error).message)); }
  }}>
    <p>В браузере выполняются те же функции и схемы, которые зарегистрированы на учебном MCP-сервере.</p>
    <label htmlFor="mcp-tool">Инструмент</label><select id="mcp-tool" value={name} onChange={event => { const next = event.target.value as ToolName; setName(next); setInput(pretty(samples[next])); setResult(''); setError(''); }}>
      {(Object.keys(samples) as ToolName[]).map(key => <option key={key} value={key}>{toolsDefinition[key].title} · {key}</option>)}
    </select>
    <label>Параметры (JSON)<textarea className="code" rows={6} maxLength={6000} value={input} onChange={event => { setInput(event.target.value); setResult(''); }} /></label>
    <button className="button primary">Выполнить инструмент</button>
    {error && <pre className="error" role="alert">{error}</pre>}
    {result && <pre className="demo-result code" aria-live="polite">{result}</pre>}
  </form>;
}

export function Demos() {
  const [active, setActive] = useState<number | null>(null);
  return <section id="demos" className="section">
    <span className="eyebrow"><FlaskConical size={16} /> ИНТЕРАКТИВНЫЕ ДЕМОНСТРАЦИИ</span>
    <h2>Проверьте на практике</h2>
    <p className="section-copy">Три учебных проекта на вымышленных данных.</p>
    <div className="demo-grid">{descriptions.map(({ title, description, icon: Icon }, index) =>
      <button className="demo-tile panel" type="button" key={title} aria-expanded={active === index} aria-controls="demo-panel" onClick={() => setActive(active === index ? null : index)}>
        <span className="feature-icon"><Icon size={21} /></span><strong>{title}</strong><span>{description}</span><span className="demo-action">{active === index ? 'Свернуть' : 'Открыть демо'} <ArrowRight size={15} /></span>
      </button>)}</div>
    <div id="demo-panel" hidden={active === null} className="panel demo-panel">
      <h3>{active !== null && descriptions[active].title}</h3>
      {active === 0 && <Crm />}{active === 1 && <Estimate />}{active === 2 && <Mcp />}
    </div>
  </section>;
}
