import { api } from '../lib/ipc';

export async function pageAutomations(root: HTMLElement) {
  const s = await api.settings.get();
  const providers = await api.providers.list();
  const aliases = s.bots || [];

  root.innerHTML = `
    <div class="grid grid-cols-1 gap-4">
      <div class="card">
        <div class="font-medium mb-2">Auto Like</div>
        <form id="likeForm" class="grid grid-cols-2 gap-3">
          <div>
            <label class="label">Provider</label>
            <select class="input" name="provider">
              ${providers.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label">Alias</label>
            <select class="input" name="alias">
              ${aliases.map(a => `<option>${a}</option>`).join('')}
            </select>
          </div>
          <div class="col-span-2">
            <label class="label">Query</label>
            <input class="input" name="query" placeholder="home | following | search query"/>
          </div>
          <div>
            <label class="label">Max actions</label>
            <input class="input" name="maxActions" type="number" value="10" min="1"/>
          </div>
          <div class="flex gap-2">
            <div>
              <label class="label">Min delay (ms)</label>
              <input class="input" name="minDelayMs" type="number" value="2000"/>
            </div>
            <div>
              <label class="label">Max delay (ms)</label>
              <input class="input" name="maxDelayMs" type="number" value="6000"/>
            </div>
          </div>
          <div class="col-span-2">
            <button class="btn btn-primary" type="submit">Start</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const likeForm = root.querySelector('#likeForm') as HTMLFormElement;
  likeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(likeForm);
    const input = {
      provider: String(fd.get('provider')),
      alias: String(fd.get('alias')),
      params: {
        query: String(fd.get('query') || 'home'),
        maxActions: Number(fd.get('maxActions') || 10),
        minDelayMs: Number(fd.get('minDelayMs') || 2000),
        maxDelayMs: Number(fd.get('maxDelayMs') || 6000),
      },
    };
    await api.tasks.createAutoLike(input);
    location.hash = '/tasks';
  });
}
