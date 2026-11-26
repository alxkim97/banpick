const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron')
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

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
