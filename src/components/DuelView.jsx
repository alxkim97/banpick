// 1v1 duel sheet: your champion vs your lane opponent — verdict, numbers, power curve, tips.
import { useMemo, useState } from 'react'
import { CHAMP, LANES, RANKS, patchOf, rankLabel } from '../lib/data.js'
import { assignLanes, duel } from '../lib/engine.js'
import { ChampIcon, LaneIcon, PatchBadge, TierBadge } from './bits.jsx'
import Picker from './Picker.jsx'

export default function DuelView({ settings, setSettings, stats, draft }) {
  const { rank, side } = settings
  // Start from the current draft: your pick and theirs in your lane, if both are there.
  const guess = useMemo(() => {
    const enemy = side === 'blue' ? 'red' : 'blue'
    const mine = assignLanes(draft[side].picks, stats, rank)
    const theirs = assignLanes(draft[enemy].picks, stats, rank)
    const me = Object.keys(mine).find((id) => mine[id] === settings.role) ?? null
    const foe = Object.keys(theirs).find((id) => theirs[id] === settings.role) ?? null
    return { me, foe }
  }, [draft, side, stats, rank, settings.role])
  const [me, setMe] = useState(guess.me)
  const [foe, setFoe] = useState(guess.foe)
  const [lane, setLane] = useState(settings.role)
  const [picking, setPicking] = useState(null) // 'me' | 'foe'

  const d = useMemo(() => (me && foe ? duel({ me, foe, lane, rank, stats }) : null), [me, foe, lane, rank, stats])

  return (
    <div className="duel">
      <section className="draft-controls">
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
              <button key={l} className={`seg-btn ${lane === l ? 'on' : ''}`} onClick={() => setLane(l)} title={l}>
                <LaneIcon lane={l} size={17} /><span className="seg-label">{l}</span>
              </button>
            ))}
          </div>
        </div>
        <button className="btn small ghost" onClick={() => { setMe(foe); setFoe(me) }} disabled={!me && !foe}>Swap sides</button>
      </section>

      <section className="duel-board">
        <DuelCard who="You" id={me} side="blue" row={d?.rowA} onPick={() => setPicking('me')} />
        <div className={`duel-verdict ${d ? `tone-${d.tone}` : ''}`}>
          <span className="duel-vs">VS</span>
          {d ? <>
            <span className="duel-verdict-text">{d.verdict}</span>
            <span className="duel-sub">{lane} · {rankLabel(rank)}</span>
          </> : <span className="duel-sub">Pick both champions</span>}
        </div>
        <DuelCard who="Opponent" id={foe} side="red" row={d?.rowB} onPick={() => setPicking('foe')} />
      </section>

      {d && (
        <section className="duel-grid">
          <div className="panel">
            <header className="panel-head"><div><h2>Game plan</h2><p className="panel-sub">How to play this lane</p></div></header>
            <div className="panel-body">
              <ul className="duel-tips">{d.tips.map((t) => <li key={t}>{t}</li>)}</ul>
              <ul className="duel-why">{d.why.map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="duel-note">Counters are Banpick’s own hand-written list; win rates are Tencent’s China-server stats for each champion overall, not head-to-head.</p>
            </div>
          </div>

          <div className="panel">
            <header className="panel-head"><div><h2>Power curve</h2><p className="panel-sub">Who is stronger when</p></div></header>
            <div className="panel-body">
              {d.curve.map((c) => (
                <div className="duel-curve-row" key={c.k}>
                  <span className="duel-curve-label">{c.label}</span>
                  <div className="duel-curve-bars">
                    <span className="curve-bar side-blue" style={{ width: `${(c.a / 2) * 100}%` }} />
                    <span className="curve-bar side-red" style={{ width: `${(c.b / 2) * 100}%` }} />
                  </div>
                  <span className={`duel-edge ${c.a > c.b ? 'good' : c.a < c.b ? 'bad' : ''}`}>{c.a > c.b ? 'You' : c.a < c.b ? 'Them' : 'Even'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <header className="panel-head"><div><h2>Side by side</h2><p className="panel-sub">{d.A.name} vs {d.B.name}</p></div></header>
            <div className="panel-body">
              <table className="duel-table">
                <tbody>
                  <tr><td>{d.rowA ? `${d.rowA.wr.toFixed(1)}%` : '—'}</td><th>Win rate</th><td>{d.rowB ? `${d.rowB.wr.toFixed(1)}%` : '—'}</td></tr>
                  <tr><td>{d.rowA ? <TierBadge tier={d.rowA.tier} /> : '—'}</td><th>Tier</th><td>{d.rowB ? <TierBadge tier={d.rowB.tier} /> : '—'}</td></tr>
                  {d.traits.map(([k, label, a, b]) => (
                    <tr key={k}>
                      <td className={cmp(k, a, b)}>{show(a)}</td>
                      <th>{label}</th>
                      <td className={cmp(k, b, a)}>{show(b)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {picking && (
        <Picker
          title={picking === 'me' ? 'Your champion' : 'Lane opponent'}
          accent={picking === 'me' ? 'blue' : 'red'}
          rank={rank}
          stats={stats}
          locked={Object.fromEntries([[picking === 'me' ? foe : me, 'Other side']].filter(([k]) => k))}
          current={picking === 'me' ? me : foe}
          initialLane={lane}
          onPick={(id) => (picking === 'me' ? setMe(id) : setFoe(id))}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  )
}

const show = (v) => (typeof v === 'boolean' ? (v ? '✓' : '—') : v)
const cmp = (k, a, b) => {
  if (k === 'dmg') return ''
  if (typeof a === 'number') return a - b >= 10 ? 'good' : ''
  return a && !b ? 'good' : ''
}

function DuelCard({ who, id, side, row, onPick }) {
  const c = id ? CHAMP[id] : null
  const [broken, setBroken] = useState(false)
  const p = id ? patchOf(id) : null
  return (
    <button className={`duel-card side-${side} ${c ? 'filled' : ''}`} onClick={onPick}>
      {c && !broken && <img className="pick-art" src={c.art} alt="" draggable="false" onError={() => setBroken(true)} />}
      {c && broken && <ChampIcon id={id} size={'60%'} className="pick-fallback" />}
      <span className="duel-who">{who}</span>
      {c ? (
        <span className="duel-name">{c.name}{p && <PatchBadge p={p} />}{row && <small>{row.lane}</small>}</span>
      ) : <span className="pick-empty">+ Choose</span>}
    </button>
  )
}
