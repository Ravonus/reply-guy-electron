import { defineConfig } from 'electron-vite';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';

export default defineConfig({
  main: {
    build: {
      target: 'node20',
      sourcemap: true,
      outDir: 'dist/main',
      rollupOptions: {
        input: resolve(__dirname, 'src/main/app.ts'),
        external: ['ws', 'bufferutil', 'utf-8-validate'],
        output: {
          format: 'es', // ESM main (since package.json has "type":"module")
          entryFileNames: 'index.js', // electron-vite dev expects this
          chunkFileNames: 'chunks/[name]-[hash].js',
        },
      },
    },
    resolve: { alias: { '@': resolve(__dirname, 'src') } },
  },

  preload: {
    build: {
      target: 'node20',
      sourcemap: true,
      outDir: 'dist/preload',
      rollupOptions: {
        input: resolve(__dirname, 'src/preload/index.ts'),
        output: {
          format: 'cjs',
          entryFileNames: 'index.cjs',
        },
      },
    },
  },

  renderer: {
    plugins: [react()],
    build: {
      outDir: 'dist/renderer',

      rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') },
    },
    resolve: { alias: { '@': resolve(__dirname, 'src/renderer') } },
  },
});
