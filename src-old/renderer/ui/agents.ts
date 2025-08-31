// agents-desktop/src/renderer/ui/agents.ts
import type { Settings, Agent, AgentUpdate } from '../../shared/types';
import { escapeHtml } from '../index';
import { EDEN_MODELS, DEFAULT_MODEL } from '../constants/models';
import { openAIReplyForAlias } from './aiReply';
import { openFollowDialog } from './follow';

/* ---------------------------- helpers ---------------------------- */

function modelSelectHTML(current: string) {
  return `
    <select class="input agent-model">
      ${EDEN_MODELS.map(
        (group) => `
        <optgroup label="${escapeHtml(group.provider)}">
          ${group.options
            .map(
              (o) => `
            <option value="${escapeHtml(o.value)}" ${
                current === o.value ? 'selected' : ''
              }>
              ${escapeHtml(o.label)}
            </option>
          `
            )
            .join('')}
        </optgroup>`
      ).join('')}
    </select>`;
}

/* ------------------------- public renderer ------------------------ */

export async function renderAgents(
  settings: Settings,
  agents: Agent[],
  onReload: () => Promise<void>
) {
  const section = document.createElement('section');
  section.className = 'card p-5';

  section.innerHTML = `
    <div class="flex items-center justify-between mb-3">
      <h2 class="font-medium">Agents</h2>
      <button id="refreshAgents" class="btn">Refresh</button>
    </div>
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="text-left text-neutral-600">
          <tr>
            <th class="py-2 pr-3">Agent</th>
            <th class="py-2 pr-3">Model</th>
            <th class="py-2 pr-3">Posting Alias</th>
            <th class="py-2 pr-3">Actions</th>
          </tr>
        </thead>
        <tbody id="agentRows"></tbody>
      </table>
    </div>
  `;

  (
    section.querySelector('#refreshAgents') as HTMLButtonElement
  ).addEventListener('click', onReload);

  const rows = section.querySelector('#agentRows') as HTMLTableSectionElement;

  rows.innerHTML =
    agents
      .map((a) => {
        const aliasOpts =
          (settings.bots || [])
            .map(
              (b) =>
                `<option value="${escapeHtml(b)}" ${
                  a.postingAlias === b ? 'selected' : ''
                }>${escapeHtml(b)}</option>`
            )
            .join('') + `<option value="__new__">➕ New alias</option>`;

        return `
      <tr class="border-t align-top" data-agent="${a.id}">
        <td class="py-2 pr-3">
          <div class="font-medium">${escapeHtml(a.name)}</div>
          <div class="text-xs text-neutral-500">${escapeHtml(
            a.description ?? ''
          )}</div>
          <button class="btn mt-2" data-edit="${a.id}">Edit</button>
          <div class="mt-2 hidden" data-editor="${a.id}">
            <label class="label mt-2">Name</label>
            <input class="input agent-name" value="${escapeHtml(a.name)}" />
            <label class="label mt-2">Description</label>
            <textarea class="input agent-desc" rows="2">${escapeHtml(
              a.description ?? ''
            )}</textarea>
            <label class="label mt-2">Base Prompt</label>
            <textarea class="input agent-prompt" rows="6">${escapeHtml(
              (a as any).basePrompt ?? ''
            )}</textarea>
            <label class="label mt-2">Model</label>
            ${modelSelectHTML(a.model || DEFAULT_MODEL)}
            <div class="flex gap-2 mt-2">
              <button class="btn btn-primary" data-saveagent="${
                a.id
              }">Save Agent</button>
              <button class="btn" data-cancelagent="${a.id}">Cancel</button>
            </div>
          </div>
        </td>

        <td class="py-2 pr-3 text-neutral-700">${escapeHtml(a.model)}</td>

        <td class="py-2 pr-3">
          <div class="flex items-center gap-2">
            <select class="input" data-alias-for="${a.id}">${aliasOpts}</select>
            <button class="btn" data-savealias="${a.id}">Save</button>
          </div>
        </td>

        <td class="py-2 pr-3">
          <div class="flex flex-wrap gap-2">
            <button class="btn" data-login="${a.id}">Open Login</button>
            <button class="btn" data-home="${a.id}">Open Home</button>
            <button class="btn btn-primary" data-compose="${
              a.id
            }">Compose Test</button>
            <button class="btn" data-gen="${a.id}">AI Reply</button>
            <button class="btn" data-compile="${
              a.id
            }">🧠 Generate Prompt</button>
            <button class="btn" data-viewp="${a.id}">View / Edit SYSTEM</button>
            <button class="btn" data-follow="${a.id}">Auto Follow</button>
          </div>
        </td>
      </tr>`;
      })
      .join('') ||
    `<tr><td colspan="4" class="py-3 text-sm text-neutral-500">No agents found</td></tr>`;

  /* ----------------------- delegated handlers ----------------------- */
  rows.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (!(t instanceof HTMLElement)) return;

    const row = t.closest('tr[data-agent]') as HTMLTableRowElement | null;
    if (!row) return;
    const agentId = row.getAttribute('data-agent')!;

    // Toggle editor
    if (t.matches(`[data-edit="${agentId}"]`)) {
      const ed = row.querySelector(
        `[data-editor="${agentId}"]`
      ) as HTMLDivElement;
      ed.classList.toggle('hidden');
      return;
    }
    if (t.matches(`[data-cancelagent="${agentId}"]`)) {
      const ed = row.querySelector(
        `[data-editor="${agentId}"]`
      ) as HTMLDivElement;
      ed.classList.add('hidden');
      return;
    }

    // Save Agent (name/model/basePrompt/description)
    if (t.matches(`[data-saveagent="${agentId}"]`)) {
      const ed = row.querySelector(
        `[data-editor="${agentId}"]`
      ) as HTMLDivElement;
      const name = (
        ed.querySelector('.agent-name') as HTMLInputElement
      ).value.trim();
      const desc = (
        ed.querySelector('.agent-desc') as HTMLTextAreaElement
      ).value.trim();
      const prompt = (
        ed.querySelector('.agent-prompt') as HTMLTextAreaElement
      ).value.trim();
      const modelSel = ed.querySelector('.agent-model') as HTMLSelectElement;

      const patch: AgentUpdate = {
        name: name || undefined,
        description: desc || undefined,
        basePrompt: prompt || undefined,
        model: modelSel.value || undefined,
      };
      await window.desktopAPI.updateAgent(agentId, patch);
      alert('Agent updated ✅');
      await onReload();
      return;
    }

    // Save alias (supports inline "➕ New alias")
    if (t.matches(`[data-savealias="${agentId}"]`)) {
      const sel = row.querySelector(
        `[data-alias-for="${agentId}"]`
      ) as HTMLSelectElement;
      if (sel.value === '__new__') {
        openAliasQuickAddDialog(settings, async (newAlias) => {
          const set = new Set([...(settings.bots || []), newAlias]);
          await window.desktopAPI.updateSettings({ bots: [...set] });
          await onReload();
        });
        return;
      }
      await window.desktopAPI.updateAgent(agentId, {
        postingAlias: sel.value || null,
      });
      alert('Alias saved');
      return;
    }

    // Open windows
    if (t.matches(`[data-login="${agentId}"]`)) {
      const sel = row.querySelector(
        `[data-alias-for="${agentId}"]`
      ) as HTMLSelectElement;
      if (!sel?.value) return alert('Pick a posting alias first');
      await window.desktopAPI.openBot(sel.value, 'https://x.com/login');
      return;
    }
    if (t.matches(`[data-home="${agentId}"]`)) {
      const sel = row.querySelector(
        `[data-alias-for="${agentId}"]`
      ) as HTMLSelectElement;
      if (!sel?.value) return alert('Pick a posting alias first');
      await window.desktopAPI.openBot(sel.value, 'https://x.com/home');
      return;
    }

    // Compose test (modal)
    if (t.matches(`[data-compose="${agentId}"]`)) {
      const sel = row.querySelector(
        `[data-alias-for="${agentId}"]`
      ) as HTMLSelectElement;
      if (!sel?.value) return alert('Pick a posting alias first');
      openComposeDialog({
        alias: sel.value,
        onSubmit: async ({ text, replyToId }) => {
          await window.desktopAPI.composeBot(sel.value, text, replyToId);
          alert('Inserted. Finish the post in the bot window.');
        },
      });
      return;
    }

    // AI Reply (modal → propose → picker → insert)
    if (t.matches(`[data-gen="${agentId}"]`)) {
      const sel = row.querySelector(
        `[data-alias-for="${agentId}"]`
      ) as HTMLSelectElement;
      if (!sel?.value) return alert('Pick a posting alias first');
      await openAIReplyForAlias(sel.value, {
        selectedAgentId: agentId,
        desiredCount: 4,
      });
      return;
    }

    // Compile prompt (modal: edit basePrompt & model, preview/save)
    if (t.matches(`[data-compile="${agentId}"]`)) {
      const agent = agents.find((a) => a.id === agentId)!;
      openCompileDialog(agent, onReload);
      return;
    }

    // View / Edit SYSTEM prompt (editable & save)
    if (t.matches(`[data-viewp="${agentId}"]`)) {
      const fresh = (await window.desktopAPI.listAgents()) as any[];
      const agent =
        fresh.find((x) => x.id === agentId) ||
        agents.find((x) => x.id === agentId);
      if (!agent) return;
      await openEditPersonaDialog(agent);
      return;
    }

    // Auto Follow (background offscreen)
    if (t.matches(`[data-follow="${agentId}"]`)) {
      const sel = row.querySelector(
        `[data-alias-for="${agentId}"]`
      ) as HTMLSelectElement;
      const defaultAlias = sel?.value || undefined;
      openFollowDialog({ defaultAlias, aliases: settings.bots || [] });
      return;
    }
  });

  return section;
}

/* --------------------------- UI components -------------------------- */

function showLargeOverlay(title: string, text: string) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-3xl w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">${escapeHtml(title)}</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <pre class="text-xs whitespace-pre-wrap bg-neutral-50 p-3 rounded border">${escapeHtml(
        text || ''
      )}</pre>
    </div>`;
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) wrap.remove();
  });
  document.body.appendChild(wrap);
}

function showCandidatesOverlay(
  candidates: Array<{
    text: string;
    tone?: string;
    risk?: string;
    tags?: string[];
  }>,
  onChoose: (text: string) => void
) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-2xl w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">AI Reply candidates</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <div class="grid gap-3" data-list></div>
    </div>
  `;
  const list = wrap.querySelector('[data-list]') as HTMLDivElement;
  list.innerHTML = candidates
    .map(
      (c, i) => `
    <div class="border rounded-lg p-3">
      <div class="text-sm whitespace-pre-wrap">${escapeHtml(c.text)}</div>
      <div class="text-xs text-neutral-500 mt-1">
        ${[c.tone, c.risk, (c.tags || []).join(', ')]
          .filter(Boolean)
          .join(' • ')}
      </div>
      <div class="mt-2"><button class="btn btn-primary" data-choose="${i}">Insert</button></div>
    </div>`
    )
    .join('');

  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) wrap.remove();
  });
  list.querySelectorAll<HTMLButtonElement>('[data-choose]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-choose'));
      const chosen = candidates[idx];
      if (chosen?.text) onChoose(chosen.text);
      wrap.remove();
    });
  });
  document.body.appendChild(wrap);
}

function openComposeDialog(opts: {
  alias: string;
  onSubmit: (p: { text: string; replyToId?: string }) => Promise<void> | void;
}) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-lg w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">Compose (alias: ${escapeHtml(
          opts.alias
        )})</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <div class="grid gap-3">
        <label class="label">Reply text</label>
        <textarea class="input" rows="6" data-text placeholder="Write your reply..."></textarea>
        <label class="label">Reply to Tweet ID (optional)</label>
        <input class="input" data-id placeholder="e.g. 1234567890">
      </div>
      <div class="flex gap-2">
        <button class="btn btn-primary" data-submit>Insert</button>
        <button class="btn" data-close>Cancel</button>
      </div>
    </div>
  `;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });
  (wrap.querySelector('[data-submit]') as HTMLButtonElement).addEventListener(
    'click',
    async () => {
      const text = (
        wrap.querySelector('[data-text]') as HTMLTextAreaElement
      ).value.trim();
      const replyToId =
        (wrap.querySelector('[data-id]') as HTMLInputElement).value.trim() ||
        undefined;
      if (!text) return;
      await opts.onSubmit({ text, replyToId });
      close();
    }
  );
  document.body.appendChild(wrap);
}

function openAIReplyDialog(opts: {
  onSubmit: (p: {
    tweetText: string;
    replyToId?: string;
  }) => Promise<void> | void;
}) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-lg w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">AI Reply</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <div class="grid gap-3">
        <label class="label">Original tweet text</label>
        <textarea class="input" rows="6" data-tweet placeholder="Paste the tweet text to reply to..."></textarea>
        <label class="label">Reply to Tweet ID (optional)</label>
        <input class="input" data-id placeholder="e.g. 1234567890">
      </div>
      <div class="flex gap-2">
        <button class="btn btn-primary" data-submit>Generate</button>
        <button class="btn" data-close>Cancel</button>
      </div>
    </div>
  `;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });
  (wrap.querySelector('[data-submit]') as HTMLButtonElement).addEventListener(
    'click',
    async () => {
      const tweetText = (
        wrap.querySelector('[data-tweet]') as HTMLTextAreaElement
      ).value.trim();
      const replyToId =
        (wrap.querySelector('[data-id]') as HTMLInputElement).value.trim() ||
        undefined;
      if (!tweetText) return;
      await opts.onSubmit({ tweetText, replyToId });
      close();
    }
  );
  document.body.appendChild(wrap);
}

/* ---------- SYSTEM prompt: view/edit (editable modal) ---------- */
async function openEditPersonaDialog(agent: any) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-3xl w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">Edit SYSTEM Prompt — “${escapeHtml(
          agent.name
        )}”</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <div class="grid gap-3">
        <label class="label">Model (used by this agent)</label>
        <input id="sp-model" class="input" value="${escapeHtml(
          agent.model || ''
        )}" />
      </div>
      <div class="grid gap-2">
        <div class="flex items-center justify-between">
          <label class="label">SYSTEM Prompt (editable)</label>
          <span id="sp-count" class="text-xs text-neutral-500"></span>
        </div>
        <textarea id="sp-text" class="input" rows="16" placeholder="Paste or edit the agent's SYSTEM prompt here…"></textarea>
      </div>
      <div class="flex gap-2">
        <button class="btn btn-primary" id="sp-save">Save</button>
        <button class="btn" id="sp-copy">Copy</button>
      </div>
      <div class="grid gap-2">
        <label class="label">Base Prompt (reference)</label>
        <textarea id="sp-base-ref" class="input" rows="6" readonly></textarea>
      </div>
    </div>`;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });
  document.body.appendChild(wrap);

  const modelEl = wrap.querySelector('#sp-model') as HTMLInputElement;
  const textEl = wrap.querySelector('#sp-text') as HTMLTextAreaElement;
  const countEl = wrap.querySelector('#sp-count') as HTMLSpanElement;
  const baseRef = wrap.querySelector('#sp-base-ref') as HTMLTextAreaElement;
  const saveBtn = wrap.querySelector('#sp-save') as HTMLButtonElement;
  const copyBtn = wrap.querySelector('#sp-copy') as HTMLButtonElement;

  let fresh: any = agent;
  try {
    const all = (await window.desktopAPI.listAgents()) as any[];
    const f = all.find((x) => x.id === agent.id);
    if (f) fresh = f;
  } catch {}

  textEl.value = String(fresh?.personaPrompt || '');
  modelEl.value = String(fresh?.model || agent.model || '');
  baseRef.value = String(fresh?.basePrompt || '');
  const upd = () =>
    (countEl.textContent = `${(textEl.value || '').length} chars`);
  upd();
  textEl.addEventListener('input', upd);

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(textEl.value || '');
      copyBtn.textContent = 'Copied!';
      setTimeout(() => (copyBtn.textContent = 'Copy'), 900);
    } catch {
      alert('Copy failed');
    }
  });

  saveBtn.addEventListener('click', async () => {
    const ptxt = textEl.value.trim();
    if (!ptxt) return alert('SYSTEM prompt is empty.');
    try {
      console.log(fresh, 'fresh', modelEl.value, 'sd,model', ptxt);

      await window.desktopAPI.updateAgent(agent.id, {
        personaPrompt: ptxt,
        personaModel: modelEl.value || fresh?.model || undefined,
      } as any);
      alert('Saved SYSTEM prompt ✅');
    } catch (e: any) {
      alert('Save failed: ' + (e?.message ?? e));
    }
  });
}

/* ---------- Compile (base → compiled) dialog ---------- */
function openCompileDialog(agent: any, onReload: () => Promise<void>) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-3xl w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">Persona Prompt Builder — “${escapeHtml(
          agent.name
        )}”</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <div class="grid gap-3">
        <label class="label">Model</label>
        <input id="pp-model" class="input" value="${escapeHtml(
          agent.model || ''
        )}" />
        <label class="label">Base Prompt (edit before compiling)</label>
        <textarea id="pp-base" class="input" rows="10">${escapeHtml(
          (agent as any).basePrompt || ''
        )}</textarea>
      </div>
      <div class="flex gap-2">
        <button class="btn btn-primary" id="pp-generate">Generate & Save</button>
        <button class="btn" id="pp-preview">Preview (don’t save)</button>
      </div>
      <div id="pp-result" class="hidden">
        <div class="label mt-2">Compiled SYSTEM Prompt</div>
        <pre class="text-xs whitespace-pre-wrap bg-neutral-50 p-3 rounded border" id="pp-output"></pre>
      </div>
    </div>
  `;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });
  document.body.appendChild(wrap);

  const modelEl = wrap.querySelector('#pp-model') as HTMLInputElement;
  const baseEl = wrap.querySelector('#pp-base') as HTMLTextAreaElement;
  const outWrap = wrap.querySelector('#pp-result') as HTMLDivElement;
  const outPre = wrap.querySelector('#pp-output') as HTMLPreElement;

  const run = async (save: boolean) => {
    const btn = save
      ? (wrap.querySelector('#pp-generate') as HTMLButtonElement)
      : (wrap.querySelector('#pp-preview') as HTMLButtonElement);
    const old = btn.textContent;
    try {
      btn.disabled = true;
      btn.textContent = save ? 'Generating…' : 'Previewing…';
      const res = await window.desktopAPI.compilePersonaPrompt(agent.id, {
        basePrompt: baseEl.value,
        model: modelEl.value,
        save,
      });
      const txt = (res as any)?.personaPrompt || '';
      outPre.textContent = txt;
      outWrap.classList.remove('hidden');
      if (save) {
        alert('Saved compiled prompt ✅');
        await onReload();
      }
    } catch (e: any) {
      alert('Compile failed: ' + (e?.message ?? e));
    } finally {
      btn.disabled = false;
      btn.textContent =
        old || (save ? 'Generate & Save' : 'Preview (don’t save)');
    }
  };

  (wrap.querySelector('#pp-generate') as HTMLButtonElement).addEventListener(
    'click',
    () => void run(true)
  );
  (wrap.querySelector('#pp-preview') as HTMLButtonElement).addEventListener(
    'click',
    () => void run(false)
  );
}

/* ---------- Quick add alias ---------- */
function openAliasQuickAddDialog(
  settings: Settings,
  onAdded: (alias: string) => Promise<void>
) {
  const wrap = document.createElement('div');
  wrap.className =
    'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]';
  wrap.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl max-w-md w-full m-4 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">Add New Alias</h3>
        <button class="btn" data-close>Close</button>
      </div>
      <div class="grid gap-2">
        <input class="input" data-new placeholder="e.g. botA" />
        <p class="text-xs text-neutral-500">Letters, numbers, underscore; 1–20 chars.</p>
      </div>
      <div class="flex gap-2">
        <button class="btn btn-primary" data-add>Add</button>
        <button class="btn" data-close>Cancel</button>
      </div>
    </div>
  `;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });
  const input = wrap.querySelector('[data-new]') as HTMLInputElement;
  const addBtn = wrap.querySelector('[data-add]') as HTMLButtonElement;

  const valid = (s: string) => /^[A-Za-z0-9_]{1,20}$/.test(s);

  addBtn.addEventListener('click', async () => {
    const alias = (input.value || '').trim();
    if (!valid(alias)) {
      alert('Alias must be 1–20 chars (letters, numbers, underscore).');
      return;
    }
    await onAdded(alias);
    close();
  });

  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addBtn.click();
    }
  });

  document.body.appendChild(wrap);
}
