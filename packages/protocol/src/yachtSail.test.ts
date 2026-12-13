import { describe, expect, it } from "vitest";
import { MARINA_BERTHS } from "./seaMarina";
import { YACHT_DECK_DESIGNS, yachtDock, yachtGeom, yachtToArt, yachtToWorld } from "./yachtDeck";
import { yachtFlipY } from "./yachtView";
import {
  YACHT_DEPART_T,
  YACHT_HOP_T,
  YACHT_RETURN_T,
  decodeYachtRel,
  encodeYachtRel,
  isYachtRel,
  stepYacht,
  yachtAcceptPose,
  yachtCoastStart,
  yachtDepartDist,
  yachtDepartPose,
  yachtDockAt,
  yachtDockPose,
  yachtFarmDetour,
  yachtHopPose,
  yachtNoGoAt,
  yachtQuickReturnRoute,
  yachtPhaseEnd,
  yachtReturnPose,
  type YachtMotion,
} from "./yachtSail";

// 12/10 요트 2차 운전 핵심 (순수 함수): 배 자리 ↔ 자리표 · 금지 구역 · 운전 한 걸음 · 출항·귀항 길 · 배 기준 좌표

const g3 = yachtGeom("modern", 3)!;

describe("12/10 배 자리 ↔ 자리표", () => {
  it("정박 자리 → 배 자리 → 자리표가 처음과 같다 (뒤집힌 서쪽 칸도)", () => {
    for (const b of MARINA_BERTHS) {
      const d = yachtDock(b.n, "catamaran", 2)!;
      const back = yachtDockAt(d, yachtDockPose(d));
      expect(back.ox).toBeCloseTo(d.ox, 6);
      expect(back.oy).toBeCloseTo(d.oy, 6);
      expect(back.flip).toBe(d.flip);
    }
  });
  it("뱃머리를 돌리면 같은 그림 좌표가 배를 실제로 180° 돌린 자리 (선체 가운데 기준 — 좌우도, 갑판 앞뒤도 반대)", () => {
    const base = yachtDock(4, "modern", 3)!;
    const e = yachtDockAt(base, { x: 1200, y: 1200, f: 1 });
    const w = yachtDockAt(base, { x: 1200, y: 1200, f: -1 });
    const g = base.g;
    // 갑판 가운데 줄보다 북쪽(먼 뱃전) 자리 → 돌리면 남쪽(가까운 뱃전)
    const a = yachtToWorld(e, 40, 80);
    const b = yachtToWorld(w, 40, 80);
    expect(b.y).toBe(e.oy + yachtFlipY(g, 40, 80));
    expect(b.y).toBeGreaterThan(a.y);
    expect(a.x - 1200).toBeCloseTo(-(b.x - 1200), 0);
    expect(yachtToArt(w, b.x, b.y)).toEqual({ x: 40, y: 80 });
  });
  it("배 기준 좌표는 YACHT_REL_BASE 위에서 오가고 월드 좌표와 섞이지 않는다", () => {
    expect(decodeYachtRel(encodeYachtRel(37))).toBe(37);
    expect(decodeYachtRel(encodeYachtRel(-5))).toBe(-5);
    expect(decodeYachtRel(1760)).toBeNull();
    expect(isYachtRel(encodeYachtRel(0), encodeYachtRel(0))).toBe(true);
    expect(encodeYachtRel(250)).toBeLessThan(0xffff);
  });
});

describe("12/10 연안 금지 구역", () => {
  it("연안 시작 자리는 칸마다 다르고 모든 디자인·단계에서 금지 구역 밖", () => {
    const seen = new Set<string>();
    for (const b of MARINA_BERTHS) {
      const p = yachtCoastStart(b.n);
      seen.add(`${p.x},${p.y}`);
      for (const d of YACHT_DECK_DESIGNS) for (const t of [1, 2, 3] as const) expect(yachtNoGoAt(yachtGeom(d, t)!, p)).toBeNull();
    }
    expect(seen.size).toBe(MARINA_BERTHS.length);
  });
  it("얕은 물(간조 물가 + 10)·마리나(칸을 모르는 판정)·양식장·지나가는 배 길·맵 끝", () => {
    // 12/11 운영자 「금지 구역이 너무 많다」: 예전 수영 구역(y 780 위 전부)은 없고 선체가 모래에 올라타지 않는 선까지
    expect(yachtNoGoAt(g3, { x: 1150, y: 680, f: 1 })).toBe("shore");
    expect(yachtNoGoAt(g3, { x: 1150, y: 800, f: 1 })).toBeNull();
    expect(yachtNoGoAt(g3, { x: 600, y: 1100, f: 1 })).toBe("marina");
    expect(yachtNoGoAt(g3, { x: 1550, y: 980, f: 1 })).toBe("farm");
    // 12/13 맵을 아래로 160px — 큰 배 길도 (1500 → 1660)
    expect(yachtNoGoAt(g3, { x: 1100, y: 1660, f: 1 })).toBe("lane");
    expect(yachtNoGoAt(g3, { x: 1100, y: 1500, f: 1 })).toBeNull();
    expect(yachtNoGoAt(g3, { x: 60, y: 1400, f: 1 })).toBe("edge");
    expect(yachtNoGoAt(g3, { x: 1150, y: 1330, f: 1 })).toBeNull();
  });
  it("운전 한 걸음: 금지 구역 쪽으로는 막히고(blocked) 옆으로 미끄러진다", () => {
    const m: YachtMotion = { x: 1100, y: 920, vx: 0, vy: 0, f: 1 };
    let blocked = false;
    for (let i = 0; i < 200; i++) blocked = stepYacht(m, { ax: 0.3, ay: -1, run: true }, 50, 3, g3).blocked || blocked;
    expect(blocked).toBe(true);
    expect(yachtNoGoAt(g3, m)).toBeNull();
    expect(m.x).toBeGreaterThan(1100);
  });
  it("뱃머리는 반대쪽으로 몰면 돌아선다", () => {
    const m: YachtMotion = { x: 1250, y: 1250, vx: 0, vy: 0, f: 1 };
    for (let i = 0; i < 40; i++) stepYacht(m, { ax: -1, ay: 0, run: false }, 50, 1, g3);
    expect(m.f).toBe(-1);
    expect(m.x).toBeLessThan(1250);
  });
  it("서버 받기: 너무 멀면 줄여서 · 금지 구역이면 null", () => {
    const from = { x: 1100, y: 1200, f: 1 as const };
    const p = yachtAcceptPose(g3, from, { x: 1500, y: 1200, f: 1 }, 100)!;
    expect(p.x - from.x).toBeLessThan(30);
    expect(yachtAcceptPose(g3, { x: 1100, y: 880, f: 1 }, { x: 1100, y: 700, f: 1 }, 1_000)).toBeNull();
  });
});

describe("12/10 출항·귀항 길", () => {
  it("출항: move 전엔 칸에 그대로, 뒤로는 칸에서 멀어지고 cover부터는 연안 시작 자리", () => {
    for (const b of [1, 2, 3, 4, 5, 6]) {
      const home = yachtDockPose(yachtDock(b, "modern", 3)!);
      for (const short of [false, true]) {
        const T = short ? YACHT_DEPART_T.short : YACHT_DEPART_T.full;
        expect(yachtDepartPose(home, b, short, T.move - 0.05)).toEqual(home);
        const mid = yachtDepartPose(home, b, short, T.cover - 0.05);
        expect(Math.hypot(mid.x - home.x, mid.y - home.y)).toBeGreaterThan(150);
        expect(yachtDepartPose(home, b, short, T.cover)).toEqual(yachtCoastStart(b));
      }
    }
    expect(yachtDepartDist(false, 9)).toBeGreaterThan(yachtDepartDist(false, 7));
  });
  it("귀항: dock 때 칸 자리에 닿는다 · 단계 끝 시각", () => {
    const home = yachtDockPose(yachtDock(4, "modern", 1)!);
    const from = { x: 1200, y: 1200, f: -1 as const };
    expect(yachtReturnPose(from, home, 4, false, YACHT_RETURN_T.full.dock)).toEqual(home);
    expect(yachtReturnPose(from, home, 4, true, 0.2).x).toBeLessThan(from.x);
    expect(yachtPhaseEnd({ ph: "return", t0: 1000, s: true })).toBe(1000 + YACHT_RETURN_T.short.end * 1000);
    expect(yachtPhaseEnd({ ph: "sail", t0: 1000 })).toBeNull();
  });
});

// 12/11 운영자 「먼바다로 갈 때나 귀항할 때 딜레이를 없애 줘, 바로바로 애니메이션으로」
describe("12/11 출항·바다 옮기기·귀항은 누르는 즉시 움직인다", () => {
  it("칸 출항: 0.1초 안에 보이게 움직이고(반 픽셀 넘게), 물보라가 덮일 때까지 가는 거리는 예전(첫 번 7.4초·짧은 판 2.75초)과 같다", () => {
    for (const short of [false, true]) {
      expect(yachtDepartDist(short, 0.1)).toBeGreaterThan(0.5);
      expect(YACHT_DEPART_T[short ? "short" : "full"].move).toBe(0);
    }
    // 예전 거리: 첫 번 약 415px · 짧은 판 약 218px (양식장·마리나 시험이 이 거리로 맞춰져 있다)
    expect(yachtDepartDist(false, YACHT_DEPART_T.full.cover)).toBeCloseTo(415, -1);
    expect(yachtDepartDist(true, YACHT_DEPART_T.short.cover)).toBeCloseTo(218, -1);
    expect(YACHT_DEPART_T.full.end).toBeLessThan(7);
    expect(YACHT_DEPART_T.short.end).toBeLessThan(3.5);
  });
  it("바다에서 바로 다른 바다로(fr): 짧은 표로 바로 치고 나가고, 서버 단계 끝도 그 표", () => {
    const from = { x: 1080, y: 1100, f: 1 as const };
    expect(yachtHopPose(from, 4, true, 0.1, true).x - from.x).toBeGreaterThan(1);
    expect(yachtHopPose(from, 4, false, YACHT_HOP_T.full.cover - 0.01, true).x - from.x).toBeLessThan(80);
    expect(yachtPhaseEnd({ ph: "depart", t0: 1000, s: true, fr: true })).toBe(1000 + YACHT_HOP_T.short.end * 1000);
    expect(yachtPhaseEnd({ ph: "depart", t0: 1000, fr: true })).toBe(1000 + YACHT_HOP_T.full.end * 1000);
    expect(yachtPhaseEnd({ ph: "depart", t0: 1000, s: true })).toBe(1000 + YACHT_DEPART_T.short.end * 1000);
    expect(YACHT_HOP_T.short.cover).toBeLessThan(1);
  });
  it("귀항: 물보라가 1초 안에 다 덮인다", () => {
    expect(YACHT_RETURN_T.full.cover).toBeLessThan(1);
    expect(YACHT_RETURN_T.short.cover).toBeLessThan(1);
  });
});

// 12/10 운영자 「보트 타고 양식장 뚫어 버리는데?」 → 저절로 미끄러지는 길(빠른 귀항 · 먼바다로 넘어가기)도 양식장을 지나지 않는다
describe("12/10 요트 저절로 가는 길은 양식장을 비켜 간다", () => {
  it("연안 어디서 귀항을 눌러도 연안 시작 자리까지 가는 길에 양식장 둘레에 닿지 않는다 (모든 배·모든 칸)", () => {
    const home = { x: 500, y: 900, f: 1 as const };
    const bad: string[] = [];
    let checked = 0;
    for (const d of YACHT_DECK_DESIGNS)
      for (const t of [1, 2, 3] as const) {
        const g = yachtGeom(d, t);
        if (!g) continue;
        for (let x = 1000; x <= 1760; x += 40)
          for (let y = 780; y <= 1430; y += 40)
            for (const f of [1, -1] as const) {
              const from = { x, y, f };
              if (yachtNoGoAt(g, from) !== null) continue;
              for (let b = 1; b <= 6; b++) {
                const end = yachtCoastStart(b);
                const r = yachtQuickReturnRoute(from, home, b);
                const idx = r.findIndex((p, i) => i > 0 && p.x === end.x && p.y === end.y);
                checked++;
                for (let i = 1; i <= idx; i++)
                  for (let k = 0; k <= 1; k += 0.05) {
                    const a = r[i - 1];
                    const c = r[i];
                    if (yachtNoGoAt(g, { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, f: c.f }) === "farm") bad.push(`${d}${t} ${x},${y} b${b}`);
                  }
                if (idx < 1) bad.push(`${d}${t} ${x},${y} b${b} no end`);
              }
              for (let s = 0; s <= 6; s += 0.25) if (yachtNoGoAt(g, yachtHopPose(from, 1, false, s, true)) === "farm") bad.push(`${d}${t} hop ${x},${y}`);
            }
      }
    expect(checked).toBeGreaterThan(1000);
    expect(bad.slice(0, 5)).toEqual([]);
  }, 60_000);
  it("양식장과 상관없는 길은 그대로 (돌아가는 점을 넣지 않는다)", () => {
    const home = { x: 500, y: 900, f: 1 as const };
    const from = { x: 1150, y: 1300, f: 1 as const };
    expect(yachtFarmDetour(from, yachtCoastStart(1))).toEqual([]);
    expect(yachtQuickReturnRoute(from, home, 1)[1]).toEqual(yachtCoastStart(1));
    expect(yachtQuickReturnRoute(from, home, 4)[1]).toEqual(yachtCoastStart(4));
  });
});
