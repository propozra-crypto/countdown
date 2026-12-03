import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app', '.e2b.dev'],
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app', '.e2b.dev'],
    port: 4173,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
