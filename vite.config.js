import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Express server (server/index.js) runs Vite in middleware mode, so API and pages share port 5101.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
});
