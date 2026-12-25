import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const nodeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
const base = nodeProcess?.env?.VITE_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
