import { defineConfig, type Project } from '@playwright/test'

const sizes = [
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'laptop', viewport: { width: 1440, height: 900 } },
]

const projects: Project[] = (['webkit', 'chromium'] as const).flatMap((browserName) =>
  sizes.map(({ name, ...use }) => ({
    name: `${browserName}-${name}`,
    // Windows inače rubove slova crta u boji, pa bi pali testovi palete.
    use: { browserName, ...use, ...(browserName === 'chromium' && { launchOptions: { args: ['--disable-lcd-text'] } }) },
    ...scope(browserName, name),
  })),
)

/**
 * Ponašanje se provjerava jednom, u WebKitu na uspravnom iPadu. Oznake šire test:
 * `@oba` na oba preglednika (podaci i rad bez mreže), a `@sve` i na sve veličine
 * (izgled, dodir i san).
 */
function scope(browserName: 'webkit' | 'chromium', size: string): Pick<Project, 'grep'> {
  if (size !== 'ipad-portrait') return { grep: /@sve/ }
  return browserName === 'webkit' ? {} : { grep: /@sve|@oba/ }
}

// Drugi port je za slučaj da je zadani zauzet. Dva istodobna pokretanja nisu moguća jer Vite zaključava projekt.
const port = Number(process.env.E2E_PORT ?? 4173)
const preview = `http://localhost:${port}/planer-2027/`
process.env.E2E_DEV_URL = `http://localhost:${port + 1000}/planer-2027/`
const cloud = `http://localhost:${port + 2000}`
process.env.E2E_CLOUD_URL = cloud

export default defineConfig({
  outputDir: `test-results/${port}`,
  testDir: 'e2e',
  fullyParallel: true,
  globalTimeout: 1_200_000,
  // Jedan WebKit troši oko 1 GB; s više istodobnih ponestane memorije i procesi se ruše.
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: preview,
    locale: 'hr-HR',
    timezoneId: 'Europe/Zagreb',
    // Tragovi usporavaju testove za četvrtinu; po potrebi `--trace on`.
    trace: 'off',
    // Pad se vidi odmah, umjesto nakon isteka cijelog testa.
    actionTimeout: 10_000,
  },
  projects,
  webServer: [
    // Produkcijska verzija (prije pokretanja treba `npm run build`).
    { command: `npx vite preview --port ${port} --strictPort`, url: preview, reuseExistingServer: false },
    // Razvojni poslužitelj za e2e/components.html, koji ne ulazi u objavu, i za sinkronizaciju sa zamjenskim oblakom.
    { command: `npx vite --port ${port + 1000} --strictPort`, url: process.env.E2E_DEV_URL, reuseExistingServer: false, env: { VITE_SYNC_URL: `${cloud}/db` } },
    { command: `node e2e/cloud.ts ${port + 2000}`, url: cloud, reuseExistingServer: false },
  ],
})
