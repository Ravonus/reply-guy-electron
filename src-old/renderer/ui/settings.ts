// src/renderer/ui/settings.ts
import type { Settings } from '../../shared/types';
import { escapeHtml } from '../index';

export function renderSettings(
  settings: Settings,
  onReload: () => Promise<void>
) {
  const wrap = document.createElement('section');
  wrap.className = 'card p-5 space-y-3';
  wrap.innerHTML = `
    <h2 class="font-medium">Settings</h2>
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <label class="label">WS URL</label>
        <input id="wsUrl" class="input" value="${escapeHtml(settings.wsUrl)}" />
      </div>
      <div>
        <label class="label">WS Token</label>
        <input id="wsToken" class="input" value="${escapeHtml(
          settings.wsToken
        )}" />
      </div>
      <div>
        <label class="label">Workspace ID</label>
        <input id="workspaceId" class="input" value="${escapeHtml(
          settings.workspaceId
        )}" />
      </div>
      <div>
        <label class="label">API URL</label>
        <input id="apiUrl" class="input" value="${escapeHtml(
          settings.apiUrl
        )}" />
      </div>
    </div>

    <div class="flex flex-wrap gap-2">
      <button id="saveSettings" class="btn btn-primary">Save</button>
      <button id="getDevToken" class="btn">Get Dev Token</button>
      <button id="manageAliases" class="btn">Manage bot aliases</button>
    </div>

    <div class="mt-3">
      <div class="label mb-2">Aliases</div>
      <ul id="botList" class="flex flex-wrap gap-2"></ul>
    </div>
  `;

  // Chips preview
  const botList = wrap.querySelector('#botList') as HTMLUListElement;
  botList.innerHTML =
    (settings.bots || [])
      .map(
        (b) => `<li class="px-2 py-1 border rounded-md">${escapeHtml(b)}</li>`
      )
      .join('') || `<li class="text-sm text-neutral-500">No bots yet</li>`;

  // Save settings
  (wrap.querySelector('#saveSettings') as HTMLButtonElement).addEventListener(
    'click',
    async () => {
      const next: Partial<Settings> = {
        wsUrl: (wrap.querySelector('#wsUrl') as HTMLInputElement).value.trim(),
        wsToken: (
          wrap.querySelector('#wsToken') as HTMLInputElement
        ).value.trim(),
        workspaceId: (
          wrap.querySelector('#workspaceId') as HTMLInputElement
        ).value.trim(),
        apiUrl: (
          wrap.querySelector('#apiUrl') as HTMLInputElement
        ).value.trim(),
      };
      await window.desktopAPI.updateSettings(next);
      await window.desktopAPI.refreshApiToken();
      await onReload();
    }
  );

  // Fetch dev token
  (wrap.querySelector('#getDevToken') as HTMLButtonElement).addEventListener(
    'click',
    async () => {
      const ok = await window.desktopAPI.refreshApiToken();
      alert(
        ok
          ? 'Token fetched'
          : 'Token fetch failed (check /api/v1/auth/dev-token)'
      );
    }
  );

  // Alias manager (modal)
  (wrap.querySelector('#manageAliases') as HTMLButtonElement).addEventListener(
    'click',
    () => openAliasManager(settings, onReload)
  );

  return wrap;
}

/* ---------------- Alias Manager Modal ---------------- */
function openAliasManager(settings: Settings, onReload: () => Promise<void>) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';

  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-lg w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">Bot Aliases</h3>
        <button class="btn" data-close>Close</button>
      </div>

      <div>
        <div class="label mb-2">Existing</div>
        <ul data-list class="space-y-2">
          ${
            (settings.bots || [])
              .map(
                (a) => `
              <li class="flex items-center justify-between border rounded-md px-3 py-2">
                <span>${escapeHtml(a)}</span>
                <button class="btn" data-remove="${escapeHtml(
                  a
                )}">Remove</button>
              </li>
            `
              )
              .join('') ||
            `<li class="text-sm text-neutral-500">No aliases yet</li>`
          }
        </ul>
      </div>

      <div class="mt-2">
        <div class="label">Add new alias</div>
        <div class="flex gap-2 mt-1">
          <input data-new alias placeholder="e.g. botA" class="input flex-1" />
          <button class="btn btn-primary" data-add>Add</button>
        </div>
        <p class="text-xs text-neutral-500 mt-1">Letters, numbers, underscore; 1–20 chars.</p>
      </div>
    </div>
  `;

  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });

  const listEl = wrap.querySelector('[data-list]') as HTMLUListElement;
  const inputEl = wrap.querySelector('[data-new]') as HTMLInputElement;
  const addBtn = wrap.querySelector('[data-add]') as HTMLButtonElement;

  // helpers
  const valid = (s: string) => /^[A-Za-z0-9_]{1,20}$/.test(s);
  const renderList = (aliases: string[]) => {
    listEl.innerHTML = aliases.length
      ? aliases
          .map(
            (a) => `
            <li class="flex items-center justify-between border rounded-md px-3 py-2">
              <span>${escapeHtml(a)}</span>
              <button class="btn" data-remove="${escapeHtml(a)}">Remove</button>
            </li>
          `
          )
          .join('')
      : `<li class="text-sm text-neutral-500">No aliases yet</li>`;
  };

  // state copy
  let aliases = [...(settings.bots || [])];

  // add alias
  const add = async () => {
    const val = (inputEl.value || '').trim();
    if (!valid(val)) {
      alert('Alias must be 1–20 chars (letters, numbers, underscore).');
      return;
    }
    if (aliases.includes(val)) {
      alert('Alias already exists.');
      return;
    }
    aliases.push(val);
    aliases = Array.from(new Set(aliases));
    renderList(aliases);
    inputEl.value = '';
    await window.desktopAPI.updateSettings({ bots: aliases });
    await onReload();
  };

  addBtn.addEventListener('click', add);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void add();
    }
  });

  // remove alias
  listEl.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const rem = t.getAttribute('data-remove');
    if (!rem) return;
    aliases = aliases.filter((a) => a !== rem);
    renderList(aliases);
    await window.desktopAPI.updateSettings({ bots: aliases });
    await onReload();
  });

  document.body.appendChild(wrap);
}
