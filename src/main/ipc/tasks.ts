import { ipcMain } from 'electron';
import type { Queue } from '../services/queue';
import type { AutoLikeParams, Job } from '../../shared/types';

export function registerTasksIPC(queue: Queue) {
  ipcMain.handle('tasks:list', async () => {
    return queue.list();
  });

  ipcMain.handle('tasks:get', async (_e, { id }: { id: string }) => {
    return queue.get(id) || null;
  });

  ipcMain.handle('tasks:createAutoLike', async (_e, { provider, alias, params }: { provider: string, alias: string, params: AutoLikeParams }) => {
    const job = queue.create('auto-like', provider as any, alias, params);
    return job;
  });

  ipcMain.handle('tasks:cancel', async (_e, { id }: { id: string }) => {
    queue.cancel(id);
    return true;
  });
}
