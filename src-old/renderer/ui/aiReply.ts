// agents-desktop/src/renderer/ui/aiReply.ts
import type { Agent, Settings } from '../../shared/types';

/* ----------------------------- helpers ----------------------------- */
function esc(s: any) {
  return String(s ?? '').replace(
    /[&<>"']/g,
    (m) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        m
      ]!)
  );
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
      k === 'type' ||
      k === 'title' ||
      k === 'placeholder'
    )
      el.setAttribute(k, String(v));
    else if (k in el) {
      /* @ts-ignore */ el[k] = v;
    } else el.setAttribute(k, String(v));
  }
  kids.forEach((k) =>
    el.append(k instanceof Node ? k : document.createTextNode(k))
  );
  return el as HTMLElementTagNameMap[K];
}
function btn(label: string, attrs: Record<string, any> = {}) {
  return h(
    'button',
    { class: attrs.class || 'btn', type: 'button', ...attrs },
    label
  );
}
function toast(msg: string) {
  const t = document.createElement('div');
  t.style.cssText =
    'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:10000000;background:#111;color:#fff;padding:8px 12px;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:12px system-ui';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1400);
}

/* ----------------------------- types ------------------------------- */
type Candidate = {
  text: string;
  tone?: string;
  risk?: string;
  tags?: string[];
};
type TweetPreview = {
  tweetText: string;
  tweetId?: string;
  tweetAuthorHandle?: string;
  imageDataUrl?: string;
};

/* ----------------------------- main API ---------------------------- */
/**
 * readAlias: alias used to read/preview in BG engine (offscreen/invisible window)
 */
export async function openAIReplyForAlias(
  readAlias: string,
  opts: { selectedAgentId?: string; desiredCount?: number } = {}
) {
  const desiredCount = opts.desiredCount ?? 4;

  // Settings + Agents
  const [settings, allAgents] = await Promise.all([
    window.desktopAPI.getSettings() as Promise<Settings>,
    window.desktopAPI.listAgents() as Promise<Agent[]>,
  ]);
  if (!allAgents?.length) {
    alert('No agents available.');
    return;
  }
  const allAliases: string[] = Array.from(new Set(settings.bots || []));

  // Global browsing agent (for generic candidates)
  let agentIdx = 0;
  if (opts.selectedAgentId) {
    const ix = allAgents.findIndex((a) => a.id === opts.selectedAgentId);
    if (ix >= 0) agentIdx = ix;
  }
  const currentAgent = () => allAgents[agentIdx];

  // Per-agent generic candidates: key = agentId::tweetId
  const agentCache = new Map<string, Candidate[]>();
  let candIdx = 0;

  // Per-alias agent mapping + candidates: key = agentId::alias::tweetId
  const aliasAgent = new Map<string, string>(); // alias -> agentId (selection)
  const aliasCands = new Map<string, Candidate[]>(); // (agentId, alias, tweetId) -> candidates
  const aliasIdx = new Map<string, number>(); // per-alias selected index
  function keyAgentTweet(aId: string, tId?: string) {
    return `${aId}::${tId || 'na'}`;
  }
  function keyAlias(aId: string, alias: string, tId?: string) {
    return `${aId}::${alias}::${tId || 'na'}`;
  }
  function getAliasAgent(alias: string) {
    let id = aliasAgent.get(alias);
    if (!id) {
      id = currentAgent().id;
      aliasAgent.set(alias, id);
    }
    return id;
  }

  // Alias selection & focus
  let selectedAliases = new Set<string>();
  let focusAlias: string | null = null;

  // Seed target selection
  const seed = (currentAgent() as any)?.postingAlias || readAlias;
  if (seed) selectedAliases.add(seed);

  // Overlay
  const WRAP_ID = '__ai_reply_overlay';
  document.getElementById(WRAP_ID)?.remove();
  const wrap = h('div', {
    id: WRAP_ID,
    class: 'fixed inset-0 bg-black/40 z-[999999]',
    style: 'display:flex;align-items:flex-end;justify-content:center;',
  });
  const panel = h('div', {
    class: 'bg-white rounded-xl shadow-xl',
    style:
      'display:grid;grid-template-rows:auto auto 1fr auto;width:min(92vw,1024px);max-height:90vh;margin:1rem;padding:1rem;overflow:hidden;',
  });
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) wrap.remove();
  });
  panel.addEventListener('click', (e) => e.stopPropagation());

  // Row 1: header
  const agentLabel = h('span', { class: 'font-semibold' }, '');
  const viewBadge = h(
    'span',
    { id: 'focusBadge', class: 'text-xs text-neutral-600' },
    ''
  );
  const tweetIdSpan = h('span', { class: 'text-xs text-neutral-500' }, '');
  const handleSpan = h('span', { class: 'text-xs text-neutral-500' }, '');
  const header = h(
    'div',
    {
      style:
        'display:flex;align-items:center;justify-content:space-between;gap:.75rem;',
    },
    h(
      'div',
      { style: 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;' },
      btn('⟨ Agent', { 'data-agent-prev': '1' }),
      h('div', {}, 'Agent: ', agentLabel),
      btn('Agent ⟩', { 'data-agent-next': '1' }),
      viewBadge
    ),
    h(
      'div',
      { style: 'display:flex;align-items:center;gap:.5rem;' },
      h('input', {
        id: 'jumpId',
        class: 'input',
        placeholder: 'Tweet or Comment ID',
        style: 'width:240px',
      }),
      btn('Go', { 'data-jump': '1' }),
      btn('Close', { 'data-close': '1' })
    )
  );

  // Row 2: Targets (alias chips + per-alias agent selects)
  const aliasChipsWrap = h('div', {
    style: 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;',
  });
  const aliasRowsWrap = h('div', {
    id: 'aliasRows',
    style: 'display:flex;flex-direction:column;gap:.35rem;margin-top:.35rem;',
  });

  const targetsRow = h(
    'div',
    {
      style:
        'display:flex;flex-direction:column;gap:.5rem;border:1px solid #e5e7eb;border-radius:.5rem;padding:.5rem;',
    },
    h(
      'div',
      {
        style:
          'display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;',
      },
      h(
        'div',
        { style: 'display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;' },
        h('label', { class: 'text-sm' }, 'Post as:'),
        aliasChipsWrap
      ),
      h(
        'div',
        { style: 'display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;' },
        btn('All', { 'data-alias-all': '1' }),
        btn('None', { 'data-alias-none': '1' })
      )
    ),
    // selected alias rows with agent selects
    aliasRowsWrap
  );

  function renderAliasChips(tweetId?: string) {
    aliasChipsWrap.innerHTML = '';
    allAliases.forEach((alias) => {
      const on = selectedAliases.has(alias);
      const aId = getAliasAgent(alias);
      const list = aliasCands.get(keyAlias(aId, alias, tweetId));
      const idx = aliasIdx.get(keyAlias(aId, alias, tweetId || 'na')) ?? 0;
      const label = list?.length
        ? `${alias} (${idx + 1}/${list.length})`
        : alias + (on ? ' (…)' : '');
      const chip = h(
        'button',
        {
          class: 'btn',
          'data-chip': alias,
          style: `padding:4px 10px;border-radius:999px;${
            on ? 'background:#000;color:#fff;border-color:#000' : ''
          }`,
        },
        label
      );
      aliasChipsWrap.append(chip);
    });
  }

  function renderAliasRows(tweetId?: string) {
    aliasRowsWrap.innerHTML = '';
    Array.from(selectedAliases).forEach((alias) => {
      const aId = getAliasAgent(alias);
      const row = h(
        'div',
        {
          class: 'border rounded-md p-2',
          style:
            'display:flex;align-items:center;justify-content:space-between;gap:.5rem;',
        },
        h(
          'div',
          {
            style: 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;',
          },
          h('span', { class: 'text-sm font-medium' }, '@' + alias),
          h('span', { class: 'text-xs text-neutral-500' }, '• agent:'),
          // agent select for this alias
          (() => {
            const sel = h('select', {
              class: 'input',
              'data-alias-agent': alias,
              style: 'min-width:200px;',
            }) as HTMLSelectElement;
            allAgents.forEach((ag) => {
              const opt = h(
                'option',
                { value: ag.id },
                ag.name
              ) as HTMLOptionElement;
              if (ag.id === aId) opt.selected = true;
              sel.append(opt);
            });
            return sel;
          })()
        ),
        // quick tools
        h(
          'div',
          { style: 'display:flex;gap:.35rem;align-items:center;' },
          btn('Focus', { 'data-focus-alias': alias }),
          btn('↻', { 'data-reg-alias': alias, title: 'Regenerate this alias' })
        )
      );
      aliasRowsWrap.append(row);
    });
  }

  // Row 3: Content
  const content = h('div', {
    id: 'contentZone',
    style: 'overflow:auto;display:flex;flex-direction:column;gap:.75rem;',
  });

  const previewImgWrap = h('div', {
    style:
      'max-height:min(32vh,360px);overflow:auto;display:flex;justify-content:center;align-items:flex-start;background:#fff;border:1px solid #e5e7eb;border-radius:.5rem;padding:.25rem;',
  });
  const previewImg = h('img', {
    id: 'tweetImg',
    alt: 'Tweet preview',
    style: 'max-width:100%;height:auto;object-fit:contain;',
  }) as HTMLImageElement;
  previewImgWrap.append(previewImg);

  const tweetNav = h(
    'div',
    {
      style:
        'display:flex;align-items:center;justify-content:space-between;gap:.5rem;',
    },
    btn('⟨ Prev Tweet', { 'data-tweet-prev': '1' }),
    h(
      'div',
      { class: 'text-xs text-neutral-600' },
      'Tweet ID: ',
      tweetIdSpan,
      ' • @',
      handleSpan
    ),
    btn('⟩ Next Tweet', { 'data-tweet-next': '1' })
  );

  const tweetTextPre = h(
    'pre',
    {
      id: 'tweetText',
      class: 'text-xs whitespace-pre-wrap bg-neutral-50 p-2 rounded border',
      style: 'max-height:14vh;overflow:auto;',
    },
    'Loading tweet…'
  );

  const candPre = h(
    'pre',
    {
      id: 'candText',
      class: 'text-sm whitespace-pre-wrap bg-neutral-50 p-3 rounded border',
      style: 'max-height:28vh;overflow:auto;',
    },
    'Loading…'
  );
  const candIdxSpan = h('span', { id: 'candIdx' }, '1');
  const candMaxSpan = h('span', { id: 'candMax' }, '1');
  const candNav = h(
    'div',
    {
      style:
        'display:flex;align-items:center;justify-content:space-between;gap:.5rem;',
    },
    btn('⟨ Reply', { 'data-cand-prev': '1' }),
    h('div', {}, 'Reply ', candIdxSpan, '/', candMaxSpan),
    btn('Reply ⟩', { 'data-cand-next': '1' })
  );

  content.append(previewImgWrap, tweetNav, tweetTextPre, candPre, candNav);

  // Row 4: footer
  const footer = h(
    'div',
    {
      style:
        'display:flex;align-items:center;justify-content:space-between;gap:.5rem;',
    },
    btn('Regenerate', { 'data-regenerate': '1' }),
    btn('Insert', { class: 'btn btn-primary', 'data-insert': '1' })
  );

  panel.append(header, targetsRow, content, footer);
  wrap.append(panel);
  document.body.append(wrap);

  // ---------- state + helpers ----------
  let tweet: TweetPreview | null = null;

  function syncHeader() {
    agentLabel.textContent = currentAgent()?.name || '';
    (viewBadge as HTMLSpanElement).textContent = focusAlias
      ? `Viewing: alias @${focusAlias} (BG)`
      : `Viewing: Agent (BG)`;
  }
  function syncTweet() {
    previewImg.src = tweet?.imageDataUrl || '';
    previewImg.style.display = tweet?.imageDataUrl ? 'block' : 'none';
    tweetTextPre.textContent = tweet?.tweetText || '(no text)';
    tweetIdSpan.textContent = tweet?.tweetId || '(unknown)';
    handleSpan.textContent = tweet?.tweetAuthorHandle || '';
  }
  function currentCandList(): Candidate[] {
    const tId = tweet?.tweetId;
    if (focusAlias) {
      const aId = getAliasAgent(focusAlias);
      return aliasCands.get(keyAlias(aId, focusAlias, tId)) || [];
    } else {
      return agentCache.get(keyAgentTweet(currentAgent().id, tId)) || [];
    }
  }
  function getCandIdx(): number {
    const tId = tweet?.tweetId;
    if (focusAlias) {
      const aId = getAliasAgent(focusAlias);
      return aliasIdx.get(keyAlias(aId, focusAlias, tId)) ?? 0;
    } else return candIdx;
  }
  function setCandIdx(n: number) {
    const list = currentCandList();
    if (!list.length) return;
    const bounded = Math.max(0, Math.min(list.length - 1, n));
    const tId = tweet?.tweetId;
    if (focusAlias) {
      const aId = getAliasAgent(focusAlias);
      aliasIdx.set(keyAlias(aId, focusAlias, tId), bounded);
    } else candIdx = bounded;
  }
  function syncCand() {
    const list = currentCandList();
    const idx = getCandIdx();
    if (!list.length) {
      candPre.textContent = '(no candidates)';
      candIdxSpan.textContent = '0';
      candMaxSpan.textContent = '0';
      return;
    }
    candPre.textContent = list[idx]?.text || '';
    candIdxSpan.textContent = String(idx + 1);
    candMaxSpan.textContent = String(list.length);
    renderAliasChips(tweet?.tweetId);
  }

  async function ensureAgentCandidates() {
    const key = keyAgentTweet(currentAgent().id, tweet?.tweetId);
    if (agentCache.has(key)) return;
    candPre.textContent = 'Generating…';
    try {
      const resp = await window.desktopAPI.proposeReplies(currentAgent().id, {
        tweetText: tweet!.tweetText,
        tweetAuthorHandle: tweet!.tweetAuthorHandle || undefined,
        desiredCount,
      });
      agentCache.set(
        key,
        (resp?.candidates || []).map((c: any) => ({
          text: c.text,
          tone: c.tone,
          risk: c.risk,
          tags: c.tags,
        }))
      );
      if (!focusAlias) candIdx = 0;
    } catch {
      agentCache.set(key, []);
    }
  }

  async function ensureAliasCandidates(alias: string) {
    const aId = getAliasAgent(alias);
    const key = keyAlias(aId, alias, tweet?.tweetId);
    if (aliasCands.has(key)) return;
    try {
      const resp = await window.desktopAPI.proposeReplies(aId, {
        tweetText: tweet!.tweetText,
        tweetAuthorHandle: tweet!.tweetAuthorHandle || undefined,
        desiredCount: 4,
        responderAlias: alias, // harmless hint
      } as any);
      const list = (resp?.candidates || []).map((c: any) => ({
        text: c.text,
        tone: c.tone,
        risk: c.risk,
        tags: c.tags,
      })) as Candidate[];
      aliasCands.set(
        key,
        list.length
          ? list
          : agentCache.get(keyAgentTweet(aId, tweet?.tweetId)) || []
      );
      aliasIdx.set(key, 0);
    } catch {
      aliasCands.set(
        key,
        agentCache.get(keyAgentTweet(aId, tweet?.tweetId)) || []
      );
      aliasIdx.set(key, 0);
    }
  }

  function clearForNewTweet() {
    // keep caches, just reset indices/focus so view recalculates
    focusAlias = null;
    candIdx = 0;
    syncHeader();
  }

  function renderAliasControls() {
    renderAliasChips(tweet?.tweetId);
    aliasRowsWrap.innerHTML = '';
    Array.from(selectedAliases).forEach((alias) => {
      // ensure we have a mapping
      getAliasAgent(alias);
      const aId = getAliasAgent(alias);
      const row = h(
        'div',
        {
          class: 'border rounded-md p-2',
          style:
            'display:flex;align-items:center;justify-content:space-between;gap:.5rem;',
        },
        h(
          'div',
          {
            style: 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;',
          },
          h('span', { class: 'text-sm font-medium' }, '@' + alias),
          h('span', { class: 'text-xs text-neutral-500' }, '• agent:'),
          (() => {
            const sel = h('select', {
              class: 'input',
              'data-alias-agent': alias,
              style: 'min-width:200px;',
            }) as HTMLSelectElement;
            allAgents.forEach((ag) => {
              const opt = h(
                'option',
                { value: ag.id },
                ag.name
              ) as HTMLOptionElement;
              if (ag.id === aId) opt.selected = true;
              sel.append(opt);
            });
            return sel;
          })()
        ),
        h(
          'div',
          { style: 'display:flex;gap:.35rem;align-items:center;' },
          btn('Focus', { 'data-focus-alias': alias }),
          btn('↻', { 'data-reg-alias': alias, title: 'Regenerate this alias' })
        )
      );
      aliasRowsWrap.append(row);
    });
  }

  // ---------- events ----------
  panel.addEventListener('click', async (ev) => {
    const button = (ev.target as HTMLElement).closest('button');
    if (!button) return;
    const ds = (button as HTMLButtonElement).dataset;

    if ('close' in ds) {
      wrap.remove();
      return;
    }

    // alias chip -> toggle + focus
    if (button.hasAttribute('data-chip')) {
      const alias = button.getAttribute('data-chip')!;
      if (selectedAliases.has(alias)) {
        selectedAliases.delete(alias);
        if (focusAlias === alias) {
          focusAlias = null;
          syncHeader();
        }
      } else {
        selectedAliases.add(alias);
        await ensureAgentCandidates();
        await ensureAliasCandidates(alias);
        focusAlias = alias;
        syncHeader();
      }
      renderAliasControls();
      syncCand();
      return;
    }

    // alias All/None
    if ('aliasAll' in ds) {
      allAliases.forEach((a) => selectedAliases.add(a));
      await ensureAgentCandidates();
      for (const a of Array.from(selectedAliases))
        await ensureAliasCandidates(a);
      renderAliasControls();
      if (!focusAlias && selectedAliases.size) {
        focusAlias = Array.from(selectedAliases)[0];
        syncHeader();
      }
      syncCand();
      return;
    }
    if ('aliasNone' in ds) {
      selectedAliases.clear();
      focusAlias = null;
      syncHeader();
      renderAliasControls();
      syncCand();
      return;
    }

    // per-alias controls (agent change/focus/regenerate)
    const target = ev.target as HTMLElement;
    const selAgentEl = target.closest(
      'select[data-alias-agent]'
    ) as HTMLSelectElement | null;
    if (selAgentEl) {
      const alias = selAgentEl.getAttribute('data-alias-agent')!;
      const newAgentId = selAgentEl.value;
      aliasAgent.set(alias, newAgentId); // keep old candidates cached for previous agent id
      // ensure new candidates for this mapping exist
      await ensureAliasCandidates(alias);
      // if focused alias equals this alias, refresh view
      if (focusAlias === alias) syncCand();
      renderAliasChips(tweet?.tweetId);
      return;
    }
    if ('focusAlias' in ds) {
      focusAlias = button.getAttribute('data-focus-alias') || null;
      if (focusAlias) {
        await ensureAliasCandidates(focusAlias);
      }
      syncHeader();
      syncCand();
      return;
    }
    if ('regAlias' in ds) {
      const alias = button.getAttribute('data-reg-alias')!;
      const aId = getAliasAgent(alias);
      aliasCands.delete(keyAlias(aId, alias, tweet?.tweetId));
      aliasIdx.set(keyAlias(aId, alias, tweet?.tweetId), 0);
      await ensureAliasCandidates(alias);
      if (focusAlias === alias) syncCand();
      renderAliasChips(tweet?.tweetId);
      return;
    }

    // tweet nav (BG-only)
    if ('tweetPrev' in ds) {
      const r = await window.desktopAPI.navTweetBg(readAlias, 'prev');
      if (r?.tweetText) {
        tweet = r;
        syncTweet();
        clearForNewTweet();
        await ensureAgentCandidates();
        syncHeader();
        syncCand();
        renderAliasChips(tweet?.tweetId);
      }
      return;
    }
    if ('tweetNext' in ds) {
      const r = await window.desktopAPI.navTweetBg(readAlias, 'next');
      if (r?.tweetText) {
        tweet = r;
        syncTweet();
        clearForNewTweet();
        await ensureAgentCandidates();
        syncHeader();
        syncCand();
        renderAliasChips(tweet?.tweetId);
      }
      return;
    }

    // jump by id (BG-only)
    if ('jump' in ds) {
      const inp = panel.querySelector('#jumpId') as HTMLInputElement;
      const id = (inp?.value || '').trim();
      if (id) {
        const r = await window.desktopAPI.getTweetByIdBg(readAlias, id);
        if (r?.tweetText) {
          tweet = r;
          syncTweet();
          clearForNewTweet();
          await ensureAgentCandidates();
          syncHeader();
          syncCand();
          renderAliasChips(tweet?.tweetId);
        } else alert('Could not load that ID');
      }
      return;
    }

    // agent nav (global browsing agent; does not erase alias caches)
    if ('agentPrev' in ds || 'agentNext' in ds) {
      agentIdx =
        'agentPrev' in ds
          ? (agentIdx - 1 + allAgents.length) % allAgents.length
          : (agentIdx + 1) % allAgents.length;
      syncHeader();
      candIdx = 0;
      await ensureAgentCandidates();
      renderAliasControls();
      syncCand();
      return;
    }

    // candidate nav (alias-focused or global)
    if ('candPrev' in ds) {
      setCandIdx(getCandIdx() - 1);
      syncCand();
      return;
    }
    if ('candNext' in ds) {
      setCandIdx(getCandIdx() + 1);
      syncCand();
      return;
    }

    // regenerate button: if alias-focused → only that alias; else global agent-level
    if ('regenerate' in ds) {
      if (focusAlias) {
        const aId = getAliasAgent(focusAlias);
        aliasCands.delete(keyAlias(aId, focusAlias, tweet?.tweetId));
        aliasIdx.set(keyAlias(aId, focusAlias, tweet?.tweetId), 0);
        await ensureAliasCandidates(focusAlias);
      } else {
        agentCache.delete(keyAgentTweet(currentAgent().id, tweet?.tweetId));
        candIdx = 0;
        await ensureAgentCandidates();
      }
      syncCand();
      renderAliasChips(tweet?.tweetId);
      return;
    }

    // Insert: post per selected alias with its own candidate (BG-only)
    if ('insert' in ds) {
      if (!tweet?.tweetId) {
        alert('Missing tweet id to reply to.');
        return;
      }

      const targets = Array.from(selectedAliases);
      if (!targets.length) {
        const fallbackAlias =
          (currentAgent() as any)?.postingAlias || readAlias;
        selectedAliases.add(fallbackAlias);
        await ensureAliasCandidates(fallbackAlias);
        renderAliasControls();
      }

      (button as HTMLButtonElement).disabled = true;
      for (const alias of Array.from(selectedAliases)) {
        const aId = getAliasAgent(alias);
        await ensureAliasCandidates(alias);
        const list = aliasCands.get(keyAlias(aId, alias, tweet.tweetId)) || [];
        const idx = aliasIdx.get(keyAlias(aId, alias, tweet.tweetId)) ?? 0;
        const chosen = list[idx]?.text || '';
        if (!chosen) continue;
        try {
          await window.desktopAPI.postReplyBg(alias, tweet.tweetId!, chosen);
          toast(`✅ Posted as ${alias}`);
        } catch (e) {
          toast(`⚠️ Failed as ${alias}`);
          console.warn('[AIReply] post failed', alias, e);
        }
      }
      (button as HTMLButtonElement).disabled = false;
      return;
    }
  });

  // keyboard
  const keyHandler = (e: KeyboardEvent) => {
    if (!document.body.contains(wrap)) {
      document.removeEventListener('keydown', keyHandler, true);
      return;
    }
    if (e.key === 'Escape') {
      wrap.remove();
      return;
    }
    if (e.shiftKey && e.key === 'ArrowLeft') {
      agentIdx = (agentIdx - 1 + allAgents.length) % allAgents.length;
      syncHeader();
      candIdx = 0;
      ensureAgentCandidates().then(syncCand);
      renderAliasControls();
    } else if (e.shiftKey && e.key === 'ArrowRight') {
      agentIdx = (agentIdx + 1) % allAgents.length;
      syncHeader();
      candIdx = 0;
      ensureAgentCandidates().then(syncCand);
      renderAliasControls();
    } else if (e.key === 'ArrowLeft') {
      setCandIdx(getCandIdx() - 1);
      syncCand();
    } else if (e.key === 'ArrowRight') {
      setCandIdx(getCandIdx() + 1);
      syncCand();
    }
  };
  document.addEventListener('keydown', keyHandler, true);

  /* ---------------- BG-only initial load ---------------- */
  syncHeader();
  renderAliasControls();

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function loadTweetBgWithRetry(
    alias: string
  ): Promise<TweetPreview | null> {
    // optional: ensure bg engine is alive (if you exposed such an IPC)
    try {
      // @ts-ignore optional IPC
      await (window.desktopAPI as any)?.ensureBg?.(alias);
    } catch {}
    // Try several times while the offscreen window hydrates its timeline
    for (let i = 0; i < 6; i++) {
      try {
        const t1 = await window.desktopAPI
          .getAnyTweetBg(alias)
          .catch(() => null);
        if (t1?.tweetText) return t1;

        // Nudge timeline by one step
        const t2 = await window.desktopAPI
          .navTweetBg(alias, 'next')
          .catch(() => null);
        if (t2?.tweetText) return t2;
      } catch {}
      await sleep(350);
    }
    return null;
  }

  try {
    let t = await loadTweetBgWithRetry(readAlias);
    if (t && !t.imageDataUrl && t.tweetId) {
      const bgImg = await window.desktopAPI.getTweetByIdBg(
        readAlias,
        t.tweetId
      );
      if (bgImg?.imageDataUrl) t.imageDataUrl = bgImg.imageDataUrl;
    }
    tweet = t;
  } catch (e) {
    console.warn('[AIReply] tweet load failed', e);
  }

  if (!tweet || !tweet.tweetText) {
    tweetTextPre.textContent =
      'No tweet found in background window. Make sure the alias is logged in.';
    return;
  }

  syncTweet();
  await ensureAgentCandidates();
  syncCand();
}
