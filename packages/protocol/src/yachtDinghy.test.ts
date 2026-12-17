import { describe, expect, it } from "vitest";
import { DINGHY_DESIGNS, isDinghyBoat } from "./dinghy";
import { OPEN_SEA_START_N, openSeaOk, openSeaStart } from "./openSea";
import { SEA_DECKS, onSeaDeck } from "./sea";
import { DINGHY_BERTHS, DINGHY_PIER, MARINA_BERTHS, isDinghyBeachBerth, isDinghyBerth } from "./seaMarina";
import { DINGHY_E_R, YACHT_DECK_DESIGNS, YACHT_HELM_SEAT, yachtBoardPoint, yachtDock, yachtHelmSpot, yachtFishR, yachtGeom, yachtHelmR, yachtHelmStand, yachtRiders, yachtSeatR, yachtTrapArtPoint, yachtTrapR } from "./yachtDeck";
import {
  YACHT_DEPART_T,
  YACHT_RETURN_T,
  YACHT_SHORE_Y,
  yachtApproachPose,
  yachtDepartPose,
  yachtDockPose,
  yachtHullRect,
  yachtObstacleAt,
  yachtReturnPose,
  yachtSailSpeed,
  type YachtPose,
} from "./yachtSail";

// 12/16 운영자 1인 쪽배: 쪽배 칸 8 (마리나 손가락 B 동쪽 넷째 줄 4 · 해변 계류장 4) — 정박 겹침 · 출항(먼바다 연출)·귀항 물길 · 먼바다 시작 자리 · E 반지름
type Rect = { x: number; y: number; w: number; h: number };
const hit = (a: Rect, b: Rect, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
const YACHTS = YACHT_DECK_DESIGNS.flatMap((d) => [1, 2, 3].map((t) => ({ d: d as string, t })));
const docked = (n: number, d: string, t = 1): Rect => {
  const k = yachtDock(n, d, t)!;
  return yachtHullRect(k.g, yachtDockPose(k));
};
/** 다른 칸에 서 있을 수 있는 배 (요트 칸 15척 · 쪽배 칸 3안) */
const othersOf = (n: number): Rect[] => [
  ...MARINA_BERTHS.flatMap((b) => YACHTS.map(({ d, t }) => docked(b.n, d, t))),
  ...DINGHY_BERTHS.filter((b) => b.n !== n).flatMap((b) => DINGHY_DESIGNS.map((d) => docked(b.n, d))),
];
const samples = (t0: number, t1: number, f: (t: number) => YachtPose, step = 1 / 60): YachtPose[] => {
  const out: YachtPose[] = [];
  for (let t = t0; t <= t1 + 1e-9; t += step) out.push(f(t));
  return out;
};

describe("12/16 쪽배 칸 8 (마리나 11~14 · 해변 계류장 15~18)", () => {
  it("칸 번호 · 갈래 · 1인 · 느린 노", () => {
    expect(DINGHY_BERTHS.map((b) => b.n)).toEqual([11, 12, 13, 14, 15, 16, 17, 18]);
    expect(DINGHY_BERTHS.filter((b) => isDinghyBeachBerth(b.n)).map((b) => b.n)).toEqual([15, 16, 17, 18]);
    for (const d of DINGHY_DESIGNS) {
      expect(yachtRiders(d, 1)).toBe(1);
      expect(yachtSailSpeed(1, yachtGeom(d, 1))).toBeLessThan(yachtSailSpeed(1, yachtGeom("modern", 1)));
      expect(isDinghyBoat({ b: 11, d })).toBe(true);
      expect(isDinghyBoat({ b: 4, d })).toBe(false);
    }
    expect(isDinghyBoat({ b: 15, d: "modern" })).toBe(false);
  });

  it("해변 계류장: 판·다리는 걷는 데크 · 칸 앞(타는 곳)은 판 위 · 쪽배는 썰물에도 물 위(연안 금지선 아래)", () => {
    expect(SEA_DECKS.some((r) => r.x === DINGHY_PIER.x0 && r.y === DINGHY_PIER.y0)).toBe(true);
    for (const b of DINGHY_BERTHS) {
      expect(onSeaDeck(b.front.x, b.front.y), `${b.n}번 칸 앞`).toBe(true);
      // 칸 앞끼리 30px 넘게 (E는 가까운 칸 앞 하나 — marinaBerthFrontNear)
      for (const o of DINGHY_BERTHS) if (o !== b) expect(Math.hypot(o.front.x - b.front.x, o.front.y - b.front.y)).toBeGreaterThan(30);
      for (const d of DINGHY_DESIGNS) expect(docked(b.n, d).y, `${b.n} ${d}`).toBeGreaterThanOrEqual(YACHT_SHORE_Y);
    }
  });

  it("정박: 쪽배 3안 × 8칸 — 데크·다른 칸 배(요트 15척·쪽배 3안)·바위·부표와 안 닿음", () => {
    const bad: string[] = [];
    for (const b of DINGHY_BERTHS)
      for (const d of DINGHY_DESIGNS) {
        const r = docked(b.n, d);
        if (SEA_DECKS.some((q) => hit(r, q))) bad.push(`${b.n} ${d} 데크`);
        if (othersOf(b.n).some((q) => hit(r, q, 2))) bad.push(`${b.n} ${d} 다른 배`);
        const ob = yachtObstacleAt(r);
        if (ob && ob !== "pier") bad.push(`${b.n} ${d} ${ob}`);
      }
    expect(bad).toEqual([]);
  });

  it("출항(먼바다 연출 — 물보라 전)·귀항(물보라 뒤) 물길: 데크·다른 칸 배·바위·부표에 안 닿음", () => {
    const bad: string[] = [];
    for (const b of DINGHY_BERTHS)
      for (const d of DINGHY_DESIGNS) {
        const k = yachtDock(b.n, d, 1)!;
        const home = yachtDockPose(k);
        const others = othersOf(b.n);
        for (const short of [false, true]) {
          const D = short ? YACHT_DEPART_T.short : YACHT_DEPART_T.full;
          const R = short ? YACHT_RETURN_T.short : YACHT_RETURN_T.full;
          const from = openSeaStart(b.n);
          const legs: [string, YachtPose[]][] = [
            ["출항", samples(0, D.cover, (s) => yachtDepartPose(home, b.n, short, s, true))],
            ["귀항", samples(R.cover, R.end, (s) => yachtReturnPose(from, home, b.n, short, s))],
          ];
          for (const [label, poses] of legs)
            for (const p of poses) {
              const r = yachtHullRect(k.g, p);
              const tag = `${b.n} ${d} ${short ? "짧은" : "전체"} ${label} @${Math.round(p.x)},${Math.round(p.y)}`;
              if (SEA_DECKS.some((q) => hit(r, q))) {
                bad.push(`${tag} 데크`);
                break;
              }
              if (others.some((q) => hit(r, q, 1))) {
                bad.push(`${tag} 다른 배`);
                break;
              }
              const ob = yachtObstacleAt(r);
              if (ob) {
                bad.push(`${tag} ${ob}`);
                break;
              }
            }
        }
        // 해변 계류장은 칸 바로 남쪽에서 북쪽으로 들어온다 (옆 칸 배를 지나지 않게)
        if (isDinghyBeachBerth(b.n)) expect(yachtApproachPose(home, b.n)).toMatchObject({ x: home.x, y: home.y + 50 });
      }
    expect(bad).toEqual([]);
  }, 60_000);

  it("먼바다 시작 자리: 칸 1~20 모두 섬·땅 밖 · 쪽배 칸 자리는 서로·요트 칸 자리와 200px 넘게 떨어짐", () => {
    expect(OPEN_SEA_START_N).toBe(20);
    const ns = [...MARINA_BERTHS.map((b) => b.n), 10, ...DINGHY_BERTHS.map((b) => b.n)];
    for (const n of ns) for (const d of [...DINGHY_DESIGNS, "trawler", "catamaran"]) expect(openSeaOk(yachtGeom(d, d === "trawler" || d === "catamaran" ? 3 : 1)!, openSeaStart(n)), `${n} ${d}`).toBe(true);
    for (const a of DINGHY_BERTHS)
      for (const n of ns)
        if (n !== a.n) {
          const p = openSeaStart(a.n);
          const q = openSeaStart(n);
          expect(Math.hypot(p.x - q.x, p.y - q.y), `${a.n}↔${n}`).toBeGreaterThan(200);
        }
  });

  it("12/17 자리는 가운데 하나: 오르는 곳 = 키 = 낚시 (갑판 낚시 자리 없음) · 탈 때 그 자리에 선다 · E는 DINGHY_E_R", () => {
    for (const d of DINGHY_DESIGNS) {
      const g = yachtGeom(d, 1)!;
      expect([yachtHelmR(g), yachtTrapR(g), yachtFishR(g)]).toEqual([DINGHY_E_R, DINGHY_E_R, DINGHY_E_R]);
      expect(g.seats).toEqual([]);
      const h = yachtHelmStand(g);
      const t = yachtTrapArtPoint(g);
      // 키 = 오르는 곳 (가운데 자리에 앉아 있으면 키·[내리기] 모두 닿는다)
      expect(Math.hypot(h.x - t.x, h.y - t.y)).toBeLessThanOrEqual(DINGHY_E_R);
      // 배 가운데
      expect(Math.abs(h.x - (g.hb.x + g.hb.w / 2)), d).toBeLessThanOrEqual(3);
      // 탈 때 서는 곳 = 키 자리 · 키 자리 낚시(YACHT_HELM_SEAT)
      for (const b of DINGHY_BERTHS) {
        const k = yachtDock(b.n, d, 1)!;
        const p = yachtBoardPoint(k);
        const sp = yachtHelmSpot(k);
        expect(Math.hypot(p.x - sp.x, p.y - sp.y), `${b.n} ${d}`).toBeLessThanOrEqual(1);
        expect(sp.id).toBe(`f_y${b.n}_${YACHT_HELM_SEAT}`);
      }
    }
    expect(yachtSeatR("f_y15_0")).toBe(DINGHY_E_R);
    expect(yachtSeatR("f_y4_0")).toBeGreaterThan(DINGHY_E_R);
    expect(isDinghyBerth(15)).toBe(true);
  });
});

describe("12/17 쪽배 연안 항해 (요트와 같은 흐름)", () => {
  it("칸마다 연안 출항 길이 막히지 않고, 연안 시작 자리·칸 옆 바다에서 귀항 자동 항해 길이 칸에 닿는다", async () => {
    const { yachtCoastStart, yachtNoGoAt, yachtDockPose, yachtQuickRoute } = await import("./yachtSail");
    const { yachtHomePlan } = await import("./yachtHome");
    for (const b of DINGHY_BERTHS)
      for (const d of DINGHY_DESIGNS) {
        const g = yachtGeom(d, 1)!;
        const home = yachtDockPose(yachtDock(b.n, d, 1)!);
        expect(yachtNoGoAt(g, home, b.n), `${b.n} ${d} 칸`).toBeNull();
        const r = yachtQuickRoute(home, b.n);
        expect(r.at(-1)).toEqual(yachtCoastStart(b.n));
        for (let i = 1; i < r.length; i++)
          for (let u = 0; u <= 1; u += 0.05) {
            const p = { x: r[i - 1].x + (r[i].x - r[i - 1].x) * u, y: r[i - 1].y + (r[i].y - r[i - 1].y) * u, f: r[i].f };
            expect(yachtNoGoAt(g, p, b.n), `${b.n} ${d} 출항 길 ${JSON.stringify(p)}`).toBeNull();
          }
        const froms = [yachtCoastStart(b.n), ...(isDinghyBeachBerth(b.n) ? [{ x: home.x + 30, y: home.y + 120, f: -1 as const }] : [])];
        for (const from of froms) {
          const legs = yachtHomePlan(g, from, home, b.n, 1);
          expect(legs, `${b.n} ${d} 귀항`).not.toBeNull();
          const end = legs!.at(-1)!;
          expect([end.bx, end.by]).toEqual([home.x, home.y]);
          // 노 젓는 빠르기 (DINGHY_SAIL_SPEED 45) 기준 — 요트 1단계(60)보다 느리다
          for (const l of legs!) expect(l.vmax).toBeLessThanOrEqual(45 + 1e-6);
        }
      }
  });
});
