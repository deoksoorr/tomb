import { defineConfig } from "vitest/config";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // 11/29 "server-only" (서버 전용 표시 — Next가 화면 묶음에서 막는다)는 시험에선 빈 모듈로
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)), "server-only": createRequire(import.meta.url).resolve("next/dist/compiled/server-only/empty.js") } },
  test: { environment: "node", include: ["**/*.test.ts"], exclude: ["node_modules", ".next"], setupFiles: ["./vitest.setup.ts"] },
});
