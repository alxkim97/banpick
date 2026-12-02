# Banpick

Wild Rift ranked draft assistant: a broadcast-style ban/pick board with ban and pick suggestions for your rank, role and team composition. Runs as a web app (Vercel) and a Windows app (Electron) from the same code.

## How it works

- **Live stats**: Tencent's official Wild Rift (China server) hero rank list, updated daily: win, pick and ban rates plus Tencent's tier for each champion, lane and rank bracket.
  The browser can't call Tencent directly, so it goes through a proxy: `api/stats.js` on Vercel, the main process (`main.cjs`) in the Windows app, and the Vite proxy in dev.
  If live stats can't be reached, the app uses the last saved copy, then the snapshot bundled at build time.
- **Champion roster**: Tencent hero list + Riot Data Dragon (English names, icons, loading-screen art). Norra is Wild Rift-only, so her art comes from Tencent.
- **Draft traits** (`src/data/traits.js`): Banpick's own hand-written ratings per champion: damage type, frontline, engage, crowd control, peel, poke, dive threat and blind-pick safety. Edit freely.
- **Matchups** (`src/data/matchups.js`): Banpick's own hand-written lane counters and duo synergies (Tencent has no matchup data). Edit freely.
- **Engine** (`src/lib/engine.js`): pick score = meta strength + your comfort + fit with your team (gaps, duo synergy, your comp plan, power curve) + fit against theirs (lane counters, dive/poke/frontline answers) + blind-pick safety (weights adjustable in My pool). Ban score = strength + popularity + threat to this draft (open enemy lanes, your comp's weak spots, counters to your locked picks, combos with theirs, never your own mains).
- **Modes**: Ranked, Tournament, and Normal (blind pick, no bans: an "OP this patch" panel with the strongest champions per lane, meta-heavy pick suggestions).
- **Draft board**: undo / redo (Ctrl+Z / Ctrl+Y), drag a pick onto a teammate to swap, optional 30-second pick timer (click to pause), comp plan and power curve per team, a score breakdown under each suggestion, and a draft score for both teams (strength, role fit, lane counters, synergy, composition; a comparison, not a win chance).
- **Keyboard drafting**: type a champion name anywhere on the Draft tab to open the picker for the current step, Enter locks the top result, Esc closes, 1–5 set your role.
- **Share**: copies the draft as a 1200×630 image (or downloads it if copying isn't allowed).
- **Duel tab**: your champion vs your lane opponent: verdict, game-plan tips, power curve and a side-by-side table. Prefilled from the current draft.
- **Trends** (Tier list): Tencent only publishes today's numbers, so the app saves one snapshot per day on each device (`history` in storage, last 32 days). Risers & fallers, a Trend column and a "Steady" badge (strong on most days) fill in as days pass. The Rank gap panel compares Challenger with Diamond+.
- **Patch badges**: `npm run data` saves Tencent's champion numbers (base stats, ability values) in `src/data/hero-numbers.json`; when the game version (or the numbers) change it writes `src/data/patch-changes.json`, which shows Buffed / Nerfed / Adjusted badges with the exact changes on hover. Needs two patches seen, so the first badges appear after the next patch.
- **New champions**: a champion without traits gets a guess from its class and the app shows a notice; `npm run data` prints the guessed trait lines to paste into `traits.js`.
- **Windows auto-update**: the installed app checks GitHub Releases on start and every 6 hours. Only works if the releases are in a public repo.
- Everything you set (pool, weights, current draft) is saved in the browser / app storage. Export a backup file from My pool to move it.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Web app at http://localhost:5173 (with the live-stats proxy) |
| `npm run electron:dev` | Windows app against the dev server |
| `npm start` | Windows app from the last `npm run build` |
| `npm run electron:build` | Windows installer in `release/` |
| `npm run data` | Refresh the champion roster, the bundled stats snapshot and the champion numbers for patch badges (run after each game patch and after a new champion releases, then add traits for it) |
| `npm test` | Engine tests |
| `npm run release` | Tests, installer, then a GitHub Release that installed apps update from (needs `gh` logged in; bump `version` in package.json first) |

Add `#demo` to the URL for a half-finished sample draft.

Screenshots (dev helper): `SHOT_URL=http://localhost:5173/?tab=duel#demo SHOT_OUT=shot.png SHOT_W=1440 SHOT_H=1000 node scripts/run-electron.js scripts/screenshot-simple.cjs` (viewport only; `scripts/screenshot.cjs` does full-page captures but sometimes hangs).
