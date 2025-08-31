import type { Agent, AgentCreate, AgentUpdate } from '../../../shared/types';
import { apiGet, apiPost, apiPatch, apiDelete } from './client';

const AGENTS_BASE = '/api/v1/agents';

export async function listAgents(): Promise<Agent[]> {
  return apiGet<Agent[]>(AGENTS_BASE);
}

export async function createAgent(input: AgentCreate): Promise<Agent> {
  return apiPost<Agent>(AGENTS_BASE, input);
}

export async function updateAgent(input: AgentUpdate): Promise<Agent> {
  const { id, ...patch } = input;
  return apiPatch<Agent>(`${AGENTS_BASE}/${encodeURIComponent(id)}`, patch);
}

export async function removeAgent(id: string): Promise<boolean> {
  return apiDelete(`${AGENTS_BASE}/${encodeURIComponent(id)}`);
}
