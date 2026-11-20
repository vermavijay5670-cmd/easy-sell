import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Makes the site installable as an app (home-screen icon, full screen) and lets it open offline.
    // Orders, products and login always go to the live database; only the app shell and pictures are cached.
    VitePWA({
      registerType: 'autoUpdate', // a new deploy replaces the old app automatically
      injectRegister: false, // registered in src/main.jsx
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'MetalPunch Pro',
        short_name: 'MetalPunch',
        description: 'Precision punched metal plates: order online, track your order.',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f172a',
        theme_color: '#0f172a',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Products', url: '/products', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Track order', url: '/track', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'My orders', url: '/my-orders', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // the PDF libraries are big and rarely used: cache them only when first needed
        globIgnores: ['**/jspdf*', '**/html2canvas*', '**/purify*'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/assets/'), handler: 'CacheFirst',
            options: { cacheName: 'assets', expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 } } },
          { urlPattern: ({ request }) => request.destination === 'image', handler: 'StaleWhileRevalidate',
            options: { cacheName: 'images', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 30 } } },
        ],
      },
    }),
  ],
  test: { environment: 'jsdom', include: ['src/**/*.test.{js,jsx}'] },
  build: {
    rollupOptions: {
      output: {
        // split big libraries into their own files so browsers cache them between deploys
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('@supabase')) return 'supabase'
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react'
        },
      },
    },
  },
})
