const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('banpickDesktop', {
  fetchStats: () => ipcRenderer.invoke('stats:fetch'),
})
