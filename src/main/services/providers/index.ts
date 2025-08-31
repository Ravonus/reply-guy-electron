import type { Provider } from './base';
import { XProvider } from './x';

const providers: Provider[] = [XProvider];

export function listProviders() { return providers; }

export function getProvider(id: string): Provider {
  const p = providers.find(p => p.id === id);
  if (!p) throw new Error(`Unknown provider: ${id}`);
  return p;
}
