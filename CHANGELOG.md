# Changelog

## 2027-01-01: Glowside and Tide Shore
- **🌗 Flip the planet.** Stand at the glowing stone near the plaza and press E. On Glowside the sea is gone, the ground glows and no monster can reach you. Press E to go home from anywhere.
- **Six places on the dry seabed** with twelve pearls. Key 7 opens your page of finds.
- **👁 Peek (hold 8)** shows the other side in a circle around you.
- **Three lights (key 9):** flower light shows the hidden stripes of flowers, warm light shows sleepy animals in their mounds. Dr. Molly may call and ask for help; "not today" is fine.
- **🐚 Tide Shore:** a land bridge leads to a quiet island with eight pools, twelve shells, a big stone arch and four shy animals. Run and they hide, stand still and they come out. Key 5 opens the Shore page.
- Everything you find is saved. Nothing there can hurt you or take your coins.
- Protocol change: `GAME_VERSION` 48 (refresh the page once).
- For the host: both can be switched off in a few minutes without a new build (docs/DEPLOY.md, "Выключатели"). Finds stay in the save.

## Unreleased: build your first building early
- **Your first Solar Panel is now mission 5** (it was mission 17). A light shows a good place outside the plaza, and the card says which key to press. "Treasure Hunter" comes later. If you already have a panel, the mission is done at once. No protocol change.

## Unreleased: one goal at a time, and a Neuro Lab in simple words
- **The middle of the screen is free.** HQ, the tutorial and Molly's hints now speak on the left, one at a time.
- **One goal on the screen:** your first mission waits until the tutorial is done. The colony plan and the team quest are one short line; the plan opens when your mission is about the colony or when you build (C).
- **The line on top says what to do** ("Go to: Levi Shop", "Get back: Your coins"). When there is nothing to point at, the mission card tells you how to go on.
- The tutorial counts every coin you pick up, does not get stuck after a knock-out, and does not start again for a scout who has finished the first mission.
- **🪰 Neuro Lab opens in an easy view:** a big fly, its brain, five game buttons and short words. "🔬 Full lab" brings back every panel, and the game remembers your choice. After the test the lab says if the fly did what you taught it.
- **🌿 Peaceful mode has its own way through fight missions:** collect Levi Coins instead of zapping.
- **Your first fight is a slow Gloop:** the marker no longer leads a new scout to a stone Rocko. The marker to your lost coins goes back to the mission after a while; the 👜 stays on the map.
- Buttons in the Levi Shop take every click, also on a slow computer.
- In a lesson the START RESEARCH button no longer lies on top of "next" and the slider. "For grown-ups" shows only the science, not our own notes. No protocol change.

## Unreleased: a big map and small fixes from the second role-play playtest
- **🗺️ Press M for a big map** with names on it: the plaza, crew camps, ore and ice, your lost coins and 🏠 your base. The round map shows a little house at your base too. The sound switch is in the Esc menu.
- **Ore and ice tell you what to do:** stand next to a deposit and the prompt says to build a Mine.
- **The Golden Helmet shows on every hero** as a gold crown.
- Yetis freeze you only when they hit you, and not again and again: you always get 5 seconds to run.
- Answer boxes take your keys at once, in every task and in Race Molly. The Toy Moon game is now called "More or Fewer?". No protocol change.

## Unreleased: a fair and calm first hour
- **Knocked out? New scouts keep half of their coins.** A 👜 marker shows everybody the bag with the coins they dropped.
- **Hearts come back by themselves:** fast on the plaza and at your base, slowly everywhere else. New scouts get more time to run after a hit, HQ comes in 4 seconds when you play alone, and nobody bites while you answer Molly's call.
- **See who hits you.** A red arrow shows where a hit came from. An orange arrow warns about a monster behind you.
- **🌿 Peaceful mode** (Esc menu): monsters leave you alone, and you cannot zap them. Little astronauts start with it. The game offers it after your first knock-out. A siege goes home when your whole team is peaceful.
- **Your first siege is practice:** nothing breaks and HQ repairs for free. A new base has 10 minutes of peace first.
- **The Meteor Overlord stays far from the plaza,** is weaker against one player and waits until you are not a new scout any more.
- **Longer days, shorter nights:** about 6.5 minutes of day and 2.5 of night.
- Coins from chests, crystals and diamonds count for coin missions. Coins already in the Vault count for "Safe Keeping".
- Fewer boxes on the screen: they no longer cover each other, and chat lines fade. Battle Mode (B) asks first.
- A big banner when your team finishes a stage, and a party for a full sticker book on Toy Moon. Press E at the plaza rocket to see the Colony Ship plan.
- The camera keeps your hero in view: it comes closer at rocks and buildings, and trees turn see-through. Your suit colour shows on Finn, Fernando, Barbara and Rae.
- Race Molly ends when the clock hits 0. Crew astronauts wait while you talk and always say why a gift did not work.
- Protocol change: `GAME_VERSION` 47 (refresh the page once).

## Unreleased: clans keep everything, ice packs walk on ice, Neuro Lab on small screens
- **Clans that merge keep everything:** landing rewards, roles, Libi storage and a running siege. An old offer can no longer say Yes to a different one. Leaving a clan asks twice.
- **Monster packs:** ice monsters walk on the frozen lake, packs go round the volcano crater, and the Invisibility Cloak really hides you from a pack. Yeti and Ember missions have a marker, and a killed Yeti comes back after a few quiet minutes.
- **Tuning:** the task closes when you are knocked out. Speed Boots tasks use true numbers.
- **Neuro Lab:** the reward stops when the NOW! button goes away. "?" cards always keep their ✕ on the screen. On a phone the page scrolls and nothing is hidden.
- **Fly School** never starts frozen and shows the ⭐ you earn. The robot fly's scientist coat has a blue collar and hem. Two children on one computer each keep their own lessons.
- **Two children on one computer:** each child sees their own Worm Lab and Space Map medals. They come back when the child logs in again. Medals from before stay with the child who logged in last on this computer.
- **Neuro Lab** no longer throws away the trained fly of the other child.
- **Planet readiness at 95%** now says what is still needed, such as a Landing Pad.
- Rain is a grey sky, not a white screen (Medium and High). Levi Shop buttons fit their card. At your own Habitat Dome the prompt says MY HABITAT DOME, and E can repair the dome or help a friend next to it. No protocol break.

## Unreleased: the Worm Terrarium (J2)
- **New building: 🪱 Worm Terrarium** (30 coins, key `/` in Build Mode). Learn "How a Fly Learns" in the Neuroscience Lab to open it. Tiny worms crawl in a closed dish, shown much bigger than real. Press E to tap the glass: they crawl backwards. What happens after many taps? And after a rest?
- Protocol change: one new building, `GAME_VERSION` 46 (refresh the page once).

## Unreleased: nothing gets lost when the connection drops
- **A server restart no longer asks everyone for their PIN.** After a lost connection the Institute and the Toy Moon games work again right away.
- **Starting another research no longer loses the first one:** it waits with its progress and continues for free.
- **Machines built before their Solar Panel show their power at once.** "Stage Complete" is done if your base already has a full stage.
- **A siege waits 30 seconds when all defenders go offline,** then the monsters leave without breaking anything. Reloading the page keeps your siege, team quest and Meteor Overlord prize.
- Knocked out on Libi Planet you wake up at its spaceport, near your coins. From Toy Moon you come home next to the portal.
- Up to 10 new players can join from one home in an hour (it was 5). Long formulas and Rocket Lights fit the screen. Neuro Lab: the sound button repeats Molly's line, and the "Brain → body" labels fit. No protocol change.

## Unreleased: clearer lab tasks, keys and login
- **Login:** callsign and PIN are at the top of the form, always on the screen on a small laptop.
- **Keys:** no game key works under the opening story. **Esc** closes the menu, the shop, trade and crew panels. **Y / N** answer a trade offer over any panel. The E prompt always names what E does (at the Toy Moon portal it said "Levi Shop").
- **Institute tasks:** the atom counters have their names back; the cannon task accepts every angle the picture shows as a HIT; a greenhouse that needs two things equally accepts either; the oxygen task uses the real goal of your rocket level.
- **Institute pictures:** ice stays at 0 °C while it melts, and the heater of the Engineer and Scientist lessons counts energy (kJ). The Scientist Area lesson shows a dome.
- **Inventor's Workshop:** all puzzle sentences are rewritten so that they read well.
- Building: the palette shows the Engineer price and the watts of your Mk II and Mk III machines. Worm Lab: the right answer in "Fly or worm?" has a ✓. Neuro Lab: lesson cards fit on a phone and the grown-ups notes fit on a laptop. No protocol change.

## Unreleased: ways in that are easy to find
- **Walk into the rainbow ring and you are on Toy Moon.** No key needed; the ring there brings you home. E still works.
- **E opens the Molly Institute along its whole glass front,** not only on the steps. No protocol change.

## Unreleased: learn where you stand, build at once
- **A locked building? Press E right there.** In Build Mode a locked 🔒 building opens its lesson where you stand; no walk back to the plaza. When the research is done, press **🏗️ BUILD IT NOW**. Away from the plaza this works only when it is calm: no monster near, no fight, Battle Mode off.
- Levi Shop: a **🔬 Learn it** button next to an upgrade that needs research.
- Esc in Build Mode just leaves Build Mode. A small "🖱️ Click to look around" hint shows when the mouse is free.
- While you study you are shielded, and now you also cannot zap, use SUPER or switch Battle Mode on. No protocol change.

## Unreleased: the whole story can be played alone, fairer sieges and rewards
- **No more dead ends in the HQ story.** "Scout Report" counts the areas you already visited. "Team Spirit" also works alone: press V next to a friendly crew astronaut. "Upgrade!" now comes later, when you have the Molly Stars for its research, and the marker leads to the Institute first. If you were on "Upgrade!", "Team Spirit" or "First Contact", you go on with "First Contact".
- **"Magma Miner" and "Frozen Frontier" point at a real crystal** (the marker used to lead into the lava). The Volcano is in the north-east and the Ice Caves in the south-west, and HQ now says so.
- **Siege monsters walk around the plaza** instead of stopping at its edge.
- **Your Laser Turret no longer makes the Void Raiders your enemies.**
- **Molly Stars:** several lab rewards earned together are all paid (only the first one was).
- The Meteor Overlord and the rock golems are solid again, with no holes. Far monsters keep moving when the server is busy. If you join during the meteor warning, you see the meteor. No protocol change.

## Unreleased: Molly has a real-sounding voice
- **Dr. Molly speaks with recordings** (a warm British voice, "Alice") on **Toy Moon** and in **Fly School**, in English. In the story and the tutorial the voice is off at the start: tap 🔇 to hear it. 🔊 on Toy Moon says the line again.
- Only recorded lines are spoken. Everything else stays silent, and every line is still written on the screen. Fixed "a apple" on Toy Moon. No protocol change.

## Unreleased: hits and jumps you can feel
- **Zaps hit harder to the eye:** a monster squashes, jumps back and stands still for a blink (0.07 s) when you hit it. A beaten monster swells and pops away with its own happy sound. Raiders of the rival crews react too, and the SUPER shakes everybody around you.
- **Jumps forgive you:** press Space up to 0.1 s too late (just over an edge, or running down a hill) or 0.1 s too early (just before landing) and you still jump. **Hold Space to jump about a quarter higher;** a short tap jumps as high as before. Your hero stretches on take-off and squashes on landing.
- Zap, hit, hurt, jump and landing sounds have 3 or 4 versions and never play the same one twice in a row. Far fights are quieter.
- Calm lights: no standing still, no camera shake, and the squash is about a third. Who is hit, and how hard, is still decided only by the server. No protocol change.

## Unreleased: the labs are part of the game
- **Neuro Lab, Worm Lab and Space Map open inside the game,** not in a new browser tab. The house button brings you back to the same page of the Molly Institute; you stay online and shielded. Mute and Calm lights work for the lab and the game together.
- **The way into the Institute is smooth:** the room is ready before you reach the door, and the picture fades instead of jumping. No protocol change.

## Unreleased: the land wakes up around your base
- **The meadows and dunes start asleep:** dry red ground, trees with closed buds, dust in the sky. **Your machines wake them.** A working Greenhouse brings back the planet's own wild plants (further with a Pump and a Habitat nearby), a Water Pump fills a pond, an Oxygen Generator filters the dust until the sky is blue.
- It needs power, and a broken machine lets the land fall asleep again. A base that already stands is awake as soon as you log in, and everybody sees the same land. The minimap shows it too.
- New "Why so?" card on the plaza: why is the ground bare? Nobody can breathe outside yet: these plants give off no oxygen. Looks only: no coins, no protocol change.

## Unreleased: no more mechanical voice
- **The computer voice is gone everywhere:** login, story, tutorial, What's New, Molly Institute, tasks, Toy Moon, "Why so?" cards, Neuro Lab, Fly School, Worm Lab and Space Map, in English and Russian. Every line it said is written on the screen. The buttons that only started the voice are gone too.
- Game sounds (coins, zaps, the storm, the small tones in the labs) stay. The 🔊 button in the labs now switches those sounds. No protocol change.

## Unreleased: Space Map, the real Solar System today (J4)
- **New page in the Space Lab of the Molly Institute: 🚀 Space Map.** The Sun, eight planets, the Moon and Pluto stand where they really are today. **Fly** to any of them and see its size, day, year and temperature. **Real size:** guess how far Earth is from a football Sun, then see how empty space is. **Jump** on the Moon, Mars, Mercury, Venus or Pluto, in real time. **To Mars!** Choose a launch day and try to meet Mars: the flight takes about 8 to 9 months, and Mars does not wait.
- Distances are never squeezed. A plate always says how many times bigger the planets are drawn. The "For grown-ups" page says what is real, what was changed in the planet photos and what is a model, and compares our launch days with 11 real launches. The surfaces are maps made from real spacecraft photos (Solar System Scope, CC BY 4.0; Pluto from USGS).
- The first meeting with Mars pays Molly Stars, by the same rules as Neuro Lab. English and Russian, calm mode, read aloud, works on a phone.
- Protocol change: one new experiment kind, `GAME_VERSION` 45 (refresh the page once).

## Unreleased: Worm Lab part 2, smell school and "Fly or worm?" (J2)
- **Smell school:** 20 small computer worms choose between two foods. The purple one gives them a tummy ache. Say where they will go next, and look! Then switch off their Nose, Teacher or Link cells and see if they can still learn.
- **Fly or worm?** Two animals side by side and four questions: who jumps, who has fewer nerve cells, who learns, who sleeps. In the smell question our fly model and our worm model really get a lesson.
- Two smell lessons can pay Molly Stars, by the same rules as before. English and Russian.
- Protocol change: one new experiment kind, `GAME_VERSION` 44 (refresh the page once).

## Unreleased: a bright Institute, a clear view at the Levi Shop
- **The Molly Institute is bright inside,** and no pillar stands in the picture: you see the giant fly, the lab and the brain screen next to the lab list.
- **The camera no longer hides under the roof of the Levi Shop.** Turn away from the shop, next to it or at its counter, and the camera comes close behind you; look down from high up and the roof no longer covers you. A shop pillar between you and the camera turns see-through. No protocol change.

## Unreleased: quick chat, ready phrases instead of typing (E9)
- **Press Enter and pick a phrase with a picture:** Hi! Follow me! Help me, please! There are 12 of them; click one or press its key (1 to 9, 0, - and =). There is no typed chat any more. (Players still choose their own callsign and clan name, and a linked parent can still type a weekly reward.)
- **Give coins to a friend** in the Trade panel (T), as before, at most once in 3 seconds. The typed `/give` command is gone.
- A weekly reward that a player typed for themselves is no longer shown to the player they named as their parent.
- Host: `newplayers off` now stays off after a restart or a deploy; `newplayers` alone shows the setting.
- Protocol change: `say` and `give` replace `chat`, `GAME_VERSION` 43 (refresh the page once).

## Unreleased: Void Raiders go easy on new scouts
- **Until the "Night Watch" mission, Void Raiders are gentler at night too:** they notice a new scout from half as far (11 m), zap less than half as often, and leave the scout alone while a monster is hunting them. For everyone else nothing changes. No protocol change.

## Unreleased: Worm Lab, a tiny worm with 302 nerve cells (J2)
- **New page in the Molly Institute: 🪱 Worm Lab.** Meet C. elegans, a worm about 1 mm long. You see its nerve cells glow as it crawls. **Touch** it at the front and at the back; pick up the **Laser**, switch cells off, say what will happen and check; be a **Detective** and find out what is switched off in a mystery worm; open the **Nerve map** and meet the cells by name.
- The wiring is real (Varshney et al. 2011). How strong the signals are is our model, and the "For grown-ups" page shows where the model and real experiments agree and where they do not.
- Three laser experiments and two solved mysteries can pay Molly Stars, by the same rules as Neuro Lab. English and Russian, calm mode, read aloud, works on a phone.
- Protocol change: two new experiment kinds, `GAME_VERSION` 42 (refresh the page once).

## Unreleased: gentler first nights and a shorter Mission journal
- **New scouts have more time at night.** Until the "Night Watch" mission, only one ordinary monster hunts you at a time, it notices you from half as far, and it winds up and rests longer. One shadow used to knock a new scout out in about 6 seconds. HQ also tells you on the radio when it gets dark that the plaza is safe. The Volcano, the Ice Caves, sieges and the boss are as hard as before.
- **The Mission journal (J) shows what comes next** instead of a long list of "???": your finished missions, the one you do now, the next one, and how many more there are. No protocol change.

## Unreleased: a better first visit
- **The LAND ON LEO PLANET button is always on the screen.** It used to be below the edge on a laptop, so you had to scroll the form to find it. **Your hero now stands next to the form in 3D** and shows every hero you pick at once.
- **The story starts in space.** The first three pictures showed only grey fog. Now you see the crowded Home Planet, your ship flying to Leo Planet (painted from the real game map, with the ringed giant behind it) and the meteor storm.
- **A clear landing.** New scouts no longer land with the black ceiling of the Levi Shop in front of the camera, and the camera stays out from under that roof. Five coins lie straight ahead.
- **One goal at a time.** During the first three missions the screen shows only the mission (the colony plan, team quest, battle and trade buttons come later), and a golden light leads to the nearest coin.
- **The tutorial has pictures of the keys** and shorter words, points at the Levi Shop and the Institute, and goes on with Enter (the mouse pointer is locked in the game, so its Next button could not be clicked).
- **Molly Institute:** the third task card is no longer cut off, and the mission cards no longer shine through the text. No protocol change.

## Unreleased: Blue dance, practice colours, a yuck sound (J1 leftovers)
- **Blue dance:** press 3 when another player is close and your robot fly circles around you under a blue hoop (once per 10 seconds). Alone, or right after a dance, it still does the Moonwalk.
- **Three more band colours for practice:** with a level 4 fly, doing lessons again opens pink (3 times), green (6) and gold (10).
- **"Other flies: shown / hidden" in the Esc menu:** see only your own fly. The choice stays on your computer.
- **Fly School, Sugar:** the fly now has 40 seconds to find the drop, not 25. With the real brain model it finds the first drop in 83% of tries (it was 65%).
- **Fly School, Danger:** the yucky drop has a soft, silly sound.
- Protocol change: the `dance` act and `flydance`, `GAME_VERSION` 41 (refresh the page once).

## Unreleased: Fly School lessons 4-7 and pet levels 3-4 (J1)
- **Four new Fly School lessons open after the hatch, in any order:** Sugar (tap the floor, the fly follows the vinegar smell and eats), Danger (teach the fly to stay away from a made-up Orange smell with a yucky-taste drop), Groom (a puff of air and the fly cleans its antennae) and Brake (try the same lesson with the brake cell off and on and compare). Seven medallions in all. Every line still says if it is real science, our model or a game rule.
- **Your robot fly shows what it learned on the field:** it points to your 🎯 goal (Sniff), stays close to your helmet when a monster is near (Careful), cleans its antennae on your shoulder (Tidy) and wears a little star (Sharp nose).
- **Level 3** (five different lessons): 3 wing colours. **Level 4** (all seven): a scientist's white coat. A new lesson after the hatch also counts for level 2. Still no coins or stars: the fly is the reward.
- Protocol change: pet looks in the `flypet` message, `GAME_VERSION` 40 (refresh the page once).

## Unreleased: lighter network traffic (H10)
- **Monsters farther than 60 m now get a new position 10 times a second instead of 20** (the client keeps them in place between updates). Crew astronauts out of view update once a second. At the plaza with 6 players a snapshot is about 22% smaller; in the danger zones more.
- **A slow connection no longer piles up old snapshots:** while a player's connection still has 64 KB to send, the server skips that player's snapshot (the next one has the newest state). /health shows how many were skipped in the last minute (`lag.snapSkips`).
- Protocol change: `GAME_VERSION` 39 (refresh the page once).

## Unreleased: tasks get harder or easier by themselves (A8)
- **Each Molly Institute topic now finds your level on its own.** The level you chose (Cadet, Engineer, Scientist) stays your start. Answer 4 of the last 5 ★★ or ★★★ tasks of a topic right the first time (with no hint) and that topic gives you tasks one level harder, with a "⬆️ you are ready for Engineer tasks!" message. Miss 3 of the last 4 ★ or ★★ tasks and it quietly gives you tasks one level easier until you are sure again. A topic is never more than one level away from the level you chose, and choosing a level again starts every topic fresh.
- Easy ★ tasks do not move you up, and missing a hard ★★★ task does not move you down. Tuning and Molly's calls keep using your base's numbers. Protocol change: `GAME_VERSION` 38 (refresh the page once).

## Unreleased: Mission journal: steps, ways and choosing your bonus mission (D4)
- **The Mission journal (J) now shows the current mission's steps** (done ✔, now ▶, later) **or its ways** (any one finishes it), each with its own progress.
- **After the story you can choose your bonus mission:** the journal offers HQ's mission and two other kinds (for example a fight, a treasure hunt and a building job). Pick one; if you switch, the new one starts from 0. Rewards are the same size.
- Protocol change: new `missionPick` message, `GAME_VERSION` 37 (refresh the page once).

## Unreleased: Missions v2 (steps, several ways, real watts)
- **HQ missions can now have steps and several ways.** Some bonus missions are done step by step (the HUD shows "step 1 of 2" and HQ radios the next step), and some can be finished in ANY ONE of 2 or 3 ways (the HUD lists every way with its own progress; pick what suits you, alone or with friends).
- **6 new bonus missions** after the story: Supply Drop (crystals OR chests OR a meteor), Helping Hand (a gift OR a revive OR high-fives), Field Scientist (solve tasks, THEN tune a machine), Power Station (build a panel, THEN keep 2 machines running at night), Lights On All Night (your machines use 1200 W at night: how many 600 W Batteries is that?) and Perfect Greenhouse (power, water AND CO₂ for one Greenhouse: a plant grows as fast as its smallest need).
- Players already on a bonus mission may get a different one, starting from 0. Story missions are not changed. Protocol change: the mission now carries its steps or ways, `GAME_VERSION` 36 (refresh the page once).

## Unreleased: danger-zone monsters stay on dry ground; Neuro Lab science texts
- **Fixed: some Volcano and Ice Caves pack monsters appeared in shallow water**, stood still forever and gave no ×3 coins when beaten. Every pack monster now appears (and comes back) on dry ground next to its pack. No protocol change.
- **Neuro Lab texts made more exact** (science check of 22.11): the T-maze badge now says "the fly mostly chose as trained", the 15 million connections are explained, the lesson says "about 140,000 neurons", the smell credits say Banana is an approximate model and Teal is made up too, NeuroMechFly is "not in this lab yet", the optic lobes are the "seeing brain", the shadow raster lists LC4 and LPLC2, and the Russian texts match the English ones («мушка», credits in Russian).

## Unreleased: no voice when the game starts
- **The game no longer talks by itself when it starts.** The story comic is silent at first (the meteor booms still play); tap **🔇 voice off** to hear it read aloud. Toy Moon no longer says hello on its own. Read-aloud buttons (🔊) still work everywhere. No protocol change.

## Unreleased: Void Raiders find their way around the plaza
- **Fixed: Void Raiders could get stuck on the plaza props and rocks** (between the crates and the solar post, or in a ring of big rocks) and never reach a base on the other side, so some bases were never raided. Now a raider that is blocked finds a short way around and walks on. No protocol change.

## Unreleased: Fly School and the pet robot fly (J1)
- **New in Neuro Lab: Fly School.** Three lessons in a row: Jump (the shadow reflex), Drive (a new pad with ▲ ◀ ▶ ▼ that switches on real command cells P9, DNa02 and MDN for one second per tap) and Blue (teach the fly a made-up smell with a treat). A light ribbon shows eye → brain → command cells → legs as it happens, and every line says if it is real science, our model or a game rule.
- **After the three lessons a hatch opens and your fly goes out into the game as a small robot fly.** It follows you, lands on your shoulder when you stand still, and other players see it. Key `2` (or the fly button) calls it home or out.
- **Level 2:** do one more lesson in Fly School and your fly learns the Moonwalk (key `3`, a backward walk, like the real MDN cells) and can wear a coloured band (key `4`). No coins or stars: the fly is the reward.
- The For grown-ups page says what Fly School keeps. Protocol change: new `flypet` message, `GAME_VERSION` 35 (refresh the page once).

## Unreleased: For grown-ups page and Delete my player (VS-19)
- **New "For grown-ups" page** (button on the login screen and in the Esc menu): what we keep (nickname, scrambled PIN, progress and answers, small play counts, feedback), who it is for (5+ with a grown-up nearby), chat without a word filter, what we do not (ads, tracking, real names, saved chat), where it lives (Fly.io in Frankfurt, nightly safety copy at Cloudflare), how long (90 / 30 / 30 days), the optional Claude helper. English only. No e-mail address on the page.
- **New "Delete my player" button in the Esc menu** (and on that page). You type the PIN again, then a red warning ("This deletes your player, coins, buildings and answers forever."), then Delete. Cancel is just as big. Everything for that nickname is removed at once (the same code as the host's `forget`), and your device forgets the nickname. Wrong PINs are refused; 3 tries per hour per network and nickname. Little astronauts see "Ask a grown-up to do this.".
- Protocol change: new `deleteMe` message, `GAME_VERSION` 34 (refresh the page once). The Toy Moon coach record no longer keeps the little child's nickname.

## Unreleased: the camera starts facing the Institute
- **When you land for the first time, the camera now looks at the Molly Institute and its star** (it used to look at the Levi Shop). The view starts a bit wider and level (the Institute door and the star are in the picture, and the first tutorial card waits until your first step, or 6 seconds), and eases to the normal camera when you start walking (or when you move the camera yourself). Coming back after a lost connection keeps the view you had. No protocol change.

## Unreleased: Neuro Lab legend fits short screens
- **Fixed: on 1280x720 the Brain legend was cut off after "Learning centre"**, hiding the other names and the note. On screens shorter than 980 px the legend now uses two columns, so every name, the "Cell groups" link and the note are visible without scrolling. The rows keep their 44 px touch size.

## Unreleased: plaza rebuild (VS-05)
- **The plaza looks finished now.** Warm cream paving tiles with a star in the middle and a clean edge, tall light pylons with a cap on top, a rocket on a round landing pad with little lights, and the Levi Shop with a striped awning and a gold coin picture (no words on signs any more). A crate stack, a charger with its cable and two solar panels stand at the rim. The Molly Star floats 2 m higher and always turns its face to you, so you can see it from where you start.
- **A ring of short pale posts with little green lights marks the edge of the safe zone** (the place where nobody can hurt you).
- **Walls you can bump into:** the pylons, bollards, crates, charger and solar posts are solid; every path between the Institute door, the shop, the portal and the landing pad stays open.
- Procedural (no new files). Fewer draw calls (about 20 to 30 fewer), triangles about the same. No protocol change.

## Unreleased: Neuro Lab legend fix
- **Fixed: the Neuro Lab brain legend names were drawn on top of each other** (a style name clash with the Little Path). The names are readable again, the legend scrolls and keeps its "Cell groups" link. The Calm lights and Sound buttons show only their icon on narrower windows so the top bar stays on one row and the arena stays tall enough for the fly. The two "?" buttons in the Brain header are no longer side by side. The "Open Leo Planet in another tab" link is now a strip at the bottom of the Brain panel instead of floating over it, and the fly is framed to the right of the goal card. The Calm lights button keeps its full explanation for screen readers when it is locked.

## Unreleased: Molly Institute interior (VS-07)
- **Opening the Institute now shows the inside.** Behind the lab hub you see a bright glass-dome atrium with sealed planters and a hanging model of the planets, and the Neuroscience wing: lab benches, a microscope, a fly-brain screen, a whiteboard with pictures, an incubator, fly vials, and a giant fruit fly in a glass case. The card next to the case says "Real fruit fly: about 2.5 mm long", with a ruler. The camera drifts a little; with Calm lights it stands still. Closing the hub brings the plaza back.
- The hub sits on the right of the screen so the giant fly stays visible on the left. The card now says "Real fruit fly: about 2 to 3 mm long." (real flies vary with sex, food and warmth). The planet model shows the right order from the Sun (Mercury, Venus, Earth, Mars, Jupiter), not to scale; the brain-scan screen carries a drawing-pencil tag because it is a model, not a real scan.
- Molly is not in the room yet (her place at the microscope is empty). No words on signs. About 70 draw calls and 40k triangles, drawn only while the Institute is open. No protocol change.

## Unreleased: Molly Institute building (VS-06)
- **The Molly Institute is a real building now.** A glass arch in a white frame with two swept glass wings, a gold-framed airlock door with steps and rails, a gold star above the door and a picture sign (star and microscope, no words). The spinning Molly Star stays on top. It stands on the plaza facing the middle, and at night its windows and star glow. The old holo-desk is gone.
- **Walls are solid:** you walk round the building, up the steps to the door, and press E there to open the Institute. The 📍 marker now points at the door. Study range is measured from the door.
- Sealed back wall with a service door. Deferred (art-director, later): pink neuro dome + glass corridor, sealed planter, wing framing.
- Procedural (no new files): about 4,200 triangles, about 5 draw calls after merging. No protocol change.
## Unreleased: task sliders no longer reset
- **Fixed: a fast tap on a task slider or answer could be wiped.** The task widgets reset themselves just after they appeared, which could erase the first taps of a quick player. They now start clean and are never reset late.

## Unreleased: Neuro Lab fits small screens
- **Neuro Lab no longer gets cut off on small screens.** At 1024×768, 1280×720, 1366×768 and about 800 px wide the top bar wraps onto a second row and the "Brain → body" panel stays fully in view. Every button keeps its 44 px size.

## Unreleased: Neuro Lab fly anatomy (VS-14)
- **The arena fly looks more like a real fruit fly:** two small halteres (balance knobs) behind the wings, a feathery branched arista on each antenna, tan legs (not dark) with 5 foot segments and 2 claws, and thin dark bands at the back edge of each abdomen segment. The fly is now drawn at real size (about 2.5 mm), next to the 5 mm scale bar. Costs about 1,000 triangles and 1-2 draw calls. No protocol change.
## Unreleased: bigger buttons for small hands
- **Bigger buttons for small hands.** Buttons in the Molly Institute and the Neuro Lab now have at least 44 px to tap, so little fingers hit them more easily. Same look, a little more room.
## Unreleased: light and sky (VS-04)
- **The giant ringed planet now stays put and its lit part follows the time of day** (a thin crescent near noon, a nearly full disc at night; never full at noon). Its rings are seen 20 degrees open at a fixed place. The small moons are lit from the sun's side too, and at night the main light comes from the giant, as strong as the lit part.
- **The sun walks a new path:** at noon it stands high over the giant, at sunrise and sunset it is on the sides away from it. Shadows move with it.
- **Softer light on everything:** the light that fills the shadows now comes from a built-in sky (blue by day, gold at sunset, deep blue at night) instead of a grey room. The sky itself is a little calmer, so the noon sun does not wash the plaza out.
- **Colours:** the game now uses the "Neutral" tone mapping (truer colours). Testers can compare with `?tm=aces`, `?tm=agx` or `?tm=neutral` in the address.
- No protocol change.

## Unreleased: Neuro Lab little path (VS-13)
- **A picture-only Neuro Lab for the youngest players.** It opens with `?path=little`, and always for a little-astronaut profile (the game tab tells the Neuro Lab). Three big picture cards show the result: the fly jumps, the fly eats sugar, teach the fly Blue. No text box, no numbers, no timer. Molly reads every line aloud and shows it as a caption (🔊 turns it off). Smells are shapes (Blue circle, Orange triangle, Teal square).
- **Untimed NOW!:** the 🍬 NOW! button waits 8 seconds, with no countdown and no "missed" or red. After one miss it pulses harder; after two Molly gives the dopamine and says so.
- **Result in 6 pictures:** one per T-maze choice, filled for Blue and outlined for the other; Molly's count ("The fly went to Blue 5 times out of 6") matches the filled pictures. No percent, no PI.
- **Back to the plaza** (home button, 64 px) closes the tab; if the browser refuses, a picture of the game tab shows where to click. A "For grown-ups" fold opens the full lab.
- **Loading** shows a fly outline that fills up; after 10 seconds without progress Molly says "Still loading…".
- Full lab unchanged. Only the tab-to-tab message `neuroPong` gains a `little` flag (checked: only `true` counts), so no server protocol change and no GAME_VERSION bump.

## Unreleased: "Why so?" cards and claim ids (VS-15)
- **"?" chips in Neuro Lab and the plaza.** A small round "?" next to a science line opens a "Why so?" card: one sentence, a label (🔬 real, 🧮 model, ✨ made-up / game rule, each with its own shape), a 🔊 button and a "For grown-ups" fold with the source. It opens only when you press it (tap, Enter or Space), never blocks the next step, and Esc closes it. EN/RU. Outside links in the fold are marked "↗ leaves Leo Planet".
- **Four world cards:** why the heroes wear sealed suits (hero picker and plaza), why the big planet stays in one place (plaza), why Barbara has 4 limbs (hero picker, when she is chosen), why the saved fly does not forget (Neuro Lab, Saved flies).
- **Every Neuro Lab science string now has a claim id** from `science/claims.json` (kept in code, not shown). A test fails when a string has no id or the id is not in the registry. No protocol change.

## Unreleased
- **Smoother on slower computers:** the plaza now draws about 2.5 times fewer pieces and triangles per frame (Medium graphics), so the game runs better on a MacBook Air. Astronauts, monsters and plaza props are drawn in fewer pieces, far trees use a lighter copy, and grass, trees and rocks out of view are skipped. Same look; no protocol change.
- **Playtest numbers (VS-16):** the game now counts, for Saturday, which Institute lab was opened, whether the Neuro Lab was used and which goal card was picked, and how long a player took to reach the Institute. Numbers only: no names, no typed text, nothing shown to players, nothing changes what a child sees or gets. Kept 90 days, deleted by `forget` (after the 90-day prune, the Institute time may be counted once more for a returning player). Protocol change (GAME_VERSION 33): the page refreshes once.
- **Data retention (VS-00b):** play numbers are kept 90 days, feedback words 30 days, and safety copies of the saves 30 days; the host can now delete a player and all their data at once (`forget <name>`). Little astronauts send feedback with faces only. No protocol change.
- **Calm lights and a sound limiter (VS-00c):** new "Calm lights" button (Esc menu and Neuro Lab bar) turns off bloom glow, camera shake and brain auto-spin, and keeps the spikes soft. It switches on by itself if your computer is set to "reduce motion", and it is remembered on this device. The red hit flash now shows at most twice a second, in a softer red (never in Calm lights). New big Sound on/off button (44 px) in the Esc menu and Neuro Lab bar; it also mutes read-aloud. All game sound now goes through a limiter that never goes above -12 dBFS. No protocol change.
- **More stable server:** it no longer slows down after days without a restart. Coins and crystals that lie on the ground for 15 minutes now vanish (a turret next to a monster spawn used to pile up thousands of them). A watchdog restarts the server by itself if it stops answering.
- **AI line in Neuro Lab (VS-00a):** when the optional Claude goal helper is on, Neuro Lab shows (and reads aloud when the helper picks a card) a short line: "A computer helper (Claude AI) reads your words only to pick a card. Don't write names." (EN/RU). The helper's answer is now only `{kind, odor}` from fixed lists; anything else is rejected and the page falls back to the offline parser. No change without `ANTHROPIC_API_KEY`.

## Unreleased: picture-first entry (VS-12)
- **Pick your hero by picture:** the login shows big portraits of Finn the Frog and Barbara the Bee with their names; click one and a voice says the name. Your hero waves when you land. A hint reminds grown-ups: "Don't use your real name." The other heroes sit under "More heroes".
- **Institute door:** a big pulsing **E** key picture and the Molly star show at the door. The voice says it once, and once more if you wait 10 seconds. The key pulses faster while you wait.
- **First visit to Molly Institute:** no level screen (Cadet is set for you), no long text, a short header with the star, sound, close and "⋯" (Level and Library live there). Big picture cards; the Brain lab card is pink with the brain. Every lab card has a 🔊 button; keyboard focus and a short hover also say the lab name.
- Neuro Lab star toasts no longer say "more today" or "tomorrow": when stars are full it says "You did it! Stars are full for now. Experiments are still fun." The Daily review text has no "today" or "tomorrow" any more.
- **Login for little ones:** a "grown-up helps with the typing" picture sits above the fields, and the voice says "Ask a grown-up to help type your name" when the name box is clicked. Colour buttons and the little-astronaut tick box are now big (44 px).
- No protocol change, no GAME_VERSION bump.

## Unreleased: Finn and Barbara get their new 3D models + emotion icons (VS-09, VS-10, VS-11)
- **Finn the Frog and Barbara the Bee** (hero picker, Medium/High graphics) now use the new hand-made models with real animations (walk, run, jump, wave, punch, fall, hit). Barbara is 0.8 times Finn's height; her wings flap when she punches, is hit or falls. Far-away players use a lighter version of the model. Toy Moon hats sit on the head (on Barbara's antenna tips). Low graphics and the other heroes look the same as before.
- **Emotion bubbles:** a picture bubble pops above your hero's head for 2-3 seconds: coin = smile, meteor = "!", lab task = three thinking dots, knocked out = tear drop, high five = open laughing mouth. Finn's and Barbara's faces change too. Hold Shift and press V to show an angry lightning bolt (never automatic).
- No protocol change (the hero choice was already sent), so no GAME_VERSION bump.

## Unreleased: dev tooling only, no player-visible change
- Perf HUD (VS-01): open the game or Neuro Lab with `?perf=1` to see p50/p95 frame ms, draw calls, triangles and texture MB. Off (and not even downloaded) without the flag. New e2e `perf-slice.spec.ts` (stress run needs `LEO_PERF=1`).
- Accessibility harness (VS-18): `@axe-core/playwright` (dev only, MPL-2.0), shared target-size helper, silent `speechSynthesis` stub with a `speak()` counter, `tests/e2e/a11y.spec.ts`.
- Golden screenshot harness (VS-02): `npm run test:golden` compares plaza (noon / sunset / night), Molly Institute, today's avatar turntable and Neuro Lab (`?mock=1`) with `tests/golden/*.png` (1280×720, SwiftShader). Not part of `npm run check`.
- Asset pipeline: `tools/assets/` (budget check for every model, offline meshopt/resize/KTX2 script, `budgets.json`), run inside `npm run check`. No change to the game.

## v2.9 — 2026-11-22 — "🪰 Neuro Lab" (a real fruit-fly brain)
- **New page `/neurolab.html`**, opened from a card in Dr. Molly's Lab (new tab, the game keeps running). A real *Drosophila* brain — 138,639 neurons, 15.1 million connections from the FlyWire v783 connectome — runs live in the browser and drives a 3D fly. You are the scientist: set a goal (cards or text), change the world (sugar, smells, shadow, air puff), give 🍬 reward / ⚡ punishment dopamine, and watch the brain light up and the fly learn.
- Two layers, honestly labelled: the whole-brain spiking model (Shiu et al. 2024, ported from FLY67; checked against the authors' Brian2 model: r = 0.9991) for reflexes, and a learning centre (mushroom body) on the real PN→KC→MBON wiring with dopamine-gated plasticity and APL sparsening.
- Goals: find the sugar, teach Blue = treat (T-maze, Performance Index), teach Orange = danger, escape the shadow, clean your antennae, explore. The child gives the dopamine at the "🍬 NOW!" moment (Molly helps after two misses). Experiments drawer: the APL experiment (Blue vs Teal), learning rate, forgetting, optogenetics on any cell type (with an overload guard), save a trained fly.
- EN/RU, credits and licences (FlyWire CC-BY 4.0, FLY67 MIT, Shiu MIT). Optional `/api/fly-goal` (Claude) only when `ANTHROPIC_API_KEY` is set.
- Docs: `docs/FLY_MODE.md` (research + plan), `docs/NEURO_LAB_SPEC.md` (build spec), screenshots in `docs/neurolab-shots/`.

## v2.8 — 2026-11-04 — "Danger Zones" (Lev's request)
- **🌋❄️ The Volcano and the Ice Caves now SWARM with monster packs.** Each zone has 6 packs of 5: a leader (🌋 a glowing Magma Golem / ❄️ a Yeti, bigger) and 4 members (🔥 Embers / 🧊 Frost Gloops). Zone monsters have +50% HP and see 40% farther.
  - **They attack in groups:** hit one member — or let one see you — and the WHOLE pack hunts you for 10 seconds, far across their zone (not just near home).
  - **Much richer:** zone monsters drop ×3 coins (in fewer, bigger coins); the zone's treasure coins are worth 3 each; a Magma Golem drops a 15-coin magma crystal; **wiping out a whole pack drops a bag of 30 coins**. A wiped pack comes back together after ~75 seconds.
  - Entering a zone shows a red **DANGER ZONE** warning. The volcano and ice missions warn about the packs and pay more (60–70).
  - Host: `packs` — every pack: where, how many alive, hunting, coming back; `stats` shows packs wiped.
- **📡 Less traffic:** each player now gets only the living monsters within 160 m (siege monsters and the boss always) — the danger zones would otherwise have doubled the snapshot size.

## v2.7 — 2026-11-03 — "Molly Arcade"
- **⚡ Molly Arcade (Synthesis-style):** a card in the Lab — "RACE MOLLY". 60 seconds of quick maths at your level (Cadet: times tables, adding, sharing, panels × 100 W; Engineer: watts, P = V × I, percent; Scientist: squares, kW → W, efficiency, distance = speed × time). Two race lanes: you and Molly's ghost. Molly always answers ONE more than your personal best, so to beat her you must beat yourself. A win pays 2 ⭐ (up to 3 wins a day); a 🏆 Family best board; a server message for a new record of 10+. Answers are checked on the server (spam ignored). It is speed practice — it does not count as a Lab task, so the Saturday metric stays honest. Host `stats` shows arcade races, early waves and pings.
- The What's new card lists the Arcade and building cards.

## v2.6 — 2026-11-03 — "Ready for Saturday" (sprint 12)
- **🏗️ Building card (Warcraft-style selection):** look at a building (or stand next to it) and a card shows its real numbers: HP, what it makes or needs in watts, its grid ("900 W made, 500 W used by 3 machines → 400 W spare"), and WHY a machine is dark ("no Solar Panel within 14 m", "its grid has only 100 W spare — add a panel", "no Battery for the night"), greenhouse growth and what slows it, turret reach, shield radius. For your own buildings it also says how knowledge makes it better: 🔧 E = tune with a Lab task, ⬆️ the next Mk in the Lab with its price and perk.
- **🆕 What's new card:** after an update, a returning player sees the new things once (big icons, the key to press, 🔊 read aloud). New players get the story instead.
- **🎬 Saturday rehearsal:** a 3-player soak test (bots, meteors, siege, Molly calls, Toy Moon, pings, Lab tasks, building) — no server errors, game time = real time, memory flat (~165 MB), ~45 KB/s per player; and a browser leak test (siege, pings, construction, build mode on/off) — GPU memory and scene stay flat.
- Range circles are rebuilt only when a turret/shield changes (not on every HP/power update) and now show the real Mk reach.
- Host: `players` also prints the game time.

## v2.5 — 2026-11-02 — "Like the Greats" (sprint 11: quality after GTA, tower defense, Warcraft and Synthesis)
- **🎯 GTA-style objective marker:** a light beam over where you should go, a floating marker on screen (an arrow at the screen edge when it is behind you), a pill at the top with the name and the distance, and a ◆ on the minimap. It points at the most urgent thing: a siege on a base → a base under attack → the Meteor Overlord → the place your HQ mission needs (Lab, Levi Shop, volcano rim, Ice Caves, the nearest chest/crystal/Zipbot, a crew camp, a snowy mountain top, the area you have not visited yet) → a fallen meteor. **O** hides it.
- **☠️ Tower-defense siege polish:**
  - 🔭 **wave preview:** the siege card shows the next wave — 🐜 Mites, 🦍 Brutes, 👑 Queen — the side it comes from (NORTH-EAST…) and when; a ▼ on the minimap marks the spot.
  - ⏩ **call the next wave early** (Kingdom Rush): when the wave is all zapped, **Y** brings the next one now — the siege ends sooner and every defender gets up to +20 coins if the base survives.
  - ★ **rating** at the end: survived ★, nothing broken ★★, every monster zapped ★★★ — a big card with the stars and a tip how to get more.
  - 🎯 **range circles:** in Build Mode your team's turrets (red) and shields (blue) show their reach on the ground, and the building you are placing shows its own (turret, shield, solar panel/battery power range). During a siege on your base the turret circles are on.
  - The siege card is now on top of the right column (it was cut off on small screens).
- **🏗️ Warcraft touches:**
  - **construction:** a new building rises out of a golden scaffold with dust, then sparkles.
  - **📍 team pings (I):** point at a spot and press I — your team sees rings there, a pulsing circle on the minimap and a line in the chat; next to monsters it becomes a ⚠️ DANGER ping. At most one every 2 seconds.
- **🔬 Molly's challenge (Synthesis-style explorable lessons):** the Explore tab of a lesson now asks for something to *do* with the slider — "the SMALLEST number of panels that runs every machine", "exactly 3 O₂ molecules", "just enough water so it is not the limiting factor", "warm the ice to exactly its melting point", "hit the flag" (and then: try the other angle!)… When the slider rests on a right answer Molly explains the idea; "next →" glows. You can still skip.

## v2.4 — 2026-11-02 — "Saturday" (sprint 10)
- **📊 Balance metrics:** the server now remembers minutes played, coins spent on gear and buildings, Molly Stars spent, Toy Moon answers, tunings and sieges (a new `metrics` table, schema 3). Host console: `stats [days]` — per player: play time, Lab tasks right/tried, **tasks per 10 minutes** (⚠️ when below 1), stars earned/spent, coins on gear vs buildings, Toy Moon, tuning, sieges won/lost.
- **📻 Dr. Molly calls at the moment of need:** when something goes wrong at your base, Molly calls (a card with her photo; **Y** = help, **N** = later). 🌙 *Blackout* — machines dark at night: "they need 750 W, a Battery gives 600 W — how many?" → right: emergency power (+25% batteries for 5 min) and 35 coins for a new Battery. 🌱 *Slow greenhouse* — "what limits it: light, water or CO₂?" → right: Molly tunes it (+25% coins for 30 min) and says how to fix it for good. At most one call every 6 minutes, never during a siege, in the Lab or on Toy Moon.
- **🔧 Gear tuning:** in the Levi Shop, owned Speed Boots, Jet Pack, Hoverboard and Moon Rover get a **🔧 Tune** button: a task from the gadget's real numbers (your running speed and the distance to your base; how far the hoverboard/rover gets in N seconds; what percent of the jet-pack tank is left) → right: boots/hoverboard +25% boost, jet pack +25% fuel, rover +15% speed for 30 minutes.
- **📈 Progress panel (P) — for the player and, if they want, a parent:** this week in numbers (minutes played, right Lab answers, answers per 10 minutes of play, Molly Stars, coins on gear, Toy Moon stars, tunings, Molly calls), mastery of every topic, the topics to practise again (most mistakes), and an **EN / RU** switch for parents.
  - **🗓️ Molly Weeks — a WEEKLY streak** (they play on weekends): 5 right Lab answers in a week keep it; a 🧊 freeze saves one missed week (one to start, +1 every 4 weeks); badges 🥉 2 · 🥈 4 · 🥇 8 · 🏆 16 weeks.
  - **🎯 Goal for this week:** "N right Lab answers → reward" (a real-world reward like pizza night). The player sets it — or a **linked parent**: the child types the parent's callsign in the panel; the parent then sees the child under "My kids", can set the goal, and gets a message when it is reached.
- **🧑‍🏫 Cadet Coach:** a big player standing next to a little astronaut on Toy Moon gets +1 ⭐ every time the little one answers right (up to 20 a day) — big siblings earn by helping.
- **🔊 Read aloud:** in the Lab every task is read aloud for Cadets (like Synthesis); everyone can switch it on/off with the 🔊 button in the Lab.
- **💬 Feedback:** Esc menu → "Tell us what you think": 😀 😐 🙁 and a few words. Host: `feedback`. The Esc menu also opens Progress.
- **📻 New Molly call — damage report:** after a siege, raid or meteors, with 2+ damaged buildings near you: "a repair costs half the price × how much is broken — what is the whole bill?" → right: HQ pays half of it (once per damage, up to 150 coins).
- **✨ Smart hints for the new things:** Dr. Molly points out tuning (next to your machine), 🔧 Tune in the shop, Mk II when you have enough stars and mastery, the Progress panel (P), and Cadet Coach on Toy Moon.
- **Fixes after an independent code review:** an unanswered Molly call no longer switches calls off for the rest of the session (Molly hangs up after 25 s; pressing Y too late says so); the blackout coins come once per player per game night and emergency power is capped at 10 minutes; Cadet Coach stars only for helping a real little astronaut (and not while playing yourself), at most 10 a day; `18,000` reads as eighteen thousand; typing in the feedback box no longer triggers Y/N/P; a reconnect doesn't pull a player back to Toy Moon after they left it; gear is tuned only at the Levi Shop and the boots task varies; the Progress panel and the HUD show the same streak (a freeze still counts); faster Progress queries; feedback text is cleaned of control characters; a catch-up batch of ticks sends one snapshot instead of up to ten.
- **✏️ Kind number input:** answers are read the way children type them — `1,5` and `1.5`, `18 000`, `3 panels`, `25 %`, `½`, `1½`, `3/4`, `−2`. The box is a normal text box now (a number box in some browsers refused `1,5`), and it says "Type a number, like 12 or 1,5" if it can't read it. Audit: every task with a non-whole answer has a rounding tolerance.

## v2.3 — 2026-11-02 — "Fair Fights & Real Upgrades" (sprint 9)
- **☠️ Fairer sieges** (real games: 1–2 defenders lost 3 sieges out of 3): smaller waves for small teams, bigger waves only when more defenders are online; the Hive Queen comes from rocket level 2; a team's **first siege is a practice siege** (half the monsters, no Queen, HQ tips); a lost siege still pays **brave defenders** a quarter of the reward.
- **🧸 Little astronaut mode:** a tick box on the login screen ("Little astronaut, 5–7 years"). The child starts right on Toy Moon and gets a big picture menu of the 5 games — just tap, no keyboard, no walking (works on a tablet too). ✕ in a game goes back to the menu; a small link leads to the big world.
- **⬆️ What Molly Stars are for** (after a look at learning games — learning must pay in what you already want):
  - **Mk II / Mk III upgrades** in the Lab (open a researched topic): spend Molly Stars (12 / 25) when you know the topic well (50% / 80% mastery) — and ALL your buildings of that kind get better for good: ⚡ Solar Panels 1100 / 1300 W and Batteries 750 / 900 W; 🫧 Oxygen Generators need only 150 / 110 W; 🔥 Water Pumps 230 / 170 W; 🌱 Greenhouses +1 / +2 coins; 🎯 Turrets reach 19 / 22 m; 📐 Domes, walls and gates +25% / +50% HP. New buildings get your Mk too.
  - **Gear needs knowledge:** coins still buy gear, but **level 2** of a gadget needs its matching research and **level 3** needs 50% mastery of that topic (Jet Pack, Hoverboard, Speed Boots, Spring Shoes, Teleport → Aim & Motion; Rover, Magnets, Super Zapper → Electric Power; Heart Amulet → Plants; Freeze Ray → Heat; Pet Drone → Teamwork; Cloak → Inventor's Workshop; Golden Helmet → Area). The shop says what is missing. Gear you already have stays.
  - Host: `mastery <name> <topic> <0-100>`.
- **Fix: game time keeps real time.** One siege lasted 24 minutes instead of 3.5 — the Mac ran the server's timer late. The server now catches up missed ticks (and logs `[lag]` when the computer is too slow), and the start script keeps the Mac awake on power with the display off (`caffeinate -ims`).

## v2.2 — 2026-10-29 — "Toy Moon" (sprint 8, in progress)
- **🧸 TOY MOON — a playground for the youngest astronauts (5–7 years).** A small candy-coloured island in the sea south of the plaza. Walk into the rainbow portal on the plaza (E) — and back home through the portal on Toy Moon.
  - **Safe:** no monsters, no coins to fight for, no raids, no damage, no building — and no Molly Stars needed.
  - **5 play houses, almost no reading** (a voice reads everything, 🔊 repeats it; big picture buttons): 👽 Feed the Aliens (counting), 🚀 Build the Rocket (shapes), 🧺 Sort the Carts (sorting), 💡 Rocket Lights (patterns), ⚖️ Which Has More? (more / fewer). Numbers go up to 5 at first, then up to 10. A wrong answer just says "Almost!" and the next one comes.
  - **🌟 Stickers:** every right answer is a star; every 3 stars bring a new sticker for the album (📒, 24 stickers).
  - **🎩 Hats** for your astronaut (everyone sees them, on animals too): 🎉 Party Hat (5 ⭐), 🌼 Flower (15), 🧢 Propeller Cap (30), 👑 Crown (50).
  - **Helps the family:** every 5 right answers charge the batteries of the little one's team: **+25% battery power at night for 10 minutes** (the team gets a message).
- **🔧 Use what you learned — tuning.** Press **E** next to a machine of your team: Dr. Molly gives you a task made from the **real numbers of your base** — how many panels your machines really need (Solar Panel / Battery), how many more Oxygen Generators fill the stage, how much ice the pump melts with its 300 W, what limits your greenhouse (light / water / CO₂), how fast a laser bolt reaches your dome (Turret), how much your Mine digs in an hour, how much fuel your team's ice makes.
  - Right answer → that machine works **25% better for 30 minutes** (panels/batteries +25% watts, oxygen/pumps count more for readiness, greenhouses +25% coins, turrets reach 20 m, mines dig +1, fuel plants work twice as fast), a golden ⚙️ floats over it, and you get Molly Stars and mastery.
  - New repeatable HQ mission: Field Engineer (tune 2 buildings). The Rules (?) explain tuning and Toy Moon.

 — "Libi Planet" (sprint 7, in progress)
- **🪐 The second planet is now LIBI PLANET** — named by Lev.
- **🐸 Animal astronauts** (Lev's idea): pick your hero on the login screen — the classic astronaut, 🐸 Finn the Frog, 🦩 Fernando the Flamingo, 🐝 Barbara the Bee or 🦊 Rae the Red Panda. They walk, run, jump, wave (V), punch when you zap and fall when knocked out. Shown on Medium and High graphics (CC0 models by Quaternius); Low graphics shows the classic astronaut. Everyone sees your animal.
- **🚩 Libi colonies grow** (Lev picked the ideas): ⛺ **Outpost** (a Habitat Dome on Libi) → 🏘️ **Town** (8 buildings, 2 domes, a Crystal Refinery) → 🏙️ **City** (20 buildings, 3 domes, a Cargo Launcher). Every stage pays each player once (100 / 150 / 300 coins; the very first colony on the planet pays the Outpost twice). The Clan panel race shows every team's Libi stage; the HUD shows your stage and what the next one needs.
- **⚗️ Crystal Refinery** (new, Libi only, key `,`): melts Libi's pink crystals into rocket fuel — 1 ⛽ every 30 s, no ice needed.
- **📦 Cargo Launcher** (new, Libi only, key `.`): what you dig or make on Libi stays in your **Libi storage** — every 30 s a small cargo rocket flies up to 8 ore, ice or fuel home to your team's storage (you can watch it take off). Both are unlocked by the ⛽ Rocket Fuel research.
- **🧮 Growing price instead of a building limit:** your first 60 buildings cost the normal price; every next one costs 2% more (the 70th +20%, the 110th double). The build bar shows the real price. One player can't cheaply fill the whole planet; there is still no hard limit.
- **⏱️ Level times for tuning:** the server remembers how many minutes of play each team needed for every rocket level (and when level 5 ran out of time). Host console: `times` (averages per level + the last 15).
- **Fix:** on Libi Planet you could not walk or build (the server refused positions beyond x = 1000) — now you can. Found by the new colony test.

## v2.0 — 2026-10-28 — "Rocket Race" (sprint 6, in progress)
- **🏁 Every clan builds its own rocket.** Readiness, rocket level and Landing Pad belong to a team: a clan, or all players without a clan ("Free Colonists"). Power works only inside a team (a clan's panels never feed another clan's machines).
  - The Clan panel (K) shows the race: every team's rocket level and readiness. The HUD shows your two closest rivals.
  - The first team to land each ship gets +50%. The landing reward is paid once per player per level (switching clans doesn't pay twice).
  - **🔗 Merging:** allied clans can merge — the leader invites the other clan to join (if together they are at most 4). The merged clan keeps the higher rocket level.
  - The old shared rocket became the Free Colonists' rocket.
- **💥 Buildings and damage:** walls (150 HP), turrets (90) and the Landing Pad (160) are tougher. HP bars show numbers; damaged buildings spark, broken ones lean, sink and smoke. The rocket HUD counts your broken buildings, and raid alarms say how much readiness you lost.
- **☠️ Monster Sieges (tower defense):** about every 25 minutes monsters attack the base of one team (6+ buildings, someone online) for 3 minutes after a 30-second warning.
  - 3 waves: 🐜 Mites chew machines, 🦍 Brutes smash walls and turrets (double damage), 👑 the Hive Queen goes for the Landing Pad. Waves come from different sides.
  - Turrets shoot them, walls slow them (they smash walls in the way), everyone can zap them, repairs work during the siege.
  - The base survives if the Landing Pad (or Command Beacon) stands and fewer than half the buildings are broken: defenders and helpers get 40 + 10 × rocket level coins (+50% if every monster is zapped). Bigger sieges for higher rocket levels.
  - Siege card on the HUD (timer, wave, monsters left, broken), a green ring on the minimap. New missions: Siege Breaker, Monster Smasher.
- **⚡ Faster with big bases:** all buildings of a kind are drawn together (GPU instancing): 300 buildings went from ~2,350 to ~450 draw calls.
- **💡 Lev's levels:**
  - **Level 4 Galaxy Liner:** the colony needs a 🏫 **School** (new building), and a ☄️ **meteor storm** hits the base every night.
  - **Level 5 Mothership:** the Oxygen stage needs **30 Oxygen Generators**, and there is a ⏳ **deadline** — 60 minutes of play (counted while someone of the team is online). Too slow → the team falls back to level 3.
  - **🏃 Gym** (new building): press E next to a working Gym of your team and train for 15 s → you run 15% faster for 10 minutes.
  - School and Gym are unlocked by the 🤝 Teamwork & Strategy research (keys `=` and `[` in build mode).
- **🎭 Clan roles:** the clan leader gives each member a role in the Clan panel (K); a role can change every 10 minutes.
  - 🔧 **Engineer:** buildings cost 10% less, repairs cost half.
  - 🛡️ **Defender:** +2 hearts; zaps hit bots and monsters harder (+1).
  - 🔬 **Scientist:** 50% more Molly Stars in the Lab.
- **🧱 Stronger defenses** (new research 🛡️ Force Fields, after Aim & Motion):
  - **Reinforce walls and gates with ore:** E next to your team's full-health wall → level 2 (5 ore, ×2 HP, armour plates), level 3 (10 ore, ×3.3 HP, spikes).
  - **Gate** (new, key `;`): a wall that your team and your allies walk through; monsters and enemies are blocked.
  - **Shield Generator** (new, key `'`, 500 W): a force-field dome — your team's buildings within 12 m take only half damage (raids, monsters, meteors).
  - Host: `ore TAG 20`, `ice TAG 20` (like `fuel`).
- **💡 Inventor's Workshop (TRIZ)** — a new Lab topic in the 🧠 Mind branch (after Teamwork & Strategy, 4 ⭐). How inventors solve "impossible" problems: two wishes fight (the Landing Pad must be BIG and SMALL) — don't settle for a compromise, find a trick that gives both (a folding pad!).
  - Lessons for every level: Cadet — contradiction vs compromise; Engineer — Altshuller's principles and technical contradictions; Scientist — physical contradictions, separation in time/space/condition/parts and the Ideal Final Result.
  - 13 inventor's puzzles from Leo Planet itself (pad, solar panel at night, gates, rocket stages, space suit, turret friend-detector…). Tasks: pick the trick, spot the compromise, find Bolt-9's mistake, put the inventor's method in order.
  - An interactive picture: move the pad-size slider — the compromise never gives both 100%, the folding pad does.
- **Fixes after an independent code review:** a Nova colony reward is paid once per player and once per Habitat Dome (clan-hopping can't farm it); Landing Pads can't be built on Nova and "fly home" always lands on Leo Planet; dying no longer flies you between planets for free; monsters smash Gates like walls (a gate-only fence no longer stops a siege); roles are removed when a member leaves or is kicked (ex-Defenders lose the extra hearts), and a new Defender gets the +2 hearts at once; Scientists get exactly +50% stars; four TRIZ answers that could be argued were fixed (other fair tricks are never shown as "wrong").
- **🎨 New graphics:**
  - **Medium and High:** professional stylized 3D models (all CC0, see `client/public/models/CREDITS.txt`): KayKit space-base buildings (habitats, solar roofs, landing pad, drill, fuel lander, school dome…), Kenney turret and pump, a geodesic greenhouse dome; stylized trees (Quaternius Nature MegaKit) and colourful alien trees in the Violet Woods; animated monsters — slimes (Gloops, Shadow and Ember variants), crabs (Mites), a big alien (Brutes), the Mushroom Queen and a Yeti — that walk, idle and bite. Model trees are drawn in 100 m chunks (far chunks hidden). The models load in the background (~5 MB) and replace the hand-made ones when ready.
  - **Low (older laptops):** keeps the light hand-made models and gets soft round shadows under trees, rocks and buildings (no real shadows on Low).
  - Fewer draw calls for ore/ice deposits (one per deposit).
- **🪐 A new planet — NOVA!** A red crystal desert with pink mesas, craters and stone arches under a pink-amber sky.
  - **Fly there in your team's rocket:** E next to your team's Landing Pad (after your first ship has landed) — a flight costs 5 ⛽ rocket fuel. On Nova, E at the spaceport flies you home for free (to your team's pad).
  - **Low gravity:** you jump much higher on Nova.
  - **Rich deposits:** 3 ice and 3 ore deposits, all RICH (double digging) — a reason to build there.
  - **Colonize it:** you can build on Nova. The first working Habitat Dome of a team founds its colony: +100 coins for the team (+200 for the very first colony).
  - Nova has its own coins and crystals, its own minimap, and a spaceport with a rocket.
- **⛏️ Resources to fight for:** 8 deposits on the map (ore on the volcano slopes and the island, ice in the Ice Caves and one ice spring in the Violet Woods; some are RICH). Glowing crystals with labels, squares on the minimap.
  - **Mine** (new): only ON a deposit, one per deposit — every 30 s it digs 1 (rich: 2) into the team's storage. Enemy clans can break it at night in war.
  - **Fuel Plant** (new, electrolysis): every 30 s turns 2 ice into 1 ⛽ rocket fuel.
  - **Level 4 and up needs rocket fuel** (10 per level above 3); the ship tanks up when it lands. Storage is shown under the rocket bar. Merged clans add up their storage.
  - New research ⛽ Rocket Fuel (after Making Oxygen and Heat & Melting) unlocks Mine and Fuel Plant (keys `]` and `\`).
- **⭐ Dr. Molly's Lab — choose your challenge:** every task request offers three tasks: ★ easy (×1 stars), ★★ medium (×2), ★★★ hard (×3). ★ comes from the level below (or the easiest of your level), ★★★ from the level above (or the hardest).
- **Fair play (code review):** a team lands at most one ship per 10 minutes; each level's landing reward is paid once per player (players of the old shared Colony Ship already got level 1); rewards need 10+ minutes in the team; sieges remember the base and the players from when they started; monsters only smash walls of the besieged base; no boss during a siege; a build spam guard (12 tries per 3 s).
- **Host:** `tp Name nova`, `fuel TAG 10`; `level` shows every team, `level TAG 3` sets one; `siege` / `siege TAG` starts a siege.

## v1.9 — 2026-10-28 — "Bigger Ships"
- **🔗 Permanent friends link:** if Tailscale is installed on the host Mac, the start file turns on Tailscale Funnel and the link never changes (`https://<mac>.<tailnet>.ts.net/#pass=…`). Without Tailscale it falls back to the Cloudflare link as before. In Funnel mode the server reads the visitor address safely and the host console stays closed to the internet.
- **🚀 Rocket levels:** when the ship lands, the game goes on — HQ orders a bigger ship, and the Planet Readiness bar starts again for the next level. Your buildings stay.
  - Every level needs more: 5 → 8 → 11 → 14… working buildings per stage (+15 points per level).
  - **Level 2 Big Ship — 🌙 Night shift:** machines count only if they ALSO run at night (Battery next to the Solar Panels).
  - **Level 3 Star Freighter and up — 🛡️ Guarded pad:** the last 5% needs a working Laser Turret within 14 m of the Landing Pad.
  - Reward on landing: 100 × level Levi Coins for everyone online. The HUD shows the level, the stage and its rules; the radio explains the next order.
  - A world whose Colony Ship has already landed continues with Level 2.
- **No more building limit per player** (was 40). Only a technical safety cap for the whole planet (2000).
- **Host:** `level` shows the rocket level, `level 3` sets it.

## v1.8 — 2026-10-26 — "Clans & Defense" (sprint 5)
- **🏴 Clans (K):** found a clan (name, tag, colour), invite friends (up to 4), leave, remove players, hand over leadership. Clan tags show over heads.
- **Diplomacy:** clan leaders choose relations — 🤝 alliance and 🕊️ peace need both clans to agree; ⚔️ war can be declared by one side. A relation can change only every 5 minutes. NPC crews are shown in the same table.
- **Allies never hurt each other** (same clan or allied clans), even in Battle Mode.
- **Tab — who is online:** clan, where they are (Plaza, Mint Meadows…), your relation, coins.
- **Raids and defense:**
  - Buildings have hit points. In Battle Mode a zap can damage a building of a clan you are at WAR with.
  - Rules: only at night; only while someone from that clan is online; never more attackers than defenders + 1; new players are shielded for 3 days (until they attack); the Vault is always safe.
  - Broken buildings stop working (no power, no readiness; broken walls open) until repaired: **E next to it**, half the price × the damage.
  - Laser Turrets shoot enemy raiders. **🚨 Alarms:** toast, siren and a red ping on the minimap when your base is attacked.
- **📡 Command Beacon** (new building, key `-`, one per player; unlocked by the new research 🤝 Teamwork & Strategy): greenhouse coins collect in it with +50% (up to 300). Press **E** next to it to move them to your Vault.
  - **Capture:** if raiders break your beacon, they take 30% of the stored coins and occupy your base for one game day (8 minutes): they get half of its greenhouse income. Repairing the beacon frees the base at once.
- **🏴‍☠️ Void Raider night raids:** at nightfall the Raiders may walk to the base of an online player who isn't their friend (4+ buildings) and zap the buildings. Turrets, walls, friends — or friendship with the Raiders — stop them.
- **🧠 New Lab topic — Teamwork & Strategy (game theory):** public goods and free riders (Cadet), payoff tables and dominant strategies (Engineer), Nash equilibria, the stag hunt and tit-for-tat (Scientist). New picture: the public-goods game (what everyone gives and has at the end). New task: design a FAIR plan for the shield.
- **☄️ Meteor Shield (a positive-sum team game):** HQ warns of a meteor storm; press **U** to give 5 coins. If the team reaches the target in time, HQ multiplies the fund ×1.6 and shares it with everyone online — givers and free riders alike (the message explains the dilemma). If not, everyone gets their coins back but meteors hit buildings. New bonus mission "Shield Maker".
- **🦌 Stag hunt:** the Meteor Overlord prize grows +25% for every extra hunter (up to ×2).
- **Fair-play fixes (security review):**
  - A war declared tonight allows raids only from the **next** night (no surprise attacks); players who join a clan during the night can raid only from the next one.
  - No repairing or emptying the beacon while the base is under attack (20 s after the last hit); no demolishing buildings to dodge a raid (a demolished beacon sends its coins to the Vault).
  - "Attackers ≤ defenders + 1" now counts raiders from ALL clans at war with the defenders.
  - Nobody can leave or be removed from a clan at war during the night.
  - Only clan leaders can answer alliance/peace proposals; proposals expire after 10 minutes; at most 8 clan actions per 10 s.
  - A leader away for 3+ days passes leadership to another member.
  - Super Zap no longer hurts allies.
  - Meteor Shield: only players online at the warning can give, and the fund cannot exceed the target (no coin printing). Stag-hunt bonus counts different players, not extra accounts.
  - Disbanding a clan ends its occupations.
- **Host:** `clans`, `disband <TAG>`, `npcraid <name>` (test a base's defenses at night), `beacon <name> <coins>`.

## v1.7 — 2026-10-26 — "Smarter learning" (overnight sprint)
Based on research into learning games (see LEARNING_DESIGN.md): the science should be part of the game, not a quiz in front of it.
- **New kinds of tasks** — "think, not just calculate":
  - **🔭 Predict, then see:** guess what will happen; the picture shows the real result after you answer.
  - **🤖 Find the mistake:** Robot Bolt-9 solved a problem — tap the line where it FIRST went wrong.
  - **🔢 Put in order:** tap the steps of a method in the right order.
  - **✏️ Design:** problems with several right answers (power for day and night on a budget, a floor plan, two cannon angles that hit, a greenhouse mix).
  - At least one "think" task in every research; the same kind is not given twice in a row.
- **Feedback that explains:** a wrong answer now says what probably went wrong (rounded down, added instead of multiplied, minutes vs hours, radius vs diameter, forgot melting…).
- **Hint ladder:** 💡 thinking hint (free) → 🪜 first step (−1 ⭐). The step hint never gives the whole answer away.
- **Mastery 0–100%** for every topic (in the tree, the Library and after each task). It slowly fades without practice.
- **🔁 Daily review** in the Lab: 3 mixed tasks from your topics, weakest first, double ⭐. New repeatable HQ mission "Daily Review".
- **Lessons start with Explore** (play with the picture first), then Idea → Formula → Example.
- **Real watts in the game:**
  - Solar Panel 900 W by day, Battery 600 W at night. Oxygen Generator 200 W, Greenhouse 250 W, Pump 300 W, Turret 150 W.
  - Panels that reach the same machines form a grid and share watts: panels needed = total watts ÷ 900, rounded up — the same maths as in the Lab.
  - Build mode shows a **⚡ power planner** for the spot you aim at (watts in range, day and night).
- **📡 Mission journal (J or the menu):** all HQ story missions — done, current (with the radio message and progress) and still secret.
- **🌱 Greenhouses use the limiting factor:** growth = the smallest of light (power), water (a working Pump within 14 m) and CO₂ (a Habitat within 14 m). All three → 2 coins every 30 s instead of 1. The build planner shows which input is missing.
- **Level tips:** when you master 3 topics, Dr. Molly suggests the next level; when tasks keep going wrong, an easier one.
- **New HQ missions:** "Smart Grid" (run 4 machines from ONE panel) and "Night Shift" (keep 2 machines running at night). Old saves are moved forward automatically.
- **Content review** (every task generator checked): fixed a wrong Bolt-9 line, tasks with two right answers, ambiguous step orders, game numbers in power tasks, "V" for voltage (UK/IB), clearer Cadet wording.
- **Fixes:** the HQ radio message was squeezed into a narrow column; the HUD now hides during the story intro; the intro can be advanced with a click, Space or Enter; the Lab header stays visible while scrolling; better layout on small screens.
- **Host:** new command `mission <name> <id>` (move a player to a story mission).
- **Tests:** a full automated playthrough (first lesson → all research → base with real watts → readiness 100% → Colony Ship), every task widget clicked in a real browser, a UI harness for screenshots (`client/harness.html`, dev only).

## v1.6 — 2026-10-25 — "Dr. Molly's Lab" (sprint 4, part 2)
- **Professor Dr. Molly's Lab** on the plaza (the golden star). Study there, or inside your own Habitat Dome.
  - While studying you are shielded and can't move — but your base is not.
- **Levels:** choose Cadet (Grades 1–5), Engineer (6–9) or Scientist (10+). You can change it any time.
- **⭐ Molly Stars** — the knowledge currency.
  - Every right answer gives 2–4 stars (hints and second tries give less).
  - Bigger research costs stars.
- **Tech tree** with 7 research topics: Electric Power, Making Oxygen, Area & Volume (free), How Plants Grow, Heat & Melting, Aim & Motion, Landing Pad.
  - Research = lesson + 3 tasks.
  - It unlocks buildings: Battery, Oxygen Generator, Habitat Dome, Greenhouse, Water Pump, Laser Turret, Landing Pad.
  - Solar Panels, Walls and Lamps stay free. Buildings you already own keep working.
- **Lessons** for every topic and level, in 4 parts:
  - **Idea:** simple words, with a 🔊 read-aloud button.
  - **See it work:** an interactive picture with a slider.
  - **Formula:** the formula, with every symbol explained.
  - **Example:** a worked example, step by step.
- **Tasks:**
  - Made fresh every time, with new numbers; answers are checked on the server.
  - About 70% are interactive: sliders with a picture (panels and machines, splitting water, plant growth, heating ice, floor plans and domes, turret angles, laser bolts, cannon shots) and atom tiles for balancing equations.
  - The rest: about 25% number answers and about 5% multiple choice.
  - Two tries, then Dr. Molly shows the full solution.
  - The hint also teaches a **TRIZ thinking trick** (Segmentation, The other way round, Feedback…).
- **Battery** (new building) and **night power:**
  - At night solar panels stop, and a Battery near a panel keeps 3 machines running.
  - Readiness counts the daytime setup, so it doesn't drop at night.
- **Library (L):** what you learned (ideas and formulas) and every task you solved, with your mistakes to retry.
- **Story intro** for new players: a comic-style flight to Leo Planet, with optional sound (read aloud) and a Skip button. You can watch it again from Rules & Help.
- **Tutorial** for new players: 6 short steps (move, coins, zap, Vault, Lab and building, missions).
- **Rules & Help** in the menu (Esc), and **smart hints** from Dr. Molly (low hearts, many carried coins, night coming, buildings without power, research available…), which can be turned off in the menu.
- **New HQ missions:** Lab Partner and First Research (before "Power Up"); bonus mission Science Practice. Saves are moved to the right mission automatically.
- **Host commands:** `teach <name> <research|all>`, `stars <name> <n>`, `progress <name>` (what a player learned: tasks right/total per topic), `tp <name> <x> <z>`.
- **Under the hood:**
  - The server is split into modules (`server/world/*`).
  - The Lab UI uses Preact; formulas use KaTeX.
  - New tests: 300 random tasks per topic and level are checked to be correct, and every chemical equation is checked to be balanced.
  - The Lab is tested in a real browser.
  - The server allows ~30 s for a lagging connection before dropping it.

## v1.5 — 2026-10-25 — "Foundations" (sprint 4, part 1)
Under-the-hood work that makes the next big features safe to build.
- **Saves → SQLite database** (`data/leo.db`, built into the runtime, nothing to install).
  - Old `players.json` / `world.json` are imported automatically on first start (originals kept as `*.migrated`).
  - **Backups:** one copy at every start, every hour (last 24 kept) and one per day (last 14 days kept) in `data/backups/`.
  - A damaged save now stops the server with a clear message instead of silently resetting everyone.
- **Security:**
  - Every message from a browser is checked against a strict schema.
  - Movement anti-cheat: no teleport, speed or flying hacks; server teleports are handled safely.
  - Room password is longer (3 words + 3 digits) — it changes once on the first start of this version.
  - Wrong passwords: 5 tries per address, then a 10-minute wait.
  - Wrong PINs lock only the guesser's address, never the owner.
  - Limits on new names, idle connections and spam (Battle Mode toggle, trade offers).
  - Trade offers have an id: the price can't be changed at the last second.
  - Leaving while knocked down counts as a knockout; cooldowns survive rejoining.
- **Connection:**
  - Heartbeat: dead connections are noticed in ~20 s.
  - Logging in again takes over an old stuck session.
  - **Automatic reconnect** without typing the PIN again (session token).
- **Host console** in the Terminal window: `players`, `kick`, `ban`, `resetpin` (forgot PIN), `give`, `say`, `newplayers on/off`, `newpassword`, `buildings`, `removebuilding`, `backup`.
- **Logs** in `data/logs/` (14 days): joins, buys, trades, gives, errors.
- **Start script:** Bun and cloudflared are pinned versions and their downloads are checked against the official SHA-256 checksums.
- **Performance:** removed players, bots, items, buildings and craters now free their GPU memory.
- **Quality:**
  - 25 automatic tests: security, economy, movement, sessions, migration, fuzzing with random messages, and a real-browser smoke test.
  - Biome lint.
  - GitHub Actions CI and Dependabot.
- **Art:** Professor Dr. Molly portrait and avatar, and the ⭐ Molly Star coin (used by the learning system in the next update).

## v1.4.1 — 2026-10-25 — security hotfix
- Fixed: a crafted message could give a player unlimited coins (fake artifact ids such as "constructor").
- Fixed: a crafted "build" message could save a broken building that stopped everyone from joining.
- Fixed: one bad web address could stop the server.
- The server now logs and survives unexpected errors instead of stopping. Damaged coins, artifacts and buildings are repaired on start.

## v1.4 — 2026-10-25 — "Fire & Ice"
- **Bigger world:** two new zones connected to the island by land bridges.
  - 🌋 **Volcano** (east): a black basalt cone with glowing lava rivers, obsidian shards and a lava lake in the crater (it hurts!). It erupts every 2–3 minutes and throws lava bombs; some leave a magma crystal behind.
  - ❄️ **Ice Caves** (west): snowy hills, frozen lakes (slippery!), ice spikes and frozen arches. Water Pumps work next to ice.
  - Each zone has its own coins (20) and rare crystals (6) that refill, its own fog mood and its own bots: **Ember Gloops** (volcano) and **Yetis** (ice, freeze you for a moment).
- **Boss — Meteor Overlord:** arrives about every 10 minutes with a warning. HP grows with the number of players. It calls meteor rain and shadow minions and leaves after 7 minutes if nobody beats it. Win: 3 💎 Diamonds and 40 coins for the finisher, +50 for every helper. A boss health bar is shown at the top.
- **Moon Rover (new artifact, 220, key Z):** drive at 20 / 24 / 28 m/s, ram bots (more damage to the boss). A friend can press E to ride along.
- **Cheaper colony:** all modules cost about 35% less.
- **New missions:** Into the Fire, Magma Miner, Frozen Frontier, Ready for the Colony, Meteor Overlord (25 story missions now), plus bonus missions Fire Fighter and Yeti Hunter.
- Biome toasts when you enter a zone, zone colors on the minimap.

## v1.3 — 2026-10-25 (night) — "Colonize"
- **Base building (C = Build Mode):** 9 modules placed on a 2 m grid.
  - Modules: Solar Panel, Oxygen Generator, Water Pump, Greenhouse, Habitat Dome, Landing Pad, Laser Turret, Wall, Light Post.
  - A see-through preview turns green or red, and the reason is shown.
  - R rotates, click builds, Backspace removes your own building (50% refund).
  - Everything is saved in `data/world.json` and shared by all players.
- **Power:** each Solar Panel powers its 3 nearest machines within 14 m. Unpowered machines show a red light and don't count.
- **Planet Readiness 0 → 100%:** 4 stages that unlock in order — 🫧 Oxygen → 💧 Water (pumps must stand near water) → 🌱 Life → 🏠 Colony (the last 5% needs a Landing Pad). It is shown under the minimap.
- **Colony Ship:** at 100% it lands on the Landing Pad with fireworks, and everyone gets +100. The rocket to the next planet is the next step.
- **What buildings do:**
  - Greenhouses pay their owner +1 coin to the Vault every 30 s.
  - Habitat Domes become your respawn point.
  - Laser Turrets zap bots and enemy astronauts.
- **SUPER (key 1, Brawl Stars style):** zap hits charge the bar. When it is full, a 9 m shockwave hits bots, enemy astronauts and Battle Mode players.
- New HQ missions: Power Up, First Breath, Super Scout, Stage Complete. New bonus mission "Builder".
- Lighter distance fog, clearer sky.

## v1.2 — 2026-10-25 (evening)
- **Rival astronaut crews** (the designer's "bots are astronauts too"). Three crews, each with a camp, a flag and 2 astronauts:
  - **Terra Builders** (green): peaceful. When you are friends, they fight next to you for 90 s.
  - **Nebula Traders** (orange): sell artifacts 10% cheaper, 30% cheaper to friends. They won't trade with enemies.
  - **Void Raiders** (red): attack at night and steal 3 coins per hit. Pay them 20 to be left alone.
- **How crews work:**
  - They collect the same coins as you and carry them to their camp.
  - **Friendship −100…+100 per crew**, saved in your profile. Press E next to an astronaut to talk: gift, ask for help, trade, pay protection.
  - Zapping a crew member lowers friendship. At −50 or lower they attack you.
  - You can only hit friendly crews in Battle Mode, so there are no accidents.
- **Hero look:** choose suit color (8) and visor color (5) on the login screen. Saved in your profile, visible to everyone.
- Network: WebSocket compression (about 70% less traffic for friends playing over the internet).
- New HQ missions "First Contact" (give a gift) and "Diplomat" (friendship 50). New bonus mission "Raider Trouble".

## v1.1 — 2026-10-25
**Gameplay**
- **Missions:**
  - 15 story missions from Home Planet HQ, with radio messages. After the story, endless bonus missions.
  - Team quests: every player who helps gets the reward.
- **One world** instead of separate Co-op and Battle worlds:
  - Battle Mode toggle (B), +20% coins while it is on.
  - The plaza is a safe zone.
  - You can't turn Battle Mode off for 10 s after you were hit.
- **Day and night:**
  - 8-minute day.
  - Shadow Gloops come out at night and leave at sunrise.
  - "Survive the night" mission.
- **Weather:** clear, rain, storm with lightning and thunder.
- **Meteors:**
  - Warning, then a falling fireball and a crater.
  - Inside: crystals, coins, and a 30% chance of a 💎 Diamond Levi Coin (100).
  - The impact pushes players around.
- **Vault and death:**
  - When you are knocked out, the coins you carry drop in a bag that anyone can pick up. Vault coins are safe.
  - Friends can revive you within 12 s.
- **Artifacts:**
  - 13 artifacts (new: Hoverboard, Pet Drone, Invisibility Cloak, Freeze Ray, Teleport Stone, Mega Magnet).
  - 3 levels each.
  - Sell back for 50%. Trade with players: 5 LEVI tax, money goes to the seller's Vault.
- **Movement and social:** dash (Q), high five (V, +2 coins each), trade panel (T), Diamond Levi Coin.
- **Bots:**
  - They wind up before they attack (they glow red), so you can dodge.
  - Gloops lunge. Rocko slams the ground with a shockwave.
  - Bots won't enter the plaza.

**Look and feel**
- New realistic sky with sun, clouds, stars and a night glow.
- Smooth terrain with detail texture, wind in grass and trees, flowers, better water.
- New detailed astronaut (gold visor, backpack, knees and elbows).
- Hoverboard, pet drone, ice block when frozen, rainbow gold helmet at level 3.
- **Effects:**
  - Hit flashes, damage numbers, sparks, dust, shockwaves.
  - Coins fly to you.
  - Fireflies at night.
  - Camera shake, speed FOV, colour grading, vignette.
- **Generative music:** calm by day, mysterious at night, driving in fights. Music volume is in the menu.
- **New sci-fi HUD:**
  - Wallet and Vault, heart bar.
  - Mission and team quest cards, radio panel.
  - Ability bar with cooldowns.
  - Minimap with day/night tint and meteor marker.

**Tech**
- Coins drawn as one instanced mesh, with on-demand rendering hooks for automated tests.
- Old v1 saves migrate automatically: old coins move to the Vault.
- Fonts: Rajdhani + Exo 2 (SIL OFL, from fontsource).

## v1.0 — 2026-10-25
First playable version: island world, Levi Coins, crystals, chests, 3 bot types, Levi Shop with 7 artifacts, Co-op/Battle worlds, chat, Cloudflare friends link.
