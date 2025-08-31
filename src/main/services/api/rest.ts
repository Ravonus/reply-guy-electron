export class ApiREST {
  constructor(private baseUrl: string, private token?: string) {
    this.baseUrl = (baseUrl || '').replace(/\/$/, '');
  }
  setBaseUrl(url: string) {
    this.baseUrl = (url || '').replace(/\/$/, '');
  }
  setAuth(token?: string) {
    this.token = token;
  }

  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(this.token
          ? {
              authorization: /^Bearer\s/i.test(this.token)
                ? this.token
                : `Bearer ${this.token}`,
            }
          : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json() as Promise<T>;
  }

  listAgents() {
    return this.req<Agent[]>('/api/v1/agents');
  }
  updateAgent(id: string, patch: Partial<AgentUpdate>) {
    return this.req<Agent>(`/api/v1/agents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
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
}

export type Agent = {
  id: string;
  name: string;
  description?: string | null;
  basePrompt: string;
  model: string;
  temperature: number;
  hashtags: string[];
  affiliateLinkTemplate?: string | null;
  postingAlias?: string | null;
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
