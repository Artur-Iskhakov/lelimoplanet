// Leo Planet channel bot: a weekly Saturday post in Telegram. Runbook: tools/channel-bot/README.md
//   node src/main.ts            — run forever (Fly)
//   node src/main.ts --preview  — write this week's issue now and send it only to the owner, then exit
import { Bot, configFromEnv } from './bot.ts';
import { issueDate } from './schedule.ts';
import { Store } from './state.ts';

const cfg = configFromEnv();
const store = new Store(process.env.STATE_FILE ?? '/data/state.json');
const bot = new Bot(cfg, store);

if (process.argv.includes('--preview')) {
  const issue = issueDate(new Date());
  await bot.prepare(issue);
  await bot.preview(issue);
  process.exit(0);
}

try { bot.channelUsername = (await bot.tg.getChat(cfg.channel)).username; }
catch (e) { console.error('cannot read the channel (is the bot an admin there?):', String(e)); }
console.log(`channel bot up: mode=${cfg.mode}${cfg.dryRun ? ' DRY_RUN' : ''}, model=${cfg.model}, channel=${bot.channelUsername ?? cfg.channel}`);

let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { stopping = true; store.save(); process.exit(0); });

setInterval(() => { bot.tick().catch(e => console.error('tick:', String(e))); }, 30_000);
bot.tick().catch(e => console.error('tick:', String(e)));

// commands: long polling, only the owner's private chat is heard
while (!stopping) {
  try {
    const updates = await bot.tg.getUpdates(store.state.updateOffset, 50);
    for (const u of updates) {
      store.state.updateOffset = u.update_id + 1;
      const m = u.message;
      if (m?.text && m.chat.id === cfg.owner && m.chat.type === 'private') await bot.command(m.text).catch(e => console.error('command:', String(e)));
    }
    if (updates.length) store.save();
  } catch (e) {
    console.error('getUpdates:', String(e));
    await new Promise(r => setTimeout(r, 10_000));
  }
}
