import { nanoid } from "nanoid";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ARENA_LOSE_P,
  ARENA_REWARD_DAILY,
  ARENA_SAME_OPP_DAILY,
  ARENA_STAKE_DAILY_CAP,
  ARENA_WIN_P,
  arenaStakeBurn,
  arenaStakePayout,
  INTERNAL_SIG_HEADER,
  signInternal,
  type ArenaResultBody,
  type ArenaStartBody,
  type ArenaTeam,
} from "@tomb/protocol";
import { weekEndMs, weekStartMs } from "../gameDay";
import { getAccounts } from "../store";
import { kstDay, kstWeek } from "../store/accounts";
import { getTitleStats } from "../store/titleStats";
import { titleDef } from "../titles";
import { forgetTitles, titleStatus } from "../titlesServer";
import {
  ARENA_ESCROW_REFUND_MS,
  ARENA_STAKE_AGE_MS,
  ARENA_WEEK_PRIZES,
  nextWinTitle,
  participation,
  stakeAgeOk,
  weekLabel,
  winTitleCrossed,
} from "./rules";
import { arenaAdmin, arenaHolders, arenaMe, arenaRank, arenaResult, arenaStart, arenaUnrank, resetArenaMemo, settleArenaWeek, sweepArenaEscrows } from "./service";
import { getArenaStore, MemoryArena } from "./store";
import * as internalRoute from "@/app/api/internal/arena/route";
import * as meRoute from "@/app/api/arena/me/route";

// 12/3 눈싸움 배틀존 웹 쪽 (메모리 저장소 — RedisArena Lua와 같은 규칙. 실제 Redis는 arena-redis.test.ts)
const SECRET = "dev-join-secret-change-me";

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET"]) vi.stubEnv(k, "");
});
afterEach(() => {
  delete process.env.ARENA_STAKE_OFF;
});

const T0 = Date.now();
const accounts = () => getAccounts();
async function account(points: number, createdAt = T0 - 4 * 86_400_000): Promise<string> {
  const id = nanoid();
  await accounts().enter(id, { name: `눈${id.slice(0, 6)}`, color: "#9fc5a8", body: "hood" }, createdAt);
  if (points) await accounts().adjustPoints(id, points);
  return id;
}
const pts = async (id: string, now = T0) => (await accounts().get(id, kstDay(now), now)).points;
let seq = 0;
const mid = () => `m${Date.now().toString(36)}-${++seq}`;
function startBody(red: string[], blue: string[], stake = 0, id = mid()): ArenaStartBody {
  return { id, mode: red.length === 1 ? "1v1" : "2v2", ch: 1, stake, teams: [red, blue], names: [red.map((x) => `빨${x.slice(0, 3)}`), blue.map((x) => `파${x.slice(0, 3)}`)] };
}
function resultBody(s: ArenaStartBody, win: ArenaTeam | -1, why: ArenaResultBody["why"] = win === -1 ? "draw" : "win", at = T0): ArenaResultBody {
  return { ...s, win, sc: win === 0 ? [2, 0] : win === 1 ? [0, 2] : [1, 1], why, rounds: [{ w: win, why: "ko", ms: 30_000, hits: [5, 3] }], at, end: at + 60_000 };
}

describe("규칙 (lib/arena/rules)", () => {
  it("참가 보상: 하루 한도 먼저, 같은 상대 한도, 이기면 30·지거나 비기면 10", () => {
    expect(participation("win", 0, [0])).toEqual({ p: ARENA_WIN_P, ranked: true });
    expect(participation("loss", 0, [0])).toEqual({ p: ARENA_LOSE_P, ranked: true });
    expect(participation("draw", 0, [0])).toEqual({ p: ARENA_LOSE_P, ranked: true });
    expect(participation("win", ARENA_REWARD_DAILY, [0])).toEqual({ p: 0, why: "day", ranked: true });
    expect(participation("win", 0, [0, ARENA_SAME_OPP_DAILY])).toEqual({ p: 0, why: "opp", ranked: false });
    expect(participation("win", ARENA_REWARD_DAILY, [ARENA_SAME_OPP_DAILY])).toEqual({ p: 0, why: "day", ranked: false });
  });
  it("칭호 넘김 · 다음 칭호 · 가입 3일 · 주 이름 · 걸기 상금", () => {
    expect(winTitleCrossed(9, 10)).toBe("t_arena10");
    expect(winTitleCrossed(10, 11)).toBeUndefined();
    expect(nextWinTitle(0)).toEqual({ wins: 10, id: "t_arena10", name: "눈밭 망나니" });
    expect(nextWinTitle(1000)).toBeNull();
    expect(stakeAgeOk(0, T0)).toEqual({ ok: true });
    expect(stakeAgeOk(T0 - 86_400_000, T0)).toEqual({ ok: false, okAt: T0 - 86_400_000 + ARENA_STAKE_AGE_MS });
    expect(weekLabel("20261130")).toBe("2026-W49");
    expect(weekLabel("20261228")).toBe("2026-W53");
    expect(weekLabel("20270104")).toBe("2027-W01");
    expect(arenaStakePayout(100)).toBe(180);
    expect(arenaStakeBurn(100)).toBe(20);
    for (const p of ARENA_WEEK_PRIZES) expect(titleDef(p.id)?.name).toBe(p.title);
  });
});

describe("경기 시작·끝 (메모리)", () => {
  it("저장소는 메모리", () => {
    expect(getArenaStore()).toBeInstanceOf(MemoryArena);
  });

  it("걸기 없는 판: 시작은 그냥 ok, 끝나면 이긴 30 · 진 10, 다시 보내도 같은 답 (두 번 안 준다)", async () => {
    const a = await account(0);
    const b = await account(0);
    const s = startBody([a], [b]);
    expect(await arenaStart(s, T0)).toEqual({ ok: true });
    const r1 = await arenaResult(resultBody(s, 0), T0);
    expect(r1.pay[a]).toEqual({ p: ARENA_WIN_P, s: 0, wins: 1 });
    expect(r1.pay[b]).toEqual({ p: ARENA_LOSE_P, s: 0, wins: 0 });
    const r2 = await arenaResult(resultBody(s, 0), T0 + 5);
    expect(r2).toEqual(r1);
    expect(await pts(a)).toBe(ARENA_WIN_P);
    expect(await pts(b)).toBe(ARENA_LOSE_P);
    const led = await accounts().ledger(a);
    expect(led[0]).toMatchObject({ amount: ARENA_WIN_P, reason: "arena:눈싸움 승리" });
    const me = await arenaMe(a, T0);
    expect(me).toMatchObject({ wins: 1, losses: 0, draws: 0, today: { played: 1, rewarded: 1, left: ARENA_REWARD_DAILY - 1 }, week: { wins: 1, rank: expect.any(Number) }, titleWins: 1 });
    expect(me.stake).toMatchObject({ ok: true, usedToday: 0, cap: ARENA_STAKE_DAILY_CAP });
    const rec = await getArenaStore().match(s.id);
    expect(rec).toMatchObject({ id: s.id, why: "win", win: 0, pay: r1.pay, teams: [[a], [b]] });
    expect((await getArenaStore().history(a, 5))[0].id).toBe(s.id);
  });

  it("하루 5판까지 보상, 같은 상대와는 하루 5판 — 넘으면 why, 센 승(칭호·주간)도 같은 상대 한도 안만", async () => {
    const a = await account(0);
    const b = await account(0);
    for (let i = 0; i < ARENA_SAME_OPP_DAILY; i++) await arenaResult(resultBody(startBody([a], [b]), 0), T0);
    const over = await arenaResult(resultBody(startBody([a], [b]), 0), T0);
    expect(over.pay[a]).toEqual({ p: 0, s: 0, why: "day", wins: ARENA_SAME_OPP_DAILY + 1 });
    const me = await arenaMe(a, T0);
    expect(me.titleWins).toBe(ARENA_SAME_OPP_DAILY);
    expect(me.week.wins).toBe(ARENA_SAME_OPP_DAILY);
    expect(me.today).toEqual({ played: ARENA_SAME_OPP_DAILY + 1, rewarded: ARENA_REWARD_DAILY, left: 0 });
    // 새 상대: a는 하루 한도로 보상 없음(why day), c는 받는다 · 센 승은 오른다
    const c = await account(0);
    const r = await arenaResult(resultBody(startBody([a], [c]), 0), T0);
    expect(r.pay[a]).toMatchObject({ p: 0, why: "day" });
    expect(r.pay[c]).toMatchObject({ p: ARENA_LOSE_P });
    expect((await arenaMe(a, T0)).titleWins).toBe(ARENA_SAME_OPP_DAILY + 1);
    // 같은 상대 한도만 넘은 b (b는 진 5판 + 이번 판): 새 계정 d와는 받는다, a와는 opp
    const d = await account(0);
    expect((await arenaResult(resultBody(startBody([d], [b]), 1), T0)).pay[b]).toEqual({ p: 0, s: 0, why: "day", wins: 1 });
  });

  it("2대2: 상대 팀 한 사람이라도 같은 상대 한도를 넘으면 opp", async () => {
    const [a, b, c, d] = await Promise.all([account(0), account(0), account(0), account(0)]);
    // a와 c만 다른 날 판처럼 쌓을 수 없으니 1대1로 a-c 5판 (하루 보상 5판도 차서 a는 day가 먼저)
    for (let i = 0; i < ARENA_SAME_OPP_DAILY; i++) await arenaResult(resultBody(startBody([c], [a]), 0), T0);
    const r = await arenaResult(resultBody(startBody([a, b], [c, d]), 0), T0);
    expect(r.pay[a]).toMatchObject({ p: 0, why: "day" });
    expect(r.pay[c]).toMatchObject({ p: 0, why: "day" });
    expect(r.pay[b]).toEqual({ p: ARENA_WIN_P, s: 0, wins: 1 });
    expect(r.pay[d]).toEqual({ p: ARENA_LOSE_P, s: 0, wins: 0 });
    // opp만 걸리는 경우: 보상 판이 남은 e·f가 5판 겨룬 뒤 2대2에서 다시 만나면 (하루 보상은 이미 5판이라 day) — 다음 날로
    const e = await account(0);
    const f = await account(0);
    const day2 = T0 + 86_400_000;
    for (let i = 0; i < 4; i++) await arenaResult(resultBody(startBody([e], [f]), 0), day2);
    const g = await account(0);
    const h = await account(0);
    await arenaResult(resultBody(startBody([e], [f]), 0), day2);
    // e는 오늘 5판 (보상 5) → day. f도 day. 대신 g·h: f와 g가 같은 편, e와 h가 같은 편
    const r2 = await arenaResult(resultBody(startBody([g, f], [h, e]), 0), day2);
    expect(r2.pay[g]).toMatchObject({ p: ARENA_WIN_P });
    expect(r2.pay[h]).toMatchObject({ p: ARENA_LOSE_P });
  });

  it("무효 판: 보상·셈 없음 (why void)", async () => {
    const a = await account(0);
    const b = await account(0);
    const r = await arenaResult(resultBody(startBody([a], [b]), -1, "void"), T0);
    expect(r.pay[a]).toEqual({ p: 0, s: 0, why: "void" });
    expect(await arenaMe(a, T0)).toMatchObject({ wins: 0, losses: 0, draws: 0, today: { played: 0 } });
  });

  it("포인트 걸기: 맡기기·이긴 사람 상금(90%)·소각, 같은 판 다시 와도 한 번만, 경제 통계", async () => {
    const day = kstDay(T0);
    const before = (await accounts().economy([day]))[0]?.fields ?? {};
    const a = await account(1000);
    const b = await account(1000);
    const s = startBody([a], [b], 500);
    expect(await arenaStart(s, T0)).toEqual({ ok: true });
    expect(await pts(a)).toBe(500);
    expect(await pts(b)).toBe(500);
    // 같은 판·같은 걸기 다시 → 그대로 ok, 더 빼지 않는다 · 같은 판 다른 걸기 → web
    expect(await arenaStart(s, T0 + 1)).toEqual({ ok: true });
    expect(await arenaStart({ ...s, stake: 600 }, T0 + 1)).toEqual({ ok: false, why: "web" });
    expect(await pts(a)).toBe(500);
    expect((await accounts().ledger(a))[0]).toMatchObject({ amount: -500, reason: "arena:포인트 걸기 맡김" });
    const r = await arenaResult(resultBody(s, 1), T0);
    expect(r.pay[b]).toEqual({ p: ARENA_WIN_P, s: arenaStakePayout(500), wins: 1 });
    expect(r.pay[a]).toEqual({ p: ARENA_LOSE_P, s: 0, wins: 0 });
    expect(await pts(b)).toBe(500 + 900 + ARENA_WIN_P);
    expect(await pts(a)).toBe(500 + ARENA_LOSE_P);
    await arenaResult(resultBody(s, 1), T0);
    expect(await pts(b)).toBe(500 + 900 + ARENA_WIN_P);
    // 끝난 판 번호로 다시 시작 → web
    expect(await arenaStart(s, T0 + 2)).toEqual({ ok: false, why: "web" });
    const f = (await accounts().economy([day]))[0].fields;
    const diff = (k: string) => (f[k] ?? 0) - (before[k] ?? 0);
    expect(diff("spend:arenaStake")).toBe(1000);
    expect(diff("earn:arenaStake")).toBe(900);
    expect(diff("burn:arenaStake")).toBe(100);
    expect(diff("earn:arena")).toBe(ARENA_WIN_P + ARENA_LOSE_P);
    expect((await arenaMe(a, T0)).stake.usedToday).toBe(500);
  });

  it("포인트 걸기 무승부·무효는 둘 다 돌려받는다", async () => {
    for (const why of ["draw", "void"] as const) {
      const a = await account(300);
      const b = await account(300);
      const s = startBody([a], [b], 200);
      await arenaStart(s, T0);
      const r = await arenaResult(resultBody(s, -1, why), T0);
      expect(r.pay[a]).toMatchObject({ s: 0, back: 200 });
      expect(r.pay[b]).toMatchObject({ s: 0, back: 200 });
      expect(await pts(a)).toBe(300 + (why === "draw" ? ARENA_LOSE_P : 0));
    }
  });

  it("걸기 막힘: 가입 3일 전(누구) · 하루 상한 · 포인트 모자람 — 아무것도 안 빠진다 · 끄기 스위치", async () => {
    const old = await account(5000);
    const young = await account(5000, T0 - 86_400_000);
    expect(await arenaStart(startBody([old], [young], 100), T0)).toEqual({ ok: false, why: "stakeAge", who: young });
    expect(await pts(old)).toBe(5000);
    const poor = await account(50);
    expect(await arenaStart(startBody([old], [poor], 100), T0)).toEqual({ ok: false, why: "stakePoints", who: poor });
    expect(await pts(old)).toBe(5000);
    // 하루 상한 10,000: 2,000씩 5판 맡기고 정산 → 다음 판은 stakeCap
    const rich = await account(50_000);
    const rich2 = await account(50_000);
    for (let i = 0; i < 5; i++) {
      const s = startBody([rich], [rich2], 2000);
      expect(await arenaStart(s, T0)).toEqual({ ok: true });
      await arenaResult(resultBody(s, -1, "draw"), T0);
    }
    expect(await arenaStart(startBody([rich], [old], 100), T0)).toEqual({ ok: false, why: "stakeCap", who: rich });
    expect(await arenaStart(startBody([old], [rich2], 100), T0)).toEqual({ ok: false, why: "stakeCap", who: rich2 });
    // 없는 계정
    expect(await arenaStart(startBody([old], ["nobody-" + nanoid(6)], 100), T0)).toMatchObject({ ok: false, why: "stakeAge" });
    process.env.ARENA_STAKE_OFF = "1";
    expect(await arenaStart(startBody([old], [poor], 100), T0)).toEqual({ ok: false, why: "stakeOff" });
    expect(await arenaStart(startBody([old], [poor], 0), T0)).toEqual({ ok: true });
  });

  it("결과가 안 온 걸기는 30분 뒤 돌려준다 (한 번만), 그 뒤 늦게 온 결과는 걸기를 안 옮긴다", async () => {
    const a = await account(1000);
    const b = await account(1000);
    const s = startBody([a], [b], 300);
    await arenaStart(s, T0);
    expect(await sweepArenaEscrows(T0 + ARENA_ESCROW_REFUND_MS - 1000, true)).toBe(0);
    expect(await pts(a)).toBe(700);
    expect(await sweepArenaEscrows(T0 + ARENA_ESCROW_REFUND_MS + 1, true)).toBeGreaterThanOrEqual(1);
    expect(await pts(a)).toBe(1000);
    expect(await pts(b)).toBe(1000);
    expect(await sweepArenaEscrows(T0 + ARENA_ESCROW_REFUND_MS + 2, true)).toBe(0);
    const r = await arenaResult(resultBody(s, 0), T0 + ARENA_ESCROW_REFUND_MS + 3);
    expect(r.pay[a].s).toBe(0);
    expect((await getArenaStore().match(s.id))?.esc).toBe(1);
    expect(await pts(a)).toBe(1000 + ARENA_WIN_P);
    // 실시간 서버가 다시 켜진 뒤 같은 판의 무효 결과를 늦게 보내도 처음 기록 그대로 (아무것도 안 옮긴다)
    const late = await arenaResult(resultBody(s, -1, "void"), T0 + ARENA_ESCROW_REFUND_MS + 9);
    expect(late).toEqual(r);
    expect(await pts(a)).toBe(1000 + ARENA_WIN_P);
  });

  it("돌려준 뒤 온 무효 결과: 두 번 돌려주지 않고 끝난 판으로 남긴다", async () => {
    const a = await account(1000);
    const b = await account(1000);
    const s = startBody([a], [b], 400);
    await arenaStart(s, T0);
    await sweepArenaEscrows(T0 + ARENA_ESCROW_REFUND_MS + 1, true);
    expect(await pts(a)).toBe(1000);
    const r = await arenaResult(resultBody(s, -1, "void"), T0 + ARENA_ESCROW_REFUND_MS + 5);
    expect(r.pay[a]).toEqual({ p: 0, s: 0, why: "void" });
    expect(await pts(a)).toBe(1000);
    expect(await pts(b)).toBe(1000);
    expect((await getArenaStore().match(s.id))?.esc).toBe(1);
    expect(await arenaStart(s, T0 + ARENA_ESCROW_REFUND_MS + 6)).toEqual({ ok: false, why: "web" });
  });

  it("승수 칭호: 센 승 10에 pay.title, 칭호 상태에 들어간다", async () => {
    const a = await account(0);
    let last;
    for (let i = 0; i < 10; i++) {
      const b = await account(0);
      last = await arenaResult(resultBody(startBody([a], [b]), 0), T0 + i * 86_400_000);
    }
    expect(last!.pay[a]).toMatchObject({ wins: 10, title: "t_arena10" });
    expect((await getTitleStats().get(a)).arenaW).toBe(10);
    forgetTitles(a);
    expect((await titleStatus(a, T0)).earned).toContain("t_arena10");
  });
});

describe("주간 랭킹·정리", () => {
  // 다음 해 첫 주 (지금 데이터와 섞이지 않게)
  const W = "20270104";
  const at = weekStartMs(W) + 3_600_000;
  it("이번 주 랭킹 · 지난주 1~3위 정리(한 번만 지급) · 칭호 주인", async () => {
    resetArenaMemo();
    const [a, b, c, d] = await Promise.all([account(0), account(0), account(0), account(0)]);
    // a 3승, b 2승, c 1승 (d는 늘 진다)
    for (const [w, n] of [[a, 3], [b, 2], [c, 1]] as const) for (let i = 0; i < n; i++) await arenaResult(resultBody(startBody([w], [d]), 0), at + i);
    const rk = await arenaRank(a, at + 100);
    expect(rk.week).toBe("2027-W01");
    expect(rk.top.slice(0, 3).map((r) => r.wins)).toEqual([3, 2, 1]);
    expect(rk.me).toEqual({ rank: 1, wins: 3 });
    expect(rk.prizes).toEqual(ARENA_WEEK_PRIZES.map((p) => ({ rank: p.rank, title: p.title, points: p.points })));
    expect(kstWeek(at)).toBe(W);
    const after = weekEndMs(W) + 10_000;
    const pa = await pts(a, after);
    const rec = await settleArenaWeek(W, after);
    expect(rec?.ranks.map((r) => [r.accountId, r.rank, r.points, r.title])).toEqual([
      [a, 1, 1500, "t_arenaW1"],
      [b, 2, 900, "t_arenaW2"],
      [c, 3, 450, "t_arenaW3"],
    ]);
    expect(await pts(a, after)).toBe(pa + 1500);
    await settleArenaWeek(W, after + 1);
    expect(await pts(a, after)).toBe(pa + 1500);
    const h = await arenaHolders(after + 2);
    expect(h.get("t_arenaW1")).toBe(a);
    expect(h.get("t_arenaW3")).toBe(c);
    const last = await arenaRank(null, after + 3);
    expect(last.last.map((r) => r.wins)).toEqual([3, 2, 1]);
    expect(last.me).toBeNull();
    forgetTitles(a);
    expect((await titleStatus(a, after + 4)).earned).toContain("t_arenaW1");
  });
  it("관리자 랭킹 빼기 (점검 계정): 그 주 랭킹에서만 빠지고 다른 사람은 그대로", async () => {
    const W2 = "20270111";
    const at2 = weekStartMs(W2) + 3_600_000;
    resetArenaMemo();
    const [t, e, d] = await Promise.all([account(0), account(0), account(0)]);
    await arenaResult(resultBody(startBody([t], [d]), 0), at2);
    await arenaResult(resultBody(startBody([e], [d]), 0), at2 + 1);
    expect((await arenaRank(t, at2 + 10)).me).toEqual({ rank: 1, wins: 1 });
    expect(await arenaUnrank(t, at2 + 20)).toBe(true);
    expect(await arenaUnrank(t, at2 + 21)).toBe(false);
    resetArenaMemo();
    const rk = await arenaRank(t, at2 + 30);
    expect(rk.me).toEqual({ rank: null, wins: 0 });
    expect(rk.top.map((r) => r.wins)).toEqual([1]);
    expect((await arenaRank(e, at2 + 31)).me).toEqual({ rank: 1, wins: 1 });
  });
  it("마감 전·첫 주 전은 정리하지 않는다", async () => {
    expect(await settleArenaWeek(W, weekEndMs(W) - 1)).toBeNull();
    expect(await settleArenaWeek("20261123", Date.now())).toBeNull();
  });
});

describe("관리자 · 경로", () => {
  it("같은 두 사람 걸기 3판 넘게 → pairs", async () => {
    const a = await account(10_000);
    const b = await account(10_000);
    for (let i = 0; i < 3; i++) {
      const s = startBody([a], [b], 100);
      await arenaStart(s, T0);
      await arenaResult(resultBody(s, i === 2 ? 1 : 0), T0 + i);
    }
    const r = await arenaAdmin(T0 + 10);
    const p = r.pairs.find((x) => [x.a.id, x.b.id].includes(a) && [x.a.id, x.b.id].includes(b));
    expect(p).toMatchObject({ matches: 3, staked: 300 });
    expect(p!.aWins).toBe(p!.a.id === a ? 2 : 1);
    expect(r.recent.length).toBeGreaterThan(0);
    expect(r.recent[0]).toHaveProperty("red");
  });

  it("내부 경로: 서명이 틀리면 404, 맞으면 시작·끝", async () => {
    const a = await account(0);
    const b = await account(0);
    const s = startBody([a], [b]);
    const post = (body: string, sig: string) => internalRoute.POST(new NextRequest("http://localhost/api/internal/arena", { method: "POST", headers: { [INTERNAL_SIG_HEADER]: sig }, body }));
    const exp = Math.floor(Date.now() / 1000) + 60;
    const st = await signInternal(SECRET, { op: "arenaStart", exp, ...s });
    expect((await post(st.body, "bad")).status).toBe(404);
    expect((await post(st.body, (await signInternal("other-secret", { op: "arenaStart", exp, ...s })).sig)).status).toBe(404);
    const ok = await post(st.body, st.sig);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    const rs = await signInternal(SECRET, { op: "arenaResult", exp, ...resultBody(s, 1) });
    const res = await post(rs.body, rs.sig);
    expect(await res.json()).toMatchObject({ ok: true, pay: { [b]: { p: ARENA_WIN_P }, [a]: { p: ARENA_LOSE_P } } });
    // 다른 op(접속 기록)로 서명해도 이 경로는 404
    const other = await signInternal(SECRET, { op: "connLog", exp, rows: [] } as never);
    expect((await post(other.body, other.sig)).status).toBe(404);
  });

  it("내 기록 경로: 쿠키 없으면 401", async () => {
    const r = await meRoute.GET(new NextRequest("http://localhost/api/arena/me"));
    expect(r.status).toBe(401);
  });
});
