import type {
  AutoLikeParams,
  Job,
  ProviderInfo,
  Settings,
  Agent,
  AgentUpdate,
} from '../shared/types';

export interface DesktopAPI {
  settings: {
    get(): Promise<Settings>;
    update(patch: Partial<Settings>): Promise<Settings>;
  };
  providers: {
    list(): Promise<ProviderInfo[]>;
  };
  tasks: {
    list(): Promise<Job[]>;
    get(id: string): Promise<Job | null>;
    createAutoLike(input: {
      provider: string;
      alias: string;
      params: AutoLikeParams;
    }): Promise<Job>;
    cancel(id: string): Promise<boolean>;
  };
  agents: {
    list(): Promise<Agent[]>;
    create(input: Omit<Agent, 'id'>): Promise<Agent>;
    update(input: AgentUpdate): Promise<Agent>;
    remove(id: string): Promise<boolean>;
  };
  sessions: {
    ensure(input: { provider: string; alias: string }): Promise<boolean>;
  };
}
