import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/client',
  plugins: [preact()],
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  server: {
    // Vite's default host (localhost) is kept: never exposed on the LAN.
    port: 5173,
    strictPort: true,
    proxy: {
      // Same-origin for the browser. changeOrigin stays false so the Host header
      // matches the browser's Origin and the server's Origin/CSRF check still applies.
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false },
    },
  },
});
