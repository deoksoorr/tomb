import { nanoid } from "nanoid";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { seaFarmOfSpot, yachtSeatId } from "@tomb/protocol";
import { autoSize10, autoTip, newAutoSession, rollAutoCatch } from "./auto";
import { settleAuto } from "./autoSettle";
import { speciesById, speciesOf } from "./catalog";
import { autoBigFree, FISH_RANK_OPEN_AT } from "./fishRankRule";
import { openSeaAutoSession, rollOpenSeaCatch } from "./openSea";
import { gradeMin10, hash01, rollSize10, type Cond } from "./rules";
import { getForageStore } from "./store";

// 12/12 운영자 「양식장 + 요트에서 대물 제한 풀어」: 요트 갑판 자동 낚시(정박·연안·먼바다, 선장·손님)는 12/14 뒤에도 대물 크기가 나온다.
// 바닷가 일반 자리 자동 낚시는 그대로 대물 선 아래. 먼바다 전설·만타 자동 표 · 등급(값)은 그대로

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});

const AFTER = FISH_RANK_OPEN_AT + 3 * 3_600_000; // 12/14 오전 8시
const HOURS = 6;
const YACHT = yachtSeatId(1, 0);
const ROCK = "f_814_660"; // 바닷가 선착장 끝 (늘 물 — 일반 자동 낚시)
const sized = speciesOf("fish").filter((s) => s.size && !s.junk);

/** 그 자리 세션(접속 HOURS시간)을 store에 넣고 한 번에 정산 — 받은 물고기 [id, size] */
async function settleAt(spot: string, open: boolean, seed: number) {
  const a = `t-yfree-${nanoid(8)}`;
  const store = getForageStore();
  let s = { ...newAutoSession(seed, spot, "sea", 1, AFTER), segs: [[AFTER, AFTER + HOURS * 3_600_000]] as [number, number][], beat: AFTER + HOURS * 3_600_000 };
  if (open) s = openSeaAutoSession(s);
  expect(await store.autoSwap(a, null, JSON.stringify(s))).toBe(true);
  const r = await settleAuto(store, a, AFTER + HOURS * 3_600_000, true);
  return r.items.filter((i) => i.size > 0 && !i.id.startsWith("@"));
}
const overBig = (items: { id: string; size: number }[]) => items.filter((i) => i.size >= gradeMin10(speciesById(i.id)!, 1)).length;

describe("요트·양식장 자동 낚시는 대물 크기 제한 없음 (12/12)", () => {
  it("autoBigFree: 요트 갑판 자리·양식장 좌대만", () => {
    expect(autoBigFree(YACHT)).toBe(true);
    expect(autoBigFree(yachtSeatId(3, 2))).toBe(true);
    expect(autoBigFree(ROCK)).toBe(false);
    expect(autoBigFree("f_1172_932")).toBe(false);
    expect(seaFarmOfSpot(ROCK)).toBeNull();
  });

  it("free면 12/14 뒤에도 직접 낚시와 같은 크기 분포 (rollSize10 그대로)", () => {
    for (const s of sized) for (const r of [0.1, 0.85, 0.97, 0.999]) expect(autoSize10(s, r, AFTER, true)).toBe(rollSize10(s, r));
    const c: Cond = { phase: "day", weather: "clear", season: "winter" };
    for (let k = 1; k <= 300; k++) {
      const a = rollAutoCatch(5, k, "sea", AFTER, c, 0, true)!;
      expect(a.size).toBe(rollSize10(speciesById(a.id)!, hash01(`auto|5|${k}|sz`)));
      const o = rollOpenSeaCatch(5, k, AFTER, c, k % 2 === 0, 0, true);
      // 종은 free와 상관없이 같은 자동 표
      expect(o.id).toBe(rollOpenSeaCatch(5, k, AFTER, c, k % 2 === 0, 0).id);
      expect(o.size).toBe(rollSize10(speciesById(o.id)!, hash01(`auto|5|${k}|sz`)));
    }
  });

  it("서버 정산: 요트 정박·연안 자리는 대물 선 위가 나오고, 바닷가 일반 자리는 여전히 막힌다", async () => {
    const yacht = await settleAt(YACHT, false, 4242);
    const rock = await settleAt(ROCK, false, 4242);
    expect(yacht.length).toBeGreaterThan(50);
    expect(rock.length).toBeGreaterThan(50);
    expect(overBig(yacht)).toBeGreaterThan(0);
    expect(overBig(rock)).toBe(0);
  });

  it("서버 정산: 요트 먼바다 자동 낚시도 대물 선 위가 나온다", async () => {
    const open = await settleAt(YACHT, true, 777);
    expect(open.length).toBeGreaterThan(50);
    expect(overBig(open)).toBeGreaterThan(0);
  });

  it("도움말: 요트 갑판은 「대물 크기도 나오고」, 그 밖 바다는 「요트·양식장 빼고」", () => {
    expect(autoTip("sea", false, AFTER, true)).toContain("요트에서는 자동 낚시도 대물 크기가 나오고");
    expect(autoTip("sea", false, AFTER)).toContain("대물 크기가 나오지 않고(요트·양식장 빼고)");
  });
});
