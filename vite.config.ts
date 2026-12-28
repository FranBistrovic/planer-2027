import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const base = '/planer-2027/'

/** Broj verzije i oznaka commita, da se svaka objava može razlikovati. */
function version() {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  try {
    return `${version} (${execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()})`
  } catch {
    return version
  }
}

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version()) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Nova verzija čeka dodir na "Osvježi", da se ne izgubi započet unos.
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'] },
      manifest: {
        id: base,
        name: 'Planer 2027',
        short_name: 'Planer',
        description: 'Osobni digitalni planer',
        lang: 'hr',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#D8CAF1',
        theme_color: '#D8CAF1',
        icons: [
          { src: 'calendar-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'calendar-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'calendar-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // Učitava se tek uz uključenu sinkronizaciju; bez ovoga bi ga razvojni poslužitelj pripremao usred rada.
  optimizeDeps: { include: ['dexie-cloud-addon', 'jsqr'] },
  test: { include: ['tests/**/*.test.ts'] },
})
