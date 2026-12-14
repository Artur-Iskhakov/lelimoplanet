// Channel bot: schedule, Telegram HTML, draft checks and the weekly cycle with fake Telegram / GitHub / Claude.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bot, type Config } from '../../tools/channel-bot/src/bot.ts';
import { check, type Draft } from '../../tools/channel-bot/src/compose.ts';
import { balanced, sanitizeHtml, visibleLength } from '../../tools/channel-bot/src/format.ts';
import { draftDue, issueDate, publishDue, wall } from '../../tools/channel-bot/src/schedule.ts';
import { Store } from '../../tools/channel-bot/src/state.ts';

describe('schedule (Warsaw)', () => {
  it('reads the Warsaw wall clock in winter and summer', () => {
    expect(wall(new Date('2026-11-28T08:00:00Z'))).toMatchObject({ hour: 9, weekday: 6 }); // CET = UTC+1
    expect(wall(new Date('2027-06-05T07:00:00Z'))).toMatchObject({ hour: 9, weekday: 6 }); // CEST = UTC+2
  });
  it('the issue is the coming Saturday', () => {
    expect(issueDate(new Date('2026-11-23T10:00:00Z'))).toBe('2026-11-28'); // Monday
    expect(issueDate(new Date('2026-11-27T19:30:00Z'))).toBe('2026-11-28'); // Friday evening
    expect(issueDate(new Date('2026-11-28T23:30:00Z'))).toBe('2026-12-05'); // Sunday 00:30 Warsaw → next week
  });
  it('draft on Friday from 20:00, publish on Saturday 09:00–14:00', () => {
    expect(draftDue(new Date('2026-11-27T18:59:00Z'))).toBe(false); // Fri 19:59
    expect(draftDue(new Date('2026-11-27T19:00:00Z'))).toBe(true); // Fri 20:00
    expect(draftDue(new Date('2026-11-28T08:00:00Z'))).toBe(false); // Sat 09:00 is publish time
    expect(publishDue(new Date('2026-11-28T07:59:00Z'))).toBe(false);
    expect(publishDue(new Date('2026-11-28T08:00:00Z'))).toBe(true);
    expect(publishDue(new Date('2026-11-28T13:00:00Z'))).toBe(false); // Sat 14:00: too late, skip the week
  });
});

describe('Telegram HTML', () => {
  it('keeps Telegram tags, drops others, escapes stray brackets', () => {
    const h = sanitizeHtml('<p><b>Нейро</b> <div>Lab</div> 3 < 5 & <a href="javascript:x">x</a></p><br><span class="tg-spoiler">s</span>');
    expect(h).toBe('<b>Нейро</b> Lab 3 &lt; 5 &amp; <a href="https://lelimoplanet.com">x</a>\n\n<span class="tg-spoiler">s</span>');
    expect(balanced(h)).toBe(true);
    expect(balanced('<b>x<i>y</b></i>')).toBe(false);
  });
  it('counts visible characters like Telegram', () => {
    expect(visibleLength('<b>ab</b> &amp; <a href="https://x.y">c</a>')).toBe(6);
  });
});

const shots = [{ id: 'neurolab.arena', title: 'arena' }, { id: 'neurolab.reward', title: 'reward' }, { id: 'institute.hub' }];
const good = (): Draft => ({
  topic: 'Как муха учится', topic_key: 'neurolab-learning', rubric: 'Наука за кадром',
  caption_html: '<b>Муха учится!</b>\nВ Neuro Lab работает модель мозга мухи на реальной схеме связей FlyWire.',
  body_html: 'Дай 🍬 в нужный момент — и модель запомнит запах.',
  shots: ['neurolab.arena', 'neurolab.reward'], button_text: '▶️ Играть', link: 'https://lelimoplanet.com/neurolab.html?lang=ru',
  quiz: { question: 'Сколько нейронов в модели?', options: ['~1 000', '~139 000', '~86 млрд'], correct: 1, explanation: 'FlyWire v783: 138 639 нейронов.' },
  claims: [{ text: '138 639 нейронов', label: 'REAL', source: 'FlyWire v783 (Dorkenwald et al. 2024)' }],
});

describe('draft checks', () => {
  it('a good draft passes', () => {
    expect(check(good(), { available: shots, history: [] }).problems).toEqual([]);
  });
  it('catches red lines, unknown shots, foreign links, repeats and unlabelled science', () => {
    const d = good();
    d.body_html = 'Sam (8 лет) говорит: игра учит лучше школы! Купи скин. Настоящий мозг мухи!';
    d.caption_html = 'Привет';
    d.shots = ['neurolab.arena', 'nope'];
    d.link = 'https://evil.example/';
    d.claims = [{ text: 'x', label: 'REAL', source: '' }];
    d.quiz = null;
    const p = check(d, { available: shots, history: [{ issue: '2026-11-21', topic: 't', topic_key: 'neurolab-learning', rubric: 'r', shots: ['neurolab.arena'] }] }).problems.join('\n');
    for (const w of ['возраст ребёнка', 'учебного эффекта', 'покупки', 'nope', 'lelimoplanet.com', 'уже была обложкой', 'последних 8', 'нет источника', 'настоящий мозг']) expect(p).toContain(w);
  });
  it('rejects posts that speak as or about "dad" / the son', () => {
    for (const t of ['Мы с папой сделали уровень.', 'Лев, сын автора, придумал вулкан.', 'My dad built it.']) {
      const d = good();
      d.body_html = t;
      expect(check(d, { available: shots, history: [] }).problems.join('\n')).toContain('команды Leo Planet');
    }
  });
  it('allows the kids\' first names and ordinary words', () => {
    const d = good();
    d.body_html = 'Эту механику придумал Лев, а Молли назвала героя. 8 классных механик для всех.';
    expect(check(d, { available: shots, history: [] }).problems).toEqual([]);
  });
});

// ---- the weekly cycle with fakes ----
class FakeTg {
  sent: { chat: string | number; kind: string; text?: string }[] = [];
  id = 100;
  async sendMessage(chat: string | number, text: string) { this.sent.push({ chat, kind: 'text', text }); return { message_id: this.id++ }; }
  async sendAlbum(chat: string | number, photos: unknown[], caption?: string) { this.sent.push({ chat, kind: `album${photos.length}`, text: caption }); return photos.map(() => ({ message_id: this.id++ })); }
  async sendPhoto(chat: string | number) { this.sent.push({ chat, kind: 'photo' }); return { message_id: this.id++ }; }
  async sendQuiz(chat: string | number) { this.sent.push({ chat, kind: 'quiz' }); return { message_id: this.id++ }; }
  async deleteMessages() { return true; }
}
class FakeGh {
  async text(p: string) { return p.endsWith('STYLE.md') ? 'правила' : p === 'CHANGELOG.md' ? '## v2.9 Neuro Lab' : ''; }
  async mergedSince() { return []; }
  async shots() { return { captured: 'x', build: 'y', shots: shots.map(s => ({ ...s, file: `${s.id}.png` })) }; }
  async bytes() { return new Uint8Array([1, 2, 3]); }
}
const cfg: Config = { telegramToken: 't', anthropicKey: 'k', githubToken: 'g', repo: 'a/b', channel: '@leo', owner: 42, model: 'm', gateModel: 'm', mode: 'auto', plan: { draftWeekday: 5, draftHour: 20, publishWeekday: 6, publishHour: 9, publishMinute: 0 }, dryRun: false };

function fakeClaude(drafts: unknown[], gate: { pass: boolean; problems: string[] } = { pass: true, problems: [] }) {
  const queue = [...drafts];
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (_u, init) => {
    const body = JSON.parse(String((init as RequestInit).body));
    const isGate = String(body.system).startsWith('Ты гейт');
    const text = JSON.stringify(isGate ? gate : queue.shift());
    return new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });
  });
}

describe('weekly cycle', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  const mk = (c = cfg) => {
    const store = new Store(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'chbot-')), 'state.json'));
    const tg = new FakeTg();
    const bot = new Bot(c, store, { tg: tg as any, gh: new FakeGh() as any });
    return { bot, tg, store };
  };

  it('Friday 20:00 previews to the owner only; Saturday 09:00 publishes to the channel once', async () => {
    fakeClaude([good()]);
    const { bot, tg, store } = mk();
    await bot.tick(new Date('2026-11-27T19:05:00Z'));
    expect(tg.sent.every(m => m.chat === 42)).toBe(true);
    expect(tg.sent.map(m => m.kind)).toEqual(['text', 'album2', 'text', 'quiz', 'text']);
    expect(store.state.prepared?.issue).toBe('2026-11-28');

    tg.sent = [];
    await bot.tick(new Date('2026-11-28T08:00:30Z'));
    const channel = tg.sent.filter(m => m.chat === '@leo').map(m => m.kind);
    expect(channel).toEqual(['album2', 'text', 'quiz']);
    const noBody = { ...good(), body_html: '' };
    tg.sent = [];
    await bot.send('@x', noBody);
    expect(tg.sent.map(m => m.kind)).toEqual(['album2', 'quiz']); // the buttons ride on the quiz
    expect(store.state.history[0].topic_key).toBe('neurolab-learning');

    tg.sent = [];
    await bot.tick(new Date('2026-11-28T08:30:00Z'));
    expect(tg.sent).toEqual([]); // not twice
  });

  it('/cancel stops the publication; a rejected draft is rewritten with the problems as feedback', async () => {
    const bad = { ...good(), link: 'https://evil.example' };
    const spy = fakeClaude([bad, good()]);
    // commands read the real clock (issueDate(new Date())): pin it to the week the ticks below use, or from
    // Sunday 2026-11-29 on /cancel looks at the next issue and cancels nothing
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-27T19:06:00Z') });
    const { bot, tg, store } = mk();
    await bot.tick(new Date('2026-11-27T19:05:00Z'));
    const asked = spy.mock.calls.map(c => JSON.parse(String((c[1] as RequestInit).body)).messages[0].content as string);
    expect(asked[1]).toContain('ведёт не на lelimoplanet.com');
    await bot.command('/cancel');
    tg.sent = [];
    await bot.tick(new Date('2026-11-28T08:00:30Z'));
    expect(tg.sent.filter(m => m.chat === '@leo')).toEqual([]);
    expect(store.state.published).toEqual([]);
  });

  it('approve mode waits for /approve; the gate can veto', async () => {
    fakeClaude([good(), good(), good()], { pass: false, problems: ['обещает фичу, которой нет'] });
    const { bot, tg, store } = mk({ ...cfg, mode: 'approve' });
    await bot.tick(new Date('2026-11-27T19:05:00Z'));
    expect(store.state.prepared).toBeUndefined();
    expect(tg.sent.at(-1)?.text).toContain('обещает фичу');
  });
});
