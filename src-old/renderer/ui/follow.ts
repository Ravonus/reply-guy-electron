// agents-desktop/src/renderer/ui/follow.ts
import type { Settings } from '../../shared/types';

declare global {
  interface Window {
    desktopAPI: {
      followStart(payload: {
        alias: string;
        targetCount: number;
        seeds: string[];
        mutualThreshold: number;
        maxDepth?: number;
        source?: 'followers' | 'following';
        pace?: { minMs?: number; maxMs?: number };
      }): Promise<any>;
      followStop(alias: string): Promise<any>;
      followStatus(alias: string): Promise<any>;
    };
  }
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, any> = {},
  ...kids: (Node | string)[]
) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (
      k.startsWith('data-') ||
      k.startsWith('aria-') ||
      k === 'id' ||
      k === 'for' ||
      k === 'type'
    )
      el.setAttribute(k, String(v));
    else if (k in el) {
      // @ts-ignore
      el[k] = v;
    } else el.setAttribute(k, String(v));
  }
  kids.forEach((k) =>
    el.append(k instanceof Node ? k : document.createTextNode(k))
  );
  return el as HTMLElementTagNameMap[K];
}

function toast(msg: string) {
  const t = document.createElement('div');
  t.style.cssText =
    'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:10000000;background:#111;color:#fff;padding:8px 12px;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:12px system-ui';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1500);
}

/**
 * Open Auto-Follow dialog.
 * @param opts.defaultAlias pre-selected alias (session) to run in
 * @param opts.aliases list of all available aliases (from settings.bots)
 */
export function openFollowDialog(opts: {
  defaultAlias?: string;
  aliases: string[];
}) {
  const { defaultAlias, aliases } = opts;

  const wrap = h(
    'div',
    {
      class:
        'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[999999]',
    },
    h(
      'div',
      {
        class:
          'bg-white rounded-xl shadow-xl max-w-xl w-full m-4 p-4 space-y-3',
      },
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('h3', { class: 'font-semibold' }, 'Auto Follow (background)'),
        h('button', { class: 'btn', 'data-close': '1' }, 'Close')
      ),
      // form
      h(
        'div',
        { class: 'grid gap-3' },
        h('label', { class: 'label' }, 'Alias (session)'),
        h(
          'select',
          { id: 'af-alias', class: 'input' },
          ...aliases.map((a) =>
            h('option', { value: a, selected: a === defaultAlias }, a)
          )
        ),
        h('label', { class: 'label' }, 'Target follows (count)'),
        h('input', {
          id: 'af-target',
          class: 'input',
          type: 'number',
          min: '1',
          value: '15',
        }),

        h(
          'label',
          { class: 'label' },
          'Mutual threshold (min “Followed by …”)'
        ),
        h('input', {
          id: 'af-thresh',
          class: 'input',
          type: 'number',
          min: '0',
          value: '3',
        }),

        h(
          'label',
          { class: 'label' },
          'Seed accounts (comma-separated handles, no @)'
        ),
        h('input', {
          id: 'af-seeds',
          class: 'input',
          placeholder: 'elonmusk, a16z, ...', // change to your niche
        }),

        h('label', { class: 'label' }, 'Max depth (friends-of-friends)'),
        h('input', {
          id: 'af-depth',
          class: 'input',
          type: 'number',
          min: '0',
          value: '2',
        }),

        h('label', { class: 'label' }, 'Source'),
        h(
          'select',
          { id: 'af-source', class: 'input' },
          h('option', { value: 'followers', selected: true }, 'Followers'),
          h('option', { value: 'following' }, 'Following')
        ),

        h(
          'div',
          { class: 'grid grid-cols-2 gap-3' },
          h(
            'div',
            {},
            h('label', { class: 'label' }, 'Pace min (ms)'),
            h('input', {
              id: 'af-min',
              class: 'input',
              type: 'number',
              min: '500',
              value: '2500',
            })
          ),
          h(
            'div',
            {},
            h('label', { class: 'label' }, 'Pace max (ms)'),
            h('input', {
              id: 'af-max',
              class: 'input',
              type: 'number',
              min: '800',
              value: '4200',
            })
          )
        )
      ),

      h(
        'div',
        { class: 'flex gap-2' },
        h('button', { class: 'btn btn-primary', id: 'af-start' }, 'Start'),
        h('button', { class: 'btn', id: 'af-stop' }, 'Stop'),
        h('button', { class: 'btn', id: 'af-refresh' }, 'Refresh')
      ),

      h(
        'div',
        { class: 'grid gap-1' },
        h('div', { id: 'af-summary', class: 'text-xs text-neutral-600' }, ''),
        h('pre', {
          id: 'af-log',
          class:
            'text-xs whitespace-pre-wrap bg-neutral-50 p-2 rounded border max-h-56 overflow-auto',
        })
      )
    )
  );

  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.close !== undefined || t === wrap) close();
  });
  document.body.appendChild(wrap);

  // form els
  const aliasEl = wrap.querySelector('#af-alias') as HTMLSelectElement;
  const targetEl = wrap.querySelector('#af-target') as HTMLInputElement;
  const thrEl = wrap.querySelector('#af-thresh') as HTMLInputElement;
  const seedsEl = wrap.querySelector('#af-seeds') as HTMLInputElement;
  const depthEl = wrap.querySelector('#af-depth') as HTMLInputElement;
  const srcEl = wrap.querySelector('#af-source') as HTMLSelectElement;
  const minEl = wrap.querySelector('#af-min') as HTMLInputElement;
  const maxEl = wrap.querySelector('#af-max') as HTMLInputElement;

  const sumEl = wrap.querySelector('#af-summary') as HTMLDivElement;
  const logEl = wrap.querySelector('#af-log') as HTMLPreElement;
  const startBtn = wrap.querySelector('#af-start') as HTMLButtonElement;
  const stopBtn = wrap.querySelector('#af-stop') as HTMLButtonElement;
  const refreshBtn = wrap.querySelector('#af-refresh') as HTMLButtonElement;

  let pollTimer: any = null;
  const clearPoll = () => pollTimer && clearInterval(pollTimer);

  const renderStatus = (res: any) => {
    if (!res) return;
    const lines: string[] = [];
    lines.push(`alias: ${res.alias}`);
    if (typeof res.target === 'number') lines.push(`target: ${res.target}`);
    if (Array.isArray(res.followed))
      lines.push(`followed: ${res.followed.length}`);
    if (Array.isArray(res.visited))
      lines.push(`visited: ${res.visited.length}`);
    if (typeof res.attempted === 'number')
      lines.push(`attempted: ${res.attempted}`);
    if (typeof res.done === 'boolean')
      lines.push(`done: ${res.done ? 'yes' : 'no'}`);
    sumEl.textContent = lines.join(' • ');

    if (Array.isArray(res.logs)) {
      logEl.textContent = res.logs.join('\n');
      logEl.scrollTop = logEl.scrollHeight;
    }
  };

  const refresh = async () => {
    try {
      const alias = aliasEl.value.trim();
      const res = await window.desktopAPI.followStatus(alias);
      renderStatus(res);
    } catch (e) {
      // swallow
    }
  };

  startBtn.onclick = async () => {
    startBtn.disabled = true;
    try {
      const alias = aliasEl.value.trim();
      const targetCount = Math.max(1, Number(targetEl.value || 0));
      const mutualThreshold = Math.max(0, Number(thrEl.value || 0));
      const seeds = (seedsEl.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const maxDepth = Math.max(0, Number(depthEl.value || 0));
      const source = (srcEl.value as any) || 'followers';
      const minMs = Math.max(500, Number(minEl.value || 0));
      const maxMs = Math.max(minMs + 100, Number(maxEl.value || 0));

      const res = await window.desktopAPI.followStart({
        alias,
        targetCount,
        seeds,
        mutualThreshold,
        maxDepth,
        source,
        pace: { minMs, maxMs },
      });
      renderStatus(res);
      toast('Follow job started');
      clearPoll();
      pollTimer = setInterval(refresh, 2000);
    } catch (e: any) {
      alert('Start failed: ' + (e?.message ?? e));
    } finally {
      startBtn.disabled = false;
    }
  };

  stopBtn.onclick = async () => {
    try {
      const alias = aliasEl.value.trim();
      const res = await window.desktopAPI.followStop(alias);
      renderStatus(res);
      clearPoll();
      toast('Follow job stopped');
    } catch (e: any) {
      alert('Stop failed: ' + (e?.message ?? e));
    }
  };

  refreshBtn.onclick = async () => refresh();

  // first status render (in case something is already running)
  void refresh();
}
