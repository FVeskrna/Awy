import path from 'path';
import { defineConfig } from 'vitest/config';

// Kept separate from vite.config.ts so tests don't load the PWA plugin.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
  test: {
    include: ['**/*.test.ts'],
    exclude: ['node_modules', 'dist'],
    environment: 'node',
  },
});
