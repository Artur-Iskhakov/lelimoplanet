# Shared brief for all Leo Planet research agents (2026-11-22)

**The product.** Leo Planet is a browser 3D multiplayer game, written in TypeScript with three.js r186, Preact, a Node/Bun `ws` server and SQLite.
- Built by Artur (a product manager and entrepreneur in Gdańsk, Poland) with Claude for his kids: Lev (IB grade 3, about 8–9) and Molly (younger).
- Played on Saturdays, on a MacBook Air M2 and a MacBook Pro; friends join through a tunnel.

**Current state (v2.9):**
- A colony-building planet with missions, clans, sieges, rockets and planets Libi and Nova.
- The "Molly Institute" (8 labs, real-number science lessons at 3 levels: Cadet, Engineer, Scientist), Molly Stars, mastery and daily review.
- Molly Arcade (quick maths race) and Toy Moon (picture games for 5–7 year olds).
- 🪰 Neuro Lab: a real fruit-fly brain (FlyWire v783, 138,639 neurons) in a Web Worker, with a mushroom-body learning model, T-maze, dopamine and optogenetics.
- The English UI follows the British/IB curriculum.
- Docs in the repo copy at /home/claude/leo: GAME_DESIGN.md, LEARNING_DESIGN.md, BACKLOG.md (section J lists the vision), docs/FLY_MODE.md, docs/COMPETITORS.md, TECH_STACK.md. Read the ones relevant to you.

**Artur's vision (2026-11-22):**
- A space where a child can do anything: try many sciences and directions, pick what they love, and grow their own projects far and deep into REAL science.
- It must stay fun and never feel like a textbook or a compulsory lesson-game. It should spark the child to create on their own.
- Ages 5+, and adults must enjoy it too.
- **Later the game goes public on a server and to schools.** The kids' school already uses browser arithmetic games in maths lessons. Realism of science and models, clarity, and adaptivity to each child are top requirements.
- Visuals must be modern, realistic and exciting, not like games from 2008.

**Rules for your report:**
- Write in RUSSIAN. Keep LLM names in English (GPT, Claude) and keep technical terms in English where usual.
- Save it to /mnt/user-data/outputs/research/<your file name>. Length about 1,500–2,500 words.
- Structure:
  1. TL;DR with 5 bullets.
  2. What exists: prior art, data and tools, each with links.
  3. Options compared in a table.
  4. Your recommendation for Leo Planet, as phased steps: v1 small (1–2 weeks of agent work), v2, v3. Each step has a concrete feature list and a measurable success criterion a parent can check on a Saturday.
  5. Risks and how to mitigate them (challenge the idea hard where it is weak).
  6. Effort and dependencies.
  7. 3–5 questions for Artur. Each has options, a recommendation and a "Later" option.
- **Ground every factual claim in sources you actually read** (web search or fetch). Give links. Prefer primary sources: papers, official docs, dataset pages, licence pages. For every dataset or library, check and state the licence, its stars or maintenance status where relevant, and whether it can run in a browser.
- Be concrete about the browser (three.js/WebGPU) and about performance on a MacBook Air and on school laptops/Chromebooks.
- Do NOT edit the repo. Do NOT contact anyone or post anything anywhere. Research only.
