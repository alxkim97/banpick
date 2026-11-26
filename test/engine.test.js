import { test } from 'node:test'
import assert from 'node:assert/strict'
import snapshot from '../src/data/stats-snapshot.json' with { type: 'json' }
import { CHAMPIONS, CHAMP, normalizeStats } from '../src/lib/data.js'
import { TRAITS } from '../src/data/traits.js'
import { assignLanes, recommendBans, recommendPicks, teamProfile, compWarnings } from '../src/lib/engine.js'
import { emptyDraft, nextStep, setSlot, MODES } from '../src/lib/draft.js'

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

test('draft orders cover all 20 slots once', () => {
  for (const m of Object.values(MODES)) {
    const keys = new Set(m.order.map((s) => `${s.side}${s.kind}${s.i}`))
    assert.equal(keys.size, 20)
  }
  let d = emptyDraft()
  assert.deepEqual(nextStep(d, 'tournament'), { side: 'blue', kind: 'bans', i: 0, step: 1, of: 20 })
  d = setSlot(d, { side: 'blue', kind: 'bans', i: 0 }, 'ahri')
  assert.equal(nextStep(d, 'tournament').side, 'red')
})
