import { describe, expect, it } from "vitest";
import { COOK_SHARE_MS, COOK_SPOTS, GRANT_TTL_SEC, MAX_MESSAGE_BYTES, cookSpotById, encodeEvent, nearCookSpot, parseC2S, parseCookShareOffer, signGrant, verifyGrant, type Grant } from "./index";

// 12/4 모닥불 나눠먹기: 증서·메시지 모양

const SECRET = "test-secret";
const fire = COOK_SPOTS.find((s) => s.kind === "bonfire")!;
const grill = COOK_SPOTS.find((s) => s.kind === "grill")!;
const nowSec = 1_800_000_000;
const base = { kind: "share", visitorId: "v1", id: "abcDEF123456", spot: fire.id, food: "r_chubfry", name: "유령여덟글자이름", ch: 3, until: nowSec * 1000 + COOK_SHARE_MS, nonce: "n1", exp: nowSec + GRANT_TTL_SEC } as const;

describe("cookShare (12/4 모닥불 나눠먹기)", () => {
  it("자리 찾기·반경", () => {
    expect(cookSpotById(fire.id)).toBe(fire);
    expect(cookSpotById("cook:nope")).toBeNull();
    expect(cookSpotById(3)).toBeNull();
    expect(nearCookSpot(fire, fire.x + fire.r, fire.y)).toBe(true);
    expect(nearCookSpot(fire, fire.x + fire.r + 10, fire.y)).toBe(false);
    expect(nearCookSpot(fire, fire.x + fire.r + 10, fire.y, 28)).toBe(true);
    // 촌캉스 아궁이도 모닥불 자리다
    expect(COOK_SPOTS.some((s) => s.kind === "bonfire" && s.lot !== undefined)).toBe(true);
  });

  it("나눔 증서: 서명·검증 왕복, 모양이 틀리면 버린다", async () => {
    const tok = await signGrant(SECRET, base as Grant);
    expect(await verifyGrant(SECRET, tok, nowSec)).toEqual(base);
    // 메시지 한도 안 (긴 이름이어도)
    expect(encodeEvent({ t: "cookShare", grant: tok }).length).toBeLessThan(MAX_MESSAGE_BYTES);
    expect(parseC2S(encodeEvent({ t: "cookShare", grant: tok }))).toEqual({ t: "cookShare", grant: tok });
    expect(parseC2S(JSON.stringify({ t: "cookShare", grant: 3 }))).toBeNull();
    const bad = async (patch: Record<string, unknown>) => verifyGrant(SECRET, await signGrant(SECRET, { ...base, ...patch } as unknown as Grant), nowSec);
    expect(await bad({ spot: grill.id })).toBeNull(); // 그릴은 나눔 자리가 아니다
    expect(await bad({ spot: "cook:nope" })).toBeNull();
    expect(await bad({ id: "x" })).toBeNull();
    expect(await bad({ food: "R CHUB" })).toBeNull();
    expect(await bad({ name: "" })).toBeNull();
    expect(await bad({ ch: 0 })).toBeNull();
    expect(await bad({ until: nowSec * 1000 + COOK_SHARE_MS + GRANT_TTL_SEC * 1000 + 1 })).toBeNull();
    expect(await bad({ exp: nowSec - 1 })).toBeNull();
  });

  it("받는 쪽 본문 검증", () => {
    const ok = { id: "abcDEF123456", sid: 4, name: "누구", food: "r_chubfry", until: 5 };
    expect(parseCookShareOffer(ok)).toEqual(ok);
    expect(parseCookShareOffer({ ...ok, sid: -1 })).toBeNull();
    expect(parseCookShareOffer({ ...ok, food: "<b>" })).toBeNull();
    expect(parseCookShareOffer({ ...ok, name: "" })).toBeNull();
    expect(parseCookShareOffer({ ...ok, until: "x" })).toBeNull();
  });
});
