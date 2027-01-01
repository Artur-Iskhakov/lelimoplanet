# Деплой Leo Planet: GitHub → CI → Fly.io → lelimoplanet.com

Схема: Claude работает в ветке → PR → CI (тесты + сборка Docker-образа) → merge в `main` → workflow **Deploy** выкатывает на Fly.io → проверяет живую игру → при сбое откатывает на прошлую версию.

## Как это работает

| Что | Где | Детали |
|---|---|---|
| Код | GitHub `acimp/lelimoplanet` (public; до 30.12.2026 аккаунт назывался `Artur-Iskhakov`) | `main` меняется только через PR с зелёным CI |
| Сервер | Fly.io, приложение `lelimoplanet`, регион `fra` | 1 машина (shared-cpu-1x, 512 МБ), всегда включена. Вторую машину не добавлять: комнаты живут в памяти |
| Сохранения | Fly volume `leo_data` → `/data` | `leo.db` + снапшоты в `/data/backups` (24 часовых + 14 дневных, пишет сам сервер) |
| Бэкап вне Fly и GitHub | Cloudflare R2 | Каждую ночь: git bundle всего репозитория + свежий снапшот базы. Хранится 30 дней (lifecycle rule) |
| Домен | Cloudflare (DNS only, серое облако) | HTTPS-сертификат выпускает Fly |
| Вход | Без пароля комнаты (`LEO_OPEN=1`) | PIN защищает каждого игрока. Лимиты по IP берутся из `Fly-Client-IP` |

**Самовосстановление (первая линия, ADR 002):** сервер сам следит за своим игровым циклом (`LEO_WATCHDOG=1` в `fly.toml`; на Маке выключено — там некому перезапустить, а спящий Мак опаздывает с тиками). Два правила:
- **лаг:** 3 минутных отчёта подряд с `latePct` ≥ 80 % (28.11 было 90 %) → сервер пишет все сохранения, закрывает базу и выходит с кодом 70;
- **зависание:** отдельный поток (worker) видит, что игровой цикл не тикал дольше 4 минут → просит главный поток сохранить и выйти (код 70). Если главный поток не ответил за 60 с, он завис целиком: worker убивает процесс (SIGKILL; прогресс за последние ≤ 2 с может пропасть, спасти его уже нечем).

**Путь SIGKILL на Fly ни разу не проверялся:** staging-приложения у нас нет, в тестах он проверен только локально (busy-loop в дочернем процессе). Он работает, только если node не PID 1 (у нас node запускается дочерним процессом init Fly через `exec setpriv … node` в Dockerfile). Если node окажется PID 1, ядро игнорирует SIGKILL, посланный им самому себе: сервер громко пишет об этом при старте (`node runs as PID 1`), worker не взводит kill, а для зависшего главного потока остаётся только GitHub Watchdog. Если `/data/watchdog.json` не записывается (например, `/data` только для чтения), перезапуска нет, только громкий лог. Страховка во всех этих случаях — GitHub Watchdog.

Первые 10 минут после старта оба правила молчат. **Бюджет перезапусков** в `/data/watchdog.json` (только время): не чаще раза в 30 минут и не больше 3 за 6 часов. Сверх бюджета сервер не перезапускается, а громко пишет в лог `[watchdog] !!! … NOT restarting` — дальше GitHub Watchdog или человек. Так мы не исчерпаем 10 попыток Fly и не получим остановленную машину. Если сохранить не удалось (база заблокирована), сервер **не** выходит, пишет `SAVING FAILED` и пробует на следующей серии. Машину поднимает Fly: `[[restart]] policy = "on-failure"`. Health check Fly (`[[http_service.checks]]`) сам ничего не перезапускает, он только убирает машину из маршрутизации — поэтому 28.11 игра лежала больше суток. В логе: `[watchdog] the game loop is stuck: …` → `Saved.`

**Сторож (Watchdog, вторая линия):** workflow Actions → **Watchdog** проверяет `https://lelimoplanet.com/health`. В расписании стоит «каждые 30 минут», но GitHub урезает расписания: на деле он запускается раз в несколько часов (видели промежутки 8–15 ч). Он ловит то, чего сервер изнутри не видит (процесс замёрз целиком, прокси перестал маршрутизировать, машина остановлена). Две неудачные проверки подряд (с разницей 2 минуты) → один `flyctl apps restart`, не чаще раза в 6 часов и никогда, пока Deploy уже выкатывает (прошёл шаг ожидания). Если API Actions не ответил, перезапуска нет, следующий запуск попробует снова. Итог в summary запуска; красный запуск = перезапуск не помог (GitHub пришлёт письмо), смотреть Fly ops → status / logs. Если игра лежит — не ждать расписания: Actions → Watchdog → Run workflow (или Fly ops → restart).

**`/health`** кроме `ok`, `build`, `online` показывает `uptime` (с), `memMB`, `lag` (`latePct` — доля опоздавших тиков за последнюю минуту, `tickMs` — средняя длина тика) и `counts` (размеры коллекций в памяти: items, loot, bots, npcs, conns, sessions…). Только числа, без имён и секретов. Растущее между проверками число = утечка (так нашли инцидент 27–28.11: монеты от турели копились ~2000 в час).

**Если `/health` не отвечает,** Deploy больше не угадывает: коммит только с docs/tests/art падает с ошибкой «live game unreachable» и не выкатывается; коммит с изменениями игры выкатывается с предупреждением. Завис `flyctl deploy` → через 15 минут он убивается, после чего всё равно идёт «Check the live game»; откат только если эта проверка не прошла.

**Когда выкатывается:** после зелёного CI на `main`, если изменилось что-то, что попадает в игру (правки только в docs/, art/, tests/, .claude/, .github/ и *.md сервер не перезапускают), но не в субботу с 09:00 до 20:00 (Варшава) и только когда онлайн 0 игроков (ждёт до 2 часов). Срочный hotfix: GitHub → Actions → Deploy → Run workflow → `force`.

## Выключатели

Мерцалье (Glowside) и остров Tide Shore включены для всех с 01.01.2027. Каждый выключается отдельно, за пару минут, без нового кода и без сборки:

1. GitHub → Actions → **Fly ops** → Run workflow → `op`: `switches`.
2. `glowside`: `off` и/или `tide_shore`: `off`. Остальное оставить `keep`. Зелёный запуск значит, что живая игра уже показывает новое значение.

Сервер перезапустится, открытая страница сама обновится один раз и покажет экран входа: игроку нужно снова ввести PIN, малышам поможет взрослый. Если в этот момент идёт workflow Deploy, дождаться его конца, иначе они могут помешать друг другу. Работает и в субботу. Значение переживает следующие выкатки, пока его не включат обратно тем же способом (`on`). Проверить: `https://lelimoplanet.com/health`, поле `switches`.

Сохранения не страдают: монеты и находки остаются в базе и снова видны после включения. Строить на острове и на Мерцалье нельзя, поэтому ничья база не пропадёт. Позиция игрока не сохраняется, все входят на площади. Проверено в `tests/server/switches.test.ts` и `tests/e2e/switches.spec.ts`.

Локально: `LEO_GLOWSIDE=0 npm start`, `LEO_NEW_LANDS=0 npm start`.

## Разовая настройка (делает Артур, ~25 минут)

### 1. Fly.io
1. Зарегистрироваться на fly.io, привязать карту.
2. Поставить flyctl на Мак: `brew install flyctl` (или `curl -L https://fly.io/install.sh | sh`), затем `fly auth login`.
3. В Terminal, в любой папке:
   ```sh
   fly apps create lelimoplanet
   fly volumes create leo_data -a lelimoplanet --region fra --size 1 --yes
   ```
4. Ключ Anthropic для целей Neuro Lab (необязательно, без него функция просто выключена). Создай **отдельный** ключ в console.anthropic.com с месячным лимитом трат, потом:
   ```sh
   fly secrets set -a lelimoplanet --stage ANTHROPIC_API_KEY=...
   ```
5. Токен для GitHub Actions, только на это приложение:
   ```sh
   fly tokens create deploy -a lelimoplanet --expiry 8760h
   ```
   Скопируй вывод целиком и вставь в GitHub → репозиторий → Settings → Secrets and variables → Actions → **New repository secret**, имя `FLY_API_TOKEN`.
6. GitHub → Actions → **Deploy** → **Run workflow** (галочку `force` можно не ставить). Через 3–5 минут игра откроется на https://lelimoplanet.fly.dev.

### 2. Перенос сохранений с Мака (один раз)
> **Сделано 2026-11-23 15:08 (Артур):** `data/leo.db` с Мака (212 992 байт, изменён 23.11 00:18) загружен как `/data/restore.db`, приложение перезапущено (machine 8d99d44f214458, fra). В логе: `[restore] restore.db is now the live save (the old one is in backups/)`. Прежнее сохранение Fly лежит в `/data/backups/before-restore-*.db`. Повторять не нужно.

Сервер при старте проверяет файл `/data/restore.db`. Если это база SQLite, она становится живым сохранением, а прежнее сохранение уходит в `/data/backups/before-restore-…db`. Файл, который не является базой, сервер переименовывает в `restore.db.rejected` и не трогает текущее сохранение.
1. На Маке закрой окно Terminal с игрой (Ctrl+C). Сервер сохранит всё и закроет базу.
2. В Terminal:
   ```sh
   cd ~/Documents/GitHub/leo-planet-3d
   fly ssh sftp shell -a lelimoplanet
   put data/leo.db /data/restore.db
   ```
   Затем выйди из sftp (Ctrl+D).
3. GitHub → Actions → **Fly ops** → Run workflow → `restart`. Можно и с Мака: `fly apps restart lelimoplanet`.

### 3. Домен lelimoplanet.com
1. Купить в Cloudflare Registrar, auto-renew включён.
2. Actions → **Fly ops** → `domain`. Workflow выпустит сертификаты для `lelimoplanet.com` и `www`, выделит общий IPv4 (бесплатно) и IPv6 и выведет в лог готовые DNS-записи.
3. Внести эти записи в Cloudflare DNS (Proxy status: **DNS only**, серое облако): `A @`, `AAAA @`, `CNAME www → lelimoplanet.fly.dev`.
4. Через 5–30 минут снова запустить `domain`: сертификаты должны быть в статусе Issued.
5. В `deploy.yml` поменять `URL` на `https://lelimoplanet.com`.

### 4. Бэкап в Cloudflare R2
1. Cloudflare → R2 → Create bucket `lelimoplanet-backup`.
2. Bucket → Settings → Object lifecycle rules → удалять объекты старше 30 дней.
3. R2 → Manage API tokens → Create token: **Object Read & Write**, только этот бакет.
4. GitHub Secrets: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (= `lelimoplanet-backup`).
5. Actions → **Backup** → Run workflow, проверить, что в бакете появились `code/…bundle` и `game/…db`.

### 5. Защита ветки `main`
GitHub → Settings → Branches → Add rule для `main`: Require a pull request, Require status checks (`check`, `image`), Do not allow force pushes and deletions.

## Повседневное

| Задача | Команда |
|---|---|
| Статус, домен, перезапуск, логи без Terminal | Actions → **Fly ops** → нужная операция |
| Кто онлайн, команды хоста | `fly ssh console -a lelimoplanet -C "node admin.mjs players"` (любая команда из README вместо `players`) |
| Логи | `fly logs -a lelimoplanet` |
| Статус | `fly status -a lelimoplanet`, https://lelimoplanet.com/health (lag, counts — см. выше) |
| Сторож | Сервер сам (лог `[watchdog]`, `fly logs`); Actions → **Watchdog** — раз в несколько часов сам (GitHub урезает расписание), лучше запустить вручную |
| Откат вручную | `fly releases -a lelimoplanet --image` → `fly deploy -a lelimoplanet --image <прошлый image>` |
| Восстановить код из R2 | скачать `code/…bundle` → `git clone lelimoplanet-ГГГГ-ММ-ДД.bundle` |
| Восстановить базу | `fly ssh sftp shell -a lelimoplanet` → загрузить `.db` в `/data/leo.db` → `fly machine restart` |

## Деньги
Ориентир: $5–10 в месяц за Fly (машина 512 МБ + volume 1 ГБ + трафик) и около $10 в год за домен. R2: бесплатный лимит 10 ГБ, нам хватает с запасом.
