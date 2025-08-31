// agents-desktop/src/shared/types.ts

/** Persistent desktop settings stored via electron-store */
export type Settings = {
  /** WebSocket server base URL (e.g. http://localhost:8787) */
  wsUrl: string;
  /** Auth token (replace with JWT later) */
  wsToken: string;
  /** Workspace room identifier used to route tasks */
  workspaceId: string;
  /** List of bot aliases (each maps to an Electron session partition) */
  bots: string[];
};

export interface DesktopAPI {
  proposeReplies(
    agentId: string,
    payload: {
      tweetText: string;
      tweetAuthorHandle?: string;
      desiredCount?: number;
    }
  ): Promise<{
    candidates: {
      text: string;
      tone?: string;
      risk?: string;
      tags?: string[];
    }[];
    drafts: { id: string; content: string }[];
  }>;
  openBot(alias: string, url?: string): Promise<void>;
  composeBot(alias: string, text: string, replyToId?: string): Promise<void>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  setRest(config: { url?: string; token?: string }): Promise<true>;
  refreshApiToken(): Promise<boolean>;
  listAgents(): Promise<Agent[]>;
  updateAgent(id: string, patch: AgentUpdate): Promise<Agent>;
  setRest(config: { url?: string; token?: string }): Promise<true>;
  getBotAlias(): Promise<string | null>;
  compilePersonaPrompt(id: string): Promise<{ compiledPrompt: string }>;
  getVisibleTweet(alias: string): Promise<TweetCtx | null>;
  getTweetByIdBg(alias: string, tweetId: string): Promise<TweetCtx | null>;
  getAnyTweetBg(alias: string): Promise<TweetCtx | null>;
  postReplyBg(
    alias: string,
    tweetId: string,
    replyText: string
  ): Promise<boolean>;
}

/** API surface exposed by preload to the renderer (window.desktopAPI) */
export interface DesktopAPI {
  /** Open a bot window (alias) to a specific URL (login/home/etc.) */
  openBot(alias: string, url?: string): Promise<void>;

  /** Insert a draft into the bot’s composer (user still clicks Post) */
  composeBot(alias: string, text: string, replyToId?: string): Promise<void>;

  /** Read current desktop settings */
  getSettings(): Promise<Settings>;

  /** Update a subset of settings (patched & persisted), returns new settings */
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
}

/** Optional: payload shapes you may reuse across IPC or WS */
export type ComposePayload = {
  alias: string;
  text: string;
  replyToId?: string;
};

export type OpenPayload = {
  alias: string;
  url?: string;
};

export type Agent = {
  id: string;
  name: string;
  basePrompt: string;
  model: string;
  description?: string | null;
  temperature: number;
  hashtags: string[];
  affiliateLinkTemplate?: string | null;
  postingAlias?: string | null;
  createdAt: string | Date;
};
export type AgentUpdate = Partial<{
  name: string;
  description: string;
  basePrompt: string;
  model: string;
  temperature: number;
  hashtags: string[];
  affiliateLinkTemplate: string | null;
  postingAlias: string | null;
}>;

export type TweetCtx = {
  tweetId: string;
  tweetText: string;
  tweetAuthorHandle?: string;
  tweetCreatedAt?: string;
};

export type ReplyCandidate = {
  text: string;
  tone?: string;
  risk?: string;
  tags?: string[];
};
