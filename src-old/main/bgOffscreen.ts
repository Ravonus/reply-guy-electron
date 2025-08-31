// agents-desktop/src/main/bgOffscreen.ts
import { app, BrowserWindow, ipcMain, session } from 'electron';

/* ========================================================================
 * Offscreen background engine for X (Twitter):
 *  - Strict navigation with timeouts (no silent hangs)
 *  - Tight tweet-card capture (DIP coords) + author handle
 *  - Visible-tweet helpers: getAnyTweet, getTweetById, navTweet
 *  - Background posting (postReply:bg) using sendInputEvent (visible-style)
 *  - Auto-follow job (start/stop/status) with slow pacing and BFS crawl
 *    (mutuals counted AGAINST YOUR SEEDS; seeds are followed first)
 * ===================================================================== */

const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let preloadJsPath = '';

const offscreenWins = new Map<string, BrowserWindow>(); // alias -> hidden offscreen BW

try {
  app.commandLine.appendSwitch('enable-logging');
  app.commandLine.appendSwitch('log-level', '0');
} catch {
  /* noop */
}

/* --------------------------- small utilities --------------------------- */
function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
const norm = (h: string) => h.replace(/^@/, '').trim().toLowerCase();

function onceFinishLoad(wc: Electron.WebContents) {
  return new Promise<void>((resolve) => {
    if (wc.isLoadingMainFrame()) wc.once('did-finish-load', () => resolve());
    else resolve();
  });
}
function oncePaint(wc: Electron.WebContents, timeout = 2500) {
  return new Promise<void>((resolve) => {
    let done = false;
    const onPaint = () => {
      if (done) return;
      done = true;
      wc.off('paint', onPaint as any);
      resolve();
    };
    wc.on('paint', onPaint as any);
    setTimeout(() => {
      if (done) return;
      wc.off('paint', onPaint as any);
      resolve();
    }, timeout);
  });
}

function attachOffscreenDebug(bw: BrowserWindow, alias: string) {
  bw.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    const lvl = ['LOG', 'WARN', 'ERROR'][level] ?? String(level);
    console.log(`[off:${alias}] [${lvl}] ${message} (${sourceId}:${line})`);
  });
  bw.webContents.on('did-start-loading', () =>
    console.log(`[off:${alias}] did-start-loading`)
  );
  bw.webContents.on('did-finish-load', () =>
    console.log(`[off:${alias}] did-finish-load ${bw.webContents.getURL()}`)
  );
  bw.webContents.on('did-navigate', (_e, url) =>
    console.log(`[off:${alias}] did-navigate ${url}`)
  );
  bw.webContents.on('did-navigate-in-page', (_e, url) =>
    console.log(`[off:${alias}] did-nav-in-page ${url}`)
  );
  bw.webContents.on('did-fail-load', (_e, code, desc, url) =>
    console.error(`[off:${alias}] did-fail-load`, code, desc, url)
  );
  bw.webContents.on('render-process-gone', (_e, details) =>
    console.error(`[off:${alias}] render gone`, details)
  );
}

function getOffscreen(alias: string) {
  let win = offscreenWins.get(alias);
  if (win && !win.isDestroyed()) return win;

  console.log(`[off:${alias}] getOffscreen create`);
  win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 1600,
    backgroundColor: '#000000',
    frame: false,
    transparent: false,
    webPreferences: {
      offscreen: true,
      partition: `persist:bot-${alias}`,
      preload: preloadJsPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  try {
    win.webContents.setUserAgent(CHROME_UA);
  } catch {}
  attachOffscreenDebug(win, alias);
  offscreenWins.set(alias, win);
  return win;
}

async function isLoggedIn(alias: string) {
  const ses = session.fromPartition(`persist:bot-${alias}`);
  const cookies = await ses.cookies.get({ domain: 'x.com' });
  return cookies.some((c) => c.name === 'auth_token');
}

/* ------------------------ strict navigation helpers ------------------------ */
async function waitForLoadOrTimeout(
  wc: Electron.WebContents,
  timeoutMs = 12000
): Promise<boolean> {
  if (!wc.isLoadingMainFrame()) return true;
  return await new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      try {
        wc.removeListener('did-finish-load', onOK);
        wc.removeListener('did-fail-load', onFail);
      } catch {}
      resolve(ok);
    };
    const onOK = () => done(true);
    const onFail = () => done(false);
    wc.once('did-finish-load', onOK);
    wc.once('did-fail-load', onFail);
    setTimeout(() => done(false), timeoutMs);
  });
}
async function waitForPaintOrTimeout(
  wc: Electron.WebContents,
  timeoutMs = 2500
): Promise<boolean> {
  return await new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      try {
        wc.off('paint', onPaint as any);
      } catch {}
      resolve(ok);
    };
    const onPaint = () => finish(true);
    wc.on('paint', onPaint as any);
    setTimeout(() => finish(false), timeoutMs);
  });
}

/** strict offscreen navigation (never hangs silently) */
async function navigateAndFrameStrict(
  bw: BrowserWindow,
  url: string,
  alias = 'off',
  timeoutMs = 15000
): Promise<boolean> {
  const wc = bw.webContents;
  const current = wc.getURL();

  console.log(
    `[${alias}] navStrict → ${url} (current=${current || '(blank)'})`
  );

  let loaded = true;
  if (current !== url) {
    try {
      await wc.loadURL(url, { userAgent: CHROME_UA });
      loaded = await waitForLoadOrTimeout(wc, Math.min(timeoutMs, 10000));
    } catch (e) {
      console.error(`[${alias}] loadURL error`, e);
      loaded = false;
    }
  } else {
    loaded = await waitForLoadOrTimeout(wc, 2000);
  }
  console.log(`[${alias}] navStrict did-finish-load=${loaded}`);

  const painted = await waitForPaintOrTimeout(wc, 3000);
  console.log(`[${alias}] navStrict first-paint=${painted}`);

  await wait(200); // SPA hydrate grace
  try {
    await wc.executeJavaScript(
      `console.warn("[AI] PAGE READY", location.href)`
    );
  } catch {}

  return loaded || painted;
}
// convenience shim
async function navigateAndFrame(win: BrowserWindow, url: string) {
  return navigateAndFrameStrict(win, url, 'off', 15000);
}

/* --------------------------- tweet readiness & capture --------------------------- */
async function waitForTweetReady(
  win: BrowserWindow,
  opts?: { tweetId?: string; timeoutMs?: number }
) {
  const timeoutMs = opts?.timeoutMs ?? 7000;
  const js = `
    (function waitTweet(id, timeoutMs){
      const t0 = Date.now();
      function visArts(){
        var arts = Array.from(document.querySelectorAll('article[role="article"], div[data-testid="tweet"]'));
        return arts.filter(a=>{
          var r=a.getBoundingClientRect();
          return r.width>0 && r.height>0 && r.top>=0 && r.top<(window.innerHeight||900);
        });
      }
      function txtOK(n){
        var tEls = n.querySelectorAll('[data-testid="tweetText"],[data-testid="postText"]');
        var text=""; for(var i=0;i<tEls.length;i++){ text+=((tEls[i].textContent||"").trim()+"\\n"); }
        return text.trim().length>0;
      }
      function hasId(n,id){
        var link=n.querySelector('a[href*="/status/"]');
        if(!link) return false;
        var m=(link.getAttribute('href')||'').match(/\\/status\\/(\\d+)/);
        return m && m[1]===id;
      }
      return new Promise(function(resolve){
        (function loop(){
          var vis = visArts();
          if (id){
            for (var i=0;i<vis.length;i++){
              if (hasId(vis[i], id) && txtOK(vis[i])) return resolve(true);
            }
          } else {
            if (vis.length && txtOK(vis[0])) return resolve(true);
          }
          if (Date.now()-t0 > timeoutMs) return resolve(false);
          requestAnimationFrame(loop);
        })();
      });
    })(${opts?.tweetId ? JSON.stringify(opts.tweetId) : 'null'}, ${timeoutMs});
  `;
  try {
    const ok = await win.webContents.executeJavaScript(js);
    console.log(`[off] waitForTweetReady -> ${ok ? 'ready' : 'timeout'}`);
    return !!ok;
  } catch (e) {
    console.log('[off] waitForTweetReady error', e);
    return false;
  }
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

    var handle="";
    var links = node.querySelectorAll('a[href^="/"]');
    for (var i=0;i<links.length;i++){
      var href = links[i].getAttribute("href")||"";
      if (/^\\/[A-Za-z0-9_]{1,15}(\\/)?$/.test(href) && href.indexOf("/status/")===-1) {
        handle = href.replace(/^\\//,""); break;
      }
    }

    var r=node.getBoundingClientRect();
    return { tweetText:text, tweetId:id, tweetAuthorHandle:handle, rect:{ x:r.left, y:r.top, w:r.width, h:r.height } };
  }

  var arts = Array.from(document.querySelectorAll('article[role="article"], div[data-testid="tweet"]'));
  for (var i=0;i<arts.length;i++){
    var r = arts[i].getBoundingClientRect();
    if (r.width>0 && r.height>0 && r.top >= 0 && r.top < (window.innerHeight||900)) {
      var d = extract(arts[i]); if (d.tweetText) return d;
    }
  }
  return null;
})();
`;

async function captureOnce(win: BrowserWindow) {
  const data = await win.webContents.executeJavaScript(
    EXTRACT_VISIBLE_TWEET_JS
  );
  if (!data || !data.rect) {
    console.log('[off] captureOnce -> no article yet');
    return {
      tweetText: '',
      tweetId: undefined,
      tweetAuthorHandle: '',
      imageDataUrl: '',
    };
  }
  const pad = 8;
  const x = Math.max(0, Math.round(data.rect.x) - pad);
  const y = Math.max(0, Math.round(data.rect.y) - pad);
  const w = Math.max(1, Math.round(data.rect.w) + pad * 2);
  const h = Math.max(1, Math.round(data.rect.h) + pad * 2);

  if (w < 20 || h < 20) {
    console.log('[off] captureOnce -> tiny rect', { x, y, w, h });
    return {
      tweetText: '',
      tweetId: undefined,
      tweetAuthorHandle: '',
      imageDataUrl: '',
    };
  }

  const img = await win.webContents.capturePage({ x, y, width: w, height: h });
  const imageDataUrl = img.isEmpty() ? '' : img.toDataURL();

  console.log(
    '[off] captureOnce -> rect',
    { x, y, w, h },
    'len',
    (data.tweetText || '').length
  );

  return {
    tweetText: data.tweetText || '',
    tweetId: data.tweetId,
    tweetAuthorHandle: data.tweetAuthorHandle || '',
    imageDataUrl,
  };
}

async function captureVisibleStable(
  win: BrowserWindow,
  opts?: { tweetId?: string; retries?: number; delayMs?: number }
) {
  const retries = opts?.retries ?? 6;
  const delayMs = opts?.delayMs ?? 180;

  await waitForTweetReady(win, { tweetId: opts?.tweetId });

  for (let i = 0; i < retries; i++) {
    const snap = await captureOnce(win);
    if (snap.tweetText && snap.imageDataUrl) return snap;
    // @ts-ignore
    if (typeof (win.webContents as any).invalidate === 'function')
      (win.webContents as any).invalidate();
    await wait(delayMs);
  }
  return await captureOnce(win);
}

function navToArticleJS(dir: 'next' | 'prev') {
  const step = dir === 'next' ? '+ 1' : '- 1';
  return `
    (function(){
      var arts = Array.from(document.querySelectorAll('article[role="article"], div[data-testid="tweet"]'));
      var H = (window.innerHeight||900);
      arts.sort(function(a,b){ return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });

      var center = H/2, cur=-1;
      for (var i=0;i<arts.length;i++){
        var r=arts[i].getBoundingClientRect();
        if (r.width>0 && r.height>0 && r.top < center && r.bottom > center) { cur=i; break; }
      }
      if (cur===-1) {
        for (var j=0;j<arts.length;j++){
          var r2=arts[j].getBoundingClientRect();
          if (r2.width>0 && r2.height>0 && r2.top >= 0 && r2.top < H) { cur=j; break; }
        }
      }
      if (cur===-1) return false;

      var next = cur ${step};
      if (next < 0) next = 0;
      if (next >= arts.length) next = arts.length - 1;

      var target = arts[next];
      if (!target) return false;
      try { target.scrollIntoView({ block:'center', behavior:'auto' }); } catch(_) { target.scrollIntoView(true); }
      console.log('[AI] NAV -> ${dir}', 'to index', next);
      return true;
    })();
  `;
}

/* ========================= AUTO-FOLLOW JOB (background) ========================= */
type FollowOptions = {
  alias: string;
  targetCount: number;
  seeds: string[]; // seeds to match mutuals AGAINST
  mutualThreshold: number; // min seeds matched in “Followed by …”
  maxDepth?: number;
  source?: 'followers' | 'following';
  pace?: { minMs?: number; maxMs?: number };
};

type FollowSummary = {
  ok: boolean;
  alias: string;
  target: number;
  followed: string[];
  visited: string[];
  attempted: number;
  logs: string[];
  done: boolean;
};

type FollowJob = {
  id: string;
  opts: FollowOptions;
  abort: boolean;
  startedAt: number;
  finishedAt?: number;
  followed: Set<string>;
  visited: Set<string>;
  attempted: Set<string>;
  logs: string[];
  running: boolean;
};

const followJobs = new Map<string, FollowJob>(); // one job per alias
const jobKey = (alias: string) => norm(alias);
const jitter = (min: number, max: number) =>
  Math.floor(min + Math.random() * Math.max(1, max - min));

/** followers/following list readiness */
function waitForUserListJS(timeoutMs: number) {
  return `
    (function(timeoutMs){
      const t0 = Date.now();
      return new Promise(function(resolve){
        (function loop(){
          var rows = document.querySelectorAll('[data-testid="UserCell"]');
          if (rows && rows.length) return resolve(true);
          if (Date.now()-t0 > timeoutMs) return resolve(false);
          requestAnimationFrame(loop);
        })();
      });
    })(${timeoutMs});
  `;
}

/** mutuals against seedsLower; fallback to generic pill count if seeds empty */
function extractFollowSliceJS(threshold: number, seedsLower: string[]) {
  return `
    (function(threshold, seeds){
      function handleFromCell(cell){
        var a = Array.from(cell.querySelectorAll('a[href^="/"]'))
          .find(a=>/^\\/[A-Za-z0-9_]{1,15}$/.test(a.getAttribute('href')||''));
        return a ? a.getAttribute('href').replace(/^\\//,'') : null;
      }
      function mutualCount(cell){
        var pill = Array.from(cell.querySelectorAll('span')).map(s=>s.textContent||'').find(t=>/^Followed by /.test(t||''));
        var text = pill || (cell.textContent||'');
        var low  = (text||'').toLowerCase();
        if (seeds && seeds.length){
          var m=0;
          for (var i=0;i<seeds.length;i++){
            if (!seeds[i]) continue;
            if (low.indexOf(seeds[i]) >= 0) m++;
          }
          return m;
        } else {
          var mtxt = ((text||'').match(/Followed by (.+?)(?:, and | and |\\n|$)/)||[])[1]||'';
          if (!mtxt) return 0;
          var parts = mtxt.split(/,| and /).map(function(s){return (s||'').trim();}).filter(Boolean);
          return parts.length;
        }
      }
      var cells = Array.from(document.querySelectorAll('[data-testid="UserCell"]'));
      var present = [];
      var candidates = [];
      for (var i=0;i<cells.length;i++){
        var c = cells[i], h = handleFromCell(c);
        if (h) present.push(h);
        var followBtn = c.querySelector('[data-testid="follow"], [data-testid$="-follow"], [aria-label^="Follow @"]');
        if (followBtn){
          var mc = mutualCount(c);
          if (mc >= threshold) candidates.push({ handle: h, mutuals: mc });
        }
      }
      return { present: present, candidates: candidates };
    })(${threshold}, ${JSON.stringify(
    []
  )}); // we inject seedsLower at callsite to keep serialization simple
  `;
}

function extractFollowSliceWithSeeds(
  win: BrowserWindow,
  threshold: number,
  seedsLower: string[]
) {
  // pass seeds via a second eval to avoid huge inlined strings in code
  const js = extractFollowSliceJS(threshold, []);
  return win.webContents.executeJavaScript(
    js.replace('JSON.stringify([])', JSON.stringify(seedsLower))
  );
}

function clickFollowForHandleJS(userHandle: string) {
  return `
    (function(target){
      var cells = Array.from(document.querySelectorAll('[data-testid="UserCell"]'));
      for (var i=0;i<cells.length;i++){
        var cell = cells[i];
        // try to resolve handle
        var handle = (function(){
          var a = Array.from(cell.querySelectorAll('a[href^="/"]')).find(a=>/^\\/[A-Za-z0-9_]{1,15}$/.test(a.getAttribute('href')||''));
          return a ? a.getAttribute('href').replace(/^\\//,'') : null;
        })();
        if (!handle) continue;
        if (handle.toLowerCase() !== target.toLowerCase()) continue;

        // broader follow selectors
        var btn = cell.querySelector('[data-testid="follow"], [data-testid$="-follow"], [aria-label^="Follow @"]');
        if (!btn) {
          // sometimes the button is nested, try the first role=button with "Follow" text
          btn = Array.from(cell.querySelectorAll('[role="button"]')).find(el=>/\\bfollow\\b/i.test((el.textContent||"")));
        }
        if (btn){ btn.dispatchEvent(new MouseEvent('click', { bubbles:true })); return true; }
        return false;
      }
      return false;
    })(${JSON.stringify(userHandle)});
  `;
}

/** Follow on a profile page */
function clickProfileFollowJS() {
  return `
    (function(){
      // prefer explicit testids
      var btn = document.querySelector('[data-testid="follow"], [data-testid$="-follow"], [aria-label^="Follow @"]');
      if (!btn) {
        btn = Array.from(document.querySelectorAll('[role="button"]')).find(el=>{
          var t=(el.textContent||"").trim().toLowerCase();
          return t==="follow" || t.startsWith("follow @");
        });
      }
      if (btn){ btn.dispatchEvent(new MouseEvent('click', { bubbles:true })); return true; }
      return false;
    })();
  `;
}

/** ensure we follow a given handle (profile page), returns true if clicked */
async function followSeedIfNeeded(bw: BrowserWindow, handle: string) {
  const url = `https://x.com/${handle}`;
  await navigateAndFrameStrict(bw, url, 'off-seed', 15000);
  // quick heuristic: if a "Following" button exists, skip
  const already = await bw.webContents.executeJavaScript(`
    (function(){
      var t = (document.body.textContent||"").toLowerCase();
      // weak check: if there's "Following" button visible, assume we follow
      var has = Array.from(document.querySelectorAll('[role="button"]')).some(el=>/\\bfollowing\\b/i.test(el.textContent||""));
      return has;
    })();
  `);
  if (already) return false;
  const clicked = await bw.webContents.executeJavaScript(
    clickProfileFollowJS()
  );
  return !!clicked;
}

async function runFollow(job: FollowJob) {
  const {
    alias,
    targetCount,
    seeds,
    mutualThreshold,
    maxDepth = 2,
    source = 'followers',
    pace,
  } = job.opts;
  const bw = getOffscreen(alias);

  if (!(await isLoggedIn(alias))) throw new Error('not-logged-in');

  const seedsLower = (seeds || []).map(norm).filter(Boolean);
  const minMs = Math.max(1200, pace?.minMs ?? 2000);
  const maxMs = Math.max(minMs + 200, pace?.maxMs ?? 4000);
  const slowSleep = async () => await wait(jitter(minMs, maxMs));

  // 0) ensure we follow each seed first (so the "Followed by ..." pill reflects the seeds we follow)
  for (const s of seedsLower) {
    if (job.abort) break;
    try {
      const did = await followSeedIfNeeded(bw, s);
      if (did) {
        job.logs.push(`seed-follow @${s}`);
        await slowSleep();
      }
    } catch (e: any) {
      job.logs.push(`seed-follow err @${s}: ${String(e?.message ?? e)}`);
    }
  }

  // 1) BFS queue
  const queue: Array<{ handle: string; depth: number }> = [];
  const seen = new Set<string>();
  const enqueue = (h: string, depth = 0) => {
    const n = norm(h);
    if (!seen.has(n)) {
      seen.add(n);
      queue.push({ handle: n, depth });
    }
  };

  (seedsLower || []).forEach((h) => enqueue(h, 0));

  async function crawlList(seed: string, depth: number) {
    const url = `https://x.com/${seed}/${source}`;
    job.logs.push(`visit ${url}`);
    await navigateAndFrameStrict(bw, url, `off:${alias}`, 15000);
    const ready = await bw.webContents.executeJavaScript(
      waitForUserListJS(8000)
    );
    if (!ready) {
      job.logs.push(`no list for @${seed}`);
      return;
    }

    let pages = 0;
    let noFindStreak = 0;
    let dynThreshold = Math.max(0, mutualThreshold);

    while (!job.abort && pages < 18 && job.followed.size < targetCount) {
      // try with current threshold
      const slice = await extractFollowSliceWithSeeds(
        bw,
        dynThreshold,
        seedsLower
      );
      const present: string[] = slice?.present || [];
      const candidates: Array<{ handle: string; mutuals: number }> =
        slice?.candidates || [];

      // enqueue FOF
      for (const h of present) if (depth + 1 <= maxDepth) enqueue(h, depth + 1);

      let foundOnPage = 0;

      // follow 1–2 per page
      for (const c of candidates) {
        if (job.abort || job.followed.size >= targetCount) break;
        const h = norm(c.handle || '');
        if (!h || job.followed.has(h) || job.attempted.has(h)) continue;
        const clicked = await bw.webContents.executeJavaScript(
          clickFollowForHandleJS(h)
        );
        job.attempted.add(h);
        if (clicked) {
          job.logs.push(`+ follow @${h} (seed-mutuals=${c.mutuals})`);
          job.followed.add(h);
          await slowSleep();
          foundOnPage++;
          if (foundOnPage >= 2) break;
        }
      }

      if (foundOnPage === 0) {
        noFindStreak++;
        // dynamic threshold fallback: after 3 empty pages, relax; after 6, allow 0 (unfiltered) but still follow max 1 per page
        if (noFindStreak === 3 && dynThreshold > 1) {
          dynThreshold = 1;
          job.logs.push(`threshold→1 (relax)`);
        } else if (noFindStreak >= 6 && dynThreshold > 0) {
          dynThreshold = 0;
          job.logs.push(`threshold→0 (fallback)`);
        }

        // If still nothing at threshold 0, try to follow first visible non-followed present handle (1 per page)
        if (dynThreshold === 0 && present.length) {
          const pick = present
            .map(norm)
            .find((h) => !job.followed.has(h) && !job.attempted.has(h));
          if (pick) {
            const clicked = await bw.webContents.executeJavaScript(
              clickFollowForHandleJS(pick)
            );
            job.attempted.add(pick);
            if (clicked) {
              job.logs.push(`+ follow (fallback) @${pick}`);
              job.followed.add(pick);
              await slowSleep();
            }
          }
        }
      } else {
        noFindStreak = 0; // reset streak if we found any
      }

      // scroll for more
      await bw.webContents.executeJavaScript(
        `window.scrollBy(0, ${jitter(600, 900)});`
      );
      await wait(jitter(650, 950));
      pages++;
    }

    job.visited.add(seed);
  }

  // run BFS
  while (!job.abort && queue.length && job.followed.size < targetCount) {
    const { handle, depth } = queue.shift()!;
    if (job.visited.has(handle)) continue;
    try {
      await crawlList(handle, depth);
      await slowSleep();
    } catch (e: any) {
      job.logs.push(`err @${handle}: ${String(e?.message ?? e)}`);
    }
  }
}

/* --------------------------- public init --------------------------- */
export function initBgOffscreen(preloadPathFromMain: string) {
  preloadJsPath = preloadPathFromMain;

  ipcMain.on('dbg:log', (_e, payload: any) => {
    try {
      const { ns, msg, ...rest } = payload || {};
      console.log(`[dbg:${ns || 'unknown'}] ${msg}`, rest);
    } catch {
      console.log('[dbg] (payload)', payload);
    }
  });

  ipcMain.handle(
    'bot:bgDebugPing',
    async (_e, { alias }: { alias: string }) => {
      const bw = getOffscreen(alias);
      await bw.webContents.executeJavaScript(
        `console.log("[AI] BG DEBUG PING", Date.now())`
      );
      return true;
    }
  );

  // tweet helpers
  ipcMain.handle('bot:getAnyTweet:bg', async (_e, { alias }) => {
    const bw = getOffscreen(alias);
    if (!(await isLoggedIn(alias)))
      return {
        error: 'not-logged-in',
        tweetText: '',
        tweetId: undefined,
        tweetAuthorHandle: '',
        imageDataUrl: '',
      };
    try {
      await navigateAndFrame(bw, 'https://x.com/home');
      return await captureVisibleStable(bw);
    } catch (e: any) {
      console.error(`[off:${alias}] getAnyTweet error`, e);
      return {
        error: String(e?.message ?? e),
        tweetText: '',
        tweetId: undefined,
        tweetAuthorHandle: '',
        imageDataUrl: '',
      };
    }
  });

  ipcMain.handle('bot:getTweetById:bg', async (_e, { alias, tweetId }) => {
    const bw = getOffscreen(alias);
    if (!(await isLoggedIn(alias)))
      return {
        error: 'not-logged-in',
        tweetText: '',
        tweetId,
        tweetAuthorHandle: '',
        imageDataUrl: '',
      };
    try {
      await navigateAndFrame(bw, `https://x.com/i/status/${tweetId}`);
      return await captureVisibleStable(bw, { tweetId });
    } catch (e: any) {
      console.error(`[off:${alias}] getTweetById error`, e);
      return {
        error: String(e?.message ?? e),
        tweetText: '',
        tweetId,
        tweetAuthorHandle: '',
        imageDataUrl: '',
      };
    }
  });

  ipcMain.handle('bot:navTweet:bg', async (_e, { alias, dir }) => {
    console.log(`[off:${alias}] navTweet:bg start dir=${dir}`);
    const bw = getOffscreen(alias);
    if (!(await isLoggedIn(alias))) {
      console.warn(`[off:${alias}] navTweet:bg not-logged-in`);
      return {
        error: 'not-logged-in',
        tweetText: '',
        tweetId: undefined,
        tweetAuthorHandle: '',
        imageDataUrl: '',
      };
    }
    try {
      const url = bw.webContents.getURL();
      const onHome = /https?:\/\/(?:x|twitter)\.com\/home(?:[/?#]|$)/i.test(
        url
      );
      if (!onHome) {
        console.log(`[off:${alias}] navTweet:bg navigate /home`);
        await navigateAndFrame(bw, 'https://x.com/home');
      }
      const didMove: boolean = await bw.webContents.executeJavaScript(
        navToArticleJS(dir)
      );
      console.log(`[off:${alias}] navTweet:bg didMove=${didMove}`);
      // @ts-ignore
      if (typeof (bw.webContents as any).invalidate === 'function')
        (bw.webContents as any).invalidate();
      await wait(150);
      const snap = await captureVisibleStable(bw);
      console.log(
        `[off:${alias}] navTweet:bg captured id=${snap.tweetId} len=${
          (snap.tweetText || '').length
        }`
      );
      return snap;
    } catch (e: any) {
      console.error(`[off:${alias}] navTweet error`, e);
      return {
        error: String(e?.message ?? e),
        tweetText: '',
        tweetId: undefined,
        tweetAuthorHandle: '',
        imageDataUrl: '',
      };
    }
  });

  // background poster (kept)
  ipcMain.handle(
    'bot:postReply:bg',
    async (
      _e,
      {
        alias,
        tweetId,
        replyText,
      }: { alias: string; tweetId: string; replyText: string }
    ) => {
      const bw = getOffscreen(alias);
      const isMac = process.platform === 'darwin';
      console.log(
        `[off:${alias}] postReply:bg START id=${tweetId} len=${replyText.length}`
      );

      if (!(await isLoggedIn(alias)))
        return {
          error: 'not-logged-in',
          tweetText: '',
          tweetId,
          tweetAuthorHandle: '',
          imageDataUrl: '',
        };

      try {
        console.log(
          `[off:${alias}] postReply:bg nav begin → /i/status/${tweetId}`
        );
        const ok = await navigateAndFrameStrict(
          bw,
          `https://x.com/i/status/${tweetId}`,
          `off:${alias}`,
          15000
        );
        console.log(`[off:${alias}] postReply:bg nav end ok=${ok}`);

        await bw.webContents.executeJavaScript(`
        (async function(){
          const wait = (sel, root=document, timeout=12000) => new Promise((res, rej)=>{
            const t0 = Date.now();
            (function loop(){
              const el = root.querySelector(sel);
              if (el) return res(el);
              if (Date.now()-t0>timeout) return rej('timeout '+sel);
              requestAnimationFrame(loop);
            })();
          });
          try { (await wait('[data-testid="reply"]')).click(); } catch(_){}
          return true;
        })();
      `);

        const point = await bw.webContents.executeJavaScript<{
          x: number;
          y: number;
        } | null>(`
        (async function(){
          const wait = (sel, root=document, timeout=12000) => new Promise((res, rej)=>{
            const t0 = Date.now();
            (function loop(){
              const el = root.querySelector(sel);
              if (el) return res(el);
              if (Date.now()-t0>timeout) return rej('timeout '+sel);
              requestAnimationFrame(loop);
            })();
          });
          let tb=null;
          try { tb = await wait('div[role="dialog"] div[role="textbox"]', document, 9000); } catch(_){}
          if (!tb) { try { tb = await wait('div[role="textbox"]', document, 6000); } catch(_) {} }
          if (!tb) return null;
          const r = tb.getBoundingClientRect();
          return { x: Math.floor(r.left + Math.min(10, r.width/2)), y: Math.floor(r.top + Math.min(10, r.height/2)) };
        })();
      `);
        if (!point)
          return {
            error: 'no-textbox',
            tweetText: '',
            tweetId,
            tweetAuthorHandle: '',
            imageDataUrl: '',
          };

        const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

        bw.webContents.sendInputEvent({
          type: 'mouseDown',
          x: point.x,
          y: point.y,
          button: 'left',
          clickCount: 1,
        });
        bw.webContents.sendInputEvent({
          type: 'mouseUp',
          x: point.x,
          y: point.y,
          button: 'left',
          clickCount: 1,
        });
        await sleep(8);

        bw.webContents.sendInputEvent({
          type: 'keyDown',
          keyCode: isMac ? 'Meta' : 'Control',
        });
        bw.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'A' });
        bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'A' });
        bw.webContents.sendInputEvent({
          type: 'keyUp',
          keyCode: isMac ? 'Meta' : 'Control',
        });
        await sleep(4);
        bw.webContents.sendInputEvent({
          type: 'keyDown',
          keyCode: 'Backspace',
        });
        bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' });
        await sleep(4);

        for (const ch of replyText) {
          if (ch === '\n') {
            bw.webContents.sendInputEvent({
              type: 'keyDown',
              keyCode: 'Enter',
            });
            bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
          } else {
            bw.webContents.sendInputEvent({ type: 'char', keyCode: ch });
          }
          await sleep(1);
        }
        bw.webContents.sendInputEvent({ type: 'char', keyCode: ' ' });
        bw.webContents.sendInputEvent({
          type: 'keyDown',
          keyCode: 'Backspace',
        });
        bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' });

        if (isMac) {
          bw.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Meta' });
          bw.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
          bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
          bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Meta' });
        } else {
          bw.webContents.sendInputEvent({
            type: 'keyDown',
            keyCode: 'Control',
          });
          bw.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
          bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
          bw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Control' });
        }

        await bw.webContents.executeJavaScript(`
        (function(){
          var b = document.querySelector('div[role="dialog"] [data-testid="tweetButton"]') ||
                  document.querySelector('[data-testid="tweetButton"]');
          if (b) { b.click(); return true; }
          return false;
        })();
      `);

        const snap = await captureVisibleStable(bw, { tweetId });
        console.log(
          `[off:${alias}] postReply:bg END id=${snap.tweetId} len=${
            (snap.tweetText || '').length
          }`
        );
        return snap;
      } catch (e: any) {
        console.error(`[off:${alias}] postReply:bg ERROR`, e);
        return {
          error: String(e?.message ?? e),
          tweetText: '',
          tweetId,
          tweetAuthorHandle: '',
          imageDataUrl: '',
        };
      }
    }
  );

  /* ---------- auto-follow job: start/stop/status ---------- */
  ipcMain.handle('bot:follow:start', async (_e, opts: FollowOptions) => {
    const alias = norm(opts.alias || '');
    if (!alias) throw new Error('alias required');
    const key = jobKey(alias);

    const exists = followJobs.get(key);
    if (exists && exists.running) return summarize(exists);

    const job: FollowJob = {
      id: `${alias}-${Date.now()}`,
      opts: {
        alias,
        targetCount: Math.max(1, opts.targetCount || 1),
        seeds: (opts.seeds || []).map(norm).filter(Boolean),
        mutualThreshold: Math.max(0, opts.mutualThreshold ?? 0),
        maxDepth: Math.max(0, opts.maxDepth ?? 2),
        source: opts.source === 'following' ? 'following' : 'followers',
        pace: {
          minMs: Math.max(800, opts.pace?.minMs ?? 2000),
          maxMs: Math.max(1000, opts.pace?.maxMs ?? 4000),
        },
      },
      abort: false,
      startedAt: Date.now(),
      finishedAt: undefined,
      followed: new Set(),
      visited: new Set(),
      attempted: new Set(),
      logs: [],
      running: false,
    };

    followJobs.set(key, job);
    (async () => {
      try {
        await runFollow(job);
      } catch (e: any) {
        job.logs.push(`fatal: ${String(e?.message ?? e)}`);
      } finally {
        job.running = false;
        job.finishedAt = Date.now();
      }
    })();

    return summarize(job);
  });

  ipcMain.handle(
    'bot:follow:stop',
    async (_e, { alias }: { alias: string }) => {
      const job = followJobs.get(jobKey(alias || ''));
      if (!job) return { ok: false, reason: 'no-job', done: true, logs: [] };
      job.abort = true;
      job.logs.push('abort requested');
      return summarize(job);
    }
  );

  ipcMain.handle(
    'bot:follow:status',
    async (_e, { alias }: { alias: string }) => {
      const job = followJobs.get(jobKey(alias || ''));
      if (!job) return { ok: false, reason: 'no-job', done: true, logs: [] };
      return summarize(job);
    }
  );
}
