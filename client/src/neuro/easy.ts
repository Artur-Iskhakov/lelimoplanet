// 🙂 The easy view of the Neuro Lab: how it opens from the game (labFrame.tsx `view=easy`). Bigger pictures, fewer panels and
// words a 7-year-old can read. The full lab is one button away and says the same things with their science names.
// Nothing here is a new fact: every line is a shorter form of the full line with the same key, so its claim ids (claims.ts) hold.
import { tr, type Key, type Lang } from './i18n';

export const VIEW_KEY = 'neuro.view';

/** Interface words that change. The rest is the same as in the full lab. */
export const EASY_UI: Record<Lang, Partial<Record<Key, string>>> = {
  en: {
    arena: 'The fly', brain: 'Its brain', brainSub: '138,639 brain cells',
    real: 'Real map', model: 'Our model',
    reward: 'Treat', punish: 'Zap',
    rewardHint: 'Give a treat while the fly smells the smell. Key R', punishHint: 'Give a zap while the fly smells the smell. Key P',
    coach: 'Molly helps', coachHint: 'Dr. Molly gives the treats and zaps for you, at the right time',
    nowReward: 'NOW! Give the treat', nowPunish: 'NOW! Give the zap',
    honestNav: 'How the fly steers is our model.',
    noGoal: 'Pick a game',
  },
  ru: {
    arena: 'Мушка', brain: 'Её мозг', brainSub: '138 639 клеток мозга',
    real: 'Настоящая карта', model: 'Наша модель',
    reward: 'Угощение', punish: 'Щелчок',
    rewardHint: 'Дай угощение, пока мушка чует запах. Клавиша R', punishHint: 'Дай щелчок, пока мушка чует запах. Клавиша P',
    coach: 'Молли помогает', coachHint: 'Доктор Молли сама даёт угощение и щелчок в нужный момент',
    nowReward: 'СЕЙЧАС! Дай угощение', nowPunish: 'СЕЙЧАС! Дай щелчок',
    honestNav: 'Как мушка поворачивает, придумали мы: это модель.',
    noGoal: 'Выбери игру',
  },
};

/** The games as buttons on top (the full lab has a menu). */
export const EASY_GAMES: Record<'findFood' | 'conditionOdor' | 'avoidOdor' | 'escape' | 'groom', Record<Lang, string>> = {
  findFood: { en: 'Find sugar', ru: 'Найди сахар' },
  conditionOdor: { en: 'Blue = yummy', ru: 'Синий = вкусно' },
  avoidOdor: { en: 'Orange = danger', ru: 'Оранжевый = опасно' },
  escape: { en: 'Big shadow', ru: 'Большая тень' },
  groom: { en: 'Clean up', ru: 'Умывание' },
};

/** Molly's lines and the status line, by the keys of the full lab (experiments.ts NARRATION_EN / STATUS_EN, i18n.ts NARR). */
export const EASY_LINES: Record<Lang, Record<string, string>> = {
  en: {
    'goal.free.start': 'Free play! Drop food, a smell or a shadow. Watch the brain light up.',
    'goal.findFood.start': 'The fly smells vinegar and looks for the sugar. Sugar is a treat!',
    'goal.condition.start': 'Let us teach the fly: {odor} means a treat! First we see what it picks before the lesson.',
    'goal.avoid.start': 'Let us teach the fly: {odor} means danger! First we see what it picks before the lesson.',
    'goal.escape.start': 'A shadow is coming. Will the fly jump away?',
    'goal.groom.start': 'We blow air on its antennae. What will the fly do?',
    'goal.done': 'Done! Pick another game on top.',
    'trial.start': 'Try {n} of {total}.', 'trial.success': 'It found the sugar!', 'trial.timeout': 'No sugar this time.',
    'coach.reward': 'Molly gives a treat.', 'coach.punish': 'Molly gives a zap.',
    'phase.baseline': 'Before the lesson: {odor} or {control}? Where will the fly go?',
    'phase.training': 'The lesson: with {odor} comes a signal from Molly. With {control} comes nothing.',
    'phase.training.manual': 'The lesson: you are the teacher! Press {button} when you see NOW.',
    'phase.test': 'The test: {odor} on one side, {control} on the other. Where will the fly go?',
    'train.round': 'Lesson {round} of {rounds}.', 'train.cs': 'Now the fly smells {odor}.', 'train.control': 'Now the fly smells {control}. No signal.',
    'train.now.reward': '🍬 NOW! Give the treat!', 'train.now.punish': '⚡ NOW! Give the zap!',
    'train.hit': 'Just in time! The signal and {odor} came together.', 'train.missed': 'Too late! The fly learned nothing this time. Try again!',
    'coach.helps': 'Molly helps. The signal must come while the fly smells it!',
    'test.choice': 'The fly went to {chosen}.', 'test.pi': 'To {odor}: {k} of {n} times.', 'test.nochoice': 'The fly did not choose this time.',
    'result.pi': 'Our model fly went to {odor} {k} times out of {n}. {verdict}',
    'mem.formed': 'A new memory! Now this smell means something to the fly.',
    'escape.shadow': 'A shadow is growing!', 'escape.jump': 'The fly jumped! Nobody taught it. That is a reflex.', 'escape.miss': 'The fly did not jump this time.',
    'groom.puff': 'Whoosh! Air on the antennae.', 'groom.done': 'The fly cleans its antennae. Nobody taught it.', 'groom.miss': 'The fly did not clean itself this time.',
    'odor.vinegarTooStrong': 'Too much vinegar! The fly backs off.',
    'viz.memory': '🍬 A treat signal! A memory is being written.', 'viz.memoryPunish': '⚡ A zap signal! Now this smell means danger.',
    'viz.escape': '⚡ One big brain cell says: jump!', 'viz.feeding': '👅 The fly sticks out its tongue and eats.', 'viz.grooming': '🧹 The front legs clean the antennae.',
    'viz.reset': 'All forgotten. The fly can learn again.',
    'viz.reward': '🍬 You gave a treat signal.', 'viz.punish': '⚡ You gave a zap signal.',
    'viz.place.sugar': 'A sugar drop. The fly tastes it with its tongue.', 'viz.place.bitter': 'A bitter drop. The brain says: do not eat!', 'viz.place.water': 'A water drop. Thirsty flies like it.',
    'viz.place.threat': 'A shadow! Hold the mouse to make it grow.', 'viz.place.puff': 'Whoosh! The antenna feels the air.', 'viz.place.odor': 'A smell: {odor}.',
    'viz.welcome': 'Hello! I am Dr. Molly. This is the map of a real fly brain. Pick a game on top!',
    'status.idle': 'Pick a game on top.', 'status.starting': 'Starting…', 'status.free': 'The fly walks around.', 'status.done': 'Done!',
    'status.food.search': 'Try {n} of {total}: looking for sugar.', 'status.food.eating': 'Yum! It eats.',
    'status.train.cs': 'Lesson {round}: {odor} and the signal.', 'status.train.cs.manual': 'Lesson {round}: {odor}. Get ready to press {button}!',
    'status.train.control': 'Lesson {round}: {control}, no signal.', 'status.train.gap': 'Lesson {round}: fresh air.',
    'status.tmaze': 'Choice {n} of {total}: {odor} or {control}?',
    'status.escape.wait': 'Try {n} of {total}: wait for the shadow.', 'status.escape.shadow': 'The shadow is coming!', 'status.escape.jumped': 'It jumped!',
    'status.groom.puff': 'Try {n} of {total}: air on the antennae.', 'status.groom.done': 'It cleans itself.',
  },
  ru: {
    'goal.free.start': 'Играй как хочешь! Положи еду, запах или пусти тень. Смотри, как загорается мозг.',
    'goal.findFood.start': 'Мушка чует уксус и ищет сахар. Сахар для неё угощение!',
    'goal.condition.start': 'Научим мушку: {odor} значит угощение! Сначала посмотрим, что она выберет до урока.',
    'goal.avoid.start': 'Научим мушку: {odor} значит опасность! Сначала посмотрим, что она выберет до урока.',
    'goal.escape.start': 'Летит тень. Прыгнет ли мушка?',
    'goal.groom.start': 'Подуем ей на усики. Что сделает мушка?',
    'goal.done': 'Готово! Выбери сверху другую игру.',
    'trial.start': 'Попытка {n} из {total}.', 'trial.success': 'Сахар найден!', 'trial.timeout': 'В этот раз без сахара.',
    'coach.reward': 'Молли даёт угощение.', 'coach.punish': 'Молли даёт щелчок.',
    'phase.baseline': 'До урока: {odor} или {control}? Куда пойдёт мушка?',
    'phase.training': 'Урок: {odor} приходит вместе с сигналом Молли. {control} приходит без сигнала.',
    'phase.training.manual': 'Урок: теперь учишь ты! Нажми {button}, когда увидишь СЕЙЧАС.',
    'phase.test': 'Проверка: {odor} с одной стороны, {control} с другой. Куда пойдёт мушка?',
    'train.round': 'Урок {round} из {rounds}.', 'train.cs': 'Мушка чует {odor}.', 'train.control': 'Мушка чует {control}. Сигнала нет.',
    'train.now.reward': '🍬 СЕЙЧАС! Дай угощение!', 'train.now.punish': '⚡ СЕЙЧАС! Дай щелчок!',
    'train.hit': 'Точно вовремя! Сигнал и {odor} пришли вместе.', 'train.missed': 'Поздно! Мушка ничему не научилась. Попробуй ещё!',
    'coach.helps': 'Молли помогает. Сигнал нужен, пока мушка чует запах!',
    'test.choice': 'Мушка пошла туда, где {chosen}.', 'test.pi': '{odor}: {k} из {n} раз.', 'test.nochoice': 'В этот раз мушка не выбрала.',
    'result.pi': 'Наша модель мушки выбрала {odor} {k} из {n} раз. {verdict}',
    'mem.formed': 'Новая память! Теперь этот запах что-то значит для мушки.',
    'escape.shadow': 'Тень растёт!', 'escape.jump': 'Мушка прыгнула! Её никто не учил. Это рефлекс.', 'escape.miss': 'В этот раз мушка не прыгнула.',
    'groom.puff': 'Фух! Ветер на усики.', 'groom.done': 'Мушка чистит усики. Её никто не учил.', 'groom.miss': 'В этот раз мушка не умылась.',
    'odor.vinegarTooStrong': 'Слишком много уксуса! Мушка отходит.',
    'viz.memory': '🍬 Сигнал угощения! Записывается память.', 'viz.memoryPunish': '⚡ Сигнал щелчка! Теперь этот запах значит опасность.',
    'viz.escape': '⚡ Одна большая клетка мозга говорит: прыгай!', 'viz.feeding': '👅 Мушка высовывает язычок и ест.', 'viz.grooming': '🧹 Передние лапки чистят усики.',
    'viz.reset': 'Всё забыто. Мушка может учиться снова.',
    'viz.reward': '🍬 Это был сигнал угощения.', 'viz.punish': '⚡ Это был сигнал щелчка.',
    'viz.place.sugar': 'Капля сахара. Мушка пробует её язычком.', 'viz.place.bitter': 'Горькая капля. Мозг говорит: не ешь!', 'viz.place.water': 'Капля воды. Мушки пьют, когда хотят пить.',
    'viz.place.threat': 'Тень! Держи мышку, и она вырастет.', 'viz.place.puff': 'Фух! Усик чувствует ветер.', 'viz.place.odor': 'Запах: {odor}.',
    'viz.welcome': 'Привет! Я доктор Молли. Это карта настоящего мозга мушки. Выбери игру сверху!',
    'status.idle': 'Выбери игру сверху.', 'status.starting': 'Начинаем…', 'status.free': 'Мушка гуляет.', 'status.done': 'Готово!',
    'status.food.search': 'Попытка {n} из {total}: ищем сахар.', 'status.food.eating': 'Ням! Ест.',
    'status.train.cs': 'Урок {round}: {odor} и сигнал.', 'status.train.cs.manual': 'Урок {round}: {odor}. Приготовься нажать {button}!',
    'status.train.control': 'Урок {round}: {control}, без сигнала.', 'status.train.gap': 'Урок {round}: свежий воздух.',
    'status.tmaze': 'Выбор {n} из {total}: {odor} или {control}?',
    'status.escape.wait': 'Попытка {n} из {total}: ждём тень.', 'status.escape.shadow': 'Тень летит!', 'status.escape.jumped': 'Прыгнула!',
    'status.groom.puff': 'Попытка {n} из {total}: ветер на усики.', 'status.groom.done': 'Умывается.',
  },
};

/** After the numbers: did the fly do what the lesson taught? [no, yes] (`good` comes from the test, experiments.ts) */
const VERDICT: Record<Lang, [string, string]> = {
  en: ['Not what you taught yet. Try the lesson again!', '🎉 Just as you taught it!'],
  ru: ['Пока не так, как ты учил(а). Повтори урок!', '🎉 Всё, как на уроке!'],
};
export const verdict = (lang: Lang, good: boolean) => VERDICT[lang][good ? 1 : 0];
export const trView = (easy: boolean, lang: Lang, key: Key, vars?: Record<string, string | number>): string => {
  let s = easy ? EASY_UI[lang][key] : undefined;
  if (s === undefined) return tr(lang, key, vars);
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
};
/** The page opens in the easy view when the game asks for it, unless the player chose the full lab before. */
export function initialEasy(query: string | null): boolean {
  if (query !== 'easy') return false;
  try { return localStorage.getItem(VIEW_KEY) !== 'full'; } catch { return true; }
}
