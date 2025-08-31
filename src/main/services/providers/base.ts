import type { ProviderId } from '../../../shared/types';

export interface Provider {
  id: ProviderId;
  name: string;
  capabilities: ('like'|'follow'|'reply'|'scrape')[];

  ensureSession(alias: string): Promise<void>;
  like(alias: string, targetId: string): Promise<'ok'|'already'|'rate_limited'>;

  // Optional: generator to enumerate targets (e.g., from search or timeline)
  fetchLikeTargets?(alias: string, params: Record<string, any>): AsyncGenerator<string>;
}
