import { MAX_VALID_SPEED, RUN_SPEED, ZOO_PETS, type TitleId } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as rules from "@/lib/forage/rules";
import { castLine, startAutoFish, startGather, syncAutoFish } from "@/lib/forage/service";
import { AUTO_NO_END, autoTriesTotal, beatAuto, parseAutoSession } from "@/lib/forage/auto";
import { getForageStore } from "@/lib/forage/store";
import { env } from "@/lib/env";
import { dayStartMs } from "@/lib/gameDay";
import { verifyTicket } from "@/lib/rpg/ticket";
import type { RunStartResponse } from "@/lib/rpg/types";
import { STATUE_EPOCH_DAY } from "@/lib/statue/rules";
import { blessTExp, donate, statueMe, tExpRate } from "@/lib/statue/service";
import { MemoryStatueStore } from "@/lib/statue/store";
import { getAccounts } from "@/lib/store";
import { BURN_TITLES, burnProgressText, burnTierAt, earnedTitleIds, perkShort, perkText, progressText, titleDef, titlePerk, TITLE_PERK_GROUP } from "@/lib/titles";
import { forgetTitles, titleStatus, wornPerk } from "@/lib/titlesServer";
import * as start from "./rpg/run/start/route";
import * as session from "./session/route";

// 12/7 포인트 소각 레이스 평생 소각 칭호: 단계·문구 · 평생 누적(줄지 않음·동시 소각 원자성) · 얻음·알림 · 운영자 제외 · 능력(서버 값)

vi.mock("@/lib/forage/rules", async (orig) => {
  const m = await orig<typeof import("@/lib/forage/rules")>();
  return { ...m, gatherCount: vi.fn(m.gatherCount) };
});

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => vi.restoreAllMocks());

const DAY = 86_400_000;
const T0 = dayStartMs(STATUE_EPOCH_DAY) + 3_600_000;
const realNow = Date.now.bind(Date);

let seq = 0;
async function acct(points: number): Promise<string> {
  const id = `burn-${++seq}-${nanoid(6)}`;
  const a = getAccounts();
  await a.enter(id, { name: `불${seq}`, color: "#e8d9b0", body: "hood" }, realNow());
  if (points > 0) await a.refund(id, points, "admin:시험", realNow());
  return id;
}
const fresh = () => ({ store: new MemoryStatueStore(), staffId: null as string | null, isBanned: async () => false });
async function wear(id: string, title: TitleId | null): Promise<void> {
  await getAccounts().setTitle(id, title);
  // 12/9 능력은 능력 칭호 칸 기준
  await getAccounts().setPerkTitle(id, title);
  forgetTitles(id);
}

describe("단계 · 능력 표 (운영자 확정 12/7)", () => {
  it("1만 성냥팔이 · 5만 방화범 · 10만 산불 경보 · 50만 인간 소각로 · 100만 태양 — 동·은·금·전설·신화, 갈래 「소각」", () => {
    expect(BURN_TITLES.map((b) => [b.id, b.need, b.name, b.grade])).toEqual([
      ["t_burn10k", 10_000, "성냥팔이", "bronze"],
      ["t_burn50k", 50_000, "방화범", "silver"],
      ["t_burn100k", 100_000, "산불 경보", "gold"],
      ["t_burn500k", 500_000, "인간 소각로", "legend"],
      ["t_burn1m", 1_000_000, "태양", "mythic"],
    ]);
    for (const b of BURN_TITLES) {
      expect(titleDef(b.id)).toMatchObject({ group: "burn", metric: "burn", need: b.need, name: b.name, grade: b.grade });
      expect(TITLE_PERK_GROUP[b.id]).toBe("burn");
    }
    expect([0, 9_999, 10_000, 49_999, 50_000, 999_999, 1_000_000, 5e6].map(burnTierAt)).toEqual([0, 0, 1, 1, 2, 4, 5, 5]);
  });

  it("능력: 표 그대로 (나머지 칸은 0)", () => {
    const pick = (id: string) => {
      const p = titlePerk(id);
      return { speed: p.speed, huntAtk: p.huntAtk, tExp: p.tExp, gatherExtra: p.gatherExtra, biteWait: p.biteWait, stayBonus: p.stayBonus, discount: p.discount, other: p.huntExp + p.bigFish + p.rareGather + p.questStamp + p.dexBonus + p.houseDiscount + p.towerSec };
    };
    expect(pick("t_burn10k")).toEqual({ speed: 1.03, huntAtk: 0, tExp: 0, gatherExtra: 0.03, biteWait: 0, stayBonus: 0, discount: 0, other: 0 });
    expect(pick("t_burn50k")).toEqual({ speed: 1.05, huntAtk: 0.07, tExp: 0, gatherExtra: 0.07, biteWait: 0.07, stayBonus: 0, discount: 0, other: 0 });
    expect(pick("t_burn100k")).toEqual({ speed: 1.06, huntAtk: 0.1, tExp: 0.07, gatherExtra: 0.1, biteWait: 0.1, stayBonus: 0, discount: 0, other: 0 });
    expect(pick("t_burn500k")).toEqual({ speed: 1.08, huntAtk: 0.14, tExp: 0.11, gatherExtra: 0.14, biteWait: 0.14, stayBonus: 0.15, discount: 0, other: 0 });
    expect(pick("t_burn1m")).toEqual({ speed: 1.1, huntAtk: 0.2, tExp: 0.16, gatherExtra: 0.2, biteWait: 0.2, stayBonus: 0.2, discount: 0.12, other: 0 });
    // 이동 속도: 가장 빠른 타는 펫과 겹쳐도 실시간 서버 속도 검증(달리기 × 1.5) 안 (화면 MAX_GROUND_MUL 1.48이 한 번 더 자른다)
    const fastestPet = Math.max(...ZOO_PETS.map((p) => p.ride?.speed ?? 1));
    expect(RUN_SPEED * fastestPet * 1.1).toBeLessThan(MAX_VALID_SPEED);
  });

  it("문구: 얻는 법 · 진행 줄 · 카드(짧게) · 자세히(전부)", () => {
    expect(titleDef("t_burn10k")!.how).toBe("포인트 소각 레이스에서 평생 1만P를 태우면");
    expect(titleDef("t_burn1m")!.how).toBe("포인트 소각 레이스에서 평생 100만P를 태우면");
    expect(progressText(titleDef("t_burn50k")!, 23_000)).toBe("포인트 소각 레이스에서 23,000P를 태웠어요 (다음 5만P)");
    expect(progressText(titleDef("t_burn10k")!, 0)).toBe("포인트 소각 레이스에서 0P를 태웠어요 (다음 1만P)");
    expect(progressText(titleDef("t_burn1m")!, 23_000)).toBe("포인트 소각 레이스에서 23,000P를 태웠어요 (목표 100만P)");
    expect(burnProgressText(1_200_000)).toBe("포인트 소각 레이스에서 1,200,000P를 태웠어요");
    expect(perkShort(titleDef("t_burn50k"))).toBe("이동 +5% · 공격력 +7% · 채집 추가 획득 +7% · 입질 시간 −7%");
    expect(perkShort(titleDef("t_burn1m"))).toBe("이동 +10% · 공격력 +20% · 초월 경험치 획득 +16% · 채집 추가 획득 +20% · 입질 시간 −20% · 머무르기 보너스 +20% · 상점 할인 12%");
    expect(perkText(titleDef("t_burn10k"))).toBe("마을에서 3% 더 빨리 걸어요. 채집할 때 3% 확률로 1개 더 얻어요 (자동 채집도).");
    expect(perkText(titleDef("t_burn1m"))).toBe(
      "마을에서 10% 더 빨리 걸어요. 사냥터·야근 빌딩·심해·회장님 독대에서 공격력이 20% 올라요 (스킬 피해 포함). 초월 경험치를 16% 더 받아요 (사냥터·야근 빌딩·심해). 채집할 때 20% 확률로 1개 더 얻어요 (자동 채집도). 낚시 입질 시간이 20% 줄어요 (자동 낚시도). 머무르기 보너스를 20% 더 받아요. 상점 물건과 염색권을 12% 싸게 사요.",
    );
  });

  it("얻었는지: 평생 소각량이 필요량 이상이면", () => {
    const ids = (burn: number) => earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics: { burn } }).filter((id) => id.startsWith("t_burn"));
    expect(ids(9_999)).toEqual([]);
    expect(ids(50_000)).toEqual(["t_burn10k", "t_burn50k"]);
    expect(ids(1_000_000)).toHaveLength(5);
  });
});

describe("평생 누적 소각량 (서버)", () => {
  it("레이스 점수는 날마다 줄어도 평생 소각량은 그대로 · 넘은 단계만 응답에", async () => {
    const o = fresh();
    const a = await acct(200_000);
    const r1 = await donate(a, 9_000, T0, o);
    expect(r1.burnTitles).toEqual([]);
    expect(r1.me.burn).toBe(9_000);
    const r2 = await donate(a, 1_000, T0 + DAY, o);
    expect(r2.burnTitles).toEqual(["t_burn10k"]);
    expect(r2.me.score).toBe(Math.floor(9_000 * 0.9) + 1_000);
    expect(r2.me.burn).toBe(10_000);
    // 한 번에 두 단계
    const r3 = await donate(a, 90_000, T0 + 2 * DAY, o);
    expect(r3.burnTitles).toEqual(["t_burn50k", "t_burn100k"]);
    expect((await statueMe(a, T0 + 30 * DAY, o)).burn).toBe(100_000);
  });

  it("동시에 태워도 평생 소각량은 빠짐없이, 단계를 넘은 응답은 하나뿐", async () => {
    const o = fresh();
    const a = await acct(100_000);
    const rs = await Promise.all(Array.from({ length: 10 }, () => donate(a, 1_000, T0, o)));
    expect(await o.store.lifetime(a)).toBe(10_000);
    expect(rs.flatMap((r) => r.burnTitles)).toEqual(["t_burn10k"]);
  });

  it("칭호 상태: 넘으면 얻음 + 새 칭호 알림(fresh), 진행 수치 burn", async () => {
    const a = await acct(60_000);
    // 기본 저장소 (lib/titlesServer가 읽는 곳)
    await donate(a, 50_000, realNow(), { staffId: null, isBanned: async () => false });
    const st = await titleStatus(a);
    expect(st.progress.burn).toBe(50_000);
    expect(st.earned.filter((id) => id.startsWith("t_burn"))).toEqual(["t_burn10k", "t_burn50k"]);
    expect(st.fresh).toEqual(expect.arrayContaining(["t_burn10k", "t_burn50k"]));
  });

  it("운영자 계정: 소각이 막혀 있고, 소각 칭호는 얻은 것으로 보지 않는다", async () => {
    const s = await acct(50_000);
    await expect(donate(s, 10_000, T0, { ...fresh(), staffId: s })).rejects.toMatchObject({ status: 403 });
    expect((await statueMe(s, T0, { ...fresh(), staffId: s })).burn).toBe(0);
  });
});

describe("능력 (서버 값)", () => {
  it("단 칭호 능력이 서버에 (wornPerk)", async () => {
    const a = await acct(0);
    await wear(a, "t_burn500k");
    expect(await wornPerk(a)).toMatchObject({ group: "burn", huntAtk: 0.14, tExp: 0.11, gatherExtra: 0.14, biteWait: 0.14, stayBonus: 0.15 });
  });

  it("초월 경험치 + (사냥·야근 빌딩·심해 — tExpRate)", async () => {
    const a = await acct(0);
    const now = realNow();
    await wear(a, "t_burn100k");
    expect(await tExpRate(a, now, now)).toBeCloseTo(0.07);
    expect(await blessTExp(a, 1000, now, now)).toBe(1070);
    await wear(a, null);
    expect(await blessTExp(a, 1000, now, now)).toBe(1000);
  });

  it("입질 대기 − (같은 굴림이면 정확히 그 비율)", async () => {
    const SPOT = "f_1172_932";
    vi.spyOn(crypto, "getRandomValues").mockImplementation(((x: Uint32Array) => {
      x[0] = 2 ** 31;
      return x;
    }) as never);
    const [on, off] = [await acct(0), await acct(0)];
    await wear(on, "t_burn50k");
    await wear(off, null);
    const t = realNow();
    const a = await castLine(on, SPOT, t);
    const b = await castLine(off, SPOT, t);
    expect(a.biteInMs).toBe(Math.round(b.biteInMs * 0.93));
  });

  it("12/8 자동 낚시도 입질 −%만큼 빠르게: 켤 때 일정을 적고, 칭호를 벗으면 다음 정산부터 원래 간격", async () => {
    const SPOT = "f_1172_932";
    const a = await acct(0);
    await wear(a, "t_burn1m");
    const t = realNow();
    await startAutoFish(a, SPOT, 1, t);
    const read = async () => parseAutoSession(await getForageStore().autoGet(a))!;
    const s0 = await read();
    expect(s0.fx).toEqual({ t, k: 0, r: [[AUTO_NO_END, 0.2]] });
    // 10분 쭉 접속: 30초 × 0.8 = 24초마다 → 25번 (효과 없으면 20번)
    let s = s0;
    for (let x = t + 30_000; x <= t + 600_000; x += 30_000) s = beatAuto(s, x);
    expect(autoTriesTotal(s)).toBe(25);
    await wear(a, null);
    await syncAutoFish(a, t + 1_000);
    const s1 = await read();
    expect(s1.fx?.r).toEqual([]);
    expect(s1.fx?.t).toBe(t + 1_000);
    // 효과 없는 사람은 세션에 일정 칸이 없다
    const b = await acct(0);
    await startAutoFish(b, SPOT, 1, t);
    expect(parseAutoSession(await getForageStore().autoGet(b))!.fx).toBeUndefined();
  });

  it("손 채집 1개 더 + (굴림에 칭호 값이 실려 간다)", async () => {
    const spy = vi.mocked(rules.gatherCount);
    const extraOf = async (title: TitleId | null) => {
      const now = realNow();
      for (let i = 0; i < 20; i++) {
        const a = await acct(0);
        const node = rules.activeNodes(a, now, new Set()).find((n) => n.kind !== "bug");
        if (!node) continue;
        await wear(a, title);
        spy.mockClear();
        await startGather(a, node.id, now);
        return spy.mock.calls.at(-1)?.[2];
      }
      throw new Error("피어 있는 지점이 없어요");
    };
    expect(await extraOf("t_burn1m")).toBeCloseTo(0.2);
    expect(await extraOf(null)).toBe(0);
  });

  it("사냥 공격 +: 판 시작 응답 titleAtk · 최대 피해 검사(dm)도 같은 배율", async () => {
    const run = async (title: TitleId | null) => {
      const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
      const cookie = res.headers.get("set-cookie")!.split(";")[0];
      const id = ((await res.json()) as { visitorId: string }).visitorId;
      await wear(id, title);
      const r = await start.POST(
        new NextRequest("http://localhost/api/rpg/run/start", { method: "POST", headers: { cookie, "x-forwarded-for": `10.79.${++seq}.1`, "content-type": "application/json" }, body: JSON.stringify({ game: "hunt", difficulty: "easy" }) }),
      );
      const s = (await r.json()) as RunStartResponse;
      const claims = await verifyTicket(env.sessionSecret(), s.ticket);
      return { titleAtk: s.titleAtk, dm: claims?.dm };
    };
    const plain = await run(null);
    const fire = await run("t_burn1m");
    expect(plain.titleAtk).toBeUndefined();
    expect(fire.titleAtk).toBe(0.2);
    expect(plain.dm).toBeGreaterThan(0);
    expect(fire.dm).toBe(Math.ceil(plain.dm! * 1.2));
  });
});
