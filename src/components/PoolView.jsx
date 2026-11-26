// Champion pool (comfort + Main/Avoid per lane), scoring weights, backup.
import { useRef, useState } from 'react'
import { CHAMP, LANES } from '../lib/data.js'
import { DEFAULT_WEIGHTS } from '../lib/engine.js'
import { ChampIcon, LaneIcon } from './bits.jsx'
import Picker from './Picker.jsx'

const PICK_W = [
  ['meta', 'Meta strength', 'Tier, win rate and ban rate at your rank'],
  ['comfort', 'Your comfort', 'Comfort 1–5 from your pool, plus a bonus for mains'],
  ['team', 'Fits your team', 'Fills gaps: damage type, frontline, engage, crowd control'],
  ['enemy', 'Fits vs. their team', 'Answers their dive, tanks, poke or lack of engage'],
  ['blind', 'Blind-pick safety', 'How safe it is before their laner is known'],
]
const BAN_W = [
  ['strength', 'Strength', 'Tier and win rate at your rank'],
  ['popularity', 'Popularity', 'How often it is picked and banned'],
  ['threat', 'Threat to this draft', 'Open enemy lanes, your comp’s weak spots, your own pool'],
]

export default function PoolView({ settings, stats, pool, setPool, weights, setWeights, onRestore }) {
  const [lane, setLane] = useState(settings.role)
  const [adding, setAdding] = useState(false)
  const [msg, setMsg] = useState(null)
  const fileRef = useRef(null)

  const entries = pool.filter((p) => p.lane === lane && CHAMP[p.id])
    .sort((a, b) => (b.tag === 'main') - (a.tag === 'main') || (a.tag === 'avoid') - (b.tag === 'avoid') || b.comfort - a.comfort)
  const counts = Object.fromEntries(LANES.map((l) => [l, pool.filter((p) => p.lane === l).length]))

  const update = (id, patch) => setPool(pool.map((p) => (p.id === id && p.lane === lane ? { ...p, ...patch } : p)))
  const remove = (id) => setPool(pool.filter((p) => !(p.id === id && p.lane === lane)))
  const toggleAdd = (id) => {
    if (pool.some((p) => p.id === id && p.lane === lane)) remove(id)
    else setPool([...pool, { id, lane, comfort: 3, tag: null }])
  }

  const backup = () => JSON.stringify({ app: 'Banpick', version: 1, savedAt: new Date().toISOString(), settings, pool, weights }, null, 2)
  const exportFile = () => {
    const blob = new Blob([backup()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `Banpick backup ${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importText = (text) => {
    try {
      const d = JSON.parse(text)
      if (!Array.isArray(d.pool)) throw new Error('no pool')
      const cleaned = d.pool.filter((p) => CHAMP[p.id] && LANES.includes(p.lane))
        .map((p) => ({ id: p.id, lane: p.lane, comfort: Math.min(5, Math.max(1, +p.comfort || 3)), tag: p.tag === 'main' || p.tag === 'avoid' ? p.tag : null }))
      onRestore({ pool: cleaned, weights: d.weights, settings: d.settings })
      setMsg(`Restored ${cleaned.length} pool entries.`)
    } catch { setMsg('That file is not a Banpick backup.') }
  }

  return (
    <div className="poolview">
      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>My champion pool</h2>
            <p className="panel-sub">Rate how comfortable you are. Mains get priority, and Avoid hides a champion unless it is very strong this patch.</p>
          </div>
          <button className="btn" onClick={() => setAdding(true)}>Add champions</button>
        </header>
        <div className="seg lane-tabs">
          {LANES.map((l) => (
            <button key={l} className={`seg-btn ${lane === l ? 'on' : ''}`} onClick={() => setLane(l)}>
              <LaneIcon lane={l} size={17} /><span className="seg-label">{l}</span>{counts[l] > 0 && <span className="count">{counts[l]}</span>}
            </button>
          ))}
        </div>
        <div className="pool-list">
          {entries.map((p) => {
            const row = stats?.get(settings.rank, lane, p.id)
            return (
              <div className={`pool-item tag-${p.tag ?? 'none'}`} key={p.id}>
                <ChampIcon id={p.id} size={44} />
                <div className="pool-name">
                  <strong>{CHAMP[p.id].name}</strong>
                  <span className="muted">{row ? `WR ${row.wr.toFixed(1)}% · PR ${row.pr.toFixed(1)}%` : `Not played in ${lane} at this rank`}</span>
                </div>
                <div className="comfort" role="group" aria-label="Comfort">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} className={n <= p.comfort ? 'on' : ''} onClick={() => update(p.id, { comfort: n })} title={`Comfort ${n}/5`}>{n}</button>
                  ))}
                </div>
                <div className="seg tiny">
                  <button className={`seg-btn tag-main ${p.tag === 'main' ? 'on' : ''}`} onClick={() => update(p.id, { tag: p.tag === 'main' ? null : 'main' })}>Main</button>
                  <button className={`seg-btn tag-avoid ${p.tag === 'avoid' ? 'on' : ''}`} onClick={() => update(p.id, { tag: p.tag === 'avoid' ? null : 'avoid' })}>Avoid</button>
                </div>
                <button className="icon-btn" onClick={() => remove(p.id)} aria-label={`Remove ${CHAMP[p.id].name}`}>✕</button>
              </div>
            )
          })}
          {!entries.length && <p className="empty-note">No {lane} champions in your pool yet.</p>}
        </div>
      </section>

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>Scoring weights</h2>
            <p className="panel-sub">How much each factor counts. Values are relative and do not need to add up to 100.</p>
          </div>
          <button className="btn ghost" onClick={() => setWeights(DEFAULT_WEIGHTS)}>Reset</button>
        </header>
        <div className="weights">
          <WeightGroup title="Picks" rows={PICK_W} values={weights.pick} onChange={(k, v) => setWeights({ ...weights, pick: { ...weights.pick, [k]: v } })} />
          <WeightGroup title="Bans" rows={BAN_W} values={weights.ban} onChange={(k, v) => setWeights({ ...weights, ban: { ...weights.ban, [k]: v } })} />
        </div>
      </section>

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>Backup</h2>
            <p className="panel-sub">Your pool and settings are saved on this device. Export a file to move them to another device.</p>
          </div>
        </header>
        <div className="backup-actions">
          <button className="btn" onClick={exportFile}>Export file</button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>Import file</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) importText(await f.text()); e.target.value = '' }} />
          {msg && <span className="muted">{msg}</span>}
        </div>
      </section>

      {adding && (
        <Picker
          title={`Add ${lane} champions`}
          rank={settings.rank}
          stats={stats}
          initialLane={lane}
          keepOpen
          selected={new Set(pool.filter((p) => p.lane === lane).map((p) => p.id))}
          onPick={toggleAdd}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  )
}

function WeightGroup({ title, rows, values, onChange }) {
  const total = rows.reduce((s, [k]) => s + (values[k] ?? 0), 0) || 1
  return (
    <div className="weight-group">
      <h3>{title}</h3>
      {rows.map(([k, label, hint]) => (
        <label className="weight" key={k}>
          <span className="weight-top"><span>{label}</span><span className="muted">{Math.round(((values[k] ?? 0) / total) * 100)}%</span></span>
          <input type="range" min="0" max="100" value={values[k] ?? 0} onChange={(e) => onChange(k, +e.target.value)} />
          <span className="weight-hint">{hint}</span>
        </label>
      ))}
    </div>
  )
}
