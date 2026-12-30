// 🪱 Worm Lab: every word on the page, EN and RU. A science line names its claim ids (science/claims.json, checked by
// tests/worm/text.test.ts); [] = plain UI. Simple words: young children read or hear them.
import type { Group, Guess, Mode, What } from './game';
import type { Reaction } from './brain';
import type { Round, Who } from './duel';
import type { Most, SmellPart } from './smell';
export type Lang = 'en' | 'ru';
export interface Line { en: string; ru: string; claims: readonly string[] }
const ui = (en: string, ru: string): Line => ({ en, ru, claims: [] });
const sci = (en: string, ru: string, ...claims: string[]): Line => ({ en, ru, claims });

export const T = {
  title: ui('Worm Lab', 'Лаборатория червя'),
  sub: sci('A tiny worm with only 302 nerve cells', 'Крошечный червь: всего 302 нервные клетки', 'worm-302-neurons'),
  loading: ui('Waking up the worm…', 'Будим червя…'),
  loadError: ui('The worm did not load. Try again!', 'Червь не загрузился. Попробуй ещё раз!'),
  retry: ui('Try again', 'Ещё раз'),
  back: ui('Back to the plaza', 'Назад на площадь'),
  blocked: ui('Go back to the game tab!', 'Вернись на вкладку с игрой!'),
  sound: ui('Read aloud', 'Читать вслух'), calm: ui('Calm lights', 'Спокойный свет'), lang: ui('Русский', 'English'),
  zoomIn: ui('Look closer', 'Ближе'), zoomOut: ui('See the dish', 'Вся чашка'),
  about: ui('For grown-ups: what is real here?', 'Для взрослых: что здесь настоящее?'), close: ui('Close', 'Закрыть'),
  touchHead: ui('Touch the front', 'Тронь спереди'), touchTail: ui('Touch the back', 'Тронь сзади'),
  watch: ui('Watch the worm!', 'Смотри на червя!'),
  // touch
  touchStart: ui('Touch the worm! Try the front and the back.', 'Тронь червя! Попробуй спереди и сзади.'),
  sawBack: sci('Front touched: the worm backs up. Our model sent the signal along its real wiring map!', 'Тронули спереди: червь пятится. Наша модель пустила сигнал по настоящей карте его связей!', 'worm-touch-reflex', 'worm-graded-model', 'worm-wiring-map'),
  sawFaster: sci('Back touched: the worm hurries forward!', 'Тронули сзади: червь спешит вперёд!', 'worm-touch-reflex', 'worm-graded-model'),
  touchDone: sci('A few nerve cells feel the touch and choose which way to go.', 'Несколько нервных клеток чувствуют касание и выбирают, куда ползти.', 'worm-touch-cells', 'worm-switch-cells'),
  // laser
  laserPick: ui('Pick one picture to switch it off!', 'Выбери картинку, чтобы её выключить!'),
  laserStart: sci('Scientists found out this way what a nerve cell does. Pick another picture!', 'Так учёные узнавали, что делает нервная клетка. Выбери другую картинку!', 'worm-laser-method'),
  laserSafe: sci('This is a computer worm. Nobody is hurt. Never point a real laser at eyes, people or animals!', 'Это компьютерный червь. Никому не больно. Никогда не свети настоящим лазером в глаза, на людей и животных!', 'worm-lab-rules'),
  askHead: ui('What will it do if you touch the front?', 'Что он сделает, если тронуть спереди?'),
  askTail: ui('What will it do if you touch the back?', 'Что он сделает, если тронуть сзади?'),
  nowHead: ui('Now touch the front and look!', 'Теперь тронь спереди и смотри!'),
  nowTail: ui('Now touch the back and look!', 'Теперь тронь сзади и смотри!'),
  hit: ui('You knew it!', 'Ты угадал!'), miss: ui('Surprise! That is how scientists learn.', 'Сюрприз! Так учёные и узнают новое.'),
  fresh: ui('Switch all cells on', 'Включить все клетки'),
  laserDone: ui('Three experiments done. You work like a real scientist!', 'Три опыта готовы. Ты работаешь как настоящий учёный!'),
  whyFront: sci('Its front feelers are off, so it did not feel the touch.', 'Передние датчики выключены: он не почувствовал касание.', 'worm-touch-cells'),
  whyRear: sci('Its back feelers are off, so it did not feel the touch.', 'Задние датчики выключены: он не почувствовал касание.', 'worm-touch-cells'),
  whyBackward: sci('It felt the touch and stopped. But the back-up switch is off.', 'Он почувствовал и остановился. Но «задний ход» выключен.', 'worm-switch-cells'),
  whyForward: sci('It felt the touch. But the go-forward switch is off.', 'Он почувствовал касание. Но «передний ход» выключен.', 'worm-switch-cells'),
  // detective
  caseStart: ui('Mystery computer worm! One part is switched off. Touch both ends!', 'Загадочный компьютерный червь! Одна часть выключена. Тронь с двух сторон!'),
  casePick: ui('Which part is switched off? Tap its picture!', 'Какая часть выключена? Нажми на картинку!'),
  caseNo: ui('Not this one. Look at the clues again!', 'Не эта. Посмотри на подсказки ещё раз!'),
  caseYes: ui('Case solved!', 'Дело раскрыто!'),
  caseNext: ui('Next mystery', 'Новая загадка'),
  caseDone: ui('Two mysteries solved. Great detective work!', 'Две загадки решены. Отличная работа, детектив!'),
  clueHead: ui('Front', 'Спереди'), clueTail: ui('Back', 'Сзади'), clueCrawl: ui('By itself', 'Сам'),
  crawlsYes: ui('crawls', 'ползёт'), crawlsNo: ui('only its head moves', 'двигает только головой'),
  // map
  mapStart: sci('These are the shapes of its nerve cells. Tap the dots and meet 5 cells!', 'Это формы его нервных клеток. Нажимай на точки и познакомься с пятью!', 'worm-cell-shapes', 'worm-302-neurons'),
  mapDone: ui('You met 5 cells. Each one has its own name!', 'Ты познакомился с пятью клетками. У каждой своё имя!'),
  partHead: ui('Head', 'Голова'), partMid: ui('Middle', 'Середина'), partTail: ui('Tail', 'Хвост'),
  mapLinks: sci('connected to', 'соединена с', 'worm-wiring-map'),
  mapNone: sci('Our map has no wires for this cell.', 'На нашей карте у этой клетки нет проводов.', 'worm-wiring-map'),
  kindS: ui('feels', 'чувствует'), kindI: ui('passes signals on', 'передаёт сигналы'), kindM: ui('moves muscles', 'двигает мышцы'),
  pickCell: ui('Tap a dot', 'Нажми на точку'),
  watch2: ui('Watch them crawl!', 'Смотри, как они ползут!'),
  // smell school
  smellStart: sci('20 computer worms and two foods. Watch where they go!', '20 компьютерных червей и две еды. Смотри, куда они поползут!', 'worm-lab-rules'),
  smellSaw: sci('Most went to the purple food. They like its smell!', 'Больше червей пошло к фиолетовой еде. Им нравится её запах!', 'worm-smell-learning', 'worm-smell-model'),
  smellTeach: sci('But this food makes worms ill. Show our computer worms what happens!', 'Но от этой еды черви болеют. Покажи нашим компьютерным червям, что будет!', 'worm-smell-learning'),
  smellEat: sci('Oh no, tummy ache! They are computer worms: nobody is hurt.', 'Ой, болит живот! Это компьютерные черви: никому не больно.', 'worm-lab-rules'),
  smellAsk: ui('They feel better. Where will most worms go now?', 'Им уже лучше. Куда теперь поползёт больше червей?'),
  smellLearned: sci('They remembered! That smell came with a tummy ache.', 'Они запомнили! С этим запахом пришла боль в животе.', 'worm-smell-learning', 'worm-smell-model'),
  smellOff: sci('How do they learn it? Switch one part off and try again!', 'Как они учатся? Выключи одну часть и попробуй ещё раз!', 'worm-smell-cells'),
  smellCut: ui('Now this part is off. Let these worms choose first!', 'Теперь эта часть выключена. Пусть сначала эти черви выберут!'),
  smellGive: ui('Now give them the same lesson!', 'Теперь дай им тот же урок!'),
  whyNose: sci('Their nose cells are off. Now they like both foods the same.', 'Клетки носа выключены. Теперь им всё равно, какая еда.', 'worm-smell-cells', 'worm-smell-model'),
  whyTeacher: sci('The teacher cells are off. Nobody told the brain: remember this!', 'Клетки-учителя выключены. Никто не сказал мозгу: запомни!', 'worm-smell-cells', 'worm-smell-model'),
  whyLink: sci('The link cells are off. The lesson did not get through.', 'Клетки-связные выключены. Урок не дошёл.', 'worm-smell-cells', 'worm-smell-model'),
  smellDone: ui('Two lessons done. Try the other parts too!', 'Два урока готовы. Попробуй и другие части!'),
  goChoose: ui('Let them choose', 'Пусть выбирают'), goTaste: ui('Feed the worms', 'Покормить червей'), goAgain: ui('New worms', 'Новые черви'),
  before: ui('Before', 'До урока'), after: ui('After', 'После урока'), steer: ui('Turns the head', 'Поворот головы'),
  // fly or worm?
  duelNext: ui('Next question', 'Дальше'), duelAgain: ui('Play again', 'Ещё раз'),
  duelDone: sci('So different, and both can learn!', 'Такие разные, а учиться умеют оба!', 'worm-smell-learning', 'neuro-fact-one-trial-learning'),
  likes: ui('likes the smell', 'запах нравится'), avoids: ui('stays away', 'обходит запах'),
  notSize: ui('The pictures are not real size.', 'Размеры на картинках не настоящие.'),
  bothPlain: sci('Both! A fly and a worm can learn that a smell is bad.', 'Оба! И муха, и червь могут запомнить плохой запах.', 'worm-smell-learning', 'neuro-fact-one-trial-learning'),
  dotIs: ui('1 dot = 1,000 nerve cells', '1 точка = 1000 нервных клеток'),
  signal: ui('Signals now', 'Сигналы сейчас'),
  muscles: ui('Body', 'Тело'),
} as const satisfies Record<string, Line>;
export type LineId = keyof typeof T;

export const MODE_NAME: Record<Mode, Line> = {
  touch: ui('Touch', 'Касание'), laser: ui('Laser', 'Лазер'), detective: ui('Detective', 'Детектив'), map: ui('Nerve map', 'Карта нервов'),
  smell: ui('Smell school', 'Запахи'), duel: ui('Fly or worm?', 'Муха, червь?'),
};
export const GROUP_NAME: Record<Group, Line & { cells: string }> = {
  front: { ...sci('Front feelers', 'Передние датчики', 'worm-touch-cells'), cells: 'ALM AVM' },
  rear: { ...sci('Back feelers', 'Задние датчики', 'worm-touch-cells'), cells: 'PLM' },
  backward: { ...sci('Back-up switch', 'Задний ход', 'worm-switch-cells'), cells: 'AVA AVD' },
  forward: { ...sci('Go-forward switch', 'Передний ход', 'worm-switch-cells'), cells: 'AVB PVC' },
};
export const GUESS_NAME: Record<Guess, Line> = { back: ui('Backs up', 'Попятится'), faster: ui('Hurries forward', 'Поспешит вперёд'), stay: ui('Will not run away', 'Не убежит') };
export const WHAT_NAME: Record<What, Line> = { back: ui('backs up', 'пятится'), faster: ui('hurries forward', 'спешит вперёд'), stop: ui('stops', 'остановился'), none: ui('no answer', 'не ответил') };
export const WHY: Record<Group, LineId> = { front: 'whyFront', rear: 'whyRear', backward: 'whyBackward', forward: 'whyForward' };

export const SMELL_NAME: Record<SmellPart, Line & { cells: string }> = {
  nose: { ...sci('Nose', 'Нос', 'worm-smell-cells'), cells: 'AWB AWC' },
  teacher: { ...sci('Teacher', 'Учитель', 'worm-smell-cells'), cells: 'ADF' },
  link: { ...sci('Link', 'Связной', 'worm-smell-cells'), cells: 'RIA' },
};
export const MOST_NAME: Record<Most, Line> = { purple: ui('Purple food', 'К фиолетовой'), half: ui('Half and half', 'Поровну'), green: ui('Green food', 'К зелёной') };
export const SMELL_WHY: Record<SmellPart, LineId> = { nose: 'whyNose', teacher: 'whyTeacher', link: 'whyLink' };
export const WHO_NAME: Record<Who, Line> = { fly: ui('Fly', 'Муха'), both: ui('Both', 'Оба'), worm: ui('Worm', 'Червь') };
export const DUEL_ASK: Record<Round, Line> = {
  shadow: ui('A big shadow comes fast. Who jumps away?', 'Быстро растёт большая тень. Кто отпрыгнет?'),
  cells: ui('Who has fewer nerve cells?', 'У кого меньше нервных клеток?'),
  lesson: ui('A smell comes with something yucky. Who remembers it?', 'Вместе с запахом было что-то неприятное. Кто это запомнит?'),
  sleep: ui('Who can sleep?', 'Кто умеет спать?'),
};
export const DUEL_TELL: Record<Round, Line> = {
  shadow: sci('The fly! It sees the shadow and jumps. The worm has no eyes.', 'Муха! Она видит тень и прыгает. У червя нет глаз.', 'neuro-giant-fiber-escape-reflex', 'worm-no-eyes'),
  cells: sci('The worm: only 302! The fly brain has about 140,000.', 'У червя: всего 302! В мозге мухи их около 140 000.', 'worm-302-neurons', 'neuro-fact-140k-neurons-poppy-seed'),
  lesson: sci('Both! We gave our two brain models a bad-smell lesson.', 'Оба! Мы дали урок с плохим запахом двум нашим моделям мозга.', 'worm-smell-learning', 'neuro-fact-one-trial-learning', 'worm-smell-model', 'neuro-learning-rule-model'),
  sleep: sci('Both! Flies sleep at night. Young worms sleep before they change skin.', 'Оба! Мухи спят ночью. Молодые черви спят перед сменой кожи.', 'worm-fly-sleep'),
};

/** Real laser experiments next to our model (shown for grown-ups; the same rows are the test tests/worm/chalfie.test.ts). */
export interface ChalfieRow { kill: readonly string[]; head: Reaction['what'][]; tail: Reaction['what'][]; real: { en: string; ru: string }; misses?: 'head' | 'tail' }
export const CHALFIE: readonly ChalfieRow[] = [
  { kill: [], head: ['back'], tail: ['faster'], real: { en: 'front: backs up; back: goes forward', ru: 'спереди: пятится; сзади: идёт вперёд' } },
  { kill: ['ALM', 'AVM'], head: ['none'], tail: ['faster'], real: { en: 'does not feel the front', ru: 'не чувствует спереди' } },
  { kill: ['PLM'], head: ['back'], tail: ['none'], real: { en: 'does not feel the back', ru: 'не чувствует сзади' } },
  { kill: ['PVC'], head: ['back'], tail: ['none'], real: { en: 'no answer to a touch at the back; crawls normally', ru: 'не отвечает на касание сзади; ползает нормально' } },
  { kill: ['AVD', 'AVM'], head: ['none'], tail: ['faster'], real: { en: 'no answer to a touch at the front; crawls normally', ru: 'не отвечает на касание спереди; ползает нормально' } },
  { kill: ['AVA'], head: ['back'], tail: ['faster'], real: { en: 'answers both, but backs up in an uncoordinated way', ru: 'отвечает на оба, но пятится нескладно' } },
  { kill: ['AVA', 'AVD'], head: ['stop', 'none'], tail: ['faster'], real: { en: 'cannot back up; a touch at the front can stop it', ru: 'не может пятиться; касание спереди может остановить' } },
  { kill: ['AVB'], head: ['back'], tail: ['faster'], real: { en: 'answers both, but moves in an irregular, twisted way', ru: 'отвечает на оба, но двигается неровно, изгибаясь' } },
  { kill: ['AVB', 'PVC'], head: ['back'], tail: ['none'], real: { en: 'no answer at the back; no forward wave along the body, only the head can still pull it forward', ru: 'не отвечает сзади; волна вперёд по телу не идёт, вперёд его тянет только голова' } },
  { kill: ['AVD'], head: ['back'], tail: ['faster'], misses: 'head', real: { en: 'an adult still answers at the front, but soon stops answering', ru: 'взрослый ещё отвечает спереди, но быстро перестаёт' } },
  { kill: ['ALM'], head: ['none', 'stop'], tail: ['faster'], misses: 'head', real: { en: 'only a weak answer at the front', ru: 'спереди отвечает слабо' } },
  { kill: ['AVM'], head: ['back'], tail: ['faster'], misses: 'head', real: { en: 'still answers at the front (ALM is enough)', ru: 'спереди всё ещё отвечает (хватает ALM)' } },
];

/** the "For grown-ups" fold */
export const ABOUT: readonly Line[] = [
  sci('Real: who is connected to whom. The map has 279 nerve cells, 6,394 chemical synapse contacts and 890 gap junctions of C. elegans, pieced together from several worms (Varshney et al. 2011, after White et al. 1986). The other 23 cells are drawn without wires: this map leaves them out.',
    'Настоящее: кто с кем соединён. На карте 279 нервных клеток, 6394 контакта химических синапсов и 890 щелевых контактов C. elegans, карта собрана по нескольким червям (Varshney и др. 2011, по White и др. 1986). Ещё 23 клетки нарисованы без проводов: на этой карте их связей нет.', 'worm-wiring-map', 'worm-302-neurons'),
  sci('Drawing: cell shapes come from the OpenWorm 3D atlas. The real worm is about 1 mm long and thinner: we draw it 1.6 times thicker so the cells can be seen.',
    'Рисунок: формы клеток взяты из 3D-атласа OpenWorm. Настоящий червь около 1 мм длиной и тоньше: мы рисуем его в 1,6 раза толще, чтобы было видно клетки.', 'worm-cell-shapes', 'worm-size'),
  sci('Model: how strong each signal is. Every cell follows one simple equation. We chose which contacts excite and which calm, and tuned the strengths so that the healthy worm and most of the laser experiments come out right. No recording of a live worm is played here.',
    'Модель: сила каждого сигнала. Все клетки живут по одному простому уравнению. Мы сами выбрали, какие контакты возбуждают, а какие успокаивают, и подобрали силу так, чтобы совпали здоровый червь и большинство опытов с лазером. Записи живого червя здесь нет.', 'worm-graded-model', 'worm-model-signs'),
  sci('The map is not the whole worm: real signals often go differently from what the wiring map alone predicts (Randi et al. 2023).',
    'Карта это не весь червь: настоящие сигналы часто идут не так, как предсказывает одна только карта (Randi и др. 2023).', 'worm-map-not-territory'),
  sci('Smell school: the parts, and what happens without them, follow real experiments (Zhang et al. 2005, Ha et al. 2010). The wires from Teacher to Link and on to the head-turning cells are on the real map. Without the Teacher cells real worms also like the smell a little less; ours do not. Real worms differ less clearly than ours: after the lesson some tests find that they avoid the bad food, others only that they stop preferring it. The colours are ours; the bad food stands for the germ Pseudomonas aeruginosa PA14.',
    'Уроки запахов: части и то, что бывает без них, взяты из настоящих опытов (Zhang и др. 2005, Ha и др. 2010). Провода от «Учителя» к «Связному» и дальше к клеткам поворота головы есть на настоящей карте. Без клеток-учителей настоящим червям запах нравится чуть меньше, нашим нет. У живых червей разница не такая чёткая: в одних опытах после урока они избегают плохой еды, в других только перестают её предпочитать. Цвета придумали мы; плохая еда изображает микроба Pseudomonas aeruginosa PA14.', 'worm-smell-learning', 'worm-smell-cells', 'worm-smell-model'),
  sci('Fly or worm: three questions are drawings of known facts. In the smell question two models really run: the learning centre of our Neuro Lab fly and the smell route of our worm. In the fly the danger signal is dopamine; in the worm the teacher signal is serotonin. Scientists call the worm\'s sleep a "sleep-like state". The worm has no eyes, but some of its nerve cells sense light. The pictures are not real size: the fly is 2 to 3 mm long, the worm about 1 mm.',
    'Муха или червь: три вопроса это рисунки известных фактов. В вопросе про запах работают две модели: центр обучения мухи из нашей Neuro Lab и путь запаха нашего червя. У мухи сигнал опасности это дофамин, у червя сигнал учителя это серотонин. Сон червя учёные называют «состоянием, похожим на сон». Глаз у червя нет, но некоторые его нервные клетки чувствуют свет. Размеры на картинках не настоящие: муха 2-3 мм длиной, червь около 1 мм.', 'neuro-pam-reward-ppl1-punish', 'worm-smell-cells', 'worm-smell-model', 'worm-fly-sleep', 'worm-no-eyes', 'worm-size', 'neuro-arena-scale'),
];
