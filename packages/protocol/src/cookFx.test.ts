import { describe, expect, it } from "vitest";
import { COOK_FX_MAX_MS, isCookFxId, parseC2S, sameCookFx, sanitizeCookFx, signGrant, signJoinToken, verifyGrant, verifyJoinToken } from "./index";

describe("cookFx (12/1 요리 꾸미기 버프)", () => {
  it("id 모양: 칸.이름 (기능 버프·모르는 칸·이상한 글자는 아니다)", () => {
    expect(isCookFxId("aura.firefly")).toBe(true);
    expect(isCookFxId("color.soot")).toBe(true);
    expect(isCookFxId("fn.auto")).toBe(false);
    expect(isCookFxId("aura.<script>")).toBe(false);
    expect(isCookFxId("aura.")).toBe(false);
  });
  it("정리: 같은 칸은 늦게 끝나는 것 하나, 지난 것·너무 먼 것은 빼고, 최대 4개", () => {
    const now = 1_000_000;
    const out = sanitizeCookFx(
      [
        { i: "aura.firefly", u: now + 10 },
        { i: "aura.steam", u: now + 20 },
        { i: "color.rainbow", u: now - 1 },
        { i: "foot.ink", u: now + COOK_FX_MAX_MS + 1 },
        { i: "head.zzz", u: now + 5 },
        { i: "size.flat", u: now + 5 },
        { i: "walk.skate", u: now + 5 },
        { i: "fun.jump", u: now + 5 },
        { i: "fn.auto", u: now + 5 },
        "x",
      ],
      now,
    );
    expect(out).toEqual([
      { i: "aura.steam", u: now + 20 },
      { i: "head.zzz", u: now + 5 },
      { i: "size.flat", u: now + 5 },
      { i: "walk.skate", u: now + 5 },
    ]);
    expect(sanitizeCookFx("nope")).toEqual([]);
    expect(sameCookFx(out, [...out])).toBe(true);
    expect(sameCookFx(out, out.slice(1))).toBe(false);
    expect(sameCookFx(undefined, [])).toBe(true);
  });
  it("12/3 끝나는 시각 상한 120분: 전설 코스 「용궁 잔치」 90분 × 칭호 버프 시간 +30%(117분)도 받는다", () => {
    const now = 1_000_000;
    expect(COOK_FX_MAX_MS).toBe(120 * 60_000);
    expect(sanitizeCookFx([{ i: "color.sea", u: now + Math.round(90 * 1.3 * 60_000) }], now)).toHaveLength(1);
  });
  it("증서: 걸린 목록 전체를 싣고, 끝나는 시각이 터무니없으면 거절", async () => {
    const nowSec = 1_000;
    const ck = [{ i: "aura.firefly", u: nowSec * 1000 + 30 * 60_000 }];
    const g = await signGrant("s", { kind: "cook", visitorId: "v", ck, nonce: "n1", exp: nowSec + 60 });
    expect(await verifyGrant("s", g, nowSec)).toEqual({ kind: "cook", visitorId: "v", ck, nonce: "n1", exp: nowSec + 60 });
    const far = await signGrant("s", { kind: "cook", visitorId: "v", ck: [{ i: "aura.firefly", u: nowSec * 1000 + 3 * 3600_000 }], nonce: "n2", exp: nowSec + 60 });
    expect(await verifyGrant("s", far, nowSec)).toBeNull();
    const empty = await signGrant("s", { kind: "cook", visitorId: "v", ck: [], nonce: "n3", exp: nowSec + 60 });
    expect(await verifyGrant("s", empty, nowSec)).toMatchObject({ kind: "cook", ck: [] });
  });
  it("C2S cook은 증서 문자열만", () => {
    expect(parseC2S(JSON.stringify({ t: "cook", grant: "a.b" }))).toEqual({ t: "cook", grant: "a.b" });
    expect(parseC2S(JSON.stringify({ t: "cook", grant: 1 }))).toBeNull();
  });
  it("입장 토큰에 ck가 실리고, 끝난 것은 빠진다", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const ck = [{ i: "head.zzz", u: nowSec * 1000 + 60_000 }, { i: "aura.coin", u: nowSec * 1000 - 1 }];
    const t = await signJoinToken("s", { visitorId: "v", name: "가", color: "#e8d9b0", channel: 1, ck }, 60, nowSec);
    expect((await verifyJoinToken("s", t, nowSec))?.ck).toEqual([ck[0]]);
    const none = await signJoinToken("s", { visitorId: "v", name: "가", color: "#e8d9b0", channel: 1 }, 60, nowSec);
    expect((await verifyJoinToken("s", none, nowSec))?.ck).toBeUndefined();
  });
});
