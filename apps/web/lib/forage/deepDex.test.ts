import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as session from "@/app/api/session/route";
import { recordDeepRun } from "../deep/huntKills";
import { getRpgStore } from "../rpg/store";
import { DEX_NEW_REWARD } from "./catalog";
import { DEEP_DEX_MIG, forageState } from "./service";
import { getForageStore } from "./store";

// 12/7 몬스터 도감 「달물결 심해」: 판 끝 등록·처치 수(recordDeepRun) · 배포 전에 잡은 것(dp.mb) 게으른 이관 (한 번만, 보상 포함). 로컬 메모리 저장소

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});

async function newAccount(): Promise<string> {
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
  return ((await res.json()) as { visitorId: string }).visitorId;
}

describe("몬스터 도감 달물결 심해", () => {
  it("판 끝: 물건은 빼고 등록·처치 수 누적, 결재권자 처치는 1마리, 처음 등록만 보상", async () => {
    const a = await newAccount();
    await forageState(a); // 정산·이관 표시를 먼저 (dp.mb 없음)
    const r1 = await recordDeepRun(a, { ds_lantern: 3, ds_dv_chest: 2, ds_wait_ghost: 5, ds_ot_paper: 1 }, Date.now(), "", "ds_kyul");
    expect(new Set(r1.newMobs)).toEqual(new Set(["ds_lantern", "ds_wait_ghost", "ds_kyul"]));
    expect(r1.dexReward?.points).toBe(DEX_NEW_REWARD[1] * 2 + DEX_NEW_REWARD[4]);
    const r2 = await recordDeepRun(a, { ds_lantern: 2 }, Date.now(), "");
    expect(r2.newMobs).toBeUndefined();
    const { dex } = await getForageStore().dex(a);
    expect(dex.ds_lantern?.n).toBe(5);
    expect(dex.ds_kyul?.n).toBe(1);
    expect(dex.ds_dv_chest).toBeUndefined();
    expect(dex.ds_ot_paper).toBeUndefined();
  });

  it("배포 전에 잡은 것(dp.mb): 처음 읽을 때 등록 + 처음 등록 보상, 이미 등록된 것은 그대로, 한 번만", async () => {
    const a = await newAccount();
    await getRpgStore().update(a, (s) => ({ state: { ...s, dp: { pr: 0, sl: 0, mb: ["ds_paper_ghost", "ds_bujang", "ds_dv_chest", "ds_lantern"] } }, result: null }));
    // 이관 전에 판 끝으로 등록된 몬스터 (처치 수는 그대로 둔다)
    const pre = await getForageStore().addKills(a, "20261207", [{ id: "ds_lantern", n: 7 }]);
    expect(pre).toEqual([true]);
    const s1 = await forageState(a);
    expect(s1.claims[DEEP_DEX_MIG]).toBeTruthy();
    expect(s1.dex.ds_paper_ghost?.n).toBe(1);
    expect(s1.dex.ds_bujang?.n).toBe(1);
    expect(s1.dex.ds_lantern?.n).toBe(7);
    expect(s1.dex.ds_dv_chest).toBeUndefined();
    // 처음 등록 보상: 보통 ★1 + 우두머리 ★4 (지갑에 들어갔으면 받은 보상에)
    const got = (s1.reward.got.mob ?? 0) + (s1.reward.pending.mob ?? 0);
    expect(got).toBeGreaterThanOrEqual(DEX_NEW_REWARD[1] + DEX_NEW_REWARD[4]);
    // 다시 읽어도 그대로 (한 번만)
    await getRpgStore().update(a, (s) => ({ state: { ...s, dp: { pr: 0, sl: 0, mb: ["ds_paper_ghost", "ds_bujang", "ds_lantern", "ds_octo_king"] } }, result: null }));
    const s2 = await forageState(a);
    expect(s2.dex.ds_paper_ghost?.n).toBe(1);
    expect(s2.dex.ds_octo_king).toBeUndefined();
    expect((s2.reward.got.mob ?? 0) + (s2.reward.pending.mob ?? 0)).toBe(got);
    // 칭호 기준은 사냥터·야근 빌딩 그대로라 심해만으로는 몬스터 칭호가 붙지 않는다
    expect(s2.titles.some((t) => t.startsWith("몬스터"))).toBe(false);
  });
});
