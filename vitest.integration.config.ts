import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { 'server-only': path.resolve(__dirname, 'tests/stubs/server-only.ts'), '@': path.resolve(__dirname, 'src') } },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/integration/setup.ts'],
    fileParallelism: false,
    // Every test talks to the hosted database; allow for network round trips.
    testTimeout: 20_000,
  },
});
