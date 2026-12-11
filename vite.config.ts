import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'icons/mark.svg'],
      manifest: {
        name: 'The Angle — Book Club',
        short_name: 'The Angle',
        description: 'Track what you read, share what moved you, and find your next book through people you trust.',
        theme_color: '#F7F3EC',
        background_color: '#F7F3EC',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        categories: ['books', 'social', 'lifestyle'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Library', url: '/library' },
          { name: 'Search books', url: '/search' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png}', '**/*-latin-{wght,full,opsz,standard}-*.woff2', '**/*-latin-*.woff2'],
        globIgnores: ['**/*-latin-ext-*'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'covers.openlibrary.org' || url.hostname === 'books.google.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'book-covers',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3001' },
  },
  preview: {
    port: 4173,
    proxy: { '/api': 'http://localhost:3001' },
  },
});
