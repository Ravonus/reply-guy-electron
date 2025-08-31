import { registerSettingsIPC } from './settings';
import { registerProvidersIPC } from './providers';
import { registerTasksIPC } from './tasks';
import type { Queue } from '../services/queue';

export function registerIPC(queue: Queue) {
  registerSettingsIPC();
  registerProvidersIPC();
  registerTasksIPC(queue);
}
