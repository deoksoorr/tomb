import { AVATAR_COLORS, signJoinToken } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { admit, admitRoom, corsHeaders, decodeTicket, encodeTicket, isAllowedOrigin, parseOrigins, queueVisitor } from "./auth";
import { readConfig } from "./config";

const SECRET = "test-secret";

describe("origins", () => {
  const allowed = parseOrigins(" http://localhost:3000, https://Example.com/ ,");
  it("parses and normalizes the allow list", () => {
    expect([...allowed]).toEqual(["http://localhost:3000", "https://example.com"]);
  });
  it("matches exact origins only", () => {
    expect(isAllowedOrigin("http://localhost:3000", allowed)).toBe(true);
    // 12/17 로컬: http://*:3123 = 그 포트의 아무 주소만
    const local = parseOrigins("http://*:3123");
    expect(isAllowedOrigin("http://10.6.2.162:3123", local)).toBe(true);
    expect(isAllowedOrigin("http://192.168.0.9:3123", local)).toBe(true);
    expect(isAllowedOrigin("http://10.6.2.162:4000", local)).toBe(false);
    expect(isAllowedOrigin("https://evil.com:3123", local)).toBe(false);
    expect(isAllowedOrigin("https://example.com", allowed)).toBe(true);
    expect(isAllowedOrigin("https://evil.example.com", allowed)).toBe(false);
    expect(isAllowedOrigin(null, allowed)).toBe(false);
    expect(isAllowedOrigin("http://localhost:3000", parseOrigins(undefined))).toBe(false);
  });
  it("echoes allowed origins in CORS headers", () => {
    expect(corsHeaders("http://localhost:3000", allowed)["Access-Control-Allow-Origin"]).toBe("http://localhost:3000");
    expect(corsHeaders("https://evil.com", allowed)["Access-Control-Allow-Origin"]).toBeUndefined();
  });
});

describe("admit", () => {
  const claims = { visitorId: "V1StGXR8_Z5jdHi6B-myT", name: "  달빛   산책 ", color: AVATAR_COLORS[2], channel: 3 };

  it("verifies the token and builds a ticket", async () => {
    const t = await admit(SECRET, await signJoinToken(SECRET, claims), 3, { x: 1, y: 2 });
    expect(t).toEqual({ visitorId: claims.visitorId, name: "달빛 산책", color: AVATAR_COLORS[2], channel: 3, spawn: { x: 1, y: 2 }, look: [], body: "hood" });
    const withBody = await admit(SECRET, await signJoinToken(SECRET, { ...claims, body: "cat" }), 3, undefined);
    expect(withBody?.body).toBe("cat");
    const withLook = await admit(SECRET, await signJoinToken(SECRET, { ...claims, look: ["hat_cat", "bogus", "hat_straw"] }), 3, undefined);
    expect(withLook?.look).toEqual(["hat_cat"]); // 카탈로그에 없는 것·같은 부위 중복은 빠진다
  });

  it("11/22 입은 아이템 색(idye)도 캐릭터 염색과 합쳐 입장표에 싣는다 (착용 목록에 없는 아이템 색은 버린다)", async () => {
    const dye = { head: "#f4a7b9", items: { hat_beanie: "#e03030", sc_padding: "#3050e0~s", hat_cap: "#20a040" } };
    const t = await admit(SECRET, await signJoinToken(SECRET, { ...claims, look: ["hat_beanie", "sc_padding", "back_wings_butterfly"], dye }), 3, undefined);
    expect(t?.look).toEqual(["hat_beanie", "sc_padding", "back_wings_butterfly"]);
    expect(t?.dye).toEqual({ head: "#f4a7b9", items: { hat_beanie: "#e03030", sc_padding: "#3050e0~s" } });
  });

  it("keeps the staff account's own nickname (staff flag only marks it)", async () => {
    const t = await admit(SECRET, await signJoinToken(SECRET, { ...claims, staff: true }), 3, undefined);
    expect(t?.name).toBe("달빛 산책");
    expect(t?.staff).toBe(true);
    expect((await admit(SECRET, await signJoinToken(SECRET, claims), 3, undefined))?.name).toBe("달빛 산책");
  });

  it("rejects bad signatures, expired tokens, missing secret, odd visitor ids and other channels", async () => {
    const good = await signJoinToken(SECRET, claims);
    expect(await admit(SECRET, good, 3, undefined)).not.toBeNull();
    expect(await admit(SECRET, good, 4, undefined)).toBeNull(); // 3채널용 토큰으로 4채널에 들어갈 수 없다
    expect(await admit("other-secret", good, 3, undefined)).toBeNull();
    expect(await admit(undefined, good, 3, undefined)).toBeNull();
    expect(await admit(SECRET, null, 3, undefined)).toBeNull();
    expect(await admit(SECRET, "garbage", 3, undefined)).toBeNull();
    expect(await admit(SECRET, await signJoinToken(SECRET, claims, -1), 3, undefined)).toBeNull();
    expect(await admit(SECRET, await signJoinToken(SECRET, { ...claims, visitorId: "a b" }), 3, undefined)).toBeNull();
  });

  it("clamps the name length and falls back to a preset color", async () => {
    const t = await admit(SECRET, await signJoinToken(SECRET, { ...claims, name: "가".repeat(30), color: "red" }), 3, undefined);
    expect(t?.name).toBe("가".repeat(12));
    expect(t?.color).toBe(AVATAR_COLORS[0]);
  });

  it("round-trips the internal ticket header with Korean names", () => {
    const t = { visitorId: "abc", name: "한때는", color: AVATAR_COLORS[0], channel: 2, look: ["hat_cat"], body: "bun" };
    const raw = encodeTicket(t);
    expect(raw).toMatch(/^[\x20-\x7e]+$/); // ByteString
    expect(decodeTicket(raw)).toEqual(t);
    expect(decodeTicket("%7Bnope")).toBeNull();
    expect(decodeTicket(null)).toBeNull();
  });
});

describe("queueVisitor", () => {
  it("accepts only channel-0 queue tokens", async () => {
    const base = { visitorId: "V1StGXR8_Z5jdHi6B-myT", name: "줄 선 사람", color: AVATAR_COLORS[0] };
    expect(await queueVisitor(SECRET, await signJoinToken(SECRET, { ...base, channel: 0 }, 600))).toBe(base.visitorId);
    expect(await queueVisitor(SECRET, await signJoinToken(SECRET, { ...base, channel: 1 }))).toBeNull();
    expect(await queueVisitor(SECRET, await signJoinToken(SECRET, { ...base, channel: 0 }, -1))).toBeNull();
    expect(await queueVisitor(undefined, "x")).toBeNull();
  });

  it("channel tokens cannot be used for /ch/0 either", async () => {
    const q = await signJoinToken(SECRET, { visitorId: "abc", name: "ab", color: AVATAR_COLORS[0], channel: 0 }, 600);
    expect(await admit(SECRET, q, 1, undefined)).toBeNull();
  });
});

describe("admitRoom", () => {
  const base = { visitorId: "V1StGXR8_Z5jdHi6B-myT", name: "마을 주민", color: AVATAR_COLORS[0] };

  it("accepts a room token only for the same room", async () => {
    const t = await signJoinToken(SECRET, { ...base, channel: 0, room: "house:abcd1234" });
    expect(await admitRoom(SECRET, t, "house:abcd1234", { x: 1, y: 2 })).toMatchObject({ room: "house:abcd1234", channel: 0, spawn: { x: 1, y: 2 } });
    expect(await admitRoom(SECRET, t, "village", undefined)).toBeNull();
  });

  it("rejects room tokens on channels/queue, and channel/queue tokens on rooms", async () => {
    const roomTok = await signJoinToken(SECRET, { ...base, channel: 0, room: "village" });
    const chTok = await signJoinToken(SECRET, { ...base, channel: 1 });
    const qTok = await signJoinToken(SECRET, { ...base, channel: 0 }, 600);
    expect(await admit(SECRET, roomTok, 1, undefined)).toBeNull();
    expect(await queueVisitor(SECRET, roomTok)).toBeNull();
    expect(await admitRoom(SECRET, chTok, "village", undefined)).toBeNull();
    expect(await admitRoom(SECRET, qTok, "village", undefined)).toBeNull();
    expect(await admitRoom(SECRET, roomTok, "../etc", undefined)).toBeNull(); // 형식이 틀린 방 id
  });
});

describe("readConfig", () => {
  it("uses defaults and rejects invalid values", () => {
    expect(readConfig({})).toEqual({ capacity: 60, maxChannels: 10, baseChannels: 2, threshold: 0.8, graceMs: 20_000 });
    expect(
      readConfig({ CHANNEL_CAPACITY: "25", MAX_CHANNELS: "3", BASE_CHANNELS: "3", AUTO_OPEN_THRESHOLD: "0.5", RECONNECT_GRACE_SEC: "0" }),
    ).toEqual({ capacity: 25, maxChannels: 3, baseChannels: 3, threshold: 0.5, graceMs: 0 });
    expect(
      readConfig({ CHANNEL_CAPACITY: "abc", MAX_CHANNELS: "2.5", BASE_CHANNELS: "11", AUTO_OPEN_THRESHOLD: "3", RECONNECT_GRACE_SEC: "-1" }),
    ).toEqual(readConfig({}));
    // 평소 채널 수는 채널 상한을 넘지 않는다
    expect(readConfig({ MAX_CHANNELS: "1" }).baseChannels).toBe(1);
  });
});
