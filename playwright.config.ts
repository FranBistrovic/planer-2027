import { defineConfig, type Project } from '@playwright/test'

const sizes = [
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'laptop', viewport: { width: 1440, height: 900 } },
]

const projects: Project[] = (['webkit', 'chromium'] as const).flatMap((browserName) =>
  sizes.map(({ name, ...use }) => ({ name: `${browserName}-${name}`, use: { browserName, ...use } })),
)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 6,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173/planer-2027/',
    locale: 'hr-HR',
    timezoneId: 'Europe/Zagreb',
    trace: 'retain-on-failure',
  },
  projects,
  webServer: [
    // Produkcijska verzija (prije pokretanja treba `npm run build`).
    { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/planer-2027/', reuseExistingServer: false },
    // Razvojni poslužitelj samo za e2e/components.html, koji ne ulazi u objavu.
    { command: 'npx vite --port 5174 --strictPort', url: 'http://localhost:5174/planer-2027/', reuseExistingServer: false },
  ],
})
