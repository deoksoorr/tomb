import { describe, expect, it } from "vitest";
import { SHIP_DOOR, SHIP_GIMMICKS, SHIP_H, SHIP_TOP, SHIP_VALVES, SHIP_W } from "./shipArt";
import { shipDecorCover, shipLayout } from "./shipProps";

// 12/6 「판은 꽉 찼는데 텅 비어 보인다」: 어느 자리에 서 있어도 화면의 1/3 이상에 벽·난간·가구·소품(바닥 무늬 포함)이 보이게,
// 그래도 문·밸브·정수기·보관실·출발점은 비어 있고 걸어서 닿는다
const VIEWS = [
  [479, 230], // 1915×920 (배율 4)
  [427, 240], // 1280×720 (배율 3)
  [640, 325], // 2560×1300 (배율 4)
  [195, 422], // 390×844 (배율 2)
  [180, 390], // 360×780
  [422, 195], // 844×390
] as const;

describe("유람선 층 장식", () => {
  it("어느 자리에서든 화면의 1/3 이상이 장식", () => {
    for (const f of [0, 1, 2])
      for (const [vw, vh] of VIEWS) {
        let min = 1;
        for (let y = 0; y <= SHIP_H - vh; y += 24) for (let x = 0; x <= SHIP_W - vw; x += 24) min = Math.min(min, shipDecorCover(f, x, y, vw, vh));
        expect(min, `${f + 1}층 ${vw}×${vh}`).toBeGreaterThanOrEqual(0.33);
      }
  }, 60_000);

  it("문·밸브·정수기·보관실 앞·출발점은 막혀 있지 않고, 출발점에서 걸어서 닿는다", () => {
    const C = 4;
    const cols = SHIP_W / C;
    const rows = SHIP_H / C;
    for (const f of [0, 1, 2]) {
      const { solids } = shipLayout(f);
      const free = (x: number, y: number) => y > SHIP_TOP + 10 && y < SHIP_H - 6 && x > 14 && x < SHIP_W - 14 && !solids.some((b) => x > b.x - 7 && x < b.x + b.w + 7 && y > b.y - 4 && y < b.y + b.h + 4);
      const seen = new Uint8Array(cols * rows);
      const q: number[] = [];
      const s0 = Math.floor((SHIP_H - 40) / C) * cols + Math.floor(SHIP_W / 2 / C);
      seen[s0] = 1;
      q.push(s0);
      while (q.length) {
        const c = q.pop()!;
        const cx = c % cols;
        const cy = Math.floor(c / cols);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          const n = ny * cols + nx;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[n] || !free(nx * C + 2, ny * C + 2)) continue;
          seen[n] = 1;
          q.push(n);
        }
      }
      const reach = (x: number, y: number) => {
        for (let dy = -8; dy <= 8; dy += 4) for (let dx = -8; dx <= 8; dx += 4) if (seen[Math.floor((y + dy) / C) * cols + Math.floor((x + dx) / C)]) return true;
        return false;
      };
      const spots = [
        ["문", SHIP_DOOR.x, SHIP_TOP + 14],
        ["밸브", SHIP_VALVES[f].x, SHIP_VALVES[f].y],
        ["보관실", SHIP_GIMMICKS[f].vault, SHIP_TOP + 14],
        ...SHIP_GIMMICKS[f].coolers.map((c) => ["정수기", c.x, c.y + 14] as const),
      ] as const;
      for (const [what, x, y] of spots) expect(reach(x, y), `${f + 1}층 ${what}`).toBe(true);
      // 걸을 수 있는 곳의 대부분이 한 덩어리 (갇힌 칸이 거의 없다)
      let all = 0;
      let got = 0;
      for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) if (free(cx * C + 2, cy * C + 2)) {
        all++;
        if (seen[cy * cols + cx]) got++;
      }
      expect(got / all, `${f + 1}층 이어진 곳`).toBeGreaterThan(0.97);
    }
  });
});
