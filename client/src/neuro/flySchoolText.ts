// 🪰 Fly School: EVERY line a child or a grown-up can see on a Fly School screen, in one table (FP-15).
// Each line: EN + RU, its honesty label(s), where it shows, and the science/claims.json ids it stands on.
// `claims` must exist in the registry today; `planned` are the ids of docs/specs/fly-pet.md §10 that the producer adds
// (tests/neuro/little.test.ts checks both lists). Wording follows the science-gate verdict of 2026-12-18:
// "help a real fly steer", never "make it turn"; the weakening line is 🧮 model; no pet lore in the lab.
import { LINES } from './little';

export type FlyLabel = 'REAL' | 'MODEL' | 'GAME_RULE' | 'FICTION';
/**
 * spoken = Molly's caption (written; the game has no voice); pad / strip / result = always visible there; fold = under "For grown-ups";
 * field = shown in the game tab next to the pet, not in the lab (kept here so every Fly School line is in one table)
 */
export type FlyWhere = 'spoken' | 'pad' | 'strip' | 'result' | 'fold' | 'field';
export interface FlyLine { en: string; ru: string; labels: readonly FlyLabel[]; where: FlyWhere; claims: readonly string[]; planned?: readonly string[] }

/** Registry ids that do not exist yet (spec §10 "NEW"); the producer adds them before the merge. */
export const PLANNED_CLAIMS = ['flypet-wire-pad-rule', 'flypet-stage-threshold', 'flypet-spaced-practice', 'flypet-levels'] as const;

export const FLY_LINES = {
  // ---- stage jump (the little card `jump`)
  jump: { en: LINES.jump.en, ru: LINES.jump.ru, labels: ['REAL'], where: 'spoken', claims: ['neuro-giant-fiber-escape-reflex', 'neuro-loom-shadow-detectors'] },
  // ---- stage drive: the wire pad
  wires: { en: 'These are real command cells. Scientists can switch them on with light.', ru: 'Это настоящие командные клетки. Учёные умеют включать их светом.', labels: ['REAL'], where: 'spoken', claims: ['neuro-walk-turn-backup-neurons', 'neuro-optogenetics'] },
  wireFwd: { en: 'Both P9 cells on: a real fly walks forward.', ru: 'Обе клетки P9 включены: настоящая мушка идёт вперёд.', labels: ['REAL'], where: 'spoken', claims: ['neuro-walk-turn-backup-neurons'] },
  wireTurn: { en: 'DNa02 cells help a real fly steer left or right.', ru: 'Клетки DNa02 помогают настоящей мушке рулить влево или вправо.', labels: ['REAL'], where: 'spoken', claims: ['neuro-walk-turn-backup-neurons'] },
  wireBack: { en: 'MDN on: a real fly walks backwards. Moonwalk!', ru: 'MDN включён: настоящая мушка идёт назад. Лунная походка!', labels: ['REAL'], where: 'spoken', claims: ['neuro-walk-turn-backup-neurons'] },
  padReal: { en: 'Real cells, real jobs. Our model moves the legs.', ru: 'Настоящие клетки, настоящая работа. Ноги двигает наша модель.', labels: ['REAL', 'MODEL'], where: 'pad', claims: ['neuro-walk-turn-backup-neurons', 'neuro-navigation-is-model'] },
  padModel: { en: 'In our model the body moves from how fast these cells fire.', ru: 'В нашей модели тело движется от того, как часто срабатывают эти клетки.', labels: ['MODEL'], where: 'pad', claims: ['neuro-navigation-is-model', 'neuro-whole-brain-spiking-model'] },
  padRule: { en: 'One tap = one second of light. The fly rests until you tap.', ru: 'Одно нажатие = одна секунда света. Мушка отдыхает, пока ты не нажмёшь.', labels: ['GAME_RULE'], where: 'pad', claims: [], planned: ['flypet-wire-pad-rule'] },
  beadHelp: { en: 'Molly helps. She moves the sugar closer!', ru: 'Молли помогает. Она двигает сахар ближе!', labels: ['GAME_RULE'], where: 'spoken', claims: [], planned: ['flypet-wire-pad-rule'] },
  driveDone: { en: LINES.eat.en, ru: LINES.eat.ru, labels: ['REAL'], where: 'spoken', claims: ['neuro-sugar-taste-mn9-feeding'] },
  // ---- stage blue (the little card `teach`)
  teach: { en: LINES.teach.en, ru: LINES.teach.ru, labels: ['FICTION', 'GAME_RULE'], where: 'spoken', claims: ['neuro-made-up-smells', 'neuro-dopamine-buttons-coach'] },
  hit: { en: LINES.hit.en, ru: LINES.hit.ru, labels: ['REAL'], where: 'spoken', claims: ['neuro-dopamine-teacher-signal', 'neuro-dopamine-buttons-coach'] },
  help: { en: LINES.help.en, ru: LINES.help.ru, labels: ['GAME_RULE'], where: 'spoken', claims: ['neuro-dopamine-buttons-coach'] },
  test: { en: LINES.test.en, ru: LINES.test.ru, labels: ['REAL'], where: 'spoken', claims: ['neuro-tmaze-performance-index'] },
  // the count itself is little.ts resultLine(): "Our model fly went to Blue n times out of 6."
  result: { en: 'Our model fly went to Blue {n} times out of 6.', ru: 'Наша модель мушки пошла к запаху «Синий» {n} из 6 раз.', labels: ['MODEL'], where: 'spoken', claims: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'] },
  blueMemory: { en: 'In our model the busy lines got weaker. That is a memory.', ru: 'В нашей модели занятые линии стали слабее. Это и есть память.', labels: ['MODEL'], where: 'result', claims: ['neuro-dopamine-weakens-kc-mbon', 'neuro-learning-rule-model'] },
  blueMemoryFold: { en: "Scientists measured this weakening mostly for 'danger' lessons (Hige et al. 2015). For 'treat' lessons our model uses the same rule.", ru: 'Учёные измерили такое ослабление в основном для уроков «опасность» (Hige et al. 2015). Для уроков «угощение» наша модель использует то же правило.', labels: ['REAL', 'MODEL'], where: 'fold', claims: ['neuro-dopamine-weakens-kc-mbon', 'neuro-learning-rule-model'] },
  threshold: { en: '4 of 6 fills the medallion. A fly that learned nothing gets 4 or more about 1 time in 3.', ru: '4 из 6 заполняют медальон. Мушка, которая ничему не научилась, получает 4 или больше примерно в 1 случае из 3.', labels: ['GAME_RULE'], where: 'fold', claims: ['neuro-tmaze-performance-index'], planned: ['flypet-stage-threshold'] },
  practiceModel: { en: "Practise again and our model fly's 'go to Blue' vote gets stronger.", ru: 'Повтори урок, и голос «иди к Синему» у нашей модели мушки станет сильнее.', labels: ['MODEL'], where: 'fold', claims: ['neuro-learning-rule-model'] },
  saved: { en: 'Your fly keeps what it learned, like a photo.', ru: 'Твоя мушка хранит то, чему научилась, как фотография.', labels: ['GAME_RULE'], where: 'fold', claims: ['neuro-saved-fly-memory'] },
  // ---- the strip, the hatch and after
  levels: { en: 'Level, tricks and colours are game rules.', ru: 'Уровень, трюки и цвета — правила игры.', labels: ['GAME_RULE'], where: 'strip', claims: [], planned: ['flypet-levels'] },
  practiceReal: { en: 'Real flies remember a lesson longer when it is repeated after a rest.', ru: 'Настоящие мушки помнят урок дольше, если повторить его после отдыха.', labels: ['REAL'], where: 'strip', claims: [], planned: ['flypet-spaced-practice'] },
  practiceRule: { en: 'In our game one more lesson is enough for level 2.', ru: 'В нашей игре для уровня 2 хватит ещё одного урока.', labels: ['GAME_RULE'], where: 'strip', claims: [], planned: ['flypet-levels'] },
  hatch: { en: 'Your fly is ready. Go back to the game!', ru: 'Твоя мушка готова. Возвращайся в игру!', labels: ['GAME_RULE'], where: 'spoken', claims: [] },
  again: { en: LINES.again.en, ru: LINES.again.ru, labels: ['GAME_RULE'], where: 'spoken', claims: [] },
  // ---- stages 4-7 (spec §15.5; wording fixed by science-gate 2026-12-21, do not reword here)
  // stage sugar: the floor tap, the little card's findFood goal
  sugarStart: { en: 'Tap the floor. Sugar and a vinegar smell drop there.', ru: 'Нажми на пол. Там появятся сахар и запах уксуса.', labels: ['GAME_RULE'], where: 'spoken', claims: [] },
  sugarSmell: { en: 'Vinegar smell pulls a real fly in.', ru: 'Запах уксуса притягивает настоящую муху.', labels: ['REAL'], where: 'spoken', claims: ['neuro-vinegar-attraction-dm5'] },
  // said only after the motor.mn9 event (B1)
  sugarTaste: { en: 'Flies taste with their feet and their mouth. Sweet! Out comes the tongue.', ru: 'Мухи пробуют вкус лапками и ртом. Сладко! Хоботок-язычок выдвигается.', labels: ['REAL'], where: 'spoken', claims: ['neuro-fact-taste-feet-proboscis', 'neuro-sugar-taste-mn9-feeding'] },
  sugarModel: { en: 'Our model fly finds the way. How it steers to a smell is our model.', ru: 'Наша модель мушки находит дорогу. Как она поворачивает на запах — это наша модель.', labels: ['MODEL'], where: 'pad', claims: ['neuro-navigation-is-model'] },
  // stage danger: the yuck drop (never a ⚡; the lab method is named once, under the fold)
  dangerStart: { en: 'Orange is a made-up smell. Tap the yuck drop when it comes!', ru: 'Оранжевый запах выдуманный. Нажми на «фу»-каплю, когда он придёт!', labels: ['FICTION', 'GAME_RULE'], where: 'spoken', claims: ['neuro-made-up-smells'] },
  dangerHit: { en: 'A yucky taste with a smell teaches a fly: stay away from that smell!', ru: 'Противный вкус вместе с запахом учит мушку: держись подальше от этого запаха!', labels: ['REAL'], where: 'spoken', claims: ['flypet-bitter-ppl1'] },
  dangerCells: { en: 'Another dopamine group says "danger".', ru: 'Другая группа дофаминовых клеток говорит «опасно».', labels: ['REAL', 'MODEL'], where: 'result', claims: ['neuro-pam-reward-ppl1-punish', 'neuro-ppl1-model-note'] },
  // the count itself is dangerResultLine(): the honest number of choices that avoided Orange
  dangerResult: { en: 'Our model fly stayed away from Orange {n} times out of 6.', ru: 'Наша модель мушки обошла оранжевый запах {n} из 6 раз.', labels: ['MODEL'], where: 'spoken', claims: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'] },
  dangerFold: { en: 'Real labs often use an electric shock for "danger" lessons (Tully & Quinn 1985). A bitter taste works too (Das et al. 2014). In Fly School it is a yucky taste.', ru: 'В настоящих лабораториях для уроков «опасность» часто используют удар током (Tully & Quinn 1985). Горький вкус тоже работает (Das et al. 2014). В Школе мушки это противный вкус.', labels: ['REAL', 'GAME_RULE'], where: 'fold', claims: ['neuro-tmaze-performance-index', 'flypet-bitter-ppl1'] },
  // stage groom: the puff
  groomStart: { en: 'Tap the puff. Air blows on the antennae.', ru: 'Нажми на «пых». Воздух дует на усики.', labels: ['GAME_RULE'], where: 'spoken', claims: [] },
  groomReal: { en: 'Air on the antennae makes a real fly clean them. Nobody taught it.', ru: 'Воздух на усиках заставляет настоящую муху их чистить. Этому её никто не учил.', labels: ['REAL'], where: 'spoken', claims: ['neuro-johnston-organ-puff', 'neuro-antennal-grooming-innate'] },
  // stage brake: the APL switch. No line may say the brake "helped" or "caused" a result (C3)
  brakeStart: { en: 'This switch turns the brake cell on and off. Try the lesson both ways.', ru: 'Этот переключатель включает и выключает клетку-тормоз. Попробуй урок и так, и так.', labels: ['REAL', 'GAME_RULE'], where: 'spoken', claims: ['neuro-apl-sparse-code'] },
  brakeReal: { en: 'A brake cell keeps only a few smell cells busy, so smells stay apart.', ru: 'Клетка-тормоз оставляет занятыми лишь немного клеток запаха, и запахи не путаются.', labels: ['REAL'], where: 'spoken', claims: ['neuro-apl-sparse-code'] },
  brakeOff: { en: 'Brake off: many more cells light up, so Blue and Teal are harder for the fly to tell apart.', ru: 'Тормоз выключен: светится гораздо больше клеток, и мушке труднее отличить Синий от Бирюзового.', labels: ['REAL', 'MODEL'], where: 'spoken', claims: ['neuro-apl-off-similar-smells', 'neuro-apl-off-thousands-kc'] },
  // the rows themselves are brakeRowLine(): {state} = on / off
  brakeRow: { en: 'Brake {state}: our model fly went to Blue {n} times out of 6.', ru: 'Тормоз {state}: наша модель мушки пошла к Синему {n} из 6 раз.', labels: ['MODEL'], where: 'result', claims: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'] },
  brakeSame: { en: 'This time our model fly did about the same both ways. Six tries are not many: real labs test about 100 flies at once.', ru: 'В этот раз наша модель мушки справилась примерно одинаково. Шесть попыток — это мало: в настоящих лабораториях проверяют сразу около 100 мух.', labels: ['MODEL'], where: 'spoken', claims: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'] },
  // ---- levels 3 and 4: said once, in the lab (S14)
  lvl3: { en: 'Five different lessons! New wing colours.', ru: 'Пять разных уроков! Новые цвета крыльев.', labels: ['GAME_RULE'], where: 'spoken', claims: ['flypet-levels'] },
  lvl4: { en: "All seven lessons! A scientist's coat for your robot fly.", ru: 'Все семь уроков! Халат учёного для твоей мухи-робота.', labels: ['GAME_RULE'], where: 'spoken', claims: ['flypet-levels'] },
  // ---- field skills: shown in the game tab ("?" chip of the pet), never in the lab
  sniffWhy: { en: 'Your robot points to your goal. That is a game rule. Real flies follow smells to food.', ru: 'Робот показывает на твою цель. Это правило игры. Настоящие мухи идут на запах к еде.', labels: ['GAME_RULE', 'REAL'], where: 'field', claims: ['flypet-field-rules', 'neuro-vinegar-attraction-dm5'] },
  carefulWhy: { en: 'Monster near: your robot stays close to your helmet. A game rule.', ru: 'Рядом монстр: робот держится поближе к шлему. Это правило игры.', labels: ['GAME_RULE'], where: 'field', claims: ['flypet-field-rules'] },
} as const satisfies Record<string, FlyLine>;
export type FlyLineId = keyof typeof FLY_LINES;

/** The count said in stage `danger`: n = the choices that went to the other arm, so it matches the pictures. */
export function dangerResultLine(lang: 'en' | 'ru', n: number): string { return FLY_LINES.dangerResult[lang].replace('{n}', String(n)); }
/** One result row of stage `brake`: the switch state of that run and its honest count. */
export function brakeRowLine(lang: 'en' | 'ru', on: boolean, n: number): string {
  const state = lang === 'ru' ? (on ? 'вкл' : 'выкл') : on ? 'on' : 'off';
  return FLY_LINES.brakeRow[lang].replace('{state}', state).replace('{n}', String(n));
}

/** Names of the controls (aria-label / tooltip only; a child needs no text to finish, FC-02). */
export const FLY_NAMES = {
  school: { en: 'Fly School', ru: 'Школа мушки' },
  jump: { en: 'Lesson 1: the fly jumps', ru: 'Урок 1: мушка прыгает' },
  drive: { en: 'Lesson 2: steer the fly to the sugar', ru: 'Урок 2: приведи мушку к сахару' },
  blue: { en: 'Lesson 3: teach the fly Blue', ru: 'Урок 3: научи мушку Синему' },
  sugar: { en: 'Lesson: the fly finds sugar by smell', ru: 'Урок: мушка находит сахар по запаху' },
  danger: { en: 'Lesson: stay away from Orange', ru: 'Урок: держись подальше от Оранжевого' },
  groom: { en: 'Lesson: the fly cleans its antennae', ru: 'Урок: мушка чистит усики' },
  brake: { en: 'Lesson: the brake cell', ru: 'Урок: клетка-тормоз' },
  locked: { en: 'Opens after the hatch', ru: 'Откроется после люка' },
  floor: { en: 'Tap the floor', ru: 'Нажми на пол' },
  yuck: { en: 'Yuck drop', ru: '«Фу»-капля' },
  puff: { en: 'Puff of air', ru: '«Пых» воздуха' },
  brakeOn: { en: 'Brake on', ru: 'Тормоз включён' },
  brakeOff: { en: 'Brake off', ru: 'Тормоз выключен' },
  hatch: { en: 'Open the hatch', ru: 'Открой люк' },
  hatchOpen: { en: 'The hatch is open', ru: 'Люк открыт' },
  fwd: { en: 'P9: forward', ru: 'P9: вперёд' },
  left: { en: 'DNa02 left: steer left', ru: 'DNa02 слева: рулить влево' },
  right: { en: 'DNa02 right: steer right', ru: 'DNa02 справа: рулить вправо' },
  back: { en: 'MDN: backwards', ru: 'MDN: назад' },
  ribbon: { en: 'What happens inside the fly', ru: 'Что происходит внутри мушки' },
  real: { en: 'real', ru: 'настоящее' },
  model: { en: 'model', ru: 'модель' },
  rule: { en: 'game rule', ru: 'правило игры' },
} as const satisfies Record<string, { en: string; ru: string }>;

/** S4: words a Fly School line must never use (guilt, waiting, need). Checked by tests/neuro/flyschool.test.ts. */
export const GUILT_EN = /waiting|waits|misses|miss you|lonely|alone|forgot|hungry|sad\b|cry|tired|come back soon/i;
export const GUILT_RU = /жд|скуча|одинок|забыл|голод|груст|плач|устал/i;
/**
 * S12 (stage `danger`): words and pictures a child must never meet. "shock" may appear only under the grown-ups fold.
 * Checked on every line, control name and on the view source by tests/neuro/flyschool.test.ts.
 */
export const HARM_EN = /shock|hurt|pain|punish|zap/i;
export const HARM_RU = /больно|наказ|удар током/i;
