export class ApiREST {
  constructor(private baseUrl: string, private token?: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }
  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, '');
  }
  setAuth(token?: string) {
    this.token = token;
  }
  compilePersonaPrompt(agentId: string) {
    return this.req<{
      personaPrompt: string;
      personaModel: string;
      personaUpdatedAt: string;
    }>(`/api/v1/agents/${agentId}/compile-prompt`, { method: 'POST' });
  }

  proposeReplies(
    agentId: string,
    body: {
      tweetText: string;
      tweetAuthorHandle?: string;
      desiredCount?: number;
    }
  ) {
    return this.req<{
      candidates: {
        text: string;
        tone?: string;
        risk?: string;
        tags?: string[];
      }[];
      drafts: { id: string; content: string }[];
    }>(`/api/v1/agents/${agentId}/propose`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(await res.text());
    return (await res.json()) as T;
  }

  listAgents() {
    return this.req<Agent[]>('/api/v1/agents');
  }
  updateAgent(id: string, patch: Partial<AgentUpdate>) {
    console.log('updateAgent', id, patch);
    return this.req<Agent>(`/api/v1/agents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }
}

/* shared shapes mirrored locally; keep in sync with your API */
export type Agent = {
  id: string;
  name: string;
  description?: string | null;
  basePrompt: string;
  model: string;
  temperature: number; // x10 int in DB
  hashtags: string[];
  affiliateLinkTemplate?: string | null;
  postingAlias?: string | null; // <— binding to bot alias
  createdAt: string | Date;
};
export type AgentUpdate = {
  name?: string;
  description?: string;
  basePrompt?: string;
  model?: string;
  temperature?: number;
  hashtags?: string[];
  affiliateLinkTemplate?: string | null;
  postingAlias?: string | null;
};
