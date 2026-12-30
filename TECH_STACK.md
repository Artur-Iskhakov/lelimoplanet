# Tech stack decision (2026-10-25)

Stars / license / last activity checked on GitHub on 2026-10-25.

| Layer | Choice | Stars | License | Why |
|---|---|---|---|---|
| 3D engine | three.js (r186) | 117k | MIT | Largest web-3D ecosystem, WebGPU + WebGL |
| Component layer | @react-three/fiber 9 + drei 10 | 33k / 10k | MIT | Declarative scenes, huge helper library |
| Physics | Rapier (@dimforge/rapier3d-compat, @react-three/rapier) | 5.9k (dimforge/rapier) | Apache-2.0 | Rust→WASM, deterministic, also runs on Node server. Note: old rapier.js repo is archived, moved into dimforge/rapier monorepo |
| Post-processing | postprocessing + @react-three/postprocessing | 2.9k / 1.5k | Zlib / MIT | Bloom, AO, tone mapping |
| Multiplayer server | Colyseus 0.18 | 7.5k | MIT | Authoritative rooms, state sync, matchmaking, reconnection |
| Bot navigation | recast-navigation-js (Recast/Detour) | 0.4k (core Recast 8k) | MIT / Zlib | Industry-standard navmesh (same core as Unity/Unreal) |
| Client state | zustand | 59k | MIT | Minimal store for HUD/shop/inventory |
| Build | Vite 8 + TypeScript | 84k | MIT | Fast dev server, LAN host mode |
| Persistence | better-sqlite3 | 7.5k | MIT | Local file DB for players, coins, artifacts |
| Remote play (option A) | Cloudflare Tunnel (cloudflared) | 16k | Apache-2.0 | Public https link, friends install nothing |
| Remote play (option B) | Tailscale | 38k | BSD-3 | Private network, most secure, friends install app |

Rejected: Babylon.js (26k, good but smaller ecosystem), PlayCanvas (17k, editor-centric cloud),
Godot web export (119k, but heavier web builds, worse fit for AI-driven code iteration),
cannon-es (stale since 2024), Yuka (npm not published since 2022), PeerJS P2P (no authority → cheating/desync).

Asset catalogs (free, CC0 unless noted): Kenney.nl, Quaternius, Poly Haven (HDRI/textures/models),
ambientCG (textures), Mixamo (Adobe, free animations, royalty-free in games). Sketchfab only with per-asset license check.

Security rules: lockfile + `npm ci`, pinned versions, `npm audit` on each dependency change,
no packages outside this list without review, server binds to LAN by default, room password for internet play,
no real money anywhere in the economy.


## Update — v1 as actually built (2026-10-25)
Deliberate simplifications vs the plan above: fewer dependencies, fewer things to audit, nothing to install on the Mac.

| Planned | Built in v1 | Why |
|---|---|---|
| React Three Fiber + drei | **plain three.js 0.186** + DOM HUD | One less framework layer, faster frames, smaller bundle |
| Colyseus | **ws 8 (22.8k★, MIT)** with our own 20 Hz authoritative room | Only 2 rooms (Co-op / Battle) and ≤8 players: we don't need matchmaking. Full control over the protocol |
| Rapier physics | **own kinematic controller** on a deterministic heightmap shared by server and client | Flat world: walk/jump/collide is enough. Rapier comes back for vehicles |
| Recast navmesh | **steering + circle avoidance** on the server | Open terrain. Navmesh comes back when there are buildings or caves |
| better-sqlite3 | **JSON file** (atomic write, scrypt-hashed PINs) | Native modules break across Linux→macOS. Fine for tens of players |
| postprocessing lib | **three.js built-in** EffectComposer + UnrealBloom | No extra dependency |
| Node on the Mac | **Bun 1.4.4 portable** (oven-sh/bun, MIT) or system Node ≥20 | No admin install. SHA-256 checked against the GitHub release digest |

Runtime dependencies are now just `three` and `ws`. `npm audit`: 0 vulnerabilities.
Security:
- The server listens on 127.0.0.1 only; friends reach it through the Cloudflare quick tunnel.
- Room password checked with a constant-time compare.
- PIN: scrypt hash, lock-out after 5 failed tries.
- WebSocket: 4 KB max message, 60 messages/s limit.
- The server checks movement speed (blocks teleport cheats).
- Coins, pickups, hits and purchases are decided only by the server.
- Static file serving is protected against path traversal.

## Update — v1.1 / v1.2 (2026-10-25)
- Sky: three.js `Sky` addon (Preetham model, with clouds) + stars + night glow dome; day/night lighting driven by the server's day phase.
- Post-processing: HDR UnrealBloom (high threshold, so only neon, crystals and zaps glow) → OutputPass (ACES) → custom grade pass (contrast, saturation, split-tone, vignette, hit flash). The Low preset skips post-processing.
- Performance:
  - Coins: one InstancedMesh.
  - Grass, flowers, trees, rocks: InstancedMesh, with wind in the vertex shader.
  - Particles: one pooled `Points` (3000 max, size capped).
- Audio: Web Audio only, no files. Synthesized sound effects plus a generative 3-mood soundtrack (`client/src/music.ts`).
- Fonts: Rajdhani + Exo 2 (SIL OFL), woff2 from @fontsource (copied, not a runtime dependency).
- Still only 2 runtime dependencies: three, ws.

## Update — tools for v2 (learning, clans, defense) — 2026-10-25
Checked on 2026-10-25: npm registry (version, license, date, number of dependencies) and GitHub (stars).
Rules: reputable (many stars, active), permissive license, few or no dependencies, a release at least ~2 weeks old, and only if it saves real work. Each new package is added to CI security checks.

| Need | Choice | Version | Stars | License | Deps | Why / rejected alternatives |
|---|---|---|---|---|---|---|
| Panels UI (tech tree, lessons, library, clans, rules, tutorial) | **Preact** | 10.29.x | 38.8k | MIT | 0 | 4 KB, React API, JSX via Vite. **Not 11.x** — released 2026-09-30, too fresh. React rejected (5× bigger). |
| Message validation (fixes the root cause of the v1.4.1 exploits) | **Zod** | 4.6.x | 44.0k | MIT | 0 | Runtime schemas = TypeScript types from one source. Valibot (smaller) is fine too, Zod has the bigger community. |
| Formulas & chemistry in lessons | **KaTeX** (+ built-in mhchem) | 0.19.x | 20.3k | MIT | 1 | Fast, renders offline, `\ce{2H2O -> 2H2 + O2}` for chemistry. MathJax rejected (heavier). |
| Database | **SQLite built into the runtime** (`bun:sqlite` on the Mac, `node:sqlite` on Node 22+) behind a tiny adapter | built-in | — | — | 0 | No native module to compile (the reason better-sqlite3 was rejected in v1). Backups with `VACUUM INTO`. |
| Unit tests | **Vitest** | 5.0.x | 17.1k | MIT | 13 (dev only) | Same config as Vite. |
| Fuzz / property tests (economy invariants, message fuzzing, problem generators) | **fast-check** | 4.10.x | 5.1k | MIT | 1 (dev only) | Would have found the "constructor" exploit automatically. |
| Browser end-to-end tests | **@playwright/test** | 1.63.x (matches the installed browser) | 75k+ | Apache-2.0 | 1 (dev only) | We already use Playwright for screenshots. |
| Lint + format | **Biome** | 2.6.x | 25.7k | MIT/Apache-2.0 | 0 (dev only) | One fast tool instead of ESLint + Prettier (~100 packages). |
| CI | **GitHub Actions** + Dependabot | — | — | — | — | typecheck, lint, unit, fuzz, build, browser smoke test on every push; weekly dependency updates; `npm audit`. |

**Built ourselves (no dependency):**
- Grid A* pathfinding on the 2 m build grid, so raiders walk around walls. recast-navigation was rejected as too heavy for a grid world.
- Cinematic timeline: three.js `CatmullRomCurve3` camera paths plus keyframes, with CSS comic speech bubbles on top. GSAP was rejected because its "no charge" license is not open source; Theatre.js because it has had no release since 2024.
- Lesson simulations on Canvas 2D (sliders, live graphs, atom tiles).
- Rotating log file.
- Parent report charts in SVG.
- "Read aloud" through the browser's built-in voice (Web Speech API), if approved.

**Later, only when needed:**
- Rapier physics (dimforge, Apache-2.0) for bridge and block building (S6/S9).
- @gltf-transform (MIT) if we import glTF models.

**Art:**
- Prof. Dr. Molly and the Molly Star are drawn in the game's own style; no real photos are used or shipped.
- The photos are never committed to the repository and never shipped with the game.
- Comic font: Bangers or Comic Neue (SIL OFL), self-hosted like the other fonts.

Runtime dependencies after v2: three, ws, preact, zod, katex (5).

## Update: Space Map (2026-12-30)
- `astronomy-engine` 2.1.19 (MIT, 0 dependencies): positions of the Sun, planets, Moon, Pluto and Jupiter's moons in the browser, about 1 arcminute. Used only by `/spacemap.html`. We check it against JPL DE421 in `tests/space/ephem.test.ts`. SPICE (up to 100 MB of memory) and live calls to JPL from a child's browser were rejected.
- Build-time only, results committed: `d3-celestial` 0.7.35 (BSD-3, star list), `world-atlas` 2.0.2 (ISC; Natural Earth, public domain), `skyfield` + JPL DE421 (test table). Licence notes: `client/public/space/ATTRIBUTION.md`.
