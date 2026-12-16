import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';
import {localApi} from './local-api.ts';

// https://vite.dev/config/
export default defineConfig(({mode}) => ({
  // `npm run dev` also answers /api/* from api/, with the variables of .env.local (see local-api.ts).
  plugins: [react(), localApi(mode)],
  // Spotify accepts a loopback IP as login redirect address, not "localhost".
  server: {host: '127.0.0.1', port: 5190, strictPort: true},
  // The album data (with song lists) ships in the bundle: about 165 kB compressed.
  build: {chunkSizeWarningLimit: 700},
}));
