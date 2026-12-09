import { tmpdir } from "node:os";
import { join } from "node:path";

import { defineConfig, devices } from "@playwright/test";

// Portas e banco só do teste: nunca encosta no imoney.db de verdade nem na API de desenvolvimento
const API = 8010;
const SITE = 5180;
const banco = join(tmpdir(), `imoney-e2e-${Date.now()}.db`).replaceAll("\\", "/");

export default defineConfig({
  testDir: "e2e",
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${SITE}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `uv run uvicorn app.main:app --port ${API}`,
      cwd: "../backend",
      url: `http://localhost:${API}/docs`,
      env: {
        IMONEY_DATABASE_URL: `sqlite:///${banco}`,
        IMONEY_JWT_SEGREDO: "segredo-descartavel-do-teste-e2e-nao-usar-em-producao",
        IMONEY_CORS_ORIGENS: `["http://localhost:${SITE}"]`,
        IMONEY_CADASTRO_ABERTO: "true",
      },
    },
    {
      command: `npm run dev -- --port ${SITE} --strictPort`,
      url: `http://localhost:${SITE}`,
      env: { VITE_API_URL: `http://localhost:${API}` },
    },
  ],
});
