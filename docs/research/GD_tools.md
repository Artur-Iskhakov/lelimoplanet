# GD_tools — стек инструментов Leo Planet 3D (ноябрь 2026, бюджет = 0)

*Правила: только бесплатное / open-source / free-tier с правом коммерческого использования + то, что уже есть (Claude, Gemini через Google Workspace). Платное — только строкой «позже, когда появятся деньги». Без фрилансеров: всё делают Артур + агенты. Оценки помечены «(оценка)». Всё, что не подтверждено страницей, помечено «не проверено». J6 (визуальная технология, WebGPU/KTX2 и т.п.) не повторяю.*

## 0. Главные выводы

1. **Ядро стека бесплатно и агент-управляемо:** Blender + официальный Claude-коннектор, gltf-transform CLI, Playwright, Rapier, recast-navigation-js, Quaternius CC0, Mixamo.
2. **Главный риск нулевого бюджета — лицензии «бесплатных» AI-тарифов.** Бесплатные выходы Meshy идут под CC BY 4.0 (нужна атрибуция), бесплатные модели Tripo публичны и некоммерческие, бесплатный ElevenLabs без коммерции, Cascadeur Free некоммерческий ([3D AI Studio](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/ai-3d-generator-pricing-compared), [Cascadeur](https://cascadeur.com/plans), [ElevenLabs](https://elevenlabs.io/pricing/api)). Для детского продукта по умолчанию считаем такие выходы **непригодными для релиза**.
3. **Open-weights 3D локально:** TRELLIS.2 (MIT, но официальный пайплайн тянет RMBG-2.0 некоммерческий; нужен свой вырезанный PNG), требует GPU ≥24 ГБ по карточке Microsoft ([creativeainews](https://www.creativeainews.com/articles/best-open-source-ai-3d-models-2026/)). На MacBook Air это не запустится (вывод мой). Hunyuan3D: Польша = ЕС, лицензия там не действует ([лицензия](https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE)). Итог: **3D-героев делаем в Blender руками агентов, AI-3D только для фоновых пропсов и только с проверенной лицензией.**

## 1. Concept & 2D

| Инструмент | Условия (коммерция) | Агенты | Вердикт |
|---|---|---|---|
| **Gemini / Nano Banana (уже есть)** | Выходы с SynthID ([док](https://aistudio.google.com/docs/image-generation)); коммерческие условия по тарифу Workspace — **проверить у админа, не подтверждено** | Gemini API платный по картинкам ($0.039 Nano Banana, $0.134 Pro), free tier для этих моделей нет ([pricing](https://ai.google.dev/gemini-api/docs/pricing)) | **START NOW**, основной |
| Midjourney | Бесплатных прав нет (CC BY-NC на триал); платно ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)) | нет официального API (не проверено) | Позже |
| FLUX | FLUX.1 schnell — Apache 2.0, локально бесплатно ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)); железо нужно | через ComfyUI/diffusers | Резерв |
| Adobe Firefly | Коммерция + индемнификация только в платных CC-планах ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)) | — | Позже |
| **Figma** | Free-тариф (не проверено в деталях) | Есть Figma MCP (подключён в этой среде) | START NOW для UI-макетов и спрайтов |
| **Krita** | GPL, бесплатный (знание, не проверено) | MCP-серверы сообществ есть, качество не проверено | Later, по необходимости |

**Консистентность в Gemini:** до 14 референсов в одном запросе; у Nano Banana Pro до 5 character-референсов, 6 object и 3 style, у Nano Banana 2 до 4 character и 10 object; мульти-ход редактирование через `previous_interaction_id` ([док](https://aistudio.google.com/docs/image-generation)). Практика (оценка): (1) один **character sheet** (фас/профиль/спина/3/4 + палитра hex + пропорции в «голов») как постоянный референс в каждом запросе; (2) «style lock»-картинка отдельно; (3) один шаблонный промпт-префикс в репозитории; (4) править мульти-ходом, а не перегенерировать; (5) финальные листы фиксировать в git и подавать как референс, а не описывать словами.

## 2. Image→3D и 3D-моделирование

| Инструмент | Бесплатно / лицензия | Агенты | Вердикт |
|---|---|---|---|
| **Blender 5.x** | GPL-инструмент; ваши модели ваши (знание, общеизвестно) | **Официальный Claude-коннектор** к Python API Blender (MCP, Blender 5.1; Anthropic вошла в Development Fund) ([DigitalProduction](https://digitalproduction.com/2026/04/30/anthropic-funds-blender-ships-claude-connector/)); сообщество: ahujasid MCP, MIT, ~35k звёзд, Poly Haven CC0 без ключа ([GitHub](https://github.com/ahujasid/blender-mcp)) | **START NOW** |
| Meshy | Free: CC BY 4.0, скачивание ограничено ([3D AI Studio](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/ai-3d-generator-pricing-compared)) | MCP `@meshy-ai/meshy-mcp-server`, CLI, skills ([docs](https://docs.meshy.ai/en/api/ai)) | Только для эксперимента; релиз — позже на Pro ($20/мес) |
| Tripo | Free: публично и некоммерчески ([там же](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/ai-3d-generator-pricing-compared)) | API есть (не проверено) | Not for release |
| Rodin | Только превью без оплаты | через Blender MCP | Later |
| Hunyuan3D | **EU/UK/KR исключены**, >1M MAU нужна отдельная лицензия ([лицензия](https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE)) | — | **Не использовать (Польша)** |
| TRELLIS.2 | MIT весов; RMBG-2.0 некоммерческий, обойти своим PNG; GPU 24 ГБ ([creativeainews](https://www.creativeainews.com/articles/best-open-source-ai-3d-models-2026/)) | локально/ComfyUI | Later, если появится GPU |
| Pixal3D, TripoSG (MIT), Step1X-3D (Apache 2.0) | permissive ([там же](https://www.creativeainews.com/articles/best-open-source-ai-3d-models-2026/)) | локально | Наблюдать |

**Ретопология/UV/текстуры (бесплатно):** Blender (Quad Remesher платный, не нужен; встроенные Voxel/QuadriFlow remesh, Smart UV), Blender Texture Paint + процедурные материалы; **ArmorPaint**: исходники открыты, готовые билды платные ([GitHub](https://github.com/armory3d/armorpaint)), сборка из исходников — на свой риск. Substance — платный, не берём. AI-текстуры: Gemini как источник albedo/референса (оценка), тайлинг через Blender.
**Практический путь для героя:** concept sheet (Gemini) → блок-аут в Blender агентом по скрипту (капсулы/subdiv, toy-формы) → UV/материалы скриптами → glTF. Это совпадает с «toy-like» стилем: простая геометрия, где агентам проще, чем органике (мой вывод).

## 3. Rigging и анимация

| Инструмент | Условия | Вердикт |
|---|---|---|
| **Mixamo** | Бесплатно с Adobe ID, royalty-free для коммерции; только гуманоиды ([cinevva, цитирует Adobe FAQ](https://app.cinevva.com/guides/free-character-animations-rigging)) | **START NOW** для гуманоидов; риск: нет API, ручной веб, нет гарантий жизни сервиса |
| **Quaternius UAL** | CC0, 120+ анимаций, glTF, универсальный гуманоидный риг, в бесплатной версии 60–70% набора ([quaternius](https://quaternius.com/packs/universalanimationlibrary.html)) | **START NOW**, основной, без сети и без логинов, лучше всего для агентов |
| AccuRIG | Бесплатный риггер, нужен вход; анимации ActorCore платные ([cinevva](https://app.cinevva.com/guides/free-character-animations-rigging)) | Резерв |
| Cascadeur | Free: только некоммерческое, экспорт CASC; Indie $19/мес до $100k выручки ([plans](https://cascadeur.com/plans)) | Later, платно |
| Video-to-motion | Rokoko Vision: Free 30 с/мес, FBX на всех тарифах ([pricing](https://rokoko.com/pricing/)); условия коммерции для Vision не указаны, **не подтверждено**. Move.ai, DeepMotion: цены/лицензии не проверялись | Только эксперимент; из Veo-клипов (оценка) качество непредсказуемо |

Блендер-ретаргет Mixamo/UAL на кастомный риг делает агент скриптом (проверять скручивание рук, [cinevva](https://app.cinevva.com/guides/free-character-animations-rigging)). **Эмоции визора:** не риг, а **текстура/шейдер на плоскости визора** (спрайт-лист из Gemini, переключение UV или TSL-uniform) (оценка, дёшево и надёжно). Животных риггим Mixamo-несовместимо — берём CC0 Quaternius-анимали.

## 4. Asset pipeline (всё бесплатно, всё CLI)

- **gltf-transform CLI**: `optimize`, `meshopt`, `etc1s`, `uastc`, `validate`, `inspect` ([docs](https://gltf-transform.dev/cli)). Зависимость от KTX-Software для KTX2: **не подтверждено на странице**, проверить при установке.
- **Khronos glTF-Validator** (npm `gltf-validator`) — в CI как гейт (знание, не перепроверено).
- **Бюджет-чек в CI:** скрипт на `gltf-transform inspect --format json` с порогами (треугольники, текстурная память, размер) → fail PR. Пороги из J6.
- **Meshopt/KTX2 в рантайме:** MeshoptDecoder + KTX2Loader из three/examples (штатные).
Рекомендация: **START NOW** (самый высокий ROI для агентов).

## 5. Engine-side

| Область | Выбор | Лицензия/заметки |
|---|---|---|
| Физика | **Rapier** (`@dimforge/rapier3d(-compat)`, WASM async init) ([docs](https://rapier.rs/docs/user_guides/javascript/getting_started_js)) | Лицензия на странице не указана; обычно Apache-2.0 (знание, проверить) |
| Навмеш | **recast-navigation-js**, MIT, WASM, TileCache, Crowd, хелперы `@recast-navigation/three` ([GitHub](https://github.com/isaac-mason/recast-navigation-js)) | START NOW когда нужны NPC |
| Отладка GPU | **Spector.js** (страница не открылась, статус WebGL2/WebGPU **не проверен**); Chrome DevTools Performance, `renderer.info`, stats-gl | START NOW (stats), Later (Spector) |
| three.js editor / inspector | Для быстрых проверок материалов (знание) | Later |
| Шейдеры (TSL), частицы | Уже в J6; для частиц своя `InstancedMesh`/Points-обёртка, внешней зависимости не нужно (оценка) | — |

## 6. Аудио

| Задача | Бесплатный путь | Платно позже |
|---|---|---|
| Музыка | **Suno/ElevenLabs Free: некоммерческие**, непригодны ([licenseorg](https://licenseorg.com/blog/ai-music-licensing-suno-elevenlabs)); Udio больше не вывод наружу, «не годится для коммерции» ([там же](https://licenseorg.com/blog/ai-music-licensing-suno-elevenlabs)). Бесплатно: CC0-библиотеки (OpenGameArt, Kenney, Freesound CC0 фильтром; лицензии Freesound не проверял, фильтровать по CC0), писать процедурно в Web Audio (оценка) | ElevenLabs Music $0.15/мин, коммерция от Starter ($6/мес) ([pricing](https://elevenlabs.io/pricing/api)); Suno Pro $10/мес ([licenseorg](https://licenseorg.com/blog/ai-music-licensing-suno-elevenlabs)) |
| SFX | CC0 (Kenney, Freesound CC0), синтез в Web Audio/jsfxr-подобно (оценка) | ElevenLabs SFX $0.12/мин «royalty-free» ([pricing](https://elevenlabs.io/pricing/api)) |
| Озвучка Molly/нарратив | **Browser SpeechSynthesis** бесплатно, но качество и голоса зависят от ОС (оценка); локальные open-source TTS — не проверялись | ElevenLabs: Flash v2.5/Multilingual v2 поддерживают русский и польский ([docs](https://elevenlabs.io/docs/overview/capabilities/text-to-speech)); все платные планы — коммерческая лицензия, free — нет ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)) |
| Stable Audio | Community License: бесплатно до $1M выручки, но **покрытие именно Stable Audio Open не подтверждено** ([stability](https://stability.ai/license)) | — |

Для kid-safe: никакого клонирования голосов реальных людей без письменного согласия ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)); голос ребёнка не используем.

## 7. Видео/трейлеры

- **Gemini Veo (есть в подписке):** Veo 3.1 в API $0.05–0.60/с по классам ([pricing](https://ai.google.dev/gemini-api/docs/pricing)) — нам не нужно, берём через Workspace. Коммерческие права на Pro/Ultra по стороннему гайду «разрешены», на Free «не рекомендованы»; официальные условия **не подтверждены**, перед публикацией проверить Google ToS ([st-hakky](https://book.st-hakky.com/en/data-science/veo-3-1-usage-conditions-output-restrictions)). Старый источник утверждал, что Pre-GA запрещает коммерцию ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)), поэтому **для трейлера использовать in-engine захват как основу**.
- **In-engine capture:** Playwright `recordVideo` / `page.screenshot` по скрипту камеры, склейка **ffmpeg** (бесплатно, CLI). **START NOW.**
- Runway: коммерческие права даже на free, но водяные знаки и мало кредитов ([licenseorg](https://licenseorg.com/blog/ai-commercial-use-guide-2026)). DaVinci Resolve Free для монтажа (знание, не проверено).

## 8. QA и автоматизация

- **Playwright e2e + visual regression:** `toHaveScreenshot`, SwiftShader (`--use-gl=swiftshader`) в Docker на ubuntu-latest, фиксированный viewport, флаг готовности `data-ready`, допуск `maxDiffPixelRatio` ~3% ([пример](https://barthpaleologue.github.io/Blog/posts/webgl-webgpu-playwright-setup)). Для WebGPU флаги там не описаны. **START NOW.** Для детерминизма: seed RNG, фиксированный `dt`, режим «replay» (оценка).
- **Игровые боты/playtest-запись:** собственный детерминированный input-replay (JSON-лог ввода) + Playwright (оценка, самое дешёвое).
- **Ошибки:** Sentry Developer free: 1 пользователь, 5k ошибок, 30 дней, 50 replay ([sentry](https://sentry.io/pricing/)). Для детей отключить replay, PII и IP (оценка). Self-host вариант: лицензия **не проверена**.
- **Аналитика:** Plausible — без cookies и персональных данных, баннер не нужен, код открыт; self-host (AGPL) **не подтверждено** ([plausible](https://plausible.io/data-policy)). PostHog: EU Cloud (Франкфурт), есть cookieless; страница про COPPA молчит, до 13 лет нужно согласие родителей по GDPR ([PostHog](https://posthog.com/docs/privacy/gdpr-compliance)). Рекомендация: **собственные анонимные события (без user id) → Plausible**; не ставить сторонние трекеры в детском режиме. Нужна юр. проверка COPPA/GDPR-K (оценка, не юр. совет).
- **Feature flags / A/B:** собственный `flags.json` на CDN + query-параметры (оценка); PostHog flags позже.

## 9. DevOps и production

- **GitHub Actions** (бесплатно для публичных репо; для приватных лимит минут по тарифу, не проверено): typecheck, biome, vitest, Playwright, gltf-budget, validator. Hosting/CDN — см. J7. Backups: git + `git bundle` в Google Drive (оценка).
- **PM/доки:** у вас уже есть PM-System и Claude Projects; GitHub Issues как запасной. Playtest-фидбек: Google Forms + запись сессий вручную (оценка).
- **Локализация RU/EN/PL:** i18n-JSON в репо, агент ведёт; Weblate/Crowdin **не проверялись**, не нужны на старте. Польский и русский: проверка носителем (Артур) обязательна.
- **Доступность:** axe-core в Playwright (знание, не проверено), контраст, режим уменьшенного движения, управление с клавиатуры. Lighthouse a11y в CI.

## 10. MCP/API, доступные агентам сегодня

| Инструмент | Доступ для агентов |
|---|---|
| Blender | Официальный коннектор + ahujasid MCP (MIT) |
| Meshy | MCP, CLI, skills ([docs](https://docs.meshy.ai/en/api/ai)); платно для релиза |
| Figma | MCP подключён в этой среде |
| Gemini | API (платные картинки/видео), в UI квоты по подписке |
| gltf-transform, Playwright, ffmpeg, Rapier, recast | CLI/npm, полностью скриптуемы |
| Mixamo | нет API (ручной) |
| ElevenLabs | API платный |

## 11. Gemini: сильные и слабые стороны

| | Отлично | Плохо |
|---|---|---|
| Изображения | Концепт-арт, многоходовая правка, до 14 референсов, 4K ([док](https://aistudio.google.com/docs/image-generation)), текстуры/референсы, спрайт-листы эмоций | Нет точного контроля геометрии и тайлинга; SynthID во всех картинках; право использования уточнить |
| Видео (Veo) | Атмосферные ролики, референсы для камеры/настроения | Нестабилен для motion capture (оценка), правила коммерции неясны, самый дорогой по квоте: «High» cost ([support](https://support.google.com/gemini/answer/16275805)) |

**Квоты:** по справке Google лимиты зависят от вычислений, обновляются каждые 5 часов до недельного потолка; Plus x2, Pro x4 к стандартному, Ultra x5/x20; видео «самое затратное»; числа не публикуются и могут меняться ([support](https://support.google.com/gemini/answer/16275805)). Для Workspace Nano Banana в Docs/Slides/Pics: 30 использований/мес на Business Standard/Plus с обнулением 1-го числа ([Workspace](https://knowledge.workspace.google.com/ai/usage-limits-nano-banana)); ваш «≈50 картинок, затем недоступно» не противоречит, но фиксированная цифра не подтверждена.
**План под квоты (оценка):** (1) черновики на Nano Banana 2 (Flash), финалы на Pro; (2) готовить партии промптов заранее, 4 варианта за раз; (3) после лимита ждать 5-часовое окно, работать в Blender; (4) все утверждённые листы коммитить, не перегенерировать; (5) видео Veo — только 3–5 ключевых роликов в месяц; (6) счётчик «сгенерировано сегодня» в `docs/art/LOG.md`; (7) переход на API-оплату ($0.039/картинка Flash) — только когда появится бюджет.

## 12. Итоговая таблица

| Категория | START NOW (бесплатно) | LATER |
|---|---|---|
| 2D | Gemini, Figma | Midjourney/Firefly (платно), Krita |
| 3D | Blender + Claude-коннектор, Poly Haven CC0 | Meshy Pro, TRELLIS.2 при GPU |
| Анимация | Quaternius UAL, Mixamo | Cascadeur Indie, Rokoko |
| Ассеты | gltf-transform, validator, CI-бюджеты | — |
| Engine | Rapier, recast-navigation-js, stats-gl | Spector, three editor |
| Аудио | CC0 + Web Audio | ElevenLabs Starter ($6) |
| Видео | in-engine capture + ffmpeg | Veo-ролики |
| QA | Playwright, Sentry Free (без replay) | PostHog |
| Аналитика | Plausible / свои события | A/B-платформы |

**Топ-риски:** (1) бесплатные AI-выходы некоммерческие; (2) юр. статус аналитики для детей (COPPA/GDPR-K) не проверен; (3) Mixamo без API/гарантий; (4) лицензии Rapier, Spector, Freesound, self-host Sentry/Plausible не подтверждены в этом прогоне.
