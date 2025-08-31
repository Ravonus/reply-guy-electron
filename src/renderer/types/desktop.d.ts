export {}; // module

declare global {
  interface Window {
    api: {
      settings: {
        get(): Promise<any>;
        update(patch: any): Promise<any>;
      };
      providers: {
        list(): Promise<Array<{ id: string; name: string; capabilities: string[]; configured: boolean }>>;
      };
      tasks: {
        list(): Promise<any[]>;
        get(id: string): Promise<any>;
        createAutoLike(input: { provider: string; alias: string; params: any }): Promise<any>;
        cancel(id: string): Promise<boolean>;
      };
    };
    desktopAPI: {
      updateSettings(patch: any): Promise<any>;
      listAgents(): Promise<any[]>;
      updateAgent(id: string, patch: any): Promise<any>;
      compilePersonaPrompt(id: string, body?: any): Promise<any>;
      proposeReplies(agentId: string, body: any): Promise<any>;
      openBot(alias: string, url?: string): Promise<any>;
      composeBot(alias: string, text: string, replyToId?: string): Promise<any>;
    };
  }
}
