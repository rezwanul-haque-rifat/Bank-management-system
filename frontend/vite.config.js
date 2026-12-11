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

// Fail loudly in the build log when the deployed frontend is pointed at the
// Vercel dashboard instead of the API deployment.
const configuredApi = process.env.VITE_API_URL;
if (configuredApi && /^https?:\/\/(www\.)?vercel\.com\//i.test(configuredApi)) {
  console.warn(
    '\n[FRL Bank] VITE_API_URL looks like a Vercel dashboard link. Use the API deployment URL ending in /api, for example https://your-api.vercel.app/api.\n'
  );
}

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
