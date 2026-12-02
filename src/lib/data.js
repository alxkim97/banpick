// Champion roster + Tencent statistics, normalized into the shapes the app uses.
import roster from '../data/champions.json' with { type: 'json' }
import { TRAITS, guessTraitCode, parseTraits } from '../data/traits.js'
import { COUNTERS, SYNERGY } from '../data/matchups.js'
import patch from '../data/patch-changes.json' with { type: 'json' }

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

// A champion with no hand-written traits gets a guess from its class, flagged so the app can say so.
export const CHAMPIONS = roster.champions.map((c) => TRAITS[c.key]
  ? { ...c, traits: parseTraits(TRAITS[c.key]) }
  : { ...c, traits: { ...parseTraits(guessTraitCode(c.classes)), guessed: true } })
export const CHAMP = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]))
export const GUESSED = CHAMPIONS.filter((c) => c.traits.guessed)
const BY_HERO_ID = Object.fromEntries(CHAMPIONS.map((c) => [c.heroId, c]))
const ID_OF_KEY = Object.fromEntries(CHAMPIONS.map((c) => [c.key, c.id]))

// Matchup tables keyed by id: COUNTERED_BY[x] = set of ids that are good into x.
const ids = (list) => list.split(' ').map((k) => ID_OF_KEY[k]).filter(Boolean)
export const COUNTERED_BY = Object.fromEntries(Object.entries(COUNTERS).filter(([k]) => ID_OF_KEY[k]).map(([k, v]) => [ID_OF_KEY[k], new Set(ids(v))]))
export const SYNERGIES = new Map() // id -> Map(partnerId -> reason)
for (const [k, partners, why] of SYNERGY) {
  const a = ID_OF_KEY[k]
  if (!a) continue
  for (const b of ids(partners)) {
    if (!SYNERGIES.has(a)) SYNERGIES.set(a, new Map())
    if (!SYNERGIES.has(b)) SYNERGIES.set(b, new Map())
    SYNERGIES.get(a).set(b, why)
    if (!SYNERGIES.get(b).has(a)) SYNERGIES.get(b).set(a, why)
  }
}
// Latest patch changes from Tencent numbers (empty until a second patch has been seen).
export const PATCH = patch
export const patchOf = (id) => patch.champions?.[id] ?? null

export const counters = (a, b) => !!COUNTERED_BY[b]?.has(a) // a is good into b
export const synergyReason = (a, b) => SYNERGIES.get(a)?.get(b) ?? null

export const rankLabel = (k) => RANKS.find((r) => r.key === k)?.label ?? k

// Raw Tencent JSON -> { date, rows, get(rank, lane, id), lanesOf(rank, id), slice(rank, lane) }
export function normalizeStats(raw) {
  if (!raw || raw.result !== 0 || !raw.data) throw new Error('Unexpected statistics format')
  const rows = []
  const unknown = new Set() // hero ids Tencent lists that this build doesn't know (a newer champion)
  let date = ''
  for (const [rank, lanes] of Object.entries(raw.data)) {
    for (const [pos, list] of Object.entries(lanes)) {
      const lane = POSITION[pos]
      if (!lane || !Array.isArray(list)) continue
      for (const e of list) {
        const champ = BY_HERO_ID[e.hero_id]
        if (!champ) { unknown.add(String(e.hero_id)); continue }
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
    unknown: [...unknown],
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
