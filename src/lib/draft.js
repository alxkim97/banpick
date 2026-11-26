// Draft board model and the two draft orders.
export const emptyDraft = () => ({
  blue: { bans: [null, null, null, null, null], picks: [null, null, null, null, null] },
  red: { bans: [null, null, null, null, null], picks: [null, null, null, null, null] },
})

const B = (kind, i) => ({ side: 'blue', kind, i })
const R = (kind, i) => ({ side: 'red', kind, i })

export const MODES = {
  // Wild Rift ranked: every player bans one, then a 1-2-2-2-2-1 snake pick.
  ranked: {
    label: 'Ranked',
    order: [
      B('bans', 0), B('bans', 1), B('bans', 2), B('bans', 3), B('bans', 4),
      R('bans', 0), R('bans', 1), R('bans', 2), R('bans', 3), R('bans', 4),
      B('picks', 0), R('picks', 0), R('picks', 1), B('picks', 1), B('picks', 2),
      R('picks', 2), R('picks', 3), B('picks', 3), B('picks', 4), R('picks', 4),
    ],
  },
  // LoL esports: 3 bans each, 3 picks each, 2 more bans each, 2 more picks each.
  tournament: {
    label: 'Tournament',
    order: [
      B('bans', 0), R('bans', 0), B('bans', 1), R('bans', 1), B('bans', 2), R('bans', 2),
      B('picks', 0), R('picks', 0), R('picks', 1), B('picks', 1), B('picks', 2), R('picks', 2),
      R('bans', 3), B('bans', 3), R('bans', 4), B('bans', 4),
      R('picks', 3), B('picks', 3), B('picks', 4), R('picks', 4),
    ],
  },
}

export const slotValue = (draft, s) => draft[s.side][s.kind][s.i]
export const sameSlot = (a, b) => !!a && !!b && a.side === b.side && a.kind === b.kind && a.i === b.i

export function nextStep(draft, mode) {
  const order = MODES[mode]?.order ?? MODES.ranked.order
  const idx = order.findIndex((s) => !slotValue(draft, s))
  return idx < 0 ? null : { ...order[idx], step: idx + 1, of: order.length }
}

export function setSlot(draft, s, id) {
  const next = structuredClone(draft)
  next[s.side][s.kind][s.i] = id
  return next
}

export const slotLabel = (s) => `${s.side === 'blue' ? 'Blue' : 'Red'} ${s.kind === 'bans' ? 'ban' : 'pick'} ${s.i + 1}`
export const filledCount = (draft) =>
  ['blue', 'red'].reduce((n, side) => n + draft[side].bans.filter(Boolean).length + draft[side].picks.filter(Boolean).length, 0)
