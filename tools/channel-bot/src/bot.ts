// The weekly cycle: prepare the issue on Friday evening (preview to the owner), publish on Saturday morning.
import { ask, extractJson } from './claude.ts';
import { check, type Draft, GAME, gateSystem, gateUser, type Inputs, systemPrompt, userPrompt } from './compose.ts';
import { escapeHtml } from './format.ts';
import { GitHub } from './github.ts';
import { DEFAULT_PLAN, draftDue, issueDate, type Plan, publishDue } from './schedule.ts';
import type { Store } from './state.ts';
import { type Photo, Telegram } from './telegram.ts';

export interface Config {
  telegramToken: string;
  anthropicKey: string;
  githubToken: string;
  repo: string;
  channel: string; // @username or -100… id
  owner: number; // the owner's private chat id; the only person the bot listens to
  model: string;
  gateModel: string;
  mode: 'auto' | 'approve'; // auto = publish without waiting (decided by Artur 2026-11-23); approve = only after /approve
  plan: Plan;
  dryRun: boolean; // publish into the owner's chat instead of the channel
}

export function configFromEnv(env = process.env): Config {
  const need = (k: string) => { const v = env[k]; if (!v) throw new Error(`missing env ${k}`); return v; };
  return {
    telegramToken: need('TELEGRAM_BOT_TOKEN'),
    anthropicKey: need('ANTHROPIC_API_KEY'),
    githubToken: need('GITHUB_TOKEN'),
    repo: env.GITHUB_REPO ?? 'Artur-Iskhakov/lelimoplanet',
    channel: need('CHANNEL_ID'),
    owner: Number(need('OWNER_CHAT_ID')),
    model: env.CLAUDE_MODEL ?? 'claude-sonnet-5-5',
    gateModel: env.GATE_MODEL ?? env.CLAUDE_MODEL ?? 'claude-sonnet-5-5',
    mode: env.PUBLISH_MODE === 'approve' ? 'approve' : 'auto',
    plan: { ...DEFAULT_PLAN, draftHour: Number(env.DRAFT_HOUR ?? DEFAULT_PLAN.draftHour), publishHour: Number(env.PUBLISH_HOUR ?? DEFAULT_PLAN.publishHour) },
    dryRun: env.DRY_RUN === '1',
  };
}

const HELP = `Команды:
/status — что запланировано
/preview — подготовить выпуск сейчас и показать мне
/regen — переписать подготовленный выпуск
/topic текст — тема следующего выпуска (/topic без текста — сбросить)
/cancel — не публиковать этот выпуск
/publish — опубликовать подготовленный выпуск сейчас
/approve — одобрить (нужно только в режиме approve)
/delete — удалить последний пост из канала (Telegram разрешает в течение 48 часов)
/pause, /resume — выключить и включить автопубликацию`;

export class Bot {
  tg: Telegram;
  gh: GitHub;
  private busy = false;
  private lastTry = 0;
  channelUsername?: string;

  cfg: Config;
  store: Store;
  constructor(cfg: Config, store: Store, deps?: { tg?: Telegram; gh?: GitHub }) {
    this.cfg = cfg;
    this.store = store;
    this.tg = deps?.tg ?? new Telegram(cfg.telegramToken);
    this.gh = deps?.gh ?? new GitHub(cfg.githubToken, cfg.repo);
  }

  private get s() { return this.store.state; }
  private say(html: string) { return this.tg.sendMessage(this.cfg.owner, html).catch(e => console.error('owner message failed:', String(e))); }

  async inputs(issue: string): Promise<Inputs> {
    const since = this.s.lastPostAt ?? new Date(Date.now() - 14 * 86400_000).toISOString();
    const [style, calendar, shotCatalog, changelog, merged, manifest] = await Promise.all([
      this.gh.text('promo/channel/STYLE.md'), this.gh.text('promo/channel/CALENDAR.md'), this.gh.text('promo/channel/SHOTS.md'),
      this.gh.text('CHANGELOG.md'), this.gh.mergedSince(since), this.gh.shots(),
    ]);
    if (!style) throw new Error('promo/channel/STYLE.md not found on main');
    return {
      issue, style, calendar: calendar ?? '', shotCatalog: shotCatalog ?? '', changelogHead: (changelog ?? '').slice(0, 12000), merged,
      history: this.s.history, available: manifest?.shots.map(s => ({ id: s.id, title: s.title })) ?? [], override: this.s.topicOverride,
    };
  }

  /** Write the issue: up to 3 attempts, each through the code checks and the Claude gate. */
  async prepare(issue: string): Promise<Draft> {
    const inp = await this.inputs(issue);
    let feedback: string[] = [];
    for (let attempt = 1; attempt <= 3; attempt++) {
      const reply = await ask({ apiKey: this.cfg.anthropicKey, model: this.cfg.model }, systemPrompt(inp.style), userPrompt({ ...inp, feedback }));
      let raw: Draft;
      try { raw = extractJson<Draft>(reply); } catch (e) { feedback = [`ответ не JSON: ${String(e)}`]; continue; }
      const { problems, draft } = check(raw, inp);
      if (problems.length) { feedback = problems; console.log(`attempt ${attempt}: ${problems.length} problems`); continue; }
      const gate = extractJson<{ pass: boolean; problems: string[] }>(await ask({ apiKey: this.cfg.anthropicKey, model: this.cfg.gateModel, maxTokens: 1500 }, gateSystem(inp.style), gateUser(draft, inp.changelogHead)));
      if (!gate.pass) { feedback = gate.problems?.length ? gate.problems : ['гейт отклонил без объяснения']; console.log(`attempt ${attempt}: gate said no`); continue; }
      this.s.prepared = { issue, draft, preparedAt: new Date().toISOString(), cancelled: false };
      this.s.topicOverride = undefined;
      this.store.save();
      return draft;
    }
    throw new Error(`3 попытки не прошли проверки: ${feedback.join('; ')}`);
  }

  async photos(ids: string[]): Promise<Photo[]> {
    const manifest = await this.gh.shots();
    const out: Photo[] = [];
    for (const id of ids) {
      const s = manifest?.shots.find(x => x.id === id);
      if (s) out.push({ name: `${id}.png`, bytes: await this.gh.bytes(`shots/${s.file}`, 'channel-shots') });
    }
    return out;
  }

  /** The post as readers see it: photos with the caption, then the text (if any), then the quiz.
   *  Albums cannot carry buttons, so ▶️ Play (+ 🔬 source) goes on the last message: the text, or the quiz, or a short line. */
  async send(chat: string | number, d: Draft): Promise<number[]> {
    const photos = await this.photos(d.shots);
    const buttons = [{ text: d.button_text, url: d.link || GAME }, ...(d.source_url ? [{ text: '🔬 Откуда данные', url: d.source_url }] : [])];
    const ids: number[] = [];
    if (photos.length >= 2) ids.push(...(await this.tg.sendAlbum(chat, photos.slice(0, 10), d.caption_html)).map(m => m.message_id));
    else if (photos.length === 1) ids.push((await this.tg.sendPhoto(chat, photos[0], d.caption_html)).message_id);
    const text = photos.length ? d.body_html : [d.caption_html, d.body_html].filter(Boolean).join('\n\n');
    if (text) ids.push((await this.tg.sendMessage(chat, text, d.quiz ? undefined : buttons)).message_id);
    if (d.quiz) ids.push((await this.tg.sendQuiz(chat, d.quiz.question, d.quiz.options, d.quiz.correct, d.quiz.explanation, buttons)).message_id);
    else if (!text) ids.push((await this.tg.sendMessage(chat, `▶️ <a href="${d.link || GAME}">lelimoplanet.com</a>`, buttons)).message_id);
    return ids;
  }

  async preview(issue: string) {
    const p = this.s.prepared!;
    await this.say(`🗞 <b>Выпуск ${issue}</b>: [${escapeHtml(p.draft.rubric)}] ${escapeHtml(p.draft.topic)}\nНиже он ровно так, как увидит канал.`);
    await this.send(this.cfg.owner, p.draft);
    const when = `суббота ${String(this.cfg.plan.publishHour).padStart(2, '0')}:00`;
    await this.say(this.cfg.mode === 'auto'
      ? `⏰ Опубликую сам: ${when}. Не публиковать — /cancel, переписать — /regen, другая тема — /topic …`
      : `⏸ Режим approve: опубликую в ${when}, только если ответишь /approve.`);
  }

  async publish(issue: string) {
    const p = this.s.prepared;
    if (!p || p.issue !== issue) throw new Error('нет подготовленного выпуска');
    const target = this.cfg.dryRun ? this.cfg.owner : this.cfg.channel;
    const ids = await this.send(target, p.draft);
    const link = this.channelUsername && !this.cfg.dryRun ? `https://t.me/${this.channelUsername}/${ids[0]}` : undefined;
    this.s.published.unshift({ issue, at: new Date().toISOString(), messageIds: ids, firstLink: link });
    this.s.history.unshift({ issue, topic: p.draft.topic, topic_key: p.draft.topic_key, rubric: p.draft.rubric, shots: p.draft.shots });
    this.s.history = this.s.history.slice(0, 60);
    this.s.published = this.s.published.slice(0, 60);
    this.s.lastPostAt = new Date().toISOString();
    this.store.save();
    await this.say(`✅ Опубликовано${this.cfg.dryRun ? ' (DRY_RUN: только тебе)' : ''}: ${escapeHtml(p.draft.topic)}${link ? `\n${link}` : ''}\nУдалить — /delete`);
  }

  private fail(issue: string, e: unknown) {
    const error = String(e instanceof Error ? e.message : e).slice(0, 500);
    console.error(`issue ${issue}: ${error}`);
    this.s.failures.unshift({ issue, at: new Date().toISOString(), error });
    this.s.failures = this.s.failures.slice(0, 20);
    this.store.save();
    return this.say(`⚠️ Выпуск ${issue}: ${escapeHtml(error)}`);
  }

  /** Called every 30 s. Idempotent: state says what is already done, so restarts are safe. */
  async tick(now = new Date()) {
    if (this.busy || this.s.paused) return;
    const issue = issueDate(now);
    if (this.s.published.some(p => p.issue === issue)) return;
    const prepared = this.s.prepared?.issue === issue ? this.s.prepared : undefined;
    const canTry = Date.now() - this.lastTry > 30 * 60_000; // a failed attempt waits 30 min before the next
    this.busy = true;
    try {
      if (draftDue(now, this.cfg.plan) && !prepared && canTry) {
        this.lastTry = Date.now();
        try { await this.prepare(issue); await this.preview(issue); } catch (e) { await this.fail(issue, e); }
      } else if (publishDue(now, this.cfg.plan)) {
        if (prepared?.cancelled) return;
        if (!prepared) {
          if (!canTry) return;
          this.lastTry = Date.now();
          try { await this.prepare(issue); } catch (e) { await this.fail(issue, e); return; }
        }
        if (this.cfg.mode === 'approve' && !this.s.prepared?.approved) return;
        try { await this.publish(issue); } catch (e) { this.lastTry = Date.now(); await this.fail(issue, e); }
      }
    } finally { this.busy = false; }
  }

  async command(text: string) {
    const [cmd, ...rest] = text.trim().split(/\s+/);
    const arg = rest.join(' ');
    const issue = issueDate(new Date());
    const p = this.s.prepared?.issue === issue ? this.s.prepared : undefined;
    switch (cmd.replace(/@.*/, '')) {
      case '/start': case '/help': return this.say(HELP);
      case '/status': {
        const last = this.s.published[0];
        return this.say([
          `Режим: ${this.cfg.mode}${this.cfg.dryRun ? ' + DRY_RUN' : ''}${this.s.paused ? ' · ⏸ на паузе' : ''}`,
          `Выпуск ${issue}: ${this.s.published.some(x => x.issue === issue) ? 'опубликован' : p ? `${p.cancelled ? 'отменён' : 'готов'} — ${escapeHtml(p.draft.topic)}` : 'ещё не готов'}`,
          this.s.topicOverride ? `Тема от тебя: ${escapeHtml(this.s.topicOverride)}` : '',
          last ? `Последний пост: ${last.issue}${last.firstLink ? ` ${last.firstLink}` : ''}` : 'Постов ещё не было',
          this.s.failures[0] ? `Последняя ошибка: ${this.s.failures[0].at.slice(0, 16)} ${escapeHtml(this.s.failures[0].error)}` : '',
        ].filter(Boolean).join('\n'));
      }
      case '/preview': case '/regen':
        if (this.busy) return this.say('Уже работаю, подожди минуту.');
        this.busy = true;
        try { await this.say('✍️ Пишу выпуск, это 1–3 минуты…'); await this.prepare(issue); await this.preview(issue); }
        catch (e) { await this.fail(issue, e); }
        finally { this.busy = false; }
        return;
      case '/topic':
        this.s.topicOverride = arg || undefined; this.store.save();
        return this.say(arg ? `Ок, следующий выпуск будет про: ${escapeHtml(arg)}\n/regen — переписать уже готовый.` : 'Тема сброшена, бот выберет по календарю.');
      case '/cancel':
        if (!p) return this.say('Отменять нечего: выпуск ещё не готов. Чтобы не публиковать вообще — /pause.');
        p.cancelled = true; this.store.save(); return this.say('Ок, этот выпуск не выйдет. Вернуть — /regen.');
      case '/approve':
        if (!p) return this.say('Нечего одобрять: выпуск ещё не готов.');
        p.approved = true; p.cancelled = false; this.store.save(); return this.say('Одобрено.');
      case '/publish':
        if (!p) return this.say('Нет готового выпуска: сначала /preview.');
        if (this.s.published.some(x => x.issue === issue)) return this.say('Этот выпуск уже опубликован.');
        try { await this.publish(issue); } catch (e) { await this.fail(issue, e); }
        return;
      case '/delete': {
        const last = this.s.published[0];
        if (!last) return this.say('В канале ещё нет постов бота.');
        try {
          await this.tg.deleteMessages(this.cfg.dryRun ? this.cfg.owner : this.cfg.channel, last.messageIds);
          this.s.published.shift();
          if (this.s.prepared?.issue === last.issue) this.s.prepared.cancelled = true; // or tick() would publish it again
          this.s.history = this.s.history.filter(h => h.issue !== last.issue);
          this.store.save();
          return this.say(`🗑 Пост ${last.issue} удалён. Он не выйдет снова сам: этот выпуск отмечен как отменённый.`);
        } catch (e) { return this.say(`Не удалось удалить: ${escapeHtml(String(e))}. Удали вручную в канале.`); }
      }
      case '/pause': this.s.paused = true; this.store.save(); return this.say('⏸ Автопубликация выключена. /resume — включить.');
      case '/resume': this.s.paused = false; this.store.save(); return this.say('▶️ Автопубликация включена.');
      default: return this.say(HELP);
    }
  }
}
