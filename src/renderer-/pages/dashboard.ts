import { api } from '../lib/ipc';
import { statusBadge } from '../components/StatusBadge';

export async function pageDashboard(root: HTMLElement) {
  const jobs = await api.tasks.list();
  const counts = jobs.reduce((acc, j)=> {
    acc[j.status] = (acc[j.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  root.innerHTML = `
    <div class="grid grid-cols-3 gap-4">
      ${['queued','running','succeeded','failed','canceled'].map(s => `
        <div class="card">
          <div class="text-sm text-neutral-500 mb-1">${s}</div>
          <div class="text-2xl font-semibold">${counts[s] || 0}</div>
        </div>
      `).join('')}
    </div>

    <div class="mt-6 card">
      <div class="text-sm font-medium mb-3">Recent tasks</div>
      <table class="table">
        <thead><tr><th>Kind</th><th>Provider</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>
          ${jobs.slice(0,8).map(j => `
            <tr>
              <td>${j.kind}</td>
              <td>${j.provider}</td>
              <td>${statusBadge(j.status)}</td>
              <td>${new Date(j.createdAt).toLocaleString()}</td>
            </tr>
          `).join('') || '<tr><td colspan="4" class="py-4 text-neutral-500">No tasks yet.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}
