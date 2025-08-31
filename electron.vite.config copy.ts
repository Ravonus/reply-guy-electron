import { defineConfig } from 'electron-vite';
import { resolve } from 'node:path';

export default defineConfig({
  main: {
    build: {
      outDir: 'dist/main',
      rollupOptions: {
        // keep Node ws & optional native addons external (socket.io-client in main)
        external: ['ws', 'bufferutil', 'utf-8-validate'],
      },
      commonjsOptions: { ignoreTryCatch: false },
    },
    resolve: { alias: { '@': resolve(__dirname, 'src') } },
  },
  preload: {
    build: {
      outDir: 'dist/preload',
      target: 'node18',
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts'),
        },
        output: {
          // IMPORTANT: CJS preload with .cjs extension
          entryFileNames: 'index.cjs',
          format: 'cjs',
        },
      },
    },
  },
  renderer: {
    build: { outDir: 'dist/renderer' },
    resolve: { alias: { '@': resolve(__dirname, 'src/renderer') } },
  },
});
