import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tauriConfig from '../src-tauri/tauri.conf.json';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // One number for the whole app: the one of the installers and the updater.
  define: { __APP_VERSION__: JSON.stringify(tauriConfig.version) },
  // Tauri prints Rust errors in the same console; do not wipe them.
  clearScreen: false,
  server: {
    // tauri.conf.json points at this exact port. Not 5173, the usual Vite
    // port: another project running next to this one would take it.
    port: 5183,
    strictPort: true,
  },
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/testSetup.ts'],
  },
});
