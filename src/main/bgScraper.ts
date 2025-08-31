import { BrowserWindow, BrowserView, session, ipcMain } from 'electron';

const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let host: BrowserWindow | null = null;
const views = new Map<string, BrowserView>(); // alias -> view
let preloadJsPath = '';

// helpers
function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
function onceFinishLoad(wc: Electron.WebContents) {
  return new Promise<void>((resolve) => {
    if (wc.isLoadingMainFrame()) wc.once('did-finish-load', () => resolve());
    else resolve();
  });
}

function ensureHost() {
  if (host && !host.isDestroyed()) return host;
  host = new BrowserWindow({
    show: false,
    x: -10000,
    y: -10000,
    width: 10,
    height: 10,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  host.on('closed', () => (host = null));
  return host;
}

function getView(alias: string) {
  ensureHost();
  let view = views.get(alias);
  if (view && !view.webContents.isDestroyed()) return view;

  view = new BrowserView({
    webPreferences: {
      partition: `persist:bot-${alias}`,
      preload: preloadJsPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  host!.addBrowserView(view);
  view.setBounds({ x: 0, y: 0, width: 1200, height: 900 });
  try {
    view.webContents.setUserAgent(CHROME_UA);
  } catch {}

  view.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[bg:${alias}] did-fail-load`, code, desc, url);
  });
  view.webContents.on('render-process-gone', (_e, details) => {
    console.error(`[bg:${alias}] render gone`, details);
  });

  views.set(alias, view);
  return view;
}

async function isLoggedIn(alias: string) {
  const ses = session.fromPartition(`persist:bot-${alias}`);
  const cookies = await ses.cookies.get({ domain: 'x.com' });
  return cookies.some((c) => c.name === 'auth_token');
}

async function navigateAndWait(view: BrowserView, url: string) {
  if (view.webContents.getURL() !== url) {
    await view.webContents.loadURL(url, { userAgent: CHROME_UA });
  }
  await onceFinishLoad(view.webContents);
  await wait(400);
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
    var rect=node.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
    return { tweetText:text, tweetId:id, rect: { x:rect.left, y:rect.top, w:rect.width, h:rect.height, dpr:dpr } };
  }
  var arts = Array.from(document.querySelectorAll('article[role="article"], div[data-testid="tweet"]'));
  for (var i=0;i<arts.length;i++){
    var r = arts[i].getBoundingClientRect();
    if (r.width>0 && r.height>0 && r.top >= 0 && r.top < (window.innerHeight||800)) {
      var d = extract(arts[i]); if (d.tweetText) return d;
    }
  }
  return extract(document.body);
})();
`;

// capture the rect of current/visible tweet
async function captureVisibleTweet(view: BrowserView) {
  const data = await view.webContents.executeJavaScript(
    EXTRACT_VISIBLE_TWEET_JS
  );
  if (!data || !data.rect)
    return { tweetText: '', tweetId: undefined, imageDataUrl: '' };

  const { x, y, w, h, dpr } = data.rect;
  const clip = {
    x: Math.max(0, Math.floor(x * dpr)),
    y: Math.max(0, Math.floor(y * dpr)),
    width: Math.max(1, Math.floor(w * dpr)),
    height: Math.max(1, Math.floor(h * dpr)),
  };
  const img = await view.webContents.capturePage(clip);
  const imageDataUrl = img.toDataURL(); // PNG data URL
  return { tweetText: data.tweetText, tweetId: data.tweetId, imageDataUrl };
}

export function initBgScraper(preloadPathFromMain: string) {
  preloadJsPath = preloadPathFromMain;

  // FIRST VISIBLE TWEET ON TIMELINE (background, BrowserView)
  ipcMain.handle(
    'bot:getAnyTweet:bg',
    async (_e, { alias }: { alias: string }) => {
      const view = getView(alias);
      if (!(await isLoggedIn(alias))) {
        return {
          error: 'not-logged-in',
          tweetText: '',
          tweetId: undefined,
          imageDataUrl: '',
        };
      }
      try {
        await navigateAndWait(view, 'https://x.com/home');
        const out = await captureVisibleTweet(view);
        return out;
      } catch (e: any) {
        console.error(`[bg:${alias}] getAnyTweet error`, e);
        return {
          error: String(e?.message ?? e),
          tweetText: '',
          tweetId: undefined,
          imageDataUrl: '',
        };
      }
    }
  );

  // SPECIFIC TWEET BY ID (background, BrowserView)
  ipcMain.handle(
    'bot:getTweetById:bg',
    async (_e, { alias, tweetId }: { alias: string; tweetId: string }) => {
      const view = getView(alias);
      if (!(await isLoggedIn(alias))) {
        return {
          error: 'not-logged-in',
          tweetText: '',
          tweetId,
          imageDataUrl: '',
        };
      }
      try {
        await navigateAndWait(view, `https://x.com/i/status/${tweetId}`);
        const out = await captureVisibleTweet(view);
        return out;
      } catch (e: any) {
        console.error(`[bg:${alias}] getTweetById error`, e);
        return {
          error: String(e?.message ?? e),
          tweetText: '',
          tweetId,
          imageDataUrl: '',
        };
      }
    }
  );

  // NAV to next/prev visible tweet on timeline and capture
  ipcMain.handle(
    'bot:navTweet:bg',
    async (_e, { alias, dir }: { alias: string; dir: 'next' | 'prev' }) => {
      const view = getView(alias);
      if (!(await isLoggedIn(alias))) {
        return {
          error: 'not-logged-in',
          tweetText: '',
          tweetId: undefined,
          imageDataUrl: '',
        };
      }
      // scroll a bit up/down, then capture the first visible article again
      try {
        const delta = dir === 'next' ? 600 : -600;
        await view.webContents.executeJavaScript(
          `window.scrollBy(0, ${delta});`
        );
        await wait(200);
        const out = await captureVisibleTweet(view);
        return out;
      } catch (e: any) {
        console.error(`[bg:${alias}] navTweet error`, e);
        return {
          error: String(e?.message ?? e),
          tweetText: '',
          tweetId: undefined,
          imageDataUrl: '',
        };
      }
    }
  );
}
