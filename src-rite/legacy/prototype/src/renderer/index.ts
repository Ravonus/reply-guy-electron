import './tailwind.css';
import type { Settings, Agent } from '../shared/types';
import { renderSettings } from './ui/settings';
import { renderAgents } from './ui/agents';

declare global {
  interface Window {
    desktopAPI: {
      getSettings(): Promise<Settings>;
      updateSettings(patch: Partial<Settings>): Promise<Settings>;
      refreshApiToken(): Promise<boolean>;

      listAgents(): Promise<Agent[]>;
      updateAgent(id: string, patch: Partial<Agent>): Promise<Agent>;

      openBot(alias: string, url?: string): Promise<void>;
      composeBot(
        alias: string,
        text: string,
        replyToId?: string
      ): Promise<void>;

      proposeReplies(
        agentId: string,
        payload: {
          tweetText: string;
          tweetAuthorHandle?: string;
          desiredCount?: number;
        }
      ): Promise<any>;
      compilePersonaPrompt(
        id: string,
        body?: { basePrompt?: string; model?: string; save?: boolean }
      ): Promise<any>;
    };
  }
}

const root = document.getElementById('app');
if (!root) throw new Error('#app not found');

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, any> = {},
  ...kids: (Node | string)[]
) {
  const el = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') el.className = v;
    else (el as any)[k] = v;
  });
  kids.forEach((k) =>
    el.append(k instanceof Node ? k : document.createTextNode(k))
  );
  return el;
}

export function escapeHtml(s: any) {
  return String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        m
      ]!)
  );
}

async function load() {
  const [settings, agents] = await Promise.all([
    window.desktopAPI.getSettings(),
    window.desktopAPI.listAgents(),
  ]);

  root!.innerHTML = '';
  const shell = h('div', { class: 'max-w-6xl mx-auto p-6 space-y-6' });

  // Header
  shell.append(
    h(
      'header',
      { class: 'flex items-center justify-between' },
      h('h1', { class: 'text-xl font-semibold' }, 'Agents Desktop'),
      h(
        'div',
        { class: 'text-xs text-neutral-500' },
        'workspace: ',
        h('code', {}, escapeHtml(settings.workspaceId))
      )
    )
  );

  // Settings panel
  shell.append(
    renderSettings(settings, async () => {
      await load();
    })
  );

  // Agents panel
  shell.append(
    await renderAgents(settings, agents, async () => {
      await load();
    })
  );

  root!.append(shell);
}

void load().catch((err) => {
  root!.innerHTML = `<pre class="text-red-600">${String(
    err?.message ?? err
  )}</pre>`;
});
