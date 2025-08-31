import { ipcMain } from 'electron';
import Store from 'electron-store';
import type { Agent, AgentCreate, AgentUpdate } from '../../shared/types';
import { listAgents } from '../services/api/agents';

type AgentsShape = { agents: Record<string, Agent> };
const store = new Store<AgentsShape>({
  name: 'agents',
  defaults: { agents: {} },
});

async function all(): Promise<Agent[]> {
  return await listAgents();
}
function put(a: Agent) {
  const map = store.get('agents') || {};
  map[a.id] = a;
  store.set('agents', map);
}
function del(id: string) {
  const map = store.get('agents') || {};
  delete map[id];
  store.set('agents', map);
}

export function registerAgentsIPC() {
  ipcMain.handle('agents:list', () => all());

  ipcMain.handle('agents:create', (_e, input: AgentCreate) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const agent: Agent = {
      id,
      name: input.name,
      model: input.model,
      system: input.system ?? '',
      temperature: input.temperature ?? 1,
    };
    put(agent);
    return agent;
  });

  ipcMain.handle('agents:update', async (_e, input: AgentUpdate) => {
    const cur = await all().then((list) => list.find((a) => a.id === input.id));
    if (!cur) throw new Error('Agent not found');
    const updated: Agent = { ...cur, ...input };
    put(updated);
    return updated;
  });

  ipcMain.handle('agents:remove', (_e, { id }: { id: string }) => {
    del(id);
    return true;
  });
}
