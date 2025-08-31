import { BrowserWindow, session } from 'electron';
import type { Provider } from '../base';

const CHROME_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function partitionFor(alias: string) {
  return `persist:x-${alias}`;
}

async function withHiddenWindow<T>(alias: string, fn: (win: BrowserWindow)=> Promise<T>) {
  const win = new BrowserWindow({
    show: false,
    width: 1200, height: 800,
    webPreferences: {
      partition: partitionFor(alias),
      offscreen: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  try {
    await win.webContents.setUserAgent(CHROME_UA);
    return await fn(win);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

async function ensureLoggedIn(alias: string): Promise<void> {
  // Minimal check: presence of session cookies for x.com
  const ses = session.fromPartition(partitionFor(alias));
  const cookies = await ses.cookies.get({ url: 'https://x.com' });
  const hasAuth = cookies.some(c => c.name.toLowerCase().includes('auth'));
  if (!hasAuth) {
    // Open a visible window to let the user log in one-time
    const login = new BrowserWindow({
      show: true,
      width: 1200, height: 900,
      title: `Log in to X (${alias})`,
      webPreferences: {
        partition: partitionFor(alias),
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    login.loadURL('https://x.com/login');
    await new Promise<void>((resolve) => {
      login.on('closed', ()=> resolve());
    });
  }
}

export const XProvider: Provider = {
  id: 'x',
  name: 'X (Twitter)',
  capabilities: ['like','scrape'],

  async ensureSession(alias: string) {
    await ensureLoggedIn(alias);
  },

  async like(alias: string, targetId: string) {
    // Minimal DOM-driven like via offscreen window.
    // NOTE: This is intentionally naive and may require hardening for production.
    const res = await withHiddenWindow(alias, async (win) => {
      await win.loadURL(`https://x.com/i/status/${targetId}`, { userAgent: CHROME_UA });
      await win.webContents.executeJavaScript(`
        (async () => {
          const likeBtn = document.querySelector('div[data-testid="like"]');
          const likedBtn = document.querySelector('div[data-testid="unlike"]');
          if (likedBtn) return 'already';
          if (!likeBtn) return 'missing';
          likeBtn.click();
          return 'ok';
        })();
      `, true);
      const out = await win.webContents.executeJavaScript('window.__likeResult || "ok"', true).catch(()=> 'ok');
      return out as string;
    });

    if (res === 'already') return 'already';
    return 'ok';
  },

  async *fetchLikeTargets(alias: string, params: Record<string, any>) {
    const query = params.query || 'home';
    if (query === 'home' || query === 'following') {
      // Example: this would scroll the home timeline and yield tweet IDs
      // For skeleton purposes, emit no targets.
      if (false) yield '';
    } else {
      // Example: search by query string and yield IDs
      if (false) yield '';
    }
  },
};
