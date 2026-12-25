import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs: the same build works on https://<user>.github.io/<any-repo>/ without configuration.
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // The app shows its own "new version" message, so an update never reloads the page while typing.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Life OS',
        short_name: 'Life OS',
        // The manifest has a single language: only words that work in both.
        description: 'Planning, notes, budget, focus',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#fcf7f7',
        theme_color: '#fcf7f7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Capture', url: './?capture=1' },
          { name: 'Planning', url: './#/planning' },
          { name: 'Focus', url: './#/recherche' },
        ],
        // On Android, "Share" from any app sends the text or the link to the Inbox.
        share_target: {
          action: './',
          method: 'GET',
          params: { title: 'share_title', text: 'share_text', url: 'share_url' },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Reminders: this file is part of the service worker itself, so it is not cached like a page file.
        importScripts: ['push.js'],
        globIgnores: ['push.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // The Edge Function runs on Deno, which names its packages differently.
    alias: { 'npm:@supabase/supabase-js@2': '@supabase/supabase-js' },
  },
});
