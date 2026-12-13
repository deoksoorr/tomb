import { nanoid } from "nanoid";
import { PATROL_BERTH_N, PATROL_OWNER_LABEL, PATROL_SHIP_NAME, patrolYachtId, verifyGrant, yachtGeom } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { yachtArt } from "@/game/sea/yacht/yachtArt";
import { env } from "../env";
import { setStaff } from "../staff";
import { getAccounts } from "../store";
import { getYachtBagStore } from "./bag";
import { patrolBoardGrant } from "./board";
import { YACHT_DESIGN_IDS, YACHT_FURNITURE_CAP } from "./catalog";
import { PATROL_OWNER, ensurePatrol } from "./patrol";
import { sweepYachtReclaim } from "./reclaim";
import { buyYacht, marina, myYacht } from "./service";
import { saveYachtDeckChecked, yachtShopStatus } from "./shopService";
import { MemoryYachtStore } from "./store";

// 12/13 운영자 어업지도단속선: 채널마다 늘 한 척 (마리나 목록 10번 칸 · 「어업지도단속선」), 분양·칸 수·휴면 정리·내 요트 목록과 따로, 운영자만 탄다·꾸민다

describe.skipIf(!!env.redis())("운영자 어업지도단속선 (메모리)", () => {
  const accounts = getAccounts();
  const T = Date.now();
  const account = async () => {
    const id = nanoid();
    await accounts.enter(id, { name: `손${id.slice(0, 4)}`, color: "#9fc5a8", body: "hood" }, T - 60_000);
    await accounts.adjustPoints(id, 900_000);
    return id;
  };

  it("판매 디자인·분양 칸에는 없다 (5종 · 1~8번) · 그림·자리표는 1단계 한 장", () => {
    expect(YACHT_DESIGN_IDS).not.toContain("patrol");
    expect(yachtGeom("patrol", 1)).not.toBeNull();
    expect(yachtGeom("patrol", 2)).toBeNull();
    const a = yachtArt(1, { design: "patrol" });
    expect(a.seats).toHaveLength(3);
    expect(a.deckGrid!.cap).toBe(YACHT_FURNITURE_CAP.patrol[1]);
  });

  it("마리나 목록에 늘 있고 (이름표 「어업지도단속선」), 분양·남은 칸 수와 따로", async () => {
    const store = new MemoryYachtStore();
    const m0 = await marina(store, 7);
    expect(m0.yachts).toEqual([expect.objectContaining({ id: patrolYachtId(7), berth: PATROL_BERTH_N, design: "patrol", name: PATROL_SHIP_NAME, ownerName: PATROL_OWNER_LABEL, deck: [] })]);
    const a = await account();
    await buyYacht(store, a, { ch: 7, berth: 1, design: "modern" });
    expect((await marina(store, 7)).yachts.map((y) => y.berth)).toEqual([1, PATROL_BERTH_N]);
    // 저장소 주인 자리(계정 id 아님)도 내보내지 않는다
    for (const y of (await marina(store, 7)).yachts) expect(y).not.toHaveProperty("owner");
  });

  it("운영자만 타기 증서 (10번 칸 · patrol 1단계) — 다른 계정은 403", async () => {
    const staff = await account();
    const other = await account();
    await setStaff(staff, T, "운영자");
    const g = await patrolBoardGrant(staff, 3);
    const v = await verifyGrant(env.joinSecret(), g, Math.floor(Date.now() / 1000));
    expect(v).toMatchObject({ kind: "yacht", b: PATROL_BERTH_N, d: "patrol", tier: 1, id: patrolYachtId(3), nm: PATROL_SHIP_NAME });
    await expect(patrolBoardGrant(other, 3)).rejects.toMatchObject({ status: 403 });
    await setStaff(null, T);
  });

  it("갑판 가구: 운영자가 꾸미면 기록이 생기고, 운영자의 내 요트 목록·채널마다 한 척 규칙과 따로 · 휴면 정리하지 않는다", async () => {
    const store = new MemoryYachtStore();
    const staff = await account();
    await setStaff(staff, T, "운영자");
    // 운영자는 같은 채널에 자기 요트도 가질 수 있다
    await buyYacht(store, staff, { ch: 5, berth: 2, design: "party" });
    const st = await yachtShopStatus(store, getYachtBagStore(), staff, 5, T, undefined, true);
    expect(st.yacht).toMatchObject({ id: patrolYachtId(5), design: "patrol", berth: PATROL_BERTH_N });
    // 기본 가구(보관함 없이 놓을 수 있는 것)가 없어도 빈 갑판 저장은 된다
    const saved = await saveYachtDeckChecked(store, getYachtBagStore(), staff, 5, [], st.yacht!.updatedAt, T + 1, true);
    expect(saved.yacht?.id).toBe(patrolYachtId(5));
    expect((await myYacht(store, staff, 5)).yacht?.berth).toBe(2);
    expect((await store.mine(PATROL_OWNER)).map((y) => y.ch)).toEqual([5]);
    // 다른 계정은 어업지도단속선을 꾸밀 수 없다
    const other = await account();
    await expect(yachtShopStatus(store, getYachtBagStore(), other, 5, T, undefined, true)).rejects.toMatchObject({ status: 403 });
    // 휴면 정리: 어업지도단속선은 남는다
    await ensurePatrol(store, 6, T);
    const rep = await sweepYachtReclaim(store, T + 30 * 86_400_000, { force: true, since: 0 });
    expect(rep.reclaimed.map((r) => r.id)).not.toContain(patrolYachtId(5));
    expect(await store.get(patrolYachtId(6))).not.toBeNull();
    await setStaff(null, T);
  });
});
