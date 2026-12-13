import { describe, expect, it } from "vitest";
import { parseC2S, encodeEvent } from "./events";
import { signGrant, verifyGrant } from "./grants";
import { anyFishingWaterOf } from "./camp";
import { MARINA_BERTHS } from "./seaMarina";
import {
  YACHT_DECK_DESIGNS,
  YACHT_RIDERS,
  YACHT_SEAT_IDS,
  YACHT_HELM_SEAT,
  yachtHelmSpot,
  yachtSeatSlot,
  YACHT_TOGETHER_BITE_CUT,
  clampYachtDeck,
  marinaBerthAt,
  onYachtDeck,
  parseYachtSeatId,
  yachtBoardPoint,
  yachtDock,
  yachtSeatSpots,
  yachtToArt,
  yachtToWorld,
} from "./yachtDeck";

// 12/9 요트 1차: 갑판 자리표 · 정박 자리(그림 ↔ 월드) · 낚시 자리 · 메시지·증서 모양

describe("12/9 요트 갑판 자리표", () => {
  it("모든 디자인·단계·칸: 오르는 곳·낚시 자리가 갑판 위, 칸 물 안, 낚시 자리 수 = 탑승 인원", () => {
    for (const b of MARINA_BERTHS)
      for (const d of YACHT_DECK_DESIGNS)
        for (const t of [1, 2, 3] as const) {
          const dock = yachtDock(b.n, d, t)!;
          const bp = yachtBoardPoint(dock);
          expect(onYachtDeck(dock, bp.x, bp.y), `${b.n} ${d}${t} board`).toBe(true);
          expect(marinaBerthAt(bp.x, bp.y)).toBe(b.n);
          const spots = yachtSeatSpots(dock);
          expect(spots).toHaveLength(YACHT_RIDERS[t]);
          for (const s of spots) {
            expect(onYachtDeck(dock, s.x, s.y), `${s.id} on deck`).toBe(true);
            expect(marinaBerthAt(s.x, s.y)).toBe(b.n);
            // 찌는 선체 밖 (그림 선체 상자 밖)
            const step = s.facing === 0 ? [0, 1] : s.facing === 3 ? [0, -1] : s.facing === 1 ? [-1, 0] : [1, 0];
            // 12/12 화면(월드)에서 선체 상자 밖 — 서쪽(돌린 배)도 선체 상자 자리는 같다 (좌우만 거울)
            const bx = s.x + step[0] * s.cast;
            const by = s.y + step[1] * s.cast;
            const hb = dock.g.hb;
            const x0 = dock.flip ? dock.ox + (dock.g.w - 1) - (hb.x + hb.w - 1) : dock.ox + hb.x;
            const inside = bx >= x0 && bx < x0 + hb.w && by >= dock.oy + hb.y && by < dock.oy + hb.y + hb.h;
            expect(inside, `${s.id} ${d}${t} bob outside hull`).toBe(false);
          }
        }
  });
  it("서쪽 칸은 배를 180° 돌린 자리 (좌우 + 갑판 가로) · 그림 ↔ 월드 되돌리기", () => {
    const w = MARINA_BERTHS.find((b) => b.side === "W")!;
    const dock = yachtDock(w.n, "modern", 2)!;
    expect(dock.flip).toBe(true);
    const p = yachtToWorld(dock, 40, 60);
    expect(yachtToArt(dock, p.x, p.y)).toEqual({ x: 40, y: 60 });
    // 고물(선체 상자 왼쪽 끝)이 손가락 쪽 sternX
    expect(yachtToWorld(dock, dock.g.hb.x, 0).x).toBe(w.sternX);
  });
  it("갑판 밖으로 가면 갑판 안으로 되돌린다", () => {
    const dock = yachtDock(4, "catamaran", 3)!;
    const bp = yachtBoardPoint(dock);
    const c = clampYachtDeck(dock, bp.x + 3, bp.y - 300, bp.x, bp.y);
    expect(onYachtDeck(dock, c.x, c.y)).toBe(true);
  });
  it("낚시 자리 id · 물 종류 (바닷가 물고기)", () => {
    // 12/10 갑판 자리 7 + 키 자리 낚시(7번 — 선장) 하나
    // 12/13 마리나 9칸 (분양은 8 — 자리표는 9칸 모두)
    // 12/13 + 어업지도단속선 칸(10번)
    expect(YACHT_SEAT_IDS).toHaveLength(10 * 8);
    expect(YACHT_HELM_SEAT).toBe(7);
    expect(parseYachtSeatId("f_y6_6")).toEqual({ berth: 6, i: 6 });
    expect(parseYachtSeatId("f_y3_7")).toEqual({ berth: 3, i: 7 });
    expect(parseYachtSeatId("f_y9_0")).toEqual({ berth: 9, i: 0 });
    // 12/13 10번 = 어업지도단속선 칸 · 11번은 없다
    expect(parseYachtSeatId("f_y10_0")).toEqual({ berth: 10, i: 0 });
    expect(parseYachtSeatId("f_y11_0")).toBeNull();
    expect(parseYachtSeatId("f_y3_8")).toBeNull();
    const d = yachtDock(3, "modern", 2)!;
    expect(yachtSeatSlot(d, YACHT_HELM_SEAT)).toMatchObject({ id: "f_y3_7", kind: "fish", x: yachtHelmSpot(d).x, y: yachtHelmSpot(d).y });
    expect(anyFishingWaterOf("f_y3_2")).toBe("sea");
    expect(YACHT_TOGETHER_BITE_CUT).toBeCloseTo(1 - 1 / 1.1, 6);
  });
});

describe("12/9 요트 메시지·증서", () => {
  it("C2S 모양", () => {
    expect(parseC2S(encodeEvent({ t: "yInv", k: "abcdefghijklmnop" }))).toEqual({ t: "yInv", k: "abcdefghijklmnop" });
    expect(parseC2S(JSON.stringify({ t: "yInv", k: "짧음" }))).toBeNull();
    expect(parseC2S(encodeEvent({ t: "yJoin", y: "AbCdEfGhIj12" }))).toEqual({ t: "yJoin", y: "AbCdEfGhIj12" });
    expect(parseC2S(JSON.stringify({ t: "yJoin", y: "x" }))).toBeNull();
    expect(parseC2S(encodeEvent({ t: "yOff" }))).toEqual({ t: "yOff" });
    expect(parseC2S(encodeEvent({ t: "yOff", sid: 3 }))).toEqual({ t: "yOff", sid: 3 });
    expect(parseC2S(JSON.stringify({ t: "yOff", sid: -1 }))).toBeNull();
  });
  it("요트 증서: 서명·검증, 모양이 틀리면 버린다", async () => {
    const g = { kind: "yacht" as const, visitorId: "v1", id: "AbCdEfGhIj12", ch: 3, b: 4, tier: 2 as const, d: "trawler" as const, nm: "달물결호", exp: 2_000_000_000 };
    expect(await verifyGrant("s", await signGrant("s", g), 1_000)).toEqual(g);
    expect(await verifyGrant("s", await signGrant("s", { ...g, b: 13 }), 1_000)).toBeNull();
    expect(await verifyGrant("s", await signGrant("s", { ...g, d: "sail" as never }), 1_000)).toBeNull();
  });
});
