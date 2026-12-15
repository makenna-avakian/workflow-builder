import { defineConfig } from 'vitest/config';

// The engine and providers are framework-free, so tests run in plain Node.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
