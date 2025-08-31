import { registerSettingsIPC } from './settings';
import { registerProvidersIPC } from './providers';
import { registerTasksIPC } from './tasks';
import { registerAgentsIPC } from './agents';
import { registerSessionsIPC } from './sessions';
import type { Queue } from '../services/queue';

export function registerIPC(queue: Queue) {
  registerSettingsIPC();
  registerProvidersIPC();
  registerTasksIPC(queue);
  registerAgentsIPC();
  registerSessionsIPC();
}
