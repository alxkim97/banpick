// localStorage-backed state (works the same in the browser and the Windows app).
import { useEffect, useState } from 'react'
import snapshot from '../data/stats-snapshot.json'
import { normalizeStats } from './data.js'

const PREFIX = 'banpick.'

export function load(key, fallback) {
  try {
    const v = localStorage.getItem(PREFIX + key)
    return v == null ? fallback : JSON.parse(v)
  } catch { return fallback }
}

export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* storage full or blocked */ }
}

export function useStored(key, fallback) {
  const [v, setV] = useState(() => load(key, typeof fallback === 'function' ? fallback() : fallback))
  useEffect(() => { save(key, v) }, [key, v])
  return [v, setV]
}

// ---- statistics ---------------------------------------------------------------
// Start from the last saved copy (or the bundled snapshot), then try live.
async function fetchLive() {
  if (window.banpickDesktop?.fetchStats) return JSON.parse(await window.banpickDesktop.fetchStats())
  const r = await fetch('api/stats', { cache: 'no-store' })
  if (!r.ok) throw new Error(`Server answered ${r.status}`)
  return await r.json()
}

function initialStats() {
  const cached = load('stats', null)
  try { if (cached) return { stats: normalizeStats(cached), source: 'saved' } } catch { /* bad cache */ }
  return { stats: normalizeStats(snapshot), source: 'snapshot' }
}

export function useStats() {
  const [state, setState] = useState(() => ({ ...initialStats(), loading: true, error: null }))
  const refresh = async () => {
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const raw = await fetchLive()
      const stats = normalizeStats(raw)
      save('stats', raw)
      setState({ stats, source: 'live', loading: false, error: null })
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: String(e.message || e) }))
    }
  }
  useEffect(() => { refresh() }, [])
  return { ...state, refresh }
}
