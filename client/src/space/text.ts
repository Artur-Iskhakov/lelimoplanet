// 🚀 Space Map: every word on the page, EN and RU. A science line names its claim ids (science/claims.json, checked by
// tests/space/text.test.ts); [] = plain UI. Simple words: young children read or hear them.
import type { Far, Mode } from './game';
import type { Height, WorldId } from './worlds';
export type Lang = 'en' | 'ru';
export interface Line { en: string; ru: string; claims: readonly string[] }
const ui = (en: string, ru: string): Line => ({ en, ru, claims: [] });
const sci = (en: string, ru: string, ...claims: string[]): Line => ({ en, ru, claims });

export const T = {
  title: ui('Space Map', 'Карта космоса'),
  sub: sci('The real planets, where they are today', 'Настоящие планеты там, где они сегодня', 'space-positions'),
  loading: ui('Looking for the planets…', 'Ищем планеты…'),
  loadError: ui('The map did not load. Try again!', 'Карта не загрузилась. Попробуй ещё раз!'),
  retry: ui('Try again', 'Ещё раз'),
  back: ui('Back to the plaza', 'Назад на площадь'), blocked: ui('Go back to the game tab!', 'Вернись на вкладку с игрой!'),
  sound: ui('Read aloud', 'Читать вслух'), calm: ui('Calm lights', 'Спокойный свет'), lang: ui('Русский', 'English'),
  about: ui('For grown-ups: what is real here?', 'Для взрослых: что здесь настоящее?'), close: ui('Close', 'Закрыть'),
  zoomIn: ui('Closer', 'Ближе'), zoomOut: ui('Farther', 'Дальше'), all: ui('Back to the big map', 'Назад к большой карте'),
  fast: ui('Make time fast', 'Ускорить время'), now: ui('Back to now', 'Вернуться в сейчас'),
  // scale plate: always on the screen
  scaleReal: sci('Everything here is its real size', 'Всё здесь настоящего размера', 'space-scale'),
  scaleBig: sci('Distances are real. Planets are drawn bigger:', 'Расстояния настоящие. Планеты нарисованы крупнее:', 'space-scale'),
  // visit
  visitStart: sci('This is where the planets really are now. Pick one and fly!', 'Вот где планеты на самом деле сейчас. Выбери одну и лети!', 'space-positions'),
  visitDone: ui('Five worlds visited. You are a real space traveller!', 'Пять миров пройдено. Ты настоящий космический путешественник!'),
  wide: ui('Size', 'Размер'), day: ui('One day', 'Один день'), year: ui('One year', 'Один год'), orbit: ui('Around Earth', 'Вокруг Земли'), temp: ui('Average', 'В среднем'), surface: ui('Surface', 'Поверхность'),
  light: sci('Sunlight gets here in', 'Свет Солнца летит сюда', 'space-light'),
  pickWorld: ui('Pick a world below', 'Выбери мир внизу'),
  // size
  sizeAsk: sci('Pretend the Sun is a football. How far away is Earth?', 'Представь: Солнце это футбольный мяч. Как далеко Земля?', 'space-ball'),
  sizeYes: sci('Yes! Earth is a crumb, 24 metres away.', 'Да! Земля это крошка в 24 метрах от мяча.', 'space-ball'),
  sizeNo: sci('Surprise! Earth is a crumb, 24 metres away.', 'Сюрприз! Земля это крошка в 24 метрах от мяча.', 'space-ball'),
  sizeReal: sci('Now all is real size. The planets are too small to see! Find Earth.', 'Теперь всё настоящего размера. Планет не видно! Найди Землю.', 'space-scale'),
  sizeCloser: ui('10 times closer. Still tiny! Go on.', 'В 10 раз ближе. Всё ещё крошечная! Дальше.'),
  sizeMoon: ui('Look, there is the Moon too! Go on.', 'Смотри, вот и Луна! Дальше.'),
  sizeBall: ui('Now it is a small ball. Once more!', 'Теперь это маленький шарик. Ещё разок!'),
  sizeDone: sci('Here is our home! Space is almost all empty.', 'Вот наш дом! Космос почти весь пустой.', 'space-ball', 'space-scale'),
  closer10: ui('10 times closer', 'В 10 раз ближе'), again: ui('Again', 'Ещё раз'),
  away: ui('to Earth', 'до Земли'),
  // jump
  jumpStart: sci('Where do you want to jump? Let us pretend! Real astronauts need a spacesuit there.', 'Где ты хочешь прыгнуть? Это понарошку! Настоящим космонавтам там нужен скафандр.', 'space-suit'),
  jumpAsk: ui('How high will you jump there?', 'Как высоко ты там прыгнешь?'),
  jumpGo: ui('Jump!', 'Прыжок!'),
  jumpYes: ui('You knew it!', 'Верно!'), jumpNo: ui('Surprise! Now you know.', 'Сюрприз! Теперь ты знаешь.'),
  jumpWeak: sci('This world pulls you down less than Earth does.', 'Этот мир тянет тебя вниз слабее, чем Земля.', 'space-jump', 'space-facts'),
  jumpVenus: sci('Venus pulls you down almost like Earth.', 'Венера тянет вниз почти как Земля.', 'space-jump', 'space-facts'),
  jumpMercury: sci('Small Mercury pulls you just like Mars!', 'Маленький Меркурий тянет так же, как Марс!', 'space-jump', 'space-facts'),
  jumpMore: ui('Pick another world!', 'Выбери другой мир!'),
  jumpDone: ui('Three worlds, three jumps. Super! At home, never jump from high places.', 'Три мира, три прыжка. Супер! Дома никогда не прыгай с высоты.'),
  jumpEarth: ui('Earth', 'Земля'), inAir: ui('in the air', 'в воздухе'), sec: ui('s', 'с'),
  // mars
  marsStart: sci('Choose a launch day. The flight takes many months, and Mars keeps moving!', 'Выбери день старта. Лететь много месяцев, а Марс не стоит на месте!', 'space-hohmann'),
  marsLaunch: ui('LAUNCH', 'СТАРТ'), marsDay: ui('Launch day', 'День старта'),
  marsFly: ui('We are flying! Look at Mars.', 'Летим! Смотри на Марс.'),
  marsMissAhead: ui('Mars is not here! It has already gone past.', 'Марса здесь нет! Он уже проехал дальше.'),
  marsMissBehind: ui('Mars is not here yet! We came too early.', 'Марса здесь ещё нет! Мы прилетели слишком рано.'),
  marsHint: ui('The dotted ring shows where Mars will be. Move the day until they meet!', 'Пунктирный круг: где будет Марс. Двигай день, пока они не встретятся!'),
  marsHit: sci('We met Mars! Real rockets wait for the right day too.', 'Мы встретили Марс! Настоящие ракеты тоже ждут нужного дня.', 'space-window', 'space-hohmann', 'space-rules'),
  marsRetry: ui('Choose another day', 'Выбрать другой день'),
  marsFar: ui('from Mars', 'до Марса'),
  marsEarth: ui('earlier', 'раньше'), marsLate: ui('later', 'позже'),
  marsTook: ui('Flight', 'Полёт'), days: ui('days', 'дней'),
  marsScale: ui('The rocket is drawn much, much bigger.', 'Ракета нарисована намного, намного крупнее.'),
} as const satisfies Record<string, Line>;
export type LineId = keyof typeof T;

export const MODE_NAME: Record<Mode, Line> = { visit: ui('Fly', 'Полёт'), size: ui('Real size', 'Размер'), jump: ui('Jump', 'Прыжок'), mars: ui('To Mars!', 'На Марс!') };
export const WORLD_NAME: Record<WorldId, Line> = {
  sun: ui('Sun', 'Солнце'), mercury: ui('Mercury', 'Меркурий'), venus: ui('Venus', 'Венера'), earth: ui('Earth', 'Земля'), moon: ui('Moon', 'Луна'), mars: ui('Mars', 'Марс'),
  jupiter: ui('Jupiter', 'Юпитер'), saturn: ui('Saturn', 'Сатурн'), uranus: ui('Uranus', 'Уран'), neptune: ui('Neptune', 'Нептун'), pluto: ui('Pluto', 'Плутон'),
};
/** what Molly says when you arrive */
export const HELLO: Record<WorldId, Line> = {
  sun: sci('The Sun is a star. All the planets go around it. Never look at the real Sun: it can hurt your eyes.', 'Солнце это звезда. Все планеты летают вокруг него. Никогда не смотри на настоящее Солнце: это вредно для глаз.', 'space-hello', 'space-sun-eyes'),
  mercury: sci('Mercury is the smallest planet and the closest to the Sun.', 'Меркурий самая маленькая планета и самая близкая к Солнцу.', 'space-hello'),
  venus: sci('Venus is the hottest planet. Its thick air keeps the heat in.', 'Венера самая горячая планета. Густой воздух держит тепло.', 'space-hello'),
  earth: sci('Earth is our home. It is the only world where we know life.', 'Земля наш дом. Только здесь мы точно знаем, что есть жизнь.', 'space-hello'),
  moon: sci('The Moon goes around Earth. Twelve people have walked on it.', 'Луна летает вокруг Земли. По ней ходили двенадцать человек.', 'space-hello'),
  mars: sci('Mars is a cold desert. Rusty dust makes it red.', 'Марс это холодная пустыня. Красный он от ржавой пыли.', 'space-hello'),
  jupiter: sci('Jupiter is the biggest planet. Its red spot is a giant storm.', 'Юпитер самая большая планета. Красное пятно это огромная буря.', 'space-hello'),
  saturn: sci('The rings of Saturn are pieces of ice and rock.', 'Кольца Сатурна это куски льда и камня.', 'space-hello'),
  uranus: sci('Uranus spins lying on its side.', 'Уран крутится лёжа на боку.', 'space-hello'),
  neptune: sci('Neptune is the planet farthest from the Sun.', 'Нептун самая далёкая от Солнца планета.', 'space-hello'),
  pluto: sci('Pluto is a dwarf planet. It is smaller than our Moon.', 'Плутон это карликовая планета. Он меньше нашей Луны.', 'space-hello'),
};
export const FAR_NAME: Record<Far, Line> = { table: ui('On the same table', 'На том же столе'), room: ui('Across the room', 'В другом углу комнаты'), street: ui('Across the playground', 'На другом конце площадки') };
export const HEIGHT_NAME: Record<Height, Line> = { box: ui('Like a box', 'Как коробка'), table: ui('Like a table', 'Как стол'), door: ui('Like a door', 'Как дверь'), giraffe: ui('Like a giraffe', 'Как жираф') };

/** Real launches that reached Mars, next to the best day of our model (shown to grown-ups; tested in tests/space/flight.test.ts). */
export const LAUNCHES: readonly { name: string; day: string }[] = [
  { name: 'Viking 1', day: '1975-08-20' }, { name: 'Mars Global Surveyor', day: '1996-11-07' }, { name: 'Mars Pathfinder', day: '1996-12-04' }, { name: 'Mars Odyssey', day: '2001-04-07' },
  { name: 'Spirit', day: '2003-06-10' }, { name: 'Mars Reconnaissance Orbiter', day: '2005-08-12' }, { name: 'Phoenix', day: '2007-08-04' }, { name: 'Curiosity', day: '2011-11-26' },
  { name: 'MAVEN', day: '2013-11-18' }, { name: 'InSight', day: '2018-05-05' }, { name: 'Perseverance', day: '2020-07-30' },
];

/** the "For grown-ups" fold */
export const ABOUT: readonly Line[] = [
  sci('Real: where the Sun, the planets, Pluto, our Moon and the four big moons of Jupiter are, for the date on the screen. The page computes it with Astronomy Engine; we compared it with the NASA JPL ephemeris DE421 on six dates from 1969 to 2045, and the planets, Pluto and our Moon were less than 1/30 of a degree off. The moons of Jupiter were not part of this check. The 5,044 stars are real too, down to magnitude 6.',
    'Настоящее: где находятся Солнце, планеты, Плутон, наша Луна и четыре больших спутника Юпитера в день, который показан на экране. Страница считает это библиотекой Astronomy Engine; мы сравнили её с эфемеридами NASA JPL DE421 на шесть дат с 1969 по 2045 год, для планет, Плутона и нашей Луны разница меньше 1/30 градуса. Спутники Юпитера в эту проверку не входили. 5044 звезды тоже настоящие, до звёздной величины 6.', 'space-positions', 'space-stars'),
  sci('Real: sizes, gravity, days, years and temperatures (NASA Planetary Fact Sheet). Distances on the map are never squeezed. On the big map the planets are drawn up to 1,500 times bigger and the Sun up to 20 times bigger, or nobody could see them. The plate on the screen always says how much. Near a world everything is its real size.',
    'Настоящее: размеры, притяжение, дни, годы и температуры (NASA Planetary Fact Sheet). Расстояния на карте никогда не сжаты. На большой карте планеты нарисованы крупнее, до 1500 раз, а Солнце до 20 раз, иначе их не видно. Табличка на экране всегда говорит, во сколько раз. Рядом с планетой всё настоящего размера.', 'space-facts', 'space-scale'),
  sci('Made from real space pictures and height data: the maps on the worlds. On Venus and the giant planets you see clouds, not ground. Maps by Solar System Scope (solarsystemscope.com, CC BY 4.0) from NASA pictures; we made some colours calmer and added clouds to Earth. Pluto: NASA, Johns Hopkins APL, Southwest Research Institute and USGS. Gaps in the maps are filled by drawing, many colours are a little stronger than in real life, and the south of Pluto is one plain colour because it was dark there when New Horizons flew past in 2015. Clouds and storms are from the day of the photos, not from today. Venus and the Sun show stronger patterns than our eyes would see. The colour of Pluto and the pale blue of Uranus and Neptune are set by us. The rings of Saturn and the four big moons of Jupiter are drawn.',
    'Сделано по настоящим космическим снимкам и данным о высотах: карты миров. На Венере и планетах-гигантах видны облака, а не поверхность. Карты сделал Solar System Scope (solarsystemscope.com, CC BY 4.0) по снимкам NASA; мы сделали часть цветов спокойнее и добавили Земле облака. Плутон: NASA, Johns Hopkins APL, Southwest Research Institute и USGS. Пробелы на картах дорисованы, многие цвета немного ярче, чем на самом деле, а юг Плутона одного цвета, потому что там было темно, когда New Horizons пролетал мимо в 2015 году. Облака и бури там такие, как в день съёмки, а не сегодня. Узоры на Венере и Солнце сильнее, чем увидел бы глаз. Цвет Плутона и бледно-голубой цвет Урана и Нептуна подобрали мы. Кольца Сатурна и четыре больших спутника Юпитера нарисованы.', 'space-surfaces'),
  sci('Model: the flight. The rocket coasts along half an ellipse around the Sun (a Hohmann transfer), without steering. The game counts it as a meeting when Mars is within 12 degrees, seen from the Sun. That can still be about 50 million km; a real spacecraft must aim much better. The jump is a model too: the same push as for a 30 cm jump on Earth, without air and without a heavy suit.',
    'Модель: полёт. Ракета летит по инерции вдоль половины эллипса вокруг Солнца (перелёт Гомана) и не подруливает. Игра засчитывает встречу, если для наблюдателя на Солнце Марс и ракета ближе 12 градусов. Это может быть около 50 миллионов км; настоящий аппарат должен целиться намного точнее. Прыжок тоже модель: такой же толчок, как для прыжка на 30 см на Земле, без воздуха и без тяжёлого скафандра.', 'space-hohmann', 'space-jump', 'space-rules'),
  sci('Made up: Leo Planet and Libi. They belong to our story, so they are not on this map.',
    'Выдумано: Leo Planet и Libi. Они из нашей истории, поэтому на этой карте их нет.', 'space-leo'),
];
