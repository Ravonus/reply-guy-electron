import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopAPI } from './types';
import type { AutoLikeParams, Job, ProviderInfo, Settings } from '../shared/types';

const api: DesktopAPI = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', { patch }),
  },
  providers: {
    list: () => ipcRenderer.invoke('providers:list'),
  },
  tasks: {
    list: () => ipcRenderer.invoke('tasks:list'),
    get: (id) => ipcRenderer.invoke('tasks:get', { id }),
    createAutoLike: ({ provider, alias, params }) => ipcRenderer.invoke('tasks:createAutoLike', { provider, alias, params }),
    cancel: (id) => ipcRenderer.invoke('tasks:cancel', { id }),
  },
};

declare global {
  interface Window {
    api: DesktopAPI;
  }
}

contextBridge.exposeInMainWorld('api', api);
