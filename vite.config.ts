import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    base: '/Awy/',
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      VitePWA({
        // Deploys force-push dist/ to gh-pages, so a stale service worker would
        // pin users to an old build. autoUpdate swaps it on the next load.
        registerType: 'autoUpdate',
        // Registration is done by hand in pwa.ts so an always-open window still
        // polls for new builds; the injected script only checks on window load.
        injectRegister: null,
        includeAssets: ['apple-touch-icon.png', 'favicon-32x32.png'],
        manifest: {
          name: 'AWY - Always With You',
          short_name: 'AWY',
          description: 'A personal command centre: tasks, notes, whiteboard and a developer toolbox.',
          // Both must match the GitHub Pages subpath or the install misbehaves.
          start_url: '/Awy/',
          scope: '/Awy/',
          display: 'standalone',
          background_color: '#FFFFFF',
          theme_color: '#FFFFFF',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // woff2 is not in the default glob, and the fonts are now self-hosted.
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          // The main chunk is ~1.9 MB, close enough to the 2 MB default to trip it.
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: '/Awy/index.html',
          // Push notification handlers (public/push-sw.js), loaded into the generated worker.
          importScripts: ['push-sw.js'],
        },
      }),
    ],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
