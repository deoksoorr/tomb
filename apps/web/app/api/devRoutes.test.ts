import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// 11/29 개발 전용 경로(/api/dev/**)는 운영 빌드(NODE_ENV=production — Vercel 운영·미리보기 모두)에서 모두 404여야 한다.
// 새 개발 경로를 만들 때 첫 줄 가드(env.isProd() → 404, 모의 구글은 assertMock)를 빠뜨리면 이 테스트가 잡는다.

const DEV_DIR = fileURLToPath(new URL("./dev", import.meta.url));
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return routeFiles(p);
    return n === "route.ts" ? [p] : [];
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("11/29 개발 전용 경로는 운영에서 404", () => {
  const files = routeFiles(DEV_DIR);
  it("개발 경로가 있다", () => expect(files.length).toBeGreaterThan(5));

  for (const file of files) {
    const path = `/api/dev/${relative(DEV_DIR, file).replace(/\/?route\.ts$/, "")}`;
    it(`${path} — 운영 404`, async () => {
      vi.stubEnv("NODE_ENV", "production");
      // 운영처럼: 모의 구글이 켜져 있어도 운영 빌드에선 무시돼야 한다
      vi.stubEnv("GOOGLE_MOCK", "1");
      const mod = (await import(/* @vite-ignore */ file)) as Partial<Record<(typeof METHODS)[number], (req: NextRequest, ctx: unknown) => Promise<Response>>>;
      const methods = METHODS.filter((m) => typeof mod[m] === "function");
      expect(methods.length, path).toBeGreaterThan(0);
      for (const m of methods) {
        const req = new NextRequest(`http://localhost${path}`, {
          method: m,
          headers: { "content-type": "application/json", "x-forwarded-for": "10.94.0.1" },
          body: m === "GET" ? undefined : "{}",
        });
        const res = await mod[m]!(req, { params: Promise.resolve({}) });
        expect(res.status, `${m} ${path}`).toBe(404);
      }
    });
  }
});
