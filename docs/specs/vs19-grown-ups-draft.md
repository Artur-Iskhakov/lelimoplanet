# VS-19 "For grown-ups" page: draft text (v0.1, 2026-12-13)

Status: DRAFT by an agent. Artur publishes it; safety-gate reviews it first. Nothing here is legal advice. Source rows: `docs/specs/vertical-slice.md` §7 VS-19, §8, §10 standing conditions, §12; `docs/specs/reviews/2026-11-23-safety-gate-vertical-slice-v1.1.md` (R1-R12).

**Read this before publishing.** Three sentences below describe the game AFTER VS-00a/VS-00b, not today's code. Today there is no prune, no `forget` and no helper schema in `server/` (grep: no `forget` or retention code). They are marked `[AFTER VS-00b]` or `[AFTER VS-00a]`. Do not publish until those are merged (standing condition 2). Markers are not part of the page.

---

## 1. Page text (EN)

**For grown-ups**

Leo Planet is a free game with science inside. Here is what we keep, where, and how to have it deleted. It is short on purpose.

**What we keep**
- A nickname, and a secret PIN (4 to 6 digits). We keep the PIN only in scrambled form, not as digits.
- Game progress: coins, buildings, the hero look, stars, and which tasks were answered right or wrong (so the child can see their own progress).
- Small play counts: how long a session lasted, which lab was opened, and whether a goal came from a card, the parser or the helper. Never the words typed.
- Feedback, if someone sends it from the Esc menu: a face and, for older players, a short note.
- Your device keeps a few settings (nickname, hero look, sound, language). We use no cookies.

**What we do not keep or do**
- No ads. No analytics or tracking tools. We never sell or share data for marketing.
- No photos, voices, real names, e-mails or birthdays. Please do not use a real name as a nickname.
- Chat messages are shown to players who are online and are not saved by us.

**Where it lives**
One server run by Fly.io in Frankfurt, Germany. A nightly safety copy is also kept at Cloudflare (storage in the EU is not yet confirmed, see open question 3).

**How long** `[AFTER VS-00b]`
- Play counts: 90 days.
- Feedback notes: 30 days (the face rating follows the 90 days).
- Safety copies: 30 days.
- Progress: until you ask us to delete it.

**The Claude helper (optional)** `[AFTER VS-00a]`
In the full Neuro Lab, older players can type one short sentence about what the fly should do. When the helper is on, only that sentence goes to Anthropic (the company that makes Claude), only to pick one of our fixed goal cards. We do not store it and do not link it to a player. Children never chat with an AI in Leo Planet. The little path has no typing at all. Anthropic handles the sentence under its own rules.

**Chat**
Leo Planet has a short text chat for players who are online. At this stage the game is open to family and friends and an adult watches. Chat will be switched off, and access restricted, before any wider opening.

**Delete your child's data** `[AFTER VS-00b]`
Write to us with your child's nickname. We remove everything for that nickname from the game at once: progress, buildings, play counts, feedback. Old safety copies are gone within 30 days. We will answer within [REPLY TIME - Artur decides].

**Contact:** [CONTACT - Artur fills in]

**Science label**
The fly brain in Neuro Lab is a model of a real fruit-fly brain. Sources are listed in the game credits.

---

## 2. RU

**Для взрослых**

Leo Planet — бесплатная игра с наукой внутри. Здесь написано, что мы храним, где и как это удалить. Коротко, специально.

**Что мы храним**
- Ник и секретный PIN (4–6 цифр). PIN хранится только в «перемешанном» виде, не цифрами.
- Прогресс в игре: монеты, постройки, вид героя, звёзды и какие задания решены верно или неверно (чтобы ребёнок видел свой прогресс).
- Небольшие счётчики игры: сколько длилась сессия, какая лаборатория открыта, откуда взялась цель (карточка, разбор текста или помощник). Никогда не сами слова.
- Отзыв, если его отправили из меню Esc: смайлик и, для старших, короткая заметка.
- Устройство хранит несколько настроек (ник, вид героя, звук, язык). Cookie мы не используем.

**Чего мы не храним и не делаем**
- Нет рекламы. Нет аналитики и трекеров. Мы не продаём данные и не передаём их для маркетинга.
- Нет фото, голосов, настоящих имён, e-mail и дат рождения. Пожалуйста, не используйте настоящее имя как ник.
- Сообщения чата видят игроки, которые сейчас онлайн; мы их не сохраняем.

**Где это лежит**
На одном сервере Fly.io во Франкфурте (Германия). Ночная резервная копия также хранится в Cloudflare (хранение в ЕС пока не подтверждено, см. открытый вопрос 3).

**Как долго** `[ПОСЛЕ VS-00b]`
- Счётчики игры: 90 дней.
- Заметки отзывов: 30 дней (смайлик — 90 дней).
- Резервные копии: 30 дней.
- Прогресс: пока вы не попросите удалить.

**Помощник Claude (необязателен)** `[ПОСЛЕ VS-00a]`
В полной Neuro Lab игроки постарше могут напечатать одну короткую фразу о том, что должна делать муха. Когда помощник включён, только эта фраза уходит в Anthropic (компания, которая делает Claude), и только чтобы выбрать одну из наших готовых карточек цели. Мы её не сохраняем и не связываем с игроком. Дети в Leo Planet не общаются с ИИ. В маленьком режиме печатать нельзя вообще. Anthropic обрабатывает фразу по своим правилам.

**Чат**
В Leo Planet есть короткий текстовый чат для игроков онлайн. Сейчас игра открыта для семьи и друзей, и взрослый следит за игрой. Чат отключат, а доступ ограничат до любого более широкого открытия.

**Удалить данные ребёнка** `[ПОСЛЕ VS-00b]`
Напишите нам ник ребёнка. Мы сразу удалим из игры всё по этому нику: прогресс, постройки, счётчики, отзывы. Старые резервные копии исчезнут в течение 30 дней. Ответим в течение [СРОК ОТВЕТА — решает Артур].

**Контакт:** [CONTACT — Artur fills in]

**Научная метка**
Мозг мушки в Neuro Lab — модель настоящего мозга плодовой мушки. Источники перечислены в титрах игры.

---

## 3. Claim to source map

Line numbers are from `origin/main` as read on 2026-12-13. "Spec" rows are promises of a later feature, not facts about the code today.

| # | Claim on the page | Source | Status |
|---|---|---|---|
| 1 | Nickname + PIN stored | `server/store.ts:13-14` (`Profile.name`, `salt`, `hash`); join message `shared/schema.ts:23`; PIN 4-6 digits `client/src/main.ts:204` | Code, true |
| 2 | PIN scrambled, not plain | `server/store.ts:11` (scrypt), `:223` `hashPin` | Code, true |
| 3 | Progress: coins, buildings, look, stars | `server/store.ts:15-65` (`Profile`); table `players` `:109` | Code, true |
| 4 | Right/wrong answers kept | table `attempts` `server/store.ts:115-120`; written `:148-153` | Code, true |
| 5 | Parent link (parent can see progress) | `server/store.ts:64-65`, `server/world/progress.ts:50` | Code, true; not named on page, see Q6 |
| 6 | Play counts, never words typed | `metrics` table `server/store.ts:126`, writer `:155-158`; `tm` kinds `vertical-slice.md` §8 table (l.285-291); R12 in review l.24 | `tm` kinds are spec (VS-16). Today's kinds also include `arcade ... vs <target>`, `call` kinds and `coach` with another player's name (`server/world/arcade.ts:54`, `toymoon.ts:71`): see Q5 |
| 7 | Feedback: face + note | `server/server.ts:291` (300 chars); little = faces only: spec §8 l.307, VS-00b | Note: code today; faces-only for little: spec |
| 8 | Device keeps settings, no cookies | `client/src/main.ts:44-46`, `:156-157`, `:208` (name and room pass in localStorage); `client/src/ui/app.tsx:72`; `neuro/i18n.ts:258`; grep for `cookie` in `server/ client/src shared/` returns nothing | Code, true. Room pass is stored too (empty when `LEO_OPEN=1`, `fly.toml:12`) |
| 9 | No ads, no analytics, no selling | grep for analytics/gtag/adsense/sentry in `client/` `server/` returns nothing; `client/*.html` has no external URL; policy `vertical-slice.md` §8 l.281 | Code (absence), policy |
| 10 | No photos, voices, real names | Spec §10 l.347 (provenance), §7 VS-12 hint "Don't use your real name" (l.59) | The login hint is NOT live yet (standing condition 2) |
| 11 | Chat not saved | `server/world/economy.ts:128-138` (broadcast only, no DB write); protocol `shared/protocol.ts:91` | Code, true |
| 12 | Chat exists, wider opening later | Spec §10 Q-S1 = C (l.335), §12 l.382, risk 13 l.324; `fly.toml:12` | Spec/decision |
| 13 | One Fly.io server, Frankfurt | `fly.toml:3` `primary_region = "fra"`; volume `fly.toml:15-17`; `docs/DEPLOY.md:10-11` (1 machine) | Config. "As Fly status shows" not verified here: no Fly access; Artur or the tech-lead to run `fly status -a lelimoplanet` |
| 14 | Nightly safety copy at Cloudflare | `docs/DEPLOY.md:12` (R2, nightly, 30 days lifecycle) | Doc. NOT in the brief or the spec: see Q3 |
| 15 | 90 / 30 / 30 days | Spec §8 retention table l.296-303; VS-00b l.251 | Spec only: no prune in code today (`grep prune/forget` in `server/`: only unrelated hits in `flygoal.ts`, `clans.ts`, `raids.ts`, `room.ts`). Today `backups/` keep 24 hourly + 14 daily: `server/store.ts:193-206` |
| 16 | Progress kept until deletion | Spec §8 l.299 (`attempts` with the profile), Q-S4 open (l.341) | Spec |
| 17 | Helper: only the sentence goes to Anthropic | `server/flygoal.ts:113-121` (body is system prompt + sentence only; key in header); handler `server/server.ts:92,131`; client `client/src/neuro/main.ts:346` | Code, true |
| 18 | Helper only on when key set | `server/flygoal.ts:94-95` (404 without key); Q-S2 = B (spec l.336) | Code |
| 19 | Only to pick a card | `server/flygoal.ts:25-36` (system prompt) | Code, true. Today the reply also has `explanation_en/ru` (`:19-20`); removed by VS-00a (spec l.238, 250), not a page claim |
| 20 | We do not store it, not linked to player | `server/flygoal.ts:105-131` (no DB/log write of text; logs only HTTP status/error name `:123,129`); spec §8 l.293 | Code, true. Rate-limit IP kept in memory only (`:41,51`) |
| 21 | Children never chat with an AI; little path no typing | `CLAUDE.md` product rules; spec U9 l.65, VS-13 l.266 | Little path is spec (VS-13), not built yet |
| 22 | Helper in credits / names Anthropic | Spec U18 l.74 | Spec |
| 23 | Delete on request, at once | Spec §8 l.302, l.305; VS-00b l.251 | Spec, not built |
| 24 | Safety copies gone within 30 days | Spec §8 l.301, l.303, l.305; review R2, R4 (l.14, 16) | Spec, not built; includes R2 bucket and `*.migrated` |
| 25 | Contact | Placeholder only | Artur |
| 26 | Brain = model of a real fly brain | Spec §10 l.337 (accepted framing; sources FlyWire/Dorkenwald 2024, Shiu 2024); label MODEL | Spec; claims in `science/claims.json` |

## 4. Open questions for Artur

1. **Publishing gate.** The deletion and retention lines are true only after VS-00b (and the helper lines after VS-00a). Recommendation: publish only after both merge. Until then no non-family child plays (standing condition 2).
2. **Contact channel.** Which e-mail or form? I did not invent one. Also: reply time to promise (draft says a placeholder; recommend 14 days).
3. **Cloudflare R2 backup.** `docs/DEPLOY.md:12` says a nightly DB snapshot and git bundle go to Cloudflare R2, kept 30 days. That is a second place with child nicknames and progress, and it was not in the brief. I named it on the page. Please confirm the bucket's jurisdiction (EU or not) and that the 30-day lifecycle rule is really set; `forget` must reach it within 30 days (spec R4 says "off-server copies follow the same 30 days"). Safety-gate should confirm.
4. **Server logs.** `server/server.ts:230` writes the nickname and the IP address when an account is created, and `:200,:250` write nicknames at leave/join. Fly keeps logs under its own rules. This clashes with "we log nothing about names" and spec R5 (only covers `forget`). Options: A) remove IP and name from those log lines in a small follow-up (recommended); B) say on the page that logs hold nicknames. I wrote nothing about logs on the page; if you pick B, add one line.
5. **Metrics today vs the page.** Existing `metrics` rows hold free-ish text such as another player's nickname (`coach`, `arcade ... vs`) and call kinds. "Never the words typed" is true, but "play counts" may be a little narrow. Safety-gate: acceptable, or narrow the kinds in VS-00b?
6. **Parent link.** A profile can name a "parent" account that sees progress (`store.ts:64-65`). Do we mention it on the page? Recommendation: yes, one line, once the progress view is part of the slice.
7. **Anthropic's own handling.** I wrote "under its own rules" and did not state Anthropic's retention period, because I cannot cite it from the repo. Do you want a link to Anthropic's privacy policy added (I can fetch and cite it)?
8. **Age / consent wording.** The page does not say "parents must allow". Poland's digital age is 16 (spec risk 10). Safety-gate and you: do we add a line "children under 16 should play with a grown-up's OK"? This is a children's-data decision, so I left it out.
9. **Fly status check.** I could not run `fly status` (no Fly access). Please confirm region `fra` in the live app. Config says `fra` (`fly.toml:3`).
10. **Languages and placement.** Page in EN and RU, linked from login and Neuro Lab credits (VS-19 acceptance). Same origin. Who hosts it (a static `client/` page or an in-game panel)? Builder decision, with your OK.
