import Store from 'electron-store';
import type { Settings } from '../shared/types';

export type DesktopSettings = Settings;

const store = new Store<DesktopSettings>({
  name: 'settings',
  defaults: {
    wsUrl: process.env.WS_URL,
    wsToken: process.env.WS_TOKEN,
    workspaceId: process.env.WORKSPACE_ID,
    bots: [],
    apiUrl: process.env.API_URL,
    apiToken: process.env.API_TOKEN,
  },
});

export default store;
