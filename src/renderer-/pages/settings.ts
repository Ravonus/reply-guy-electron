import { api } from '../lib/ipc';

export async function pageSettings(root: HTMLElement) {
  const s = await api.settings.get();
  root.innerHTML = `
    <form class="card space-y-3" id="form">
      <div>
        <label class="label">Workspace ID</label>
        <input class="input" name="workspaceId" value="${s.workspaceId ?? ''}" placeholder="dev-workspace"/>
      </div>
      <div>
        <label class="label">Bots (aliases, comma separated)</label>
        <input class="input" name="bots" value="${(s.bots || []).join(', ')}" placeholder="main, alt1, alt2"/>
      </div>
      <div class="flex gap-2">
        <button class="btn" type="submit">Save</button>
      </div>
    </form>
  `;

  const form = root.querySelector('#form') as HTMLFormElement;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const bots = String(fd.get('bots') || '').split(',').map(s => s.trim()).filter(Boolean);
    const patch = { workspaceId: String(fd.get('workspaceId') || ''), bots };
    await api.settings.update(patch);
    alert('Saved.');
  });
}
