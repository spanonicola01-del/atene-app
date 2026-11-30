// Test end-to-end di Macalegge. Prima: npm run build. Poi: npm run e2e (aggiunge --trace off).
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const DATA = path.join(__dirname, "e2e", ".data");

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1, // un solo server e un solo archivio di prova: i test non devono pestarsi i piedi
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: "http://localhost:3100", trace: "off" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: "telefono", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: "npx next start -p 3100",
    cwd: path.join(__dirname, "apps", "web"),
    url: "http://localhost:3100/login",
    reuseExistingServer: false,
    timeout: 60_000,
    // NODE_USE_ENV_PROXY: solo per l'ambiente cloud dietro proxy (Normattiva, EUR-Lex)
    env: {
      MACALEGGE_DATA_DIR: DATA, NODE_USE_ENV_PROXY: "1", NEXT_TELEMETRY_DISABLED: "1",
      // con scripts/with-db.sh: database locale e utente di prova (vedi npm run e2e:pg)
      ...(process.env.DATABASE_URL ? { DATABASE_URL: process.env.DATABASE_URL, MACALEGGE_LOCAL_USER: process.env.MACALEGGE_LOCAL_USER ?? "" } : {}),
    },
  },
});
