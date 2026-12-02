// Champion picker modal: search, lane filter, tier badges for the current rank.
import { useEffect, useMemo, useRef, useState } from 'react'
import { CHAMPIONS, LANES, matchesSearch } from '../lib/data.js'
import { ChampIcon, LaneIcon, TierBadge } from './bits.jsx'

export default function Picker({ title, accent = 'gold', rank, stats, locked = {}, initialLane = 'All', initialQuery = '', current, onPick, onClear, onClose, keepOpen = false, selected }) {
  const [q, setQ] = useState(initialQuery)
  const [lane, setLane] = useState(initialLane)
  const input = useRef(null)

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const list = useMemo(() => {
    const rows = CHAMPIONS.filter((c) => matchesSearch(c, q)).map((c) => {
      const lanes = stats?.lanesOf(rank, c.id) ?? []
      const row = lane === 'All' ? lanes[0] : lanes.find((r) => r.lane === lane)
      return { c, row, plays: lane === 'All' || (row && row.pr >= 0.3) || c.lanes.includes(lane) }
    })
    // In a lane view, champions played there come first (by tier), the rest after.
    return rows.filter((x) => x.plays || q).sort((a, b) =>
      (lane === 'All' ? 0 : (b.row ? 1 : 0) - (a.row ? 1 : 0)) || (a.row?.tier ?? 9) - (b.row?.tier ?? 9) || a.c.name.localeCompare(b.c.name))
  }, [q, lane, rank, stats])

  const firstFree = list.find((x) => !locked[x.c.id])
  const choose = (id) => { onPick(id); if (!keepOpen) onClose() }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal picker accent-${accent}`} role="dialog" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="picker-tools">
          <input
            ref={input}
            className="search"
            placeholder="Search champion…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && firstFree) choose(firstFree.c.id) }}
          />
          <div className="lane-filter">
            {['All', ...LANES].map((l) => (
              <button key={l} className={`chip ${lane === l ? 'on' : ''}`} onClick={() => setLane(l)} title={l}>
                {l === 'All' ? 'All' : <LaneIcon lane={l} size={16} />}
              </button>
            ))}
          </div>
        </div>
        <div className="picker-grid">
          {list.map(({ c, row }) => {
            const why = locked[c.id]
            const isSel = selected?.has(c.id)
            return (
              <button
                key={c.id}
                className={`picker-cell ${why ? 'locked' : ''} ${current === c.id || isSel ? 'current' : ''}`}
                disabled={!!why && current !== c.id}
                onClick={() => choose(c.id)}
                title={why ? `${c.name}: ${why}` : c.name}
              >
                <ChampIcon id={c.id} size={56} />
                {row && <TierBadge tier={row.tier} />}
                <span className="picker-name">{c.name}</span>
                {why && <span className="picker-why">{why}</span>}
              </button>
            )
          })}
          {!list.length && <p className="empty-note">No champion matches “{q}”.</p>}
        </div>
        {(onClear || keepOpen) && (
          <footer className="modal-foot">
            {onClear && current && <button className="btn ghost" onClick={() => { onClear(); onClose() }}>Clear slot</button>}
            <span className="spacer" />
            {keepOpen && <button className="btn" onClick={onClose}>Done</button>}
          </footer>
        )}
      </div>
    </div>
  )
}
