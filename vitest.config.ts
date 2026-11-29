import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(process.cwd(), './src/shared'),
      '@features': path.resolve(process.cwd(), './src/features'),
      '@design-system': path.resolve(process.cwd(), './src/design-system'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
