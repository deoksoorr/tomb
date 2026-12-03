import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { ARENA_LOSE_P, ARENA_REWARD_DAILY, ARENA_SAME_OPP_DAILY, ARENA_WIN_P, arenaStakePayout, type ArenaResultBody, type ArenaStartBody, type ArenaTeam } from "@tomb/protocol";
import { env } from "../env";
import { weekEndMs, weekStartMs } from "../gameDay";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { getTitleStats } from "../store/titleStats";
import { ARENA_ESCROW_REFUND_MS } from "./rules";
import { arenaAdmin, arenaMe, arenaRank, arenaResult, arenaStart, settleArenaWeek, sweepArenaEscrows } from "./service";
import { getArenaStore, RedisArena } from "./store";

// 12/3 눈싸움 배틀존 Lua 계약: 실제 Redis(일회용 DB)에서만 (메모리 쪽은 arena.test.ts — 같은 기대값)
const conn = env.redis();

describe.skipIf(!conn)("눈싸움 저장소 (실제 Redis)", () => {
  const T0 = Date.now();
  const accounts = getAccounts();
  async function account(points: number, createdAt = T0 - 4 * 86_400_000): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: `눈${id.slice(0, 6)}`, color: "#9fc5a8", body: "hood" }, createdAt);
    if (points) await accounts.adjustPoints(id, points);
    return id;
  }
  const pts = async (id: string, now = T0) => (await accounts.get(id, kstDay(now), now)).points;
  let seq = 0;
  const mid = () => `r${T0.toString(36)}-${++seq}`;
  const sb = (red: string[], blue: string[], stake = 0): ArenaStartBody => ({
    id: mid(),
    mode: red.length === 1 ? "1v1" : "2v2",
    ch: 1,
    stake,
    teams: [red, blue],
    names: [red.map(() => "빨|강\"이"), blue.map(() => "파랑")],
  });
  const rb = (s: ArenaStartBody, win: ArenaTeam | -1, why: ArenaResultBody["why"] = win === -1 ? "draw" : "win", at = T0): ArenaResultBody => ({
    ...s,
    win,
    sc: win === 0 ? [2, 0] : win === 1 ? [0, 2] : [1, 1],
    why,
    rounds: [{ w: win, why: "ko", ms: 30_000, hits: [5, 3] }],
    at,
    end: at + 60_000,
  });

  it("저장소는 Redis · 걸기 없는 판 30/10 · 다시 와도 같은 답", async () => {
    expect(getArenaStore()).toBeInstanceOf(RedisArena);
    const a = await account(0);
    const b = await account(0);
    const s = sb([a], [b]);
    expect(await arenaStart(s, T0)).toEqual({ ok: true });
    const r1 = await arenaResult(rb(s, 0), T0);
    expect(r1.pay[a]).toEqual({ p: ARENA_WIN_P, s: 0, wins: 1 });
    expect(r1.pay[b]).toEqual({ p: ARENA_LOSE_P, s: 0, wins: 0 });
    expect(await arenaResult(rb(s, 0), T0 + 5)).toEqual(r1);
    expect(await pts(a)).toBe(ARENA_WIN_P);
    expect((await accounts.ledger(a))[0]).toMatchObject({ amount: ARENA_WIN_P, reason: "arena:눈싸움 승리" });
    const rec = await getArenaStore().match(s.id);
    expect(rec).toMatchObject({ id: s.id, names: [["빨|강\"이"], ["파랑"]], pay: r1.pay, esc: 0 });
    expect((await getArenaStore().history(b, 3))[0].id).toBe(s.id);
    expect(await arenaMe(a, T0)).toMatchObject({ wins: 1, today: { played: 1, rewarded: 1 }, week: { wins: 1 }, titleWins: 1 });
  });

  it("하루 5판 · 같은 상대 5판 · 센 승", async () => {
    const a = await account(0);
    const b = await account(0);
    for (let i = 0; i < ARENA_SAME_OPP_DAILY; i++) await arenaResult(rb(sb([a], [b]), 0), T0);
    expect((await arenaResult(rb(sb([a], [b]), 0), T0)).pay[a]).toEqual({ p: 0, s: 0, why: "day", wins: ARENA_SAME_OPP_DAILY + 1 });
    const me = await arenaMe(a, T0);
    expect(me.titleWins).toBe(ARENA_SAME_OPP_DAILY);
    expect(me.today).toEqual({ played: ARENA_SAME_OPP_DAILY + 1, rewarded: ARENA_REWARD_DAILY, left: 0 });
    expect((await getTitleStats().get(a)).arenaW).toBe(ARENA_SAME_OPP_DAILY);
    // 다음 날: 하루 한도는 새로, 같은 상대 셈도 새로
    const r = await arenaResult(rb(sb([a], [b]), 0), T0 + 86_400_000);
    expect(r.pay[a]).toMatchObject({ p: ARENA_WIN_P });
    // 2대2: 다다음 날 a·b가 4판 + 2대2 한 판(같은 상대 5판째까지 셈) → 다음 2대2에서 a의 승은 안 센다
    const d2 = T0 + 2 * 86_400_000;
    const [c, d] = [await account(0), await account(0)];
    for (let i = 0; i < 4; i++) await arenaResult(rb(sb([a], [b]), 0), d2);
    const r2 = await arenaResult(rb(sb([a, c], [b, d]), 0), d2);
    expect(r2.pay[a]).toMatchObject({ p: ARENA_WIN_P });
    // 하루 보상 판 수와 같은 상대 판 수가 같아(5) 보상 쪽은 늘 day가 먼저 — 같은 상대 한도는 센 승에서 걸린다
    const r3 = await arenaResult(rb(sb([a, c], [b, d]), 0), d2);
    expect(r3.pay[a]).toMatchObject({ p: 0, why: "day" });
    expect(r3.pay[c]).toMatchObject({ p: ARENA_WIN_P });
    expect((await getTitleStats().get(a)).arenaW).toBe(11);
  });

  it("걸기: 막힘(나이·포인트)은 아무것도 안 빠짐 · 맡기기·상금·소각·한 번만 · 무승부 돌려받기", async () => {
    const day = kstDay(T0);
    const before = (await accounts.economy([day]))[0]?.fields ?? {};
    const young = await account(5000, T0 - 3600_000);
    const a = await account(1000);
    const b = await account(1000);
    expect(await arenaStart(sb([a], [young], 100), T0)).toEqual({ ok: false, why: "stakeAge", who: young });
    const poor = await account(10);
    expect(await arenaStart(sb([poor], [a], 100), T0)).toEqual({ ok: false, why: "stakePoints", who: poor });
    expect(await pts(a)).toBe(1000);
    const s = sb([a], [b], 500);
    expect(await arenaStart(s, T0)).toEqual({ ok: true });
    expect(await arenaStart(s, T0 + 1)).toEqual({ ok: true });
    expect(await pts(a)).toBe(500);
    const r = await arenaResult(rb(s, 1), T0);
    expect(r.pay[b]).toEqual({ p: ARENA_WIN_P, s: arenaStakePayout(500), wins: 1 });
    await arenaResult(rb(s, 1), T0);
    expect(await pts(b)).toBe(500 + 900 + ARENA_WIN_P);
    expect(await arenaStart(s, T0 + 2)).toEqual({ ok: false, why: "web" });
    const s2 = sb([a], [b], 200);
    await arenaStart(s2, T0);
    const r2 = await arenaResult(rb(s2, -1, "void"), T0);
    expect(r2.pay[a]).toEqual({ p: 0, s: 0, back: 200, why: "void" });
    const f = (await accounts.economy([day]))[0].fields;
    const diff = (k: string) => (f[k] ?? 0) - (before[k] ?? 0);
    expect(diff("spend:arenaStake")).toBe(1400);
    expect(diff("earn:arenaStake")).toBe(900);
    expect(diff("burn:arenaStake")).toBe(100);
    expect(diff("earn:arenaBack")).toBe(400);
    expect((await arenaMe(a, T0)).stake.usedToday).toBe(700);
    const adm = await arenaAdmin(T0 + 10);
    expect(Array.isArray(adm.pairs)).toBe(true);
  });

  it("30분 돌려주기 한 번만 · 늦게 온 결과·무효는 걸기를 안 옮긴다", async () => {
    const a = await account(1000);
    const b = await account(1000);
    const s = sb([a], [b], 300);
    await arenaStart(s, T0);
    const later = T0 + ARENA_ESCROW_REFUND_MS + 1;
    expect(await sweepArenaEscrows(later, true)).toBeGreaterThanOrEqual(1);
    expect(await pts(a)).toBe(1000);
    await sweepArenaEscrows(later + 1, true);
    expect(await pts(a)).toBe(1000);
    const r = await arenaResult(rb(s, -1, "void"), later + 2);
    expect(r.pay[a]).toEqual({ p: 0, s: 0, why: "void" });
    expect((await getArenaStore().match(s.id))?.esc).toBe(1);
    expect(await pts(b)).toBe(1000);
  });

  it("주간 정리 (한 번만 지급)", async () => {
    const W = "20270111";
    const at = weekStartMs(W) + 3_600_000;
    const [a, b] = [await account(0), await account(0)];
    for (let i = 0; i < 2; i++) await arenaResult(rb(sb([a], [b]), 0), at + i);
    expect((await arenaRank(a, at + 10)).me).toEqual({ rank: 1, wins: 2 });
    const after = weekEndMs(W) + 1000;
    const p0 = await pts(a, after);
    const rec = await settleArenaWeek(W, after);
    expect(rec?.ranks[0]).toMatchObject({ accountId: a, rank: 1, wins: 2, points: 1500 });
    await settleArenaWeek(W, after + 1);
    expect(await pts(a, after)).toBe(p0 + 1500);
  });
});
