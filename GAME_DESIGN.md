# Leo Planet — Game Design v2

Built from the designer's answers (Oct 25, 2026). **All proposals approved by Artur.** What is already built: see CHANGELOG.md. ✅ = decided. 💡 = my proposal (say "OK" or change it). ❓ = question for you (see the end).

## 1. The big idea ✅
You are an **astronaut scout** sent from your home planet to find a new world for your people.
You land on **Leo Planet** and must **survive, do missions, build a base, bring life from your home planet, and make the planet ready for colonists.**
Other astronaut crews (bots) want the same planet. You can be friends with them, trade, build together, or fight them for land and resources.

Inspired by: Fortnite, GTA, Minecraft, Brawl Stars, Roblox, Warcraft, Civilization.

### 💡 Six game pillars (equal weight)
| Pillar | What you do |
|---|---|
| **Explore** | Discover areas, caves, the reef, meteor craters, secrets |
| **Survive** | Day/night, weather, seasons, monsters at night, health, death penalty |
| **Build** | Base modules, walls, farms, shops, vehicles |
| **Colonize** | Bring life (plants, animals) from home. Raise the **Planet Readiness** meter |
| **Compete & cooperate** | Friends, rival crews, trading, PvP, team quests |
| **Economy** | Levi Coins, Diamond Levi Coins, shops, player stores, artifacts with levels |

### 💡 The goal: Planet Readiness 0 → 100%
| Stage | What you do | Unlocks |
|---|---|---|
| 1. Oxygen (0–25%) | Build oxygen generators, plant home-planet moss in sealed planters (no O₂ outside yet; `science/claims.json` plaza-no-outdoor-plants); the planet's own wild plants wake up around working greenhouses (`docs/specs/living-land.md`) | Greenhouse |
| 2. Water (25–50%) | Pump water, melt ice from Ice Caves | Farms, first animals |
| 3. Life (50–75%) | Breed organisms from home (plants → small animals → big animals) | Pets, mounts |
| 4. Colony (75–100%) | Build a landing pad, a city, and defenses | Colony Ship lands (big celebration!) → HQ orders a **bigger ship** (next level) |

**🚀 Rocket levels (v1.9):** after a ship lands, the team builds for the next, bigger one. Every level needs 15 more points per stage (5 → 8 → 11 → 14… working buildings of each kind), and new rules: **Level 2 Big Ship** — 🌙 machines must also run at night (Batteries); **Level 3 Star Freighter** and up — 🛡️ the Landing Pad needs a working Laser Turret within 14 m. Reward: 100 × level coins for everyone online. Nothing you built is lost. There is no limit on buildings per player any more.

## 2. The world ✅
- One flat planet now. Later: build a **rocket** and fly to nearby planets, each with its own features.
- **Day/night**: one full day = **8 minutes**.
- **Weather and seasons** change.
- **Areas**: Mint Meadows, Violet Woods, Sunny Dunes, Crystal Groves (already in), plus **Underwater Reef, Volcano, Ice Caves, Robot City, Mushroom Forest** (new).

💡 Seasons: 1 season = 4 days (32 min), so 1 year = about 2 hours. Spring (flowers, rain), Summer (heat, sandstorms in the dunes), Autumn (fog, storms), Winter (snow, frozen lakes you can walk on).
💡 Weather: rain, thunderstorm (lightning can hit tall things), snow, fog, sandstorm, **meteor shower** (rare and exciting).
💡 Map: twice as big as now. The areas are arranged around the landing site so every direction has something different.

| Area | Special thing | Danger | Resource |
|---|---|---|---|
| Underwater Reef | Swim and dive, oxygen bar | Sea monsters | Pearls, coral |
| Volcano | Lava rivers, eruptions | Fire bots, heat | Magma crystals |
| Ice Caves | Slippery ice, frozen secrets | Cold, ice golems | Ice (for water) |
| Robot City | Ruins of an old robot civilization | Guard robots | Tech parts, blueprints |
| Mushroom Forest | Giant glowing mushrooms, bouncy caps | Spore clouds | Spores, medicine |

## 3. The player ✅
- Astronaut, third-person camera behind the hero. Controls: WASD and arrow keys.
- **You create your own hero and powers.**
- **Death**: your home planet drops a med-kit and you heal, but you **lose your Levi Coins**.

💡 **Hero creator (Brawl Stars style):**
- **Look:** pick a suit color, helmet, backpack and badge.
- **Powers:** build them from blocks.
  - **Effect:** damage, freeze, push, heal, shield, speed, invisible.
  - **Shape:** beam, ball, ring around you, dash, wall.
  - **Element:** electric, ice, fire, water, nature.
- **Power budget:** each hero gets 2 normal powers + 1 Super, all within a budget, so nobody is too strong.
- **Hero levels:** powers get stronger as the hero levels up.

💡 **Death penalty, made fair:** you lose all coins **you are carrying**. Coins stored in your **Base Vault** are safe. So going far with lots of coins is a risk, and that makes it exciting (like Fortnite and Minecraft).

## 4. Friends ✅
- 1–6 players in **one world**: co-op and battle together.
- Players can **revive each other, share coins, build a team base, do team quests, and high-five**.

💡 **PvP in one world.** You can't be hurt by other players unless you turn on **Battle Mode** (Warcraft "War Mode" style). Bases and the shop are **safe zones**. Battle Mode gives +20% coins and XP.

## 5. Bots ✅
- **Rival astronaut crews** want to colonize the planet too. You can be friends, trade, build together, or fight and take their resources.
- **Monsters**: Gloop, Zipbot, Rocko (already in), plus new ones for each area.
- **Pets**: animals that help you fight and collect coins.
- **Mounts**: Moon Rover, or ride an animal.

💡 **3 rival crews**, each with its own home planet, color and personality:
- **Builders:** peaceful, love to trade.
- **Traders:** sell rare things, open stores.
- **Raiders:** steal resources and attack at night.

💡 **Friendship meter (−100 to +100)** for each crew:
- Gifts, trades and helping raise it.
- Attacks and stealing lower it.
- **+50:** they trade and help you.
- **−50:** they attack your base.

## 6. Things to find and win ✅
- **Levi Coin** (1).
- **Diamond Levi Coin**: worth 100, rare.
- Star Crystals, Treasure Chests.
- **Weapons and tools** can be found or bought.
- **Artifacts have levels.**
  - Keep the 7 we have.
  - Add: Hoverboard, Pet Drone, Invisibility Cloak, Freeze Ray, Teleport Stone, Mega Magnet.
- **Trading:** players can sell artifacts to each other. A **5 Levi Coin tax** goes to the shop.
- **Selling back:** you can sell artifacts back to the shop.
- **Player stores:** players can build their own store.

💡 Artifact levels: 1 → 2 → 3. Each upgrade costs 2× the price and makes the artifact about 30% stronger.
💡 Selling back to the shop: you get 50% of what you paid.
💡 **Tools:** Laser Axe (wood), Mining Drill (stone, crystals), Scanner (finds hidden things), Builder Gun (places base modules), Water Pump.
💡 **Weapons (no blood):** Zapper, Freeze Ray, Bubble Gun (traps enemies in a bubble), Gravity Hammer, Plasma Bow.
💡 **Levi Coin sources:** coins, chests, meteors, missions, bounties, trading.
💡 **Levi Coin sinks:** shop, upgrades, tax, building, death.

## 7. Missions ✅ (main things to do: survive + missions)
💡 Home Planet HQ sends missions over the radio. Examples:
- "Build your first oxygen generator."
- "Survive the night."
- "Bring 3 magma crystals from the Volcano."
- "Rescue a lost pet in the Mushroom Forest."
- "Make friends with the Builders."
- "Find the Robot City blueprint."

Plus **team quests** for friends, and **daily missions**.

## 8. Top 3 moments (first 10 minutes) ✅
1. **The first fight.** A Gloop attacks near the landing site.
2. **A meteorite falls.** It crashes nearby with a rare crystal and maybe a Diamond Levi Coin inside, and everyone runs to it.
3. **The first buy in the shop.**

## 9. The final boss
❓ (Still open.) We can't use Pikachu in the game. It belongs to Nintendo (Pokémon), so I have to say no to that one. Let's invent our own boss! Ideas:
- **The Meteor Overlord**: arrives inside the biggest meteorite and wants the planet for itself.
- **The Magma Titan**: wakes up in the Volcano.
- **The Crystal Kraken**: lives deep in the Underwater Reef.
- **Your own idea**: give it a name, a look and powers!

## 10. Music ✅ "every music"
💡 The music changes with the moment:
- Calm music in the day.
- Mysterious music at night.
- Epic music in fights and boss battles.
- Each area gets its own theme (reef = dreamy, volcano = drums, Robot City = electronic).

---

## ❓ Open questions — please answer
1. **Graphics style.** You wrote "realistic", but before we picked cartoon/stylized so it runs fast on friends' laptops. My idea: **stylized shapes + realistic light, sky, weather and water** (like Fortnite). OK?
2. **Death.** Do you lose only the coins you carry (vault coins are safe)? Or really ALL coins?
3. **Boss.** Pick one from the list in section 9, or invent your own.
4. **PvP.** Battle Mode switch + safe zones. OK?
5. **Hero powers.** Build powers from blocks with a power budget. OK? Or do you have other ideas?
6. **Rival crews.** Do you like Builders / Traders / Raiders? Give them names and home planets.
7. **Organisms from home.** What lives on your home planet? List 3 plants and 3 animals to bring.
8. **The end.** Is the Colony Ship landing the win? Does the world continue after that, with a rocket to the next planet?
9. **Seasons.** Is 4 days per season OK?
10. **Mounts.** Which animals can you ride? Invent 2–3 alien animals.
11. **Artifact levels.** Are 3 levels, 2× price per upgrade, and 50% sell-back OK?
12. **Weapons and tools list** (section 6). Anything to add or remove?

---

## 🆕 What's already in the game (v1.2)
HQ missions with radio messages, day and night (8 min), rain and storms, meteors, Diamond Levi Coin, the Vault, artifact levels, trading, Battle Mode, dash (Q), high five (V), and 3 rival crews: Terra Builders, Nebula Traders and Void Raiders. Full list: CHANGELOG.md.

## 🆕 v1.3 "Colonize" is in!
Base building (C), Solar power, the Planet Readiness bar (Oxygen → Water → Life → Colony), the Colony Ship landing at 100%, and your SUPER (key 1). Building uses **ready-made modules** for now (option A below). Blocks can come later if you want them.

## 🏛️ Molly Institute and its labs (21 Nov 2026)
Dr. Molly's Lab on the plaza grew into the **Molly Institute** — sign: *"Prof. Molly Institute of Science & Discovery"*. Press E at the golden star: the hub shows the institute-wide things on top (⭐ stars, level, 📚 Library, 🔁 Daily review) and **8 labs, named by theme**. Each lab card shows its topics, how many are researched, the average mastery, and **glows** when a research is ready to start (✨ NEW) or running. Every topic and special card lives in exactly **one** lab (MECE, checked by `tests/shared/labs.test.ts`; data in `shared/learning/labs.ts`).

| Lab | Topics (tech nodes) | Special |
|---|---|---|
| ⚡ Energy Lab | Electric Power, Heat & Melting | — |
| 🧪 Chemistry Lab | Making Oxygen | — |
| 🌱 Life Sciences Lab | How Plants Grow | — |
| 🧠 Neuroscience Lab | How a Fly Learns (`neuro`, landing now) | 🪰 Neuro Lab (real fly brain, new tab) |
| 🎯 Physics Lab | Aim & Motion, Force Fields | — |
| 📐 Math & Engineering Lab | Area & Volume | ⚡ Molly Arcade |
| 🚀 Space Lab | Rocket Fuel, Landing Pad | — |
| ♟️ Strategy & Invention Lab | Teamwork & Strategy, Inventor's Workshop | — |

Professor Dr. Molly is still the character's name. A new topic must be added to one lab in `LABS`, or the test fails.

## 🆕 v2.8 "Danger Zones" — Lev's idea
- 🌋 **Volcano** and ❄️ **Ice Caves** swarm with monster **packs**: a big leader (Magma Golem / Yeti) + 4 (Embers / Frost Gloops). Hit one — they ALL come.
- Coins ×3, a whole pack = a **bag of 30 coins**. Go with a friend!

## 🆕 v2.6 — also new for Saturday
- 🏗️ **Look at a building** → a card with its real numbers: watts made/needed, HP, why it does not work, and how to make it better (🔧 tune, ⬆️ Mk).
- 🆕 A **What's new** card after every update.
- ⚡ **Molly Arcade** in the Math & Engineering Lab of the Molly Institute: race Dr. Molly for 60 seconds of quick maths. She always answers one more than your best — beat yourself to beat her (2 ⭐ per win, 3 wins a day).

## 🆕 v2.5 "Like the Greats" — for Lev to try on Saturday
Ideas from games Lev knows: GTA, tower defense, Warcraft, Synthesis.
- 🎯 **Where to go:** a light beam + arrow + distance shows the next goal (O hides it).
- ☠️ **Sieges like a tower-defense game:** see the next wave and where it comes from; **Y** = bring it now for bonus coins; **★★★** for a perfect defence; turret range circles.
- 🏗️ **Buildings rise** out of a scaffold. 📍 **I** = ping a spot for your team ("come here!" / "danger!").
- 🔬 **Molly's challenge** in every lesson: make the simulation do something, then she explains why.

## 🆕 v2.3–v2.4 — for Lev to try on Saturday
- **Use what you know:** E next to your machines (and 🔧 Tune in the shop for your Jet Pack, Boots, Hoverboard, Rover) — tasks from YOUR numbers make things better for 30 minutes.
- **Molly calls** when your base is in trouble (Y = help): solve it and help arrives.
- **Molly Stars buy Mk II / Mk III** upgrades for all your buildings — and better gear needs the matching research.
- **Fairer sieges**, the first one is a practice siege.
- **P = Progress:** your week, the weekly "Molly Weeks" streak, and a goal for the week (you or your parent can set it).
- **Toy Moon:** stand next to a little astronaut — when they get it right, you get a ⭐ (Cadet Coach).
- ❓ For Lev: which gadget should be tunable next? What should Mk III of the Landing Pad be?

## 🆕 v2.2 "Toy Moon" — for Lev to try
- **🧸 Toy Moon:** a playground island for little astronauts (5–7). Rainbow portal on the plaza. 5 picture games, stickers, hats (🎉 🌼 🧢 👑). Every 5 right answers charge your team's batteries.
- **🔧 Tuning:** press E next to your machines — Dr. Molly makes a task from YOUR base's real numbers. Solve it → the machine works 25% better for 30 minutes (golden ⚙️).
- ❓ For Lev: which game should Toy Moon get next? Should little ones get a pet on Toy Moon?

## 🧪 Playtest for Lev (v2.1, 29 Oct) — try this and tell us
Your answers are in: the second planet is **Libi Planet**, animal astronauts are in, and the colony on Libi grows (you chose the ideas).

**Before you start:** on the login screen pick your **Hero** — 🐸 Finn the Frog, 🦩 Fernando the Flamingo, 🐝 Barbara the Bee or 🦊 Rae the Red Panda. Choose **Medium** graphics to see the animals.

**Try these (about 30–40 minutes):**
1. **Your animal:** run, jump, wave (V). Does it look funny/cool? Which animal is the best? Which animal is missing?
2. **Fly to Libi Planet:** you need a landed ship and 5 ⛽ fuel. E next to your team's Landing Pad. Jump on Libi — low gravity!
3. **Found a colony:** build a Habitat Dome on Libi → ⛺ Outpost. Then try for 🏘️ Town (8 buildings, 2 domes, a ⚗️ Crystal Refinery).
4. **Cargo rockets:** build a 📦 Cargo Launcher on Libi and watch the little rocket fly your fuel home every 30 s.
5. **Monster Siege:** when the alarm comes, defend your base for 3 minutes. Too easy? Too hard?
6. **Molly Institute → ♟️ Strategy & Invention Lab:** try 💡 Inventor's Workshop (after Teamwork & Strategy). Was it fun to beat Robot Bolt-9's compromises?

**Tell us (short answers are fine):**
- What was the most fun thing? What was boring?
- Was anything confusing — what did you not understand?
- Libi Planet: what should live there? (a monster, an animal, a secret?)
- Your City on Libi: what should it unlock?
- One new idea for level 6.

## 🆕 v2.0 "Rocket Race" — for Lev to try
- **Every clan builds its own rocket** and races the others (Clan panel K shows the race). Friends' clans can **merge**.
- **Your ideas are in:** Level 4 = a ☄️ meteor storm every night + a 🏫 School; Level 5 = 30 Oxygen Generators and a 60-minute deadline, or back to Level 3; a 🏃 **Gym** makes you run faster.
- **☠️ Monster Sieges** every ~25 minutes: Mites, Brutes and the Hive Queen attack one base for 3 minutes — survive!
- **Resources:** ore and ice deposits, ⛏️ Mines and ⛽ Fuel Plants. Level 4+ ships need rocket fuel.
- **Defenses:** reinforce walls with ore (3 levels), Gates for your team, Shield Generators.
- **Clan roles:** Engineer, Defender, Scientist.
- **🪐 Planet NOVA:** fly there in your team's rocket (5 fuel), low gravity, rich deposits, build a colony.
- **New graphics** on Medium/High: real 3D models and animated monsters.
- **💡 Inventor's Workshop** in the Molly Institute (♟️ Strategy & Invention Lab): TRIZ — how inventors beat "impossible" problems.
- ✅ **Lev's answers (29 Oct):** the planet is **Libi Planet**; animal astronauts — yes (done in v2.1); colony ideas chosen: a building only on Libi + colony stages + cargo rockets (done in v2.1); level 5 deadline — "don't know", so the game now measures how long teams really need (we tune it after playtests).

## 🆕 v1.9 "Bigger Ships" — for Lev to try
- After the ship lands, the game goes on: Level 2 Big Ship, Level 3 Star Freighter, Level 4 Galaxy Liner, Level 5 Mothership… The bar on the top right shows the level and its rules.
- Build as much as you like — the 40-buildings limit is gone.
- ❓ For Lev: what should make Level 4 and 5 harder? Ideas: meteor storms every night, the ship needs rocket fuel from a factory, colonists need a hospital or a school, the base must survive a Raider attack.

## 🆕 v1.8 "Clans & Defense" — for Lev to try
- **Clans (K):** found a clan with a name, tag and colour; up to 4 scouts. Leaders choose allies, neutral or war.
- **Raids:** at night, clans at war can break each other's buildings (fair-play rules: a defender online, attackers ≤ defenders + 1, new players shielded 3 days, the Vault is always safe). Repair with E.
- **Command Beacon:** stores your greenhouse coins (+50%). If raiders break it, they take 30% and occupy your base for a day.
- **Void Raiders** may raid your base at night — build turrets and walls, or make friends with them.
- **Meteor Shield (U):** a team game — when everyone gives, everyone gets more. Learn why in the Molly Institute: ♟️ Strategy & Invention Lab → 🤝 Teamwork & Strategy.
- Questions for Lev: should clans have a shared base or a clan Lab? What should the clan leader be able to do?

## 🆕 v1.7 "Smarter learning" — for Lev to try
- New task kinds in the Lab: 🔭 **Predict** (guess, then watch), 🤖 **Find Bolt-9's mistake**, 🔢 **Put the steps in order**, ✏️ **Design** (many right answers).
- Wrong answers now say WHY. Hints: 💡 free thinking hint, then 🪜 the first step (−1 ⭐).
- **Mastery %** for every topic, and a **🔁 Daily review** (3 tasks, double stars).
- **Power is real watts now:** a Solar Panel gives 900 W, a Battery 600 W at night, machines need 150–300 W. Build mode shows the ⚡ power planner.
- New HQ missions: **Smart Grid** (4 machines on ONE panel) and **Night Shift** (keep 2 machines running at night).
- **Greenhouses** now grow as fast as their smallest input: light (power), water (a Pump nearby) and CO₂ (a Habitat nearby, because colonists breathe it out).
- Question for Lev: which other buildings should use real numbers? (Ideas: domes that hold as many colonists as their volume allows; turrets you aim by angle; pumps that melt ice with heat.)

## 🆕 v1.6 "Dr. Molly's Lab" — learning is in!
Leo Planet now teaches maths, physics, chemistry and biology **through the game**. Read this, Lev, and tell me what to change!
- **Professor Dr. Molly** (Chief Science Officer of HQ) has a Lab on the plaza. You study there safely (a shield protects you, but your base is not protected).
- **⭐ Molly Stars** — the knowledge money. You earn them with right answers and spend them on bigger research.
- **Research unlocks buildings.** Solar Panel, Wall and Lamp are free. Everything else needs research: Battery (Electric Power), Oxygen Generator (Making Oxygen), Habitat (Area & Volume), Greenhouse (How Plants Grow), Water Pump (Heat & Melting), Laser Turret (Aim & Motion), Landing Pad (all of them).
- **3 levels:** Cadet (Grades 1–5), Engineer (6–9), Scientist (10+). The same topic is taught at each level, just deeper.
- **Each topic** has an Idea, a picture you can play with, the Formula explained, a worked Example, then tasks: sliders and pictures, atom tiles, numbers.
- **Thinking tricks (TRIZ)** appear as hints: Segmentation, The other way round, Feedback, Balance, Nesting…
- **Library (L)** keeps everything you learned and your mistakes to try again.

### 💡 Ideas for the next learning sprints (tell me which first)
1. **MECE missions:** search & rescue (split the map into sectors), greenhouse doctor (find what is wrong).
2. **Game theory** with crews and clans: trust games, auctions, team shields.
3. **TRIZ workshop:** invent better buildings (an ice melter that uses volcano heat…).
4. **Tune buildings** in the Lab (+25% for a day) and **adaptive difficulty**.
5. **Your own tasks:** write a task idea and Dr. Molly will check it!

## 🆕 v1.4 "Fire & Ice" is in!
The 🌋 Volcano (eruptions, lava, Ember Gloops) and the ❄️ Ice Caves (slippery lakes, Yetis), the **Meteor Overlord** boss, the **Moon Rover** (Z, a friend rides with E), and modules ~35% cheaper.

## ✅ Round 2 answers (decided)
1. Boss: **Meteor Overlord** — built in v1.4.
2. Crews: keep Terra Builders, Nebula Traders and Void Raiders. Next: give each crew a goal (builders build, traders run a shop, raiders hunt bases).
3. Building: **modules + blocks** — modules are in, blocks come next.
4. Life from home: Claude invents 3 plants and 3 animals (for the Life stage and greenhouses).
5. Rides and helpers: **all of them**, in this order: rover ✅ → pets (helper animals) → mounts (alien animals you ride).
6. Next areas: **Volcano + Ice Caves** ✅.
7. Heroes: **preset heroes + your own powers**. Power list: Shield, Dash-Ram, Team Heal, Ice Wall, Chain Lightning, Turret Drone.
8. Prices: colony modules **30–40% cheaper** ✅.

## 🗺 Next sprints
1. Pets (helper animals) and the 3 plants + 3 animals from home.
2. Preset heroes with the 6 powers.
3. Block building next to modules.
4. Crew goals, then mounts.
