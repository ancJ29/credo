import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { TEST_LIMIT } from './tests/wait.ts';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    // A test that types or walks a page takes several times its time alone under a whole gate's load, and
    // vitest's 5 s ended one that took 1.4 s alone.
    testTimeout: TEST_LIMIT,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // elsewhere: the entries mount a page in a browser. src/mock/MockPage.test.tsx renders the
      // mock's page, src/App.test.tsx the app's, scripts/src/fake.test.ts holds the fake switch in
      // `main.tsx`, and the walk spec runs `main.tsx` on the stack.
      exclude: ['src/**/*.test.{ts,tsx}', 'src/mock/main.tsx', 'src/main.tsx'],
      reporter: [['text', { skipFull: true }]],
      // A shard on GitHub (UI_SHARD set by the workflow) sees a third of the files, so it holds no
      // threshold; the job that merges the shards' blobs does, and sets nothing.
      thresholds: process.env.UI_SHARD
        ? {}
        : { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
