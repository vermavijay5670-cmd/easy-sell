import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Link previews (WhatsApp, Facebook ...) need the preview picture as a full web address and do not run
// JavaScript, so it is written into index.html when the site is built. It uses VITE_SITE_URL if you set it,
// otherwise the production address Vercel provides. Without either, the preview picture is left out.
function seoHtml() {
  let site = ''
  return {
    name: 'seo-html',
    configResolved(config) {
      const env = loadEnv(config.mode, process.cwd(), '')
      const raw = env.VITE_SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
      site = raw.replace(/\/+$/, '')
    },
    transformIndexHtml(html) {
      if (!site) return html
      const tags = [
        `<meta property="og:image" content="${site}/og-image.png" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        `<meta name="twitter:image" content="${site}/og-image.png" />`,
      ].join('\n    ')
      return html.replace('</head>', `    ${tags}\n  </head>`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    seoHtml(),
    // Makes the site installable as an app (home-screen icon, full screen) and lets it open offline.
    // Orders, products and login always go to the live database; only the app shell and pictures are cached.
    VitePWA({
      registerType: 'autoUpdate', // a new deploy replaces the old app automatically
      injectRegister: false, // registered in src/main.jsx
      includeAssets: ['favicon.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'FreshSell',
        short_name: 'FreshSell',
        description: 'Fresh products, great prices, always for you. Order online and track your order.',
        lang: 'en-IN',
        start_url: '/products',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#0c2d14',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Products', url: '/products', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Favourites', url: '/favourites', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Track order', url: '/track', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'My account', url: '/account', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // the PDF libraries are big and rarely used: cache them only when first needed
        // og-image.png (link previews) and logo.png (the full logo, kept for later) are never shown inside the app
        globIgnores: ['**/jspdf*', '**/html2canvas*', '**/purify*', '**/og-image.png', '**/logo.png'],
        navigateFallback: '/index.html',
        // these are produced by the server, so the installed app must not answer them with the shop page
        navigateFallbackDenylist: [/^\/api\//, /^\/sitemap\.xml$/, /^\/robots\.txt$/],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/assets/'), handler: 'CacheFirst',
            options: { cacheName: 'assets', expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 } } },
          // product photos are cached for offline use; map tiles are not (they would push the shop's photos out)
          { urlPattern: ({ request, url }) => request.destination === 'image' && url.hostname !== 'tile.openstreetmap.org', handler: 'StaleWhileRevalidate',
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
