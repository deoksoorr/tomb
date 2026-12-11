import { describe, expect, it } from "vitest";
import { SEA_DECKS, SEA_FLAT_Y0, onSeaDeck, seaColliders, seaDeckFootprints } from "./sea";
import { MARINA_DECKS, MARINA_SPINE } from "./seaMarina";

// 12/11 운영자 「다리에서 왔다갔다하는데 바다에서 몸이 끼고 안 움직임」: 마리나 몸통 아래 끝(903)과 난간(4px 칸 — 904) 사이 1px 틈에
// 걷는 사람 발이 서면 데크 밖(물)으로 보였다 → 데크 위 사람이 갈 수 있는 자리는 전부 마른 데크여야 한다 (화면 Player 발밑 몸 상자 8×5와 같은 크기)
type Rect = { x: number; y: number; w: number; h: number };
const BODY_W = 8;
const BODY_H = 5;
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe("바닷가 데크 가장자리 (걷는 자리 ↔ 난간 틈)", () => {
  const cols = seaColliders();
  it("데크 몸에 걸친 채 막는 것에 안 닿는 발 자리는 모두 마른 데크다 (가장자리 틈 없음)", () => {
    const bad: string[] = [];
    for (const d of SEA_DECKS) {
      const near = cols.filter((c) => hit(c, { x: d.x - 12, y: d.y - 12, w: d.w + 24, h: d.h + 24 }));
      // 가장자리 띠만 (안쪽은 데크라 볼 필요 없다)
      for (let y = d.y - 6; y <= d.y + d.h + 6; y += 0.5)
        for (let x = d.x - 6; x <= d.x + d.w + 6; x += 0.5) {
          if (x > d.x + 8 && x < d.x + d.w - 8 && y > d.y + 8 && y < d.y + d.h - 8) continue;
          if (y <= SEA_FLAT_Y0 + 4) continue;
          const body = { x: x - BODY_W / 2, y: y - BODY_H, w: BODY_W, h: BODY_H };
          if (!hit(body, d) || near.some((c) => hit(body, c))) continue;
          if (!onSeaDeck(x, y)) bad.push(`${x},${y}`);
        }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it("데크 몸(물 쪽 사람이 부딪히는 상자)은 난간 안쪽이라 물 쪽에서는 몸이 닿을 수 없다", () => {
    const foot = seaDeckFootprints();
    const bad: string[] = [];
    for (const f of foot) {
      const near = cols.filter((c) => hit(c, { x: f.x - 20, y: f.y - 20, w: f.w + 40, h: f.h + 40 }));
      for (let y = f.y - 2; y <= f.y + f.h + 8; y += 0.5)
        for (let x = f.x - 6; x <= f.x + f.w + 6; x += 0.5) {
          if (x > f.x + 8 && x < f.x + f.w - 8 && y > f.y + 8 && y < f.y + f.h - 8) continue;
          if (onSeaDeck(x, y)) continue;
          const body = { x: x - BODY_W / 2, y: y - BODY_H, w: BODY_W, h: BODY_H };
          // 데크 밖 발 자리인데 몸이 데크 몸에 닿고, 난간·막는 것에는 안 닿는다 → 난간 틈 (데크 위 사람이 여기서 데크 밖으로 정해지면 갇힌다)
          if (hit(body, f) && !near.some((c) => hit(body, c))) bad.push(`${x},${y}`);
        }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it("마리나 판 아래 끝은 난간 칸 줄(4px)에 맞는다 (몸통 아래 끝 904)", () => {
    for (const r of MARINA_DECKS) expect((r.y + r.h) % 4).toBe(0);
    const spine = MARINA_DECKS.find((r) => r.x === MARINA_SPINE.x0 && r.y === MARINA_SPINE.y0)!;
    expect(spine.y + spine.h).toBe(904);
    expect(onSeaDeck(600, 904)).toBe(true);
  });
});
