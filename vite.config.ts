import { defineConfig } from 'vite';

// base './' – gra działa w dowolnym podkatalogu zwykłego hostingu statycznego (np. Hostinger public_html/kuba-city)
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('@babylonjs')) return 'babylon';
          if (id.includes('rapier')) return 'rapier';
        },
      },
    },
  },
  server: { host: true, port: 5173 },
});
