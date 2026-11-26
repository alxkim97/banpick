# Banpick — handoff (updated 2026-11-26)

Wild Rift draft assistant: React 19 + Vite 8, web (Vercel) and Windows (Electron 44) from the same code. See README.md for how it works and the commands.

## Status: v0.2.0 committed locally, not pushed or released
Added in v0.2.0: Normal mode (blind pick, "OP this patch" panel), hand-written lane counters + duo synergy (`src/data/matchups.js`), comp plan + power curve (`teamIdentity`, `powerCurve` in engine.js), redo + drag-to-swap picks, pick timer, new-champion notice + class-based trait guesses, electron-updater auto-update.

## Open decisions
- **Auto-update needs a public place for releases.** The repo `alxkim97/banpick` is PRIVATE, so installed apps can't read its releases. Options: make the repo public, or publish releases to a separate public repo (change `build.publish.repo` in package.json and the `gh release create` target in `scripts/publish-release.mjs`). The v0.1.0 install has no updater, so it needs one manual install of v0.2.0 anyway.
- Counter/synergy lists are my best knowledge, not stats. Tencent's API (hero_rank_list_v2, lrlib hero files) has no matchup data.

## Gotchas
- Screenshots: start `npx vite --port 5179`, then `SHOT_URL=... SHOT_OUT=... node scripts/run-electron.js scripts/screenshot.cjs` (Git Bash). The screenshot Electron profile keeps localStorage between runs (mode/timer settings stick).
- Long inline `node -e` / heredoc scripts break in the Bash tool here; write a .cjs file to the scratchpad and run it instead.
- Tests: `npm test` (14). `matchup tables only name real champions` catches typos in matchups.js.

## Ideas not built yet (from the 2026-11-26 list)
2 predict enemy next pick · 6 teammates' roles · 7 "what if" hover preview · 10 match log (win/loss, real comfort) · 11 patch watch (risers/fallers in your pool).

## Working preferences
Suggest a model + effort after each new request and wait for "go" (or "เน"). Windows; PowerShell / Git Bash.
