import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowRight, ArrowUpRight, Bot, BriefcaseBusiness, CodeXml, Fish, Github, Layers3, Link, Mail, MapPin, Menu, MessageCircle, Moon, Phone, Radio, Send, Sparkles, Sun, Wrench, X } from 'lucide-react';
import { branding, defaultProfile, profileDetails } from '@hireme/core';
import type { ContactLink, Profile } from '@hireme/core';
import { api, bundledResume } from './api';
import { Assistant } from './assistant';
import { Demos } from './demos';

const nav = [['about', 'Обо мне'], ['projects', 'Проекты'], ['demos', 'Демонстрации'], ['assistant', 'AI-ассистент'], ['contact', 'Контакты']];
const contactIcons = { telegram: Send, phone: Phone, email: Mail, max: MessageCircle, github: Github };
const brandAccent = branding.title.lastIndexOf(' ');
const lake = import.meta.env.BASE_URL + 'media/alpine-lake.webp';

function Brand() {
  return <a className="brand" href="#home" aria-label={branding.title + ' — главная'}><img width={35} height={35} src={import.meta.env.BASE_URL + 'icon.svg'} alt="" /><span>{branding.title}</span></a>;
}

function Header() {
  const [theme, setTheme] = useState(() => localStorage.getItem('hireme-theme') === 'light' ? 'light' : 'dark');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('hireme-theme', theme);
  }, [theme]);
  return <header className="site-header"><div className="container nav-inner">
    <Brand />
    <nav id="main-nav" aria-label="Основная навигация" className={open ? 'nav-links open' : 'nav-links'}>{nav.map(([id, label]) => <a key={id} className={id === 'contact' ? 'mobile-nav-contact' : undefined} href={'#' + id} onClick={() => setOpen(false)}>{label}</a>)}</nav>
    <div className="nav-actions">
      <button className="icon-button theme-toggle" type="button" title="Переключить тему" aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
      <a className="button small header-cta" href="#contact">Связаться <ArrowUpRight size={15} /></a>
      <button type="button" className="icon-button menu-toggle" aria-label={open ? 'Закрыть меню' : 'Открыть меню'} aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
    </div>
  </div></header>;
}

function FishVisual({ project }: { project: Profile['projects'][number] }) {
  return <div className="hero-visual" style={{ backgroundImage: 'url(' + lake + ')' }}>
    <div className="visual-grid" aria-hidden="true" />
    <div className="visual-meta" aria-hidden="true"><span><span className="status-dot" /> ПРОЕКТ ПОРТФОЛИО</span><span>КОНЦЕПТ ИНТЕРФЕЙСА</span></div>
    <div className="phone phone-back" aria-hidden="true">
      <div className="phone-cam" /><div className="map-grid"><span className="map-water" /><MapPin className="pin-one" size={27} fill="#4dd9bb" /><MapPin className="pin-two" size={20} fill="#4dd9bb" /></div>
      <div className="phone-bottom"><MapPin size={13} /><span>Карта водоёмов</span></div>
    </div>
    <div className="phone phone-front" aria-hidden="true">
      <div className="phone-cam" />
      <div className="phone-top"><Fish size={12} /> FishAI</div>
      <div className="phone-photo" style={{ backgroundImage: 'url(' + lake + ')' }}><span>ВАШ ГИД ПО РЫБАЛКЕ</span><strong>Пора<br />на воду.</strong></div>
      <div className="phone-content"><span>Сегодня на водоёме</span><div><Sun size={16} /><strong>18°</strong><small>Переменная<br />облачность</small></div><span className="phone-bar" /><span className="phone-bar short" /></div>
      <div className="phone-bottom"><Fish size={13} /><MapPin size={13} /><Layers3 size={13} /></div>
    </div>
    <a className="visual-caption" href="#projects"><div><strong>{project.title}</strong><span>{project.subtitle}</span></div><span className="visual-arrow"><ArrowUpRight size={20} /></span></a>
  </div>;
}

function Hero({ profile }: { profile: Profile }) {
  const featured = profile.projects.find(project => project.id === 'fishai');
  return <section id="home" className={featured ? 'hero' : 'hero hero-single'}>
    <div className="hero-copy">
      <span className="eyebrow hero-eyebrow"><span className="status-dot" /> ПЕРСОНАЛЬНОЕ ПОРТФОЛИО</span>
      <h1>{branding.title.slice(0, brandAccent)} <em>{branding.title.slice(brandAccent + 1)}</em></h1>
      <p className="hero-tagline">{branding.subtitle}</p>
      {profile.name && <p className="hero-name">{profile.name}</p>}
      <p className="hero-role">{profile.headline}</p>
      <p className="hero-welcome">«{profile.welcome}»</p>
      <div className="hero-actions"><a className="button primary" href="#projects">Смотреть проекты <ArrowDown size={17} /></a><ResumeLink /></div>
    </div>
    {featured && <FishVisual project={featured} />}
  </section>;
}

function ResumeLink() {
  const [pending, setPending] = useState(false);
  async function downloadCurrent(event: FormEvent<HTMLAnchorElement>) {
    if (!api.enabled) return;
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch(api.resumeUrl, { signal: AbortSignal.timeout(8000) });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'hireme-resume.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      const link = document.createElement('a');
      link.href = bundledResume;
      link.download = 'hireme-resume.pdf';
      link.click();
    } finally {
      setPending(false);
    }
  }
  return <a className="button secondary" onClick={downloadCurrent} href={bundledResume} download="hireme-resume.pdf"><ArrowDownToLine size={17} /> {pending ? 'Загрузка…' : 'Резюме PDF'}</a>;
}

function About({ profile }: { profile: Profile }) {
  const icons = [Sparkles, CodeXml, Wrench];
  const details = profileDetails(profile);
  return <>
    <section id="about" className="section two-column about">
      <div className="section-intro">
        <span className="eyebrow"><Radio size={15} /> ОБО МНЕ</span>
        <h2>{profile.name || 'От идеи к рабочему решению'}</h2>
        {details && <p className="about-details">{details}</p>}
      </div>
      <div>
        <div className="about-copy">
          {profile.about.split(/\n\s*\n/).map((paragraph, index) => <p className={index === 0 ? 'about-lead' : undefined} key={index}>{paragraph}</p>)}
          {profile.workPreference && <p className="about-preference">{profile.workPreference}</p>}
        </div>
        {profile.experience.length > 0 && <div className="experience">
        <h3><BriefcaseBusiness size={17} /> Практический опыт</h3>
        {profile.experience.map(item => <article key={item.title}><strong>{item.title}</strong>{item.period && <small>{item.period}</small>}<p>{item.description}</p></article>)}
      </div>}</div>
    </section>
    {profile.skills.length > 0 && <section id="skills" className="section skills">
      <span className="eyebrow">КОМПЕТЕНЦИИ</span><h2>С чем я работаю</h2>
      <div className="skill-grid">{profile.skills.map((skill, index) => {
        const Icon = icons[index % icons.length];
        return <article key={skill.title}><span className="feature-icon"><Icon size={21} /></span><h3>{skill.title}</h3><p>{skill.description}</p><ul className="tags">{skill.tags.map(tag => <li key={tag}>{tag}</li>)}</ul></article>;
      })}</div>
    </section>}
  </>;
}

function Projects({ profile }: { profile: Profile }) {
  return <section id="projects" className="section">
    <span className="eyebrow"><Layers3 size={15} /> ПОРТФОЛИО</span><h2>Избранные проекты</h2>
    <div className="project-list">{profile.projects.map(project => <article className="project panel" key={project.id}>
      {project.id === 'fishai' ? <div className="project-cover" style={{ backgroundImage: 'url(' + lake + ')' }}><span><Fish size={21} /> FishAI</span></div> :
        <div className="project-cover abstract"><CodeXml size={64} strokeWidth={1} /></div>}
      <div className="project-body"><h3>{project.title}</h3><p className="project-subtitle">{project.subtitle}</p><p>{project.description}</p>
        <ul className="tags">{project.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
        {project.features.length > 0 && <details><summary>Возможности проекта</summary><ul>{project.features.map(value => <li key={value}>{value}</li>)}</ul></details>}
        {project.url && <a className="text-link" href={project.url} target="_blank" rel="noreferrer">Открыть проект <ArrowUpRight size={15} /></a>}
      </div>
    </article>)}</div>
  </section>;
}

function ContactItem({ link }: { link: ContactLink }) {
  const Icon = link.kind ? contactIcons[link.kind] : link.label === 'GitHub' ? Github : Link;
  const external = link.kind !== 'phone' && link.kind !== 'email';
  return <li>
    <a className="contact-link" href={link.url} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
      <span className="feature-icon" aria-hidden="true"><Icon size={17} /></span>
      <span><strong>{link.label}</strong>{link.text && <small>{link.text}</small>}</span>
      {external && <ArrowUpRight size={15} aria-hidden="true" />}
    </a>
  </li>;
}

function Contact({ profile }: { profile: Profile }) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [requestId, setRequestId] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'pending' || !accepted) return;
    const values = new FormData(event.currentTarget);
    const id = requestId || crypto.randomUUID();
    setRequestId(id);
    setStatus('pending');
    try {
      await api.invite({
        requestId: id, name: String(values.get('name')), company: String(values.get('company')),
        contact: String(values.get('contact')), message: String(values.get('message')),
        website: String(values.get('website')), consent: true,
      });
      setStatus('sent');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось отправить приглашение.');
      setStatus('error');
    }
  }
  return <section id="contact" className="section two-column contact">
    <div className="section-intro"><span className="eyebrow">КОНТАКТЫ</span><h2>Пригласите меня на собеседование</h2>
      <p>Расскажите о роли или задаче и оставьте способ связи.</p>
      {profile.links.length > 0 && <ul className="contact-links" aria-label="Способы связи">{profile.links.map((link, index) => <ContactItem key={link.url + index} link={link} />)}</ul>}
      <ResumeLink />
    </div>
    {!api.enabled ? <div className="panel contact-state"><strong>Форма приглашения подключается отдельно</strong><p>Когда сервер будет подключён, здесь можно будет отправить приглашение.</p></div> :
      status === 'sent' ? <div className="panel contact-state" role="status"><strong>Приглашение отправлено</strong><p>Спасибо! Для ответа будет использован указанный вами контакт.</p><button type="button" className="button secondary" onClick={() => { setStatus('idle'); setRequestId(''); setAccepted(false); }}>Отправить ещё одно</button></div> :
        <form className="panel contact-form" onSubmit={submit}>
          <div className="form-row"><label>Ваше имя<input name="name" autoComplete="name" required minLength={2} maxLength={80} /></label><label>Компания <small>(необязательно)</small><input name="company" autoComplete="organization" maxLength={120} /></label></div>
          <label>Контакт для ответа<input name="contact" placeholder="Email, Telegram или телефон" required minLength={3} maxLength={120} /></label>
          <label>О роли или задаче<textarea name="message" rows={4} required minLength={10} maxLength={1200} /></label>
          <div hidden aria-hidden="true"><label>Сайт<input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label></div>
          <label className="checkbox"><input type="checkbox" required checked={accepted} onChange={event => setAccepted(event.target.checked)} /> Согласен на обработку введённых данных для ответа на приглашение. Срок хранения — 90 дней.</label>
          <button className="button primary" type="submit" disabled={status === 'pending'}>{status === 'pending' ? 'Отправляю…' : 'Отправить приглашение'} <ArrowRight size={17} /></button>
          {status === 'error' && <p className="error" role="alert">{message}</p>}
        </form>}
  </section>;
}

export function App() {
  const [profile, setProfile] = useState(defaultProfile);
  useEffect(() => {
    let active = true;
    if (api.enabled) void api.getProfile().then(profile => { if (active) setProfile(profile); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return <>
    <a href="#home" className="skip-link">Перейти к содержимому</a>
    <Header />
    <main className="container">
      <Hero profile={profile} />
      <div className="assistant-strip panel">
        <span className="feature-icon"><Bot size={24} /></span><div><strong>Познакомьтесь через AI-ассистента</strong><p>Спросите о проектах, навыках или опыте работы.</p></div>
        <a className="button secondary" href="#assistant">Задать вопрос <ArrowRight size={16} /></a>
      </div>
      <About profile={profile} />
      {profile.projects.length > 0 && <Projects profile={profile} />}
      <Demos />
      <Assistant profile={profile} />
      <Contact profile={profile} />
    </main>
    <footer><div className="container footer-inner"><Brand /><a href="#home">Наверх ↑</a></div></footer>
  </>;
}
