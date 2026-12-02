import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUp, Bot, RotateCcw, Sparkles } from 'lucide-react';
import { ApiError, searchKnowledge, searchNotice, starterQuestions } from '@hireme/core';
import type { ChatResult, Profile } from '@hireme/core';
import { api } from './api';

type Turn = { question: string; result: ChatResult };
export function Assistant({ profile }: { profile: Profile }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const feed = useRef<HTMLDivElement>(null);

  async function ask(value: string) {
    if (value.trim().length < 2 || lock.current) return;
    lock.current = true;
    setError('');
    setPending(true);
    const request = { question: value.trim(), history: turns.slice(-4).map(turn => turn.question) };
    try {
      let result;
      try {
        result = api.enabled ? await api.talk(request) : searchKnowledge(profile, request);
      } catch (error) {
        if (error instanceof ApiError && error.status < 500) throw error;
        result = searchKnowledge(profile, request);
      }
      setTurns(current => [...current.slice(-19), { question: request.question, result }]);
      setQuestion('');
      requestAnimationFrame(() => feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: 'smooth' }));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось отправить вопрос.');
    } finally {
      setPending(false);
      lock.current = false;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(question);
  }

  return <section id="assistant" className="section two-column">
    <div className="section-intro">
      <span className="eyebrow"><Sparkles size={15} /> AI-АССИСТЕНТ</span>
      <h2>Спросите о моей работе</h2>
      <p>Задайте вопрос о проектах, навыках или практическом опыте. Ассистент отвечает по открытому профессиональному профилю.</p>
    </div>
    <div className="chat panel">
      <div className="chat-head"><span className="feature-icon"><Bot size={21} /></span><div><strong>Ассистент HireMe AI</strong><small>{api.enabled ? 'Профессиональная база знаний' : searchNotice}</small></div>
        <button type="button" className="icon-button" aria-label="Очистить диалог" title="Очистить диалог" disabled={pending || turns.length === 0} onClick={() => { setTurns([]); setError(''); setQuestion(''); }}><RotateCcw size={17} /></button>
      </div>
      <div className="chat-feed" ref={feed} role="log" aria-live="polite">
        {!turns.length && <p className="bubble">Здравствуйте! Что вам рассказать о проектах или навыках автора?</p>}
        {turns.map((turn, index) => <div className="chat-turn" key={index}>
          <p className="bubble user-bubble">{turn.question}</p>
          <div className="bubble"><small>{turn.result.mode === 'search' ? searchNotice : 'Подбор фактов Workers AI'}</small><p>{turn.result.answer}</p>
            {turn.result.sources.length > 0 && <small>Источники · {turn.result.sources.join(', ')}</small>}
          </div>
        </div>)}
        {pending && <p className="bubble">Ищу по профилю…</p>}
      </div>
      <div className="suggestions">{starterQuestions.map(value => <button type="button" key={value} onClick={() => void ask(value)} disabled={pending}>{value}</button>)}</div>
      <form className="chat-form" onSubmit={submit}>
        <input aria-label="Ваш вопрос" value={question} onChange={event => setQuestion(event.target.value)} placeholder="Ваш вопрос" maxLength={400} />
        <button className="button primary square" type="submit" aria-label="Отправить вопрос" disabled={pending || question.trim().length < 2}><ArrowUp size={19} /></button>
      </form>
      {error && <p role="alert" className="feedback error">{error}</p>}
    </div>
  </section>;
}
