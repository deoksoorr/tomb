import { describe, expect, it } from "vitest";
import { MARINA_AREA, MARINA_BERTHS } from "./seaMarina";
import { YACHT_DECK_DESIGNS, yachtDock, type YachtDeckTier } from "./yachtDeck";
import { yachtHomePlan, yachtInMarina, yachtNavDuration, yachtNavStep, type YachtNavRun } from "./yachtHome";
import { yachtQuickRoute, yachtOpenBerth, yachtAtBerth, yachtLeftBerth, stepYacht, yachtAcceptPose, yachtCoastBoxNoGo, yachtCoastOk, yachtCoastOkFor, yachtDockPose, yachtHopPose, yachtHullRect, yachtNoGoAt, YACHT_HOP_T, type YachtMotion, type YachtPose } from "./yachtSail";

// 12/10 운영자 「부둣가에서 연안 출항할 때도 그냥 이동 바로 시작하는 거지, 빨리감기해서 내보내지 마」:
// [연안 출항]은 칸 자리에서 바로 선장이 몬다 — 6칸 모두 직접 몰고 나갈 열린 쪽이 있고(1~3번 아래 · 4~6번 동쪽),
// 12/13 9칸: 3번은 한 줄 내려가 서쪽 빈 물길 → 남쪽, 7·8번은 곧게 서쪽 빈 물길 → 남쪽, 9번은 동쪽 (닫힌 9번 칸도 자리·길은 본다)
// 부잔교·말뚝·옆 칸(배)·마리나 몸통 위쪽 물에는 겹치지 않는다. 마리나 안에서 [귀항]하면 마리나 안 물로 칸까지.
type Rect = { x: number; y: number; w: number; h: number };
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const ALL = YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => ({ d, t })));
const AREA: Rect = { x: MARINA_AREA.x0, y: MARINA_AREA.y0, w: MARINA_AREA.x1 - MARINA_AREA.x0 + 1, h: MARINA_AREA.y1 - MARINA_AREA.y0 + 1 };

/**
 * 칸 n에서 몰고 나가기: 4~6·9번은 동쪽, 나머지는 마리나 물길(빠른 출항 길 yachtQuickRoute의 마리나 아래 물길까지 꺾이는 점)을 방향키로 따라간 뒤 동쪽
 * (1·2번 — 뱃머리 쪽 조금 → 남쪽 · 12/13 3번 — 한 줄 아래 → 서쪽 빈 물길 → 남쪽 · 7·8번 — 서쪽 빈 물길 → 남쪽). 마리나 밖으로 다 나오면 걸린 시간(초), 못 나오면 null
 * 12/13 예전엔 1~3번을 「아래 + 뱃머리 쪽 조금」 비스듬히 몰았는데 7·8번 칸 배가 생겨 2번이 비스듬히 가면 7번 배에 닿는다 (곧게 남쪽으로 몰면 빈 물)
 */
function driveOut(n: number, d: (typeof ALL)[number]["d"], t: YachtDeckTier, check: (p: YachtPose) => void): number | null {
  const k = yachtDock(n, d, t)!;
  const home = yachtDockPose(k);
  const m: YachtMotion = { x: home.x, y: home.y, vx: 0, vy: 0, f: home.f };
  const open = yachtOpenBerth(n);
  let way = open ? null : yachtQuickRoute(home, n).slice(1, -2);
  let wi = 0;
  for (let i = 0; i < 2000; i++) {
    while (way && wi < way.length - 1 && Math.hypot(way[wi].x - m.x, way[wi].y - m.y) < 6) wi++;
    // 마리나 아래 물길로 내려가는 마지막 구간: 마리나 아래 끝을 넉넉히 지나면(또는 더 못 내려가면) 동쪽으로
    if (way && wi === way.length - 1 && (m.y > MARINA_AREA.y1 + 60 || (i > 20 && m.vy === 0 && m.vx === 0))) way = null;
    const w = way ? way[wi] : null;
    const input = w ? { ax: Math.abs(w.x - m.x) > 3 ? Math.sign(w.x - m.x) : 0, ay: Math.abs(w.y - m.y) > 3 ? Math.sign(w.y - m.y) : 0, run: false } : { ax: 1, ay: open ? 0 : 0.3, run: false };
    stepYacht(m, input, 50, t, k.g, (p: YachtPose) => yachtCoastOkFor(n)(k.g, p));
    const p: YachtPose = m.o ? { x: m.x, y: m.y, f: m.f, o: m.o } : { x: m.x, y: m.y, f: m.f };
    check(p);
    if (!hit(yachtHullRect(k.g, p), AREA)) return ((i + 1) * 50) / 1000;
  }
  return null;
}

describe("칸에서 바로 몰고 나가기 (연안 출항)", () => {
  it("정박 자리는 내 칸 기준 연안 운전에서 막히지 않는다 (9칸 × 15척)", () => {
    for (const b of MARINA_BERTHS)
      for (const { d, t } of ALL) {
        const k = yachtDock(b.n, d, t)!;
        expect(yachtNoGoAt(k.g, yachtDockPose(k), b.n), `${b.n}번 ${d}${t}`).toBeNull();
        // 칸을 모르는 판정(예전 — 마리나 전체 금지)에선 그대로 막힌다
        expect(yachtCoastOk(k.g, yachtDockPose(k))).toBe(false);
      }
  });

  it("9칸 모두 직접 몰고 마리나 밖으로 나간다 — 부잔교·말뚝·다른 칸·다른 칸 배에 안 겹침 (보통 속도)", () => {
    const slow: string[] = [];
    for (const b of MARINA_BERTHS)
      for (const { d, t } of ALL) {
        // 다른 8칸에 가장 큰 배부터 아무 배나 서 있다 (칸 물 안이라 칸 상자로 막힌다) — 그 선체와도 겹치지 않는지
        const others = MARINA_BERTHS.filter((o) => o.n !== b.n).flatMap((o) => ALL.map((q) => yachtHullRect(yachtDock(o.n, q.d, q.t)!.g, yachtDockPose(yachtDock(o.n, q.d, q.t)!))));
        const g = yachtDock(b.n, d, t)!.g;
        const sec = driveOut(b.n, d, t, (p) => {
          expect(yachtNoGoAt(g, p, b.n), `${b.n}번 ${d}${t} @${p.x.toFixed(0)},${p.y.toFixed(0)}`).toBeNull();
          const r = yachtHullRect(g, p);
          expect(others.some((o) => hit(r, o)), `${b.n}번 ${d}${t} 옆 칸 배`).toBe(false);
        });
        expect(sec, `${b.n}번 ${d}${t} 못 나감`).not.toBeNull();
        // 12/13 3번은 한 줄 아래 → 서쪽 빈 물길로 돌아 나가 길다 (1단계 보통 속도 21.5초 — 전속 Shift면 훨씬 짧다)
        if (sec! > (b.n === 3 ? 24 : 20)) slow.push(`${b.n}번 ${d}${t} ${sec}s`);
      }
    expect(slow).toEqual([]);
  });

  it("부잔교로 몰면 막힌다 (겹치지 않음) — 12/11 빈 옆 칸 물은 막지 않는다 (서 있는 배는 화면이 선체로)", () => {
    // 2번 칸(손가락 A 동쪽, 뱃머리 동쪽): 서쪽(고물 쪽 손가락)으로 몰면 손가락에 막히고, 북쪽은 몸통, 동쪽 끝까지 가면 손가락 B(3번 칸 쪽 판·말뚝)에 막힌다
    for (const { d, t } of ALL) {
      const k = yachtDock(2, d, t)!;
      const home = yachtDockPose(k);
      const west: YachtMotion = { x: home.x, y: home.y, vx: 0, vy: 0, f: home.f };
      let blocked = false;
      for (let i = 0; i < 100; i++) blocked = stepYacht(west, { ax: -1, ay: 0, run: false }, 50, t, k.g, (p: YachtPose) => yachtCoastOkFor(2)(k.g, p)).blocked || blocked;
      expect(blocked, `${d}${t} 서쪽`).toBe(true);
      expect(yachtNoGoAt(k.g, west, 2)).toBeNull();
      const east: YachtMotion = { x: home.x, y: home.y, vx: 0, vy: 0, f: home.f };
      for (let i = 0; i < 200; i++) stepYacht(east, { ax: 1, ay: 0, run: true }, 50, t, k.g, (p: YachtPose) => yachtCoastOkFor(2)(k.g, p));
      expect(["marinaPier", "post"], `${d}${t} 동쪽`).toContain(yachtNoGoAt(k.g, { x: east.x + 3, y: east.y, f: east.f }, 2));
      expect(yachtNoGoAt(k.g, east, 2)).toBeNull();
      const north: YachtMotion = { x: home.x, y: home.y, vx: 0, vy: 0, f: home.f };
      for (let i = 0; i < 200; i++) stepYacht(north, { ax: 0, ay: -1, run: false }, 50, t, k.g, (p: YachtPose) => yachtCoastOkFor(2)(k.g, p));
      expect(yachtNoGoAt(k.g, north, 2)).toBeNull();
      expect(yachtHullRect(k.g, north).y).toBeGreaterThan(901);
    }
    // 5번 칸: 위·아래 4·6번 칸 물은 운전으로는 열림 (빈 칸) · 자동 항해 길찾기(strict)는 예전처럼 피한다
    const k5 = yachtDock(5, "modern", 3)!;
    const h5 = yachtDockPose(k5);
    expect(yachtNoGoAt(k5.g, { ...h5, y: h5.y - 60 }, 5)).toBeNull();
    expect(yachtNoGoAt(k5.g, { ...h5, y: h5.y + 60 }, 5)).toBeNull();
    expect(yachtCoastBoxNoGo(yachtHullRect(k5.g, { ...h5, y: h5.y - 60 }), 5, true)).toBe("berth");
    expect(yachtCoastBoxNoGo(yachtHullRect(k5.g, { ...h5, y: h5.y + 60 }), 5, true)).toBe("berth");
  });

  it("서버 판정 (yachtAcceptPose 칸 기준)도 같다", () => {
    const k = yachtDock(5, "party", 3)!;
    const home = yachtDockPose(k);
    expect(yachtAcceptPose(k.g, home, { ...home, x: home.x + 4 }, 100, undefined, 5)).not.toBeNull();
    // 12/11 빈 옆 칸 물은 받고, 손가락 판(고물 쪽)으로 들어가는 자리는 받지 않는다
    expect(yachtAcceptPose(k.g, home, { ...home, y: home.y - 60 }, 1000, undefined, 5)).not.toBeNull();
    expect(yachtAcceptPose(k.g, home, { ...home, x: home.x - 30 }, 1000, undefined, 5)).toBeNull();
    // 칸을 모르면 예전처럼 마리나 안은 못 받는다
    expect(yachtAcceptPose(k.g, home, { ...home, x: home.x + 4 }, 100)).toBeNull();
  });

  it("마리나 안에서 [귀항]하면 마리나 안 물로 칸까지 (판·다른 칸에 안 겹침, 끝은 칸 자리)", () => {
    for (const b of MARINA_BERTHS)
      for (const { d, t } of ALL) {
        const k = yachtDock(b.n, d, t)!;
        const home = yachtDockPose(k);
        // 몰고 나가다 중간(마리나 안)에서 귀항
        const track: YachtPose[] = [];
        driveOut(b.n, d, t, (p) => track.push(p));
        const mids = [0.02, 0.1, 0.3, 0.5].map((q) => track[Math.floor(track.length * q)]).filter((p) => p && yachtInMarina(k.g, p));
        expect(mids.length, `${b.n}번 ${d}${t}`).toBeGreaterThan(0);
        for (const from of mids) {
          const legs = yachtHomePlan(k.g, from, home, b.n, t);
          expect(legs, `${b.n}번 ${d}${t} 길 ${from.x.toFixed(0)},${from.y.toFixed(0)}`).not.toBeNull();
          const run: YachtNavRun = { legs: legs!, k: 0, s: 0, v: 0, wait: 0 };
          let last: YachtPose = from;
          for (let i = 0; i < 4000; i++) {
            const r = yachtNavStep(run, 50);
            last = r.pose;
            expect(yachtNoGoAt(k.g, r.pose, b.n), `${b.n}번 ${d}${t} 귀항 @${r.pose.x.toFixed(0)},${r.pose.y.toFixed(0)} o${r.pose.o ?? 0}`).toBeNull();
            if (r.done) break;
          }
          expect(Math.hypot(last.x - home.x, last.y - home.y)).toBeLessThan(0.6);
          expect(yachtNavDuration(legs!)).toBeLessThan(40);
        }
      }
  }, 60_000);

  it("칸 안·마리나 안에서 [먼바다로]: 나아가다 판·다른 칸 앞에서 멈춘다", () => {
    for (const b of MARINA_BERTHS) {
      const k = yachtDock(b.n, "catamaran", 3)!;
      const home = yachtDockPose(k);
      // 12/11 물보라가 덮이기 전까지 (YACHT_HOP_T — 덮이면 먼바다 시작 자리)
      for (let s = 0; s < YACHT_HOP_T.full.cover; s += 0.05) expect(yachtNoGoAt(k.g, yachtHopPose(home, b.n, false, s, true, null, k.g), b.n), `${b.n}번 ${s}`).toBeNull();
    }
  });

  it("내 칸 자리 판정: 정박 자리 가까이(옆모습)만 · 칸을 벗어났는지", () => {
    for (const b of MARINA_BERTHS) {
      const home = yachtDockPose(yachtDock(b.n, "modern", 2)!);
      expect(yachtAtBerth(home, home)).toBe(true);
      expect(yachtAtBerth(home, { ...home, x: home.x + 10, y: home.y - 8, f: -home.f as 1 | -1 })).toBe(true);
      expect(yachtAtBerth(home, { ...home, x: home.x + 20 })).toBe(false);
      expect(yachtAtBerth(home, { ...home, o: 1 })).toBe(false);
      expect(yachtLeftBerth(home, { ...home, x: home.x + 20 })).toBe(false);
      expect(yachtLeftBerth(home, { ...home, y: home.y + 50 })).toBe(true);
    }
  });
});
