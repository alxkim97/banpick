// Dev helper: screenshots a page with Electron. Settings come from environment variables
// (on this PC Electron quits at once if a URL argument is followed by another argument):
//   SHOT_URL=http://localhost:5173/#demo SHOT_OUT=out.png SHOT_W=1440 SHOT_H=1000 [SHOT_CLICK=.selector] [SHOT_FULL=1]
//   node scripts/run-electron.js scripts/screenshot.cjs
const { app, BrowserWindow } = require('electron')
const fs = require('fs')

const { SHOT_URL: url, SHOT_OUT: out, SHOT_W: w = '1440', SHOT_H: h = '1000', SHOT_CLICK: click, SHOT_FULL: full } = process.env
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
setTimeout(() => { console.error('screenshot timed out'); app.exit(2) }, 45000)

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ width: +w, height: +h, show: false, webPreferences: { backgroundThrottling: false } })
    await win.loadURL(url)
    await wait(4000)
    if (click) {
      await win.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(click)})?.click()`)
      await wait(2500)
    }
    const dbg = win.webContents.debugger
    dbg.attach('1.3')
    const height = full ? Math.min(await win.webContents.executeJavaScript('document.documentElement.scrollHeight'), 4000) : +h
    await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: +w, height, deviceScaleFactor: 1, mobile: +w < 600 })
    await wait(1200)
    const shot = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'))
    console.log('saved', out)
  } catch (e) {
    console.error('screenshot failed:', e.message)
  }
  app.exit(0)
})
