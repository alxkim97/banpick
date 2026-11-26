// Live statistics table: rank + lane filters, search, sortable columns.
import { useMemo, useState } from 'react'
import { CHAMP, LANES, RANKS, matchesSearch } from '../lib/data.js'
import { ChampIcon, LaneIcon, TierBadge } from './bits.jsx'

const COLS = [
  { key: 'tier', label: 'Tier', dir: 1 },
  { key: 'wr', label: 'Win', dir: -1 },
  { key: 'pr', label: 'Pick', dir: -1 },
  { key: 'br', label: 'Ban', dir: -1 },
]

export default function TierList({ settings, setSettings, stats, pool, onAddToPool }) {
  const [lane, setLane] = useState(settings.role)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ key: 'tier', dir: 1 })
  const rank = settings.rank
  const inPool = useMemo(() => new Set(pool.filter((p) => p.lane === lane).map((p) => p.id)), [pool, lane])

  const rows = useMemo(() => {
    if (!stats) return []
    return stats.slice(rank, lane)
      .filter((r) => CHAMP[r.id] && matchesSearch(CHAMP[r.id], q))
      .sort((a, b) => (a[sort.key] - b[sort.key]) * sort.dir || b.wr - a.wr)
  }, [stats, rank, lane, q, sort])

  const leaders = useMemo(() => {
    const all = stats ? stats.slice(rank, lane) : []
    const top = (k) => all.reduce((m, r) => (!m || r[k] > m[k] ? r : m), null)
    return [['Highest win rate', top('wr'), 'wr'], ['Most picked', top('pr'), 'pr'], ['Most banned', top('br'), 'br']]
  }, [stats, rank, lane])

  return (
    <div className="tierlist">
      <section className="tier-tools">
        <label className="ctl">
          <span>Rank</span>
          <select value={rank} onChange={(e) => setSettings((s) => ({ ...s, rank: e.target.value }))}>
            {RANKS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
        <div className="ctl">
          <span>Lane</span>
          <div className="seg">
            {LANES.map((l) => (
              <button key={l} className={`seg-btn ${lane === l ? 'on' : ''}`} onClick={() => setLane(l)}>
                <LaneIcon lane={l} size={17} /><span className="seg-label">{l}</span>
              </button>
            ))}
          </div>
        </div>
        <input className="search" placeholder="Search champion…" value={q} onChange={(e) => setQ(e.target.value)} />
      </section>

      <section className="leaders">
        {leaders.map(([label, r, k]) => r && (
          <div className="leader" key={label}>
            <ChampIcon id={r.id} size={48} />
            <div>
              <div className="leader-label">{label}</div>
              <div className="leader-name">{CHAMP[r.id].name}</div>
              <div className="leader-val">{r[k].toFixed(1)}%</div>
            </div>
          </div>
        ))}
      </section>

      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Champion</th>
              {COLS.map((c) => (
                <th key={c.key} className={`num sortable ${sort.key === c.key ? 'sorted' : ''}`}
                  onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : c.dir }))}>
                  {c.label}{sort.key === c.key ? (sort.dir === c.dir ? ' ▾' : ' ▴') : ''}
                </th>
              ))}
              <th className="num">Pool</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className="num muted">{i + 1}</td>
                <td><span className="cell-champ"><ChampIcon id={r.id} size={32} />{CHAMP[r.id].name}</span></td>
                <td className="num"><TierBadge tier={r.tier} /></td>
                <td className={`num ${r.wr >= 52 ? 'good' : r.wr < 48 ? 'bad' : ''}`}>{r.wr.toFixed(2)}%</td>
                <td className="num">{r.pr.toFixed(2)}%</td>
                <td className="num">{r.br.toFixed(2)}%</td>
                <td className="num">
                  {inPool.has(r.id)
                    ? <span className="muted">✓</span>
                    : <button className="btn small ghost" onClick={() => onAddToPool(r.id, lane)}>Add</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty-note">No champions match.</p>}
      </div>
    </div>
  )
}
