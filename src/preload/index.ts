import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopAPI } from './types';

const api: DesktopAPI = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', { patch }),
  },
  providers: { list: () => ipcRenderer.invoke('providers:list') },
  tasks: {
    list: () => ipcRenderer.invoke('tasks:list'),
    get: (id) => ipcRenderer.invoke('tasks:get', { id }),
    createAutoLike: ({ provider, alias, params }) =>
      ipcRenderer.invoke('tasks:createAutoLike', { provider, alias, params }),
    cancel: (id) => ipcRenderer.invoke('tasks:cancel', { id }),
  },
  // NEW:
  agents: {
    list: () => ipcRenderer.invoke('agents:list'),
    create: (input) => ipcRenderer.invoke('agents:create', input),
    update: (input) => ipcRenderer.invoke('agents:update', input),
    remove: (id) => ipcRenderer.invoke('agents:remove', { id }),
  },
  sessions: {
    ensure: (input) => ipcRenderer.invoke('sessions:ensure', input),
  },
};

declare global {
  interface Window {
    api: DesktopAPI;
  }
}
contextBridge.exposeInMainWorld('api', api);
