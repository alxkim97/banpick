// Rebuilds the bundled data the app ships with:
//   src/data/champions.json      Wild Rift roster (Tencent hero list) + English names and art (Riot Data Dragon)
//   src/data/stats-snapshot.json Today's Tencent rank statistics, used when live stats can't be reached
//   src/data/hero-numbers.json   Tencent's champion numbers (base stats, ability values) for patch diffs
//   src/data/patch-changes.json  What changed for each champion in the latest patch (after the 2nd patch seen)
// Run with: npm run data   (re-run when a new champion is released)
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { heroNumbers, diffAll } from '../src/lib/patchDiff.js'
import { TRAITS, guessTraitCode } from '../src/data/traits.js'

const HERO_LIST = 'https://game.gtimg.cn/images/lgamem/act/lrlib/js/heroList/hero_list.js'
const STATS = 'https://mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2'
const DD = 'https://ddragon.leagueoflegends.com'

const LANE_CN = { '单人路': 'Baron', '打野': 'Jungle', '中路': 'Mid', '射手': 'Dragon', '辅助': 'Support' }
// Wild Rift-only champions that Data Dragon doesn't have.
const EXTRA = { Norra: { name: 'Norra', title: 'the Pathfinder', tags: ['Mage', 'Support'] } }

const get = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 Banpick' } })
  if (!r.ok) throw new Error(`${url} -> ${r.status}`)
  return r
}

const heroes = (await (await get(HERO_LIST)).json()).heroList
const version = (await (await get(`${DD}/api/versions.json`)).json())[0]
const dd = (await (await get(`${DD}/cdn/${version}/data/en_US/champion.json`)).json()).data
const ddByLower = Object.fromEntries(Object.keys(dd).map((k) => [k.toLowerCase(), k]))

const champions = []
const missing = []
for (const h of Object.values(heroes)) {
  const poster = /Posters\/([^_/]+)_/.exec(h.poster)?.[1]
  const key = ddByLower[poster?.toLowerCase()] || poster
  const d = dd[key]
  const extra = EXTRA[key]
  if (!d && !extra) { console.warn('No English data for', h.heroId, poster); continue }
  if (!TRAITS[key]) missing.push(`  ${key}: '${guessTraitCode(d ? d.tags : extra.tags)}', // guessed from class, please check`)
  champions.push({
    id: key.toLowerCase(),
    key,
    heroId: h.heroId,
    name: d ? d.name : extra.name,
    title: d ? d.title : extra.title,
    classes: d ? d.tags : extra.tags,
    lanes: [...new Set(String(h.lane || '').split(';').map((l) => LANE_CN[l]).filter(Boolean))],
    icon: d ? `${DD}/cdn/${version}/img/champion/${key}.png` : h.avatar,
    art: d ? `${DD}/cdn/img/champion/loading/${key}_0.jpg` : h.poster,
  })
}
champions.sort((a, b) => a.name.localeCompare(b.name))
if (missing.length) {
  console.warn(`\n${missing.length} new champion(s) without draft traits. The app uses these guesses until you add them to src/data/traits.js:`)
  console.warn(missing.join('\n') + '\n')
}
writeFileSync(new URL('../src/data/champions.json', import.meta.url), JSON.stringify({ ddragon: version, champions }, null, 1))
console.log(`champions.json: ${champions.length} champions (Data Dragon ${version})`)

// Same shape as the live answer, trimmed to the fields the app reads.
const stats = await (await get(STATS)).json()
const KEEP = ['hero_id', 'win_rate_percent', 'appear_rate_percent', 'forbid_rate_percent', 'strength_level', 'dtstatdate']
for (const lanes of Object.values(stats.data))
  for (const [lane, rows] of Object.entries(lanes))
    lanes[lane] = rows.map((r) => Object.fromEntries(KEEP.map((k) => [k, r[k]])))
writeFileSync(new URL('../src/data/stats-snapshot.json', import.meta.url), JSON.stringify(stats))
console.log('stats-snapshot.json written')

// ---- patch changes: compare Tencent's champion numbers with the last saved set ----
// (hero-numbers.json is kept in the repo so the next patch can be diffed against it)
const NUM_FILE = new URL('../src/data/hero-numbers.json', import.meta.url)
const CHG_FILE = new URL('../src/data/patch-changes.json', import.meta.url)
const numbers = {}
let gameVersion = null
for (const c of champions) {
  try {
    const f = await (await get(`https://game.gtimg.cn/images/lgamem/act/lrlib/js/hero/${c.heroId}.js`)).json()
    numbers[c.id] = heroNumbers(f)
    gameVersion ??= f.version
  } catch (e) { console.warn('No numbers for', c.key, e.message) }
}
const prev = existsSync(NUM_FILE) ? JSON.parse(readFileSync(NUM_FILE, 'utf8')) : null
if (prev && prev.version !== gameVersion) {
  const champs = diffAll(prev.heroes, numbers)
  writeFileSync(CHG_FILE, JSON.stringify({ from: prev.version, to: gameVersion, date: stats.data?.['0']?.['1']?.[0]?.dtstatdate ?? null, champions: champs }, null, 1))
  console.log(`patch-changes.json: ${prev.version} → ${gameVersion}, ${Object.keys(champs).length} champions changed`)
} else if (prev && JSON.stringify(prev.heroes) !== JSON.stringify(numbers)) {
  // Same version label but numbers moved (a hotfix): diff against the saved set too.
  const champs = diffAll(prev.heroes, numbers)
  if (Object.keys(champs).length) {
    writeFileSync(CHG_FILE, JSON.stringify({ from: `${prev.version} (earlier)`, to: gameVersion, date: stats.data?.['0']?.['1']?.[0]?.dtstatdate ?? null, champions: champs }, null, 1))
    console.log(`patch-changes.json: hotfix, ${Object.keys(champs).length} champions changed`)
  }
} else if (!prev) console.log('hero-numbers.json: first save. Patch changes appear after the next game patch.')
writeFileSync(NUM_FILE, JSON.stringify({ version: gameVersion, heroes: numbers }))
console.log(`hero-numbers.json: ${Object.keys(numbers).length} champions, game version ${gameVersion}`)
