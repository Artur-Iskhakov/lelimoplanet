# 🪐 Leo Planet

A 3D browser game: find **Levi Coins**, zap bots, buy artifacts at the **Levi Shop**, and play with friends over the internet.

## ▶️ How to play (on this Mac)
1. Double-click **`Start Leo Planet.command`**. The first start downloads two small tools from GitHub (Bun and Cloudflare Tunnel). It takes about a minute.
2. The game opens in your browser.
3. The Terminal window shows a **Friends link**. It is already copied, so paste it to your friends. They need only a browser (Chrome is best).
4. Keep the Terminal window open while you play. Close it to stop the server.

The room password is inside the link and stays the same.

### 🔗 A permanent friends link (Tailscale Funnel)
Without setup the link (`…trycloudflare.com`) changes on every start. To get a link that never changes:
1. Install **Tailscale for Mac** from tailscale.com/download (free) and log in.
2. Start Leo Planet as usual. The first time, a Tailscale page opens: allow **Funnel** for this Mac, then start Leo Planet again.
3. From now on the Friends link looks like `https://your-mac.your-tailnet.ts.net/#pass=…` and is the same every time — friends can bookmark it.

When the game is closed, the link just shows an error page. To switch the link off completely: `tailscale funnel reset` in Terminal.

If macOS says the file "can't be opened", do this once: right-click the file → **Open** → **Open**.

### Host commands (type in the Terminal window and press Enter)
| Command | What it does |
|---|---|
| `players` | who is online |
| `kick Name` / `ban Name` / `unban Name` | remove a player |
| `resetpin Name` | a player forgot the PIN: their next login sets a new one |
| `give Name 50` | add coins to a player's Vault |
| `say Hello!` | message to everyone |
| `newplayers off` / `on` | pause or allow new names (kept after a restart) |
| `newpassword` | new room password (prints the new friends link) |
| `teach Name oxygen` / `teach Name all` | unlock a research for a player |
| `stars Name 10` | give Molly Stars |
| `progress Name` | what a player learned (right answers per topic) |
| `tp Name 0 0` | move a player (0 0 = plaza) |
| `mission Name m18a` | move a player to a story mission |
| `clans` / `disband TAG` | list clans and relations / remove a clan |
| `npcraid Name` | send Void Raiders to a player's base (night only) — test the defenses |
| `beacon Name 100` | set the coins stored in a player's Command Beacon |
| `level` / `level 3` | show the rocket level / set it (1 = Colony Ship, 2 = Big Ship, 3 = Star Freighter…) |
| `backup` | save a backup now (automatic backups run every hour) |

Saves are in `data/leo.db`, backups in `data/backups/`, logs in `data/logs/`.

## 🎮 Controls
| Key | Action |
|---|---|
| W A S D | move |
| Shift | run |
| Space | jump (more jumps with Spring Shoes, hold for Jet Pack) |
| Mouse / trackpad | look around (click the game first) |
| Arrow keys / Scroll | turn camera / zoom |
| Click or F | zap |
| Q | dash |
| R or right click | Freeze Ray * |
| G | Invisibility Cloak * |
| H | Hoverboard on/off * |
| X | Teleport home * |
| Z | Moon Rover on/off — drive fast, ram bots * |
| B | Battle Mode (PvP) on/off |
| V | high five (stand next to a friend, both press V) |
| C | Build Mode: 1–9 choose a module, R rotate, click build, Backspace remove |
| 1 | SUPER shockwave (when the bar is full) |
| T | trade: sell an artifact, or give coins |
| Y / N | accept / decline a trade offer |
| E | Levi Shop & Vault, **Molly Institute**, revive a friend, talk to a crew astronaut, ride in a friend's rover |
| L | Library — everything you learned |
| J | Mission journal — HQ story missions |
| K | Clans — found, invite, relations |
| U | give 5 coins to the Meteor Shield (when a storm is coming) |
| E (next to your building) | repair it / collect coins from your Command Beacon |
| Enter | say something (ready phrases) · Tab — player list · M — sound · Esc — menu (graphics, music, sensitivity) |

\* only if you own that artifact.

## 🌍 How the game works
- **One world for everyone (1–8 players).** Battle Mode (B) decides who can zap whom. Only players who both have Battle Mode on can hit each other. The plaza is a safe zone.
- **Missions:** Home Planet HQ sends story missions over the radio (29 in the chain), then bonus missions. Team quests appear for everyone, and each helper gets the reward.
- **Day and night:** one day = 8 minutes. At night Shadow Gloops come out. Weather: clear, rain, storm.
- **Meteors** fall every few minutes. Run to the crater for crystals and maybe a 💎 Diamond Levi Coin (worth 100).
- **Coins:** you lose the coins you **carry** when you are knocked out. They drop in a bag that anyone can pick up. Coins in the **Vault** (at the Levi Shop) are safe.
- **Build the colony:** press C to build modules outside the plaza. Power is real watts: a Solar Panel gives 900 W by day to machines within 14 m (Oxygen 200 W, Greenhouse 250 W, Pump 300 W, Turret 150 W); a Battery near a panel gives 600 W at night. Build mode shows a ⚡ power planner. Together, fill the 🌍 Planet Readiness bar: Oxygen → Water → Life → Colony. At 100% the Colony Ship lands!
- **Learn in the Molly Institute** (Prof. Molly Institute of Science & Discovery): the golden star on the plaza. It has 8 labs — ⚡ Energy, 🧪 Chemistry, 🌱 Life Sciences, 🧠 Neuroscience (with the 🪰 Neuro Lab fly brain), 🎯 Physics, 📐 Math & Engineering (with ⚡ Molly Arcade), 🚀 Space and ♟️ Strategy & Invention; every topic lives in exactly one lab (`shared/learning/labs.ts`). Choose your level (Cadet / Engineer / Scientist), explore the lesson, solve tasks (predict, find Robot Bolt-9's mistake, put steps in order, design, calculate) and earn ⭐ Molly Stars. A daily review keeps your mastery high. Research unlocks buildings (Oxygen Generator, Greenhouse, Water Pump, Habitat, Turret, Battery, Landing Pad). Press L for your Library.
- **Zones:** cross the land bridges to the 🌋 **Volcano** (east) and the ❄️ **Ice Caves** (west). The volcano erupts — run from the falling lava bombs, and don't touch the lava lake! Ember Gloops live there. In the Ice Caves the frozen lakes are slippery and Yetis freeze you. Both zones have more coins and rare crystals.
- **Boss — Meteor Overlord:** every ~10 minutes a giant boss falls from the sky. Everyone fights together; the boss calls meteor rain and shadow minions. Defeat it for 💎 Diamonds and big rewards.
- **Clans (K):** up to 4 scouts; leaders choose allies, neutral or war. Clan mates and allies never hurt each other. At night clans at war can raid bases — only while a defender is online, never more attackers than defenders + 1, new players are shielded for 3 days, and the Vault is always safe. Broken buildings stop until repaired (E). The 📡 Command Beacon stores greenhouse coins (+50%); raiders who break it take 30% and occupy the base for a game day.
- **☄️ Meteor Shield (U):** a team game — if everyone online funds the shield in time, HQ multiplies the fund ×1.6 and shares it with everyone.
- **Rival crews:** Terra Builders, Nebula Traders and Void Raiders have camps on the island (squares on the minimap). Press E next to their astronauts to give gifts, ask for help, trade or pay the Raiders. If you make them angry, they attack.
- **Artifacts:** 14 artifacts, 3 levels each. Each upgrade costs 2× the previous price. You can sell an artifact back to the shop for 50% of what you paid, or sell it to a friend (the shop takes a 5 LEVI tax).

## 📝 For the game designer
- `GAME_DESIGN.md` — write your game ideas here.
- `WORLD_IDEAS.md` — ideas from Brawl Stars, Minecraft, 99 Nights, GTA, Warcraft, plus questions for you.
- `shared/artifacts.ts` — the shop list (names, prices).
- `shared/config.ts` — gameplay numbers (speed, jump, hearts, day length…).
- `shared/missions.ts` — HQ missions and team quests (add a line = new mission).

## 🛠 For developers
TypeScript + three.js client (Vite), Node/Bun WebSocket server (`ws`), shared deterministic world in `shared/`.
```
npm ci
npm run build          # -> dist/client + dist/server.mjs
npm start              # http://localhost:3000
```
`dist/` is committed on purpose, so this Mac can run the game without Node/npm.

### 🪰 Neuro Lab (a real fruit-fly brain)
- Open it from the Molly Institute → 🧠 Neuroscience Lab → **OPEN NEURO LAB**, or directly at `http://127.0.0.1:3000/neurolab.html` (`?lang=ru` for Russian).
- Docs: `docs/FLY_MODE.md` (research, architecture, plan), `docs/NEURO_LAB_SPEC.md` (build spec), data credits in `client/public/neuro/ATTRIBUTION.md`.
- Rebuild the brain data from the original sources: `tools/neuro/build_data.py` + `node tools/neuro/build_mb.mjs`.
- Slow end-to-end check with the real brain: `LEO_SLOW=1 npx vitest run tests/neuro/closedloop.test.ts`.
- **Optional Claude text goals:** the start script reads the API key from the macOS Keychain (`security add-generic-password -s leo-planet-anthropic -a "$USER" -w`) or, if the Keychain is not usable, from `~/.config/leo-planet/anthropic.key` (chmod 600). The key never goes into the repo. Without a key, goals still work offline (cards + keyword parser).

UI harness (no 3D, fake server in the page — for quick design checks): `npx vite` → http://localhost:5173/harness.html.
Tests: `npx vitest run` (unit + server + full playthrough), `npx playwright test` (browser), `LEO_SHOTS=folder npx playwright test ux-shots` (screenshots of every screen).
