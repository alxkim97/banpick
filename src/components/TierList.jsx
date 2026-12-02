// Live statistics table: rank + lane filters, search, sortable columns,
// plus trends (from snapshots saved on this device), patch badges and the rank-bracket gap.
import { useMemo, useState } from 'react'
import { CHAMP, LANES, PATCH, RANKS, matchesSearch, patchOf, rankLabel } from '../lib/data.js'
import { formatStatDate } from '../lib/data.js'
import { movers, rankGap, reliability, trends } from '../lib/history.js'
import { ChampIcon, LaneIcon, PatchBadge, TierBadge, Trend } from './bits.jsx'

const COLS = [
  { key: 'tier', label: 'Tier', dir: 1 },
  { key: 'wr', label: 'Win', dir: -1 },
  { key: 'pr', label: 'Pick', dir: -1 },
  { key: 'br', label: 'Ban', dir: -1 },
  { key: 'dwr', label: 'Trend', dir: -1 },
]
const PERIODS = [[7, '7 days'], [30, '30 days']]

export default function TierList({ settings, setSettings, stats, pool, onAddToPool, history = [] }) {
  const [lane, setLane] = useState(settings.role)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ key: 'tier', dir: 1 })
  const [days, setDays] = useState(7)
  const rank = settings.rank
  const inPool = useMemo(() => new Set(pool.filter((p) => p.lane === lane).map((p) => p.id)), [pool, lane])

  const trend = useMemo(() => trends(history, stats, rank, lane, days), [history, stats, rank, lane, days])
  const steady = useMemo(() => reliability(history, stats, rank, lane, days), [history, stats, rank, lane, days])
  const move = useMemo(() => (stats ? movers(history, stats, rank, lane, days) : { up: [], down: [] }), [history, stats, rank, lane, days])
  const gap = useMemo(() => rankGap(stats, lane, '1', '3'), [stats, lane])
  const sinceText = move.since ? `since ${formatStatDate(move.since)}` : null

  const rows = useMemo(() => {
    if (!stats) return []
    return stats.slice(rank, lane)
      .filter((r) => CHAMP[r.id] && matchesSearch(CHAMP[r.id], q))
      .map((r) => ({ ...r, dwr: trend.get(r.id)?.dwr ?? 0 }))
      .sort((a, b) => (a[sort.key] - b[sort.key]) * sort.dir || b.wr - a.wr)
  }, [stats, rank, lane, q, sort, trend])

  const leaders = useMemo(() => {
    const all = stats ? stats.slice(rank, lane) : []
    const top = (k) => all.reduce((m, r) => (!m || r[k] > m[k] ? r : m), null)
    return [['Highest win rate', top('wr'), 'wr'], ['Most picked', top('pr'), 'pr'], ['Most banned', top('br'), 'br']]
  }, [stats, rank, lane])

  const patched = Object.keys(PATCH.champions ?? {}).length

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
        <div className="ctl">
          <span>Trend over</span>
          <div className="seg">
            {PERIODS.map(([d, label]) => (
              <button key={d} className={`seg-btn ${days === d ? 'on' : ''}`} onClick={() => setDays(d)}>{label}</button>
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

      <section className="tier-panels">
        <div className="panel">
          <header className="panel-head"><div><h2>Risers &amp; fallers</h2><p className="panel-sub">{lane} win rate {sinceText ?? `over ${days} days`}</p></div></header>
          <div className="panel-body">
            {move.up.length || move.down.length ? (
              <div className="movers">
                <MoverList title="Rising" list={move.up} />
                <MoverList title="Falling" list={move.down} />
              </div>
            ) : (
              <p className="empty-note">Builds up as you use Banpick: it saves one snapshot of the stats per day on this device. Come back tomorrow for the first trend.</p>
            )}
          </div>
        </div>
        <div className="panel">
          <header className="panel-head"><div><h2>Rank gap</h2><p className="panel-sub">{lane}: {rankLabel('3')} vs {rankLabel('1')} win rate</p></div></header>
          <div className="panel-body">
            <div className="movers">
              <GapList title="Better at high rank" list={gap.better} />
              <GapList title="Falls off at high rank" list={gap.worse} />
            </div>
          </div>
        </div>
      </section>

      {patched > 0 && <p className="patch-note">Patch {PATCH.to}: {patched} champions changed (from Tencent’s numbers). Hover a badge to see what changed.</p>}

      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Champion</th>
              {COLS.map((c) => (
                <th key={c.key} className={`num sortable ${sort.key === c.key ? 'sorted' : ''}`}
                  onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : c.dir }))}
                  title={c.key === 'dwr' ? `Win-rate change over ${days} days (snapshots saved on this device)` : undefined}>
                  {c.label}{sort.key === c.key ? (sort.dir === c.dir ? ' ▾' : ' ▴') : ''}
                </th>
              ))}
              <th className="num">Pool</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const s = steady.get(r.id)
              return (
                <tr key={r.id}>
                  <td className="num muted">{i + 1}</td>
                  <td>
                    <span className="cell-champ">
                      <ChampIcon id={r.id} size={32} />{CHAMP[r.id].name}
                      <PatchBadge p={patchOf(r.id)} />
                      {s?.steady && <span className="steady" title={`Played and strong on ${Math.round(s.presence * 100)}% of the last ${s.days} days`}>Steady</span>}
                    </span>
                  </td>
                  <td className="num"><TierBadge tier={r.tier} /></td>
                  <td className={`num ${r.wr >= 52 ? 'good' : r.wr < 48 ? 'bad' : ''}`}>{r.wr.toFixed(2)}%</td>
                  <td className="num">{r.pr.toFixed(2)}%</td>
                  <td className="num">{r.br.toFixed(2)}%</td>
                  <td className="num"><Trend t={trend.get(r.id)} /></td>
                  <td className="num">
                    {inPool.has(r.id)
                      ? <span className="muted">✓</span>
                      : <button className="btn small ghost" onClick={() => onAddToPool(r.id, lane)}>Add</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.length && <p className="empty-note">No champions match.</p>}
      </div>
    </div>
  )
}

function MoverList({ title, list }) {
  return (
    <div className="mover-col">
      <h3>{title}</h3>
      {list.length ? list.map((x) => (
        <div className="mover" key={x.id}>
          <ChampIcon id={x.id} size={28} />
          <span className="mover-name">{CHAMP[x.id].name}</span>
          <span className="mover-wr">{x.row.wr.toFixed(1)}%</span>
          <Trend t={x} />
        </div>
      )) : <p className="empty-note">None yet.</p>}
    </div>
  )
}

function GapList({ title, list }) {
  return (
    <div className="mover-col">
      <h3>{title}</h3>
      {list.length ? list.map((x) => (
        <div className="mover" key={x.id} title={`${rankLabel('1')} ${x.lo.wr.toFixed(1)}% → ${rankLabel('3')} ${x.hi.wr.toFixed(1)}%`}>
          <ChampIcon id={x.id} size={28} />
          <span className="mover-name">{CHAMP[x.id].name}</span>
          <span className="mover-wr">{x.hi.wr.toFixed(1)}%</span>
          <span className={`trend ${x.diff > 0 ? 'up' : 'down'}`}>{x.diff > 0 ? '+' : '−'}{Math.abs(x.diff).toFixed(1)}</span>
        </div>
      )) : <p className="empty-note">No big gaps.</p>}
    </div>
  )
}
