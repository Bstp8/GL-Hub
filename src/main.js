
const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog,
  screen
} = require('electron');

const gmail = require('./gmail');
const path = require('path');
const fs = require('fs');

try {
  require('electron-reload')(__dirname);
} catch (e) {}

const MAIN_W = 420;
const MAIN_H = 600;
const SIDE_W = 460;
const GAP = 12;

let mainWin = null;
let sideWin = null;

function baseOptions(extra) {
  return {
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    ...extra
  };
}

/* ---------- Fenêtre principale ---------- */

function createMainWindow() {
  mainWin = new BrowserWindow(
    baseOptions({ width: MAIN_W, height: MAIN_H })
  );

  mainWin.loadFile(path.join(__dirname, 'index.html'));

  mainWin.on('move', positionSide);

  mainWin.on('closed', () => {
    mainWin = null;

    if (sideWin && !sideWin.isDestroyed()) {
      sideWin.destroy();
    }
  });
}

/* ---------- Fenêtre latérale ---------- */

function positionSide() {
  if (!mainWin || !sideWin || sideWin.isDestroyed()) return;

  const b = mainWin.getBounds();
  const area = screen.getDisplayMatching(b).workArea;

  let x = b.x + b.width + GAP;

  if (x + SIDE_W > area.x + area.width) {
    x = b.x - SIDE_W - GAP;
  }

  sideWin.setBounds({
    x,
    y: b.y,
    width: SIDE_W,
    height: b.height
  });
}

function openSide(file, data) {
  if (!mainWin) return;

  if (sideWin && !sideWin.isDestroyed()) {
    sideWin.destroy();
  }

  const win = new BrowserWindow(
    baseOptions({
      width: SIDE_W,
      height: mainWin.getBounds().height,
      show: false
    })
  );

  sideWin = win;

  win.on('closed', () => {
    if (sideWin === win) sideWin = null;
  });

  positionSide();

  win.loadFile(path.join(__dirname, file));

  win.webContents.once('did-finish-load', () => {
    win.webContents.send('init-data', data || {});
    win.show();
  });
}

/* ---------- IPC fenêtres ---------- */

ipcMain.on('open-compose', (_e, data) => {
  openSide('compose.html', data);
});

ipcMain.on('open-mail', (_e, mail) => {
  openSide('mail.html', mail);
});

ipcMain.on('close-side', () => {
  if (sideWin && !sideWin.isDestroyed()) {
    sideWin.close();
  }
});

ipcMain.on('open-external', (_e, url) => {
  if (typeof url === 'string' && /^(https:|mailto:)/.test(url)) {
    shell.openExternal(url);
  }
});

/* ---------- Pièces jointes ---------- */

ipcMain.handle('pick-files', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);

  const res = await dialog.showOpenDialog(win, {
    title: 'Joindre des fichiers',
    properties: ['openFile', 'multiSelections']
  });

  if (res.canceled) return [];

  return res.filePaths.map((p) => ({
    name: path.basename(p),
    path: p,
    size: fs.statSync(p).size
  }));
});

/* ---------- Envoi Gmail ---------- */

ipcMain.handle('send-mail', async (_e, mail) => {
  try {
    await gmail.sendMail(mail);
    return { ok: true };
  } catch (error) {
    console.error('Gmail send error:', error);
    return {
      ok: false,
      error: error.message
    };
  }
});

/* ---------- GMAIL IPC ---------- */

ipcMain.handle('gmail-status', async () => {
  return gmail.status();
});

ipcMain.handle('gmail-connect', async () => {
  return gmail.connect();
});

ipcMain.handle('gmail-disconnect', async () => {
  return gmail.disconnect();
});

ipcMain.handle('gmail-list', async () => {
  return gmail.listInbox();
});

ipcMain.handle('gmail-mark-read', async (_e, id) => {
  return gmail.markRead(id);
});

ipcMain.handle('gmail-trash', async (_e, ids) => {
  return gmail.trash(ids);
});

/* ---------- Démarrage ---------- */

app.whenReady().then(() => {
  createMainWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
