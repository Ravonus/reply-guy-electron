import type { AutoLikeParams, Job, ProviderInfo, Settings } from '../shared/types';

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
    createAutoLike(input: { provider: string; alias: string; params: AutoLikeParams }): Promise<Job>;
    cancel(id: string): Promise<boolean>;
  };
}
