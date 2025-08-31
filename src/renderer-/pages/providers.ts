import { api } from '../lib/ipc';

export async function pageProviders(root: HTMLElement) {
  const list = await api.providers.list();
  root.innerHTML = `
    <div class="grid grid-cols-1 gap-4">
      ${list.map(p => `
        <div class="card flex items-center justify-between">
          <div>
            <div class="font-medium">${p.name}</div>
            <div class="text-xs text-neutral-500">Capabilities: ${p.capabilities.join(', ')}</div>
          </div>
          <div>${p.configured ? '<span class="badge badge-ok">Configured</span>' : '<span class="badge">Not configured</span>'}</div>
        </div>
      `).join('')}
    </div>
  `;
}
