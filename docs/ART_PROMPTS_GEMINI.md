# Концепт-арт в Gemini: пакет промптов (art bible v0)

Цель: за 1–2 часа получить картинки, по которым мы утвердим стиль «stylized-real + научный экспонат» (решение 22.11.2026). Это **референсы для art bible и для 3D**, а не готовые ассеты для игры.

## Правила (прочитать до генерации)

1. **Никаких фото людей, особенно детей,** в Gemini, даже как референс. Prof. Molly описываем словами (лучше словами самой Молли).
2. **Не называть в промптах чужие игры, студии и персонажей** (Astro Bot, Pixar, Fortnite и т. п.). Иначе получим похожее на чужое, а нам нужен свой стиль. Стиль описан словами в блоке STYLE.
3. **Права.** Google не претендует на сгенерированные картинки, но оставляет за собой право выдавать такие же или похожие другим ([условия Gemini API](https://ai.google.dev/gemini-api/terms-archive/terms_12_20_24)). Значит, эксклюзива нет: картинки годятся как концепт, а финальные модели героев делаем сами (фрилансер или наш 3D-конвейер).
4. **Запись происхождения.** Для каждой картинки сохраняем промпт и дату (шаблон в конце). Это пригодится для школ и публикации.
5. **Согласованность героев.** Сначала сделать одного героя, выбрать лучший вариант и дальше прикладывать его картинку как референс ко всем следующим генерациям героев («keep the same suit design as the reference image»).
6. Персонажи: нейтральный светло-серый фон, без текста. Сцены: 16:9, без текста и логотипов.

## STYLE (вставлять в начало каждого промпта)

```
Stylized-realistic 3D game concept art. Chunky, toy-like proportions with soft bevels and rounded edges, readable silhouettes from far away. Physically based materials: painted metal, glossy ceramic suit panels with clearcoat, rubber, glass, soft fabric with sheen. Realistic natural lighting with soft shadows and gentle ambient occlusion, cinematic but friendly. Warm, optimistic, curious mood for kids 5+ that adults also find beautiful. Clean shapes, no clutter, no gore, no weapons aimed at people, no text, no logos.
```

## Список картинок по приоритету

### 1. Golden shots: плаза колонии с Molly Institute (3 картинки, 16:9)

```
[STYLE] Wide establishing shot of a small space colony plaza on an alien planet with low gravity. In the center stands the Molly Institute of Science & Discovery: a friendly modern research campus building with a glowing golden star emblem above the entrance, glass atrium, eight colored wings or doors (yellow, teal, green, pink, cyan, orange, periwinkle, violet), each hinting at a science: energy, chemistry, life sciences, neuroscience, physics, math and engineering, space, strategy and invention. Around the plaza: solar panels, a greenhouse dome, a small rocket landing pad, rover tracks, colonists in chunky space suits. Alien sky with a ringed moon. Time of day: [NOON bright clear light | SUNSET warm orange rim light and long shadows | NIGHT starry sky, emissive window lights and soft neon accents].
```

### 2. Герой-астронавт: общий скафандр + 4 животных

Сначала базовый костюм, потом 4 героя с тем же костюмом.

```
[STYLE] Character design turnaround sheet (front, three-quarter, side, back) of a cute animal astronaut hero, about 2.5 heads tall. Chunky ceramic-white space suit with colored accent panels, small backpack jetpack, magnetic boots. Large rounded helmet visor; the face is visible through the glass and the visor glass also shows simple glowing LED eye shapes for emotions. Animal: [Finn the Frog, bright green, curious | Fernando the Flamingo, pink, long legs, elegant and funny | Barbara the Bee, yellow and black, tiny wings, energetic | Rae the Red Panda, rust red with striped tail, clever]. Neutral light grey background.
```

Лист эмоций на визоре (приложить выбранного героя как референс):

```
[STYLE] Expression sheet of the same animal astronaut as in the reference image: six head close-ups showing visor LED eyes for happy, surprised, thinking, sad, determined, sleepy. Same suit, same colors. Neutral light grey background.
```

### 3. Prof. Dr. Molly (NPC-учёный)

Внешность пусть опишет сама Молли (цвет волос, очки, любимый цвет, что держит в руках). Подставить в скобки.

```
[STYLE] Character design turnaround sheet of Prof. Dr. Molly, a friendly young scientist character and head of the Molly Institute. Stylized, not realistic portrait, about 3 heads tall. [hair, glasses, favorite color, signature item]. Lab coat over a light space suit, a small golden star badge. Warm, encouraging, a little playful. Neutral light grey background.
```

### 4. Neuroscience Lab изнутри и муха-экспонат

```
[STYLE] Interior of the Neuroscience Lab inside the Molly Institute: bright, clean, inviting. In the center a large glass display case with a scientifically accurate fruit fly (Drosophila melanogaster: red compound eyes, tan body, transparent veined wings, six jointed legs) shown at large scale like a museum exhibit. Above it a floating holographic 3D brain made of thousands of glowing pink and cyan points, with a few pathways lighting up. Kid-height workbenches with a small T-maze arena and odor tubes. Soft daylight plus emissive hologram glow. 16:9.
```

### 5. Биомы: палитры (4 картинки, 16:9)

```
[STYLE] Environment color key of the [VOLCANO biome: dark basalt, glowing lava rivers, steam vents | ICE CAVES: blue ice, frosted crystals, cold rim light | NOVA / LIBI PLANET: second alien planet, low gravity, strange flora, pastel sky]. A small astronaut for scale. Mood and palette study, no characters in focus.
```

### 6. Ракета колонии

```
[STYLE] Hero prop design sheet of the colony rocket: chunky, believable multi-stage rocket with visible engines, fins, fuel tanks and a crew capsule; looks like it could really fly but friendly and toy-like. Three-quarter view and side view, on a launch pad, neutral background.
```

## Что делать с результатом

1. Генерировать по 3–4 варианта на пункт, лучшие сохранять в папку проекта **`docs/art/concepts/`** с именами `01_plaza_noon_v2.png`, `02_finn_turnaround_v1.png` и т. д.
2. Рядом файл `docs/art/concepts/PROVENANCE.md`: имя файла, дата, инструмент (Gemini, какая модель), промпт. Шаблон строки:
   `| 02_finn_turnaround_v1.png | 2026-11-22 | Gemini (модель) | промпт из п. 2, Finn |`
3. Дайте Льву и Молли проголосовать за героев и за плазу: это их мир.
4. Скажите мне, когда картинки лягут в папку. Я соберу art bible v0 (палитры по биомам, материалы, пропорции, правила визора) и moodboard, и проверю, что выбранный стиль реально выдержит школьный Chromebook.

Порядок работ агентов это не меняет: графика (J6) идёт после findFood, мухи в мире и тела NeuroMechFly. Концепты можно копить заранее.
