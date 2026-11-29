import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Absolute asset paths so deep links like /admin/ load correctly.
  base: '/',
  server: {
    // During `npm run dev`, send /api calls to the local Worker (`npm run dev:api`).
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
});
