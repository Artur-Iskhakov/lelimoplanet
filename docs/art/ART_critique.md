# Leo Planet 3D: критика концептов Gemini и план правок (art bible v0.1)

Основание: 3 контакт-листа, полноразмерные файлы (19 шт., включая вторую версию Molly в розовом костюме с тёмными волосами и очками, `...ss3...` не путать с blonde-версией `r0pd83`), ART_PROMPTS_GEMINI.md, molly-sheet.jpg. Файлы репозитория не менялись.

## Общий вердикт
Стиль A (stylized-real) выбран верно: он единственный, где читается силуэт и цвет на расстоянии. Но концепты сейчас "красивее, чем соберёт Chromebook": стеклянные шлемы с отражениями, мех, голограммы из тысяч точек, мягкая глубина резкости, ходовые AO-тени. Нужно разделить "референс настроения" и "то, что строим". Главные риски: (1) все герои на одном силуэте, (2) здания-"коробки", (3) шлем Fernando, (4) муха-экспонат с анатомическими ошибками, (5) два разных ринг-мунa и неба между вариантами плазы.

## 1. Плаза: стили A / B / C
- **A (работает).** Яркая палитра, ясные цветовые зоны по наукам, золотая звезда как якорь взгляда. Для 5-летнего читается мгновенно: "цветные домики, ракета". Для взрослого: слишком "игрушечный городок", мало архитектурной идеи.
- **B (почти не отличается от A).** Те же здания, та же композиция; добавлены только грязь на плитах и более тусклый шлем у Finn. Как решение это не вариант, а A с фильтром. Для Finn B даёт "потрёпанный реализм" (кабели, износ), который ломает дружелюбие 5+. Отклонить, взять у B только идею лёгкого weathering (процедурная грязь на подошвах/низе зданий).
- **C (диорама).** Самый отличный: текстура бумаги/картона, смещённый тон. Но кольцевая планета "вклеена" как плоский спрайт, нет глубины. Для 3D-сборки это самый дешёвый путь (ортографика, плоские цвета, запечённый свет), но разрыв с героями A/B слишком большой.
- **Здания-коробки (подтверждаю).** 8 блоков одной формы (скруглённый куб + дверь + купол-колпак) различаются только цветом. Сила-взгляд "по науке" теряется: энергия, химия, нейро выглядят одинаково. Нужна уникальная силуэтная "шапка" на каждый корпус (спутниковая тарелка, колба-труба, купол-глаз, мобиль-кольца, антенна-созвездие, шестерёнка), разная высота и пропорции.
- **Согласованность луны/неба.** Кольцевая планета: A - маленькая, полупрозрачная, левее; B - то же, но блеклее; C - огромная, коричневая, справа; закат - в центре-слева, ночь - справа, крупнее. В игре это одно небо. Фиксируем: одна планета-"Сатурн" (бежево-голубая, угол колец 20 градусов, положение на небе по азимуту, меняется только освещение), вторая луна маленькая без колец (Libi использует её же).
- **Chromebook.** Плаза в таком виде ~ реалистична: ~8 низкополигональных корпусов, инстансинг кактусов и камней, один атлас для зданий, запечённый AO. Дорогое: стеклянный атриум (заменить матовым с fake-refraction через cubemap), рельсы (instancing), `fog` вместо объёмного света. Неон ночью: emissive-текстуры + bloom только в узком радиусе (не на весь экран).

## 2. Герои
**Что работает.** Единый скафандр = отличный pipeline: один рабочий rig, один набор сменных голов/акцентных панелей/хвостов, одна текстура-атлас с палитрой акцентов. Читаются: Finn (зелёный), Rae (хвост), Barbara (полоски).
**Что нет.**
1. **Силуэты почти одинаковые** (круглый шлем + круглое тело). С дальнего плана на плазе отличить героев можно только по цвету, а цвет в школьных мониторах и для дальтоников ненадёжен. Нужны разные силуэтные "крючки": Rae - большой хвост (есть), Barbara - крылья (слишком мелкие, нужно крупнее и с антеннами над шлемом), Fernando - высота и длинные ноги (есть, но тело - дутый бочонок), Finn - широкие "лягушачьи" ступни/ладони.
2. **Прозрачное стекло шлема** - самое дорогое. Решение: шлем = непрозрачный/полупрозрачный shell с `alpha-test` вырезом для лица, плюс один дешёвый "блик" спрайт. Голова героя внутри - отдельный меш. Не использовать transmission/refraction. Лица с LED-глазами на визоре (лист эмоций Finn) - хорошая идея, реализуется как атлас 3x2 на плоскости визора, ноль доп. геометрии.
3. **Мех** (хвост Rae, "пух" Barbara): только карточки/shell-текстура на 2-3 слоя либо запечённая normal-map, без fur shaders. Полосатый хвост Rae - красивая текстура на гладком мешe.
4. **Fernando.** Шлем с клювом выглядит нелепо: клюв упирается в стекло, в профиль изгиб касается края визора; голова - индюк/додо, не фламинго (нет S-образной шеи и розового оперения, шея уходит в кольцо). Бочкообразное тело + тонкие голые ноги - узнаваемо, но не "elegant". Варианты (см. промпты): (a) вынесенный вперёд "пузырь-клюв" (визор-обтекатель, вытянутый как капля), (b) открытый шлем-"корона" без стекла перед клювом, лицо защищено энергополем (эффект-полоса), (c) высокий воротник + прозрачный купол только над глазами, клюв выходит через порт с "маской-фильтром".
5. **Пропорции.** Все 2.5 головы - для 5+ хорошо. Рост одинаков: нужен лайнап в одном кадре, чтобы подобрать масштабы (Fernando выше всех, Barbara ниже, Rae средняя).
6. **Цвет.** Пары Finn/зелёный, Rae/рыже-красный и Fernando/розово-коралловый на ночной плазе слипаются (оранжевые акценты зданий). Нужна гарантия: у каждого героя акцент не совпадает с цветом ближайшего корпуса.

## 3. Molly
Редизайн (blonde, косички, синий бантик, белый халат, планшет-голограмма) стабильно держит лицо и причёску молли-референса, поменяв одежду на халат+юбка+гольфы. Плюсы: узнаваема, "профессор" читается, звезда-значок = связь с Institute. Минусы: стиль "реалистичной куклы" ближе к реализму, чем герои-звери (разрыв toy vs real: у героев скругление и глянец, у Molly - детальная ткань и пальцы), цвета халата белый + белые гольфы -> бесцветное пятно на светлой плазе, в хайлайте сливается со скафандрами героев. Для 3D: волосы - 2 меша-пряди с alpha-card, юбка плиссе - normal map. Вторая версия (тёмные волосы, очки, розовый космический халат) - вообще другая Molly, её не использовать как референс. Нужен тёмно-синий или бирюзовый акцент крупнее (сейчас только бантик и подол).

## 4. Neuroscience Lab и муха (проверка по анатомии)
Реальная Drosophila: самки ~2.5 мм, самцы мельче; ярко-красные (кирпично-красные) сложные глаза занимают большую часть головы; крылья прозрачные с жилками, 2 штуки, размах ~4 мм; ПЕРЕДНИЕ крылья летательные, а вместо задних - **жужжальца (haltere)**, маленькие булавы за крыльями; 3 пары ног; на передних ногах самцов "половые гребни"; усики короткие, перистые; брюшко жёлто-коричневое с тёмными поперечными кольцами; у самцов задний конец тёмный и округлый ([Wikipedia: Drosophila melanogaster](https://en.wikipedia.org/wiki/Vinegar_fly)). Усик несёт **аристу** - щетинку на последнем (третьем) членике, это признак подотряда Brachycera ([Wikipedia: Arista](https://en.wikipedia.org/wiki/Arista_(insect_anatomy)), см. также каталог признаков [FlyBase](https://flybase.org/reports/FBbt00004519)).
Что в картинке:
- Верно: красные фасеточные глаза с сеткой, 2 крыла с жилками, 6 ног с сочленениями, шесть-семь полос.
- **Неверно / сомнительно:** брюшко - яркие широкие чёрные полосы по оранжевому, выглядит как оса/пчела (у мухи тонкие тёмные кольца по заднему краю тергитов, цвет мягче, у самца задний сегмент залит чёрным); **жужжальца не видны**; аристы нет (усик - гладкий выступ); грудь слишком гладкая, нет макрохет (щетинок), которые у Drosophila хорошо заметны; ноги слишком "палочные", нет тарзальных члеников и коготков; голова мелковата, глаза должны занимать почти всю боковую часть. Витрина стоит прямо перед голограммой - голограмма мозга (из точек) читается красиво, но "мозг" с розово-голубой сеткой не соответствует форме мозга мухи (два крупных оптических лопасти по бокам). Плакат на стене показывает муху сверху (хорошо), но подписи нечитаемы - ок, текст нам и не нужен.
- Размерные отношения: в сцене муха крупнее Finn (экспонат x~100-200). Нужна рядом шкала-"сантиметровая" линейка или иконка реальной мухи 2.5 мм в натуральную величину, иначе ребёнок решит, что мухи такие.
- **Сборка:** муха-экспонат = единственный объект, который можно тратить полигоны (8-15 тыс. треугольников, без стекол с refraction: витрина - Fresnel-материал или alpha-bounding box). Голограмма - Points (≤4000 точек) с additive blending, одна на сцену.

## 5. Остальные сцены
- **Ракета:** лучший по читаемости объект: силуэт, оранжевые акценты, звезда. Два вида почти одинаковые. Для игры: 3-4 меша, 1 материал. Мини-голограмма посередине лишняя.
- **Вулкан:** сильный цвет, видна лава-река; риск - много эмиссии/частиц дыма. Дым = 20-30 billboard-спрайтов; лава = UV-scroll эмиссивная текстура. Герой слишком мал (потеряется).
- **Ледяные пещеры:** красиво, но прозрачный лёд + светящиеся грибы = дорогой sort/transparency. Лёд - матовый непрозрачный с SSS-fake и fresnel-обводкой.
- **Libi Planet:** самая "детская" и своя по палитре (пастель + парящие камни). Сильный контраст с плазой: Libi мягче, плаза резче. Следить, чтобы стилистика "пастель-пластилин" не расползлась на плазу.
- **Для 5-летнего / взрослого:** вулкан и пещеры могут быть тревожными (лава, тёмный фон) - освещать дружелюбно. Взрослому нужен "научный слой": надписи-иконки (без текста в арте), плакаты, приборы.

## Реалистичность сборки (сводка, бюджет ≤150 draw calls, 30 fps)
Дёшево: плоские цвета + запечённый AO, instancing, атласы, alpha-test. Дорого: transmission/refraction стекло, меховые shells, объёмный свет, много эмиссивных источников, большие частицы, SSAO. Герой: ≤6-8 тыс. треугольников, ≤3 материала, 1 текстурный атлас 1024. Толпа колонистов (20-30): инстансинг одного скафандра + цвет-палитра через instanceColor.

## Промпты для Gemini (вставлять после блока STYLE; везде добавлено "no text, no logos")

**P1. Fernando: 3 варианта шлема**
```
[STYLE] Character design sheet of a cute flamingo astronaut hero, 2.5 heads tall, same chunky ceramic-white suit with coral accents as in the attached reference image, keep the same suit design. Show THREE alternative helmet designs side by side, each in front and side view: (A) an elongated teardrop-shaped glass bubble that smoothly extends forward to fully enclose a gently curved S-shaped neck and a bent pink-and-black beak; (B) an open crown-style helmet ring with a thin glowing energy-field visor strip in front of the eyes, beak completely free; (C) a high collar plus a small glass dome only over the eyes, the beak passing through a soft rubber seal port. Long thin pink legs, soft pink feathers on the neck, clearly flamingo and not turkey or dodo. Neutral light grey background, no text, no logos.
```
**P2. Лайнап героев (силуэты и масштаб)**
```
[STYLE] Lineup image of four animal astronaut heroes standing side by side, front view, on a neutral light grey background, to compare silhouettes and relative height: Finn the frog (shortest, wide feet), Rae the red panda (medium, large striped tail), Barbara the bee (small, big translucent wings and two antennae above the helmet), Fernando the flamingo (tallest, long pink legs, curved neck). Same chunky white suit design for all, each with a different, strongly saturated accent color: green, rust-red, yellow, coral-pink. Also show the four silhouettes as flat black shapes in a second row below. No text, no logos.
```
**P3. Институт: уникальная архитектура**
```
[STYLE] Wide establishing shot of a small space colony plaza on an alien planet, noon light. Central building: the Molly Institute with a glass atrium and a golden star above the entrance. Around it, eight DISTINCT research wings, each with a unique silhouette and rooftop landmark, not box-shaped: a tall tower with solar petals (energy), a curved building with a giant flask-shaped chimney (chemistry), a greenhouse dome with leaf-shaped roof (life sciences), a building shaped like a round eye or brain dome with an antenna (neuroscience), a ring-shaped building with a small orbiting sphere (physics), a stepped pyramid with gear on top (engineering), an observatory with a big telescope (space), a spiral-roof pavilion (invention). Each wing has its own color (yellow, teal, green, pink, cyan, orange, periwinkle, violet). Chunky toy-like shapes, readable silhouettes from far. One ringed planet, large, in the upper left of the sky, plus a small ringless moon. No text, no logos.
```
**P4. Точная муха-экспонат**
```
[STYLE] Close-up of a museum exhibit of a scientifically accurate fruit fly (Drosophila melanogaster), shown at huge scale in a glass display case, side three-quarter view. Large brick-red compound eyes covering most of the head with a visible honeycomb pattern, short feathery antennae each with a thin bristle (arista), exactly TWO transparent wings with fine veins held over the back, two tiny club-shaped halteres directly behind the wings, SIX jointed legs with small claws, stout bristles on the thorax, yellow-brown body with thin dark bands at the rear edge of each abdominal segment (not wide stripes, not a bee or wasp). A small card-style icon next to the case shows the real size of the fly (a tiny dot next to a ruler). Bright friendly museum lighting, shallow depth of field. No text, no logos.
```
**P5. HUD поверх плазы**
```
[STYLE] Mockup of a game screen: the colony plaza with the Molly Institute seen from behind the shoulder of an animal astronaut hero, with a clean game HUD overlay: top-left a round portrait frame of the hero, top-right a small mini-map and a star counter, bottom-center a row of four large rounded buttons with simple icons (flask, brain, atom, rocket), a speech bubble from a young scientist character with an icon instead of words. Big readable shapes for a five-year-old, high contrast, soft rounded frames matching the chunky toy style. Use only icons and symbols, no text, no logos.
```
**P6. Golden shot: 4 героя + Molly**
```
[STYLE] Hero group shot on the colony plaza at golden hour in front of the Molly Institute with its golden star: four animal astronaut heroes (a green frog, a rust-red panda with a striped tail, a yellow-and-black bee with wings, a tall pink flamingo with a curved neck) standing in a loose group around a young scientist, Prof. Dr. Molly. For Molly use the attached reference images of our existing character, keep the same face and hair, keep the same outfit as in the reference. Warm rim light, ringed planet in the sky, clear distinct silhouettes, friendly poses. No text, no logos.
```
**P7. Molly: добавить цветовой акцент, сохранив лицо**
```
[STYLE] Character turnaround sheet (front, three-quarter, side, back) of Prof. Dr. Molly. Use the attached reference images of our existing character, keep the same face and hair. Change only the outfit: a teal lab coat with a bright golden star badge, light-grey space suit underneath, soft rounded sleeves, simple thick-soled boots, small holographic tablet. About 3 heads tall, toy-like proportions matching the animal astronaut heroes. Neutral light grey background. No text, no logos.
```
**P8. Плаза B: настоящая альтернатива**
```
[STYLE] The same colony plaza concept but with a distinctly different art direction: hand-crafted miniature look with visible felt, wood and painted ceramic textures, tilt-shift depth of field, pastel-saturated colors, soft overcast light. Same layout as the reference image. Use the same ringed planet in the same sky position as the reference. No text, no logos.
```

## Art bible: правила
1. **Шлем.** Стекло только как alpha-cutout с одним спрайтом блика; без refraction. Лицо героя читается минимум на 40 % площади шлема; клюв/нос/уши не касаются стекла.
2. **Цвет героя.** У каждого героя один фирменный акцент (Finn зелёный, Rae рыжий, Barbara жёлтый, Fernando коралловый), он больше 25 % площади акцентных панелей; он не повторяет цвет ближайшего корпуса плазы. Проверка: серая шкала + симуляция дальтонизма.
3. **Насыщенность и контраст.** Максимум насыщенности для акцентов и героев, окружение на 20-30 % приглушено; ночью эмиссия только у интерактива.
4. **Силуэт-тест.** Каждый герой/здание опознаётся по чёрному силуэту на 64 px; обязательный уникальный выступ (хвост, крылья, шея, шапка здания).
5. **Игрушка vs наука.** Миры и герои - игрушечная пластика (скругление, глянец); научные объекты (муха, планеты, приборы) - точные пропорции, разрешено больше деталей; рядом всегда реальный размер/шкала. Контура-outline нет; форму держит свет и AO-запекание.

Итог: утвердить A, не развивать B, брать у C техники плоской диорамы для фонов; сначала промпты P1-P4.
