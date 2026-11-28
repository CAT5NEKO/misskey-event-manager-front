import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  if (mode === 'production' && process.env.NETLIFY === 'true' && !env.VITE_API_URL) {
    throw new Error(
      'VITE_API_URL must be set as a site environment variable on Netlify for production builds.',
    );
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@shared': path.resolve(__dirname, './src/shared'),
        '@features': path.resolve(__dirname, './src/features'),
        '@design-system': path.resolve(__dirname, './src/design-system'),
      },
    },
    server: {
      port: 5173,
    },
  };
});
