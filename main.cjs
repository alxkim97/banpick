const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron')
const path = require('path')

app.setAppUserModelId(app.isPackaged ? 'com.alex.banpick' : 'com.alex.banpick.dev')

const isDev = process.argv.includes('--dev')
const STATS_URL = 'https://mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2'
let mainWindow = null

// The page can't call Tencent itself (no CORS), so the main process fetches and hands back the raw JSON text.
ipcMain.handle('stats:fetch', async () => {
  const r = await fetch(STATS_URL, { headers: { 'User-Agent': 'Mozilla/5.0 Banpick' } })
  if (!r.ok) throw new Error(`Tencent answered ${r.status}`)
  return await r.text()
})

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    title: 'Banpick',
    backgroundColor: '#070a12',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  Menu.setApplicationMenu(null)

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => { mainWindow = null })
}

// ---- auto-update (GitHub Releases, see scripts/publish-release.mjs) ----
// Checks quietly on start and every 6 hours, downloads in the background,
// then offers a restart. Otherwise it installs the next time Banpick closes.
function setupUpdates() {
  if (isDev || !app.isPackaged) return
  let autoUpdater
  try { ({ autoUpdater } = require('electron-updater')) } catch { return }
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('error', (e) => console.warn('Update check failed:', e?.message || e))
  autoUpdater.on('update-downloaded', (info) => {
    dialog.showMessageBox(mainWindow || undefined, {
      type: 'info',
      title: 'Banpick update ready',
      message: `Banpick ${info.version} has been downloaded.`,
      detail: 'Restart now to install it, or it installs the next time you close Banpick.',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => { if (response === 0) autoUpdater.quitAndInstall() })
  })
  const check = () => autoUpdater.checkForUpdates().catch(() => {})
  check()
  setInterval(check, 6 * 60 * 60 * 1000)
}

app.whenReady().then(() => { createWindow(); setupUpdates() })
app.on('window-all-closed', () => app.quit())
