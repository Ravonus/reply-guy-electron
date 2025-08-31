/// <reference types="electron-vite/node" />

export {}; // make this a module

declare global {
  interface ImportMetaEnv {
    readonly MAIN_VITE_API_URL?: string;
  }
}
