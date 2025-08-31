import { api } from '../lib/ipc';

export async function pageAliases(root: HTMLElement) {
  const s = await api.settings.get();
  const providers = await api.providers.list();
  const aliases: string[] = s.bots || [];

  root.innerHTML = `
    <div class="card space-y-4">
      <div class="flex items-center justify-between">
        <div class="text-sm font-medium">Aliases</div>
        <form id="add" class="flex gap-2">
          <input class="input" name="alias" placeholder="new-alias"/>
          <button class="btn btn-primary" type="submit">Add</button>
        </form>
      </div>
      <table class="table">
        <thead><tr><th>Alias</th><th>Provider</th><th>Session</th><th></th></tr></thead>
        <tbody id="rows">
          ${aliases.map((a) => row(a, providers[0]?.id || 'x')).join('')}
        </tbody>
      </table>
    </div>
  `;

  const rows = root.querySelector('#rows') as HTMLElement;

  (root.querySelector('#add') as HTMLFormElement).addEventListener(
    'submit',
    async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target as HTMLFormElement);
      const alias = String(fd.get('alias') || '').trim();
      if (!alias) return;
      const next = Array.from(new Set([...(s.bots || []), alias]));
      await api.settings.update({ bots: next });
      location.hash = '/aliases';
    }
  );

  rows.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.login) {
      const alias = t.dataset.login!;
      const sel = rows.querySelector(
        `#prov-${css(alias)}`
      ) as HTMLSelectElement;
      await api.sessions.ensure({ provider: sel.value, alias });
      alert(`Session ensured for ${alias} (${sel.value}).`);
    } else if (t.dataset.remove) {
      const alias = t.dataset.remove!;
      const next = (s.bots || []).filter((x) => x !== alias);
      await api.settings.update({ bots: next });
      location.hash = '/aliases';
    }
  });

  function row(a: string, defaultProv: string) {
    return `
      <tr>
        <td>${a}</td>
        <td>
          <select class="input" id="prov-${css(a)}">
            ${providers
              .map(
                (p) =>
                  `<option value="${p.id}" ${
                    p.id === defaultProv ? 'selected' : ''
                  }>${p.name}</option>`
              )
              .join('')}
          </select>
        </td>
        <td><button class="btn" data-login="${a}">Log in / Ensure</button></td>
        <td><button class="btn" data-remove="${a}">Remove</button></td>
      </tr>`;
  }
  function css(s: string) {
    return s.replace(/[^a-z0-9_-]/gi, '_');
  }
}
