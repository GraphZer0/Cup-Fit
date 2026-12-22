import { defineConfig } from 'vite';
export default defineConfig({ base: '/Cup-Fit/', build: { chunkSizeWarningLimit: 700, rollupOptions: { output: { manualChunks: { three: ['three'] } } } } });
