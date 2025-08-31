import { ipcMain } from 'electron';
import { getProvider } from '../services/providers';

export function registerSessionsIPC() {
  ipcMain.handle(
    'sessions:ensure',
    async (_e, { provider, alias }: { provider: string; alias: string }) => {
      const p = getProvider(provider);
      await p.ensureSession(alias);
      return true;
    }
  );
}
