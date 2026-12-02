# Banpick — handoff (updated 2026-12-02)

Wild Rift draft assistant: React 19 + Vite 8, web (Vercel) and Windows (Electron 44) from the same code. See README.md for how it works and the commands.

## Status
- v0.2.0 pushed 2026-11-26 (web live via Vercel). Not released as a Windows installer.
- v0.3.0 (2026-12-02): score bars, draft score (`draftAdvantage`), keyboard drafting, share image (`src/lib/share.js`), Duel tab (`duel` in engine.js, `DuelView.jsx`), trends / Steady / rank gap (`src/lib/history.js`, Tier list), patch badges (`src/lib/patchDiff.js`, data script). See git log for whether it is pushed.

## Data sources (researched 2026-12-02, don't repeat the hunt)
- Public Tencent endpoints: `mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2` (all champions, all ranks) and `hero_rank_data_v2?hero_id=` (one champion). `game.gtimg.cn/images/lgamem/act/lrlib/js/hero/<heroId>.js` = base stats + ability values (all files regenerate together each patch, so file dates say nothing).
- **No public matchup / counter win rates or builds.** WRTrueMeta's "China Legendary" matchups and builds come from the Tencent companion app's logged-in API. ~20 guessed endpoint names 404. Counters + synergy stay hand-written (`src/data/matchups.js`).
- The `*_float` fields in Tencent's rank list are undocumented small integers (maybe rank changes); not used.
- WildriftAlpha forbids scraping/reuse. Don't pull data from it.

## Open decisions
- **Auto-update needs a public place for releases.** The repo `alxkim97/banpick` is PRIVATE, so installed apps can't read its releases. Options: make the repo public, or publish releases to a separate public repo (change `build.publish.repo` in package.json and the `gh release create` target in `scripts/publish-release.mjs`). The v0.1.0 install has no updater, so it needs one manual install anyway.
- Patch badges need `npm run data` after each game patch (hero-numbers.json was first saved at game version 7.3 on 2026-12-02).

## Gotchas
- Screenshots: start `npx vite --port 5179`, then `SHOT_URL=... SHOT_OUT=... node scripts/run-electron.js scripts/screenshot-simple.cjs` (Git Bash). `?tab=duel` / `?tab=tiers` opens a tab (and is remembered). `scripts/screenshot.cjs` (full page via debugger) started hanging with "target closed"; use the simple one. The screenshot Electron profile keeps localStorage between runs (mode/timer/tab/history stick).
- Long inline `node -e` / heredoc scripts with backticks break or hang in the Bash tool here; write a .cjs file to the scratchpad and run it, or use the Edit tool.
- Tests: `npm test` (20). `matchup tables only name real champions` catches typos in matchups.js.
- History lives in localStorage (`banpick.history`, ~50 KB per day, 32 days). If storage fills, `save()` fails silently.

## Ideas not built yet
Predict enemy next pick · teammates' roles · "what if" hover preview · match log (win/loss, real comfort) · Meta vs off-meta switch · builds (no data source).

## Working preferences
Suggest a model + effort after each new request and wait for "go" (or "เน"). Windows; PowerShell / Git Bash.
