import { describe, expect, it } from "vitest";
import { seatSlotIn } from "./camp";
import {
  SEA_FURNITURE,
  SEA_SEATS,
  isMarinaBench,
  SEA_BUOYS,
  SEA_DECKS,
  SEA_GHOST_BERTH,
  SEA_HEIGHT,
  SEA_KAYAK_DOCK,
  SEA_TUBE_DRIFT,
  SEA_TUBES,
  SEA_WIDTH,
  TIDE_HIGH_Y,
  onSeaDeck,
  seaColliders,
  seaJetWater,
  seaTubeWater,
  seaWet,
} from "./sea";
import { SEA_FARM_H, SEA_FARM_W, SEA_FARM_X0, SEA_FARM_Y0 } from "./seaFarm";
import {
  MARINA_BENCH_HALF,
  MARINA_PROPS,
  MARINA_SPINE,
  MARINA_AREA,
  MARINA_BERTHS,
  MARINA_COUNTER,
  MARINA_DECKS,
  MARINA_FINGERS,
  MARINA_HEAD,
  MARINA_RESTS,
  MARINA_SHOP_COUNTER,
  MARINA_BERTH_OPEN,
  MARINA_POST_BOXES,
  inMarinaBerth,
  marinaBerthOpen,
  marinaBerths,
} from "./seaMarina";

// 12/9 달물결 마리나 (요트 선착장) — 판 위 걷기 · 칸 물 막기 · 건물 막기 · 다른 것과 안 겹침
const rects = seaColliders();
const hit = (x: number, y: number, pad = 0) => rects.some((r) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad);

describe("달물결 마리나", () => {
  it("맵 높이 1696 (12/9 아래로 넓힘 1536 · 12/13 160px 더) · 마리나는 맵 안", () => {
    expect(SEA_HEIGHT).toBe(1696);
    expect(MARINA_AREA.x0).toBeGreaterThanOrEqual(0);
    expect(MARINA_AREA.y1).toBeLessThan(SEA_HEIGHT - 64);
  });

  it("칸 9 (12/10 12 → 6, 12/13 9 — 분양은 8): 번호 1~9 · 칸 190×125 · 서로 안 겹침 · marinaBerths", () => {
    expect(marinaBerths()).toBe(MARINA_BERTHS);
    expect(MARINA_BERTHS.map((b) => b.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // 1~6번 칸 자리는 예전 그대로 (실서버 칸 번호·배 자리 그대로)
    expect(MARINA_BERTHS.slice(0, 6).map((b) => [b.finger, b.side, b.row, b.box.x0, b.box.y0])).toEqual([
      [0, "W", 0, 29, 914],
      [0, "E", 0, 253, 914],
      [1, "W", 0, 503, 914],
      [1, "E", 0, 727, 914],
      [1, "E", 1, 727, 1044],
      [1, "E", 2, 727, 1174],
    ]);
    // 12/13 7·8번 = 손가락 B 서쪽 셋째·넷째 줄 (3번 바로 아래 둘째 줄은 3번이 빠지는 길로 비움) · 9번 = 손가락 B 동쪽 넷째 줄
    expect(MARINA_BERTHS.slice(6).map((b) => [b.finger, b.side, b.row])).toEqual([
      [1, "W", 2],
      [1, "W", 3],
      [1, "E", 3],
    ]);
    expect(MARINA_BERTH_OPEN).toBe(8);
    expect(MARINA_BERTHS.map((b) => marinaBerthOpen(b.n))).toEqual([true, true, true, true, true, true, true, true, false]);
    // 닫힌 9번은 번호 말뚝 대신 가로등 (빈 부잔교)
    expect(MARINA_POST_BOXES).toHaveLength(8);
    const b9 = MARINA_BERTHS[8];
    expect(MARINA_PROPS.some((q) => q.kind === "lamp" && Math.abs(q.x - b9.post.x) <= 2 && Math.abs(q.y - (b9.box.y0 + 8)) <= 1)).toBe(true);
    for (const b of MARINA_BERTHS) expect(b.box.y1).toBeLessThanOrEqual(MARINA_FINGERS[b.finger].y1);
    for (const a of MARINA_BERTHS) {
      expect(a.box.x1 - a.box.x0 + 1).toBe(190);
      for (const b of MARINA_BERTHS) if (a !== b) expect(a.box.x1 < b.box.x0 || b.box.x1 < a.box.x0 || a.box.y1 < b.box.y0 || b.box.y1 < a.box.y0).toBe(true);
    }
  });

  it("판은 데크: 물이 차도 마른 자리 · 12/11 빈 칸 물은 열림(헤엄·탈것 모두 — 서 있는 배 선체·말뚝만 막는다)", () => {
    for (const d of MARINA_DECKS) expect(SEA_DECKS).toContain(d);
    for (const f of MARINA_FINGERS) {
      const x = (f.x0 + f.x1) / 2;
      for (let y = f.y0; y <= f.y1; y += 20) {
        expect(onSeaDeck(x, y)).toBe(true);
        expect(seaWet(x, y, 1)).toBe(false);
      }
    }
    for (const b of MARINA_BERTHS) {
      const cx = (b.box.x0 + b.box.x1) / 2;
      const cy = (b.box.y0 + b.box.y1) / 2;
      expect(hit(cx, cy)).toBe(false);
      expect(inMarinaBerth(cx, cy)).toBe(true);
      expect(seaJetWater(cx, cy)).toBe(true);
      expect(seaTubeWater(cx, cy, 1)).toBe(true);
      // 칸 번호 말뚝은 막는다 (12/13 분양하는 칸만 말뚝)
      if (marinaBerthOpen(b.n)) expect(seaJetWater(b.post.x + (b.side === "W" ? -6 : 6), b.post.y)).toBe(false);
      // 칸 앞 부잔교 자리는 판 위 · 막히지 않음
      expect(onSeaDeck(b.front.x, b.front.y)).toBe(true);
      expect(hit(b.front.x, b.front.y, 3)).toBe(false);
    }
  });

  it("백사장 입구에서 걸어서 사무소·용품점 창구·9칸 앞·쉼터에 닿는다 (판 위로만)", () => {
    const C = 4;
    const cols = Math.ceil(SEA_WIDTH / C);
    const near = rects.filter((r) => r.x < MARINA_AREA.x1 + 20 && r.y + r.h > MARINA_HEAD.y0 - 20);
    const ok = (cx: number, cy: number) => {
      const x = cx * C + C / 2;
      const y = cy * C + C / 2;
      if (x < 0 || x > MARINA_AREA.x1) return false;
      // 백사장은 입구 판 앞만 (판 위로만 걸어 들어간다)
      const beach = y < MARINA_HEAD.y1 && x >= MARINA_HEAD.x0 - 8 && x <= MARINA_HEAD.x1 + 8;
      return (onSeaDeck(x, y) || beach) && !near.some((r) => x > r.x - 3 && x < r.x + r.w + 3 && y > r.y - 3 && y < r.y + r.h + 3);
    };
    const start = { cx: Math.floor((MARINA_HEAD.x0 + MARINA_HEAD.x1) / 2 / C), cy: Math.floor(480 / C) };
    const seen = new Set<number>([start.cy * cols + start.cx]);
    const q = [start];
    while (q.length) {
      const { cx, cy } = q.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        const k = ny * cols + nx;
        if (seen.has(k) || ny * C < MARINA_HEAD.y0 - 8 || ny * C > MARINA_AREA.y1 || nx * C > MARINA_AREA.x1 || !ok(nx, ny)) continue;
        seen.add(k);
        q.push({ cx: nx, cy: ny });
      }
    }
    const reach = (x: number, y: number) => seen.has(Math.floor(y / C) * cols + Math.floor(x / C));
    expect(reach(MARINA_COUNTER.x, MARINA_COUNTER.y)).toBe(true);
    expect(reach(MARINA_SHOP_COUNTER.x, MARINA_SHOP_COUNTER.y)).toBe(true);
    for (const b of MARINA_BERTHS) expect(reach(b.front.x, b.front.y), `${b.n}번 칸 앞`).toBe(true);
    for (const r of MARINA_RESTS) expect(reach(r.x0 + 14, r.y0 + 6)).toBe(true);
    // 창구 앞은 막히지 않고, 건물 몸통은 막힌다
    expect(hit(MARINA_COUNTER.x, MARINA_COUNTER.y, 3)).toBe(false);
    expect(hit(MARINA_COUNTER.x, MARINA_COUNTER.y - 14)).toBe(true);
    expect(hit(MARINA_SHOP_COUNTER.x, MARINA_SHOP_COUNTER.y - 14)).toBe(true);
  });

  it("난간: 손가락 옆 물에서 판으로 바로 오르지 못한다 (칸 사이 물 · 손가락 끝 아래 물)", () => {
    const f = MARINA_FINGERS[1];
    // 손가락 B 아래 끝 쉼터 남쪽 물
    expect(hit((f.x0 + f.x1) / 2, MARINA_RESTS[1].y1 + 6)).toBe(true);
  });

  it("튜브·부표·카약·유령선 자리·양식장·배 길과 안 겹침", () => {
    const inArea = (x: number, y: number, pad: number) => x >= MARINA_AREA.x0 - pad && x <= MARINA_AREA.x1 + pad && y >= MARINA_AREA.y0 - pad && y <= MARINA_AREA.y1 + pad;
    for (const t of SEA_TUBES) {
      // 튜브가 떠다니는 폭(좌우 40·위아래 12) + 몸 반 폭까지 마리나 밖, 물 위
      expect(inArea(t.x - SEA_TUBE_DRIFT.ax, t.y, 12) && inArea(t.x + SEA_TUBE_DRIFT.ax, t.y, 12), `튜브 ${t.x},${t.y}`).toBe(false);
      expect(seaTubeWater(t.x, t.y, 1)).toBe(true);
    }
    for (const b of SEA_BUOYS) expect(inArea(b.x, b.y, 8), `부표 ${b.x},${b.y}`).toBe(false);
    // 유령선 빈 물에는 판·칸이 없다
    const G = SEA_GHOST_BERTH.clear;
    const apart = (r: { x: number; y: number; w: number; h: number }) => G.x > r.x + r.w || G.x + G.w < r.x || G.y > r.y + r.h || G.y + G.h < r.y;
    for (const d of MARINA_DECKS) expect(apart(d)).toBe(true);
    for (const b of MARINA_BERTHS) expect(apart({ x: b.box.x0, y: b.box.y0, w: b.box.x1 - b.box.x0, h: b.box.y1 - b.box.y0 })).toBe(true);
    expect(SEA_KAYAK_DOCK.x).toBeGreaterThan(MARINA_AREA.x0);
    expect(SEA_FARM_X0).toBeGreaterThan(MARINA_AREA.x1 + 200);
    expect(SEA_FARM_Y0 + SEA_FARM_H).toBeLessThan(SEA_HEIGHT - 64 - 30);
    expect(SEA_FARM_X0 + SEA_FARM_W).toBeLessThanOrEqual(SEA_WIDTH);
    // 마리나 다리는 만조 물가 위 백사장에서 시작
    expect(MARINA_HEAD.y0).toBeLessThan(TIDE_HIGH_Y);
  });
});

// 12/10 운영자 「마리나 바다 끝 쪽 벤치에는 앉을 수 없는 거야?」 → 광장 둘 · 손가락 끝 쉼터 둘 모두 둘이 앉는다
describe("마리나 벤치 앉기", () => {
  const benches = MARINA_PROPS.filter((q) => q.kind === "bench");
  const seats = SEA_SEATS.filter((s) => s.furnitureId !== null && isMarinaBench(s.furnitureId));

  it("벤치 넷(광장 둘·쉼터 둘) · 둘씩 · 바다 쪽(아래)을 보고 · 벤치 그림 폭 안", () => {
    expect(benches.length).toBe(4);
    expect(SEA_FURNITURE.filter((f) => isMarinaBench(f.id)).map((f) => f.id)).toEqual(["pR1", "pR2", "pR3", "pR4"]);
    expect(seats.length).toBe(8);
    for (const s of seats) {
      const b = benches.find((q) => q.x === s.x + 9 || q.x === s.x - 9)!;
      expect(b, s.id).toBeTruthy();
      expect(s.y).toBe(b.y);
      expect(s.facing).toBe(0);
      expect(Math.abs(s.x - b.x)).toBeLessThan(MARINA_BENCH_HALF - 4);
    }
  });

  it("서버 좌석표(바닷가)에 있고 · 앉는 자리·일어서는 자리가 판 위 · 일어서는 자리는 막히지 않음", () => {
    for (const s of seats) {
      const slot = seatSlotIn("sea", s.id);
      expect(slot?.kind, s.id).toBe("seat");
      expect(slot?.furnitureId).toBe(s.furnitureId);
      expect(onSeaDeck(s.x, s.y - 1), s.id).toBe(true);
      const stand = { x: s.x, y: s.y + (s.standDy ?? 9) };
      expect(onSeaDeck(stand.x, stand.y), `${s.id} 일어서는 자리`).toBe(true);
      expect(hit(stand.x, stand.y, 2), `${s.id} 일어서는 자리`).toBe(false);
    }
  });

  it("쉼터 벤치는 앞이 바다라 뒤(손가락 쪽)로 일어서고, 광장 벤치는 앞(몸통)으로", () => {
    for (const s of seats) {
      if (s.y > MARINA_SPINE.y1) expect(s.standDy, s.id).toBeLessThan(0);
      else expect(s.standDy, s.id).toBeUndefined();
    }
  });
});
