import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, forward API/card/share routes to the Express server
const api = 'http://localhost:3000';
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': api, '/card': api, '/u': api } }
});
