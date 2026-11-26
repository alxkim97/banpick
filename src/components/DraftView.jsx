// The draft screen: broadcast-style board, suggestions, team comparison.
import { useEffect, useMemo, useState } from 'react'
import { CHAMP, LANES, RANKS, rankLabel } from '../lib/data.js'
import { MODES, emptyDraft, filledCount, nextStep, sameSlot, setSlot, slotLabel, slotValue, swapPicks } from '../lib/draft.js'
import { PHASES, assignLanes, compWarnings, opPicks, powerCurve, recommendBans, recommendPicks, teamIdentity, teamProfile } from '../lib/engine.js'
import { ChampIcon, LaneIcon, Score, TierBadge } from './bits.jsx'
import Picker from './Picker.jsx'

const SIDE_NAME = { blue: 'Blue side', red: 'Red side' }

export default function DraftView({ settings, setSettings, draft, setDraft, stats, pool, weights }) {
  const { side, role, rank, mode, timer = false } = settings
  const M = MODES[mode] ?? MODES.ranked
  const [history, setHistory] = useState([])
  const [future, setFuture] = useState([]) // redo stack
  const [picking, setPicking] = useState(null) // slot being edited in the picker
  const [pickRole, setPickRole] = useState(null) // pick-suggestion lane override
  const [dragFrom, setDragFrom] = useState(null) // { side, i } of a pick card being dragged
  const step = nextStep(draft, mode, side)
  const enemy = side === 'blue' ? 'red' : 'blue'

  const lanes = useMemo(() => ({
    blue: assignLanes(draft.blue.picks, stats, rank),
    red: assignLanes(draft.red.picks, stats, rank),
  }), [draft, stats, rank])

  const locked = useMemo(() => {
    const m = {}
    for (const s of ['blue', 'red']) {
      draft[s].bans.forEach((id) => id && (m[id] = 'Banned'))
      draft[s].picks.forEach((id) => id && (m[id] = s === 'blue' ? 'Blue picked' : 'Red picked'))
    }
    return m
  }, [draft])

  const change = (next) => {
    setHistory((h) => [...h.slice(-40), draft])
    setFuture([])
    setDraft(next)
  }
  const commit = (slot, id) => change(setSlot(draft, slot, id))
  const undo = () => {
    if (!history.length) return
    setFuture((f) => [draft, ...f])
    setDraft(history[history.length - 1])
    setHistory((h) => h.slice(0, -1))
  }
  const redo = () => {
    if (!future.length) return
    setHistory((h) => [...h, draft])
    setDraft(future[0])
    setFuture((f) => f.slice(1))
  }
  const reset = () => change(emptyDraft())
  const swapCards = (s, i, j) => { if (i !== j) change(swapPicks(draft, s, i, j)) }

  // Ctrl+Z undo, Ctrl+Y / Ctrl+Shift+Z redo (not while typing in a field or with the picker open).
  useEffect(() => {
    const onKey = (e) => {
      if (picking || !(e.ctrlKey || e.metaKey) || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const swap = () => setSettings((s) => ({ ...s, side: s.side === 'blue' ? 'red' : 'blue' }))

  const suggestRole = pickRole ?? role
  const ctx = { draft, side, role: suggestRole, rank, stats, pool, weights, normal: !!M.blind }
  const bans = useMemo(() => (M.noBans ? [] : recommendBans({ ...ctx, role })), [draft, side, role, rank, stats, pool, weights, mode])
  const picks = useMemo(() => recommendPicks(ctx), [draft, side, suggestRole, rank, stats, pool, weights, mode])
  const op = useMemo(() => (M.blind ? opPicks({ rank, stats, draft, pool }) : []), [draft, rank, stats, pool, mode])

  // Where a suggestion lands: the current step if it's ours and the right kind, else our first empty slot.
  const target = (kind) => {
    if (step && step.side === side && step.kind === kind) return step
    const i = draft[side][kind].findIndex((x) => !x)
    return i < 0 ? null : { side, kind, i }
  }
  const banTarget = target('bans')
  const pickTarget = target('picks')

  const mine = teamProfile(draft[side].picks)
  const theirs = teamProfile(draft[enemy].picks)
  const myPlan = teamIdentity(mine)
  const theirPlan = teamIdentity(theirs)
  const curve = powerCurve(mine, theirs)
  const stepKey = step ? `${step.side}${step.kind}${step.i}` : 'done'
  const dnd = { dragFrom, setDragFrom, onSwap: swapCards }

  return (
    <div className="draft">
      <section className="draft-controls" aria-label="Draft settings">
        <label className="ctl">
          <span>Rank</span>
          <select value={rank} onChange={(e) => setSettings((s) => ({ ...s, rank: e.target.value }))}>
            {RANKS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
        <div className="ctl">
          <span>Your side</span>
          <div className="seg">
            {['blue', 'red'].map((s) => (
              <button key={s} className={`seg-btn side-${s} ${side === s ? 'on' : ''}`} onClick={() => setSettings((x) => ({ ...x, side: s }))}>{s === 'blue' ? 'Blue' : 'Red'}</button>
            ))}
          </div>
        </div>
        <div className="ctl">
          <span>Your role</span>
          <div className="seg">
            {LANES.map((l) => (
              <button key={l} className={`seg-btn ${role === l ? 'on' : ''}`} onClick={() => { setSettings((x) => ({ ...x, role: l })); setPickRole(null) }} title={l}>
                <LaneIcon lane={l} size={17} /><span className="seg-label">{l}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="ctl">
          <span>Mode</span>
          <div className="seg">
            {Object.entries(MODES).map(([k, m]) => (
              <button key={k} className={`seg-btn ${mode === k ? 'on' : ''}`} onClick={() => setSettings((x) => ({ ...x, mode: k }))}
                title={m.blind ? 'Blind pick, no bans: suggests what is strong this patch' : undefined}>{m.label}</button>
            ))}
          </div>
        </div>
        <div className="ctl">
          <span>Pick timer</span>
          <div className="seg">
            <button className={`seg-btn ${timer ? 'on' : ''}`} onClick={() => setSettings((x) => ({ ...x, timer: !x.timer }))}>{timer ? 'On' : 'Off'}</button>
          </div>
        </div>
      </section>

      <section className="board" aria-label="Draft board">
        <TeamColumn side="blue" draft={draft} step={step} mySide={side} myRole={role} lanes={lanes.blue} onSlot={setPicking} noBans={M.noBans} dnd={dnd} />
        <div className="board-center">
          <div className="center-crest">BANPICK</div>
          <div className={`phase phase-${step?.side ?? 'done'}`}>
            {step ? <>
              <span className="phase-kind">{step.kind === 'bans' ? 'Ban phase' : M.blind ? (step.side === side ? 'Blind pick' : 'Loading screen') : 'Pick phase'}</span>
              <span className="phase-label">{slotLabel(step)}</span>
              <span className="phase-step">{step.step} / {step.of}</span>
              {timer && <Countdown key={stepKey} seconds={30} />}
            </> : <>
              <span className="phase-kind">Draft</span>
              <span className="phase-label">Complete</span>
            </>}
          </div>
          <div className="center-meta">{rankLabel(rank)} · {M.label}</div>
          <div className="center-actions">
            <button className="btn small" onClick={() => step && setPicking(step)} disabled={!step}>Choose</button>
            <button className="btn small ghost" onClick={undo} disabled={!history.length} title="Undo (Ctrl+Z)">Undo</button>
            <button className="btn small ghost" onClick={redo} disabled={!future.length} title="Redo (Ctrl+Y)">Redo</button>
            <button className="btn small ghost" onClick={swap} title="Switch which side you are on">Swap side</button>
            <button className="btn small ghost" onClick={reset} disabled={!filledCount(draft)}>Reset</button>
          </div>
        </div>
        <TeamColumn side="red" draft={draft} step={step} mySide={side} myRole={role} lanes={lanes.red} onSlot={setPicking} noBans={M.noBans} dnd={dnd} />
      </section>

      <section className="insights">
        {M.noBans ? (
          <Panel title="OP this patch" sub={`Strongest in each lane · ${rankLabel(rank)}`}>
            {op.map(({ lane, list }) => (
              <div className="op-lane" key={lane}>
                <span className={`op-lane-name ${lane === role ? 'me' : ''}`}><LaneIcon lane={lane} size={15} />{lane}</span>
                <div className="op-list">
                  {list.map((x) => (
                    <button key={x.id} className="op-champ" disabled={!pickTarget} onClick={() => pickTarget && commit(pickTarget, x.id)}
                      title={`${CHAMP[x.id].name}: ${x.row.wr.toFixed(1)}% win rate, ${x.row.pr.toFixed(1)}% pick rate. Click to pick.`}>
                      <ChampIcon id={x.id} size={34} />
                      <span className="op-text">
                        <span className="op-name">{CHAMP[x.id].name}{x.mine && <span className="op-mine" title="In your pool">★</span>}</span>
                        <span className="op-stats"><TierBadge tier={x.row.tier} /> {x.row.wr.toFixed(1)}%</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </Panel>
        ) : (
          <Panel title="Ban suggestions" sub={`${rankLabel(rank)} · for ${SIDE_NAME[side].toLowerCase()}`}>
            {bans.map((b, i) => (
              <SuggestionRow key={b.id} rank={i + 1} item={b} kind="ban" label={i === 0 ? 'Top ban' : null}
                actionLabel="Ban" disabled={!banTarget} onAct={() => banTarget && commit(banTarget, b.id)} />
            ))}
            {!bans.length && <p className="empty-note">No statistics for this rank yet.</p>}
          </Panel>
        )}

        <Panel
          title="Pick suggestions"
          sub={`${suggestRole}${suggestRole !== role ? ' (for a teammate)' : ''} · ${rankLabel(rank)}`}
          extra={
            <div className="seg tiny">
              {LANES.map((l) => (
                <button key={l} className={`seg-btn ${suggestRole === l ? 'on' : ''}`} onClick={() => setPickRole(l === role ? null : l)} title={l}>
                  <LaneIcon lane={l} size={15} />
                </button>
              ))}
            </div>
          }
        >
          {picks.map((p, i) => (
            <SuggestionRow key={p.id} rank={i + 1} item={p} kind="pick" label={p.label}
              actionLabel="Pick" disabled={!pickTarget} onAct={() => pickTarget && commit(pickTarget, p.id)} />
          ))}
          {!picks.length && <p className="empty-note">No {suggestRole} champions with statistics left.</p>}
        </Panel>

        <Panel title="Team comparison" sub="Your team vs. theirs">
          <CompareBars blue={side === 'blue' ? mine : theirs} red={side === 'blue' ? theirs : mine} mySide={side} />
          {(myPlan || theirPlan) && (
            <div className="plans">
              <PlanCard who="Your plan" plan={myPlan} side={side} />
              <PlanCard who="Their plan" plan={theirPlan} side={enemy} />
            </div>
          )}
          {curve && <CurveChart curve={curve} side={side} />}
          <Warnings title="Your team" list={compWarnings(mine, theirs)} empty={mine.n ? 'No red flags so far.' : 'Pick champions to see composition notes.'} />
          {theirs.n >= 2 && <Warnings title="Their team" list={compWarnings(theirs, mine).filter((w) => w.level === 'risk')} empty="No obvious weaknesses yet." enemy />}
        </Panel>
      </section>

      {picking && (
        <Picker
          title={slotLabel(picking)}
          accent={picking.side}
          rank={rank}
          stats={stats}
          locked={locked}
          current={slotValue(draft, picking)}
          initialLane={picking.kind === 'picks' && picking.side === side && !slotValue(draft, picking) ? role : 'All'}
          onPick={(id) => { if (id !== slotValue(draft, picking)) commit(picking, id) }}
          onClear={() => commit(picking, null)}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  )
}

function TeamColumn({ side, draft, step, mySide, myRole, lanes, onSlot, noBans, dnd }) {
  const isMe = side === mySide
  const team = draft[side]
  return (
    <div className={`team team-${side}`}>
      <header className="team-head">
        <span className="team-name">{SIDE_NAME[side]}</span>
        {isMe && <span className="you-tag">You</span>}
      </header>
      <div className="pick-row">
        {team.picks.map((id, i) => {
          const slot = { side, kind: 'picks', i }
          const lane = id ? lanes[id] : null
          const active = sameSlot(step, slot)
          return (
            <PickCard key={i} id={id} side={side} index={i} lane={lane} active={active}
              me={isMe && lane === myRole} onClick={() => onSlot(slot)} dnd={dnd} />
          )
        })}
      </div>
      {!noBans && <div className="ban-row">
        {team.bans.map((id, i) => {
          const slot = { side, kind: 'bans', i }
          return (
            <button key={i} className={`ban-slot ${id ? 'filled' : ''} ${sameSlot(step, slot) ? 'active' : ''} ${i === 3 ? 'gap' : ''}`}
              onClick={() => onSlot(slot)} title={id ? `Banned: ${CHAMP[id]?.name}` : `${side} ban ${i + 1}`}>
              {id ? <ChampIcon id={id} size={'100%'} /> : <span className="ban-empty">⦸</span>}
            </button>
          )
        })}
      </div>}
    </div>
  )
}

// Drag a pick card onto another card of the same team to swap them (end-of-draft trades).
function PickCard({ id, side, index, lane, active, me, onClick, dnd }) {
  const c = id ? CHAMP[id] : null
  const [broken, setBroken] = useState(false)
  const [over, setOver] = useState(false)
  const tag = `${side === 'blue' ? 'B' : 'R'}${index + 1}`
  const canDrop = dnd.dragFrom && dnd.dragFrom.side === side && dnd.dragFrom.i !== index
  return (
    <button className={`pick-card ${c ? 'filled' : ''} ${active ? 'active' : ''} ${over && canDrop ? 'drop' : ''}`} onClick={onClick}
      aria-label={c ? `${tag}: ${c.name}` : `${tag}: empty`}
      title={c ? 'Click to change, drag onto a teammate to swap' : undefined}
      draggable={!!c}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; dnd.setDragFrom({ side, i: index }) }}
      onDragEnd={() => { dnd.setDragFrom(null); setOver(false) }}
      onDragOver={(e) => { if (canDrop) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (canDrop) dnd.onSwap(side, dnd.dragFrom.i, index); dnd.setDragFrom(null) }}>
      {c && !broken && <img className="pick-art" src={c.art} alt="" draggable="false" onError={() => setBroken(true)} />}
      {c && broken && <ChampIcon id={id} size={'70%'} className="pick-fallback" />}
      <span className="pick-tag">{tag}</span>
      {lane && <span className="pick-lane"><LaneIcon lane={lane} size={16} /></span>}
      {me && <span className="pick-me">You</span>}
      {c ? <span className="pick-name">{c.name}</span> : <span className="pick-empty">{active ? 'Picking…' : '+'}</span>}
    </button>
  )
}

function Panel({ title, sub, extra, children }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>{title}</h2>
          {sub && <p className="panel-sub">{sub}</p>}
        </div>
        {extra}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  )
}

function SuggestionRow({ rank, item, kind, label, actionLabel, disabled, onAct }) {
  const [open, setOpen] = useState(rank === 1)
  const c = CHAMP[item.id]
  if (!c) return null
  return (
    <div className={`sugg ${open ? 'open' : ''}`}>
      <div className="sugg-main" onClick={() => setOpen((o) => !o)}>
        <ChampIcon id={item.id} size={44} />
        <div className="sugg-text">
          <div className="sugg-title">
            <span className="sugg-name">{c.name}</span>
            {label && <span className={`label label-${kind}`}>{label}</span>}
          </div>
          <div className="sugg-stats">
            <TierBadge tier={item.row.tier} />
            <span>{item.row.lane}</span>
            <span>WR {item.row.wr.toFixed(1)}%</span>
            <span>PR {item.row.pr.toFixed(1)}%</span>
            <span>BR {item.row.br.toFixed(1)}%</span>
          </div>
        </div>
        <Score value={item.score} />
        <button className={`btn small act-${kind}`} disabled={disabled} onClick={(e) => { e.stopPropagation(); onAct() }}>{actionLabel}</button>
      </div>
      {open && (
        <div className="sugg-detail">
          <ul>{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          {item.risk && <p className="risk">⚠ {item.risk}</p>}
          {c.traits.guessed && <p className="risk">New champion: draft traits are guessed from its class until someone rates it.</p>}
        </div>
      )}
    </div>
  )
}

const BAR_ROWS = [
  ['frontline', 'Frontline'], ['engage', 'Engage'], ['cc', 'Crowd control'],
  ['peel', 'Peel'], ['poke', 'Poke'], ['dive', 'Dive'],
]

function CompareBars({ blue, red, mySide }) {
  const dmg = (p) => {
    const t = p.ad + p.ap
    return t ? Math.round((p.ad / t) * 100) : 50
  }
  return (
    <div className="compare">
      <div className="compare-head">
        <span className={`side-blue ${mySide === 'blue' ? 'me' : ''}`}>Blue{mySide === 'blue' ? ' (you)' : ''}</span>
        <span className={`side-red ${mySide === 'red' ? 'me' : ''}`}>Red{mySide === 'red' ? ' (you)' : ''}</span>
      </div>
      <div className="dmg-row">
        <DmgBar p={blue} ad={dmg(blue)} />
        <span className="compare-label">Damage</span>
        <DmgBar p={red} ad={dmg(red)} />
      </div>
      {BAR_ROWS.map(([k, label]) => (
        <div className="compare-row" key={k}>
          <Pips n={blue[k]} side="blue" />
          <span className="compare-label">{label}</span>
          <Pips n={red[k]} side="red" />
        </div>
      ))}
    </div>
  )
}

function DmgBar({ p, ad }) {
  if (!p.n) return <div className="dmg-bar empty"><span>—</span></div>
  return (
    <div className="dmg-bar" title={`${ad}% physical / ${100 - ad}% magic`}>
      <span className="dmg-ad" style={{ width: `${ad}%` }}>{ad >= 20 ? `AD ${ad}%` : ''}</span>
      <span className="dmg-ap" style={{ width: `${100 - ad}%` }}>{100 - ad >= 20 ? `AP ${100 - ad}%` : ''}</span>
    </div>
  )
}

function Pips({ n, side }) {
  return (
    <div className={`pips pips-${side}`}>
      {[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < n ? 'on' : ''} />)}
    </div>
  )
}

function Warnings({ title, list, empty, enemy }) {
  return (
    <div className={`warnings ${enemy ? 'enemy' : ''}`}>
      <h3>{title}</h3>
      {list.length ? (
        <ul>{list.map((w) => <li key={w.text} className={`w-${w.level}`}>{w.text}</li>)}</ul>
      ) : <p className="empty-note">{empty}</p>}
    </div>
  )
}

function Countdown({ seconds }) {
  const [left, setLeft] = useState(seconds)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || left <= 0) return
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [left, paused])
  return (
    <button className={`countdown ${left <= 10 ? 'low' : ''} ${left <= 0 ? 'out' : ''}`} onClick={() => setPaused((p) => !p)} title={paused ? 'Paused. Click to resume.' : 'Click to pause'}>
      <span className="countdown-num">{left <= 0 ? 'Time' : left}</span>
      <span className="countdown-bar" style={{ width: `${(left / seconds) * 100}%` }} />
      {paused && <span className="countdown-paused">Paused</span>}
    </button>
  )
}

function PlanCard({ who, plan, side }) {
  return (
    <div className={`plan plan-${side}`}>
      <span className="plan-who">{who}</span>
      {plan ? <>
        <span className="plan-name">{plan.label}{plan.strength === 'leaning' && <em> (leaning)</em>}</span>
        <span className="plan-how">{plan.how}</span>
      </> : <span className="plan-how">No clear plan yet.</span>}
    </div>
  )
}

function CurveChart({ curve, side }) {
  const enemy = side === 'blue' ? 'red' : 'blue'
  return (
    <div className="curve">
      <h3>Power curve</h3>
      <div className="curve-rows">
        {PHASES.map(([k, label, when]) => (
          <div className="curve-row" key={k}>
            <span className="curve-label">{label}<small>{when}</small></span>
            <div className="curve-bars">
              <span className={`curve-bar side-${side}`} style={{ width: `${(curve.mine[k] / 2) * 100}%` }} title={`You: ${curve.mine[k].toFixed(1)}`} />
              <span className={`curve-bar side-${enemy}`} style={{ width: `${(curve.theirs[k] / 2) * 100}%` }} title={`Them: ${curve.theirs[k].toFixed(1)}`} />
            </div>
          </div>
        ))}
      </div>
      <p className="curve-tip">{curve.tip}</p>
    </div>
  )
}
