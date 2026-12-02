import { useEffect, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { ApiError, branding, createClient, defaultProfile, profileDetails, searchKnowledge, searchNotice, starterQuestions } from '@hireme/core';
import type { ChatResult, ContactLink } from '@hireme/core';
import resume from './assets/resume.pdf';

const contactIcons = {
  telegram: 'paper-plane-outline', phone: 'call-outline', email: 'mail-outline',
  max: 'chatbubble-ellipses-outline', github: 'logo-github',
} as const;

const api = createClient(process.env.EXPO_PUBLIC_API_URL || '');
const website = process.env.EXPO_PUBLIC_SITE_URL || 'https://snuppi163.github.io/HireMe-AI/';
const tabs = ['Профиль', 'Проекты', 'Ассистент', 'Резюме'] as const;
type Tab = typeof tabs[number];
const dark = { bg: '#090e17', panel: '#131e2a', line: '#2b4051', text: '#f1f6fc', muted: '#a8bbce', accent: '#6fe4cc', tint: '#153532' };
const light = { bg: '#f2f6f8', panel: '#fff', line: '#cadbdf', text: '#10202c', muted: '#455e70', accent: '#08685b', tint: '#d7efe9' };

function Portfolio() {
  const system = useColorScheme();
  const [theme, setTheme] = useState<'light' | 'dark' | null>(null);
  const useDark = (theme ?? system) !== 'light';
  const colors = useDark ? dark : light;
  const [tab, setTab] = useState<Tab>('Профиль');
  const [profile, setProfile] = useState(defaultProfile);
  const [turns, setTurns] = useState<{ question: string; result: ChatResult }[]>([]);
  const [question, setQuestion] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const lock = useRef(false);
  const resumeLock = useRef(false);
  const feed = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    let active = true;
    if (api.enabled) void api.getProfile().then(profile => { if (active) setProfile(profile); }).catch(() => {});
    return () => { active = false; };
  }, []);

  function switchTab(next: Tab) {
    setError('');
    setTab(next);
  }

  async function openLink(url: string) {
    setError('');
    try { await Linking.openURL(url); }
    catch { setError('Не удалось открыть ссылку.'); }
  }

  async function shareResume() {
    if (resumeLock.current) return;
    resumeLock.current = true;
    setDownloading(true);
    setError('');
    const file = new File(Paths.cache, 'hireme-resume.pdf');
    try {
      let received = false;
      if (api.enabled) {
        try {
          const response = await fetch(api.resumeUrl, { signal: AbortSignal.timeout(8000) });
          if (response.ok && response.headers.get('content-type')?.includes('application/pdf')) {
            if (!file.exists) file.create();
            file.write(new Uint8Array(await response.arrayBuffer()));
            received = true;
          }
        } catch { /* Use bundled resume. */ }
      }
      if (!received) {
        const asset = await Asset.fromModule(resume).downloadAsync();
        if (!asset.localUri) throw new Error();
        if (file.exists) file.delete();
        new File(asset.localUri).copy(file);
      }
      if (!await isAvailableAsync()) throw new Error();
      await shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Резюме · ' + branding.title });
    } catch {
      setError('Не удалось подготовить PDF на этом устройстве.');
    } finally {
      setDownloading(false);
      resumeLock.current = false;
    }
  }

  async function ask(text: string) {
    const value = text.trim();
    if (value.length < 2 || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    const request = { question: value, history: turns.slice(-4).map(turn => turn.question) };
    try {
      let result;
      try { result = api.enabled ? await api.talk(request) : searchKnowledge(profile, request); }
      catch (error) {
        if (error instanceof ApiError && error.status < 500) throw error;
        result = searchKnowledge(profile, request);
      }
      setTurns(current => [...current.slice(-19), { question: value, result }]);
      setQuestion('');
      requestAnimationFrame(() => feed.current?.scrollToEnd({ animated: true }));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось отправить вопрос.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    header: { paddingHorizontal: 20, paddingVertical: 13, borderBottomWidth: 1, borderColor: colors.line, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    max: { width: '100%', alignSelf: 'center', maxWidth: 760 },
    content: { padding: 20, gap: 14 },
    brand: { flexShrink: 1, color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -.6 },
    title: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -1, lineHeight: 38 },
    heading: { color: colors.text, fontSize: 20, fontWeight: '700' },
    body: { color: colors.muted, fontSize: 15, lineHeight: 23 },
    accent: { color: colors.accent, fontWeight: '800' },
    card: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, padding: 15, gap: 7, borderRadius: 11 },
    tabBar: { flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 6, gap: 2, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    tab: { alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 47, borderRadius: 7, maxWidth: 185 },
    active: { backgroundColor: colors.tint },
    tabText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    action: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 11, minHeight: 44, borderRadius: 8, justifyContent: 'center', backgroundColor: colors.tint },
    actionText: { color: colors.accent, fontWeight: '700', fontSize: 14 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    input: { borderRadius: 8, borderWidth: 1, borderColor: colors.line, color: colors.text, padding: 12, fontSize: 16, minHeight: 46 },
    error: { color: useDark ? '#ffaaa7' : '#a42b27', marginBlock: 5 },
    user: { color: colors.accent, fontWeight: '700', lineHeight: 20 },
    contact: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 7, borderBottomWidth: 1, borderColor: colors.line },
    contactText: { flex: 1 },
  });

  function action(label: string, callback: () => void, disabled = false) {
    return <Pressable key={label} accessibilityRole="button" style={[styles.action, disabled && { opacity: .55 }]} disabled={disabled} onPress={callback}><Text style={styles.actionText}>{label}</Text></Pressable>;
  }
  function contact(link: ContactLink, index: number) {
    return <Pressable key={link.url + index} accessibilityRole="link" style={styles.contact} onPress={() => void openLink(link.url)}>
      <Ionicons name={link.kind ? contactIcons[link.kind] : link.label === 'GitHub' ? 'logo-github' : 'link-outline'} color={colors.accent} size={19} accessible={false} />
      <View style={styles.contactText}><Text style={styles.accent}>{link.label}</Text>{link.text && <Text style={styles.body}>{link.text}</Text>}</View>
    </Pressable>;
  }

  function card(key: string, children: ReactNode) {
    return <View key={key} style={styles.card}>{children}</View>;
  }
  const details = profileDetails(profile);
  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle={useDark ? 'light-content' : 'dark-content'} />
    <View style={[styles.header, styles.max]}><Text style={styles.brand}>{branding.title}</Text>{action(useDark ? 'Светлая тема' : 'Тёмная тема', () => setTheme(useDark ? 'light' : 'dark'))}</View>
    <ScrollView ref={feed} key={tab} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, styles.max]}>
      {tab === 'Профиль' && <>
        <Text style={styles.title}>{profile.name || 'Обо мне'}</Text>
        <Text style={styles.heading}>{profile.headline}</Text>
        <Text style={styles.accent}>{branding.subtitle}</Text>
        {!!details && <Text style={styles.body}>{details}</Text>}
        {profile.about.split(/\n\s*\n/).map((paragraph, index) => <Text style={styles.body} key={index}>{paragraph}</Text>)}
        {profile.workPreference && <Text style={styles.body}>{profile.workPreference}</Text>}
        {profile.skills.length > 0 && <Text style={styles.heading}>Компетенции</Text>}
        {profile.skills.map(item => card(item.title, <><Text style={styles.accent}>{item.title}</Text><Text style={styles.body}>{item.description}</Text></>))}
        {profile.experience.length > 0 && <Text style={styles.heading}>Практический опыт</Text>}
        {profile.experience.map(item => card(item.title, <><Text style={styles.accent}>{item.title}</Text>{item.period && <Text style={styles.body}>{item.period}</Text>}<Text style={styles.body}>{item.description}</Text></>))}
      </>}
      {tab === 'Проекты' && <>
        <Text style={styles.title}>Портфолио</Text>
        {profile.projects.map(project => card(project.id, <>
          <Text style={styles.heading}>{project.title}</Text><Text style={styles.accent}>{project.subtitle}</Text><Text style={styles.body}>{project.description}</Text>
          {project.features.map(feature => <Text key={feature} style={styles.body}>• {feature}</Text>)}
          {project.url && action('Открыть проект', () => void openLink(project.url!))}
        </>))}
      </>}
      {tab === 'Ассистент' && <>
        <Text style={styles.title}>AI-ассистент</Text>
        <Text style={styles.body}>{api.enabled ? 'Задайте вопрос о навыках, проектах или опыте.' : searchNotice}</Text>
        <View style={styles.actions}>{starterQuestions.map(item => action(item, () => void ask(item), busy))}</View>
        {turns.map((turn, index) => card(String(index), <>
          <Text style={styles.user}>{turn.question}</Text>
          <Text style={styles.body}>{turn.result.answer}</Text>
          <Text style={styles.tabText}>{turn.result.mode === 'search' ? searchNotice : 'Подбор фактов Workers AI'}{turn.result.sources.length ? ' · ' + turn.result.sources.join(', ') : ''}</Text>
        </>))}
        {busy && <ActivityIndicator accessibilityLabel="Поиск" color={colors.accent} />}
        <TextInput accessibilityLabel="Ваш вопрос" placeholder="Ваш вопрос" placeholderTextColor={colors.muted} style={styles.input} value={question} onChangeText={setQuestion} maxLength={400} returnKeyType="send" onSubmitEditing={() => void ask(question)} />
        <View style={styles.actions}>
          {action('Задать вопрос', () => void ask(question), busy || question.trim().length < 2)}
          {!!turns.length && action('Очистить диалог', () => { setTurns([]); setError(''); setQuestion(''); }, busy)}
        </View>
      </>}
      {tab === 'Резюме' && <>
        <Text style={styles.title}>Резюме и контакты</Text>
        <Text style={styles.body}>Откройте PDF в подходящем приложении или сохраните через меню Android.</Text>
        {action(downloading ? 'Подготовка PDF…' : 'Открыть или сохранить PDF', () => void shareResume(), downloading)}
        {api.enabled && action('Пригласить на собеседование', () => void openLink(new URL('#contact', website).href))}
        {profile.links.map(contact)}
      </>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </ScrollView>
    <View style={[styles.tabBar, styles.max]}>{tabs.map(item => <Pressable key={item} style={[styles.tab, tab === item && styles.active]} accessibilityRole="tab" accessibilityState={{ selected: tab === item }} onPress={() => switchTab(item)}><Text style={[styles.tabText, tab === item && styles.accent]}>{item}</Text></Pressable>)}</View>
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><Portfolio /></SafeAreaProvider>;
}
