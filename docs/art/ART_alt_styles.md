# Leo Planet 3D: альтернативные арт-стили (помимо A/B/C)

Дата: 2026-11-22. Метка **[оценка]** = моя инженерная оценка, не проверенный факт. Метка **[не проверено]** = описание референса из общих знаний, страница не открывалась.

## 1. Что сейчас у детей 5-10 (контекст)

- Топ Roblox в декабре 2025 определяют жанры, а не арт-стиль: [The Forge](https://games.gg/news/roblox-top-games-and-trends-december-2025/) (623k онлайн), Adopt Me! (365k), ролевые, хорроры, аниме, симуляторы/тайкуны. Источник визуальные стили прямо не описывает. Вывод: у детей виден запрос на простую читаемую картинку и социальную механику. Для 5+ это не требует фотореализма **[оценка]**.
- Minecraft: [A Minecraft Movie](https://www.slashfilm.com/1828804/a-minecraft-movie-box-office-hit-reasons) открылся на $163M внутри США (рекорд для игровых фильмов), аудитория: семьи, младшая публика, Gen Z. Блочная «неидеальная» эстетика выдерживает большой экран и работает как бренд.
- Astro Bot: директор Team Asobi сравнивает дизайн с [виниловыми игрушками Funko Pop](https://www.gameshub.com/?p=2642403): большие головы, чёткие глаза, узнаваемые аксессуары. Ранний Astro Bot строил уровни как [«игрушечные блоки» с «цифровой ДНК»](https://blog.playstation.com/archive/2019/01/24/how-japan-studio-defined-the-visual-style-of-its-ps-vr-hit-astro-bot-rescue-mission) (печатные платы, LED-панели).
- Тренд, который можно использовать: тактильность (почти каждый объект реагирует на касание) и читаемый силуэт персонажа важнее количества полигонов.

## 2. Стили-кандидаты (6 штук)

### 2.1 «Мультяшный тун с контуром» / Storybook Cel-Toon
**Что определяет:** 2-4 ступени света (cel ramp), цветные тени (фиолетовые/синие, не серые), контур на героях, плоские градиентные небо и вода, крупные читаемые формы.
**Референсы:** Breath of the Wild использует cel-shading как [центральную часть дизайна](https://www.thegamer.com/zelda-breath-wild-without-cel-shading/), и без него картинка заметно теряет в выразительности (хорошо маскирует слабое железо Switch, что для нас прямо релевантно). Wind Waker: плоские цвета и толстый контур, [BotW «выглядит как анимационное кино, а не как погоня за реализмом»](https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-looks-like-wind-waker-for-a-reason/). Sable: контуры и линия [добавляют масштаб и текстуру](https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability), но плоскому шейдингу нужны тени и туман для глубины.
**Дети 5+ и взрослые:** сильный плюс: силуэты читаются при любом размере экрана, «не 2008» достигается цветом и дизайном, а не полигонами. Риск: «детский мультик» отталкивает 12+; решается палитрой и контуром разной толщины.
**Three.js / Chromebook:** `MeshToonMaterial` + `gradientMap` с nearest-фильтром (это [«essential»](https://salivity.github.io/three.js/article/three-js-cel-shading-with-meshtoonmaterial)). Контур: inverted hull (вторая отрисовка меша, затем cull front faces) против постпроцесса (EffectComposer, Sobel), см. тот же источник. Для бюджета ≤150 draw calls: inverted hull только на героях и ключевых объектах; на окружении контур не нужен. Сложность: низкая-средняя. Постпроцесс на N4500 **[оценка]** есть смысл только на половинном разрешении (рекомендация из [100 Three.js Tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips): half-res post-effects могут примерно удвоить fps).
**Ассеты:** CC0-паки (Kenney Space Kit, KayKit) подходят как база: меняем материал на toon. Героев и Молли лучше рисовать/моделить на заказ (фрилансер или AI-3D + ручная доводка) **[оценка]**.
**Риски:** контур на Chromebook удваивает draw calls для героев; артефакты контура на острых углах (нужны сглаженные нормали); если не держать единую палитру, «каша».

### 2.2 «Чистый low-poly с градиентными палитрами и запечённым светом» / Gradient-Palette Low-Poly
**Что определяет:** простые грани, одна маленькая текстура-палитра с градиентами (цвет с оттенком в тени), запечённый свет и AO, мягкий туман, минимум текстур.
**Референсы:** Alba: Wildlife Adventure, [«гордо low poly»](https://ustwogames.co.uk/news/the-environment-art-of-alba-a-wildlife-adventure/); UV растягиваются по градиентным палитрам, свет запечён, без normal maps, декали вместо тайлов, палитра по фото и живописи Сорольи. Astroneer: [цветной low-poly с минимумом текстур](https://www.unrealengine.com/spotlights/how-system-era-softworks-leveraged-ue4-to-create-astroneer-s-wonderful-universe); эмиссивные «лампочки» в общем материале, один draw call на объект; стиль выбран для скорости производства. Monument Valley **[не проверено]**: плоские пастельные грани и геометрия как арт.
**Дети 5+ и взрослые:** хорошо для обеих групп: спокойно, «дизайнерски», у взрослых ассоциируется с инди-премиумом; для 5+ формы просты. Менее «вау» в экшене, чем toon.
**Three.js / Chromebook:** самый безопасный вариант. Запечённое освещение + `MeshBasicMaterial`/`MeshLambertMaterial` с vertex colors или палитрой-атласом; инстансинг; почти нет динамических теней. Сложность: низкая. Уложиться в 128 MB текстур тривиально.
**Ассеты:** лучший вариант по CC0. [Kenney Space Kit](https://kenney-assets.itch.io/space-kit): CC0, 150+ моделей, glTF, low-poly космос. [KayKit Space Base Bits](https://kaylousberg.itch.io/space-base-bits): CC0, 48+ моделей, glTF, один градиентный атлас 1024x1024, который можно уменьшить до 128x128. Quaternius (CC0-паки, подтверждено лишь по названию в выдаче; страницу открыть не удалось). Нужен только кастом для четырёх героев и Молли.
**Риски:** выглядит «как у всех» из-за популярности CC0-паков (нужна своя палитра и силуэты); без света на экране может быть «плоско» → нужны AO, туман, одно сильное «солнце».

### 2.3 «Блочный воксельный» / Modern Voxel
**Что определяет:** кубы-воксели, но с современным светом (мягкие тени, bloom, туман, цветное освещение).
**Референсы:** Minecraft (рекорд фильма выше); Teardown **[не проверено]**: воксельные сцены с физическим разрушением и качественным светом.
**Дети/взрослые:** ядро аудитории 6-12 знает язык вокселей; взрослым даёт ностальгию, но в «научный институт» хуже ложится: сложно показать мозг мухи, химию, электронику без «блочного» упрощения.
**Three.js:** инстансинг и greedy meshing; чанки; сложность средняя; хорошо работает на слабом железе, если не делать динамический свет **[оценка]**.
**Ассеты:** воксельные CC0-паки есть, но Kenney/KayKit это в основном не воксели; героев-животных проще редактировать в MagicaVoxel **[оценка]**.
**Риски:** ассоциация с Minecraft (юридически ок, но «вторичность»); не сочетается с уже созданным дизайном героев и Молли с косичками.

### 2.4 «Бумажный/papercraft» / Papercraft Diorama
**Что определяет:** плоские картонные слои, видимые края бумаги, тени между слоями, лёгкий параллакс. Референс Paper Mario **[не проверено]**; в выдаче есть [Blender Studio: Papercraft Woods devlog](https://studio.blender.org/blog/devlog-papercraft-woods/) (открыть не удалось).
**Дети/взрослые:** очень симпатично и «рукодельно»; близко к C (diorama/storybook), поэтому как отдельное направление малоценно.
**Three.js:** плоскости со слоями, альфа-тест; сложность средняя; много overdraw на Chromebook **[оценка]**.
**Ассеты:** почти всё кастом. Риск: трёхмерные приключения и камера вращения ломают «бумагу».

### 2.5 «Голографический неон / Lab-Glow» (слой науки)
**Что определяет:** тёмные или нейтральные корпуса, эмиссивные линии и голографические панели, бирюзово-пурпурные акценты, мягкий bloom; научные «данные» как светящиеся объекты.
**Референсы:** Astro Bot Rescue Mission: [«printed circuit board patterns» и «LED faceplates»](https://blog.playstation.com/archive/2019/01/24/how-japan-studio-defined-the-visual-style-of-its-ps-vr-hit-astro-bot-rescue-mission) как «цифровая ДНК»; Astroneer: [эмиссивные «лампы» в общем материале](https://www.unrealengine.com/spotlights/how-system-era-softworks-leveraged-ue4-to-create-astroneer-s-wonderful-universe), меняющие цвет по состоянию.
**Дети/взрослые:** сильно для взрослых и 9+; для 5-7 может выглядеть «темно и сложно». Лучше как акцент внутри лабораторий (нейролаборатория с мозгом мухи), а не как стиль всей игры.
**Three.js:** эмиссия + selective bloom на половинном разрешении; MeshBasicMaterial для светящихся линий; сложность средняя; bloom на N4500 **[оценка]** только в лабах и с кнопкой «качество».
**Ассеты:** шейдеры и UI делаем сами; корпуса можно взять из Kenney/KayKit.
**Риски:** «киберпанк-темнота» против мира для 5+; перегруз цвета; нужен контраст по доступности.

### 2.6 «Линейный флэт» / Line-Art Flat (Sable-подобный)
**Что определяет:** плоские цветовые поля, тонкая линия, минимум теней, туман для глубины.
**Референсы:** Sable: low-poly 2D-вид, влияние [Moebius, Ghibli и Скарпа](https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability); команда отмечает проблему глубины при плоском шейдинге и решает тенями, туманом и затухающими контурами.
**Дети/взрослые:** очень «взрослый, арт-хаусный»; для 5+ может быть слишком тихим и малоконтрастным по персонажам.
**Three.js:** дёшево (Basic + контур), сложность низкая; но глубина требует тумана и теней.
**Риски:** слишком «авторский» для школьного продукта; не даёт игрушечной привлекательности героев.

## 3. Сравнительная таблица (оценки мои)

| Стиль | «Вау» для 5-10 | Взрослые | Chromebook | CC0-база | Вторично? |
|---|---|---|---|---|---|
| 2.1 Cel-Toon | высокий | средне-высокий | хорошо (контур только на героях) | да (смена материала) | средне |
| 2.2 Gradient Low-Poly | средний | высокий | отлично | лучшая | да |
| 2.3 Voxel | высокий | средний | хорошо | слабая | да (Minecraft) |
| 2.4 Papercraft | высокий | средний | хуже (overdraw) | нет | близко к C |
| 2.5 Lab-Glow | средний (9+) | высокий | средне (bloom) | частично | нет |
| 2.6 Line-Art Flat | низкий | высокий | отлично | частично | нет |

## 4. Рейтинг топ-3 с обоснованием

1. **Cel-Toon (2.1).** Единственный из альтернатив, который одновременно даёт сильный «не 2008» эффект, силуэты для 5+ и контроль бюджета: ступенчатый свет дешевле PBR, контур только на героях. BotW показывает, что toon маскирует слабое железо. Подходит как «лёгкая версия A» для Chromebook.
2. **Gradient Low-Poly с запечённым светом (2.2).** Самый дешёвый путь, сразу работает с Kenney/KayKit (CC0), даёт чистый «дизайнерский» вид. Можно совместить с тун-материалом героев (гибрид 2.1+2.2).
3. **Lab-Glow (2.5) как слой над 2.2.** Не заменяет стиль мира, а даёт 8 лабораториям и мозгу мухи ощущение «настоящей науки» для взрослых и 9+.
Voxel/Papercraft/Line-Art не рекомендую: вторичность, близость к C, или слишком «авторский» взгляд.

Оценка по бюджету: выбор между 2.1 и 2.2 лучше проверить прототипом одной сцены (площадь колонии, 1 герой) и замерами fps на реальном Chromebook **[оценка]**: ничего из выше приведённых бюджетов я не мерил на N4500.

## 5. Готовые промпты для Gemini (без названий игр, студий и брендов)

### 5.1 Cel-Toon

**Площадь колонии (16:9):**
```
Wide 16:9 concept art of a friendly space-colony plaza on an alien planet, in a modern stylized cartoon look: clean cel-shaded lighting with three clear tone bands, colored shadows (violet and teal, never grey), crisp thin dark outlines on buildings and characters, soft gradient sky with two small moons. In the center stands a rounded, welcoming science institute with a glass dome and eight small lab wings, each wing in its own bright accent color. Chunky toy-like proportions, smooth bevels, glowing cyan windows, curved paths, alien plants with big leaves, a few animal-astronaut kids and a blonde scientist girl with two braids and a navy headband bow walking across the plaza. Warm golden late-afternoon light, high readability, vibrant but harmonious palette, cinematic composition with depth. Suitable for ages 5+ and adults. No text, no logos.
```

**Finn the Frog astronaut, turnaround sheet:**
```
Character turnaround sheet of Finn, a cheerful frog astronaut, in a modern stylized cartoon look: front, three-quarter, side and back views, plain light-grey background, even spacing. Cel-shaded lighting with three tone bands, thin confident dark outline, colored shadows. Big expressive eyes, chunky toy-like proportions, round glossy transparent helmet, compact white-and-green suit with a small backpack, bright accent patches, rubbery frog hands. Consistent proportions across all views, a small row of three facial expressions (happy, curious, surprised) below. Clean readable silhouette. No text, no logos.
```

### 5.2 Gradient Low-Poly

**Площадь колонии (16:9):**
```
Wide 16:9 concept art of a friendly space-colony plaza on an alien planet in a clean low-poly style: visible flat facets, simple geometric shapes, smooth color gradients across surfaces, baked soft ambient occlusion, soft haze in the distance, no fine textures. Pastel-to-saturated palette of coral, mint, lavender and warm yellow with deep blue shadows. In the center a rounded science institute with a glass dome and eight small lab wings in different accent colors. Low-poly alien trees, rocks, small hover-pods, lamp posts with warm glowing lights, a handful of animal-astronaut kids and a blonde scientist girl with two braids and a navy headband bow. Strong single sun light direction, long soft shadows, calm and inviting, clear depth layers. Suitable for ages 5+ and adults. No text, no logos.
```

**Finn turnaround:**
```
Character turnaround sheet of Finn, a cheerful frog astronaut, in a clean low-poly style: front, three-quarter, side and back views on a plain light background, even spacing. Visible simple facets, smooth gradient color fills, no outlines, minimal detail, soft baked shading. Big round eyes, chunky friendly proportions, bubble helmet, white-and-green suit, small backpack, bright accent patches. Consistent proportions across views, three small facial expressions below. Clean readable silhouette. No text, no logos.
```

### 5.3 Lab-Glow (на базе low-poly)

**Площадь колонии (16:9), вечер:**
```
Wide 16:9 concept art of a friendly space-colony plaza on an alien planet at blue-hour dusk, a clean low-poly world lit by luminous science: soft white-and-pastel buildings with thin emissive cyan, magenta and amber light lines, floating translucent holographic panels showing simple abstract diagrams (no readable text), gentle bloom, light fog. In the center a rounded science institute with a glowing glass dome and eight lab wings, each lit in its own color. A few animal-astronaut kids and a blonde scientist girl with two braids and a navy headband bow standing in front of a holographic model of a tiny brain made of glowing dots. Warm inviting mood, not dark or scary, high contrast and readable shapes, suitable for ages 5+ and adults. No text, no logos.
```

**Finn turnaround:**
```
Character turnaround sheet of Finn, a cheerful frog astronaut, in a clean stylized look with subtle emissive details: front, three-quarter, side and back views on a plain mid-grey background. Rounded toy-like proportions, glossy helmet, white-and-green suit with thin glowing cyan circuit-line accents and a small LED chest panel, soft rim light, gentle bloom. Big friendly eyes, consistent proportions across views, three small facial expressions below. Clean readable silhouette. No text, no logos.
```

## 6. Что я не смог проверить
- Страницы про Monument Valley, Townscaper, Teardown, Paper Mario, Quaternius не открывались; описания помечены [не проверено].
- Прямых данных о Roblox/LEGO Fortnite по визуальным стилям не нашёл: источник по Roblox называет только жанры; страница про LEGO Fortnite не содержит чисел.
- Производительность на Celeron N4500/N100 я не измерял: все оценки по fps это **[оценка]**, нужен замер прототипа.
