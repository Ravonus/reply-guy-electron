import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopAPI, Settings } from '../shared/types';

console.log('[preload] loaded');

const api: DesktopAPI = {
  openBot(alias, url) {
    return ipcRenderer.invoke('bot:open', { alias, url });
  },
  getBotAlias() {
    return ipcRenderer.invoke('bot:getAlias');
  },

  composeBot(alias, text, replyToId) {
    return ipcRenderer.invoke('bot:compose', { alias, text, replyToId });
  },
  getSettings(): Promise<Settings> {
    return ipcRenderer.invoke('settings:get');
  },
  updateSettings(patch: Partial<Settings>): Promise<Settings> {
    return ipcRenderer.invoke('settings:update', patch);
  },

  setRest(config) {
    return ipcRenderer.invoke('api:setRest', config);
  },
  refreshApiToken() {
    return ipcRenderer.invoke('api:refreshToken');
  },
  compilePersonaPrompt(id: string) {
    return ipcRenderer.invoke('api:compilePersonaPrompt', { id });
  },

  // inside the object you expose to window via contextBridge
  getVisibleTweet(alias: string) {
    return ipcRenderer.invoke('bot:getVisibleTweet', { alias });
  },

  getTweetByIdBg(alias: string, tweetId: string) {
    // @ts-ignore
    return ipcRenderer.invoke('bot:getTweetById:bg', { alias, tweetId });
  },
  getAnyTweetBg(alias: string) {
    // @ts-ignore
    return ipcRenderer.invoke('bot:getAnyTweet:bg', { alias });
  },

  postReplyBg(alias: string, tweetId: string, replyText: string) {
    // still visible in DevTools for the UI window
    console.log('[preload] postReplyBg', {
      alias,
      tweetId,
      len: replyText.length,
    });

    // send a copy to main so it prints in your terminal
    try {
      ipcRenderer.send('dbg:log', {
        ns: 'preload',
        msg: 'postReplyBg',
        alias,
        tweetId,
        len: replyText.length, // avoid dumping the whole text in logs
      });
    } catch {}

    // original invoke
    // @ts-ignore
    return ipcRenderer.invoke('bot:postReply:bg', {
      alias,
      tweetId,
      replyText,
    });
  },
  navReplyBg(alias: string, mainId: string, dir: 'next' | 'prev') {
    // @ts-ignore
    return ipcRenderer.invoke('bot:navReply:bg', { alias, mainId, dir });
  },
  followStart(payload) {
    return ipcRenderer.invoke('bot:follow:start', payload);
  },
  followStop(alias: string) {
    return ipcRenderer.invoke('bot:follow:stop', { alias });
  },
  followStatus(alias: string) {
    return ipcRenderer.invoke('bot:follow:status', { alias });
  },

  navTweetBg: (alias: string, dir: 'next' | 'prev') =>
    ipcRenderer.invoke('bot:navTweet:bg', { alias, dir }),

  proposeReplies(
    agentId: string,
    payload: {
      tweetText: string;
      tweetAuthorHandle?: string;
      desiredCount?: number;
    }
  ) {
    return ipcRenderer.invoke('api:proposeReplies', { agentId, ...payload });
  },
  // REST
  listAgents() {
    return ipcRenderer.invoke('api:listAgents');
  },
  updateAgent(id, patch) {
    return ipcRenderer.invoke('api:updateAgent', { id, patch });
  },
};

contextBridge.exposeInMainWorld('desktopAPI', api);
