// Writing one weekly post: the prompt, the draft shape, and the checks a draft must pass before it can be published.
import { balanced, CAPTION_MAX, MESSAGE_MAX, sanitizeHtml, visibleLength } from './format.ts';

export interface Claim { text: string; label: 'REAL' | 'MODEL' | 'FICTION' | 'GAME_RULE'; source: string }
export interface Quiz { question: string; options: string[]; correct: number; explanation: string }
export interface Draft {
  topic: string;
  topic_key: string; // short stable slug, used against repeats
  rubric: string;
  caption_html: string; // on the first photo of the album (≤ 1024 visible chars)
  body_html: string; // the main text, a separate message with the Play button ('' if the caption says it all)
  shots: string[]; // ids from the manifest, the cover first
  button_text: string;
  link: string;
  source_url?: string; // optional second button "🔬 Откуда данные" (a paper, a dataset)
  quiz: Quiz | null;
  claims: Claim[];
}

export interface History { issue: string; topic: string; topic_key: string; rubric: string; shots: string[] }

export interface Inputs {
  issue: string; // the Saturday, YYYY-MM-DD
  style: string; // promo/channel/STYLE.md
  calendar: string; // promo/channel/CALENDAR.md
  shotCatalog: string; // promo/channel/SHOTS.md
  changelogHead: string; // newest part of CHANGELOG.md
  merged: { number: number; title: string; merged_at: string; body: string }[];
  history: History[]; // newest first
  available: { id: string; title?: string }[];
  override?: string; // a topic the owner asked for with /topic
  feedback?: string[]; // problems found in the previous attempt
}

export const GAME = 'https://lelimoplanet.com';

export function systemPrompt(style: string): string {
  return [
    'Ты редактор Telegram-канала игры Leo Planet: браузерная 3D-игра про науку, которую делает небольшая студия — команда Leo Planet (Лев и Молли придумывают, AI-агенты строят). Говори от лица «команды Leo Planet» («мы»). Никогда не называй и не описывай взрослых из команды; не пиши «папа», «отец», «сын».',
    'Канал выходит раз в неделю, в субботу утром. Это летопись разработки и повод зайти поиграть.',
    'Пиши по-русском, живо и точно. Названия моделей и сервисов пиши латиницей (Claude, Gemini, FlyWire).',
    'Отвечай ТОЛЬКО одним JSON-объектом без пояснений до или после.',
    '',
    'Правила канала (обязательны):',
    style,
  ].join('\n');
}

export function userPrompt(i: Inputs): string {
  const hist = i.history.slice(0, 12).map(h => `- ${h.issue}: [${h.rubric}] ${h.topic} (key: ${h.topic_key}; кадры: ${h.shots.join(', ') || '—'})`).join('\n') || '— (это первый выпуск)';
  const merged = i.merged.map(p => `- #${p.number} ${p.title} (${p.merged_at.slice(0, 10)})\n  ${p.body.replace(/\s+/g, ' ').slice(0, 400)}`).join('\n') || '— ничего не слито';
  const shots = i.available.map(s => `- ${s.id}${s.title ? ` — ${s.title}` : ''}`).join('\n') || '— кадров нет: shots = []';
  return `Выпуск за субботу ${i.issue}.

## Календарь тем
${i.calendar || '— календаря нет: выбери тему сам по правилам'}

## Что уже выходило (новые сверху; не повторяй topic_key из последних 8 выпусков)
${hist}

## Что изменилось в игре с прошлого выпуска (слитые PR)
${merged}

## Свежая часть CHANGELOG.md
${i.changelogHead.slice(0, 9000)}

## Каталог кадров (что на каком кадре)
${i.shotCatalog}

## Кадры, снятые на этой неделе (выбирать только из них)
${shots}
${i.override ? `\n## Тему задал владелец канала — пиши про неё\n${i.override}\n` : ''}${i.feedback?.length ? `\n## Прошлый вариант отклонён проверкой. Исправь:\n${i.feedback.map(f => `- ${f}`).join('\n')}\n` : ''}
## Формат ответа
{
  "topic": "тема выпуска",
  "topic_key": "латинский-слаг-темы",
  "rubric": "рубрика из правил",
  "caption_html": "подпись к альбому: заголовок + 1–3 строки, до 900 видимых символов",
  "body_html": "основной текст поста до 3500 видимых символов (или пустая строка)",
  "shots": ["id обложки", "…"],
  "button_text": "▶️ Играть",
  "link": "${GAME}/…",
  "source_url": "https://… первоисточник науки недели (статья, датасет) или пустая строка",
  "quiz": {"question": "…", "options": ["…"], "correct": 0, "explanation": "…"} или null,
  "claims": [{"text": "научное утверждение из поста", "label": "REAL|MODEL|FICTION|GAME_RULE", "source": "источник"}]
}
HTML только Telegram: <b>, <i>, <u>, <s>, <a href>, <code>, <blockquote>, <blockquote expandable>, <span class="tg-spoiler">. Переносы строк — обычные \\n, без <br> и <p>.`;
}

/** Patterns a published post must never contain. Each entry: pattern + why. */
const RED_LINES: [RegExp, string][] = [
  [/уч(ит|ат)\s+лучше|лучше\s+школ|эффективнее\s+(школ|учебник)|гарантир/i, 'обещание учебного эффекта («учит лучше», «гарантирует»): говорим «основано на реальных данных»'],
  [/купи|покупк|оплат|донат|скидк|промокод|платн/i, 'покупки, оплата или реклама'],
  [/исхаков|iskhakov/i, 'фамилия семьи'],
  [/(?<![\p{L}])(пап(а|ы|е|у|ой|ою)|отц(а|у|ом|е|ы)|отец|сын\p{L}*|dad|father|son)(?![\p{L}])/iu, 'голос или упоминание «папы»/«сына»: канал говорит от лица команды Leo Planet'],
  [/\(\s*\d{1,2}\s*(лет|года?|y\.?o\.?)\s*\)/i, 'возраст ребёнка'],
  [/(лев|льв|молли)[^.!?\n]{0,40}\d{1,2}\s*(лет|год)/i, 'возраст ребёнка'],
  [/\d+\s*-?\s*(й|м|го)?\s*класс(?!н)|грейд|\bgrade\s*\d/i, 'класс или школа ребёнка'],
  [/гданьск|gda[nń]sk|польш/i, 'город или страна семьи'],
  [/(фото|голос|видео)\s+(лева|льва|молли|детей)/i, 'фото или голос детей'],
];

/** Deterministic checks. Returns problems (empty = OK) and a cleaned draft. */
export function check(d: Draft, i: Pick<Inputs, 'available' | 'history'>): { problems: string[]; draft: Draft } {
  const p: string[] = [];
  const draft: Draft = { ...d, caption_html: sanitizeHtml(d.caption_html ?? ''), body_html: sanitizeHtml(d.body_html ?? '') };
  if (!draft.topic || !draft.topic_key || !draft.rubric) p.push('нет topic, topic_key или rubric');
  if (!draft.caption_html) p.push('пустая подпись к альбому');
  if (visibleLength(draft.caption_html) > CAPTION_MAX) p.push(`подпись длиннее ${CAPTION_MAX} символов (${visibleLength(draft.caption_html)})`);
  if (visibleLength(draft.body_html) > MESSAGE_MAX - 100) p.push(`основной текст длиннее ${MESSAGE_MAX - 100} символов (${visibleLength(draft.body_html)})`);
  if (!balanced(draft.caption_html) || !balanced(draft.body_html)) p.push('незакрытые HTML-теги');

  const ids = new Set(i.available.map(s => s.id));
  draft.shots = [...new Set(d.shots ?? [])];
  if (ids.size > 0 && draft.shots.length === 0) p.push('нет ни одного кадра');
  if (draft.shots.length > 6) p.push('больше 6 кадров');
  const unknown = draft.shots.filter(s => !ids.has(s));
  if (unknown.length) p.push(`кадров нет в наборе недели: ${unknown.join(', ')}`);
  const cover = draft.shots[0];
  if (cover && i.history.some(h => h.shots[0] === cover)) p.push(`обложка ${cover} уже была обложкой`);

  try { if (new URL(draft.link).hostname !== 'lelimoplanet.com') p.push('ссылка ведёт не на lelimoplanet.com'); }
  catch { p.push('нет ссылки на игру'); }
  if (draft.source_url) { try { if (new URL(draft.source_url).protocol !== 'https:') p.push('источник не https'); } catch { p.push('источник: неверная ссылка'); } }
  if (!draft.button_text?.trim() || draft.button_text.length > 40) p.push('текст кнопки пустой или длиннее 40 символов');

  if (draft.quiz) {
    const q = draft.quiz;
    if (!q.question || q.question.length > 300) p.push('вопрос квиза пустой или длиннее 300 символов');
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 10 || q.options.some(o => !o || o.length > 100)) p.push('варианты квиза: 2–10 штук, каждый до 100 символов');
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= (q.options?.length ?? 0)) p.push('номер правильного ответа квиза вне списка');
    if ((q.explanation ?? '').length > 200) p.push('пояснение квиза длиннее 200 символов');
  }

  const recent = i.history.slice(0, 8).map(h => h.topic_key);
  if (recent.includes(draft.topic_key)) p.push(`тема ${draft.topic_key} уже была в последних 8 выпусках`);

  for (const c of draft.claims ?? []) {
    if (!['REAL', 'MODEL', 'FICTION', 'GAME_RULE'].includes(c.label)) p.push(`у утверждения «${c.text}» нет метки REAL/MODEL/FICTION/GAME_RULE`);
    if ((c.label === 'REAL' || c.label === 'MODEL') && !c.source?.trim()) p.push(`у утверждения «${c.text}» нет источника`);
  }

  const all = `${draft.caption_html}\n${draft.body_html}\n${draft.quiz?.question ?? ''}\n${draft.quiz?.options?.join('\n') ?? ''}\n${draft.quiz?.explanation ?? ''}`;
  for (const [re, why] of RED_LINES) if (re.test(all)) p.push(`красная линия: ${why}`);
  if (/настоящ[а-яё]*\s+мозг/i.test(all) && !/модел/i.test(all)) p.push('«настоящий мозг» без слова «модель»: это модель на реальной схеме связей');
  return { problems: p, draft };
}

export function gateSystem(style: string): string {
  return [
    'Ты гейт безопасности и науки для детского игрового канала. Твоя задача — найти проблемы, а не хвалить.',
    'Проверь пост по правилам канала ниже. Особенно: личные данные детей (кроме имён Лев и Молли), реклама и покупки, обещания учебного эффекта,',
    'научные ошибки и утверждения без метки REAL/MODEL/FICTION/GAME_RULE, слова, которые напугают маленького читателя, обещания фич, которых ещё нет в игре.',
    'Ответь ТОЛЬКО JSON: {"pass": true|false, "problems": ["…"]}. Мелкие стилистические замечания не считаются проблемой.',
    '',
    style,
  ].join('\n');
}

export function gateUser(d: Draft, changelogHead: string): string {
  return `Пост:\n${JSON.stringify(d, null, 2)}\n\nЧто реально есть в игре (CHANGELOG):\n${changelogHead.slice(0, 7000)}`;
}
