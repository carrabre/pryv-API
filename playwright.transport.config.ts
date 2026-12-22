import {defineConfig} from '@playwright/test'

process.env.AUTH_SECRET = 'transport-integration-only-placeholder-secret'
process.env.PORT = '1184'
const baseURL = 'http://localhost:1184'

export default defineConfig({
  testDir: './tests/transport',
  timeout: 120_000,
  // The fixture runs `next dev`, which compiles each page and route at its first request.
  expect: {timeout: 30_000},
  workers: 1,
  use: {baseURL},
  projects: [
    {name: 'chromium', use: {browserName: 'chromium'}},
    {name: 'firefox', use: {browserName: 'firefox'}},
    {name: 'webkit', use: {browserName: 'webkit'}},
  ],
  webServer: {
    command: 'node tests/transport/start-fixture.mjs',
    url: `${baseURL}/ping`,
    timeout: 120_000,
    reuseExistingServer: false,
    gracefulShutdown: {signal: 'SIGTERM', timeout: 5000},
  },
})
