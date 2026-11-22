// 📈 Progress panel (P): the week in numbers, the weekly Molly streak, goals — for the player and, optionally, a linked parent.
// English for the child; parents can switch the panel to Russian.
import { useState } from 'preact/hooks';
import { STREAK_BADGES, WEEK_TASKS, badgeOf, type ProgressView } from '../../../shared/progress';
import { TOPIC_BY_ID } from '../../../shared/learning/topics';
import { ui, useUI } from './store';

const T = {
  en: { title: 'PROGRESS', me: '📈 Me', kids: '👨‍👧 My kids', week: 'This week', min: 'minutes played', tasks: 'Lab answers right', per10: 'per 10 min of play', stars: 'Molly Stars earned', gear: 'coins spent on gear', toy: 'Toy Moon stars', tunes: 'tunings', calls: 'Molly calls solved', neuro: 'Neuro Lab experiments',
    streak: '🗓️ Molly Weeks', streakText: (n: number) => `${n} week${n === 1 ? '' : 's'} in a row`, weekBar: (c: number) => `${Math.min(c, WEEK_TASKS)}/${WEEK_TASKS} right answers this week keep the streak`, freezes: (n: number) => `🧊 ${n} freeze${n === 1 ? '' : 's'} (skip a week safely)`,
    goal: '🎯 Goal for this week', noGoal: 'No goal yet.', set: 'SET GOAL', goalTasks: 'right Lab answers', reward: 'reward (e.g. pizza night)', done: 'DONE! 🎉', by: 'set by',
    mastery: '🎓 Mastery', mistakes: '🔁 Practise again', none: 'nothing — great!', parent: '👨‍👧 My parent (may see this page and set goals)', link: 'LINK', unlink: 'remove', parentPh: "parent's callsign",
    low: '⚠️ Less than 1 Lab answer per 10 minutes — try a Molly call, tuning or the Molly Institute!', noKids: 'No kids linked yet. A child links you in their Progress panel (P) with your callsign.' },
  ru: { title: 'ПРОГРЕСС', me: '📈 Я', kids: '👨‍👧 Мои дети', week: 'Эта неделя', min: 'минут в игре', tasks: 'верных ответов в Лаборатории', per10: 'на 10 минут игры', stars: 'заработано Molly Stars', gear: 'монет на снаряжение', toy: 'звёзд на Toy Moon', tunes: 'настроек', calls: 'вызовов Molly решено', neuro: 'опытов в Neuro Lab',
    streak: '🗓️ Недели Molly', streakText: (n: number) => `${n} нед. подряд`, weekBar: (c: number) => `${Math.min(c, WEEK_TASKS)}/${WEEK_TASKS} верных ответов за неделю сохраняют серию`, freezes: (n: number) => `🧊 заморозок: ${n} (можно пропустить неделю)`,
    goal: '🎯 Цель на неделю', noGoal: 'Цель не задана.', set: 'ЗАДАТЬ ЦЕЛЬ', goalTasks: 'верных ответов', reward: 'награда (напр. пицца)', done: 'ВЫПОЛНЕНО! 🎉', by: 'задал(а)',
    mastery: '🎓 Освоение тем', mistakes: '🔁 Стоит повторить', none: 'ничего — отлично!', parent: '👨‍👧 Мой родитель (видит эту страницу и ставит цели)', link: 'СВЯЗАТЬ', unlink: 'убрать', parentPh: 'позывной родителя',
    low: '⚠️ Меньше 1 ответа на 10 минут игры — попробуйте вызов Molly, настройку зданий или Лабораторию.', noKids: 'Пока нет связанных детей. Ребёнок указывает ваш позывной в своей панели Прогресса (P).' },
};
type L = typeof T.en;

export function openProgress() { try { localStorage.setItem('leo.seen.progress', '1'); } catch { /* */ } ui.set({ progressOpen: true }); ui.send({ t: 'progress', act: 'view' }); }
export function closeProgress() { ui.set({ progressOpen: false }); ui.onClose(); }

function Card({ v, t, self }: { v: ProgressView; t: L; self: boolean }) {
  const [tasks, setTasks] = useState(String(v.goal?.tasks ?? 10)); const [reward, setReward] = useState(v.goal?.reward ?? '');
  const [par, setPar] = useState(v.parent ?? '');
  const w = v.week, per10 = w.min ? (w.tasks / w.min) * 10 : 0;
  const topics = Object.entries(v.mastery).filter(([k]) => TOPIC_BY_ID[k as keyof typeof TOPIC_BY_ID]).sort((a, b) => b[1] - a[1]);
  return (
    <div class="prog">
      <h3>{v.name} {badgeOf(v.streak)}</h3>
      <h4>{t.week}</h4>
      <div class="pgrid">
        <div><b>{w.min}</b><small>{t.min}</small></div>
        <div><b>{w.tasks}</b><small>{t.tasks} ({w.tries})</small></div>
        <div><b>{per10.toFixed(1)}</b><small>{t.per10}</small></div>
        <div><b>{w.stars}</b><small>⭐ {t.stars}</small></div>
        <div><b>{w.gearCoins}</b><small>🪙 {t.gear}</small></div>
        <div><b>{w.toyOk}</b><small>🧸 {t.toy}</small></div>
        <div><b>{w.tunes}</b><small>🔧 {t.tunes}</small></div>
        <div><b>{w.calls}</b><small>📻 {t.calls}</small></div>
        <div><b>{w.neuro ?? 0}</b><small>🪰 {t.neuro}</small></div>
      </div>
      {w.min >= 10 && per10 < 1 && <p class="warn">{t.low}</p>}
      <h4>{t.streak}: {t.streakText(v.streak)} {badgeOf(v.streak)}</h4>
      <div class="pbar"><span style={{ width: `${Math.min(100, (v.weekCount / WEEK_TASKS) * 100)}%` }} /></div>
      <p class="fine">{t.weekBar(v.weekCount)} · {t.freezes(v.freezes)} · {STREAK_BADGES.map(([n, b]) => `${b} ${n}`).join('  ')}</p>
      <h4>{t.goal}</h4>
      {v.goal ? (<>
        <div class="pbar gold"><span style={{ width: `${Math.min(100, (v.weekCount / v.goal.tasks) * 100)}%` }} /></div>
        <p>{Math.min(v.weekCount, v.goal.tasks)}/{v.goal.tasks} {t.goalTasks}{v.goal.reward ? ` → 🎁 ${v.goal.reward}` : ''} <small>({t.by} {v.goal.by})</small> {v.goal.done && <b class="ok">{t.done}</b>}</p>
      </>) : <p class="fine">{t.noGoal}</p>}
      <div class="goalrow">
        <input type="text" inputMode="numeric" value={tasks} onInput={e => setTasks((e.target as HTMLInputElement).value)} size={3} />
        <span>{t.goalTasks}</span>
        <input type="text" value={reward} placeholder={t.reward} maxLength={80} onInput={e => setReward((e.target as HTMLInputElement).value)} />
        <button class="pill go" onClick={() => ui.send({ t: 'progress', act: 'goal', who: self ? undefined : v.name, tasks: Math.max(1, parseInt(tasks, 10) || WEEK_TASKS), reward })}>{t.set}</button>
      </div>
      <h4>{t.mastery}</h4>
      <div class="mgrid">{topics.map(([k, m]) => { const tp = TOPIC_BY_ID[k as keyof typeof TOPIC_BY_ID]; return <div><span>{tp.icon} {tp.title}</span><div class="pbar"><span style={{ width: `${m}%` }} /></div><small>{m}%</small></div>; })}</div>
      <h4>{t.mistakes}</h4>
      <p>{v.mistakes.length ? v.mistakes.map(([k, n]) => `${TOPIC_BY_ID[k as keyof typeof TOPIC_BY_ID]?.icon ?? ''} ${TOPIC_BY_ID[k as keyof typeof TOPIC_BY_ID]?.title ?? k} (${n})`).join(' · ') : t.none}</p>
      {self && (<>
        <h4>{t.parent}</h4>
        <div class="goalrow"><input type="text" value={par} placeholder={t.parentPh} maxLength={16} onInput={e => setPar((e.target as HTMLInputElement).value)} />
          <button class="pill" onClick={() => ui.send({ t: 'progress', act: 'parent', parent: par })}>{t.link}</button>
          {v.parent && <button class="pill" onClick={() => { setPar(''); ui.send({ t: 'progress', act: 'parent', parent: '' }); }}>{t.unlink}</button>}</div>
      </>)}
    </div>
  );
}

export function ProgressPanel() {
  const s = useUI();
  const [lang, setLang] = useState<'en' | 'ru'>(() => { try { return (localStorage.getItem('leo.progressLang') as 'en' | 'ru') || 'en'; } catch { return 'en'; } });
  const [tab, setTab] = useState<'me' | 'kids'>('me');
  if (!s.progressOpen) return null;
  const t = T[lang], P = s.progress;
  const setL = (l: 'en' | 'ru') => { setLang(l); try { localStorage.setItem('leo.progressLang', l); } catch { /* */ } };
  return (
    <div class="overlay dim" id="progress">
      <div class="panel lab">
        <div class="lab-head">
          <div class="lab-title"><h2>{t.title}</h2></div>
          <div class="lab-right">
            <button class={`pill ${lang === 'en' ? 'go' : ''}`} onClick={() => setL('en')}>EN</button>
            <button class={`pill ${lang === 'ru' ? 'go' : ''}`} onClick={() => setL('ru')}>RU</button>
            <button class="x" onClick={closeProgress}>✕</button>
          </div>
        </div>
        <div class="tabs"><button class={tab === 'me' ? 'on' : ''} onClick={() => setTab('me')}>{t.me}</button>
          <button class={tab === 'kids' ? 'on' : ''} onClick={() => setTab('kids')}>{t.kids} ({P?.kids.length ?? 0})</button></div>
        {!P ? <p class="say">…</p> : tab === 'me' ? <Card v={P.me} t={t} self /> : (P.kids.length ? P.kids.map(k => <Card v={k} t={t} self={false} />) : <p class="say">{t.noKids}</p>)}
      </div>
    </div>
  );
}
