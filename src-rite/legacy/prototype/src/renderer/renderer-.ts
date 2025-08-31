// agents-desktop/src/renderer/renderer.ts
import './tailwind.css';
import type { Settings, Agent, AgentUpdate } from '../shared/types';

const root = document.getElementById('app');
if (!root) throw new Error('#app not found');

function api() {
  if (!window.desktopAPI)
    throw new Error('desktopAPI not ready (check preload)');
  return window.desktopAPI;
}

function escapeHtml(s: string) {
  return String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        m
      ]!)
  );
}

void render().catch((err) => {
  root!.innerHTML = `<pre class="text-red-600">${String(
    (err as Error)?.message ?? err
  )}</pre>`;
});

async function render(): Promise<void> {
  const d = api();
  const [settings, agents] = await Promise.all([
    d.getSettings(),
    d.listAgents() as Promise<Agent[]>,
  ]);

  // ---------- Shell ----------
  root!.innerHTML = `
    <div class="max-w-6xl mx-auto p-6 space-y-6">
      <header class="flex items-center justify-between">
        <h1 class="text-xl font-semibold">Agents Desktop</h1>
        <div class="text-xs text-neutral-500">workspace: <code>${escapeHtml(
          String(settings.workspaceId)
        )}</code></div>
      </header>

      <!-- Settings -->
      <section class="card p-5 space-y-3">
        <h2 class="font-medium">Settings</h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label class="label">WS URL</label>
            <input id="wsUrl" class="input" value="${escapeHtml(
              settings.wsUrl
            )}">
          </div>
          <div>
            <label class="label">WS Token</label>
            <input id="wsToken" class="input" value="${escapeHtml(
              settings.wsToken
            )}">
          </div>
          <div>
            <label class="label">Workspace ID</label>
            <input id="workspaceId" class="input" value="${escapeHtml(
              settings.workspaceId
            )}">
          </div>
          <div>
            <label class="label">API URL</label>
            <input id="apiUrl" class="input" value="${escapeHtml(
              settings.apiUrl
            )}">
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button id="saveSettings" class="btn btn-primary">Save</button>
          <button id="getDevToken" class="btn">Get Dev Token</button>
          <button id="addBot" class="btn">Add bot alias</button>
        </div>
        <ul id="botList" class="mt-3 flex flex-wrap gap-2"></ul>
      </section>

      <!-- Agents -->
      <section class="card p-5">
        <div class="flex items-center justify-between mb-3">
          <h2 class="font-medium">Agents</h2>
          <button id="refreshAgents" class="btn">Refresh</button>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-neutral-600">
              <tr>
                <th class="py-2 pr-3">Name</th>
                <th class="py-2 pr-3">Model</th>
                <th class="py-2 pr-3">Posting Alias</th>
                <th class="py-2 pr-3">Actions</th>
              </tr>
            </thead>
            <tbody id="agentRows"></tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  // ---------- Bots chips ----------
  const botList = document.getElementById('botList')!;
  botList.innerHTML =
    (settings.bots || [])
      .map(
        (b) => `<li class="px-2 py-1 border rounded-md">${escapeHtml(b)}</li>`
      )
      .join('') || `<li class="text-sm text-neutral-500">No bots yet</li>`;

  // ---------- Agents table ----------
  const rows = document.getElementById('agentRows')!;
  rows.innerHTML =
    agents
      .map((a) => {
        const opts =
          settings.bots
            ?.map(
              (b) =>
                `<option value="${escapeHtml(b)}" ${
                  a.postingAlias === b ? 'selected' : ''
                }>${escapeHtml(b)}</option>`
            )
            .join('') || `<option value="">(no bots)</option>`;

        return `
        <tr class="border-t align-top">
          <td class="py-2 pr-3">
            <div class="font-medium">${escapeHtml(a.name)}</div>
            <div class="text-xs text-neutral-500">${escapeHtml(
              a.description ?? ''
            )}</div>
          </td>
          <td class="py-2 pr-3 text-neutral-700">${escapeHtml(a.model)}</td>

          <td class="py-2 pr-3">
            <div class="flex items-center gap-2">
              <select data-alias-for="${a.id}" class="input">${opts}</select>
              <button data-save="${a.id}" class="btn">Save</button>
            </div>
          </td>

          <td class="py-2 pr-3">
            <div class="flex flex-wrap gap-2">
              <button data-login="${a.id}"   class="btn">Open Login</button>
              <button data-home="${a.id}"    class="btn">Open Home</button>
              <button data-compose="${
                a.id
              }" class="btn btn-primary">Compose Test</button>
              <button data-gen="${a.id}"     class="btn">AI Reply</button>

              <!-- Persona prompt -->
              <button data-compile="${
                a.id
              }" class="btn">🧠 Generate Prompt</button>
              <button data-viewp="${a.id}"   class="btn">View Prompt</button>
            </div>
          </td>
        </tr>`;
      })
      .join('') ||
    `<tr><td class="py-3 text-sm text-neutral-500" colspan="4">No agents found</td></tr>`;

  // ---------- Settings handlers ----------
  document
    .getElementById('refreshAgents')!
    .addEventListener('click', () => void render());

  document
    .getElementById('saveSettings')!
    .addEventListener('click', async () => {
      const next: Partial<Settings> = {
        wsUrl: (
          document.getElementById('wsUrl') as HTMLInputElement
        ).value.trim(),
        wsToken: (
          document.getElementById('wsToken') as HTMLInputElement
        ).value.trim(),
        workspaceId: (
          document.getElementById('workspaceId') as HTMLInputElement
        ).value.trim(),
        apiUrl: (
          document.getElementById('apiUrl') as HTMLInputElement
        ).value.trim(),
      };
      await d.updateSettings(next);
      await d.refreshApiToken();
      await render();
    });

  document
    .getElementById('getDevToken')!
    .addEventListener('click', async () => {
      const ok = await d.refreshApiToken();
      alert(
        ok
          ? 'Token fetched'
          : 'Token fetch failed (check /api/v1/auth/dev-token)'
      );
    });

  document.getElementById('addBot')!.addEventListener('click', async () => {
    const alias = prompt('New bot alias (e.g. botA)');
    if (!alias) return;
    const set = new Set([...(settings.bots || []), alias.trim()]);
    await d.updateSettings({ bots: [...set] });
    await render();
  });

  // ---------- Per-agent handlers ----------
  for (const a of agents) {
    // Save alias
    (
      document.querySelector(
        `[data-save="${a.id}"]`
      ) as HTMLButtonElement | null
    )?.addEventListener('click', async () => {
      const sel = document.querySelector(
        `[data-alias-for="${a.id}"]`
      ) as HTMLSelectElement;
      const patch: AgentUpdate = { postingAlias: sel.value || null };
      await d.updateAgent(a.id, patch);
      alert('Saved');
    });

    // Open Login/Home
    (
      document.querySelector(
        `[data-login="${a.id}"]`
      ) as HTMLButtonElement | null
    )?.addEventListener('click', async () => {
      const alias = getAliasForAgent(a.id);
      if (!alias) return alert('Pick a posting alias first');
      await d.openBot(alias, 'https://x.com/login');
    });
    (
      document.querySelector(
        `[data-home="${a.id}"]`
      ) as HTMLButtonElement | null
    )?.addEventListener('click', async () => {
      const alias = getAliasForAgent(a.id);
      if (!alias) return alert('Pick a posting alias first');
      await d.openBot(alias, 'https://x.com/home');
    });

    // Compose Test (free text)
    (
      document.querySelector(
        `[data-compose="${a.id}"]`
      ) as HTMLButtonElement | null
    )?.addEventListener('click', async () => {
      const alias = getAliasForAgent(a.id);
      if (!alias) return alert('Pick a posting alias first');
      const text = prompt('Draft text:');
      if (!text?.trim()) return;
      const replyToId = prompt('replyTo Tweet ID (optional):') || undefined;
      await d.composeBot(alias, text.trim(), replyToId);
      alert('Inserted. Finish the post in the bot window.');
    });

    // AI Reply (generate candidates then insert)
    (
      document.querySelector(`[data-gen="${a.id}"]`) as HTMLButtonElement | null
    )?.addEventListener('click', async () => {
      const alias = getAliasForAgent(a.id);
      if (!alias) return alert('Pick a posting alias first');

      const tweetText = prompt('Paste the tweet text to reply to:');
      if (!tweetText?.trim()) return;

      const replyToId = prompt('replyTo Tweet ID (optional):') || undefined;

      try {
        const resp = await d.proposeReplies(a.id, {
          tweetText: tweetText.trim(),
          desiredCount: 4,
        });
        const cands = (resp as any)?.candidates || [];
        if (!cands.length) {
          alert('No candidates returned (check EDENAI_API_KEY on server).');
          return;
        }

        showCandidatesOverlay(
          cands.map((c: any) => ({
            text: c.text,
            tone: c.tone,
            risk: c.risk,
            tags: c.tags,
          })),
          async (chosenText) => {
            await d.composeBot(alias, chosenText, replyToId);
            alert('Inserted. Finish the post in the bot window.');
          }
        );
      } catch (e: any) {
        alert('AI Reply error: ' + String(e?.message ?? e));
      }
    });

    // 🧠 Generate Persona Prompt (ask for basePrompt + model first)
    (
      document.querySelector(
        `[data-compile="${a.id}"]`
      ) as HTMLButtonElement | null
    )?.addEventListener('click', () => openCompileDialog(a));

    // View compiled prompt
    (
      document.querySelector(
        `[data-viewp="${a.id}"]`
      ) as HTMLButtonElement | null
    )?.addEventListener('click', async () => {
      const freshAgents = (await d.listAgents()) as any[];
      const fresh = freshAgents.find((x) => x.id === a.id);
      const txt = fresh?.personaPrompt || '(none)';
      showLargeOverlay('Persona Prompt', String(txt));
    });
  }

  // ---------- Helpers ----------

  function getAliasForAgent(agentId: string): string | null {
    const sel = document.querySelector(
      `[data-alias-for="${agentId}"]`
    ) as HTMLSelectElement | null;
    return sel?.value || null;
  }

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
          <div class="mt-2">
            <button class="btn btn-primary" data-choose="${i}">Insert</button>
          </div>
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

  function openCompileDialog(agent: any) {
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

      <!-- Compile inputs -->
      <div class="grid gap-3">
        <label class="label">Model</label>
        <input id="pp-model" class="input" value="${escapeHtml(
          agent.model || ''
        )}" />

        <label class="label">Base Prompt (edit before compiling)</label>
        <textarea id="pp-base" class="input" rows="8"
          placeholder="This is your *base* style guide / instructions used to COMPILE a SYSTEM prompt…">${escapeHtml(
            agent.basePrompt || ''
          )}</textarea>
      </div>

      <div class="flex gap-2">
        <button class="btn btn-primary" id="pp-generate">Generate & Save</button>
        <button class="btn" id="pp-preview">Preview (don’t save)</button>
      </div>

      <!-- Last compiled (read-only) -->
      <div id="pp-result" class="hidden">
        <div class="label mt-2">Compiled SYSTEM Prompt (generated)</div>
        <pre class="text-xs whitespace-pre-wrap bg-neutral-50 p-3 rounded border" id="pp-output"></pre>
      </div>

      <!-- Editable SYSTEM prompt (the one you actually store & use) -->
      <div id="pp-edit" class="hidden">
        <div class="flex items-center justify-between">
          <label class="label">SYSTEM Prompt (editable & saved as main)</label>
          <span id="pp-count" class="text-xs text-neutral-500"></span>
        </div>
        <textarea id="pp-final" class="input" rows="12"
          placeholder="Compiled SYSTEM prompt will appear here…"></textarea>
        <div class="flex gap-2">
          <button class="btn btn-primary" id="pp-save-main">Save as Main</button>
          <button class="btn" id="pp-copy">Copy</button>
          <button class="btn" id="pp-reset">Reset to Generated</button>
        </div>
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

    const editWrap = wrap.querySelector('#pp-edit') as HTMLDivElement;
    const finalEl = wrap.querySelector('#pp-final') as HTMLTextAreaElement;
    const countEl = wrap.querySelector('#pp-count') as HTMLSpanElement;

    const updCount = () => {
      countEl.textContent = `${(finalEl.value || '').length} chars`;
    };

    // Prefill editable SYSTEM prompt with existing personaPrompt (if present)
    (async () => {
      try {
        const all = (await api().listAgents()) as any[];
        const fresh = all.find((x) => x.id === agent.id) || agent;
        if (fresh?.personaPrompt) {
          finalEl.value = String(fresh.personaPrompt);
          editWrap.classList.remove('hidden');
          updCount();
        }
      } catch {
        /* ignore */
      }
    })();

    async function compile(save: boolean) {
      const btn = save
        ? (wrap.querySelector('#pp-generate') as HTMLButtonElement)
        : (wrap.querySelector('#pp-preview') as HTMLButtonElement);
      const old = btn.textContent || '';
      try {
        btn.disabled = true;
        btn.textContent = save ? 'Generating…' : 'Previewing…';

        const res = await api().compilePersonaPrompt(agent.id, {
          basePrompt: baseEl.value,
          model: modelEl.value,
          save, // when true, backend stores personaPrompt/personaModel
        });
        const txt = (res as any)?.personaPrompt || '';

        // Show last compiled (read-only)
        outPre.textContent = txt;
        outWrap.classList.remove('hidden');

        // Load into editable SYSTEM prompt
        finalEl.value = txt;
        editWrap.classList.remove('hidden');
        updCount();

        if (save) {
          // reflect saved prompt/model in table
          try {
            await render();
          } catch {}
        }
      } catch (e: any) {
        alert('Compile failed: ' + (e?.message ?? e));
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    }

    (wrap.querySelector('#pp-generate') as HTMLButtonElement).addEventListener(
      'click',
      () => void compile(true)
    );
    (wrap.querySelector('#pp-preview') as HTMLButtonElement).addEventListener(
      'click',
      () => void compile(false)
    );

    // Live counter for SYSTEM prompt editor
    finalEl.addEventListener('input', updCount);

    // Reset editable area back to last generated (from #pp-output)
    (wrap.querySelector('#pp-reset') as HTMLButtonElement).addEventListener(
      'click',
      () => {
        finalEl.value = outPre.textContent || '';
        updCount();
      }
    );

    // Copy to clipboard
    (wrap.querySelector('#pp-copy') as HTMLButtonElement).addEventListener(
      'click',
      async () => {
        try {
          await navigator.clipboard.writeText(finalEl.value || '');
          const b = wrap.querySelector('#pp-copy') as HTMLButtonElement;
          b.textContent = 'Copied!';
          setTimeout(() => (b.textContent = 'Copy'), 900);
        } catch {
          alert('Copy failed');
        }
      }
    );

    // Save edited SYSTEM prompt as main (personaPrompt + personaModel)
    (wrap.querySelector('#pp-save-main') as HTMLButtonElement).addEventListener(
      'click',
      async () => {
        const edited = finalEl.value.trim();
        if (!edited) return alert('SYSTEM prompt is empty.');
        try {
          await api().updateAgent(agent.id, {
            personaPrompt: edited,
            personaModel: modelEl.value || agent.model || undefined,
          } as any);
          alert('Saved SYSTEM prompt ✅');
          try {
            await render();
          } catch {}
        } catch (e: any) {
          alert('Save failed: ' + (e?.message ?? e));
        }
      }
    );
  }
}
