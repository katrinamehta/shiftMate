import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // HTML report in playwright-report/ (`npx playwright show-report`), plus a
  // JUnit file for CI dashboards. Both output dirs are gitignored.
  reporter: [
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  // Logs in once as Admin and once as a dedicated e2e Employee, saving each
  // session's storageState under .auth/ for specs to reuse — see
  // global-setup.ts for why (the login endpoint is rate-limited).
  globalSetup: require.resolve('./global-setup'),

  use: {
    baseURL: 'http://localhost:5174',
    // Kept for every failure, not just retries — retries are 0 locally, so
    // 'on-first-retry' never produced a trace outside CI.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  webServer: [
    {
      name: 'server',
      command: 'dotnet run --launch-profile Testing',
      cwd: '../server',
      url: 'http://localhost:5169/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      // Overrides config directly via env vars (same style docker-compose.yml
      // uses for the `server` service) rather than via ASPNETCORE_ENVIRONMENT
      // + an appsettings.Testing.json: a machine-level ASPNETCORE_ENVIRONMENT
      // set for other .NET projects can silently defeat the launch profile's
      // environment switch, but config env vars always win over appsettings*.json.
      env: {
        ConnectionStrings__DefaultConnection:
          'Host=localhost;Port=5434;Database=shiftmate_test;Username=shiftmate;Password=shiftmate_dev',
        Cors__ClientOrigin: 'http://localhost:5174',
        SeedDemoData: 'true',
      },
    },
    {
      name: 'client',
      command: 'npm run dev:e2e',
      cwd: '../client',
      url: 'http://localhost:5174',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
})
