# Деплой Leo Planet: GitHub → CI → Fly.io → lelimoplanet.com

Схема: Claude работает в ветке → PR → CI (тесты + сборка Docker-образа) → merge в `main` → workflow **Deploy** выкатывает на Fly.io → проверяет живую игру → при сбое откатывает на прошлую версию.

## Как это работает

| Что | Где | Детали |
|---|---|---|
| Код | GitHub `Artur-Iskhakov/lelimoplanet` (private) | `main` меняется только через PR с зелёным CI |
| Сервер | Fly.io, приложение `lelimoplanet`, регион `ams` | 1 машина (shared-cpu-1x, 512 МБ), всегда включена. Вторую машину не добавлять: комнаты живут в памяти |
| Сохранения | Fly volume `leo_data` → `/data` | `leo.db` + снапшоты в `/data/backups` (24 часовых + 14 дневных, пишет сам сервер) |
| Бэкап вне Fly и GitHub | Cloudflare R2 | Каждую ночь: git bundle всего репозитория + свежий снапшот базы. Хранится 30 дней (lifecycle rule) |
| Домен | Cloudflare (DNS only, серое облако) | HTTPS-сертификат выпускает Fly |
| Вход | Без пароля комнаты (`LEO_OPEN=1`) | PIN защищает каждого игрока. Лимиты по IP берутся из `Fly-Client-IP` |

**Когда выкатывается:** после зелёного CI на `main`, но не в субботу с 09:00 до 20:00 (Варшава) и только когда онлайн 0 игроков (ждёт до 2 часов). Срочный hotfix: GitHub → Actions → Deploy → Run workflow → `force`.

## Разовая настройка (делает Артур, ~25 минут)

### 1. Fly.io
1. Зарегистрироваться на fly.io, привязать карту.
2. Поставить flyctl на Мак: `brew install flyctl` (или `curl -L https://fly.io/install.sh | sh`), затем `fly auth login`.
3. В Terminal, в любой папке:
   ```sh
   fly apps create lelimoplanet
   fly volumes create leo_data -a lelimoplanet --region ams --size 1 --yes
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

### 2. Перенос сохранений с Мака (один раз, делает Claude по команде)
Текущая `data/leo.db` с Мака загружается на volume, после чего машина перезапускается.

### 3. Домен lelimoplanet.com
1. Купить в Cloudflare Registrar, auto-renew включён.
2. `fly certs add lelimoplanet.com -a lelimoplanet` и `fly certs add www.lelimoplanet.com -a lelimoplanet`.
3. В Cloudflare DNS (Proxy status: **DNS only**, серое облако):
   - `A  @  <IPv4 из fly ips list>` (если Fly дал общий IPv4, используй его, иначе `fly ips allocate-v4 --shared`)
   - `AAAA  @  <IPv6 из fly ips list>`
   - `CNAME  www  lelimoplanet.fly.dev`
4. `fly certs check lelimoplanet.com` должен показать, что сертификат выдан.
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
| Кто онлайн, команды хоста | `fly ssh console -a lelimoplanet -C "node admin.mjs players"` (любая команда из README вместо `players`) |
| Логи | `fly logs -a lelimoplanet` |
| Статус | `fly status -a lelimoplanet`, https://lelimoplanet.com/health |
| Откат вручную | `fly releases -a lelimoplanet --image` → `fly deploy -a lelimoplanet --image <прошлый image>` |
| Восстановить код из R2 | скачать `code/…bundle` → `git clone lelimoplanet-ГГГГ-ММ-ДД.bundle` |
| Восстановить базу | `fly ssh sftp shell -a lelimoplanet` → загрузить `.db` в `/data/leo.db` → `fly machine restart` |

## Деньги
Ориентир: $5–10 в месяц за Fly (машина 512 МБ + volume 1 ГБ + трафик) и около $10 в год за домен. R2: бесплатный лимит 10 ГБ, нам хватает с запасом.
