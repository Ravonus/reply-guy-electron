// agents-desktop/src/main/index.ts
import { app, BrowserWindow, ipcMain, shell, session } from 'electron';

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { io, Socket } from 'socket.io-client';
import { z } from 'zod';
import store from './store';
import { ApiREST, Agent, AgentUpdate } from './apiRest';

import { initBgScraper } from './bgScraper';
import { initBgOffscreen } from './bgOffscreen';

//clear store
//store.clear();

/* ----------------- Paths / constants ----------------- */

// Avoid colliding with bundler-provided names
const __FILENAME = fileURLToPath(import.meta.url);
const __DIRNAME = path.dirname(__FILENAME);

const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// electron-vite sets this in dev for the renderer HMR server
const RENDERER_DEV_URL = process.env.ELECTRON_RENDERER_URL;

const hiddenBots = new Map<string, BrowserWindow>();

async function isLoggedIn(alias: string) {
  const ses = session.fromPartition(`persist:bot-${alias}`);
  const cookies = await ses.cookies.get({ domain: 'x.com' });
  return cookies.some((c) => c.name === 'auth_token');
}

async function navigateAndWait(win: BrowserWindow, url: string) {
  // only load if we aren’t already on the same route
  if (win.webContents.getURL() !== url) {
    await win.loadURL(url, { userAgent: CHROME_UA });
  }
  // wait for SPA to finish hydrate; did-finish-load fires once network finished
  await new Promise<void>((resolve) => {
    if (win.webContents.isLoadingMainFrame()) {
      win.webContents.once('did-finish-load', () => resolve());
    } else {
      resolve();
    }
  });
  // small grace for client-side rendering
  await wait(400);
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/* ----------------- Utilities ----------------- */

function isLikelyJwt(t: unknown): t is string {
  return typeof t === 'string' && t.split('.').length === 3;
}

function preloadPath(): string {
  const cjs = path.join(__DIRNAME, '../preload/index.cjs');
  const js = path.join(__DIRNAME, '../preload/index.js');
  const mjs = path.join(__DIRNAME, '../preload/index.mjs');
  const p = fs.existsSync(cjs)
    ? cjs
    : fs.existsSync(js)
    ? js
    : fs.existsSync(mjs)
    ? mjs
    : cjs;
  console.log(
    '[desktop] preload:',
    p,
    fs.existsSync(p) ? '(exists)' : '(MISSING)'
  );
  return p;
}

//initBgScraper(preloadPath());
initBgOffscreen(preloadPath());

/* ----------------- REST client ----------------- */

const apiRest = new ApiREST(store.get('apiUrl'), store.get('apiToken'));

async function refreshApiToken() {
  const apiUrl = store.get('apiUrl').replace(/\/$/, '');
  const workspaceId = store.get('workspaceId');
  try {
    const res = await fetch(`${apiUrl}/api/v1/auth/dev-token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ workspaceId }),
    });
    if (!res.ok) throw new Error(await res.text());
    const json = (await res.json()) as { token: string };
    store.set('apiToken', json.token);
    apiRest.setAuth(json.token);
    console.log('[desktop] got dev token for', workspaceId);
    return true;
  } catch (e) {
    console.error('[desktop] dev token fetch failed:', e);
    return false;
  }
}

/* ----------------- Windows / bots ----------------- */

let controlWin: BrowserWindow | null = null;
const bots = new Map<string, BrowserWindow>();
const aliasByWC = new Map<number, string>(); // webContents.id -> alias

function createControl() {
  const preload = preloadPath();
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.webContents.on('preload-error', (_e, preloadPathStr, error) => {
    console.error('[desktop] preload-error:', preloadPathStr, error);
  });

  if (RENDERER_DEV_URL) {
    console.log('[desktop] Loading renderer (dev):', RENDERER_DEV_URL);
    win.loadURL(RENDERER_DEV_URL).catch(async () => {
      const file = path.join(__DIRNAME, '../renderer/index.html');
      console.log('[desktop] Fallback to bundled renderer:', file);
      await win.loadFile(file);
    });
  } else {
    const file = path.join(__DIRNAME, '../renderer/index.html');
    console.log('[desktop] Loading bundled renderer:', file);
    win.loadFile(file);
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('closed', () => (controlWin = null));
  controlWin = win;
}

function getBot(alias: string) {
  const existing = bots.get(alias);
  if (existing && !existing.isDestroyed()) return existing;

  const preload = preloadPath();
  const win = new BrowserWindow({
    width: 1100,
    height: 900,
    title: `X – ${alias}`,
    webPreferences: {
      partition: `persist:bot-${alias}`,
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  aliasByWC.set(win.webContents.id, alias);

  // ✅ pass alias directly so we’re not racing on first injection
  attachTweetInjector(win, alias);

  win.on('closed', () => {
    aliasByWC.delete(win.webContents.id);
    bots.delete(alias);
  });
  bots.set(alias, win);
  return win;
}

async function openBotURL(alias: string, url: string) {
  const win = getBot(alias);
  if (win.webContents.getURL() !== url) await win.loadURL(url);
  win.show();
  win.focus();
}

// Strictly in-place reply insertion; no navigation; "type like a human"

// Strictly in-place typing with OS-level key events (no navigation)
async function insertDraft(alias: string, text: string, replyToId?: string) {
  const win = getBot(alias);

  const exec = <T>(code: string) =>
    win.webContents.executeJavaScript(code) as Promise<T>;

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // 1) Click Reply button for this tweet in the current DOM
  const clickReply = async () => {
    const code = `
      (function(){
        function clickFirstVisibleReply() {
          var btns = Array.from(document.querySelectorAll('[data-testid="reply"]'));
          for (var i=0;i<btns.length;i++){
            var b = btns[i], r=b.getBoundingClientRect();
            if (r.width>0 && r.height>0 && r.top>=0 && r.top<(window.innerHeight||800)) { b.click(); return true; }
          }
          return false;
        }
        var wanted = ${replyToId ? JSON.stringify(replyToId) : 'null'};
        if (wanted) {
          var anchors = Array.from(document.querySelectorAll('a[href*="/status/"]'));
          var hit = anchors.find(function(a){ var m=(a.getAttribute("href")||"").match(/\\/status\\/(\\d+)/); return m && m[1]===wanted; });
          if (hit) {
            var tweet = hit.closest('article[role="article"]') || hit.closest('div[data-testid="tweet"]') || hit;
            var reply = tweet && tweet.querySelector('[data-testid="reply"]');
            if (reply) { reply.scrollIntoView({block:"center"}); reply.click(); return {ok:true, via:"byId"}; }
          }
        }
        if (clickFirstVisibleReply()) return {ok:true, via:"inViewport"};
        return {ok:false};
      })();
    `;
    try {
      return await exec<{ ok: boolean; via?: string }>(code);
    } catch {
      return { ok: false };
    }
  };

  // 2) Focus the actual editor and return its center coords for a mouse click
  const focusEditorAndGetPoint = async () => {
    const code = `
      (async function(){
        const wait = (sel, root=document, timeout=12000) => new Promise((resolve,reject)=>{
          const t0 = Date.now();
          (function loop(){
            const el = root.querySelector(sel);
            if (el) return resolve(el);
            if (Date.now()-t0 > timeout) return reject("timeout "+sel);
            requestAnimationFrame(loop);
          })();
        });
        // prefer the reply dialog editor
        var editor = null;
        try { editor = await wait('div[role="dialog"] [data-testid^="tweetTextarea"] div[contenteditable="true"]'); } catch(_){}
        if (!editor) { try { editor = await wait('[data-testid^="tweetTextarea"] div[contenteditable="true"]'); } catch(_){} }
        if (!editor) return null;
        var r = editor.getBoundingClientRect();
        return { x: Math.floor(r.left + Math.min(r.width/2, 10)), y: Math.floor(r.top + Math.min(r.height/2, 10)) };
      })();
    `;
    try {
      return await exec<{ x: number; y: number } | null>(code);
    } catch {
      return null;
    }
  };

  // 3) Type like a human (char-by-char) using sendInputEvent to the focused editor
  const typeLikeHuman = async (s: string) => {
    for (const ch of s) {
      if (ch === '\n') {
        win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
        win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
      } else {
        // printable character
        win.webContents.sendInputEvent({ type: 'char', keyCode: ch });
      }
      // tiny delay helps the framework ingest keystrokes
      await sleep(2);
    }
  };

  // Click reply in place (no navigation)
  const clicked = (await clickReply()).ok;
  if (!clicked) {
    console.warn(
      '[desktop] insertDraft: no reply button found; not navigating'
    );
    return;
  }

  // Focus the real editor by clicking it once
  const pt = await focusEditorAndGetPoint();
  if (!pt) {
    console.warn('[desktop] insertDraft: editor not found');
    return;
  }
  // Focus via OS-level mouse click so caret lands in the real textbox
  win.webContents.sendInputEvent({
    type: 'mouseDown',
    x: pt.x,
    y: pt.y,
    button: 'left',
    clickCount: 1,
  });
  win.webContents.sendInputEvent({
    type: 'mouseUp',
    x: pt.x,
    y: pt.y,
    button: 'left',
    clickCount: 1,
  });
  await sleep(10);

  // Clear any leftover characters with Cmd/Ctrl+A then Delete (safer than innerHTML)
  const isMac = process.platform === 'darwin';
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode: isMac ? 'Meta' : 'Control',
  });
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'A' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'A' });
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode: isMac ? 'Meta' : 'Control',
  });
  await sleep(5);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Backspace' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' });
  await sleep(5);

  // Type the reply visibly like a user
  await typeLikeHuman(text);

  // Optional tiny nudge (space + backspace) to ensure Reply activates
  win.webContents.sendInputEvent({ type: 'char', keyCode: ' ' });
  await sleep(2);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Backspace' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' });
}

/* ----------------- Content-script injection into X ----------------- */

function attachTweetInjector(win: BrowserWindow, alias: string) {
  // forward console messages from the bot window for debugging
  win.webContents.on('console-message', (_e, level, message, _line, _src) => {
    // level: 0=log,1=warn,2=error
    const lvl = ['LOG', 'WARN', 'ERROR'][level] ?? level;
    console.log(`[bot:${alias}] [${lvl}] ${message}`);
  });

  const run = () => {
    const url = win.webContents.getURL();
    // Only inject on X
    if (!/https?:\/\/(x|twitter)\.com/i.test(url)) {
      // console note for visibility
      console.log(`[bot:${alias}] skip inject for non-x url: ${url}`);
      return;
    }
    const js = getTweetContentScript(alias);
    win.webContents.executeJavaScript(js).catch((err) => {
      console.error(`[bot:${alias}] inject error:`, err);
    });
  };

  win.webContents.on('dom-ready', run);
  win.webContents.on('did-finish-load', run);
  win.webContents.on('did-navigate-in-page', run);
  win.webContents.on('did-navigate', run);

  // kick once shortly after window opens (first paint safety)
  setTimeout(run, 300);
}

function getTweetContentScript(alias: string): string {
  return `
(function () {
  try {
    var STATIC_ALIAS = ${JSON.stringify(alias)};
    var BTN_CLASS  = "x-ai-reply-btn";
    var HOOK_ATTR  = "data-x-ai-reply-injected";

    // --- theme detect (dark vs light) ---
    function parseRGB(c){
      var m = (c||"").match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);
      return m ? [parseInt(m[1]),parseInt(m[2]),parseInt(m[3])] : [255,255,255];
    }
    var bg = getComputedStyle(document.body).backgroundColor;
    var rgb = parseRGB(bg);
    var luma = (0.2126*rgb[0] + 0.7152*rgb[1] + 0.0722*rgb[2]) / 255;
    var isDark = luma < 0.5 || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

    // X-ish palettes
    var palette = isDark ? {
      panel:   '#15202b',   // dark panel
      text:    '#e6e9ea',
      border:  'rgba(239,243,244,0.12)',
      primary: '#1d9bf0',
      overlay: 'rgba(0,0,0,0.60)',
      btnBg:   'transparent',
      btnText: '#e6e9ea',
    } : {
      panel:   '#ffffff',
      text:    '#0f141a',
      border:  '#e5e7eb',
      primary: '#000000',
      overlay: 'rgba(0,0,0,0.40)',
      btnBg:   'transparent',
      btnText: '#0f141a',
    };

    // --- styles (use CSS vars for both themes) ---
    (function injectStyles() {
      var prev = document.getElementById("__x_ai_reply_styles");
      if (prev) prev.remove();
      var style = document.createElement("style");
      style.id = "__x_ai_reply_styles";
      style.textContent =
        ":root{--x-panel:"+palette.panel+";--x-text:"+palette.text+";--x-border:"+palette.border+";--x-primary:"+palette.primary+";--x-overlay:"+palette.overlay+";--x-btn-bg:"+palette.btnBg+";--x-btn-text:"+palette.btnText+"}" +
        "."+BTN_CLASS+"{all:initial;font:12px system-ui;padding:4px 8px;border:1px solid var(--x-border);border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;margin-left:8px;background:var(--x-btn-bg);color:var(--x-btn-text)}" +
        "."+BTN_CLASS+":hover{filter:brightness(1.1)}" +
        "#__x_ai_reply_overlay{position:fixed;inset:0;display:flex;align-items:end;justify-content:center;background:var(--x-overlay);z-index:2147483647}" +
        "#__x_ai_reply_overlay .panel{background:var(--x-panel);color:var(--x-text);border:1px solid var(--x-border);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:640px;width:100%;margin:16px;padding:12px}" +
        "#__x_ai_reply_overlay h3{margin:0 0 8px 0;font:600 14px system-ui}" +
        "#__x_ai_reply_overlay .cand{border:1px solid var(--x-border);border-radius:10px;padding:10px;margin:6px 0;background:transparent;color:var(--x-text)}" +
        "#__x_ai_reply_overlay .meta{font:12px system-ui;color:rgba(127,127,127,.9);margin-top:4px}" +
        "#__x_ai_reply_overlay .btn{all:initial;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--x-border);border-radius:8px;padding:6px 10px;font:12px system-ui;cursor:pointer;color:var(--x-text)}" +
        "#__x_ai_reply_overlay .btn.primary{background:var(--x-primary);color:#fff;border-color:var(--x-primary)}";
      document.head.appendChild(style);
    })();

    function getApi(){ return (window && window["desktopAPI"]) ? window["desktopAPI"] : null; }

    function extractTweet(node){
      var tEls = node.querySelectorAll('[data-testid="tweetText"],[data-testid="postText"]');
      var text=""; for (var i=0;i<tEls.length;i++){ text += ((tEls[i].textContent||"").trim()+"\\n"); }
      text = text.trim();
      var id=null, link=node.querySelector('a[href*="/status/"]');
      if (link){ var m=(link.getAttribute("href")||"").match(/\\/status\\/(\\d+)/); if (m) id=m[1]; }
      else { var m2=location.pathname.match(/\\/status\\/(\\d+)/); if (m2) id=m2[1]; }
      return { text:text, id:id };
    }

    function findActionBar(article){
      return article.querySelector('[data-testid="tweetActionBar"]') ||
             article.querySelector('[role="group"]') ||
             (function(){ var r=article.querySelector('[data-testid="reply"]'); return r ? r.closest('[role="group"]') : null; })() ||
             article.lastElementChild || article;
    }

    function showOverlay(cands, onChoose){
      var old = document.getElementById("__x_ai_reply_overlay"); if (old) old.remove();
      var wrap = document.createElement("div");
      wrap.id="__x_ai_reply_overlay";
      wrap.innerHTML =
        '<div class="panel">'+
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'+
            '<h3>AI Reply candidates</h3>'+
            '<button class="btn" data-close>Close</button>'+
          '</div>'+
          '<div data-list></div>'+
        '</div>';
      var list = wrap.querySelector('[data-list]');
      list.innerHTML = (cands||[]).map(function(c,i){
        var safe = (c.text||"").replace(/[&<>"]/g,function(s){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[s];});
        var meta = [c.tone, c.risk, (c.tags||[]).join(", ")].filter(Boolean).join(" • ");
        return '<div class="cand"><div style="white-space:pre-wrap;font:13px system-ui">'+safe+'</div><div class="meta">'+meta+'</div><div style="margin-top:8px;display:flex;gap:8px"><button class="btn primary" data-choose="'+i+'">Insert</button></div></div>';
      }).join("");

      wrap.addEventListener("click", function(e){
        var t=e.target; if (t && t.dataset && (t.dataset.close!==undefined || t===wrap)) wrap.remove();
      });
      var buttons = list.querySelectorAll('[data-choose]');
      for (var i=0;i<buttons.length;i++){
        (function(btn){
          btn.addEventListener("click", function(){
            var idx = Number(btn.getAttribute("data-choose"));
            var chosen = cands[idx];
            if (chosen && chosen.text) onChoose(chosen.text);
            wrap.remove();
          });
        })(buttons[i]);
      }
      document.body.appendChild(wrap);
    }

    function injectInto(article){
      if (article.hasAttribute(HOOK_ATTR)) return;
      var bar = findActionBar(article);
      if (!bar) return;
      var btn = document.createElement("button");
      btn.className = BTN_CLASS;
      btn.textContent = "💡 AI Reply";
      btn.addEventListener("click", async function(e){
        e.stopPropagation();
        try{
          var api = getApi(); if (!api) return alert("desktopAPI not ready");
          // pick the first agent with this alias
          var agents = await api.listAgents(); 
          var alias = STATIC_ALIAS;
          var agent = Array.isArray(agents) ? agents.find(function(a){return a && a.postingAlias===alias;}) : null;
          if (!agent) return alert("Bind an agent to this alias first (postingAlias).");
          var data = extractTweet(article);
          if (!data.text) return alert("Couldn't read tweet text.");
          var resp = await api.proposeReplies(agent.id, { tweetText: data.text, desiredCount: 4 });
          var cands = (resp && resp.candidates) || [];
          if (!cands.length) return alert("No candidates returned from API.");
          showOverlay(cands, async function(chosenText){
            await api.composeBot(alias, chosenText, data.id || undefined);
            // no alert here—keep UX clean
          });
        }catch(err){ console.error("[x-inject] error:", err); }
      });
      bar.appendChild(btn);
      article.setAttribute(HOOK_ATTR, "1");
    }

    function scan(){
      var nodesA = document.querySelectorAll('article[role="article"]');
      var nodesB = document.querySelectorAll('div[data-testid="tweet"]');
      var seen = new Set(), injected=0;
      nodesA.forEach(function(n){ if(!seen.has(n)){ seen.add(n); var before=n.hasAttribute(HOOK_ATTR); injectInto(n); if(!before && n.hasAttribute(HOOK_ATTR)) injected++; }});
      nodesB.forEach(function(n){ if(!seen.has(n)){ seen.add(n); var before=n.hasAttribute(HOOK_ATTR); injectInto(n); if(!before && n.hasAttribute(HOOK_ATTR)) injected++; }});
      if (injected) console.log("[x-inject] injected", injected);
    }

    scan();
    var mo = new MutationObserver(scan);
    mo.observe(document, { childList:true, subtree:true });
    setInterval(scan, 1500);
  } catch (fatal) {
    console.error("[x-inject:fatal]", fatal);
  }
})();
  `;
}

function getExistingBot(alias: string) {
  const win = bots.get(alias);
  return win && !win.isDestroyed() ? win : null;
}

/* ----------------- IPC ----------------- */

ipcMain.handle(
  'bot:getVisibleTweet',
  async (_e, { alias }: { alias: string }) => {
    const win = getExistingBot(alias); // ✅ do NOT create a new window
    if (!win) {
      return { error: 'no-visible', tweetText: '', tweetId: undefined };
    }

    const EXTRACT_VISIBLE_TWEET_JS = `
(function(){
  function extract(node){
    var tEls = node.querySelectorAll('[data-testid="tweetText"],[data-testid="postText"]');
    var text=""; for (var i=0;i<tEls.length;i++){ text += ((tEls[i].textContent||"").trim()+"\\n"); }
    text = text.trim();

    var id=null, link=node.querySelector('a[href*="/status/"]');
    if (link){ var m=(link.getAttribute("href")||"").match(/\\/status\\/(\\d+)/); if (m) id=m[1]; }
    else { var m2=location.pathname.match(/\\/status\\/(\\d+)/); if (m2) id=m2[1]; }

    var r=node.getBoundingClientRect();
    // IMPORTANT: return DIP (CSS pixels), not multiplied by DPR
    return { tweetText:text, tweetId:id, rect:{ x:r.left, y:r.top, w:r.width, h:r.height } };
  }

  var arts = Array.from(document.querySelectorAll('article[role="article"], div[data-testid="tweet"]'));
  for (var i=0;i<arts.length;i++){
    var r = arts[i].getBoundingClientRect();
    if (r.width>0 && r.height>0 && r.top >= 0 && r.top < (window.innerHeight||900)) {
      var d = extract(arts[i]); if (d.tweetText) return d;
    }
  }
  // fallback: whole viewport (rare)
  var rb = document.body.getBoundingClientRect();
  return { tweetText:"", tweetId:undefined, rect:{ x:0, y:0, w:rb.width, h:rb.height } };
})();
`;

    try {
      const out = await win.webContents.executeJavaScript(
        EXTRACT_VISIBLE_TWEET_JS
      );
      return out || { tweetText: '', tweetId: undefined };
    } catch (e: any) {
      return {
        error: String(e?.message ?? e),
        tweetText: '',
        tweetId: undefined,
      };
    }
  }
);

// Bot window alias for content script
ipcMain.handle('bot:getAlias', (e) => aliasByWC.get(e.sender.id) ?? null);

ipcMain.handle(
  'api:compilePersonaPrompt',
  async (_e, { id }: { id: string }) => {
    return apiRest.compilePersonaPrompt(id);
  }
);

// Open / compose
ipcMain.handle(
  'bot:open',
  async (_e, { alias, url }: { alias: string; url?: string }) => {
    await openBotURL(alias, url ?? 'https://x.com/home');
    return true;
  }
);
ipcMain.handle(
  'bot:compose',
  async (
    _e,
    {
      alias,
      text,
      replyToId,
    }: { alias: string; text: string; replyToId?: string }
  ) => {
    if (!alias?.trim() || !text?.trim())
      throw new Error('alias and text required');
    await insertDraft(
      alias.trim(),
      text.trim(),
      replyToId?.trim() || undefined
    );
    return true;
  }
);

// REST API IPC
ipcMain.handle('api:listAgents', async () => apiRest.listAgents());
ipcMain.handle(
  'api:updateAgent',
  async (_e, { id, patch }: { id: string; patch: Partial<AgentUpdate> }) =>
    apiRest.updateAgent(id, patch)
);
ipcMain.handle(
  'api:setRest',
  async (_e, { url, token }: { url?: string; token?: string }) => {
    if (url) apiRest.setBaseUrl(url);
    apiRest.setAuth(token);
    return true;
  }
);
ipcMain.handle(
  'api:proposeReplies',
  async (
    _e,
    {
      agentId,
      tweetText,
      tweetAuthorHandle,
      desiredCount,
    }: {
      agentId: string;
      tweetText: string;
      tweetAuthorHandle?: string;
      desiredCount?: number;
    }
  ) => {
    return apiRest.proposeReplies(agentId, {
      tweetText,
      tweetAuthorHandle,
      desiredCount,
    });
  }
);

// Settings
ipcMain.handle('settings:get', () => store.store);
ipcMain.handle(
  'settings:update',
  async (_e, patch: Partial<Record<string, unknown>>) => {
    let shouldRefreshToken = false;
    for (const [k, v] of Object.entries(patch)) {
      if (typeof v !== 'undefined') {
        store.set(k as any, v);
        if (k === 'apiUrl') {
          apiRest.setBaseUrl(String(v));
          shouldRefreshToken = true;
        }
        if (k === 'workspaceId') {
          shouldRefreshToken = true;
        }
        if (k === 'apiToken') {
          if (isLikelyJwt(v)) {
            apiRest.setAuth(String(v));
          } else {
            store.set('apiToken', undefined as any);
            shouldRefreshToken = true;
          }
        }
      }
    }
    reconnectSocket();
    if (shouldRefreshToken) await refreshApiToken();
    return store.store;
  }
);
ipcMain.handle('api:refreshToken', async () => refreshApiToken());

/* ----------------- WebSocket (workspace) ----------------- */

const ComposePayload = z.object({
  alias: z.string().min(1),
  text: z.string().min(1),
  replyToId: z.string().optional(),
});

let socket: Socket | null = null;

function getWsEnv() {
  return {
    WS_URL: store.get('wsUrl'),
    WS_TOKEN: store.get('wsToken'),
    WORKSPACE_ID: store.get('workspaceId'),
  };
}

function connectSocket() {
  const { WS_URL, WS_TOKEN, WORKSPACE_ID } = getWsEnv();
  socket = io(WS_URL, {
    transports: ['websocket'],
    auth: { token: WS_TOKEN, workspaceId: WORKSPACE_ID },
  });

  socket.on('connect', () => {
    console.log(
      '[desktop] WS connected',
      socket!.id,
      'workspace:',
      WORKSPACE_ID
    );
    socket!.emit('hello', { kind: 'desktop', workspaceId: WORKSPACE_ID });
  });

  socket.on('compose', async (payload) => {
    const parsed = ComposePayload.safeParse(payload);
    if (!parsed.success) {
      console.warn('[desktop] Bad compose payload', parsed.error.flatten());
      return;
    }
    try {
      await insertDraft(
        parsed.data.alias,
        parsed.data.text,
        parsed.data.replyToId
      );
      socket!.emit('compose:done', { ok: true });
    } catch (err: unknown) {
      socket!.emit('compose:done', {
        ok: false,
        error: String((err as Error)?.message ?? err),
      });
    }
  });

  socket.on('disconnect', (reason) =>
    console.log('[desktop] WS disconnected:', reason)
  );
}

function reconnectSocket() {
  try {
    socket?.disconnect();
  } catch {}
  connectSocket();
}

/* ----------------- App lifecycle ----------------- */

app.whenReady().then(async () => {
  // --- inject default API URL from build-time env ---
  const bakedApiUrl = (import.meta.env.MAIN_VITE_API_URL ?? '').trim();
  const currentUrl = String(store.get('apiUrl') ?? '');
  const apiUrl =
    bakedApiUrl || currentUrl || 'https://reply-guy-site.netlify.app';
  if (currentUrl !== apiUrl) store.set('apiUrl', apiUrl);
  apiRest.setBaseUrl(apiUrl);
  // --------------------------------------------------

  // reset token logic (yours)
  store.delete('apiToken');

  const saved = store.get('apiToken');
  const envTok = process.env.API_TOKEN; // optional override
  const candidate = saved ?? envTok;
  if (isLikelyJwt(candidate)) {
    apiRest.setAuth(candidate);
    console.log('[desktop] using JWT from', saved ? 'store' : 'env');
  } else {
    await refreshApiToken();
  }

  createControl();
  connectSocket();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createControl();
});
