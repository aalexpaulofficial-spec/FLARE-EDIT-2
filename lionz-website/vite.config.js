import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, open: false },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        editor: resolve(import.meta.dirname, 'editor.html'),
        concept: resolve(import.meta.dirname, 'concept.html'),
      },
    },
  },
});
