import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { bungeoDays, bungeoSpotOf, bungeoView } from "../bungeo/schedule";
import { SELECT_FIRST_DAY, selectSlotOf } from "../selectShop/schedule";
import { addDays } from "../gameDay";
import { CART_SECRET_FROM, cartSeedSecret } from "./seed";

// 11/29 비밀 수레 일정 숨기기: 씨앗 비밀값(CART_SEED_SECRET) · 화면 코드가 일정 모듈을 부르지 않는지

const withSecret = <T>(sec: string | undefined, fn: () => T): T => {
  const old = process.env.CART_SEED_SECRET;
  if (sec === undefined) delete process.env.CART_SEED_SECRET;
  else process.env.CART_SEED_SECRET = sec;
  try {
    return fn();
  } finally {
    if (old === undefined) delete process.env.CART_SEED_SECRET;
    else process.env.CART_SEED_SECRET = old;
  }
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("씨앗 비밀값", () => {
  it("지난 회차(CART_SECRET_FROM 전) 붕어빵 수레 자리는 비밀값과 상관없이 예전 그대로", () => {
    const past = bungeoDays().filter((d) => d < CART_SECRET_FROM);
    expect(past).toEqual(["20261121", "20261122", "20261125", "20261128"]);
    const a = withSecret("alpha", () => past.map((d) => bungeoSpotOf(d).id));
    const b = withSecret("beta", () => past.map((d) => bungeoSpotOf(d).id));
    expect(a).toEqual(["fence", "seaRocks", "fence", "campPlaza"]);
    expect(b).toEqual(a);
  });
  it("그 뒤 회차는 비밀값마다 다르고, 같은 비밀값이면 늘 같다 (서버 안에서 하루 단위로 정해진다)", () => {
    const future = bungeoDays().filter((d) => d >= CART_SECRET_FROM);
    const a = withSecret("alpha", () => future.map((d) => bungeoSpotOf(d).id));
    const a2 = withSecret("alpha", () => future.map((d) => bungeoSpotOf(d).id));
    const b = withSecret("beta", () => future.map((d) => bungeoSpotOf(d).id));
    expect(a2).toEqual(a);
    expect(b).not.toEqual(a);
    const days = Array.from({ length: 60 }, (_, i) => addDays(SELECT_FIRST_DAY, i));
    const sa = withSecret("alpha", () => days.map((d) => JSON.stringify(selectSlotOf(d))));
    const sa2 = withSecret("alpha", () => days.map((d) => JSON.stringify(selectSlotOf(d))));
    const sb = withSecret("beta", () => days.map((d) => JSON.stringify(selectSlotOf(d))));
    expect(sa2).toEqual(sa);
    expect(sb).not.toEqual(sa);
  });
  it("개발·시험은 개발용 기본값, 운영에서 빠지면 고정값 + 경고 한 번 (수레는 그대로 돈다)", () => {
    expect(withSecret(undefined, () => cartSeedSecret())).toBe("dev-cart-seed");
    expect(withSecret("  s3cret  ", () => cartSeedSecret())).toBe("s3cret");
    vi.stubEnv("NODE_ENV", "production");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const a = withSecret(undefined, () => cartSeedSecret());
    const b = withSecret(undefined, () => cartSeedSecret());
    expect(a).toBe(b);
    expect(a).not.toBe("dev-cart-seed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("CART_SEED_SECRET");
  });
  it("지금 상태는 비밀값이 바뀌어도 지난 회차 바퀴 자국 그대로", () => {
    const t = Date.UTC(2026, 10, 29, 12 - 9, 0);
    const a = withSecret("alpha", () => bungeoView(t));
    const b = withSecret("beta", () => bungeoView(t));
    expect(a.last).toEqual(b.last);
    expect(a.open).toBe(false);
  });
});

describe("화면 코드는 일정 모듈을 부르지 않는다 (화면 묶음에 일정·자리 목록이 실리지 않게)", () => {
  const root = join(__dirname, "../..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f)) files.push(p);
    }
  };
  for (const d of ["components", "game"]) walk(join(root, d));
  for (const f of ["lib/carts/watch.ts", "lib/carts/view.ts", "lib/bungeo/cart.ts", "lib/bungeo/client.ts", "lib/selectShop/cart.ts", "lib/selectShop/client.ts", "lib/selectShop/staffNotice.ts", "lib/selectShop/setText.ts"]) files.push(join(root, f));
  const BAD = /from\s+["'][^"']*(bungeo\/schedule|selectShop\/schedule|carts\/seed|adminCarts)["']|import\s+["'][^"']*(bungeo|selectShop)\/service["']|from\s+["'][^"']*(bungeo|selectShop)\/service["']/;
  it.each(files.map((f) => [relative(root, f)]))("%s", (rel) => {
    const src = readFileSync(join(root, rel), "utf8");
    // 타입만 가져오는 줄(import type)은 묶음에 안 실린다
    const lines = src.split("\n").filter((l) => !/^\s*import\s+type\s/.test(l));
    expect(lines.join("\n")).not.toMatch(BAD);
  });
});
