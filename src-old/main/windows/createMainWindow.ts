// src/main/windows/createMainWindow.ts
import { BrowserWindow, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_TITLE } from '../config/env';

// ESM-safe dirname (avoid duplicate "__dirname" issues when bundling)
const DIRNAME = path.dirname(fileURLToPath(import.meta.url));

export function createMainWindow() {
  const preload = path.join(DIRNAME, '../../preload/index.cjs');
  const win = new BrowserWindow({
    width: 1200,
    height: 900,
    title: APP_TITLE,
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // electron-vite injects this when the renderer dev server is running
  const DEV_URL = process.env['ELECTRON_RENDERER_URL'];
  const PROD_HTML = path.join(DIRNAME, '../../renderer/index.html');

  if (DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(PROD_HTML);
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  return win;
}
