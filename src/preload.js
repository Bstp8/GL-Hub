const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openExternal: (url) => ipcRenderer.send('open-external', url),

  // fenêtres latérales
  openCompose: (data) => ipcRenderer.send('open-compose', data),
  openMail: (mail) => ipcRenderer.send('open-mail', mail),
  closeSide: () => ipcRenderer.send('close-side'),
  onInit: (cb) => ipcRenderer.on('init-data', (_e, data) => cb(data)),

  // rédaction
  pickFiles: () => ipcRenderer.invoke('pick-files'),
  sendMail: (mail) => ipcRenderer.invoke('send-mail', mail),

  // Gmail
  gmail: {
    status: () => ipcRenderer.invoke('gmail-status'),
    connect: () => ipcRenderer.invoke('gmail-connect'),
    disconnect: () => ipcRenderer.invoke('gmail-disconnect'),
    list: () => ipcRenderer.invoke('gmail-list'),
    markRead: (id) => ipcRenderer.invoke('gmail-mark-read', id),
    trash: (ids) => ipcRenderer.invoke('gmail-trash', ids)
  }
});