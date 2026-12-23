import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// BASE_PATH supports subpath hosting (GitHub Pages project sites).
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: { port: 5180, strictPort: true },
});
