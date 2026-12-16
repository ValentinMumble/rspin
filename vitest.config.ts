import {defineConfig} from 'vitest/config';

// Apart from vite.config.ts, whose local API reads .env.local: the tests never see a real key.
export default defineConfig({
  test: {
    include: ['{api,src}/_test/*.test.{ts,tsx}'],
    setupFiles: ['./src/_test/offline.ts'],
    clearMocks: true,
  },
});
