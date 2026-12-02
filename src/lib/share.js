// "Share draft": draws the board to a 1200x630 PNG (the usual Discord / LINE preview size),
// then copies it to the clipboard, or downloads it if copying images isn't allowed.
import { CHAMP, rankLabel } from './data.js'
import { MODES } from './draft.js'

const W = 1200, H = 630
const COL = { bg: '#070a12', panel: '#0e1424', text: '#e9edf5', muted: '#8b95aa', blue: '#2f9bff', red: '#ff4157', gold: '#e3b45a' }

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null)
    const img = new Image()
    img.crossOrigin = 'anonymous' // without CORS the image fails to load instead of tainting the canvas
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawIcon(ctx, img, id, x, y, size, faded) {
  ctx.save()
  roundRect(ctx, x, y, size, size, 8)
  ctx.clip()
  ctx.fillStyle = COL.panel
  ctx.fillRect(x, y, size, size)
  if (img) {
    ctx.globalAlpha = faded ? 0.45 : 1
    ctx.drawImage(img, x, y, size, size)
  } else if (id) {
    ctx.fillStyle = COL.muted
    ctx.font = `700 ${Math.round(size / 3)}px Arial`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((CHAMP[id]?.name ?? '?').slice(0, 2).toUpperCase(), x + size / 2, y + size / 2)
  }
  ctx.restore()
}

export async function renderDraftImage({ draft, side, rank, mode, lanes, advantage, myPlan }) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const ids = ['blue', 'red'].flatMap((s) => [...draft[s].picks, ...draft[s].bans]).filter(Boolean)
  const imgs = Object.fromEntries(await Promise.all([...new Set(ids)].map(async (id) => [id, await loadImage(CHAMP[id]?.icon)])))

  ctx.fillStyle = COL.bg
  ctx.fillRect(0, 0, W, H)
  const g = ctx.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, 'rgba(47,155,255,0.16)')
  g.addColorStop(0.5, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(255,65,87,0.16)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // Header
  ctx.fillStyle = COL.gold
  ctx.font = '700 30px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('BANPICK', W / 2, 54)
  ctx.fillStyle = COL.muted
  ctx.font = '18px Arial'
  ctx.fillText(`${rankLabel(rank)} · ${MODES[mode]?.label ?? ''} · Wild Rift draft`, W / 2, 84)

  // Teams
  const colX = { blue: 60, red: W - 60 - 420 }
  for (const s of ['blue', 'red']) {
    const x0 = colX[s]
    ctx.textAlign = s === 'blue' ? 'left' : 'right'
    ctx.fillStyle = COL[s]
    ctx.font = '700 26px Arial'
    ctx.fillText(`${s === 'blue' ? 'BLUE' : 'RED'}${s === side ? ' (YOU)' : ''}`, s === 'blue' ? x0 : x0 + 420, 132)
    draft[s].picks.forEach((id, i) => {
      const y = 152 + i * 74
      const ix = s === 'blue' ? x0 : x0 + 420 - 64
      drawIcon(ctx, imgs[id], id, ix, y, 64)
      ctx.strokeStyle = COL[s]
      ctx.lineWidth = 2
      roundRect(ctx, ix, y, 64, 64, 8)
      ctx.stroke()
      ctx.fillStyle = id ? COL.text : COL.muted
      ctx.font = '600 24px Arial'
      const tx = s === 'blue' ? ix + 80 : ix - 16
      ctx.fillText(id ? CHAMP[id]?.name ?? id : '—', tx, y + 30)
      if (id && lanes?.[s]?.[id]) {
        ctx.fillStyle = COL.muted
        ctx.font = '16px Arial'
        ctx.fillText(lanes[s][id], tx, y + 54)
      }
    })
    const bans = draft[s].bans.filter(Boolean)
    bans.forEach((id, i) => {
      const bx = s === 'blue' ? x0 + i * 40 : x0 + 420 - 34 - i * 40
      drawIcon(ctx, imgs[id], id, bx, 530, 34, true)
      ctx.strokeStyle = COL.red
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(bx + 4, 560); ctx.lineTo(bx + 30, 534); ctx.stroke()
    })
  }

  // Centre: draft score
  ctx.textAlign = 'center'
  if (advantage) {
    ctx.font = '700 64px Arial'
    ctx.fillStyle = COL.blue
    ctx.fillText(String(advantage.blue.total), W / 2 - 60, 300)
    ctx.fillStyle = COL.red
    ctx.fillText(String(advantage.red.total), W / 2 + 60, 300)
    ctx.fillStyle = COL.muted
    ctx.font = '16px Arial'
    ctx.fillText('draft score', W / 2, 332)
  }
  if (myPlan) {
    ctx.fillStyle = COL.text
    ctx.font = '600 20px Arial'
    ctx.fillText(`Our plan: ${myPlan.label}`, W / 2, 392)
  }
  ctx.fillStyle = COL.muted
  ctx.font = '14px Arial'
  ctx.fillText('Stats: Tencent (China server) · art: Riot Data Dragon', W / 2, H - 24)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png'))
}

// Returns 'copied' or 'saved'.
export async function shareDraftImage(opts) {
  const blob = await renderDraftImage(opts)
  try {
    if (navigator.clipboard?.write && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      return 'copied'
    }
  } catch { /* fall back to a download */ }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `banpick-draft-${new Date().toISOString().slice(0, 10)}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'saved'
}
