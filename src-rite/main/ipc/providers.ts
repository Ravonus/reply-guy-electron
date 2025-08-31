import { ipcMain } from 'electron';
import { listProviders } from '../services/providers';

export function registerProvidersIPC() {
  ipcMain.handle('providers:list', async () => {
    return listProviders().map(p => ({
      id: p.id,
      name: p.name,
      capabilities: p.capabilities,
      configured: true, // naive: call p.ensureSession on demand
    }));
  });
}
