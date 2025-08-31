import { api } from '../lib/ipc';
import { statusBadge } from '../components/StatusBadge';

export async function pageTasks(root: HTMLElement) {
  const jobs = await api.tasks.list();

  root.innerHTML = `
    <div class="card">
      <div class="flex items-center justify-between mb-3">
        <div class="text-sm font-medium">Tasks</div>
        <button id="refresh" class="btn">Refresh</button>
      </div>
      <table class="table">
        <thead><tr><th>ID</th><th>Kind</th><th>Provider</th><th>Alias</th><th>Status</th><th>Progress</th><th>Actions</th></tr></thead>
        <tbody id="rows">
          ${jobs.map(j => row(j)).join('')}
        </tbody>
      </table>
    </div>
  `;

  const rows = root.querySelector('#rows')! as HTMLElement;
  root.querySelector('#refresh')!.addEventListener('click', async ()=> {
    const latest = await api.tasks.list();
    rows.innerHTML = latest.map(j => row(j)).join('');
  });

  rows.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.cancel) {
      await api.tasks.cancel(t.dataset.cancel);
      const latest = await api.tasks.list();
      rows.innerHTML = latest.map(j => row(j)).join('');
    }
  });
}

function row(j: any): string {
  const prog = j.progress ? `${j.progress.done}/${j.progress.total ?? '?'}` : '-';
  const act = (j.status === 'queued' || j.status === 'running')
    ? `<button class="btn" data-cancel="${j.id}">Cancel</button>` : '';
  return `
    <tr>
      <td class="text-xs text-neutral-500">${j.id}</td>
      <td>${j.kind}</td>
      <td>${j.provider}</td>
      <td>${j.alias}</td>
      <td>${statusBadge(j.status)}</td>
      <td>${prog}</td>
      <td>${act}</td>
    </tr>
  `;
}
