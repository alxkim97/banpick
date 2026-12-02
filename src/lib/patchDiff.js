// Patch changes from Tencent's per-champion number files (base stats + ability values).
// `npm run data` saves the numbers each time; when the game version changes it diffs
// the new numbers against the saved ones and writes src/data/patch-changes.json.

const BASE = [
  ['hp', 'Health'], ['hpperlevel', 'Health per level'], ['attack', 'Attack damage'], ['attackperlevel', 'AD per level'],
  ['armor', 'Armor'], ['armorperlevel', 'Armor per level'], ['spellblock', 'Magic resist'], ['spellblockperlevel', 'MR per level'],
  ['movespeed', 'Move speed'], ['attackspeed', 'Attack speed'], ['hpregen', 'Health regen'], ['mp', 'Mana'],
]
const SLOT = ['Passive', 'Ability 1', 'Ability 2', 'Ability 3', 'Ultimate']
// Common Tencent value labels -> English. Anything else is shown as-is.
const LABELS = {
  cd: 'Cooldown', '冷却时间': 'Cooldown', '基础伤害': 'Base damage', '伤害': 'Damage', '护盾': 'Shield', '治疗': 'Heal',
  '持续时间': 'Duration', '攻击系数': 'AD ratio', '法术系数': 'AP ratio', '额外攻击系数': 'Bonus AD ratio', '法力消耗': 'Mana cost',
  '消耗': 'Cost', '减速': 'Slow', '眩晕时长': 'Stun duration', '攻击速度': 'Attack speed', '移动速度': 'Move speed', '范围': 'Range',
}
// Lower is better for these.
const LOWER_BETTER = /cooldown|cost|cd/i

// Raw hero file JSON -> compact numbers { base: {k: n}, spells: [{ slot, values: {label: 'a/b/c'} }] }
export function heroNumbers(file) {
  const h = file.hero || {}
  const base = {}
  for (const [k] of BASE) if (h[k] != null && h[k] !== '') base[k] = +h[k] / 10000
  const spells = (file.spells || []).map((s, i) => {
    const values = {}
    const n = +s.variTypeNum || 0
    for (let j = 1; j <= Math.max(n, 20); j++) {
      const t = s[`variType${j}`], v = s[`variValue${j}`]
      if (!t || t === 'None' || v == null || v === '') continue
      values[t] = String(v)
    }
    if (s.costvalue && s.costvalue !== '0') values['消耗'] = String(s.costvalue)
    return { slot: SLOT[i] ?? `Ability ${i}`, values }
  })
  return { base, spells }
}

const nums = (v) => String(v).split('/').map((x) => parseFloat(x)).filter((x) => !Number.isNaN(x))
const sum = (a) => a.reduce((s, x) => s + x, 0)

// One champion: list of { text, dir } with dir +1 buff, -1 nerf, 0 unclear.
export function diffHero(before, after) {
  const out = []
  for (const [k, label] of BASE) {
    const a = before?.base?.[k], b = after?.base?.[k]
    if (a == null || b == null || Math.abs(a - b) < 1e-6) continue
    out.push({ text: `${label} ${+a.toFixed(3)} → ${+b.toFixed(3)}`, dir: b > a ? 1 : -1 })
  }
  ;(after?.spells || []).forEach((sp, i) => {
    const old = before?.spells?.[i]
    if (!old) return
    for (const [t, v] of Object.entries(sp.values)) {
      const ov = old.values[t]
      if (ov == null || ov === v) continue
      const label = LABELS[t] ?? t
      const delta = sum(nums(v)) - sum(nums(ov))
      const dir = delta === 0 ? 0 : (LOWER_BETTER.test(label) ? -Math.sign(delta) : Math.sign(delta))
      out.push({ text: `${sp.slot}: ${label} ${ov} → ${v}`, dir })
    }
  })
  return out
}

// All champions: { [id]: { kind: 'buff'|'nerf'|'adjusted', changes: [text] } }
export function diffAll(before, after) {
  const res = {}
  for (const [id, nh] of Object.entries(after)) {
    if (!before[id]) continue
    const d = diffHero(before[id], nh)
    if (!d.length) continue
    const score = sum(d.map((x) => x.dir))
    const ups = d.filter((x) => x.dir > 0).length, downs = d.filter((x) => x.dir < 0).length
    res[id] = { kind: ups && !downs ? 'buff' : downs && !ups ? 'nerf' : score > 0 ? 'buff' : score < 0 ? 'nerf' : 'adjusted', changes: d.map((x) => x.text) }
  }
  return res
}
