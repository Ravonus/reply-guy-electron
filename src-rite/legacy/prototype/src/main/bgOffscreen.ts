// agents-desktop/src/main/bgOffscreen.ts
import { app, BrowserWindow, ipcMain, session } from 'electron';

/* ========================================================================
 * Offscreen background engine for X:
 *  - strict navigation with timeouts
 *  - tweet capture helpers (kept)
 *  - background poster (kept)
 *  - AUTO-FOLLOW (NEW LOGIC):
 *      seeds -> collect EACH seed's /following list
 *      build frequency map (how many seeds follow a handle)
 *      follow in order by frequency, thresholded, with pacing
 *      seeds are followed first
 * ===================================================================== */

const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let preloadJsPath = '';

const offscreenWins = new Map<string, BrowserWindow>();

try {
  app.commandLine.appendSwitch('enable-logging');
  app.commandLine.appendSwitch('log-level', '0');
} catch {
  /* noop */
}

/* --------------------------- small utils --------------------------- */
const norm = (h: string) => h.replace(/^@/, '').trim().toLowerCase();
const jitter = (min: number, max: number) =>
  Math.floor(min + Math.random() * Math.max(1, max - min));
function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/* --------------------------- window helpers --------------------------- */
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

  win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 1600,
    backgroundColor: '#000000',
    frame: false,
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

/* ------------------------ strict navigation ------------------------ */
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
  await wait(200);
  try {
    await wc.executeJavaScript(
      `console.warn("[AI] PAGE READY", location.href)`
    );
  } catch {}
  return loaded || painted;
}
// shim
async function navigateAndFrame(win: BrowserWindow, url: string) {
  return navigateAndFrameStrict(win, url, 'off', 15000);
}

/* ======================= FOLLOW: DOM snippets ======================= */

// wait for user list (followers/following) to render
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

// extract visible handles on a /following page (slice)
function extractFollowingHandlesSliceJS() {
  return `
    (function(){
      function handleFromCell(cell){
        var a = Array.from(cell.querySelectorAll('a[href^="/"]'))
          .find(a=>/^\\/[A-Za-z0-9_]{1,15}$/.test(a.getAttribute('href')||''));
        return a ? a.getAttribute('href').replace(/^\\//,'') : null;
      }
      var cells = Array.from(document.querySelectorAll('[data-testid="UserCell"]'));
      var out = [];
      for (var i=0;i<cells.length;i++){
        var h = handleFromCell(cells[i]);
        if (h) out.push(h);
      }
      return Array.from(new Set(out));
    })();
  `;
}

// click Follow on a profile
function clickProfileFollowJS() {
  return `
    (function(){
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

// heuristic "already following?" check on profile
function isFollowingOnProfileJS() {
  return `
    (function(){
      // look for a "Following" state
      var btn = Array.from(document.querySelectorAll('[role="button"]')).find(el=>/\\bfollowing\\b/i.test(el.textContent||""));
      if (btn) return true;
      // or an "Unfollow" menu
      var any = document.querySelector('[data-testid="unfollow"]');
      return !!any;
    })();
  `;
}

/* ========================= AUTO-FOLLOW (seeds union) ========================= */

type FollowOptions = {
  alias: string;
  targetCount: number;
  seeds: string[]; // seeds to base mutuals on
  mutualThreshold: number; // min number of seeds that follow the candidate
  maxDepth?: number; // (ignored in this strategy, kept for compat)
  source?: 'followers' | 'following'; // we crawl FOLLOWING for seeds by default
  pace?: { minMs?: number; maxMs?: number };
  perSeedCap?: number; // cap how many following to collect per seed (default 800)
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
  visited: Set<string>; // seeds visited
  attempted: Set<string>;
  logs: string[];
  running: boolean;
};

const followJobs = new Map<string, FollowJob>();
const jobKey = (alias: string) => norm(alias);

async function ensureFollowSeed(bw: BrowserWindow, handle: string) {
  await navigateAndFrameStrict(
    bw,
    `https://x.com/${handle}`,
    'off-seed',
    15000
  );
  const already = await bw.webContents.executeJavaScript(
    isFollowingOnProfileJS()
  );
  if (already) return false;
  const clicked = await bw.webContents.executeJavaScript(
    clickProfileFollowJS()
  );
  return !!clicked;
}

async function collectFollowingForSeed(
  bw: BrowserWindow,
  seed: string,
  logs: string[],
  perSeedCap = 800
): Promise<string[]> {
  const url = `https://x.com/${seed}/following`;
  logs.push(`visit ${url}`);
  await navigateAndFrameStrict(bw, url, 'off-following', 15000);
  const ready = await bw.webContents.executeJavaScript(waitForUserListJS(8000));
  if (!ready) {
    logs.push(`no following list for @${seed}`);
    return [];
  }

  const out = new Set<string>();
  let pages = 0;
  let stagnant = 0;

  while (out.size < perSeedCap && pages < 120 && stagnant < 6) {
    const slice: string[] = await bw.webContents.executeJavaScript(
      extractFollowingHandlesSliceJS()
    );
    let added = 0;
    for (const h of slice) {
      const n = norm(h);
      if (!n || n === norm(seed)) continue;
      if (!out.has(n)) {
        out.add(n);
        added++;
      }
    }
    stagnant = added === 0 ? stagnant + 1 : 0;
    await bw.webContents.executeJavaScript(
      `window.scrollBy(0, ${jitter(650, 900)});`
    );
    await wait(jitter(450, 800));
    pages++;
  }

  logs.push(`@${seed} following collected: ${out.size}`);
  return Array.from(out);
}

async function followProfileIfNeeded(
  bw: BrowserWindow,
  handle: string
): Promise<boolean> {
  await navigateAndFrameStrict(
    bw,
    `https://x.com/${handle}`,
    'off-candidate',
    15000
  );
  const already = await bw.webContents.executeJavaScript(
    isFollowingOnProfileJS()
  );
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
    pace,
    perSeedCap = 800,
  } = job.opts;

  const bw = getOffscreen(alias);
  if (!(await isLoggedIn(alias))) throw new Error('not-logged-in');

  const seedsLower = (seeds || []).map(norm).filter(Boolean);
  const minMs = Math.max(1200, pace?.minMs ?? 2200);
  const maxMs = Math.max(minMs + 200, pace?.maxMs ?? 4200);
  const slowSleep = async () => await wait(jitter(minMs, maxMs));

  /* 0) Follow seeds first (if not already) so you’re clearly connected to them */
  for (const s of seedsLower) {
    if (job.abort) break;
    try {
      const did = await ensureFollowSeed(bw, s);
      if (did) {
        job.logs.push(`seed-follow @${s}`);
        await slowSleep();
      }
    } catch (e: any) {
      job.logs.push(`seed-follow err @${s}: ${String(e?.message ?? e)}`);
    }
  }

  /* 1) Collect FOLLOWING lists for each seed */
  const freq = new Map<string, number>(); // handle -> how many seeds follow
  for (const seed of seedsLower) {
    if (job.abort) break;
    try {
      const list = await collectFollowingForSeed(
        bw,
        seed,
        job.logs,
        perSeedCap
      );
      list.forEach((h) => freq.set(h, (freq.get(h) || 0) + 1));
      job.visited.add(seed);
      await slowSleep();
    } catch (e: any) {
      job.logs.push(`collect err @${seed}: ${String(e?.message ?? e)}`);
    }
  }

  if (freq.size === 0) {
    job.logs.push("no candidates from seeds' following");
    return;
  }

  /* 2) Sort by descending frequency */
  const allCandidates = Array.from(freq.entries())
    .filter(([h]) => !seedsLower.includes(norm(h))) // don’t re-follow seeds
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  /* 3) Follow respecting threshold; relax if needed */
  const thresholds = [mutualThreshold, 2, 1, 0]
    .filter((v, i, arr) => i === arr.indexOf(v)) // unique
    .sort((a, b) => b - a); // try high → low

  for (const thr of thresholds) {
    if (job.abort || job.followed.size >= targetCount) break;

    const batch = allCandidates.filter(([_, c]) => c >= thr);
    job.logs.push(`threshold=${thr} candidates=${batch.length}`);

    for (const [handle] of batch) {
      if (job.abort || job.followed.size >= targetCount) break;
      const h = norm(handle);
      if (job.followed.has(h) || job.attempted.has(h)) continue;

      try {
        const did = await followProfileIfNeeded(bw, h);
        job.attempted.add(h);
        if (did) {
          job.followed.add(h);
          job.logs.push(`+ follow @${h} (seeds=${freq.get(h) || 0})`);
          await slowSleep();
        }
      } catch (e: any) {
        job.logs.push(`follow err @${h}: ${String(e?.message ?? e)}`);
      }
    }
  }
}

/* --------------------------- follow job plumbing --------------------------- */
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
function summarize(job: FollowJob): FollowSummary {
  return {
    ok: !job.abort,
    alias: job.opts.alias,
    target: job.opts.targetCount,
    followed: Array.from(job.followed),
    visited: Array.from(job.visited),
    attempted: job.attempted.size,
    logs: job.logs.slice(-200),
    done: !job.running,
  };
}

/* --------------------------- tweet helpers kept (optional) ---------------------------
   If you already had getAnyTweet:bg / getTweetById:bg / navTweet:bg / postReply:bg
   keep them here (omitted for brevity if you don't need). The critical part is
   the follow job handlers below.
------------------------------------------------------------------------------- */

/* --------------------------- public init --------------------------- */
export function initBgOffscreen(preloadPathFromMain: string) {
  preloadJsPath = preloadPathFromMain;

  // debug pipe
  ipcMain.on('dbg:log', (_e, p: any) => {
    try {
      const { ns, msg, ...rest } = p || {};
      console.log(`[dbg:${ns || 'unknown'}] ${msg}`, rest);
    } catch {
      console.log('[dbg] (payload)', p);
    }
  });

  // ---- FOLLOW: start/stop/status ----
  ipcMain.handle('bot:follow:start', async (_e, opts: FollowOptions) => {
    const alias = norm(opts.alias || '');
    if (!alias) throw new Error('alias required');
    const key = jobKey(alias);

    const existing = followJobs.get(key);
    if (existing && existing.running) return summarize(existing);

    const job: FollowJob = {
      id: `${alias}-${Date.now()}`,
      opts: {
        alias,
        targetCount: Math.max(1, opts.targetCount || 1),
        seeds: (opts.seeds || []).map(norm).filter(Boolean),
        mutualThreshold: Math.max(0, opts.mutualThreshold ?? 2),
        // source is ignored for seeds (we always crawl their FOLLOWING),
        maxDepth: 0,
        pace: {
          minMs: Math.max(800, opts.pace?.minMs ?? 2200),
          maxMs: Math.max(1000, opts.pace?.maxMs ?? 4200),
        },
        perSeedCap: Math.max(50, opts.perSeedCap ?? 800),
      },
      abort: false,
      startedAt: Date.now(),
      followed: new Set(),
      visited: new Set(),
      attempted: new Set(),
      logs: [],
      running: true,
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
