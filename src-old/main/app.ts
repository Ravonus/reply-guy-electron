import { app } from 'electron';
import { createMainWindow } from './windows/createMainWindow';
import { registerIPC } from './ipc';
import { Queue } from './services/queue';

let mainWin: Electron.BrowserWindow | null = null;
const queue = new Queue();

app.whenReady().then(() => {
  mainWin = createMainWindow();
  registerIPC(queue);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWin === null) mainWin = createMainWindow();
});
