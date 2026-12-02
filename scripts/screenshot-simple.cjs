// Simple screenshot (viewport only, more reliable than screenshot.cjs here): SHOT_URL, SHOT_OUT, SHOT_W, SHOT_H, optional SHOT_JS run before capture.
//   node scripts/run-electron.js scripts/screenshot-simple.cjs   (add ?tab=duel / ?tab=tiers to the URL to open a tab)
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const { SHOT_URL: url, SHOT_OUT: out, SHOT_W: w = '1440', SHOT_H: h = '1000', SHOT_JS: js } = process.env
setTimeout(() => { console.error('timed out'); app.exit(2) }, 40000)
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: +w, height: +h, show: false, useContentSize: true, webPreferences: { backgroundThrottling: false } })
  win.loadURL(url)
  setTimeout(async () => {
    try {
      if (js) await win.webContents.executeJavaScript(js)
      await new Promise((r) => setTimeout(r, 2500))
      const img = await win.webContents.capturePage()
      fs.writeFileSync(out, img.toPNG())
      console.log('saved', out)
    } catch (e) { console.error('failed', e.message) }
    app.exit(0)
  }, 5000)
})
