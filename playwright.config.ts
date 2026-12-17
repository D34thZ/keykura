import { defineConfig } from "@playwright/test";

// Every test runs on 5 screen sizes: phone, tablet, laptop, desktop, 4K TV.
const sizes = {
  phone: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 2, hasTouch: true },
  laptop: { width: 1366, height: 768, deviceScaleFactor: 1 },
  desktop: { width: 1920, height: 1080, deviceScaleFactor: 1 },
  tv4k: { width: 3840, height: 2160, deviceScaleFactor: 1 },
};

// PW_BASE_URL points the tests at an already running server (e.g. `npm run cf:preview` on :8787).
const externalBase = process.env.PW_BASE_URL;

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts", // tests/unit/*.test.ts run with `node --test` (npm run test:unit)
  globalSetup: "./tests/global-setup.ts",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: externalBase ?? "http://localhost:3100",
    // Local override, e.g. PW_CHROME=/usr/bin/google-chrome
    launchOptions: process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {},
  },
  projects: Object.entries(sizes).map(([name, s]) => ({
    name,
    use: {
      viewport: { width: s.width, height: s.height },
      deviceScaleFactor: s.deviceScaleFactor,
      isMobile: "isMobile" in s ? s.isMobile : false,
      hasTouch: "hasTouch" in s ? s.hasTouch : false,
    },
  })),
  webServer: externalBase
    ? undefined
    : {
    command: "npm run start -- -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
