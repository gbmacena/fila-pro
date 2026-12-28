import { defineConfig } from "@playwright/test";

const API = "http://localhost:4221";
const SITE = "http://localhost:4222";

/* Sobe a API e o site de verdade, com um banco de teste em DATABASE_URL, e usa o Chrome instalado. */
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: SITE,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      // check-database recusa banco que não seja de teste.
      command:
        "node test/check-database.js && npx prisma migrate deploy && npx prisma generate && npm run build && npm run start:prod",
      cwd: "../backend",
      url: `${API}/health`,
      timeout: 180_000,
      env: {
        NODE_ENV: "production",
        PORT: "4221",
        CORS_ORIGINS: SITE,
        JWT_SECRET: process.env.JWT_SECRET ?? "segredo-de-teste",
      },
    },
    {
      command: "npm run build && npm start -- -p 4222",
      url: SITE,
      timeout: 300_000,
      env: {
        NODE_ENV: "production",
        NEXT_PUBLIC_API_URL: API,
        NEXT_PUBLIC_WS_URL: API,
      },
    },
  ],
});
