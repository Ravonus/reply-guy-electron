export {};

declare global {
  interface Window {
    desktopAPI?: {
      openBot(alias: string, url?: string): Promise<void>;
      composeBot(alias: string, text: string, replyToId?: string): Promise<void>;
    };
  }
}
