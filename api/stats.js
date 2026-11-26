// Vercel serverless proxy for Tencent's official Wild Rift (CN) hero rank statistics.
// The browser can't call Tencent directly, so the page asks /api/stats and gets the raw JSON back.
// Tencent refreshes once a day, so an hour of edge caching is plenty.
const SOURCE = 'https://mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2'

export default async function handler(req, res) {
  try {
    const r = await fetch(SOURCE, { headers: { 'User-Agent': 'Mozilla/5.0 Banpick' } })
    if (!r.ok) throw new Error(`Tencent answered ${r.status}`)
    const body = await r.text()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
    res.status(200).send(body)
  } catch (e) {
    res.status(502).json({ result: -1, error: String(e.message || e) })
  }
}
