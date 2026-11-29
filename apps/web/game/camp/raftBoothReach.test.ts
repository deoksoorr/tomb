import { describe, expect, it } from "vitest";
import { CAMP_TRADER } from "@tomb/protocol";
import { inReach, reachDist } from "../logic/reach";
import { BOOTH, CAMP_INTERACTABLES, POND_SIGN, RAFT_BOOTH_SPOT } from "./campLayout";

// 11/27 운영자 「매표소 닿는 곳이 너무 작다」: 부스 건물 전체(앞·양옆)에서 「E 좌대 입장권 사기」, 낚시터 사장님 자리와는 가까운 쪽이 이긴다

const booth = CAMP_INTERACTABLES.find((o) => o.id === "raftBooth")!;
/** 사장님 「팔기」 닿는 곳 (world/forage/Foraging rebuildItems: 발 + 10, 반지름 20) */
const trader = { x: CAMP_TRADER.x, y: CAMP_TRADER.y + 10, r: 20 };

describe("11/27 좌대 매표소 닿는 곳", () => {
  it("부스 앞 가운데·양끝·양옆 벽 옆에서 닿는다, 안내 글자는 창구 왼쪽 앞 고정", () => {
    expect(booth.zone).toBeDefined();
    expect(booth.promptAt).toEqual(RAFT_BOOTH_SPOT);
    for (const [x, y] of [
      [BOOTH.x, BOOTH.y + 6],
      [BOOTH.x - 24, BOOTH.y + 6],
      [BOOTH.x + 24, BOOTH.y + 6],
      [BOOTH.x - 32, BOOTH.y - 6],
      [BOOTH.x + 32, BOOTH.y - 6],
    ] as const)
      expect(inReach(booth, x, y), `${x},${y}`).toBe(true);
  });
  it("사장님 앞·옆에서는 매표소가 아니라 사장님 (닿는 곳이 겹치는 칸에서도 사장님 쪽이 가깝다)", () => {
    for (let dx = -20; dx <= 20; dx += 4)
      for (let dy = -20; dy <= 20; dy += 4) {
        const x = trader.x + dx;
        const y = trader.y + dy;
        if (Math.hypot(dx, dy) > trader.r) continue;
        if (!inReach(booth, x, y)) continue;
        expect(Math.hypot(dx, dy), `${x},${y}`).toBeLessThanOrEqual(reachDist(booth, x, y));
      }
    expect(inReach(booth, CAMP_TRADER.x, CAMP_TRADER.y)).toBe(false);
  });
  // 11/28 운영자 「매표소랑 사장님이 너무 가까워 안내 글이 잘 안 보인다」: 사장님을 부스 오른쪽 앞 둑길 가장자리로.
  // 글자 상자는 폰(글자가 제일 큼)에서 잰 크기 — 「좌대 입장권 사기」 38×6, 「낚시터 사장님에게 팔기」 52×6, 「낚시터 사장님」 31×6, 「윤슬 낚시터」 26×6
  it("안내 글자·이름표가 서로 안 겹친다 (매표소 안내 · 사장님 이름표·칭호 · 팔기 안내 · 윤슬 낚시터 팻말 글자 · 부스 그림)", () => {
    type Box = { x0: number; y0: number; x1: number; y1: number };
    const box = (cx: number, top: number, w: number, h = 6): Box => ({ x0: cx - w / 2, y0: top, x1: cx + w / 2, y1: top + h });
    const apart = (a: Box, b: Box, gap: number) => a.x1 + gap <= b.x0 || b.x1 + gap <= a.x0 || a.y1 + gap <= b.y0 || b.y1 + gap <= a.y0;
    const T = CAMP_TRADER;
    // SeatHint: 안내 글자 위 = 자리 + 2 + 4, 사장님 팔기 자리 = 발 + 10 (Foraging rebuildItems), 이름표 아래 = 발 − 27, 칭호 아래 = 발 − 35
    const boothPrompt = box(RAFT_BOOTH_SPOT.x, RAFT_BOOTH_SPOT.y + 6, 38);
    const sellPrompt = box(T.x, T.y + 16, 52);
    const name = box(T.x, T.y - 33, 31);
    const title = box(T.x, T.y - 41, 21);
    const pondLabel = box(POND_SIGN.x, POND_SIGN.y - 40, 26);
    /** 부스 그림 (52칸 폭, 바닥 = 부스 밑동 + 2) */
    const boothArt: Box = { x0: BOOTH.x - 26, y0: BOOTH.y - 48, x1: BOOTH.x + 26, y1: BOOTH.y + 2 };
    for (const [nm, b] of [["매표소 안내", boothPrompt], ["팔기 안내", sellPrompt], ["윤슬 낚시터", pondLabel]] as const) {
      expect(apart(name, b, 8), `이름표 × ${nm}`).toBe(true);
      expect(apart(title, b, 8), `칭호 × ${nm}`).toBe(true);
    }
    expect(apart(sellPrompt, pondLabel, 6), "팔기 안내 × 윤슬 낚시터").toBe(true);
    expect(apart(boothPrompt, sellPrompt, 8), "두 안내").toBe(true);
    expect(apart(name, boothArt, 0) && apart(title, boothArt, 0), "이름표가 부스 그림에 안 얹힌다").toBe(true);
    // 두 안내 자리는 한눈에 다른 곳 (가로로 40칸 넘게 떨어진다)
    expect(Math.abs(T.x - RAFT_BOOTH_SPOT.x)).toBeGreaterThanOrEqual(40);
  });
});
