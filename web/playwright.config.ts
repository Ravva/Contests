import { defineConfig } from "@playwright/test";

const localPort = process.env.PW_LOCAL_PORT;
if (localPort && !/^\d{1,5}$/.test(localPort)) throw new Error("PW_LOCAL_PORT must be a loopback port.");
const baseURL = "http://127.0.0.1:" + (localPort || "43917");
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 35000,
  retries: 0,
  workers: 1,
  reporter: "line",
  use: {
    baseURL,
    browserName: "chromium",
    channel: process.env.PW_CHANNEL || "chrome",
    colorScheme: "light",
    locale: "ru-RU",
    screenshot: "only-on-failure",
  },
  webServer: localPort ? undefined : {
    command: "npx --offline astro preview --host 127.0.0.1 --port 43917",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 25000,
    env: { ASTRO_TELEMETRY_DISABLED: "1" },
  },
});
