import { defineConfig } from 'vitest/config';

/** Unit tests cover the pure logic in src/lib (no React Native runtime needed). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
