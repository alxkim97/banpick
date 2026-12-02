// Banpick draft engine: team profiles, lane guesses, warnings, pick and ban suggestions.
// Pure functions — no React, no storage — so they can be tested with node --test.
import { CHAMP, LANES, counters, synergyReason } from './data.js'

export const DEFAULT_WEIGHTS = {
  pick: { meta: 35, comfort: 25, team: 20, enemy: 15, blind: 5 },
  ban: { strength: 40, popularity: 25, threat: 35 },
}
// Normal (blind pick) games: you can't see the enemy, so lean on what's strong this patch.
export const NORMAL_PICK_WEIGHTS = { meta: 60, comfort: 20, team: 15, enemy: 0, blind: 5 }

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v))
const pct = (v) => `${v.toFixed(1)}%`

// ---- statistics → 0-100 scores ------------------------------------------------
export function metaScore(row) {
  if (!row) return 0
  // Tencent's tier leans on ban rate, so win rate carries the most weight here.
  const tier = ((5 - row.tier) / 5) * 100 // S+ = 100
  const win = clamp(((row.wr - 46) / 8) * 100) // 46% → 0, 54% → 100
  const ban = clamp((row.br / 30) * 100)
  return Math.round(0.3 * tier + 0.55 * win + 0.15 * ban)
}

// ---- team composition ----------------------------------------------------------
export function teamProfile(ids) {
  const champs = ids.filter(Boolean).map((id) => CHAMP[id]).filter(Boolean)
  const p = {
    n: champs.length, ids: champs.map((c) => c.id), ad: 0, ap: 0, frontline: 0, engage: 0, cc: 0, peel: 0, poke: 0, dive: 0,
    scaling: 0, early: 0, burst: 0, sustained: 0, carry: 0, curve: { early: 0, mid: 0, late: 0 },
  }
  for (const c of champs) {
    const t = c.traits
    if (t.dmg === 'MIX') { p.ad += 0.5; p.ap += 0.5 } else if (t.ap) p.ap += 1; else p.ad += 1
    for (const k of ['frontline', 'engage', 'cc', 'peel', 'poke', 'scaling', 'early', 'burst', 'sustained']) if (t[k]) p[k] += 1
    if (t.dive >= 75) p.dive += 1
    if (t.scaling && !t.frontline) p.carry += 1
    const cv = champCurve(t)
    p.curve.early += cv.early; p.curve.mid += cv.mid; p.curve.late += cv.late
  }
  return p
}

// ---- power curve ----------------------------------------------------------------
// How strong a champion is in each phase, 0.5-2 (1 = even). From the early / scaling traits.
export function champCurve(t) {
  return {
    early: t.early ? 2 : t.scaling ? 0.5 : 1,
    mid: 1 + (t.burst || t.engage ? 0.5 : 0),
    late: t.scaling ? 2 : t.early ? 0.5 : 1,
  }
}

export const PHASES = [['early', 'Early', '0–8 min'], ['mid', 'Mid', '8–15 min'], ['late', 'Late', '15+ min']]

// Who is stronger when, plus one line of advice. Needs 2+ picks on each side.
export function powerCurve(mine, theirs) {
  if (mine.n < 2 || theirs.n < 2) return null
  const avg = (p, k) => p.curve[k] / p.n
  const diff = Object.fromEntries(PHASES.map(([k]) => [k, avg(mine, k) - avg(theirs, k)]))
  let tip
  if (diff.late >= 0.3 && diff.early <= 0) tip = 'You out-scale them. Play safe early, trade objectives, and fight after 15 minutes.'
  else if (diff.late <= -0.3 && diff.early >= 0) tip = 'They out-scale you. Force early fights, invade, and take the first dragons before they come online.'
  else if (diff.early >= 0.3) tip = 'You are stronger early. Push your lead before 10 minutes.'
  else if (diff.early <= -0.3) tip = 'They are stronger early. Give up early skirmishes and farm towards your spikes.'
  else tip = 'Even power curve. The team that plays its objectives better wins.'
  return { diff, mine: Object.fromEntries(PHASES.map(([k]) => [k, avg(mine, k)])), theirs: Object.fromEntries(PHASES.map(([k]) => [k, avg(theirs, k)])), tip }
}

// ---- comp identity ---------------------------------------------------------------
export const PLANS = {
  dive: { label: 'Dive', how: 'Jump their backline together and kill the carry first.', fits: (t) => t.dive >= 75 || t.engage },
  poke: { label: 'Poke & siege', how: 'Chip them down from range before objectives and siege towers.', fits: (t) => t.poke },
  protect: { label: 'Protect the carry', how: 'Fight front-to-back and peel for your carry.', fits: (t) => t.peel || (t.scaling && !t.frontline) },
  teamfight: { label: 'Teamfight', how: 'Group for objectives and engage 5v5 with crowd control.', fits: (t) => t.engage || (t.cc && t.frontline) },
  early: { label: 'Early pressure', how: 'Snowball lanes, invade, and end before they scale.', fits: (t) => t.early },
}

// The team's most likely game plan. Needs 2+ picks.
export function teamIdentity(p) {
  if (p.n < 2) return null
  const score = {
    dive: p.dive + p.engage * 0.5,
    poke: p.poke * 1.5,
    protect: p.peel + p.carry * 0.75,
    teamfight: p.engage * 0.75 + p.cc * 0.5 + p.frontline * 0.5,
    early: p.early * 1.2,
  }
  const [key, s] = Object.entries(score).sort((a, b) => b[1] - a[1])[0]
  if (s < 1) return null
  return { key, ...PLANS[key], strength: s / p.n >= 0.6 ? 'strong' : 'leaning' }
}

// Which lane each picked champion is most likely playing, from pick rates at this rank.
export function assignLanes(ids, stats, rank) {
  const champs = ids.filter(Boolean)
  const weight = (id, lane) => {
    const row = stats?.get(rank, lane, id) ?? stats?.get('0', lane, id)
    const listed = CHAMP[id]?.lanes.includes(lane) ? 0.5 : 0
    return Math.log((row?.pr ?? 0) + listed + 0.01)
  }
  let best = { score: -Infinity, lanes: [] }
  const used = new Set()
  const walk = (i, acc, score) => {
    if (i === champs.length) { if (score > best.score) best = { score, lanes: [...acc] }; return }
    for (const lane of LANES) {
      if (used.has(lane)) continue
      used.add(lane); acc.push(lane)
      walk(i + 1, acc, score + weight(champs[i], lane))
      used.delete(lane); acc.pop()
    }
  }
  if (champs.length <= 5) walk(0, [], 0)
  return Object.fromEntries(champs.map((id, i) => [id, best.lanes[i]]))
}

export function compWarnings(mine, theirs) {
  const w = []
  if (mine.n >= 3 && mine.frontline === 0) w.push({ level: 'risk', text: 'No frontline. Hard to hold Dragon and Baron fights.' })
  else if (mine.n >= 2 && mine.frontline === 0) w.push({ level: 'note', text: 'No frontline yet.' })
  if (mine.n >= 2 && mine.ap === 0) w.push({ level: mine.n >= 3 ? 'risk' : 'note', text: 'All physical damage. Enemies can stack armor.' })
  if (mine.n >= 2 && mine.ad === 0) w.push({ level: mine.n >= 3 ? 'risk' : 'note', text: 'All magic damage. Enemies can stack magic resist.' })
  if (mine.n >= 2 && mine.engage === 0) w.push({ level: 'note', text: 'No reliable engage to start fights.' })
  if (mine.n >= 3 && mine.cc <= 1) w.push({ level: 'note', text: 'Little crowd control to lock targets down.' })
  if (theirs.n >= 2 && theirs.dive >= 2) {
    w.push(mine.peel > 0
      ? { level: 'note', text: 'They have heavy dive. Keep peel near your carries.' }
      : { level: 'risk', text: 'They have heavy dive and you have no peel.' })
  }
  if (theirs.n >= 2 && theirs.cc >= 3) w.push({ level: 'note', text: 'Lots of enemy crowd control. Careful with immobile carries.' })
  return w
}

// ---- pick suggestions ----------------------------------------------------------
function allyFit(c, mine, theirs) {
  const t = c.traits
  const reasons = []
  let s = 50
  if (mine.n === 0) {
    s += (t.blind - 70) * 0.3
    if (t.frontline) { s += 4; reasons.push('Flexible frontline for any draft') }
    if (t.engage) { s += 3; reasons.push('Brings engage') }
    if (t.cc) s += 3
    return { score: clamp(Math.round(s)), reasons }
  }
  if (mine.ad >= 2 && mine.ap === 0 && t.ap) { s += 20; reasons.push('Adds the magic damage your team lacks') }
  else if (mine.ap >= 2 && mine.ad === 0 && t.ad) { s += 20; reasons.push('Adds the physical damage your team lacks') }
  else if ((mine.ad >= 3 && t.ad && !t.ap) || (mine.ap >= 3 && t.ap && !t.ad)) { s -= 15; reasons.push('Stacks more of the same damage type') }
  else if (t.ap && mine.ap < 1) { s += 6; reasons.push('Balances your damage') }
  if (mine.frontline === 0 && t.frontline) { s += 14 + mine.n * 2; reasons.push('Gives your team a frontline') }
  else if (mine.frontline === 1 && t.frontline) s += 5
  if (mine.engage === 0 && t.engage) { s += 12; reasons.push('Gives your team engage') }
  if (mine.cc <= 1 && t.cc) { s += 8; reasons.push('Adds crowd control') }
  if (mine.peel === 0 && t.peel && mine.scaling >= 1) { s += 8; reasons.push('Protects your scaling carries') }
  // Duo synergy with champions already on your team.
  const combos = mine.ids.map((id) => [id, synergyReason(c.id, id)]).filter(([, r]) => r)
  if (combos.length) {
    s += Math.min(24, 14 * combos.length)
    const [id, why] = combos[0]
    reasons.unshift(`Combo with ${CHAMP[id].name}: ${why.charAt(0).toLowerCase()}${why.slice(1)}`)
  }
  // Fits the plan your team is already building.
  const plan = teamIdentity(mine)
  if (plan && PLANS[plan.key].fits(t)) { s += 6; reasons.push(`Fits your ${plan.label.toLowerCase()} plan`) }
  // Power curve: answer a team that out-scales you early, or one that bullies you with late game.
  const curve = powerCurve(mine, theirs)
  if (curve && curve.diff.late <= -0.3 && t.early) { s += 5; reasons.push('Early pressure before they scale') }
  else if (curve && curve.diff.early <= -0.3 && t.scaling) { s += 5; reasons.push('Scales past their early game') }
  return { score: clamp(Math.round(s)), reasons: reasons.filter((r) => !r.startsWith('Stacks')), warn: reasons.find((r) => r.startsWith('Stacks')) }
}

// Bot lane is a 2v2: Dragon and Support both face the enemy Dragon + Support.
const LANE_FOES = { Dragon: ['Dragon', 'Support'], Support: ['Support', 'Dragon'] }

function enemyFit(c, theirs, enemyLanes = {}, role) {
  const t = c.traits
  const reasons = []
  const risks = []
  let s = 50
  if (theirs.n === 0) return { score: 50, reasons, risks }
  // Hand-written counters against the champions you will lane against.
  const foes = LANE_FOES[role] ?? [role]
  for (const [id, lane] of Object.entries(enemyLanes)) {
    if (!foes.includes(lane)) continue
    const direct = lane === role
    if (counters(c.id, id)) { s += direct ? 22 : 10; reasons.unshift(`Counters their ${CHAMP[id].name}`) }
    if (counters(id, c.id)) { s -= direct ? 22 : 10; risks.unshift(`Their ${CHAMP[id].name} counters this pick`) }
  }
  if (theirs.dive >= 2) {
    if (t.peel || (t.cc && t.frontline)) { s += 14; reasons.push('Answers their dive') }
    else if (t.dive >= 75 && !t.frontline && t.blind < 70) { s -= 10; risks.push('Fragile into their dive') }
  }
  if (theirs.frontline >= 2) {
    if (t.sustained || t.scaling) { s += 10; reasons.push('Shreds their frontline') }
    else if (t.burst) { s -= 8; risks.push('Burst struggles into their tanks') }
  }
  if (theirs.poke >= 2 && t.engage) { s += 10; reasons.push('Engage punishes their poke') }
  if (theirs.n >= 2 && theirs.engage === 0 && t.poke) { s += 10; reasons.push('Free poke into a no-engage draft') }
  if (theirs.n >= 2 && theirs.frontline === 0 && t.dive >= 75) { s += 12; reasons.push('Dives a backline with no frontline') }
  if (theirs.cc >= 3 && t.dive >= 80 && !t.frontline) { s -= 10; risks.push('Lots of enemy crowd control to dive into') }
  return { score: clamp(Math.round(s)), reasons, risks }
}

const COMFORT = { 1: 20, 2: 35, 3: 50, 4: 65, 5: 80 }
function comfortScore(entry) {
  if (!entry) return 30
  if (entry.tag === 'avoid') return 5
  return clamp(COMFORT[entry.comfort] + (entry.tag === 'main' ? 15 : 0))
}

export function takenIds(draft) {
  return new Set([...draft.blue.bans, ...draft.blue.picks, ...draft.red.bans, ...draft.red.picks].filter(Boolean))
}

export function recommendPicks({ draft, side, role, rank, stats, pool = [], weights = DEFAULT_WEIGHTS, limit = 6, normal = false }) {
  if (!stats) return []
  const enemySide = side === 'blue' ? 'red' : 'blue'
  const mine = teamProfile(draft[side].picks)
  const theirs = teamProfile(draft[enemySide].picks)
  const enemyLanes = assignLanes(draft[enemySide].picks, stats, rank)
  const laneOpponent = Object.entries(enemyLanes).find(([, l]) => l === role)?.[0]
  const taken = takenIds(draft)
  const poolFor = new Map(pool.filter((p) => p.lane === role).map((p) => [p.id, p]))
  // Normal games: meta-heavy weights, but if the enemy is known (loading screen) let it count.
  const base = normal ? { ...NORMAL_PICK_WEIGHTS, enemy: theirs.n ? 15 : 0 } : weights.pick
  // No pool for this lane yet: comfort says nothing, so leave it out of the score.
  const w = poolFor.size ? base : { ...base, comfort: 0 }
  const total = w.meta + w.comfort + w.team + w.enemy + w.blind || 1

  const cands = []
  for (const row of stats.slice(rank, role)) {
    const c = CHAMP[row.id]
    if (!c || taken.has(c.id)) continue
    const entry = poolFor.get(c.id)
    const meta = metaScore(row)
    if (entry?.tag === 'avoid' && meta < 80) continue
    if (row.pr < 0.3 && !entry) continue // barely played in this lane — noise
    const ally = allyFit(c, mine, theirs)
    const enemy = enemyFit(c, theirs, enemyLanes, role)
    const comfort = comfortScore(entry)
    const blind = laneOpponent ? 70 : c.traits.blind
    const score = Math.round((w.meta * meta + w.comfort * comfort + w.team * ally.score + w.enemy * enemy.score + w.blind * blind) / total)
    cands.push({ c, row, entry, meta, comfort, ally, enemy, blind, score })
  }
  cands.sort((a, b) => b.score - a.score)
  if (!cands.length) return []

  const chosen = []
  const take = (cand, label) => { if (cand && !chosen.some((x) => x.cand === cand)) chosen.push({ cand, label }) }
  take(cands[0], 'Best pick')
  const rest = () => cands.filter((x) => !chosen.some((y) => y.cand === x))
  if (normal && !laneOpponent) take([...rest()].sort((a, b) => b.meta - a.meta)[0], 'OP this patch')
  else if (laneOpponent) take([...rest()].sort((a, b) => b.enemy.score + b.meta * 0.5 - (a.enemy.score + a.meta * 0.5))[0], 'Best into their team')
  else take([...rest()].sort((a, b) => b.c.traits.blind * 0.5 + b.meta * 0.5 - (a.c.traits.blind * 0.5 + a.meta * 0.5))[0], 'Safest blind')
  take(rest().filter((x) => x.entry && x.entry.tag !== 'avoid').sort((a, b) => b.comfort - a.comfort || b.score - a.score)[0], 'Your comfort')
  for (const x of rest()) { if (chosen.length >= limit) break; take(x, x.entry ? 'From your pool' : 'Meta option') }

  return chosen.map(({ cand: x, label }) => {
    const reasons = []
    if (x.entry?.tag === 'main') reasons.push(`Your main (${x.entry.comfort}/5)`)
    else if (x.entry && x.entry.tag !== 'avoid') reasons.push(`In your pool (${x.entry.comfort}/5)`)
    if (x.row.tier <= 1) reasons.push(`${x.row.tier === 0 ? 'S+' : 'S'} tier, ${pct(x.row.wr)} win rate`)
    else if (x.row.wr >= 51) reasons.push(`Strong ${pct(x.row.wr)} win rate`)
    if (label === 'Safest blind' && x.c.traits.blind >= 80) reasons.push('Safe to pick before their laner shows')
    reasons.push(...x.ally.reasons, ...x.enemy.reasons)
    const risk = x.entry?.tag === 'avoid'
      ? 'On your Avoid list. Shown only because it is very strong this patch.'
      : x.enemy.risks[0] || x.ally.warn || (x.c.traits.blind < 62 && !laneOpponent && !normal ? 'Easy to counter-pick. Better picked late.' : null)
    return {
      id: x.c.id, label, score: x.score, row: x.row,
      parts: { meta: x.meta, comfort: poolFor.size ? x.comfort : null, team: x.ally.score, enemy: x.enemy.score, blind: x.blind },
      reasons: [...new Set(reasons)].slice(0, 4), risk,
    }
  })
}

// ---- ban suggestions -----------------------------------------------------------
export function recommendBans({ draft, side, role, rank, stats, pool = [], weights = DEFAULT_WEIGHTS, limit = 6 }) {
  if (!stats) return []
  const enemySide = side === 'blue' ? 'red' : 'blue'
  const mine = teamProfile(draft[side].picks)
  const theirs = teamProfile(draft[enemySide].picks)
  const enemyLanes = new Set(Object.values(assignLanes(draft[enemySide].picks, stats, rank)))
  const taken = takenIds(draft)
  const w = weights.ban
  const total = w.strength + w.popularity + w.threat || 1
  const myPool = new Set(pool.filter((p) => p.lane === role && p.tag !== 'avoid' && (p.tag === 'main' || p.comfort >= 4)).map((p) => p.id))
  const myLanes = assignLanes(draft[side].picks, stats, rank)

  const out = []
  const ids = new Set(stats.rows.filter((r) => r.rank === rank).map((r) => r.id))
  for (const id of ids) {
    const c = CHAMP[id]
    if (!c || taken.has(id) || myPool.has(id)) continue // never suggest banning your own main / comfort pick
    const lanes = stats.lanesOf(rank, id).filter((r) => r.pr >= 1)
    if (!lanes.length) continue
    const main = lanes[0]
    const strength = Math.max(...lanes.map(metaScore))
    const popularity = clamp(((main.pr + main.br) / 40) * 100)
    const reasons = []
    let threat = 50
    const openLanes = lanes.filter((r) => !enemyLanes.has(r.lane))
    if (theirs.n > 0 && !openLanes.length) { threat -= 35; reasons.push(`Enemy has already filled ${main.lane}`) }
    else if (lanes.some((r) => r.lane === role && !enemyLanes.has(role))) { threat += 10; reasons.push(`Would be your ${role} opponent`) }
    const t = c.traits
    if (mine.n >= 2 && mine.peel === 0 && mine.frontline === 0 && t.dive >= 78) { threat += 16; reasons.push('Dives your unprotected backline') }
    if (mine.n >= 2 && (mine.ap === 0 || mine.ad === 0) && t.tank) { threat += 8; reasons.push('Tanky into your one-damage-type team') }
    if (theirs.n >= 2 && theirs.ap === 0 && t.ap && openLanes.length) { threat += 10; reasons.push('The magic damage their team still needs') }
    if (theirs.n >= 2 && theirs.ad === 0 && t.ad && openLanes.length) { threat += 10; reasons.push('The physical damage their team still needs') }
    if (theirs.engage >= 1 && t.dive >= 75 && (t.burst || t.sustained)) { threat += 6; reasons.push('Follows up their engage') }
    // Counters a champion you have already locked, in a lane it could still take.
    const victim = Object.entries(myLanes).find(([mid, l]) => counters(id, mid) && openLanes.some((r) => r.lane === l))
    if (victim) { threat += 14; reasons.unshift(`Counters your ${CHAMP[victim[0]].name}`) }
    // Combos with a champion the enemy has already locked.
    const combo = theirs.ids.find((eid) => synergyReason(id, eid))
    if (combo && openLanes.length) { threat += 8; reasons.push(`Combos with their ${CHAMP[combo].name}`) }
    const score = Math.round((w.strength * strength + w.popularity * popularity + w.threat * clamp(threat)) / total)
    if (main.tier <= 1) reasons.push(`${main.tier === 0 ? 'S+' : 'S'} tier ${main.lane}, ${pct(main.wr)} win rate`)
    if (main.br >= 15) reasons.push(`Banned in ${pct(main.br)} of games`)
    out.push({ id, score, row: main, reasons: reasons.slice(0, 3), parts: { strength, popularity, threat: clamp(threat) } })
  }
  out.sort((a, b) => b.score - a.score)
  return out.slice(0, limit)
}

// ---- OP this patch --------------------------------------------------------------
// The strongest champions in each lane right now (for normal games or a quick look).
export function opPicks({ rank, stats, draft, pool = [], perLane = 3 }) {
  if (!stats) return []
  const taken = draft ? takenIds(draft) : new Set()
  const inPool = new Set(pool.filter((p) => p.tag !== 'avoid').map((p) => `${p.id}|${p.lane}`))
  return LANES.map((lane) => ({
    lane,
    list: stats.slice(rank, lane)
      .filter((r) => CHAMP[r.id] && !taken.has(r.id) && r.pr >= 1)
      .map((r) => ({ id: r.id, row: r, score: metaScore(r), mine: inPool.has(`${r.id}|${lane}`) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, perLane),
  }))
}

// ---- draft advantage (WR-META style factor report) -------------------------------
// Not a win probability: a comparison of how complete and strong each draft is.
export const ADV_FACTORS = [
  ['strength', 'Meta strength', 56], ['roles', 'Role fit', 36], ['counters', 'Lane counters', 20],
  ['synergy', 'Synergy', 18], ['traits', 'Composition', 10],
]

function draftSide(draft, side, stats, rank) {
  const enemy = side === 'blue' ? 'red' : 'blue'
  const ids = draft[side].picks.filter(Boolean)
  if (!ids.length) return null
  const lanes = assignLanes(draft[side].picks, stats, rank)
  const foeLanes = assignLanes(draft[enemy].picks, stats, rank)
  const rowOf = (id) => stats.get(rank, lanes[id], id) ?? stats.get('0', lanes[id], id)
  const strength = ids.reduce((s, id) => s + metaScore(rowOf(id)), 0) / ids.length / 100
  const fit = (pr = 0) => (pr >= 3 ? 1 : pr >= 1 ? 0.75 : pr >= 0.3 ? 0.4 : 0.1)
  const roles = ids.reduce((s, id) => s + fit(rowOf(id)?.pr), 0) / ids.length
  let won = 0, lost = 0
  for (const id of ids) {
    const foes = LANE_FOES[lanes[id]] ?? [lanes[id]]
    for (const [fid, fl] of Object.entries(foeLanes)) {
      if (!foes.includes(fl)) continue
      if (counters(id, fid)) won += fl === lanes[id] ? 1 : 0.5
      if (counters(fid, id)) lost += fl === lanes[id] ? 1 : 0.5
    }
  }
  let pairs = 0
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => { if (synergyReason(a, b)) pairs++ }))
  const warns = compWarnings(teamProfile(ids), teamProfile(draft[enemy].picks))
  const parts = {
    strength,
    roles,
    counters: clamp(0.5 + 0.15 * (won - lost), 0, 1),
    synergy: Math.min(1, 0.35 + 0.3 * pairs),
    traits: clamp(1 - 0.3 * warns.filter((w) => w.level === 'risk').length - 0.1 * warns.filter((w) => w.level === 'note').length, 0, 1),
  }
  const points = Object.fromEntries(ADV_FACTORS.map(([k, , max]) => [k, Math.round(parts[k] * max)]))
  const total = Math.round((Object.values(points).reduce((a, b) => a + b, 0) / 140) * 100)
  return { points, total, n: ids.length }
}

export function draftAdvantage(draft, stats, rank) {
  if (!stats) return null
  const blue = draftSide(draft, 'blue', stats, rank)
  const red = draftSide(draft, 'red', stats, rank)
  if (!blue || !red) return null
  return { blue, red, diff: blue.total - red.total }
}

// ---- 1v1 duel sheet ------------------------------------------------------------
const TRAIT_ROWS = [['poke', 'Poke'], ['burst', 'Burst'], ['sustained', 'Sustained damage'], ['engage', 'Engage'], ['cc', 'Crowd control'], ['peel', 'Peel'], ['frontline', 'Tankiness']]

export function duel({ me, foe, lane, rank, stats }) {
  const A = CHAMP[me], B = CHAMP[foe]
  if (!A || !B) return null
  const rowA = stats?.get(rank, lane, me) ?? stats?.lanesOf(rank, me)[0]
  const rowB = stats?.get(rank, lane, foe) ?? stats?.lanesOf(rank, foe)[0]
  const metaA = metaScore(rowA), metaB = metaScore(rowB)
  const a = A.traits, b = B.traits
  const curveA = champCurve(a), curveB = champCurve(b)
  let verdict, tone
  if (counters(me, foe) && !counters(foe, me)) { verdict = 'Favoured'; tone = 'good' }
  else if (counters(foe, me) && !counters(me, foe)) { verdict = 'Hard matchup'; tone = 'bad' }
  else if (metaA - metaB >= 15) { verdict = 'Slightly favoured'; tone = 'good' }
  else if (metaB - metaA >= 15) { verdict = 'Slightly behind'; tone = 'bad' }
  else { verdict = 'Even / skill matchup'; tone = 'even' }

  const why = []
  if (counters(me, foe)) why.push(`${A.name} is a known counter to ${B.name}.`)
  if (counters(foe, me)) why.push(`${B.name} is a known counter to ${A.name}.`)
  if (rowA && rowB) why.push(`This patch: ${A.name} ${rowA.wr.toFixed(1)}% vs ${B.name} ${rowB.wr.toFixed(1)}% win rate in ${rowA.lane === rowB.lane ? rowA.lane : 'their lanes'}.`)

  const tips = []
  if (curveA.early > curveB.early) tips.push('You are stronger early: trade hard and look for a kill before your opponent’s first item.')
  else if (curveA.early < curveB.early) tips.push('They are stronger early: give up some farm, stay near your tower and wait for your spike.')
  if (curveA.late > curveB.late) tips.push('You out-scale them: a quiet lane is a win for you. Avoid risky fights before 15 minutes.')
  else if (curveA.late < curveB.late) tips.push('They out-scale you: use your lead early and help your team end before they come online.')
  if (b.poke && !a.poke) tips.push('They poke: stand behind minions and only go in when their main spell is on cooldown.')
  if (a.poke && !b.poke) tips.push('You out-range them: chip them down and push to deny their farm.')
  if (b.burst && b.dive >= 75) tips.push('They have a big all-in: keep your escape or defensive spell ready and respect level 5.')
  if (b.cc && a.dive >= 75 && !a.frontline) tips.push('Bait out their crowd control before you commit.')
  if (b.sustained && !a.sustained && a.burst) tips.push('Short trades favour you; long fights favour them.')
  if (!tips.length) tips.push('Even on paper: wave control and jungle help will decide this lane.')

  return {
    A, B, rowA, rowB, metaA, metaB, verdict, tone, why, tips: tips.slice(0, 4),
    curve: PHASES.map(([k, label]) => ({ k, label, a: curveA[k], b: curveB[k] })),
    traits: [['dmg', 'Damage type', a.dmg, b.dmg], ['dive', 'Dive threat', a.dive, b.dive], ['blind', 'Blind-pick safety', a.blind, b.blind],
      ...TRAIT_ROWS.map(([k, label]) => [k, label, !!a[k], !!b[k]])],
  }
}
