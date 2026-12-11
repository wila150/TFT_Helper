import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages 專案網址為 https://<user>.github.io/<repo>/，由 Actions 傳入 BASE_PATH=/<repo>/
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
  build: {
    // 打包後的 JS/CSS 放在 /static，避免與 /assets/** 圖片快取規則混在一起
    assetsDir: 'static',
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '聯盟戰棋輔助工具',
        short_name: 'TFT 輔助',
        description: '散件合成、陣容推薦、本局釘選站位，離線秒開。',
        lang: 'zh-TW',
        theme_color: '#0b0f19',
        background_color: '#0b0f19',
        display: 'standalone',
        orientation: 'any',
        start_url: base,
        scope: base,
        shortcuts: [
          { name: '本局釘選', short_name: '釘選', url: `${base}?tab=pinned`, icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: '散件合成', short_name: '散件', url: `${base}?tab=craft`, icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: '機率計算', short_name: '機率', url: `${base}?tab=odds`, icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell 預先快取；英雄 / 裝備圖片改用 runtime CacheFirst
        globPatterns: ['**/*.{js,css,html,svg,ico,webmanifest}', 'pwa-*.png', 'apple-touch-icon.png'],
        globIgnores: ['assets/**'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith(`${base}assets/`),
            handler: 'CacheFirst',
            options: {
              cacheName: 'tft-images',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
