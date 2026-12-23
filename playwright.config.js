import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 30000,
  expect: { timeout: 8000 },
  reporter: [["list"],["html",{outputFolder:"playwright-report",open:"never"}]],
  use: { baseURL:"http://127.0.0.1:4173", browserName:"chromium", headless:true, trace:"retain-on-failure", serviceWorkers:"block", launchOptions:{ executablePath:process.env.CHROMIUM_PATH||undefined } },
  webServer: { command:"python3 -m http.server 4173 --bind 127.0.0.1", port:4173, reuseExistingServer:!process.env.CI, timeout:10000 }
});
