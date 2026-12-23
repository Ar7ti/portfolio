# PROJECTS

Inventory + triage. Fact IDs (H3, ST10…) point to FACTS.md.

Proof strength: 3 = live + public result · 2 = live or repo with a clear result · 1 = screenshots only · 0 = claim only.

> 2026-12-23: the site now shows all works. The current list, order and copy live in `src/content/works/`; the facts in `FACTS.md` (AV, NA, JP, JF for the new projects). The table and triage below are the state of 20 Nov 2026.

## Inventory

| Project | What it is | Date | Status | Solo / team | Kirill's exact part | Stack | Real numbers (source) | Links | Media | Proof |
|---|---|---|---|---|---|---|---|---|---|---|
| **Shill or Chill** | Traces memes to their source and flags coordinated spread | 13–15 Nov 2026, Junction 2026 (48-hour hackathon) | live | team of 4 | Coordination detector ("signals" v1→v1.10), Bluesky ingest pipeline, eval vs real Bluesky takedowns, METHODOLOGY.md (SC5) | Gemini, Nemotron VL, Oxylabs API, Postgres, Hostinger VPS, built mostly with Claude (Claude Code) (SC13) | Won the Oxylabs challenge (H3, V); 3rd in Hostinger challenge (H4, S+); team benchmark 1.5 s vs 12 s (SC4) | [live](https://noise-radar.srv2159172.hstgr.cloud) · [repo](https://github.com/JustinasLa/gemini-4-braincells) · [Oxylabs post](https://www.linkedin.com/posts/oxylabs-io_the-oxylabs-tech-challenge-at-junction-2026-activity-7528373324872314880-ewiJ) | photos coming from Kirill; screen capture task | **3** |
| **Sky Island Tower Defense** | Co-op Roblox tower defense: up to 4 players, 15 waves, Colossus boss | 23 May 2026 → now; published 25 Oct 2026; Ember Update 1.1 | live, updating | solo | Everything: design, Luau, React-lua UI, server-authoritative logic, data, Python playtest tools (ST9) | Luau, Rojo, React-lua, Python | 223 solo commits (ST10). Visits not shown (ST4) | [play](https://www.roblox.com/games/86140743290043/Sky-Island-Tower-Defense) · [code](https://github.com/Ar7ti/sky-island-td-showcase) · [Short](https://www.youtube.com/watch?v=A1qP2T8bpHE) | 2 screenshots in showcase repo; gameplay recording task | **3** |
| **Ocean Opportunity Radar** | Analyst workspace for ocean funds: AI finds evidence, a human confirms, every answer sourced | Oct 2026, Junction X Turku | live (demo data) | solo | Everything; rule "AI never changes a score alone"; 36 tests (OR4) | React, TS, TanStack Start, OpenAI, Vitest, Cloudflare Workers | 36 tests (OR4) | [live](https://ocean-opportunity-radar.kirills-portfolio.workers.dev/) · [repo](https://github.com/Ar7ti/Ocean-Opportunity-Radar) | 4 screenshots in repo; recording task | **2** |
| **Sharky_blox (YouTube)** | Roblox Shorts channel | since May 2023 | active | solo | Everything: ideas, recording, editing | — | 9.95K subscribers, 33 Shorts (YT1); 2,600,836 views (YT2); top Short 1.19M (YT3) | [channel](https://www.youtube.com/@Sharky_main) | thumbnails via YouTube; embed top Short | **3** |
| **Life Simulator** | AI copilot for big life moments: plan, budget, tasks | Oct 2026, Junction X Turku (If challenge) | demo (closed) | solo | Everything: OpenAI backend, frontend, Playwright tests | React, TS, Vite, Tailwind, Fastify, OpenAI | 32 solo commits (LS4) | [demo](https://ar7ti.github.io/life-simulator-demo/) · [video](https://www.youtube.com/watch?v=1SZf0ZxGyEs) | video; screenshots task | **2** |
| **Guardio** | Family safety: kids' mini-games + 2-minute actions for parents | early Oct 2026, Junction X Vaasa | prototype, live | team of 4 (2 coders) | Most of the web app; rest of coding split 50/50 with the other dev (G4) | React/TS, Gemini | — | [live](https://guardioo.netlify.app/#/home) · [repo](https://github.com/Ar7ti/Junction-Hackaton) | screenshots task | **2** |
| **Throw Treats, Tame Pets!** | Roblox throw-and-collect game with tameable pets | started Nov 2026 | in progress | solo | Everything | Luau strict, Rojo, Wally, React-lua, ProfileStore | — | repo "Throw-Treats" (not public?) | capture when playable | **1** |
| Ticketmaster resale checker bot | Personal bot that finds cheaper resale tickets | Jul 2026 | shipped (for himself) | solo | Everything | — | — | [repo](https://github.com/Ar7ti/Ticketmaster_autochecker_bot) | none | 1 |
| Blockfect ticket checker bot | Ticket checker bot | Aug 2026 | archived | solo | Everything | JS | — | [repo](https://github.com/Ar7ti/BlockfectTicketChecker_bot) | none | 1 |
| Ai_FoodChecker | Food checker with AI (no README) | Oct 2026 | archived | solo | — | JS, Node | — | [repo](https://github.com/Ar7ti/Ai_FoodChecker) | none | 1 |
| HealMe | Flutter health/sport app | Oct 2026 | archived | ? | — | Flutter | — | [repo](https://github.com/Ar7ti/heal_me) | none | 1 |
| Early Roblox learning repos (Study, React) | First Rojo/React-lua experiments | May–Jul 2026 | archived | solo | — | Luau | — | repos | none | 1 |
| Old portfolio | Previous "cosmic" site | Jul–Oct 2026 | replaced | solo | — | Next.js, Cloudflare | — | [site](https://home.kirills-portfolio.workers.dev/) | — | — |
| ~~Winter-Toss~~ | Abandoned attempt | — | never shown | — | — | — | — | — | — | — |
| ~~Junction Moments~~ | Unreleased | — | never shown | — | — | — | — | — | — | — |

## Triage

**HERO (3 case studies)**
1. **Shill or Chill**: decided. Strongest independently verified result.
2. **Sky Island Tower Defense**: decided. Solo, published, 223 commits, public code showcase.
3. **Ocean Opportunity Radar**, framed as part of a "two solo projects at Junction X Turku" story with Life Simulator as its sibling. Solo, live, public repo, 36 tests, clear idea ("AI suggests, a human confirms").

**GRID (strong cards)**: Sharky_blox YouTube (big card with numbers) · Life Simulator (demo + video, Turku sibling) · Guardio · Throw Treats, Tame Pets! (in progress, "Now building").

**ARCHIVE (one line each, collapsible)**: ticket checker bots · Ai_FoodChecker · HealMe · early Roblox learning repos · old portfolio.

Not shown: Winter-Toss, Junction Moments.

## Hero proof line (proposal for COPY.md)
Yes, one line about the channel belongs in the hero proof strip. For game studios it's the strongest signal that he understands the Roblox audience, and it's independently verifiable. Order: Oxylabs win → published solo game → 2.6M views on Roblox Shorts.

## Media tasks
- Shill or Chill: screen recording of a trace (10–15 s loop) + Junction photos from Kirill (consent of people shown).
- Sky Island TD: gameplay recording (placing towers, boss wave, ALL CLEAR), lobby, mobile.
- Ocean Radar: recording of "confirm evidence → score moves".
- Life Simulator: screenshots of the demo; video link.
- Guardio: screenshots.
- YouTube: thumbnails of the top 3 Shorts (lazy embed, youtube-nocookie).
