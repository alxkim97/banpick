// Champion roster + Tencent statistics, normalized into the shapes the app uses.
import roster from '../data/champions.json' with { type: 'json' }
import { TRAITS, parseTraits } from '../data/traits.js'

export const LANES = ['Baron', 'Jungle', 'Mid', 'Dragon', 'Support']
export const RANKS = [
  { key: '1', label: 'Diamond+' },
  { key: '2', label: 'Master+' },
  { key: '3', label: 'Challenger' },
  { key: '4', label: 'Legendary' },
  { key: '0', label: 'All Ranks' },
]
// Tencent's position codes inside each rank block.
const POSITION = { 1: 'Mid', 2: 'Baron', 3: 'Dragon', 4: 'Support', 5: 'Jungle' }
// Tencent's strength_level: 0 is the top tier.
export const TIERS = ['S+', 'S', 'A', 'B', 'C', 'D']

export const CHAMPIONS = roster.champions.map((c) => ({ ...c, traits: parseTraits(TRAITS[c.key]) }))
export const CHAMP = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]))
const BY_HERO_ID = Object.fromEntries(CHAMPIONS.map((c) => [c.heroId, c]))

export const rankLabel = (k) => RANKS.find((r) => r.key === k)?.label ?? k

// Raw Tencent JSON -> { date, rows, get(rank, lane, id), lanesOf(rank, id), slice(rank, lane) }
export function normalizeStats(raw) {
  if (!raw || raw.result !== 0 || !raw.data) throw new Error('Unexpected statistics format')
  const rows = []
  let date = ''
  for (const [rank, lanes] of Object.entries(raw.data)) {
    for (const [pos, list] of Object.entries(lanes)) {
      const lane = POSITION[pos]
      if (!lane || !Array.isArray(list)) continue
      for (const e of list) {
        const champ = BY_HERO_ID[e.hero_id]
        if (!champ) continue
        if (e.dtstatdate > date) date = e.dtstatdate
        rows.push({
          id: champ.id, rank, lane,
          wr: +e.win_rate_percent, pr: +e.appear_rate_percent, br: +e.forbid_rate_percent,
          tier: Math.max(0, Math.min(5, +e.strength_level || 0)),
        })
      }
    }
  }
  const idx = new Map()
  for (const r of rows) idx.set(`${r.rank}|${r.lane}|${r.id}`, r)
  return {
    date,
    rows,
    get: (rank, lane, id) => idx.get(`${rank}|${lane}|${id}`),
    slice: (rank, lane) => rows.filter((r) => r.rank === rank && (!lane || r.lane === lane)),
    // Lanes a champion is actually played in at this rank, most-picked first.
    lanesOf: (rank, id) => rows.filter((r) => r.rank === rank && r.id === id).sort((a, b) => b.pr - a.pr),
  }
}

// "20261125" -> "25 Nov 2026"
export function formatStatDate(d) {
  if (!d || d.length !== 8) return '—'
  const dt = new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function matchesSearch(champ, q) {
  if (!q) return true
  const s = q.toLowerCase().replace(/[^a-z0-9]/g, '')
  return champ.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(s) || champ.key.toLowerCase().includes(s)
}
