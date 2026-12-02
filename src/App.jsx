import { useEffect, useState } from 'react'
import { GUESSED, formatStatDate } from './lib/data.js'
import { emptyDraft } from './lib/draft.js'
import { DEFAULT_WEIGHTS } from './lib/engine.js'
import { useStats, useStored } from './lib/store.js'
import { addSnapshot, compact } from './lib/history.js'
import DraftView from './components/DraftView.jsx'
import TierList from './components/TierList.jsx'
import PoolView from './components/PoolView.jsx'
import DuelView from './components/DuelView.jsx'

const TABS = [['draft', 'Draft'], ['duel', 'Duel'], ['tiers', 'Tier list'], ['pool', 'My pool']]
const TAB_PARAM = new URLSearchParams(location.search).get('tab') // ?tab=duel opens a tab (screenshots, links)
const DEFAULT_SETTINGS = { side: 'blue', role: 'Mid', rank: '1', mode: 'ranked' }

// ?demo or #demo opens a half-finished sample draft (handy for a first look).
const DEMO = new URLSearchParams(location.search).has('demo') || location.hash === '#demo'
const demoDraft = () => ({
  blue: { bans: ['morgana', 'hwei', 'akali', 'zed', 'yasuo'], picks: ['leesin', 'jinx', 'thresh', null, null] },
  red: { bans: ['ambessa', 'vayne', 'kayn', 'rengar', 'evelynn'], picks: ['darius', 'nautilus', 'kaisa', 'viego', null] },
})

export default function App() {
  const [tab, setTab] = useStored('tab', 'draft')
  const [settings, setSettings] = useStored('settings', DEFAULT_SETTINGS)
  const [draft, setDraft] = useStored(DEMO ? 'demo-draft' : 'draft', DEMO ? demoDraft : emptyDraft)
  const [pool, setPool] = useStored('pool', [])
  const [weights, setWeights] = useStored('weights', DEFAULT_WEIGHTS)
  const { stats, source, loading, error, refresh } = useStats()
  const [toast, setToast] = useState(null)
  // One snapshot per stats day on this device, for trends and reliability.
  const [history, setHistory] = useStored('history', [])
  useEffect(() => { if (stats?.date) setHistory((h) => addSnapshot(h, compact(stats))) }, [stats?.date])
  useEffect(() => { if (TAB_PARAM && TABS.some(([k]) => k === TAB_PARAM)) setTab(TAB_PARAM) }, [])

  const addToPool = (id, lane) => {
    if (pool.some((p) => p.id === id && p.lane === lane)) return
    setPool([...pool, { id, lane, comfort: 3, tag: null }])
    setToast(`Added to your ${lane} pool`)
    setTimeout(() => setToast(null), 1800)
  }

  const restore = ({ pool: p, weights: w, settings: s }) => {
    setPool(p)
    if (w?.pick && w?.ban) setWeights({ pick: { ...DEFAULT_WEIGHTS.pick, ...w.pick }, ban: { ...DEFAULT_WEIGHTS.ban, ...w.ban } })
    if (s) setSettings({ ...DEFAULT_SETTINGS, ...s })
  }

  const ageDays = stats?.date ? (Date.now() - new Date(+stats.date.slice(0, 4), +stats.date.slice(4, 6) - 1, +stats.date.slice(6, 8))) / 864e5 : 99
  const status = loading ? 'loading' : source === 'live' ? (ageDays > 3 ? 'stale' : 'live') : 'offline'
  const statusText = {
    loading: 'Updating stats…',
    live: `Live · ${formatStatDate(stats?.date)}`,
    stale: `Old data · ${formatStatDate(stats?.date)}`,
    offline: `${source === 'saved' ? 'Saved' : 'Built-in'} data · ${formatStatDate(stats?.date)}`,
  }[status]

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><i className="b" /><i className="r" /></span>
          <span className="brand-name">Banpick</span>
          <span className="brand-sub">Wild Rift draft</span>
        </div>
        <nav className="tabs" aria-label="Main">
          {TABS.map(([k, label]) => (
            <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>
          ))}
        </nav>
        <button className={`status status-${status}`} onClick={refresh} title={error ? `Could not reach live stats: ${error}. Click to retry.` : 'China server (Tencent official), updated daily. Click to refresh.'}>
          <span className="dot" />{statusText}
        </button>
      </header>

      <NewChampNotice stats={stats} />
      <main className="main">
        {tab === 'draft' && <DraftView settings={settings} setSettings={setSettings} draft={draft} setDraft={setDraft} stats={stats} pool={pool} weights={weights} history={history} />}
        {tab === 'duel' && <DuelView settings={settings} setSettings={setSettings} stats={stats} draft={draft} />}
        {tab === 'tiers' && <TierList settings={settings} setSettings={setSettings} stats={stats} pool={pool} onAddToPool={addToPool} history={history} />}
        {tab === 'pool' && <PoolView settings={settings} stats={stats} pool={pool} setPool={setPool} weights={weights} setWeights={setWeights} onRestore={restore} />}
      </main>

      <footer className="foot">
        Stats: Tencent official Wild Rift data (China server), refreshed daily. Champion art: Riot Games Data Dragon.
        Banpick isn’t endorsed by Riot Games. · v{__APP_VERSION__}
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

// New champions: one this build has no traits for (guessed from class), or one Tencent lists that this build doesn't know.
function NewChampNotice({ stats }) {
  const unknown = stats?.unknown?.length ?? 0
  if (!GUESSED.length && !unknown) return null
  return (
    <div className="notice" role="status">
      {GUESSED.length > 0 && <span>No hand-written draft traits yet for {GUESSED.map((c) => c.name).join(', ')}. Suggestions use a guess from the champion class.</span>}
      {unknown > 0 && <span>Live stats include {unknown} champion{unknown > 1 ? 's' : ''} this version doesn’t know yet. Update Banpick (or run npm run data) to include {unknown > 1 ? 'them' : 'it'}.</span>}
    </div>
  )
}
