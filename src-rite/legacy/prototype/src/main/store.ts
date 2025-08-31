import Store from 'electron-store';

export type DesktopSettings = {
  wsUrl: string;
  wsToken: string;
  workspaceId: string;
  bots: string[];
  apiUrl: string; // NEW: Next API base URL
  apiToken?: string; // NEW: cached dev JWT
};

const store = new Store<DesktopSettings>({
  name: 'settings',
  defaults: {
    wsUrl: process.env.WS_URL ?? 'http://localhost:8787',
    wsToken: process.env.WS_TOKEN ?? 'dev-token',
    workspaceId: process.env.WORKSPACE_ID ?? 'dev-workspace',
    bots: [],
    apiUrl: process.env.API_URL ?? 'http://localhost:3000',
    apiToken: process.env.API_TOKEN, // optional env seed
  },
});

export default store;
