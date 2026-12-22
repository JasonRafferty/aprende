import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Not sw.js: Cloudflare may still hold an old copy of that. The server also serves this file as /sw.js for older installs.
      filename: 'service-worker.js',
      injectRegister: 'inline',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Aprendé',
        short_name: 'Aprendé',
        description: 'Argentine Spanish phrasebook: build your own book, hear it, practise it.',
        theme_color: '#2f6fae',
        background_color: '#2f6fae',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // new versions take over at once instead of waiting for every open copy of the app to close
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api/],
      },
    }),
  ],
  server: { port: 5174, host: true, proxy: { '/api': 'http://localhost:3710' } },
})
