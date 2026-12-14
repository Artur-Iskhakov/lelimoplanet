# J6 — Современная, «реалистичная» и захватывающая графика в браузере (MacBook Air M2 → школьные Chromebook)

*Исследование для Leo Planet, 2026-11-22. Репозиторий не менялся. Где цифра — моя оценка или целевое значение, это сказано прямо.*

## 1. TL;DR

- **Главная причина ощущения «2008 года» — не движок, а разнобой стилей и примитивы.** Аватар собран из ~45 капсул и сфер (`models.ts`). Мир смешивает low-poly модели CC0 (KayKit, Kenney, Quaternius) с процедурными конусами, flatShading и canvas-текстурами. Окружение освещено `RoomEnvironment` вместо настоящей HDRI. Качество не подстраивается под устройство: есть только ручные пресеты и тост при fps < 28.
- **Рекомендую стиль «stylized-real»** в духе Astro Bot, It Takes Two и Fortnite: стилизованные формы и пропорции, но реальный свет, PBR-материалы, небо и вода. Плюс второй слой **«научный экспонат»**: муха, планеты и приборы показаны точно, по реальным данным. Фотореализм отвергаю: на Chromebook он не пойдёт, для 5-летних хуже читается, у персонажей даёт uncanny valley.
- **В three.js r186 (стоит в проекте) уже есть всё нужное для WebGPU**: узлы GTAO, SSR, SSGI, TRAA, TAAU, FSR1, Bloom, DOF, а также CSM, LightProbeGrid, VXGI, BatchedMesh и fallback на WebGL2. Но мейнтейнеры прямо советуют **оставаться на WebGLRenderer, если WebGPU-фичи не нужны**. Поэтому сначала свет, ассеты, бюджеты и адаптивность, а WebGPU — в v2, за флагом.
- **Конвейер ассетов:** Blender → glTF → `gltf-transform` (meshopt + KTX2) → бюджет-чек в CI. KTX2 сокращает видеопамять текстур в 4–8 раз. Для школьных ноутбуков с 4 ГБ общей памяти это критично.
- **AI-генерация 3D годится для пропсов, но не для героев.** Hunyuan3D-2 **юридически нельзя использовать в ЕС** (Польша). Бесплатные тарифы Meshy и Tripo дают CC BY или некоммерческое использование. TRELLIS.2 под MIT, но требует NVIDIA с 24 ГБ. Ready Player Me закрыт с 31.01.2026. Нельзя загружать фото детей в облачные генераторы.

## 2. Что есть: текущее состояние, prior art, инструменты

### 2.1 Текущий вид Leo Planet (по коду)
| Подсистема | Сейчас | Ощущение |
|---|---|---|
| Рендер | `WebGLRenderer`, ACES, MSAA 4× в HDR-цели + `UnrealBloom` + собственный grade-pass. Пресеты Low/Medium/High выбираются вручную | Норма для 2020 года |
| Свет | Солнце/луна, PCF-тени 2048/4096 в боксе 110 м, hemi-свет, IBL из `RoomEnvironment` (комнатная, не уличная) | Плоско, «пластик» |
| Небо | `Sky` (модель Preetham) + облака + купола ночи и Nova | Неплохо |
| Аватар | Примитивы: CapsuleGeometry, Sphere, RoundedBox, ~45 мешей (BACKLOG H12). Животные (лягушка, фламинго, пчела, панда) — скин-модели CC0, только на Medium/High | **Главный маркер «2008»** |
| Природа | Instanced-деревья, процедурные конусы с flatShading, трава как instanced-пучки с ветром, вода — Physical + canvas-normal | Стиль не совпадает с моделями CC0 |
| Ассеты | ~30 glTF из KayKit/Kenney/Quaternius. **В этой копии репозитория папки `client/public/models` нет**, поэтому 3D-мир я не рендерил; скриншоты есть только для UI Института и Neuro Lab | — |
| Бандл | dist ≈ 38 МБ, из них 33 МБ — данные коннектома Neuro Lab | Для школьной сети много |

UI (Институт, Neuro Lab) выглядит современно: тёмная тема, неон, аккуратная типографика. Отстаёт именно 3D-мир.

### 2.2 Prior art в браузере
- **Messenger** (abeto, 2025): мини-планета на three.js/WebGL, яркий стилизованный мир с кастомизацией персонажа ([80.lv](https://80.lv/articles/deliver-mail-on-tiny-colorful-planet-in-this-relaxing-web-game)). Доказывает, что «современно» достигается стилем и светом, а не полигонами.
- **Grassworks** — трава на WebGPU/TSL с GPU-деформацией, LOD и dithering, но платная и без WebGL-fallback ([форум three.js](https://discourse.threejs.org/t/high-performance-grass-rendering-in-three-js-webgpu/94175)).
- **Бенчмарк растений на three.js 0.186:** на RTX 5070 Ti InstancedMesh даёт одинаковый fps в WebGL, нативном WebGPU и WebGPU→WebGL2. На 100k растений все три пути показывают около 20 fps ([форум](https://discourse.threejs.org/t/three-js-plant-instancing-benchmark-240-desktop-samples-csv-json-and-a-standalone-harness/95719)). Вывод: **WebGPU сам по себе не ускоряет** — выигрыш появляется только от compute и GPU-driven техник.

### 2.3 Арт-референсы
- **Sea of Thieves и Fortnite:** формы упрощены и «кривоваты», но normal- и specular-карты остаются. Объекты меньше почтового ящика не добавляют. Ассеты выглядят поношенными, а настроение задаётся светом ([разбор](https://blog.habrador.com/2018/08/stylized-graphics-fortnite-sea-of-thieves.html), [GDC](https://gdcvault.com/play/1025015/Visual-Adventures-on-Sea-of)).
- **Astro Bot:** выбор материалов был «particularly critical» и дал «super-tangible feeling» ([PlayStation Blog 2019](https://blog.playstation.com/2019/01/24/astro-bot-rescue-mission-inside-the-art-and-animation-of-japan-studios-ps-vr-hit/)). При этом «everything begins with the gameplay ideas» ([2024](https://blog.playstation.com/2024/09/09/astro-bot-how-team-asobi-created-a-unified-vision-for-fun/)).

### 2.4 Технологии three.js (2026)
- **WebGPU в браузерах:** Chrome/Edge 113+ на ChromeOS, macOS и Windows; Safari 26 только на **macOS Tahoe 26**/iOS 26; Firefox 141+ на Windows ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers)). Значит, Air M2 со старой macOS в Safari работает через WebGL2, в Chrome — через WebGPU. Конкретный GPU может попасть в blocklist, проверка — через `chrome://gpu` ([Chrome](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips)).
- **WebGPURenderer** импортируется из `three/webgpu` и сам откатывается на WebGL2 ([utsubo](https://www.utsubo.com/blog/threejs-2026-what-changed)). В r183 `PostProcessing` переименован в `RenderPipeline`, в r184 добавлены FSR1 и TAAU. Встроен MRT. Вложения можно ужать до 8 бит, а проходы объединяются автоматически ([manual](https://threejs.org/manual/en/webgpu-postprocessing.html)).
- **В установленном `three@0.186.1`** (MIT, npm latest 0.187.0) есть узлы `GTAONode`, `SSRNode`, `SSGINode`, `TRAANode`, `TAAUNode`, `FSR1Node`, `BloomNode`, `DepthOfFieldNode`, `GodraysNode`, `SSSNode`, `Lut3DNode`, а также `CSMShadowNode`, `TileShadowNode`, `LightProbeGrid` и `vxgi/`, `WaterMesh`, `SkyMesh`, `BatchedMesh`. Тон-маппинг: ACES, **AgX**, **Neutral**.
- **Подвох миграции:** `WebGLNodesHandler` не поддерживает MRT, transmission и WebGPU-постпроцесс. Свои `ShaderMaterial` (Sky-патч, купола, grade, частицы, ветер через `onBeforeCompile`) придётся переписать на TSL. В r182 жаловались на падение fps по сравнению с WebGL, это исправлено в r183. Ответ мейнтейнера: «WebGPU is still under active development… можно оставаться на WebGLRenderer» ([форум](https://discourse.threejs.org/t/webgpu-significant-performance-drop-and-shadow-quality-regression-in-r182-vs-webgl-r170/89322)).

### 2.5 Конвейер ассетов
- **`@gltf-transform/cli` 4.5.1 (MIT):** `optimize`, `meshopt`, `simplify`, `resize`, `etc1s`/`uastc` ([docs](https://gltf-transform.dev/cli)). Также **meshoptimizer 1.3.0 (MIT)**. Декодер meshopt в проекте уже подключён.
- **KTX2/Basis:** текстура 4096² после PNG/JPEG занимает в памяти ~90 МБ с мипами, GPU-форматы дают **в 4–8 раз меньше**. ETC1S подходит для цвета, UASTC — для нормалей; HDR в Basis не поддерживается ([Don McCurdy](https://www.donmccurdy.com/2024/02/11/web-texture-formats/)). `KTX2Loader` есть в three.
- **Бюджеты:** около 100–200 draw calls для low-end ([PlayCanvas](https://developer.playcanvas.com/user-manual/optimization/guidelines/)). Совет McCurdy: «<100 draw calls и <100k вершин» для мобильных. Текстуры ≤2048 (кроме героев), DPR ≤2, тени на мобильных 512–1024 ([utsubo, 100 tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips)).
- **CC0-библиотеки:** Poly Haven (HDRI, текстуры, модели; CC0, коммерческое использование разрешено, [лицензия](https://polyhaven.com/license)), Kenney (CC0, [support](https://kenney.nl/support)), Quaternius Universal Animation Library (120+ анимаций, CC0, glTF/FBX, март 2025, [страница](https://quaternius.com/packs/universalanimationlibrary.html)).

### 2.6 Персонажи и AI-генерация: лицензии
| Инструмент | Что даёт | Лицензия / условия | Для нас |
|---|---|---|---|
| **Mixamo** (Adobe) | Авто-риг гуманоидов, анимации | Бесплатно, royalty-free для коммерческих проектов, нужен Adobe ID ([FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)) | ✅ анимации |
| **Quaternius UAL** | 120+ анимаций на универсальном риге | CC0 | ✅ основа |
| **Ready Player Me** | Аватары | **Закрыт 31.01.2026** ([TechCrunch](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/)) | ❌ урок про зависимость от платформ |
| **VRoid / three-vrm** (MIT) | Аниме-аватары | Коммерция разрешена, но пресеты pixiv не CC0 ([guidelines](https://vroid.com/en/studio/guidelines)) | ⚠️ стиль не наш |
| **Meshy** | Text/image→3D, авто-риг (гуманоид, четвероногие), 600+ анимаций, экспорт GLB. **Лицевой риг не делает** ([rigging](https://www.meshy.ai/features/ai-auto-rigging)) | Free — CC BY 4.0 с указанием Meshy; Paid — ассеты принадлежат вам ([help](https://help.meshy.ai/en/articles/9992001-can-i-use-my-generated-assets-for-commercial-projects)) | ✅ пропсы на платном тарифе |
| **Tripo** | Image→3D | По данным агрегатора, Free — CC BY 4.0, публичные модели, без коммерческих прав; Pro от $20/мес — приватные модели с коммерческими правами ([costbench](https://www.costbench.com/software/ai-3d-generation/tripo-ai/); официальная страница не открылась) | ⚠️ перепроверить |
| **Rodin (Hyper3D)** | Высокое качество | Free — 10 приватных ассетов, без «any use»; «any use» начинается с Creator ([pricing](https://hyper3d.ai/pricing)) | ⚠️ только платно |
| **TRELLIS.2-4B** (Microsoft) | Меш + PBR | **MIT**, нужен NVIDIA ≥24 ГБ, только Linux ([HF](https://huggingface.co/microsoft/TRELLIS.2-4B)) | ✅ если арендовать GPU |
| **Hunyuan3D-2** (Tencent) | Open weights | Territory **исключает ЕС, Великобританию и Южную Корею**; выходы нельзя использовать вне Territory ([LICENSE](https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE)) | ❌ **для польского проекта нельзя**; для 2.1/3.x условия нужно проверять отдельно |
| **Stable Fast 3D** | Быстро, грубо | Stability Community License, бесплатно при выручке < $1M ([license](https://stability.ai/license)) | ⚠️ качество низкое |

### 2.7 Реальность школьного железа
- **Intel Jasper Lake (Celeron N4500 и подобные):** UHD Graphics с 16 EU, без своей видеопамяти. Time Spy ≈ 192, Fire Strike ≈ 595 ([Notebookcheck](https://www.notebookcheck.net/Intel-UHD-Graphics-Jasper-Lake-16-EU-GPU-Benchmarks-and-Specs.514806.0.html)).
- **MediaTek Kompanio 520:** Mali-G52 MC2 (2 ядра), LPDDR4x, экран до 2520×1080 ([MediaTek](https://www.mediatek.com/products/chromebooks/mediatek-kompanio-520)). Новее Kompanio 540 с Mali-G57 MC2, заявлено «+75% графики» ([starryhope](https://www.starryhope.com/chromebooks/mediatek-kompanio-540-student-chromebooks-2026/)).
- **M2:** GPU до 10 ядер, 100 ГБ/с unified memory ([Apple](https://www.apple.com/newsroom/2022/06/apple-unveils-m2-with-breakthrough-performance-and-capabilities/)). **Моя оценка:** разница в GPU-мощности с Jasper Lake — порядок величины (~10×). Поэтому один и тот же кадр невозможен, нужен tiering.

## 3. Варианты арт-дирекшна

| Критерий | A. Photoreal (сканы, Poly Haven, UE-лук) | B. Оставить и отполировать low-poly CC0 | **C. Stylized-real + «научный экспонат» (рекомендую)** |
|---|---|---|---|
| «Не как в 2008» | ✅ на скриншоте, ❌ в движении у персонажей (uncanny) | ⚠️ «инди-флэт», легко скатиться в 2010-е | ✅ лук Fortnite, Astro Bot, It Takes Two |
| Дети 5+ | ⚠️ хуже читаются силуэты | ✅ | ✅ крупные формы, тактильные материалы |
| Взрослые | ✅ | ⚠️ | ✅ |
| Chromebook | ❌ память, текстуры 4K | ✅ | ✅ с tiering (те же меши, другие эффекты) |
| Стоимость ассетов | ❌ высокая | ✅ низкая | ⚠️ средняя: 5–8 героев руками, остальное — CC0 + AI-пропсы |
| Как стареет | ❌ быстро | ⚠️ | ✅ стилизация стареет медленнее |
| Научный реализм | ✅ | ❌ | ✅ за счёт отдельного слоя экспонатов |

**Идея C (по ТРИЗ: разделение противоречия в пространстве и по условию).** Противоречие такое: графика должна быть «реалистичной», чтобы выглядеть современно и честно для науки, и «простой», чтобы работать на школьном ноутбуке и нравиться 5-летним. Решение — разделить:
- **мир** стилизованный, с реальным светом;
- **научные объекты** (муха FlyWire, планеты по реальным данным, приборы) — точные, с отдельным крупным планом;
- **качество** зависит от класса устройства: геометрия та же, меняются эффекты.

Это продолжает решение из GAME_DESIGN («stylized shapes + realistic light»), но превращает его в правило.

## 4. Рекомендация: art bible, герои, технический порядок, этапы

### 4.1 Оглавление art bible (2–4 страницы + moodboard)
1. **Три принципа:** «читается с 10 метров», «на ощупь как игрушка» (мягкие фаски, sheen, clearcoat), «свет рассказывает время и место».
2. **Формы и пропорции:** герой ~2,5 головы. Скосы и фаски обязательны. Нет параллельных «CAD»-линий. Объекты меньше 0,5 м — только декор.
3. **Палитра:** 1 базовая на биом (Плаза, Вулкан, Лёд, Nova, Libi) и акцентные цвета кланов. Цвета UI берутся из нынешнего неона, чтобы мир и интерфейс совпадали.
4. **Материалы:** библиотека из ~12 мастер-материалов (окрашенный металл, керамика скафандра, резина, стекло, листва, камень, песок, лава, лёд, голограмма, «научный экспонат»). Своих материалов у ассетов нет.
5. **Свет:** 3 «golden shots» (полдень, закат, ночь), HDRI для каждого времени суток, правила emissive и bloom.
6. **Персонажи:** силуэт, лицо-визор (LED-глаза как эмоции — это лицевая анимация без лицевого рига), правила кастомизации.
7. **Научный слой:** точность, подписи «модель / реальные данные», крупный план.
8. **Технические бюджеты:** таблица из п. 4.4. Правила именования, LOD, KTX2.
9. **Do / Don't:** примеры «разнобоя стилей», чего делать нельзя.

### 4.2 Каких героев переделать первыми (по площади экрана и частоте)
1. **Аватар-астронавт** (виден 100% времени). Один skinned glTF на ~8–12k треугольников, 1 материал-атлас 1024 KTX2, анимации Quaternius UAL и Mixamo, эмоции на визоре. Draw calls на одного игрока падают с ~45 до ≤3.
2. **Свет и небо** (60% кадра): HDRI с Poly Haven, CSM, тон-маппинг AgX или Neutral (A/B с ACES), LUT-грейд.
3. **Плаза + здание Molly Institute** — визитная карточка и хаб.
4. **Террейн:** splat-материал с 3–4 наборами текстур CC0 в KTX2, новая трава и камни в едином стиле.
5. **Муха (экспонат J1)** и **ракета** — «вау-объекты» для взрослых.

### 4.3 Технические улучшения по порядку
1. **Измерение:** HUD (`renderer.info` — calls, triangles, textures), бенчмарк-маршрут камеры (fps p50/p95), запуск через Playwright и вручную на любом устройстве.
2. **Адаптивное качество:** автоопределение класса устройства, динамический DPR и масштаб рендера с гистерезисом. Вместо тоста — автоматическое понижение.
3. **Конвейер ассетов:** скрипт `gltf-transform` (meshopt + KTX2 + resize + dedupe) и проверка бюджетов в `npm run check`.
4. **Свет:** HDRI IBL, CSM (2 каскада на Medium, 3–4 на High), тени только от героев и зданий, SMAA или TAA вместо MSAA 4× на Air.
5. **Draw calls:** BatchedMesh или слияние статики, LOD (`THREE.LOD`) и impostor-карточки для дальних деревьев и зданий.
6. **Постпроцесс (WebGL-путь):** GTAOPass в половинном разрешении только на High, LUTPass, bloom как сейчас.
7. **WebGPURenderer за флагом `?gpu=1`:** перенос шейдеров на TSL, затем GTAO, TRAA, SSR для воды, compute-частицы и трава. Только для тиров High и Ultra. Low всегда остаётся на WebGL2.
8. **Позже:** объёмные облака (raymarch), LightProbeGrid или VXGI для интерьеров Института, DOF в кат-сценах, фото-режим.

### 4.4 Целевые метрики (мои рекомендации)
| Тир | Устройство | Разрешение рендера | FPS | Draw calls | Треугольники в кадре | Видеопамять текстур |
|---|---|---|---|---|---|---|
| Ultra | MacBook Pro | DPR 2 | 60, p95 ≤ 20 мс | ≤ 800 | ≤ 2M | ≤ 512 МБ |
| High | **MacBook Air M2** | DPR 1,5 | **60 (p50), p95 ≤ 25 мс** | ≤ 400 | ≤ 1,2M | ≤ 384 МБ |
| School | Celeron N4500/N100, 4–8 ГБ | 1366×768 × 0,85 | **30 стабильно, p95 ≤ 40 мс** | ≤ 150 | ≤ 250k | ≤ 128 МБ |
| Lite | Kompanio 520/540 | 0,7 × экран | 30 | ≤ 100 | ≤ 150k | ≤ 96 МБ |

**Загрузка:**
- до первой игры ≤ 15 МБ (gzip/br) для School;
- весь мир ≤ 40 МБ;
- данные Neuro Lab (33 МБ) грузятся лениво;
- повторный вход — из кэша Service Worker;
- время до игры ≤ 10 с на 20 Мбит/с.

### 4.5 Этапы
**v1 «Свет, измерение, герой» (1–2 недели работы агента)**
- HUD, бенчмарк-маршрут, автоматический tiering и динамический DPR.
- Art bible v0 + moodboard + 3 golden shots (рендер «до/после»).
- HDRI IBL, CSM, A/B тон-маппинга, LUT, SMAA/TAA на Air.
- Новый аватар: собранный CC0-кандидат или правка животных, единый мастер-материал, анимации UAL, эмоции на визоре.
- Скрипт `gltf-transform` + бюджет-чек. Все текущие модели переведены в KTX2.
- ✅ **Проверка в субботу:** на Air M2 в High HUD показывает ≥ 55 fps p50 на плазе с 4 игроками и ботами, draw calls ≤ 400. Слепой тест «старый скрин vs новый» (Лев, Молли, 1 взрослый): новый выбирают ≥ 3 из 3.

**v2 «Мир» (3–6 недель)**
- Плаза и Институт по art bible: Blender, запечённый AO, LOD.
- Террейн-splat, новая трава и деревья в едином стиле, вода `WaterMesh`, небо.
- 3D-муха как экспонат (для J1).
- WebGPU за флагом.
- Тир School/Lite, проверка на **реальном Chromebook**.
- ✅ **Проверка:** Chromebook на Celeron даёт ≥ 30 fps, p95 ≤ 40 мс, первая загрузка ≤ 15 МБ. Ребёнок сам ставит скрин из игры на обои или показывает другу. На Air M2 нет регресса.

**v3 «Кино» (дальше)**
- Compute-частицы и трава на WebGPU, облака, GI в интерьерах, кат-сцены с DOF, фото-режим.
- Модульный кит города для J5, impostors.
- Лицевая анимация NPC (Prof. Molly) через morph targets.
- ✅ **Проверка:** взрослый гость без подсказки называет графику «как в консольной игре», High держит 60 fps.

## 5. Риски и как их снизить (жёстко)
- **«Реалистично» — размытая цель.** Без golden shots и слепого A/B можно бесконечно полировать. *Решение:* 3 эталонных кадра и измеримый тест в v1.
- **Разнобой стилей хуже, чем просто low-poly.** Смесь Kenney, Quaternius, AI и процедурных объектов — главный «дешёвый» сигнал. *Решение:* библиотека мастер-материалов; ассет без материала из библиотеки в игру не попадает.
- **Миграция на WebGPU съест недели и даст регрессии**, а fps на тех же задачах не вырастет (бенчмарк в 2.2). *Решение:* сначала свет и ассеты на WebGL; WebGPU только ради конкретной фичи и за флагом.
- **Школьное железо в ~10 раз слабее** (оценка). *Решение:* тиры с первого дня, покупка или аренда одного Chromebook на Celeron как эталона (≈ €200–300 — оценка, цены не проверял).
- **Лицензионные ловушки AI-3D:** Hunyuan3D в ЕС нельзя; бесплатные тарифы — CC BY или некоммерческие; правовой статус AI-выходов неустойчив. *Решение:* реестр ассетов (источник, лицензия, дата, тариф) в репо; для публичной и школьной версии — только CC0, свои или платные с правами.
- **Приватность детей.** Нельзя загружать фото Левы и Молли в облачные генераторы: на Free-тарифах модели ещё и публичны. Prof. Molly остаётся стилизованным персонажем, а не 3D-копией по фото (как уже решено в TECH_STACK).
- **Кто будет моделировать?** Claude плохо делает художественные модели в Blender. AI-меши сырые: плотная триангуляция, свет «вшит» в текстуру, нет лицевого рига. *Решение:* герой-аватар и Институт — фрилансер или ручная доработка; AI — только пропсы и блокауты.
- **Графика раньше геймплея.** Astro Bot начинали с геймплея. *Решение:* v1 ограничен 2 неделями, дальше — по данным субботних тестов.
- **Школьная сеть:** 30 детей × 40 МБ = 1,2 ГБ одновременно. *Решение:* CDN + Service Worker + ленивая загрузка Neuro Lab.

## 6. Усилия и зависимости
| Блок | Агент-дни (оценка) | Зависимости |
|---|---|---|
| HUD + бенчмарк + tiering/DPR | 2–3 | — |
| Art bible v0 + golden shots | 2 | Ответ Артура по стилю (Q1) |
| Свет (HDRI/CSM/тон/LUT/AA) | 2–3 | Poly Haven (CC0) |
| Конвейер `gltf-transform` + бюджеты | 1–2 | npm dev-dep `@gltf-transform/cli` (MIT) — по правилам проекта нужно ревью |
| Аватар v1 | 3–5 | Q3; Quaternius UAL / Mixamo |
| Плаза + Институт | 8–15 | Художник или Blender; art bible |
| Террейн/трава/вода | 5–8 | Текстуры CC0, KTX2 |
| WebGPU за флагом + TSL-порт | 8–12 | Флаг, CI на обоих путях |
| Тест на Chromebook | 1 + устройство | Q2 |

## 7. Вопросы Артуру
1. **Арт-дирекшн?**
   - (a) **C: stylized-real + научный экспонат** — *рекомендую*;
   - (b) фотореализм;
   - (c) отполировать текущий low-poly;
   - (d) Later.
   
   Влияет на все ассеты; без ответа art bible не начать.
2. **Минимальное школьное устройство?**
   - (a) **Chromebook на Celeron N4500/N100, 4 ГБ, 30 fps** — *рекомендую*: это массовый класс;
   - (b) Kompanio 520 (дешевле, но слабее);
   - (c) пока только Mac;
   - (d) Later.
   
   Задаёт нижний бюджет.
3. **Кто делает героя-аватара и Институт?**
   - (a) **фрилансер на 2 героя + CC0 и AI для остального** — *рекомендую*;
   - (b) только AI (Meshy или Tripo, платно) с правкой Claude;
   - (c) только CC0-паки;
   - (d) Later.
4. **Платная подписка на AI-3D (около $20/мес, 1 месяц пробно) для пропсов?**
   - (a) **да, Meshy или Tripo Pro на месяц, с реестром лицензий** — *рекомендую*;
   - (b) нет, только CC0;
   - (c) Later.
5. **Когда WebGPU?**
   - (a) **в v2, за флагом, после света и ассетов** — *рекомендую*;
   - (b) сразу, в v1;
   - (c) Later.
