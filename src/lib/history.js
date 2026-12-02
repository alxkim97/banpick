// Daily stat snapshots kept on this device, for trends (risers / fallers) and reliability.
// Tencent only publishes today's numbers, so history builds up from the days the app is opened.
import { metaScore } from './engine.js'

export const KEEP_DAYS = 32

// stats -> { date, rows: { 'rank|lane|id': [wr, pr, br, tier] } }
export function compact(stats) {
  const rows = {}
  for (const r of stats.rows) rows[`${r.rank}|${r.lane}|${r.id}`] = [r.wr, r.pr, r.br, r.tier]
  return { date: stats.date, rows }
}

// Adds (or replaces) the snapshot for its date; keeps the newest KEEP_DAYS, oldest first.
export function addSnapshot(history, snap) {
  if (!snap?.date) return history
  const rest = (history || []).filter((h) => h.date !== snap.date)
  return [...rest, snap].sort((a, b) => a.date.localeCompare(b.date)).slice(-KEEP_DAYS)
}

const toTime = (d) => new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getTime()
export const daysBetween = (a, b) => Math.round((toTime(b) - toTime(a)) / 864e5)

// The snapshot closest to `days` before `date` (but at least 1 day before), or null.
export function baseline(history, date, days) {
  const older = (history || []).filter((h) => h.date < date)
  if (!older.length) return null
  return older.reduce((best, h) =>
    Math.abs(daysBetween(h.date, date) - days) < Math.abs(daysBetween(best.date, date) - days) ? h : best)
}

const unpack = (v) => v && { wr: v[0], pr: v[1], br: v[2], tier: v[3] }

// Change since the baseline for one rank + lane: Map id -> { dwr, dpr, dtier, since }.
export function trends(history, stats, rank, lane, days = 7) {
  const out = new Map()
  const base = stats && baseline(history, stats.date, days)
  if (!base) return out
  for (const r of stats.slice(rank, lane)) {
    const old = unpack(base.rows[`${rank}|${lane}|${r.id}`])
    if (!old) continue
    out.set(r.id, { dwr: r.wr - old.wr, dpr: r.pr - old.pr, dtier: old.tier - r.tier, since: base.date })
  }
  return out
}

// Biggest win-rate risers and fallers in a lane (ignores barely-played champions).
export function movers(history, stats, rank, lane, days = 7, n = 5) {
  const t = trends(history, stats, rank, lane, days)
  const list = stats.slice(rank, lane).filter((r) => t.has(r.id) && r.pr >= 1).map((r) => ({ id: r.id, row: r, ...t.get(r.id) }))
  return {
    since: list[0]?.since ?? null,
    up: list.filter((x) => x.dwr > 0.3).sort((a, b) => b.dwr - a.dwr).slice(0, n),
    down: list.filter((x) => x.dwr < -0.3).sort((a, b) => a.dwr - b.dwr).slice(0, n),
  }
}

// How steady a champion has been over the window (WR-META style "reliable"):
// Map id -> { days, presence (share of days it was played ≥1%), avg (meta score), spread (std dev), steady }.
export function reliability(history, stats, rank, lane, days = 7) {
  const out = new Map()
  if (!stats) return out
  const window = (history || []).filter((h) => h.date < stats.date && daysBetween(h.date, stats.date) <= days)
  const snaps = [...window.map((h) => (id) => unpack(h.rows[`${rank}|${lane}|${id}`])), (id) => stats.get(rank, lane, id)]
  if (snaps.length < 3) return out
  for (const r of stats.slice(rank, lane)) {
    const seen = snaps.map((f) => f(r.id)).filter(Boolean)
    const played = seen.filter((x) => x.pr >= 1)
    const scores = played.map(metaScore)
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
    const spread = scores.length ? Math.sqrt(scores.reduce((a, b) => a + (b - avg) ** 2, 0) / scores.length) : 0
    const presence = played.length / snaps.length
    out.set(r.id, { days: snaps.length, presence, avg: Math.round(avg), spread: Math.round(spread), steady: presence >= 0.6 && spread <= 8 })
  }
  return out
}

// Champions whose win rate differs most between a lower and a higher rank bracket.
export function rankGap(stats, lane, lo = '1', hi = '3', n = 5) {
  if (!stats) return { better: [], worse: [] }
  const list = []
  for (const r of stats.slice(hi, lane)) {
    const low = stats.get(lo, lane, r.id)
    if (!low || r.pr < 0.5 || low.pr < 0.5) continue
    list.push({ id: r.id, hi: r, lo: low, diff: r.wr - low.wr })
  }
  return {
    better: list.filter((x) => x.diff >= 1).sort((a, b) => b.diff - a.diff).slice(0, n),
    worse: list.filter((x) => x.diff <= -1).sort((a, b) => a.diff - b.diff).slice(0, n),
  }
}
