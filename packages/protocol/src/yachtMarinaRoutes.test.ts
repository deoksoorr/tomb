import { describe, expect, it } from "vitest";
import { SEA_DECKS } from "./sea";
import { MARINA_BERTH_COUNT, MARINA_BERTHS } from "./seaMarina";
import { YACHT_DECK_DESIGNS, yachtDock, type YachtGeom } from "./yachtDeck";
import {
  YACHT_DEPART_T,
  YACHT_RETURN_T,
  yachtCoastStart,
  yachtDepartPose,
  yachtDockPose,
  yachtHullRect,
  yachtNoGoAt,
  yachtQuickDepartDur,
  yachtQuickDepartPose,
  yachtQuickReturnDur,
  yachtQuickReturnPose,
  yachtReturnPose,
  type YachtPose,
} from "./yachtSail";

// 12/10 운영자 「마리나 6대까지만」: 6칸 모두 — 다른 5칸이 가장 큰 배로 꽉 찬 상태에서 — 출항·귀항(빠른 판·연출 판) 물길이
// 다른 배 선체·부잔교·바위·부표·금지 구역(마리나 안 빼고)에 닿지 않는다. 배는 디자인 5 × 단계 3 = 15척 모두.
type Rect = { x: number; y: number; w: number; h: number };
const hit = (a: Rect, b: Rect, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
const ALL = YACHT_DECK_DESIGNS.flatMap((d) => [1, 2, 3].map((t) => ({ d, t })));
const PAD = 2;

/** n번 칸에 서 있을 수 있는 모든 배의 선체 상자 (15척) */
const dockedHulls = (n: number): Rect[] =>
  ALL.map(({ d, t }) => {
    const k = yachtDock(n, d, t)!;
    return yachtHullRect(k.g, yachtDockPose(k));
  });
/** 연안 시작 자리에 선 배 선체 (15척) */
const startHulls = (n: number): Rect[] => ALL.map(({ d, t }) => yachtHullRect(yachtDock(n, d, t)!.g, yachtCoastStart(n)));

/** 한 배의 한 물길에서 문제 (처음 하나) */
function trouble(n: number, g: YachtGeom, poses: YachtPose[], others: Rect[], label: string): string | null {
  for (const p of poses) {
    const r = yachtHullRect(g, p);
    const z = yachtNoGoAt(g, p);
    if (z && z !== "marina") return `${label} ${z} @${Math.round(p.x)},${Math.round(p.y)}`;
    if (SEA_DECKS.some((d) => hit(r, d))) return `${label} 부잔교 @${Math.round(p.x)},${Math.round(p.y)}`;
    if (others.some((o) => hit(r, o, PAD))) return `${label} 다른 배 @${Math.round(p.x)},${Math.round(p.y)}`;
  }
  return null;
}
const samples = (t0: number, t1: number, f: (t: number) => YachtPose, step = 1 / 90): YachtPose[] => {
  const out: YachtPose[] = [];
  for (let t = t0; t < t1; t += step) out.push(f(t));
  return out;
};

describe("마리나 6칸 출항·귀항 물길 (꽉 찬 마리나)", () => {
  it("칸 6 · 정박한 배끼리·부잔교와 안 닿음", () => {
    expect(MARINA_BERTH_COUNT).toBe(6);
    expect(MARINA_BERTHS.map((b) => b.n)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const b of MARINA_BERTHS)
      for (const r of dockedHulls(b.n)) {
        expect(SEA_DECKS.some((d) => hit(r, d)), `${b.n}번 칸 부잔교`).toBe(false);
        for (const o of MARINA_BERTHS) if (o.n !== b.n) expect(dockedHulls(o.n).some((q) => hit(r, q, PAD)), `${b.n}↔${o.n}`).toBe(false);
      }
  });

  it("연안 시작 자리 6곳은 서로 안 겹치고 고정물·금지 구역 밖", () => {
    for (const b of MARINA_BERTHS) {
      for (const { d, t } of ALL) expect(yachtNoGoAt(yachtDock(b.n, d, t)!.g, yachtCoastStart(b.n)), `${b.n}번 ${d}${t}`).toBeNull();
      for (const o of MARINA_BERTHS) if (o.n !== b.n) expect(startHulls(b.n).some((r) => startHulls(o.n).some((q) => hit(r, q, PAD))), `시작 ${b.n}↔${o.n}`).toBe(false);
    }
  });

  // 12/12 둥근 양식장이 남쪽으로 커져 2·3번 시작 자리는 양식장 아래 물길(위 양식장 · 아래 큰 배 길) — 옆으로만 넓다 (3번 동쪽은 바위라 서쪽만)
  it("12/10 1~3번 시작 자리는 넓은 물 — 1번은 사방, 2번은 양옆, 3번은 서쪽으로 배 높이만큼 몰 수 있다 · 빠른 출항·귀항 1.2초 안쪽", () => {
    const bad: string[] = [];
    for (const n of [1, 2, 3])
      for (const { d, t } of ALL) {
        const k = yachtDock(n, d, t)!;
        const s = yachtCoastStart(n);
        const H = k.g.hb.h;
        const dirs = n === 1 ? [[0, 0], [H, 0], [-H, 0], [0, H], [0, -H]] : n === 2 ? [[0, 0], [H, 0], [-H, 0]] : [[0, 0], [-H, 0]];
        for (const [dx, dy] of dirs) for (const f of [1, -1] as const) if (yachtNoGoAt(k.g, { x: s.x + dx, y: s.y + dy, f })) bad.push(`${n}번 ${d}${t} ${dx},${dy}`);
        const home = yachtDockPose(k);
        expect(yachtQuickDepartDur(home, n)).toBeLessThanOrEqual(1.2);
        expect(yachtQuickReturnDur({ x: 1700, y: 1000, f: 1 }, home, n)).toBeLessThanOrEqual(1.2);
      }
    expect(bad).toEqual([]);
  });

  it("6칸 × 15척: 빠른 출항·귀항 · 연출 출항(물보라 전)·귀항(물보라 뒤) 모두 겹침 0", () => {
    const bad: string[] = [];
    for (const b of MARINA_BERTHS) {
      const others = MARINA_BERTHS.filter((o) => o.n !== b.n).flatMap((o) => dockedHulls(o.n));
      // 빠른 출항 물길은 다른 칸의 연안 시작 자리(먼저 나간 배가 아직 서 있을 수 있다)도 지나지 않는다
      // 12/12 3번 물길만 2번 시작 자리를 지난다 (양식장 아래 물길 한 줄 — yachtSail YACHT_COAST_STARTS)
      const starts = MARINA_BERTHS.filter((o) => o.n !== b.n && !(b.n === 3 && o.n === 2)).flatMap((o) => startHulls(o.n));
      for (const { d, t } of ALL) {
        const k = yachtDock(b.n, d, t)!;
        const home = yachtDockPose(k);
        const from = yachtCoastStart(b.n);
        const tag = `${b.n}번 ${d}${t}`;
        const cases: [string, YachtPose[], Rect[]][] = [
          // 12/10 1초 안쪽으로 빨라져 촘촘히 (한 걸음 2~7px)
          ["빠른 출항", samples(0, yachtQuickDepartDur(home, b.n) + 0.05, (s) => yachtQuickDepartPose(home, b.n, s), 1 / 300), [...others, ...starts]],
          ["빠른 귀항", samples(0, yachtQuickReturnDur(from, home, b.n) + 0.05, (s) => yachtQuickReturnPose(from, home, b.n, s), 1 / 300), [...others, ...starts]],
        ];
        for (const short of [false, true]) {
          const D = short ? YACHT_DEPART_T.short : YACHT_DEPART_T.full;
          const R = short ? YACHT_RETURN_T.short : YACHT_RETURN_T.full;
          cases.push([`${short ? "짧은" : "전체"} 출항`, samples(0, D.cover, (s) => yachtDepartPose(home, b.n, short, s)), others]);
          cases.push([`${short ? "짧은" : "전체"} 귀항`, samples(R.cover, R.end, (s) => yachtReturnPose(from, home, b.n, short, s)), others]);
        }
        for (const [label, poses, rs] of cases) {
          const e = trouble(b.n, k.g, poses, rs, `${tag} ${label}`);
          if (e) bad.push(e);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
