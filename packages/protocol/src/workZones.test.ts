import { describe, expect, it } from "vitest";
import { STATE, DIR } from "./types";
import { seatSlot, SPOT_KINDS } from "./world";
import { CAMP_BOUNDS, seatSlotIn } from "./camp";
import { campSnowSpotOk } from "./snowman";
import { SEA_BOUNDS, SEA_DECKS, SEA_QUARRY_DECK, SEA_ROCKS, TIDE_HIGH_Y, onSeaDeck, seaWet } from "./sea";
import { DIG_ZONE, GARDEN_ZONE, QUARRY_ZONE, WORK_DX, WORK_SPOTS, WORK_ZONES, inWorkArea, workColliders, workSpotById, workZoneOfSpot, workZonesOn } from "./workZones";

const inRect = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

describe("11/30 자동 채집 일터", () => {
  it("일터 셋 · 일터마다 자리 6개 · 자리 id는 겹치지 않고 g_x_y 꼴", () => {
    expect(WORK_ZONES.map((z) => z.id)).toEqual(["dig", "quarry", "garden"]);
    for (const z of WORK_ZONES) expect(z.spots.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(WORK_SPOTS.map((s) => s.id)).size).toBe(18);
    for (const s of WORK_SPOTS) {
      expect(s.id).toBe(`g_${s.x}_${s.y}`);
      expect(workSpotById(s.id)).toBe(s);
      expect(workZoneOfSpot(s.id)?.id).toBe(s.zone);
    }
    expect(workZonesOn("sea").map((z) => z.id)).toEqual(["dig", "quarry"]);
    expect(workZonesOn("camp").map((z) => z.id)).toEqual(["garden"]);
    expect(workZonesOn("village")).toEqual([]);
  });

  it("자리는 그 맵의 1인 자리 (서서 오른쪽을 본다 · 다른 맵·아무 좌표 id는 안 받는다)", () => {
    expect(SPOT_KINDS.work).toMatchObject({ state: STATE.idle, facing: DIR.right, shared: true, fixed: true });
    for (const z of WORK_ZONES)
      for (const s of z.spots) {
        const slot = seatSlotIn(z.map, s.id);
        expect(slot).toMatchObject({ id: s.id, kind: "work", x: s.x, y: s.y, facing: DIR.right, state: STATE.idle, furnitureId: null });
        expect(seatSlotIn(z.map === "sea" ? "camp" : "sea", s.id)).toBeUndefined();
        expect(seatSlotIn("village", s.id)).toBeUndefined();
      }
    // 형식만 맞는 아무 좌표는 없다 (fixed)
    expect(seatSlot("g_100_100")).toBeUndefined();
    expect(seatSlotIn("sea", "g_1105_500")).toBeUndefined();
  });

  it("자리·내보내는 곳은 맵 안, 자리는 울타리 안, 내보내는 곳은 울타리 밖", () => {
    for (const z of WORK_ZONES) {
      const B = z.map === "sea" ? SEA_BOUNDS : CAMP_BOUNDS;
      for (const p of [...z.spots, z.eject]) {
        expect(p.x).toBeGreaterThanOrEqual(B.minX);
        expect(p.x).toBeLessThanOrEqual(B.maxX);
        expect(p.y).toBeGreaterThanOrEqual(B.minY);
        expect(p.y).toBeLessThanOrEqual(B.maxY);
      }
      for (const s of z.spots) expect(inWorkArea(z, s.x, s.y)).toBe(true);
      expect(inWorkArea(z, z.eject.x, z.eject.y)).toBe(false);
      // 자리·일감·내보내는 곳은 막는 상자 밖
      for (const p of [...z.spots, ...z.spots.map((s) => ({ x: s.x + WORK_DX[z.id], y: s.y })), z.eject]) for (const r of workColliders(z.map)) expect(inRect(r, p.x, p.y)).toBe(false);
    }
  });

  it("11/30 운영자 「간격을 넓게」: 같은 줄 자리 사이 40px 넘게, 다른 줄은 위아래 30px 넘게 · 발굴 현장 두 줄은 반 칸 엇갈린다", () => {
    for (const z of WORK_ZONES)
      for (const a of z.spots)
        for (const b of z.spots) {
          if (a === b) continue;
          if (a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(40);
          else expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(30);
        }
    const [r1, r2] = [DIG_ZONE.spots.filter((s) => s.y === 500).map((s) => s.x), DIG_ZONE.spots.filter((s) => s.y === 530).map((s) => s.x)];
    for (let i = 0; i < 3; i++) expect(r2[i] - r1[i]).toBe(32);
  });

  it("발굴 현장은 만조 물가보다 위 (물때와 상관없이 늘 마른 모래) — 구덩이 아래 끝까지", () => {
    for (const s of DIG_ZONE.spots) {
      expect(s.y + 6).toBeLessThan(TIDE_HIGH_Y);
      expect(seaWet(s.x, s.y, 1)).toBe(false);
      expect(seaWet(s.x + WORK_DX.dig, s.y + 5, 1)).toBe(false);
    }
    expect(DIG_ZONE.area.y + DIG_ZONE.area.h).toBeLessThanOrEqual(TIDE_HIGH_Y + 4);
  });

  it("채석장은 물 위로 올라온 판석 턱 (데크) — 만조에도 자리는 데크 위 · 옮긴 바위는 턱 아래에 없다", () => {
    expect(SEA_DECKS).toContain(SEA_QUARRY_DECK);
    for (const s of QUARRY_ZONE.spots) expect(onSeaDeck(s.x, s.y)).toBe(true);
    for (const r of SEA_ROCKS) expect(inRect(SEA_QUARRY_DECK, r.x, r.y)).toBe(false);
  });

  it("텃밭은 캠핑장 아래 끝 숲 가 (맵 안 · 걸어 들어오는 문은 위 왼쪽)", () => {
    expect(GARDEN_ZONE.area.y + GARDEN_ZONE.area.h).toBeLessThanOrEqual(CAMP_BOUNDS.maxY);
    // 위 울타리는 문(왼쪽)을 비운다
    const top = GARDEN_ZONE.colliders[0];
    expect(top.x).toBeGreaterThan(GARDEN_ZONE.area.x + 16);
  });
});

describe("11/30 겨울판 눈사람은 약초 텃밭 안·문 앞에 못 놓는다 (일터 자리를 막지 않게)", () => {
  it("일터 자리·울타리 안·문 앞은 거절, 멀리 떨어진 풀밭은 그대로", () => {
    for (const s of GARDEN_ZONE.spots) expect(campSnowSpotOk(s.x, s.y)).toBe(false);
    expect(campSnowSpotOk(GARDEN_ZONE.eject.x, GARDEN_ZONE.eject.y)).toBe(false);
    expect(campSnowSpotOk(GARDEN_ZONE.area.x + GARDEN_ZONE.area.w / 2, GARDEN_ZONE.area.y + GARDEN_ZONE.area.h / 2)).toBe(false);
  });
});
