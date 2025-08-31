import { ipcMain } from 'electron';
import store from '../store';
import type { Settings } from '../../shared/types';

export function registerSettingsIPC() {
  ipcMain.handle('settings:get', async () => {
    const val = store.store;
    return val as Settings;
  });

  ipcMain.handle('settings:update', async (_e, { patch }: { patch: Partial<Settings> }) => {
    for (const [k,v] of Object.entries(patch)) {
      // @ts-ignore
      store.set(k, v);
    }
    return store.store as Settings;
  });
}
