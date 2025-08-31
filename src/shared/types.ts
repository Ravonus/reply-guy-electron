// Shared, renderer-safe types

export type ProviderId = 'x' | 'bluesky' | 'farcaster' | 'custom';

export type Settings = {
  /** WebSocket server base URL (optional) */
  wsUrl?: string;
  /** Auth token */
  wsToken?: string;
  /** Workspace room identifier */
  workspaceId?: string;
  /** List of bot aliases (each maps to an Electron session partition) */
  bots: string[];
  /** Optional REST API for your backend */
  apiUrl?: string;
  apiToken?: string;
};

export type Agent = {
  id: string;
  name: string;
  model: string;
  system?: string;
  temperature?: number;
};
export type AgentCreate = Omit<Agent, 'id'>;
export type AgentUpdate = Partial<Omit<Agent, 'id'>> & { id: string };

export type JobKind = 'auto-like';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'canceled';

export type JobBase = {
  id: string;
  kind: JobKind;
  provider: ProviderId;
  alias: string; // which local session/bot to use
  createdAt: number;
  updatedAt: number;
  status: JobStatus;
  logs: string[];
  progress?: { done: number; total?: number };
  params: Record<string, any>;
  error?: string;
};

export type AutoLikeParams = {
  query?: string; // search query or 'home'/'following'
  maxActions: number;
  minDelayMs: number;
  maxDelayMs: number;
};

export type Job = JobBase;

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  capabilities: ('like' | 'follow' | 'reply' | 'scrape')[];
  configured: boolean;
};
