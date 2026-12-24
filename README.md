# portfolio

Everything Kirill Jegosin has built, on one site you can leaf through: games, AI tools and websites.

**Live:** https://portfolio.kirills-portfolio.workers.dev (production, deployed from `main`; every PR gets its own preview link in a comment).

Built with [Astro](https://astro.build) (static output, TypeScript strict) and [three.js](https://threejs.org).

- The first screen is a leaning wall of project cards. Scrolling gathers it into a pile and spreads it into a row (or a stack). Drag a card to turn it over, take a 3D object out of it, see the object as a line drawing or in colour.
- Scroll is the only state, so the browser's own scrolling, Back button and keyboard work as usual. The ruler is a normal range input.
- Without WebGL 2 or JavaScript the list of projects is the page. Reduced motion is respected.

## How this site was built

The code is written by AI coding agents (Claude, in Claude Code) working from my brief, each change through a PR with CI. My part: the brief and the ideas for the interaction, every fact and number (sourced in `plan/FACTS.md`), and review. Decisions are logged with their reasons in `plan/DECISIONS.log`.

Where a team built a project, its page says which part was mine.

## Run it

Needs Node 22+.

```sh
npm install
npm run dev        # dev server on http://localhost:4321
npm run build      # static site in dist/
npm run preview    # serve dist/
```

## Check and test

```sh
npm run check      # astro check (types) + ESLint + Prettier
npm run format     # fix formatting
npx playwright install chromium   # once
npm run test       # Playwright: builds, serves, checks layout, the 3D stage, JS off, no WebGL, accessibility, facts
npx @lhci/cli autorun   # Lighthouse budgets, after npm run build
```

Every PR runs the same in GitHub Actions (`.github/workflows/ci.yml`): checks + Playwright, a lychee link check, and Lighthouse CI with hard budgets (mobile performance ≥ 90, accessibility ≥ 95, SEO ≥ 95, LCP < 2.5 s, CLS < 0.1). Set `PORT` to run Playwright next to another preview server.

## Fonts

Anybody (names and headings; its width axis stretches every project name to exactly fill the line) and Schibsted Grotesk (text) are self-hosted, both SIL OFL 1.1 (licenses in `public/fonts/`), limited to the weights the design uses and subset to Latin.

To rebuild them (needs Python with `pip install fonttools brotli`):

```sh
npm run fonts
```

## Content and the facts rule

All copy lives in `src/content/` as YAML (Astro content collections, schemas in `src/content.config.ts`): one file per project in `works/`, the rest in `site.yaml`, `contacts.yaml` and `archive.yaml`. Components never hard-code copy or numbers.

- `**word**` is bold.
- **Every number needs a source.** A string with a number must sit in an object with `facts: [ids]` (ids from `plan/FACTS.md`, e.g. `[ST10]`), or with `nofacts: <reason>` when it isn't a claim ("404"). Unknown ids and unsourced numbers **fail `npm run build`**.
- Dated numbers carry `asOf: YYYY-MM-DD`; the page shows the date next to the label.
- On the page, every number must sit inside an element with `data-facts` or `data-nofacts` (the `Claim` component adds them). `tests/facts.spec.ts` checks the built pages.

## Add a project

1. Add the facts to `plan/FACTS.md` first (one row per claim, with its source).
2. Copy a file in `src/content/works/` and fill it in. `order` is the place in the row; `room` is the colour of the card and the page.
3. The 3D object: write it as a function in `art/objects.py` or prepare an existing model in `art/borrow.py` (both run in Blender 5.3), then `npm run objects -- <folder with the .glb files>` compresses it into `public/media/objects/`.
4. The cover: add the project to `art/covers.py` and render it in Blender; save it as `public/media/covers/<slug>-lg.webp` (1600 px) and `-sm.webp` (800 px).
5. `npm run fit` measures the name. `npm run dev`, then `npm run stills` in a second terminal renders the sharing images and the still picture of the wall.
6. `npm run build && npm run test`: the checks name anything that is missing.

## How the work is organised

- `plan/` holds the source files of the content: `FACTS.md` (every claim with its source), `PROJECTS.md` (inventory and triage), `COPY.md` (copy of the first version of the site) and `DECISIONS.log`.
- Every task is a GitHub issue with acceptance criteria. One issue = one branch = one PR.
