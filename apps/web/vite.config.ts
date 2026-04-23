import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_PLATFORM': JSON.stringify('browser'),
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  resolve: {
    alias: {
      '@svg-exporter/core': new URL('../../packages/core/src/index.ts', import.meta.url).pathname,
      '@svg-exporter/ui': new URL('../../packages/ui/src/index.ts', import.meta.url).pathname,
      '@svg-exporter/pipeline': new URL('../../packages/pipeline/src/index.ts', import.meta.url).pathname,
      '@svg-exporter/adapter': new URL('../../packages/adapter/src/index.ts', import.meta.url).pathname,
    },
  },
});
