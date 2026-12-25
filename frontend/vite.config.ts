import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API = 'http://127.0.0.1:7080';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': API, '/socket.io': { target: API, ws: true } } },
});
