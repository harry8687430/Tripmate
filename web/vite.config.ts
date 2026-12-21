import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['manifest.webmanifest'],
    manifest: {
      name: '旅伴 Tripmate', short_name: '旅伴', start_url: '/', display: 'standalone',
      background_color: '#f5f7fb', theme_color: '#f5f7fb', lang: 'zh-Hant',
      description: '家庭旅遊規劃工具', icons: [],
    },
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,ico}'] },
  })],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8000' } },
});
