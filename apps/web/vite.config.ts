import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, normalizePath } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { PRODUCT_DESCRIPTION, PRODUCT_NAME, PRODUCT_SHORT_NAME } from './src/app/brand';
import { PDF_JS_CACHE_NAME } from './src/app/pdf-cache';
import { SKINS } from './src/components/skin';

const pdfJsRoot = normalizePath(fileURLToPath(new URL('../../node_modules/pdfjs-dist', import.meta.url)));

export default defineConfig(({ mode }) => ({
  define: { 'import.meta.env.BITATLAS_SKINS': JSON.stringify(SKINS) },
  publicDir: mode === 'server' ? false : 'public',
  server: { proxy: { '/api': 'http://127.0.0.1:4310' } },
  build: {
    outDir: mode === 'server' ? 'dist-server' : 'dist',
    rollupOptions: {
      output: {
        manualChunks(id) {
          const path = id.replaceAll('\\', '/');
          if (!path.includes('/node_modules/')) return undefined;

          if (
            path.includes('/node_modules/react/') ||
            path.includes('/node_modules/react-dom/') ||
            path.includes('/node_modules/scheduler/') ||
            path.includes('/node_modules/react-router/') ||
            path.includes('/node_modules/react-router-dom/')
          ) {
            return 'vendor-react';
          }

          if (
            path.includes('/node_modules/dexie/') ||
            path.includes('/node_modules/dexie-react-hooks/')
          ) {
            return 'vendor-storage';
          }

          if (path.includes('/node_modules/zod/')) return 'vendor-schema';
          return undefined;
        },
      },
    },
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        ...(mode === 'server' ? [
          { src: 'public/favicon.svg', dest: '.', rename: { stripBase: true as const } },
          { src: 'public/brand-mark.svg', dest: '.', rename: { stripBase: true as const } },
          { src: 'public/apple-touch-icon.png', dest: '.', rename: { stripBase: true as const } },
          { src: 'public/pwa-*.png', dest: '.', rename: { stripBase: true as const } },
        ] : []),
        { src: `${pdfJsRoot}/cmaps/*`, dest: 'pdfjs/cmaps', rename: { stripBase: true } },
        { src: `${pdfJsRoot}/standard_fonts/*`, dest: 'pdfjs/standard_fonts', rename: { stripBase: true } },
        { src: `${pdfJsRoot}/wasm/*`, dest: 'pdfjs/wasm', rename: { stripBase: true } },
      ],
    }),
    VitePWA({
      registerType: 'prompt',
      // Registration and the waiting notice live in the app. Never replace a
      // worker while an open tab can still reference its precached chunks.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'brand-mark.svg', 'apple-touch-icon.png'],
      manifest: {
        name: PRODUCT_NAME,
        short_name: PRODUCT_SHORT_NAME,
        description: PRODUCT_DESCRIPTION,
        lang: 'zh-CN',
        theme_color: '#0a0e0c',
        background_color: '#0a0e0c',
        display: 'standalone',
        id: '/',
        scope: '/',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        skipWaiting: false,
        // Control the first visit for offline reload. Updates wait until all
        // existing tabs close; no tab can discard another tab's unsaved input.
        clientsClaim: true,
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,json}'],
        globIgnores: ['**/content/**/*', '**/assets/pdf.worker.*.mjs', '**/pdfjs/**/*'],
        navigateFallbackDenylist: [/^\/api\//, /^\/content\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /^\/assets\/pdf\.worker\..+\.mjs$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: PDF_JS_CACHE_NAME },
          },
          {
            urlPattern: ({ url }) => /\/pdfjs\/(?:cmaps|standard_fonts|wasm)\/[^/]+$/u.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: PDF_JS_CACHE_NAME },
          },
          ...(mode === 'server' ? [] : [{
            urlPattern: ({ url }: { url: URL }) => url.search === '' && /^\/content\/[^/]+\.json$/.test(url.pathname),
            handler: async ({ request }: { request: Request }) => {
              const cache = await caches.open('408os-content-packs-v2');
              return await cache.match(request) ?? fetch(request);
            },
          },
          {
            urlPattern: ({ url }: { url: URL }) => url.search === '' && /^\/content\/.+\.(?:png|jpe?g|pdf)$/.test(url.pathname),
            handler: async ({ request }: { request: Request }) => {
              const cache = await caches.open('408os-content-assets-v2');
              return await cache.match(request) ?? fetch(request);
            },
          }]),
        ],
      },
    }),
  ],
}));
