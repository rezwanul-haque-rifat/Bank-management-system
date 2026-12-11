import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Express API runs on port 5000. Using 127.0.0.1 avoids Windows machines
// where `localhost` resolves to IPv6 (::1) while the API listens on IPv4.
const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:5000',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    proxy: apiProxy,
  },
});
