// Small shared pieces: lane icons, champion portraits, tier badges.
import { useState } from 'react'
import { CHAMP, TIERS } from '../lib/data.js'

const LANE_PATHS = {
  Baron: <><path d="M4 4h13l-4 4H8v5l-4 4z" /><path d="M10 10h4v4h-4z" opacity=".55" /><path d="M20 7v13H7l3-3h7v-7z" opacity=".35" /></>,
  Jungle: <path d="M6 3c3 4 4 7 4 11l2 7 2-7c0-4 1-7 4-11-3 2-4 4-5 7l-1-6-1 6c-1-3-2-5-5-7z" />,
  Mid: <><path d="M4 17 17 4h3v3L7 20H4z" /><path d="M4 4h8L4 12zM20 20h-8l8-8z" opacity=".35" /></>,
  Dragon: <><path d="M20 20H7l4-4h5v-5l4-4z" /><path d="M10 10h4v4h-4z" opacity=".55" /><path d="M4 17V4h13l-3 3H7v7z" opacity=".35" /></>,
  Support: <path d="M12 21c-1-3-1-6 0-9 1 3 1 6 0 9zM3 7c4 0 7 2 8.4 5-3.4 0-6.4-2-8.4-5zm18 0c-4 0-7 2-8.4 5 3.4 0 6.4-2 8.4-5zM9 4h6l-3 4z" />,
}

export function LaneIcon({ lane, size = 18, className = '' }) {
  if (!LANE_PATHS[lane]) return null
  return (
    <svg className={`lane-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-label={lane} role="img">
      {LANE_PATHS[lane]}
    </svg>
  )
}

export function initials(name) {
  const parts = name.replace(/['.&]/g, ' ').trim().split(/\s+/)
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase()
}

// Square champion icon with an initials fallback if the image fails.
export function ChampIcon({ id, size = 40, className = '', title }) {
  const c = CHAMP[id]
  const [broken, setBroken] = useState(false)
  if (!c) return <span className={`champ-icon empty ${className}`} style={{ width: size, height: size }} />
  return (
    <span className={`champ-icon ${className}`} style={{ width: size, height: size }} title={title ?? c.name}>
      {broken
        ? <span className="champ-initials">{initials(c.name)}</span>
        : <img src={c.icon} alt={c.name} loading="lazy" draggable="false" onError={() => setBroken(true)} />}
    </span>
  )
}

export function TierBadge({ tier }) {
  if (tier == null) return null
  return <span className={`tier tier-${tier}`}>{TIERS[tier]}</span>
}

// Buffed / nerfed / adjusted this patch (from Tencent's numbers; hover for the changes).
export function PatchBadge({ p }) {
  if (!p) return null
  const label = { buff: 'Buffed', nerf: 'Nerfed', adjusted: 'Adjusted' }[p.kind]
  const mark = p.kind === 'buff' ? '▲' : p.kind === 'nerf' ? '▼' : '◆'
  return <span className={`patch patch-${p.kind}`} title={p.changes.join('\n')}>{mark} {label}</span>
}

// Win-rate change since an earlier snapshot, e.g. ▲ 1.4
export function Trend({ t, title }) {
  if (!t || Math.abs(t.dwr) < 0.1) return <span className="trend flat" title={title}>–</span>
  return <span className={`trend ${t.dwr > 0 ? 'up' : 'down'}`} title={title}>{t.dwr > 0 ? '▲' : '▼'} {Math.abs(t.dwr).toFixed(1)}</span>
}

// Horizontal 0-100 bar with a label, for score breakdowns.
export function Bar({ label, value, kind = '' }) {
  return (
    <div className={`bar-row ${kind}`}>
      <span className="bar-label">{label}</span>
      <span className="bar-track"><span className="bar-fill" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} /></span>
      <span className="bar-val">{Math.round(value)}</span>
    </div>
  )
}

export function Score({ value }) {
  const hue = value >= 70 ? 'hi' : value >= 55 ? 'mid' : 'lo'
  return <span className={`score score-${hue}`}>{value}</span>
}
