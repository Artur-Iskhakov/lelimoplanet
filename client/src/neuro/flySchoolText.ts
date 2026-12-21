// 🪰 Fly School: EVERY line a child or a grown-up can see or hear on a Fly School screen, in one table (FP-15).
// Each line: EN + RU, its honesty label(s), where it shows, and the science/claims.json ids it stands on.
// `claims` must exist in the registry today; `planned` are the ids of docs/specs/fly-pet.md §10 that the producer adds
// (tests/neuro/little.test.ts checks both lists). Wording follows the science-gate verdict of 2026-12-18:
// "help a real fly steer", never "make it turn"; the weakening line is 🧮 model; no pet lore in the lab.
import { LINES } from './little';

export type FlyLabel = 'REAL' | 'MODEL' | 'GAME_RULE' | 'FICTION';
/** spoken = Molly says it (and it is captioned); pad / strip / result = always visible there; fold = under "For grown-ups" */
export type FlyWhere = 'spoken' | 'pad' | 'strip' | 'result' | 'fold';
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
} as const satisfies Record<string, FlyLine>;
export type FlyLineId = keyof typeof FLY_LINES;

/** Names of the controls (aria-label / tooltip only; a child needs no text to finish, FC-02). */
export const FLY_NAMES = {
  school: { en: 'Fly School', ru: 'Школа мушки' },
  jump: { en: 'Lesson 1: the fly jumps', ru: 'Урок 1: мушка прыгает' },
  drive: { en: 'Lesson 2: steer the fly to the sugar', ru: 'Урок 2: приведи мушку к сахару' },
  blue: { en: 'Lesson 3: teach the fly Blue', ru: 'Урок 3: научи мушку Синему' },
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
