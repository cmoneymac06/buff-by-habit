import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// ARTIFACT=1 builds a plain static copy (relative paths, no service worker) for hosted test pages.
const artifact = process.env.ARTIFACT === '1'

export default defineConfig({
  // BASE_PATH is set when hosting under a sub-path (e.g. GitHub Pages: /repo-name/).
  base: process.env.BASE_PATH ?? (artifact ? './' : '/'),
  plugins: [
    react(),
    !artifact && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Streak',
        short_name: 'Streak',
        description: 'Build a workout habit. Keep your streak alive.',
        theme_color: '#0f1115',
        background_color: '#0f1115',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
