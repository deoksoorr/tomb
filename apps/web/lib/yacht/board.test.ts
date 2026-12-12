import { describe, expect, it } from "vitest";
import { verifyGrant } from "@tomb/protocol";
import { FRIEND_ON_YACHT_MSG, FRIEND_ON_YACHT_SHORT } from "@tomb/protocol";
import { cannotGo, whereText } from "@/components/account/FriendsDialog";
import { env } from "../env";
import { toFriendWhere } from "../friends";
import { HttpError } from "../http";
import { shipName, yachtBoardGrant, YACHT_NONE_MSG, YACHT_NOT_HERE_MSG } from "./board";
import { buyYacht, myYacht, yachtOwnerKey } from "./service";
import { MemoryYachtStore } from "./store";
import type { PublicYacht } from "./types";

// 12/9 요트 1차: 주인 타기 증서 · 친구 창 위치 「마리나 · 배 이름」 (배 위 친구는 그 칸 앞 부잔교로만)

const Y: PublicYacht = { id: "AbCdEfGhIj12", ch: 3, berth: 4, tier: 2, design: "trawler", hull: null, accent: null, name: "", ownerName: "선장", deck: [], createdAt: 0, updatedAt: 0 };

describe("12/9 요트 타기 증서", () => {
  it("그 채널에 정박한 내 요트면 칸·단계·디자인·배 이름을 싣는다", async () => {
    const g = await yachtBoardGrant("acct1", { ...Y, name: "달물결호" }, 3, 1_000_000);
    expect(await verifyGrant(env.joinSecret(), g, 1_000)).toEqual({ kind: "yacht", visitorId: "acct1", id: Y.id, ch: 3, b: 4, tier: 2, d: "trawler", nm: "달물결호", exp: 1_000 + 60 });
  });
  it("이름을 안 지었으면 단계 이름 · 다른 채널·요트 없음은 409", async () => {
    expect(shipName(Y)).toBe("익스페디션 트롤러");
    await expect(yachtBoardGrant("acct1", Y, 2)).rejects.toMatchObject({ status: 409, message: YACHT_NOT_HERE_MSG } satisfies Partial<HttpError>);
    await expect(yachtBoardGrant("acct1", null, 3)).rejects.toMatchObject({ status: 409, message: YACHT_NONE_MSG });
  });
});

describe("12/11 타기·분양이 같은 배를 본다 (「아직 요트가 없어요」 ↔ 「이미 1채널 6번 칸에」 엇갈림)", () => {
  it("12/9 한 척 시절 id(yachtOwnerKey)로 산 배도 타기 경로(myYacht ch·points 0)가 찾아 증서를 준다 · 분양은 같은 배로 거절", async () => {
    const store = new MemoryYachtStore();
    const acct = "devstaff-local-moon01";
    const id = yachtOwnerKey(acct);
    expect(await store.create({ id, owner: acct, ownerName: "달빛관리", name: "", ch: 1, berth: 6, design: "party", paid: 50_000, others: 0, now: 1 })).toBe("ok");
    // board 라우트와 같은 부름
    const { yacht } = await myYacht(store, acct, 1, 0);
    expect(yacht).toMatchObject({ id, ch: 1, berth: 6 });
    const g = await yachtBoardGrant(acct, yacht, 1, 1_000_000);
    expect(await verifyGrant(env.joinSecret(), g, 1_000)).toMatchObject({ kind: "yacht", visitorId: acct, id, ch: 1, b: 6 });
    // me 라우트(points 없이 부르는 쪽)도 같은 배 — 분양은 그 배 때문에 거절
    await expect(buyYacht(store, acct, { ch: 1, berth: 2, design: "party" })).rejects.toMatchObject({ status: 409, code: "ALREADY_OWNED" });
  });
});

describe("12/9 친구 창: 배 위 친구", () => {
  it("위치는 실시간 서버가 알린 부잔교, 글은 「3채널 마리나 · 배 이름」", () => {
    const w = toFriendWhere({ ch: 3, sid: 5, x: 260, y: 988, map: "sea", yacht: { b: 4, nm: "달물결호", n: 2 } }, true);
    expect(w).toEqual({ at: "world", ch: 3, sid: 5, x: 260, y: 988, map: "sea", yacht: { b: 4, nm: "달물결호" } });
    expect(whereText(w, 1, "village")).toBe("3채널 마리나 · 달물결호");
  });
  it("12/10 먼바다에 나가 있으면 「3채널 먼바다 · 배 이름」 · 연안 항해는 「앞바다」", () => {
    const w = toFriendWhere({ ch: 3, sid: 5, x: 260, y: 988, map: "sea", yacht: { b: 4, nm: "달물결호", n: 2, sea: true, os: 0 } }, true);
    expect(w).toMatchObject({ yacht: { b: 4, nm: "달물결호", sea: true, os: true } });
    expect(whereText(w, 3, "sea")).toBe("3채널 먼바다 · 달물결호");
    const c = toFriendWhere({ ch: 3, sid: 5, x: 260, y: 988, map: "sea", yacht: { b: 4, nm: "달물결호", n: 2, sea: true } }, true);
    expect(whereText(c, 3, "sea")).toBe("3채널 앞바다 · 달물결호");
  });
});

describe("12/12 요트에 탄 친구한테 가기 막기", () => {
  const at = { ch: 3, sid: 5, x: 260, y: 988, map: "sea" as const };
  it("정박 중 갑판·연안·먼바다 모두 「친구가 요트에 타 있어서 갈 수 없어요.」", () => {
    for (const y of [{ b: 4, nm: "달물결호", n: 1 }, { b: 4, nm: "달물결호", n: 1, sea: true as const }, { b: 4, nm: "달물결호", n: 1, sea: true as const, os: 0 as const }]) {
      expect(cannotGo("선장", toFriendWhere({ ...at, yacht: y }, true))).toBe(FRIEND_ON_YACHT_MSG);
    }
    expect(FRIEND_ON_YACHT_MSG).toBe("친구가 요트에 타 있어서 갈 수 없어요.");
    // 폰(터치)은 짧게
    expect(cannotGo("선장", toFriendWhere({ ...at, yacht: { b: 4, nm: "달물결호", n: 1 } }, true), true)).toBe(FRIEND_ON_YACHT_SHORT);
  });
  it("요트를 안 탔으면 그대로 간다", () => {
    expect(cannotGo("선장", toFriendWhere(at, true))).toBeNull();
  });
  it("맵 밖 좌표(먼바다 OPEN_SEA)는 친구 위치로 넘기지 않는다 (맵 끝으로 잘려 가지 않게)", () => {
    expect(toFriendWhere({ ...at, x: 6000, y: 2000 }, true)).toEqual({ at: "unknown" });
    expect(toFriendWhere({ ...at, x: 6000, y: 2000, yacht: { b: 4, nm: "달물결호", n: 1, sea: true, os: 0 } }, true)).toEqual({ at: "unknown" });
  });
});
