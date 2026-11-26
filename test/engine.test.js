import { test } from 'node:test'
import assert from 'node:assert/strict'
import snapshot from '../src/data/stats-snapshot.json' with { type: 'json' }
import { CHAMPIONS, CHAMP, GUESSED, normalizeStats, counters, synergyReason } from '../src/lib/data.js'
import { TRAITS, guessTraitCode, parseTraits } from '../src/data/traits.js'
import { COUNTERS, SYNERGY } from '../src/data/matchups.js'
import { assignLanes, recommendBans, recommendPicks, teamProfile, compWarnings, teamIdentity, powerCurve, opPicks } from '../src/lib/engine.js'
import { emptyDraft, nextStep, setSlot, swapPicks, MODES } from '../src/lib/draft.js'

const stats = normalizeStats(snapshot)

test('every champion has hand-written traits', () => {
  const missing = CHAMPIONS.filter((c) => !TRAITS[c.key]).map((c) => c.key)
  assert.deepEqual(missing, [])
})

test('Tencent positions map to the right lanes', () => {
  // Spot checks: champions that only make sense in one lane.
  const top = (id) => stats.lanesOf('1', id)[0]?.lane
  assert.equal(top('jinx'), 'Dragon')
  assert.equal(top('leesin'), 'Jungle')
  assert.equal(top('thresh'), 'Support')
  assert.equal(top('syndra'), 'Mid')
  assert.equal(top('darius'), 'Baron')
})

test('lane assignment gives each champion a distinct lane', () => {
  const lanes = assignLanes(['thresh', 'jinx', 'leesin', 'ahri', 'darius'], stats, '1')
  assert.deepEqual(lanes, { thresh: 'Support', jinx: 'Dragon', leesin: 'Jungle', ahri: 'Mid', darius: 'Baron' })
})

test('pick suggestions are for the requested lane and skip taken champions', () => {
  let d = emptyDraft()
  d = setSlot(d, { side: 'red', kind: 'bans', i: 0 }, 'ahri')
  const picks = recommendPicks({ draft: d, side: 'blue', role: 'Mid', rank: '1', stats })
  assert.ok(picks.length >= 3)
  assert.ok(picks.every((p) => p.row.lane === 'Mid'))
  assert.ok(!picks.some((p) => p.id === 'ahri'))
  assert.equal(picks[0].label, 'Best pick')
})

test('all-AD team gets AP suggested and warned', () => {
  let d = emptyDraft()
  for (const [i, id] of ['darius', 'leesin', 'jinx'].entries()) d = setSlot(d, { side: 'blue', kind: 'picks', i }, id)
  const w = compWarnings(teamProfile(d.blue.picks), teamProfile([]))
  assert.ok(w.some((x) => x.text.startsWith('All physical')))
  const picks = recommendPicks({ draft: d, side: 'blue', role: 'Mid', rank: '1', stats })
  assert.ok(CHAMP[picks[0].id].traits.ap, `expected an AP mid first, got ${picks[0].id}`)
})

test('bans skip lanes the enemy already filled and your own pool', () => {
  let d = emptyDraft()
  const enemy = ['thresh', 'jinx', 'leesin', 'ahri', 'darius']
  enemy.forEach((id, i) => { d = setSlot(d, { side: 'red', kind: 'picks', i }, id) })
  // With every lane filled, nothing should rank above a champion that could still be picked.
  const bans = recommendBans({ draft: d, side: 'blue', role: 'Mid', rank: '1', stats })
  assert.ok(bans.length > 0)
  assert.ok(bans.every((b) => b.reasons.some((r) => r.startsWith('Enemy has already filled'))))

  const before = recommendBans({ draft: emptyDraft(), side: 'blue', role: 'Mid', rank: '1', stats, limit: 60 })
  const id = before.find((b) => b.row.lane === 'Mid').id
  const withPool = recommendBans({ draft: emptyDraft(), side: 'blue', role: 'Mid', rank: '1', stats, limit: 60, pool: [{ id, lane: 'Mid', comfort: 5, tag: 'main' }] })
  assert.ok(!withPool.some((b) => b.id === id), 'own main is never a ban suggestion')
})

test('draft orders cover every slot once', () => {
  for (const m of Object.values(MODES)) {
    const keys = new Set(m.order.map((s) => `${s.side}${s.kind}${s.i}`))
    assert.equal(keys.size, m.order.length)
    assert.equal(keys.size, m.noBans ? 10 : 20)
  }
  let d = emptyDraft()
  assert.deepEqual(nextStep(d, 'tournament'), { side: 'blue', kind: 'bans', i: 0, step: 1, of: 20 })
  d = setSlot(d, { side: 'blue', kind: 'bans', i: 0 }, 'ahri')
  assert.equal(nextStep(d, 'tournament').side, 'red')
})

const pick = (d, side, ids) => { ids.forEach((id, i) => { d = setSlot(d, { side, kind: 'picks', i }, id) }); return d }
const keys = new Set(CHAMPIONS.map((c) => c.key))

test('matchup tables only name real champions', () => {
  const bad = []
  for (const [k, v] of Object.entries(COUNTERS)) for (const n of [k, ...v.split(' ')]) if (!keys.has(n)) bad.push(n)
  for (const [k, v] of SYNERGY) for (const n of [k, ...v.split(' ')]) if (!keys.has(n)) bad.push(n)
  assert.deepEqual([...new Set(bad)], [])
  assert.ok(counters('malphite', 'yasuo'))
  assert.ok(synergyReason('malphite', 'yasuo') && synergyReason('yasuo', 'malphite'))
})

test('normal mode: only picks, your side first, meta-heavy suggestions', () => {
  const d = emptyDraft()
  assert.deepEqual(nextStep(d, 'normal', 'red'), { side: 'red', kind: 'picks', i: 0, step: 1, of: 10 })
  const picks = recommendPicks({ draft: d, side: 'blue', role: 'Mid', rank: '1', stats, normal: true })
  assert.ok(picks.some((p) => p.label === 'OP this patch'))
  const op = opPicks({ rank: '1', stats, draft: d })
  assert.equal(op.length, 5)
  assert.ok(op.every((l) => l.list.length === 3 && l.list[0].score >= l.list[2].score))
})

test('lane counters move a pick up or down', () => {
  const d = pick(emptyDraft(), 'red', ['yasuo'])
  const picks = recommendPicks({ draft: d, side: 'blue', role: 'Mid', rank: '1', stats, limit: 60 })
  const yasuoLane = assignLanes(['yasuo'], stats, '1').yasuo
  assert.equal(yasuoLane, 'Mid', 'test assumes Yasuo is a mid laner at Diamond+')
  const counter = picks.find((p) => counters(p.id, 'yasuo'))
  assert.ok(counter, 'some Yasuo counter is suggested for mid')
  assert.ok(counter.reasons.includes('Counters their Yasuo'))
  // Yasuo counters rank above the same champions with no enemy known.
  const blind = recommendPicks({ draft: emptyDraft(), side: 'blue', role: 'Mid', rank: '1', stats, limit: 60 })
  assert.ok(counter.parts.enemy > (blind.find((p) => p.id === counter.id)?.parts.enemy ?? 50))
})

test('duo synergy shows as a reason', () => {
  const d = pick(emptyDraft(), 'blue', ['yasuo'])
  const picks = recommendPicks({ draft: d, side: 'blue', role: 'Support', rank: '1', stats, limit: 60 })
  const rakan = picks.find((p) => p.id === 'rakan' || p.id === 'alistar' || p.id === 'nautilus')
  assert.ok(rakan, 'a knock-up support should be suggested')
  assert.ok(rakan.reasons.some((r) => r.startsWith('Combo with Yasuo')))
})

test('comp identity and power curve', () => {
  assert.equal(teamIdentity(teamProfile(['ziggs', 'varus', 'jayce', 'karma'])).key, 'poke')
  assert.equal(teamIdentity(teamProfile(['jinx'])), null)
  const curve = powerCurve(teamProfile(['jinx', 'kayle', 'kassadin']), teamProfile(['draven', 'renekton', 'leesin']))
  assert.ok(curve.diff.late > 0 && curve.diff.early < 0)
  assert.match(curve.tip, /out-scale them/)
})

test('swapping picks trades two champions on one team', () => {
  const d = swapPicks(pick(emptyDraft(), 'blue', ['jinx', 'thresh']), 'blue', 0, 1)
  assert.deepEqual(d.blue.picks.slice(0, 2), ['thresh', 'jinx'])
})

test('champions without traits get a class-based guess', () => {
  assert.equal(GUESSED.length, 0)
  const t = parseTraits(guessTraitCode(['Assassin']))
  assert.ok(t.burst && t.dive >= 80)
  assert.ok(parseTraits(guessTraitCode(['Tank', 'Support'])).frontline)
  const unknown = normalizeStats({ result: 0, data: { 1: { 1: [{ hero_id: 99999, win_rate_percent: '50' }] } } }).unknown
  assert.deepEqual(unknown, ['99999'])
})
