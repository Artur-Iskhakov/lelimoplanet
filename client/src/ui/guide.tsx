import { GLOWSIDE } from '../../../shared/glowside';
import { STORY } from '../../../shared/missions';
import type { MissionView } from '../../../shared/protocol';
import { RAID_RULES } from '../../../shared/raids';
import { NEW_LANDS } from '../../../shared/shore';
import { SIEGE_RULES } from '../../../shared/siege';
// Player guidance: the story intro (comic panels), the first-time tutorial, Rules & Help, and smart hints.
import { useEffect } from 'preact/hooks';
import { ui, useUI } from './store';
import { stopVoice, voice } from './voice';

// ---------------- Intro story (comic panels over a camera flight) ----------------
// `secs` is a little longer than Molly's recording of the line (tests/shared/voice.test.ts lists the lines)
export const INTRO: { who?: string; text: string; secs: number }[] = [
  { text: 'Year 3026. Home Planet is full. Its people need a new world to live on.', secs: 6.5 },
  { text: 'HQ sends its bravest scout first — YOU — to the green planet everyone calls LEO PLANET.', secs: 7 },
  { text: 'But on the way down, a meteor storm hits your ship…', secs: 5 },
  { text: 'CRASH! The landing pod is safe. You are on Leo Planet. Other crews are here too.', secs: 6.5 },
  { who: 'Professor Dr. Molly', text: 'Scout, this is Dr. Molly from HQ! Collect Levi Coins, learn in my Institute, build the colony — and get Leo Planet ready for the Colony Ship. Good luck!', secs: 11 },
];

export function Intro() {
  const s = useUI();
  const i = s.intro;
  useEffect(() => {
    document.body.classList.toggle('cinematic', i >= 0); // hide the HUD during the story
    if (i < 0) { stopVoice(); return; }
    if (s.introSound) voice(INTRO[i].text); // off at the start (Artur): a tap on 🔇 turns it on
    const next = () => { ui.set({ intro: i + 1 < INTRO.length ? i + 1 : -1 }); };
    const t = setTimeout(next, INTRO[i].secs * 1000);
    const key = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); next(); } else if (e.code === 'Escape') { e.stopPropagation(); ui.set({ intro: -1 }); } }; // stopPropagation: the key that ends the story must not also jump or open the phrases
    window.addEventListener('keydown', key, true);
    return () => { clearTimeout(t); window.removeEventListener('keydown', key, true); };
  }, [i]);
  if (i < 0) return null;
  const p = INTRO[i];
  return (
    <div id="intro">
      <div class="bars top" /><div class="bars bottom" />
      <div class={`comic ${p.who ? 'molly' : ''}`} key={i}>
        {p.who && <img src="/assets/molly/molly-portrait.jpg" alt="" />}
        <button type="button" class="bubble" onClick={() => ui.set({ intro: i + 1 < INTRO.length ? i + 1 : -1 })}>{p.who && <b>{p.who}:</b>} {p.text}
          <small class="more">{i + 1}/{INTRO.length} · click or Space ▸</small></button>
      </div>
      <div class="intro-ctl">
        <button class="pill" aria-pressed={s.introSound} onClick={() => { const on = !s.introSound; ui.set({ introSound: on }); if (on) voice(p.text); else stopVoice(); }}>{s.introSound ? '🔊 voice on' : '🔇 voice off'}</button>
        <button class="pill go" onClick={() => ui.set({ intro: -1 })}>Skip ⏭</button>
      </div>
    </div>
  );
}

// ---------------- Tutorial (first game) ----------------
/** `keys` are drawn as big key pictures; `enter`: the step can also be passed with Enter (in the game the mouse is locked and cannot click a button). */
export const TUTORIAL: { title: string; text: string; goal: string; keys: (string | string[])[]; img?: string; enter?: boolean }[] = [
  { title: 'Move', text: 'Walk with W A S D. Hold Shift to run. Click once, then move the mouse to look around.', goal: 'Walk a few steps', keys: [['W', 'A', 'S', 'D']] },
  { title: 'Collect Levi Coins', text: 'Follow the golden light. Walk into a coin to take it.', goal: 'Collect 3 coins', keys: [], img: '/assets/levi-coin-icon.png' },
  { title: 'Zap!', text: 'Slimy bots attack scouts. Click the mouse or press F to zap them.', goal: 'Zap once', keys: ['F'] },
  { title: 'Keep your coins safe', text: 'You drop your coins when you are knocked out. Coins in the Vault are always safe. Follow the light to the Levi Shop and press E.', goal: 'Open the shop', keys: ['E'], enter: true },
  { title: 'Learn and build', text: 'Learn how things work in the Molly Institute. Then you can build them! Follow the light to the golden door and press E.', goal: 'Go in', keys: ['E'], enter: true },
  { title: 'You are ready!', text: 'Missions are on the right. Esc opens the menu with the Rules. Have fun, Scout!', goal: 'Press Enter', keys: ['Esc'], enter: true },
];
export const nextTutorial = () => { const i = ui.state.tutorial; ui.set({ tutorial: i + 1 < TUTORIAL.length ? i + 1 : -1 }); };

export function Tutorial() {
  const s = useUI();
  const i = s.tutorial;
  // the steps are said only if the voice was turned on in the story
  useEffect(() => { if (s.introSound && s.intro < 0) { if (i >= 0) voice(TUTORIAL[i].text); else stopVoice(); } }, [i, s.intro < 0]);
  if (i < 0 || s.intro >= 0) return null;
  const st = TUTORIAL[i];
  return (
    <div id="tutorial" class="glass" data-last={i === TUTORIAL.length - 1 ? '' : undefined}>
      <div class="tut-head"><img src="/assets/molly/molly-avatar-256.png" alt="" /><b>{i + 1}/{TUTORIAL.length} · {st.title}</b>
        <button class="x" title="Skip the tutorial" onClick={() => ui.set({ tutorial: -1 })}>✕</button></div>
      <div class="tut-body">
        {(st.keys.length > 0 || st.img) && <div class="tut-pic" aria-hidden="true">
          {st.img && <img src={st.img} alt="" />}
          {st.keys.map(k => (Array.isArray(k) ? <div class="wasd">{k.map(x => <kbd class={`k${x}`}>{x}</kbd>)}</div> : <kbd>{k}</kbd>))}
        </div>}
        <p>{st.text}</p>
      </div>
      <div class="tut-foot"><span>🎯 {st.goal}{i === 1 && <b class="tut-n"> {s.tutCoins}/3</b>}</span>
        {st.enter && <button class="pill go" onClick={nextTutorial}>{i + 1 < TUTORIAL.length ? 'Next' : 'Finish'} <kbd>Enter ⏎</kbd></button>}</div>
    </div>
  );
}

// ---------------- Rules & Help ----------------
const RULES: { h: string; p: string[] }[] = [
  { h: '🎯 The goal', p: ['Make Leo Planet ready for colonists: fill the 🌍 Planet Readiness bar (Oxygen → Water → Life → Colony) with your friends. At 100% the Colony Ship lands!', '🚀 Then HQ orders a BIGGER ship — the next level: every stage needs more buildings. Level 2 (Big Ship): machines must also run at night (Batteries!). Level 3 (Star Freighter): the Landing Pad needs a Laser Turret within 14 m. Level 4 (Galaxy Liner, Lev\'s idea): a 🏫 School and ☄️ meteor storms every night. Level 5 (Mothership, Lev\'s idea): 30 Oxygen Generators within 60 minutes of play — or back to level 3! The bar on top shows your level.', '🏃 Gym (Lev\'s idea): press E next to a working Gym of your team and train for 15 s — you run 15% faster for 10 minutes.', 'Along the way: collect Levi Coins, finish HQ missions, learn in the Molly Institute, beat the Meteor Overlord.'] },
  { h: '🎮 Controls', p: ['W A S D move · Shift run · Space jump · mouse/trackpad look · click or F zap · Q dash', 'E use / talk / open (shop, Institute, crews, revive, tune) · C build mode · B Battle Mode · T trade · L Library · J mission journal · P progress & goals · Y/N answer Molly\'s call · Tab players · Enter say something · Esc menu', 'Artifact keys: R freeze · G cloak · H hoverboard · X teleport · Z rover · 1 SUPER'] },
  { h: '🪙 Money', p: ['Levi Coins you CARRY drop in a bag when you are knocked out. Coins in the VAULT (Levi Shop) are always safe.', '💎 Diamond Levi Coin = 100. Artifacts are yours forever: upgrade them (each level costs 2×), sell them back for 50%, or sell them to friends (5 coin tax).'] },
  { h: '🔬 Learning — the Molly Institute', p: ['Study at the Molly Institute on the plaza or inside your own Habitat Dome. You can also learn where you stand: in Build Mode (C) pick a locked 🔒 building and press E, and its topic opens right there. This works only when it is calm: no monster near, no fight, Battle Mode off. It has 8 labs: ⚡ Energy, 🧪 Chemistry, 🌱 Life Sciences, 🧠 Neuroscience, 🎯 Physics, 📐 Math & Engineering, 🚀 Space and ♟️ Strategy & Invention — every topic lives in one of them. While you study you are shielded and can\'t move — but your base is not!', 'Research = explore the lesson + solve 3 tasks (predict, find Bolt-9\'s mistake, put in order, design, calculate). It unlocks buildings. Every right answer gives ⭐ Molly Stars; you need stars for bigger research.', 'The thinking hint is free; the first-step hint costs 1 star. You get 2 tries per task; then Dr. Molly shows the full solution. Mastery % shows how well you know a topic — the 🔁 Daily review (3 tasks, double stars) keeps it high. Everything you learn is saved in your Library (L).'] },
  { h: '🔧 Use what you learned (tuning)', p: ['Press E next to a machine of your team (Solar Panel, Battery, Oxygen Generator, Water Pump, Greenhouse, Turret, Mine, Fuel Plant): Dr. Molly gives you a task made from the REAL numbers of your base.', 'Right answer → the machine works 25% better for 30 minutes (a golden ⚙️ shows it) and you get Molly Stars.'] },
  { h: '🧸 Toy Moon (for little astronauts)', p: ['The rainbow portal on the plaza takes you to Toy Moon — a safe playground with 5 picture games and almost no reading. Collect stickers and hats; every 5 right answers charge your team\'s batteries.'] },
  { h: '☄️ Meteor Shield (teamwork)', p: ['Sometimes HQ warns of a meteor storm. Press U to give 5 coins to the Meteor Shield fund. If the team reaches the target in time, HQ multiplies the fund ×1.6 and shares it with EVERYONE online — givers and non-givers alike.', 'If the shield is not funded, everyone gets their coins back, but meteors hit buildings. That is a public good: best for all when everyone helps, but tempting to let the others pay. Learn the theory in the Molly Institute: ♟️ Strategy & Invention Lab → 🤝 Teamwork & Strategy.'] },
  { h: '🏴 Clans and raids', p: ['Press K: found a clan (up to 4 scouts) or join one when a friend invites you. Clan mates and allies can never hurt each other.', 'Clan leaders choose relations: alliances and peace need both clans to agree; war can be declared by one side. Allies can merge into one clan (🔗 in the Clan panel).', '🏁 Rocket race: every clan builds its OWN base and rocket — power works only inside your team. Players without a clan build together as the Free Colonists. The first team to land each ship gets +50%.', ...RAID_RULES] },
  { h: '☠️ Monster sieges (tower defense)', p: SIEGE_RULES },
  { h: '🏗 Building', p: ['Power is real watts: a Solar Panel gives 900 W by day to machines within 14 m (Oxygen 200 W, Greenhouse 250 W, Pump 300 W, Turret 150 W). Panels that reach the same machines share their watts. At night panels stop — a Battery near a panel gives 600 W. In build mode the ⚡ planner shows the watts.', 'Unpowered machines don\'t count for readiness. Turrets need power to protect your base.', 'Greenhouses grow as fast as their SMALLEST input: light (power), water (a working Pump within 14 m) and CO₂ (a Habitat within 14 m). All three full = 2 coins every 30 s.'] },
  { h: '⚔️ Fighting & safety', p: ['The plaza is a safe zone. Players can only hit each other when BOTH turned on Battle Mode (B).', 'Knocked down? A friend can revive you with E within 12 seconds. A 👜 marker shows the bag with the coins you dropped.', '🌿 Peaceful mode (Esc menu): monsters leave you alone, and you cannot zap them. Good for building and exploring.', 'A red arrow on the screen shows where a hit came from.'] },
  { h: '🤝 Be a good scout', p: ['Press Enter to talk with ready phrases. Be kind: help new scouts and say thank you.', 'Your callsign is not your real name. Never share your real name, address or passwords.', 'Never tell anyone your PIN. The host can remove players who are mean.'] },
];

// ---------------- 🆕 What's new (once after an update) ----------------
/** Bump when there is news worth showing; the card shows once per browser for every new number. */
export const NEWS_VERSION = 36;
/** `on` = shown only while that switch is on. */
export const NEWS: { icon: string; key?: string; title: string; text: string; on?: boolean }[] = [
  { icon: '🌗', key: 'E', title: 'Flip the planet', text: 'Stand at the glowing stone near the plaza and press E. You are on Glowside: no sea, no monsters, and lots to find. Press E again to go home. It is made up!', on: GLOWSIDE },
  { icon: '👁️', key: '8', title: 'Peek first', text: 'Hold 8 to look through to the other side before you flip.', on: GLOWSIDE },
  { icon: '🐚', key: '5', title: 'Tide Shore', text: 'A land bridge goes to a quiet new island. Run and the animals hide. Stand still and they come out.', on: NEW_LANDS },
  { icon: '🌱', title: 'Wake up the land', text: 'The ground is asleep: dry and red. Build a Greenhouse, a Water Pump and an Oxygen Generator, give them power, and watch the plants, the pond and the sky!' },
  { icon: '💬', key: 'Enter', title: 'Say something', text: 'Press Enter and pick a phrase with a picture: Hi! Follow me! Help me, please! No typing. To give coins to a friend, press T.' },
  { icon: '🏛️', title: 'Molly Institute', text: "Dr. Molly's Lab grew into the Molly Institute — 8 labs: Energy, Chemistry, Life Sciences, Neuroscience, Physics, Math & Engineering, Space, Strategy & Invention. A glowing lab has something new for you!" },
  { icon: '🌋', title: 'Danger zones', text: 'The Volcano and the Ice Caves swarm with monster PACKS — hit one and they all come! Coins ×3, and a whole pack drops a bag of 30 coins. Go together!' },
  { icon: '⚡', title: 'Molly Arcade', text: 'In the Math & Engineering Lab of the Molly Institute: race Dr. Molly for 60 seconds of quick maths. Beat her for ⭐ — she gets faster when you do!' },
  { icon: '🏗️', title: 'Building cards', text: 'Look at a building to see its real numbers — and WHY a machine is dark.' },
  { icon: '🎯', key: 'O', title: 'Where to go', text: 'A light beam and an arrow show your next goal and how far it is. O hides it.' },
  { icon: '☠️', key: 'Y', title: 'Sieges like a tower-defense game', text: 'See the next wave and where it comes from. Zapped them all? Press Y to bring the next wave NOW for bonus coins. Get ★★★ for a perfect defence!' },
  { icon: '📍', key: 'I', title: 'Ping', text: 'Point at a spot and press I — your team sees it on the minimap. Next to monsters it says DANGER.' },
  { icon: '🔬', title: "Molly's challenge", text: 'Every lesson starts with a challenge: make the simulation do something. Then Molly tells you why.' },
  { icon: '📈', key: 'P', title: 'Your week', text: 'P shows your Molly Week: 5 right Lab answers a week keep your streak. Ask a parent to set a goal with a real reward!' },
];
export function closeNews() { try { localStorage.setItem('leo.news', String(NEWS_VERSION)); } catch { /* */ } ui.set({ newsOpen: false }); ui.onClose(); }
export function News() {
  const s = useUI();
  if (!s.newsOpen) return null;
  return (
    <div class="overlay dim" id="news">
      <div class="panel news">
        <div class="lab-head"><div class="lab-title"><h2>🆕 WHAT'S NEW</h2><small>New things to try today</small></div>
          <div class="lab-right"><button class="x" onClick={closeNews}>✕</button></div></div>
        <div class="news-grid">{NEWS.filter(n => n.on !== false).map(n => (
          <div class="news-item"><div class="ic">{n.icon}</div><div><h3>{n.title}{n.key && <kbd>{n.key}</kbd>}</h3><p>{n.text}</p></div></div>
        ))}</div>
        <button class="big" onClick={closeNews}>GOT IT — LET'S PLAY!</button>
      </div>
    </div>
  );
}

export function Rules() {
  const s = useUI();
  if (!s.rulesOpen) return null;
  return (
    <div class="overlay dim" id="rules">
      <div class="panel lab">
        <div class="lab-head"><div class="lab-title"><h2>📖 RULES & HELP</h2><small>Read any time from the menu (Esc)</small></div>
          <div class="lab-right"><button class="pill" onClick={() => { ui.set({ rulesOpen: false, intro: 0 }); }}>▶ Watch the story</button>
            <button class="pill" onClick={() => ui.set({ rulesOpen: false, tutorial: 0 })}>🎓 Tutorial</button>
            <button class="x" onClick={() => { ui.set({ rulesOpen: false }); ui.onClose(); }}>✕</button></div></div>
        {RULES.map(r => <div class="rule"><h3>{r.h}</h3>{r.p.map(t => <p>{t}</p>)}</div>)}
      </div>
    </div>
  );
}

// ---------------- HQ mission journal ----------------
/** Numbers of a mission part, with its unit when it has one (1200 W). */
const partNum = (prog: number, count: number, unit?: string) => (unit ? `${prog} / ${count} ${unit}` : `${prog}/${count}`);

/** The current mission's goal: one goal, its steps in order, or its ways (any one finishes it). */
function MissionParts({ m }: { m: MissionView }) {
  if (m.kind === 'steps' && m.parts) return (
    <ol class="jparts steps">{m.parts.map(q => (
      <li class={q.at}><span class="jm">{q.at === 'done' ? '✔' : q.at === 'now' ? '▶' : '·'}</span><span>{q.goal}</span>{q.at !== 'later' && <b>{partNum(q.prog, q.count, q.unit)}</b>}</li>
    ))}</ol>);
  if (m.kind === 'ways' && m.parts) return (
    <>
      <p class="goal">🎯 {m.goal}</p>
      <ul class="jparts ways">{m.parts.map(q => <li><span class="jm">◇</span><span>{q.goal}</span><b>{partNum(q.prog, q.count, q.unit)}</b></li>)}</ul>
    </>);
  return <p class="goal">🎯 {m.goal} — {partNum(m.prog, m.count, m.unit)}</p>;
}

export function Journal() {
  const s = useUI();
  useEffect(() => { if (s.journalOpen) setTimeout(() => document.querySelector('.journal li.now, .jbonus')?.scrollIntoView({ block: 'center' }), 0); }, [s.journalOpen]);
  if (!s.journalOpen || !s.you) return null;
  const mv = s.you.mission;
  const cur = mv.n - 1; // index of the current mission
  const more = STORY.length - cur - 2; // after the current and the next one
  const close = () => { ui.set({ journalOpen: false }); ui.onClose(); };
  return (
    <div class="overlay dim" id="journal">
      <div class="panel lab">
        <div class="lab-head"><div class="lab-title"><h2>📡 MISSION JOURNAL</h2><small>Home Planet HQ story · {Math.min(cur, STORY.length)}/{STORY.length} done</small></div>
          <div class="lab-right"><button class="x" onClick={close}>✕</button></div></div>
        <ol class="journal">{STORY.slice(0, cur + 2).map((m, i) => (
          <li class={i < cur ? 'done' : i === cur ? 'now' : 'later'}>
            <span class="jm">{i < cur ? '✔' : i === cur ? '▶' : '🔒'}</span>
            <div><b>{i > cur && 'Next: '}{m.title}</b>
              {i === cur && <><p class="say">{m.radio}</p><MissionParts m={mv} /></>}
              {i !== cur && <small>{m.goal}</small>}</div>
          </li>
        ))}
          {more > 0 && <li class="more"><span class="jm">🎁</span><div><b>{more} more {more === 1 ? 'mission' : 'missions'} to discover</b></div></li>}</ol>
        {cur >= STORY.length && (
          <div class="jbonus">
            <p class="ok">🏆 You finished the story! Bonus mission {cur - STORY.length + 1}:</p>
            <div class="jnow"><b>{mv.title}</b> · {mv.diamond ? '💎' : `+${mv.reward} LEVI`}<MissionParts m={mv} /></div>
            {!!mv.choices?.length && <>
              <h3>Choose your bonus mission</h3>
              <p class="say">Pick the one you like. If you switch, the new one starts from 0.</p>
              <div class="jchoices">{mv.choices.map((c, k) => (
                <button class={c.now ? 'jchoice on' : 'jchoice'} disabled={c.now} aria-pressed={c.now} onClick={() => ui.send({ t: 'missionPick', k })}>
                  <b>{c.title}</b><span>{c.goal}</span><small>{c.now ? '▶ Doing it now' : `+${c.reward} LEVI`}</small>
                </button>
              ))}</div>
            </>}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Smart hint card ----------------
export function HintCard() {
  const s = useUI();
  if (!s.hint || s.labOpen || s.intro >= 0) return null;
  return (
    <div id="hintcard" class="glass" key={s.hint.id}>
      <img src="/assets/molly/molly-avatar-256.png" alt="" />
      <p><b>Dr. Molly:</b> {s.hint.text}</p>
      <button class="x" onClick={() => ui.set({ hint: null })}>✕</button>
    </div>
  );
}
