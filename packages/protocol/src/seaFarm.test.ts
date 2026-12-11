import { describe, expect, it } from "vitest";
import { seatSlotIn } from "./camp";
import { SEA_BREAKWATER_TIP, SEA_FISHING_SPOTS, SEA_HEIGHT, SEA_ROCKS, SEA_WIDTH, seaFishingSpotById } from "./sea";
import {
  SEA_FARM_FLOORS,
  SEA_FARM_H,
  SEA_FARM_LADDERS,
  SEA_FARM_PLAT,
  SEA_FARM_PENS,
  SEA_FARM_SPOTS,
  SEA_FARM_W,
  SEA_FARM_WALK,
  SEA_FARM_X0,
  SEA_FARM_Y0,
  onSeaFarmDeck,
  seaFarmDeckRect,
  seaFarmExit,
  seaFarmOfSpot,
  seaFarmPenAt,
  SEA_FARM_LEGACY_SPOTS,
  SEA_FARM_OLD_Y0,
  seaFarmCanonSpot,
  seaFarmMovedPos,
  seaFarmSpotId,
} from "./seaFarm";

// 12/9 바닷가 양식장 자리 규칙 (실시간 서버 막기·화면 막이·웹 자동 낚시가 같이 쓴다)
describe("달물결 양식장 자리", () => {
  it("맵 안 (등대 동쪽 앞바다) · 등대 끝 데크·바위·배 길과 안 겹침", () => {
    expect(SEA_FARM_X0 + SEA_FARM_W).toBeLessThanOrEqual(SEA_WIDTH);
    // 남쪽 배 길 (먼바다 띠 SHIP_LANE_Y0 − 20 = 844) 위에서 끝난다
    expect(SEA_FARM_Y0 + SEA_FARM_H).toBeLessThanOrEqual(SEA_HEIGHT - 96 - 20 + 2);
    // 등대 끝 데크 밑으로 들어간 서쪽 부잔교는 데크 아래 물을 두고 (사다리는 데크 동쪽)
    const T = SEA_BREAKWATER_TIP;
    expect(SEA_FARM_Y0 + SEA_FARM_WALK.y0).toBeGreaterThanOrEqual(T.y + T.h + 12);
    // 사다리 밑(헤엄쳐 오는 곳)이 등대 끝 데크 밑이 아니다 (12/9 이사로 양식장이 데크보다 166 남쪽)
    for (const l of SEA_FARM_LADDERS) expect(l.foot.y > T.y + T.h + 24 || l.gap.x > T.x + T.w + 24).toBe(true);
    // 막는 바위와 판 칸이 안 겹친다
    for (const r of SEA_ROCKS)
      for (const b of SEA_FARM_FLOORS) {
        const nx = Math.max(SEA_FARM_X0 + b.x0, Math.min(r.x, SEA_FARM_X0 + b.x1));
        const ny = Math.max(SEA_FARM_Y0 + b.y0, Math.min(r.y, SEA_FARM_Y0 + b.y1));
        expect(((nx - r.x) / (r.rx + 4)) ** 2 + ((ny - r.y) / (r.ry + 4)) ** 2).toBeGreaterThan(1);
      }
  });

  it("키운 판: 가두리 90×60 · 발판 36×16 · 부잔교 16 (12/10 넓힘)", () => {
    for (const p of SEA_FARM_PENS) {
      expect(p.x1 - p.x0 + 1).toBe(90);
      expect(p.y1 - p.y0 + 1).toBe(60);
      const d = seaFarmDeckRect(p.n)!;
      expect(d.w).toBe(36);
      expect(d.h).toBe(16);
      // 발판은 칸 안 (가운데)
      expect(d.x).toBeGreaterThanOrEqual(SEA_FARM_X0 + p.x0);
      expect(d.x + d.w - 1).toBeLessThanOrEqual(SEA_FARM_X0 + p.x1);
    }
    expect(SEA_FARM_WALK.y1 - SEA_FARM_WALK.y0 + 1).toBe(16);
    // 동쪽 끝(맵 끝 쪽)·관리 마루·오두막·사다리 월드 자리는 넓히기 전 그대로
    expect(SEA_FARM_X0 + SEA_FARM_W).toBe(1758);
    expect(SEA_FARM_X0 + SEA_FARM_PLAT.x0).toBe(1678);
    // 사다리는 칸 사이 (앉은 사람 이름표 사이 빈 곳 — 의자에서 가로 40 넘게)
    for (const l of SEA_FARM_LADDERS) for (const s of SEA_FARM_SPOTS) expect(Math.abs(l.x - s.x)).toBeGreaterThan(38);
    // 판 칸은 모두 그림 안
    for (const b of SEA_FARM_FLOORS) {
      expect(b.x0).toBeGreaterThanOrEqual(0);
      expect(b.x1).toBeLessThan(SEA_FARM_W);
      expect(b.y1).toBeLessThan(SEA_FARM_H);
    }
  });

  // 12/10 운영자 「좌대 데크 간격 넓혀 줘」: 나란히 앉은 사람끼리 몸·이름표·낚싯대·찌가 안 겹친다
  it("낚시 자리 간격: 가로 100 · 세로 72 — 이름표(8자 약 42px)·찌·말풍선이 안 겹친다", () => {
    const S = SEA_FARM_SPOTS;
    // 같은 줄 옆 칸 (1-2, 2-3, 4-5, 5-6)
    for (const [a, b] of [[0, 1], [1, 2], [3, 4], [4, 5]]) {
      expect(S[b].x - S[a].x).toBe(100);
      expect(S[b].y).toBe(S[a].y);
    }
    // 위 줄 → 아래 줄 (1-4, 2-5, 3-6)
    for (const i of [0, 1, 2]) {
      expect(S[i + 3].y - S[i].y).toBe(72);
      expect(S[i + 3].x).toBe(S[i].x);
    }
    // 이름표: 8자 이름이 폰(가장 작게 줌)에서 월드 약 42px — 옆 칸 이름표와 50px 넘게 떨어진다
    const TAG_W = 42;
    expect(100 - TAG_W).toBeGreaterThan(50);
    // 낚싯대 부채(받침 가운데 ±22 + 찌 반폭 2)는 칸 물 안 · 옆 칸 사람(몸 반폭 8)과 안 닿는다
    for (const p of SEA_FARM_PENS) {
      const cx = (p.x0 + p.x1 + 1) / 2;
      expect(cx - 24).toBeGreaterThan(p.x0);
      expect(cx + 24).toBeLessThan(p.x1);
    }
    // 위 줄 찌(의자에서 아래로 24 + 찌 높이)가 아래 줄 사람 말풍선 윗끝(의자에서 위로 약 34)보다 10px 넘게 위
    for (const i of [0, 1, 2]) expect(S[i + 3].y - 34 - (S[i].y + 24 + 2)).toBeGreaterThan(10);
    // 위 줄 찌는 자기 칸 물 안 (가운데 판까지 안 내려간다)
    for (const i of [0, 1, 2]) expect(S[i].y + 26).toBeLessThan(SEA_FARM_Y0 + SEA_FARM_PENS[i].y1);
  });

  it("낚시 자리 여섯: 발판 위 · 번호 맞음 · 다른 낚시 자리와 id 안 겹침 · 바닷가 좌석", () => {
    expect(SEA_FARM_SPOTS).toHaveLength(6);
    const ids = new Set(SEA_FISHING_SPOTS.map((s) => s.id));
    SEA_FARM_SPOTS.forEach((s, i) => {
      expect(ids.has(s.id)).toBe(false);
      expect(seaFarmOfSpot(s.id)).toBe(SEA_FARM_PENS[i].n);
      expect(seaFarmPenAt(s.x, s.y)).toBe(SEA_FARM_PENS[i].n);
      expect(onSeaFarmDeck(s.x, s.y)).toBe(true);
      expect(seaFishingSpotById(s.id)).toBe(s);
      expect(s.water).toBe("sea");
      expect(seatSlotIn("sea", s.id)?.kind).toBe("fish");
    });
  });

  it("가두리 물칸 가운데는 판이 아니다 · 둘레 바다도 아니다", () => {
    for (const p of SEA_FARM_PENS) {
      const x = SEA_FARM_X0 + (p.x0 + p.x1) / 2;
      const y = SEA_FARM_Y0 + p.y1 - 6;
      expect(onSeaFarmDeck(x, y)).toBe(false);
      expect(seaFarmPenAt(x, y)).toBeNull();
    }
    expect(onSeaFarmDeck(SEA_FARM_X0 - 20, SEA_FARM_Y0 + 40)).toBe(false);
  });

  it("내려보낼 자리는 판 위 · 발판 밖", () => {
    for (const p of SEA_FARM_PENS) {
      const e = seaFarmExit(p.n);
      expect(onSeaFarmDeck(e.x, e.y)).toBe(true);
      expect(seaFarmPenAt(e.x, e.y)).toBeNull();
      expect(seaFarmDeckRect(p.n)!.w).toBe(36);
    }
  });

  it("사다리 둘: 밑은 물(판 밖) · 위는 부잔교", () => {
    expect(SEA_FARM_LADDERS).toHaveLength(2);
    for (const l of SEA_FARM_LADDERS) {
      expect(onSeaFarmDeck(l.foot.x, l.foot.y)).toBe(false);
      expect(onSeaFarmDeck(l.top.x, l.top.y)).toBe(true);
      expect(seaFarmPenAt(l.top.x, l.top.y)).toBeNull();
    }
  });

  // 12/9 양식장 이사 (남쪽으로 184): 자리 id는 칸 번호, 옛 좌표 id는 새 id로 이어진다 (실서버 세션·입장권 끊기지 않게)
  it("이사: 자리 id = 칸 번호 · 옛 좌표 id(이사 전 y 690 기준)는 같은 칸 새 id로", () => {
    expect(SEA_FARM_Y0).toBe(874);
    expect(SEA_FARM_SPOTS.map((s) => s.id)).toEqual(["f_farm1", "f_farm2", "f_farm3", "f_farm4", "f_farm5", "f_farm6"]);
    // 이사 전 실서버 id 그대로 (발판 가운데 x · 옛 위 끝 690 + 발판 위 끝 + 11)
    const old = ["f_1453_749", "f_1541_749", "f_1629_749", "f_1453_803", "f_1541_803", "f_1629_803"];
    expect([...SEA_FARM_LEGACY_SPOTS.keys()]).toEqual(old);
    old.forEach((id, i) => {
      expect(seaFarmOfSpot(id)).toBe(i + 1);
      expect(seaFarmCanonSpot(id)).toBe(seaFarmSpotId(i + 1));
      expect(seaFishingSpotById(id)?.id).toBe(seaFarmSpotId(i + 1));
    });
    // 다른 자리 id는 그대로
    expect(seaFarmCanonSpot("f_782_660")).toBe("f_782_660");
    expect(seaFarmCanonSpot(seaFarmSpotId(3))).toBe(seaFarmSpotId(3));
  });

  it("이사: 옛 판 위 자리는 새 양식장 같은 자리로 (물·다른 곳은 그대로)", () => {
    // 옛 북쪽 부잔교 위 (옛 판 x0 1392 + 120) → 지금 북쪽 부잔교 위 (12/10 넓힌 판의 같은 칸 위 — 가두리 늘어난 만큼 x가 옮겨진다)
    const was = { x: 1392 + 120, y: SEA_FARM_OLD_Y0 + SEA_FARM_WALK.y0 + 7 };
    const to = seaFarmMovedPos(was.x, was.y)!;
    expect(to.y).toBe(was.y + 184);
    expect(onSeaFarmDeck(to.x, to.y)).toBe(true);
    // 옛 좌대 발판 의자 자리 → 지금 같은 칸 발판 위
    for (const [id, n] of SEA_FARM_LEGACY_SPOTS) {
      const [, x, y] = id.split("_").map(Number);
      const m = seaFarmMovedPos(x, y)!;
      expect(seaFarmPenAt(m.x, m.y)).toBe(n);
    }
    // 옛 관리 마루 (창구 앞) → 지금 관리 마루 위
    const plat = seaFarmMovedPos(1392 + 320, SEA_FARM_OLD_Y0 + 80)!;
    expect(onSeaFarmDeck(plat.x, plat.y)).toBe(true);
    expect(plat.x).toBe(1392 + 320);
    // 옛 가두리 물칸 가운데 (판 아님) · 양식장 밖 · 새 양식장 위는 안 옮긴다
    expect(seaFarmMovedPos(1392 + 60, SEA_FARM_OLD_Y0 + 83)).toBeNull();
    expect(seaFarmMovedPos(800, 700)).toBeNull();
    expect(seaFarmMovedPos(to.x, to.y)).toBeNull();
  });
});
