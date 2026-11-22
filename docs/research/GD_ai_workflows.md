# AI-native разработка игр: как устроить «AI-студию» Leo Planet

Дата: 22.11.2026. Исследование для Leo Planet 3D (three.js + TypeScript, дети 5+, один владелец продукта — Артур, плюс агенты Claude).
Вводные ограничения (уточнение Артура): **бюджет на платные инструменты и API = 0** (работаем в квотах текущих подписок Workspace/Gemini и Claude; платный API — «позже»), **других людей нет**, фокус на 2–3 месяца **80% продукт / 20% продвижение**.
Где написано «(оценка)», это суждение, а не проверенный факт.

---

## TL;DR

1. Индустрия использует GenAI массово, но в основном **за кадром** (код, прототипы, тексты, исследования). Публичные провалы случаются, когда AI-контент **скрывают** или когда он попадает к игроку низкого качества (Clair Obscur, Arc Raiders). Наш вывод: всё AI-сгенерированное, что видит ребёнок, раскрываем открыто и ведём реестр происхождения.
2. Оркестрация, которая реально работает: **planner → generator → независимый evaluator** с контрактом приёмки до начала работы, состояние в файлах репозитория (feature list + progress log + git), end-to-end проверка в браузере. Мульти-агентность дорогая (до ~15× токенов чата), поэтому её стоит включать только там, где работа реально распараллеливается.
3. Gemini в Workspace даёт около **100 «Pro»-картинок в день и 3 видео в день** (зависит от редакции). Этого хватает, если ставить очередь с приоритетами, генерировать от утверждённых референсов, а не от прошлых генераций, и запускать пакеты сразу после сброса квоты (**09:00 по Гданьску**).
4. Качество меряется гейтами: CI (типы, unit, e2e), golden-скриншоты сцены, бюджет производительности, проверка научных утверждений с цитатами, red-team детской безопасности и субботний плейтест с метриками, которые уже встроены в игру.
5. Ниже: недельный цикл «план → сборка → ревью → суббота → ретро», состав агентов с моделью на каждую роль и 10 первых действий.

---

## 1. Как индустрия реально использует GenAI (2025–2026)

### Данные
| Источник | Факт |
|---|---|
| GDC State of the Game Industry, ноябрь 2026 (2 600+ респондентов, 69 стран) | 40% используют GenAI в работе (год назад 36%); программисты 48%, бизнес-операции 63%; 27% сотрудников AAA говорят, что их «поощряют или давят» использовать AI ([GamingOnLinux](https://www.gamingonlinux.com/2026/11/gdc-november-2026-survey-shows-40-percent-of-developers-using-generative-ai/)) |
| Тот же отчёт | 55% считают влияние AI на игры негативным, 8% позитивным; применяют в основном для текста, ресёрча, раннего прототипирования, кода и презентаций ([80.lv](https://80.lv/articles/gdc-2026-survey-55-of-developers-consider-ai-s-impact-on-games-negative/)) |
| Google Cloud / Harris Poll, авг. 2025 (615 разработчиков) | 90% используют AI; задачи: рутина (95%), плейтест и баланс (47%), локализация (45%), код (44%); главная тревога — владение данными (63%) ([Google Cloud](https://www.googlecloudpresscorner.com/2025-08-18-90-of-Games-Developers-Already-Using-AI-in-Workflows%2C-According-to-New-Google-Cloud-Research)) |

### Что сработало
- **AI за кадром:** код, прототипы, плейсхолдеры. Steam с 16.01.2026 вообще не требует раскрывать инструменты эффективности (кодовые ассистенты), только AI-контент, который «потребляет игрок», и маркетинговые материалы. Для генерации в рантайме нужно описать guardrails ([PC Gamer](https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/)).
- **Соло-разработчик с Claude Code:** Codex Mortis целиком написан в Claude Code (Opus 4.1/4.5) на TypeScript + PIXI.js без движка. Код и геймплей работают, а слабым местом пресса назвала «мутную» AI-графику ([PC Gamer](https://www.pcgamer.com/games/roguelike/this-roguelite-claims-to-have-the-dubious-honor-of-being-the-worlds-first-fully-playable-game-created-100-percent-through-ai-in-a-milestone-for-slop-everywhere/)). Тот же урок для нас: **код агенты вытягивают, визуал требует арт-дирекции**.
- **Arc Raiders:** игра стала хитом, хотя использовала TTS-голоса. Позже Embark перезаписала часть реплик с актёрами («настоящий актёр лучше AI»), а TTS оставила для второстепенных реплик и лицензирует голоса за плату ([PCGamesN](https://www.pcgamesn.com/arc-raiders/ai-voices-replaced)).

### Что провалилось
- **Сокрытие.** Indie Game Awards отозвали у Clair Obscur: Expedition 33 награды GOTY и Best Debut. При подаче студия заявила, что GenAI не использовался, а в релизе нашли AI-«placeholder»-текстуры ([PC Gamer](https://www.pcgamer.com/games/rpg/indie-game-awards-pulls-two-awards-from-clair-obscur-over-generative-ai-use-we-have-a-hard-stance-against-gen-ai-in-videogames)).
- **Larian.** Компания открыто сказала про AI в концепт-арте и получила волну критики. В январе 2026 Larian отказалась от GenAI-арта в Divinity, тест AI-текстов получил оценку «3/10» ([Notebookcheck](https://www.notebookcheck.net/Larian-Studios-walks-back-generative-AI-use-in-Divinity-after-fan-backlash-clarifies-future-AI-role.1201780.0.html)).
- **EA.** По данным Business Insider, внутренние AI-инструменты давали ненадёжные результаты и больше работы на зачистку, чем пользы ([Creative Bloq](https://www.creativebloq.com/3d/video-game-design/why-the-games-industrys-ai-revolution-is-its-biggest-battle-yet)).

**Выводы для Leo Planet (оценка):** у нас семейный проект, где AI — инструмент одиночки. Против нас работает не сам факт AI, а «слоп» и скрытность. Поэтому: (а) страница «Как сделана игра» и титры с указанием Gemini/Claude; (б) у каждой картинки в игре есть запись в реестре происхождения; (в) лицо и персонажи (Молли) проходят только ручное утверждение Артура.

---

## 2. Оркестрация агентов

### Паттерны, подтверждённые Anthropic
- **Orchestrator–worker.** Opus-лид плюс Sonnet-сабагенты обогнали одиночный Opus на 90,2% во внутреннем research-эвале, но расходуют примерно в 15 раз больше токенов, чем чат. Большинство задач в коде распараллеливаются хуже, чем ресёрч. Субагенту нужны цель, формат ответа, границы задачи и инструменты ([Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)).
- **Planner / generator / evaluator.** Агенты переоценивают собственную работу, поэтому нужен отдельный скептичный evaluator, который проходит приложение через Playwright как пользователь. Помогают **sprint contracts**: критерии приёмки согласуются до начала кода. В примере с ретро-игрой одиночный прогон занял 20 минут и стоил $9, но игра не реагировала на ввод; полный харнесс работал 6 часов, стоил $200 и дал играбельный результат ([Anthropic](https://anthropic.com/engineering/harness-design-long-running-apps)).
- **Состояние в файлах.** Нужны JSON-список фич, где агент меняет только флаг `passes`, progress-файл, git-коммиты и правило «одна фича за сессию». Агент начинает сессию с чтения лога и e2e-смоука. JSON лучше Markdown: модель реже его переписывает ([Anthropic](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents)).
- **Эвалы.** Для начала хватает около 20 репрезентативных кейсов. LLM-судья с оценкой 0–1 и pass/fail ближе всего к человеку, но ручная проверка всё равно ловит то, что пропускают автоматические эвалы ([Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)).

### Механика Claude Code
- Сабагенты — Markdown-файлы в `.claude/agents/` с полями `model` (haiku/sonnet/opus/inherit), `tools` (allowlist), `isolation: worktree`, `memory: project`, `skills`, `hooks`, `maxTurns`, `effort`. Встроенный Explore по умолчанию **не** на Haiku, его нужно переопределить ([docs](https://code.claude.com/docs/en/sub-agents.md)).
- Skills подгружаются прогрессивно: сначала только имя и описание, тело — при необходимости, файлы и скрипты — по ссылке ([Anthropic](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)).
- Экономия: Sonnet по умолчанию, Opus для архитектуры и сложного reasoning, Haiku для простых сабагентов; CLAUDE.md держать короче 200 строк, специфику выносить в skills; CLI (`gh`) предпочтительнее MCP. Запланированные задачи и «простаивающие» сессии тоже расходуют лимит ([docs](https://code.claude.com/docs/en/costs)).
- Не стоит выносить в сабагентов последовательную работу, правки одного и того же файла и мелкие задачи ([Claude blog](https://claude.com/blog/subagents-in-claude-code)).

### Состав агентов для Leo Planet
| Роль | Модель | Инструменты / изоляция | Когда работает |
|---|---|---|---|
| **Producer** (основная сессия) | Opus | всё; мержит PR при зелёном CI | ежедневно |
| **Spec-writer**: сценарии Льва → спеки с критериями приёмки | Opus, plan mode | Read/Write только `docs/` | вс–пн |
| **Builder ×2** | Sonnet | `isolation: worktree`, каждый в своей ветке | пн–чт |
| **QA-evaluator** (скептик) | Sonnet | Playwright, Bash; без записи в `client/src` | после каждого PR + пт |
| **Code reviewer** | Sonnet | только чтение | на каждый PR |
| **Science fact-checker** | Opus (вердикт) + Haiku (проверка ссылок) | WebSearch/WebFetch, `science/claims.json` | на каждый PR с научным текстом |
| **Art director / critic** | Opus (vision) | только чтение `art/`, чек-лист стиля | после каждой пачки Gemini |
| **Gemini operator** | Sonnet | Claude in Chrome, `art/queue.yaml` | ежедневно в 09:05 |
| **Safety red-team** | Sonnet | набор атак, отчёт | еженедельно (чт) |
| **Promo drafter** (20%) | Sonnet | только черновики, **ничего не публикует от имени Артура** | чт–пт |
| **Log/stats summarizer** | Haiku | разбор `stats`/`feedback` после субботы | сб вечер |

Параллельно работают не больше двух билдеров, остальные роли идут последовательно: нулевой бюджет означает лимит подписки, и мульти-агентность съедает его кратно (оценка).

### Передача работы через документы репозитория
- `docs/ops/WEEK.md` — sprint contract недели: цели, критерии приёмки, кто что делает.
- `docs/ops/features.json` — фичи с полем `passes`; удалять или ослаблять тесты нельзя.
- `docs/ops/PROGRESS.md` — запись в конце каждой сессии: что сделано, что сломано, следующий шаг.
- `docs/ops/DECISIONS.md` и `QUESTIONS.md` — вопросы к Артуру собираются в одном месте, по формату «контекст → варианты → рекомендация → Later».
- `art/PROVENANCE.md` — модель, промпт, референсы, дата, статус утверждения (в `docs/art/` уже есть `PROVENANCE_copy.md`, на нём и строим).
- `science/claims.json` — каждое утверждение помечено REAL/MODEL/FICTION, со ссылкой и цитатой.

### Как не допустить дрейфа стиля
1. **Style lock pack:** лист разворота (turnaround) на каждого из 7 героев, палитра, 5 правил art bible, 3–5 эталонных кадров окружения. Генерировать **только от утверждённого пакета**, никогда не от предыдущей генерации: иначе получается «копия копии», и дрейф накапливается (оценка).
2. Nano Banana Pro принимает до 14 входных изображений и держит сходство до 5 людей ([Google](https://blog.google/technology/ai/nano-banana-pro)). Значит, в каждый промпт идёт один и тот же набор: лист персонажа + эталон стиля + эталон освещения.
3. Критик проверяет каждую картинку по бинарному чек-листу из `ART_DIRECTION.md`: шлем закрыт со всех ракурсов, без грязи и ржавчины, у Молли светлые волосы и те же черты, в помещениях у всех есть низ одежды, вулкан геологичный. Картинка с одним «нет» уходит в брак, и причина записывается в `art/REJECTS.md`.
4. Финальное «да» по лицам и героям даёт только Артур.

### Как не допустить научных галлюцинаций
- Агент-сборщик **не имеет права** добавить в игру утверждение REAL без записи в `claims.json`. Это проверяет скрипт в CI: тексты карточек «Почему так?» сверяются с реестром.
- Fact-checker сам открывает источник (а не «помнит» его), цитирует нужный фрагмент и ставит вердикт 0–1. Для REAL нужны минимум 2 независимых источника, лучше первичные (статья, учебник, NASA/USGS) (оценка).
- Спорные утверждения уходят в `QUESTIONS.md`. Перед школьным пилотом предусмотреть проверку живым экспертом (позже, когда появится бюджет).

---

## 3. Медиапайплайн Gemini

### Возможности
- **Nano Banana Pro (Gemini 3 Pro Image):** до 14 референсов, сходство до 5 людей, 2K/4K, читаемый текст, локальное редактирование, смена ракурса и освещения. SynthID встраивается во всё сгенерированное; видимый водяной знак остаётся у free и Pro-пользователей ([Google](https://blog.google/technology/ai/nano-banana-pro)).
- **Nano Banana 2 (Gemini 3.1 Flash Image):** быстрее, разрешения от 0.5K до 4K, новые соотношения сторон вплоть до 8:1, удобно для панорам и фонов неба ([docs](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-image)).
- **Видео.** В приложении Gemini видео делает **Gemini Omni Flash** (с мая 2026): клипы по 10 секунд, принимает картинки, аудио, видео и текст, правится диалогом, все ролики помечены SynthID. Промпты нужны точные, иначе модель «перередактирует» сцену ([TechCrunch](https://techcrunch.com/2026/05/19/googles-gemini-omni-turns-images-audio-and-text-into-video-and-thats-just-the-start/)). **Veo 3.1:** до 3 референсов персонажа, генерация между первым и последним кадром, продление сцены до минуты и дольше ([Google Developers](https://developers.googleblog.com/en/introducing-veo-3-1-and-new-creative-capabilities-in-the-gemini-api/)).
- **Слабые места:** Gemini не делает 3D-меши, риги и анимации. Для three.js 3D-модели строим процедурно кодом (Claude) или в Blender, а Gemini даёт концепты, текстуры, иконки, UI, фоны неба и кадры для трейлера (оценка).

### Квоты Workspace (рабочий аккаунт, приложение Gemini)
| Функция | Business/Enterprise Standard/Plus | AI Expanded Access | AI Ultra Access |
|---|---|---|---|
| Nano Banana Pro | 100/день | 200/день | 1 000/день |
| Видео (Omni) | 3/день | 3/день | 5/день |
| Deep Research | 5 отчётов / 4 ч | 5 / 4 ч | 5 / 4 ч |

Источник: [Google Support](https://support.google.com/gemini/answer/14620100). В Business Starter видео нет. Отдельная месячная квота Nano Banana Pro в Slides/Vids (30/мес на Standard/Plus) учитывается **отдельно** от приложения Gemini ([Workspace](https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/about-ai-usage-limits)). Дневные лимиты сбрасываются в 00:00 PT, это **09:00 по Гданьску** зимой. Лимиты Google меняет без предупреждения. Наблюдаемые Артуром ~50/день, скорее всего, означают нижнюю редакцию или общий кап «image generation». **Действие:** проверить редакцию в Admin console.

Плюс Workspace: в core-редакциях чаты и файлы **не просматриваются людьми и не используются для обучения**; пользоваться можно с 18 лет ([Google Support](https://support.google.com/gemini/answer/14620100)). Отсюда правило: **референс-фото детей загружаем только в Workspace-аккаунт**, а не в бесплатный AI Studio или API, где данные могут читать рецензенты и использовать для улучшения моделей ([Gemini API Terms](https://ai.google.dev/terms)).

### API: путь «позже»
- Бесплатного тарифа для image-моделей и Veo нет. Цены: Nano Banana 2 стоит $0.067 за 1K и $0.034 в batch, Nano Banana Pro $0.134, Veo 3.1 Fast $0.10–0.12 за секунду, Lite $0.05 ([pricing](https://ai.google.dev/gemini-api/docs/pricing)). Ориентир: 300 картинок 1K через batch обойдутся примерно в $10 в месяц (оценка). Это первый платный шаг, когда бюджет появится.
- Права: Google не претендует на владение сгенерированным контентом, но может сгенерировать похожее для других ([Terms](https://ai.google.dev/terms)).

### Раскрытие
- **EU AI Act, ст. 50, действует с 02.08.2026.** Нужно сообщать пользователю, что он взаимодействует с AI (это касается наших Claude-целей в Neuro Lab); провайдеры обязаны маркировать синтетический контент; дипфейки реальных людей раскрываются ([Goodwin](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force)). SynthID закрывает маркировку на стороне провайдера. С нашей стороны остаются: пометка «AI» в окне целей мухи и титры (оценка, не юридическая консультация).
- **США (если появятся дети из США):** поправки COPPA обязательны с 22.04.2026, в том числе письменная политика хранения данных детей с конкретным сроком ([Toy Association](https://www.toyassociation.org/PressRoom2/News/2026-News/updated-coppa-rule-requirements-take-effect-april-22.aspx)).
- **Риск (оценка):** автоматизация Gemini через браузер может противоречить условиям Google об автоматическом доступе. Держим человеческий темп (пачки по 5–10 с паузами), без параллельных вкладок, и сохраняем всё локально.

### Как планировать дневную квоту (≈100 Pro + 3 видео, 80/20)
- `art/queue.yaml` — очередь с полями `priority` (P0–P3), `refs` (пути к style lock), `prompt`, `acceptance` (пункты чек-листа), `track` (product/promo).
- Дневной бюджет: **≈80 продукт / ≈20 промо** (оценка). P0 — блокеры текущего спринта (UI, иконки, текстуры фич недели); P1 — герои и окружение спринта N+1; P2 — промо (кадры, обложка devlog); P3 — исследование новых стилей.
- Разведку делаем на Nano Banana 2, финалы — на Pro. На одну утверждённую картинку закладываем 3–4 генерации, то есть **≈20–25 финальных ассетов в день** (оценка).
- Видео: 3 клипа в день, около 21 в неделю. Раз в две недели склеиваем трейлер на 30–45 с. Из Neuro Lab и самой игры трейлер собирается **захватом геймплея** (Playwright-запись), это бесплатно и честно.

---

## 4. Оценка качества

| Гейт | Инструмент | Порог | Кто |
|---|---|---|---|
| Сборка | `npm run check` (tsc, biome, vitest, fast-check) | 100% зелёный | CI |
| E2E | Playwright `test:e2e` + смоук сессии | зелёный | QA |
| Визуальная регрессия | `toHaveScreenshot`, `__ready` + ~10 кадров, без анимаций, `--use-gl=swiftshader`, `maxDiffPixels:100`, `threshold:0.1` ([гайд](https://masterallarts.pages.dev/learn/threejs-from-zero/s8-06-testing-3d/)) | каждый diff утверждает арт-критик | QA + Art |
| Производительность | стресс-сцена + `measureFps()`; `renderer.info` (draw calls, треугольники), размер бандла | ≥55 FPS на стресс-сцене (из гайда); draw calls ≤300, бандл ≤ +10% за неделю (оценка) | QA |
| Доступность | axe-core на Preact-UI, контраст, шрифт ≥16px, переназначение клавиш, режим для дальтоников, проверка «без звука» | 0 критичных | QA |
| Наука | `claims.json` + fact-checker, LLM-судья 0–1 | REAL ≥0.9 и 2 источника | Science |
| Детская безопасность | 20+ атак на текстовые цели (обход, PII, взрослое, насилие), проверка фильтров, нет свободного чата с LLM | 0 пропусков | Red-team |
| Стиль | бинарный чек-лист `ART_DIRECTION.md` | 100% «да» + OK Артура по героям | Art |
| Плейтест | встроенные `stats`, `feedback`, `times` | критерии успеха из `PLAYTEST_SATURDAY.md` | Артур + Summarizer |

QA-агента стоит калибровать: вручную разобрать 3–5 случаев, где он «уговорил себя» принять работу, и дописать их в промпт как отрицательные примеры ([Anthropic](https://anthropic.com/engineering/harness-design-long-running-apps)).

---

## 5. Операционная система AI-студии Leo Planet

### Недельный цикл (суббота фиксирована: дети играют только в выходные)
| День | Что | Артефакт | Гейт / время Артура |
|---|---|---|---|
| **Вс** | Ретро (Summarizer + Producer) → план | `RETRO.md`, `WEEK.md` (sprint contract) | Артур утверждает 3–5 целей, **≤20 мин** |
| **Пн** | Спеки и критерии приёмки, очередь арта | спеки в `docs/`, `features.json`, `queue.yaml` | — |
| **Пн–Чт** | Сборка (2 билдера), PR → review → QA → merge | PR, `PROGRESS.md` | автомерж при зелёном CI |
| **Ежедн. 09:05** | Gemini-пакет, критик, реестр | `art/`, `PROVENANCE.md` | лица и герои — OK Артура |
| **Чт** | Red-team, промо-черновики (20%) | `safety/REPORT.md`, `promo/drafts/` | публикует только Артур |
| **Пт** | Code freeze, golden-скриншоты, perf, деплой на Fly.io, чек-лист субботы | релиз-тег, `PLAYTEST_SATURDAY.md` | release gate |
| **Сб** | Плейтест семьи | вывод `stats/feedback/times` + заметки | 40–60 мин |
| **Сб вечер** | Разбор → задачи | `PLAYTEST_RESULTS_<дата>.md` | — |

Вопросы к Артуру проект задаёт в начале сессии; общий чат в 15:30 остаётся сводкой и страховкой.

### Метрики (раз в неделю, в `RETRO.md`)
- **Поставка:** доля закрытых фич из запланированных, доля зелёных CI, баги, найденные в субботу (цель — снижается).
- **Качество:** p95 времени кадра, количество утверждённых визуальных diff, доля утверждений с источниками (цель 100%), пропуски red-team (цель 0).
- **Арт:** yield (принято / сгенерировано), использование квоты в процентах, брак по причинам.
- **Дети:** верные ответы за 10 минут, задачи, решённые по своему желанию, повторные заходы, «вау» и «скучно» в отзывах.
- **Стоимость:** доля лимита Claude по `/usage` (кто съел больше всего), минуты Артура в неделю (цель ≤90).
- **Промо (20%):** опубликованные девлоги и клипы, переходы на lelimoplanet.com.

### 10 первых действий
1. Проверить редакцию Workspace в Admin console и записать фактические дневные лимиты Gemini (картинки, Pro, видео) в `docs/ops/QUOTAS.md`.
2. Создать `.claude/agents/` с 8 ролями из таблицы (`model`, `tools`, `isolation: worktree` у билдеров) и переопределить Explore на Haiku.
3. Сократить CLAUDE.md до ≤200 строк. Вынести в skills: `game-spec`, `golden-screenshot`, `perf-budget`, `science-card`, `gemini-art-queue`, `playtest-report`, `release-gate`.
4. Завести `docs/ops/WEEK.md`, `features.json`, `PROGRESS.md`, `DECISIONS.md` и правило «одна фича за сессию».
5. Собрать style lock pack: 7 turnaround-листов героев (Молли в приоритете), палитру, 5 правил, эталоны окружения. Ничего не генерировать от предыдущих генераций.
6. Запустить `art/queue.yaml` и ежедневный пакет в 09:05 с разметкой 80/20 и реестром `PROVENANCE.md`.
7. Добавить в CI golden-скриншоты 5 ключевых сцен (плаза, Molly Institute, Neuro Lab, вулкан, ледяная пещера) через swiftshader и perf-тест стресс-сцены.
8. Создать `science/claims.json` и CI-проверку, что каждая карточка «Почему так?» ссылается на запись в реестре; fact-checker проходит по существующим текстам Neuro Lab.
9. Написать 20 атак red-team на текстовые цели мухи и добавить в окно целей пометку «отвечает AI (Claude)».
10. Опубликовать страницу «Как сделана игра»: какие ассеты созданы с Gemini и Claude, кто дирижирует, как проверяется наука. Это одновременно защита от сценария Clair Obscur и первый промо-материал. Черновик готовят агенты, публикует Артур.

---

### Источники
GDC 2026 survey: [GamingOnLinux](https://www.gamingonlinux.com/2026/11/gdc-november-2026-survey-shows-40-percent-of-developers-using-generative-ai/), [80.lv](https://80.lv/articles/gdc-2026-survey-55-of-developers-consider-ai-s-impact-on-games-negative/) · [Google Cloud games survey](https://www.googlecloudpresscorner.com/2025-08-18-90-of-Games-Developers-Already-Using-AI-in-Workflows%2C-According-to-New-Google-Cloud-Research) · [Steam AI disclosure](https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/) · [Clair Obscur / IGA](https://www.pcgamer.com/games/rpg/indie-game-awards-pulls-two-awards-from-clair-obscur-over-generative-ai-use-we-have-a-hard-stance-against-gen-ai-in-videogames) · [Arc Raiders](https://www.pcgamesn.com/arc-raiders/ai-voices-replaced) · [Larian](https://www.notebookcheck.net/Larian-Studios-walks-back-generative-AI-use-in-Divinity-after-fan-backlash-clarifies-future-AI-role.1201780.0.html) · [EA/Krafton](https://www.creativebloq.com/3d/video-game-design/why-the-games-industrys-ai-revolution-is-its-biggest-battle-yet) · [Codex Mortis](https://www.pcgamer.com/games/roguelike/this-roguelite-claims-to-have-the-dubious-honor-of-being-the-worlds-first-fully-playable-game-created-100-percent-through-ai-in-a-milestone-for-slop-everywhere/) · Anthropic: [multi-agent research](https://www.anthropic.com/engineering/multi-agent-research-system), [harness design](https://anthropic.com/engineering/harness-design-long-running-apps), [long-running agents](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents), [Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills), [subagents docs](https://code.claude.com/docs/en/sub-agents.md), [costs](https://code.claude.com/docs/en/costs), [subagents blog](https://claude.com/blog/subagents-in-claude-code) · Google: [Nano Banana Pro](https://blog.google/technology/ai/nano-banana-pro), [Gemini 3.1 Flash Image](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-image), [Veo 3.1](https://developers.googleblog.com/en/introducing-veo-3-1-and-new-creative-capabilities-in-the-gemini-api/), [Gemini Omni](https://techcrunch.com/2026/05/19/googles-gemini-omni-turns-images-audio-and-text-into-video-and-thats-just-the-start/), [Gemini work accounts limits](https://support.google.com/gemini/answer/14620100), [Workspace AI limits](https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/about-ai-usage-limits), [API pricing](https://ai.google.dev/gemini-api/docs/pricing), [API terms](https://ai.google.dev/terms) · [EU AI Act Art. 50](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force) · [COPPA 2026](https://www.toyassociation.org/PressRoom2/News/2026-News/updated-coppa-rule-requirements-take-effect-april-22.aspx) · [three.js testing](https://masterallarts.pages.dev/learn/threejs-from-zero/s8-06-testing-3d/)
