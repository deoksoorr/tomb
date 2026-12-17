import { describe, expect, it, vi } from "vitest";
import { MARINA_BERTHS, YACHT_GEOM_RAW, yachtDock } from "@tomb/protocol";
import { marinaBoatOrigin } from "../marina/SeaMarina";
import { yachtArt } from "./yachtArt";
import { yachtDeckGeomTable } from "./yachtDeckGen";

// 마리나 그림 모듈은 Phaser를 불러온다 (자리 계산 marinaBoatOrigin만 쓴다)
vi.mock("phaser", () => ({}));

// 12/9 요트 갑판 자리표(protocol yachtDeckGeom — 실시간 서버도 쓴다)가 그림(yachtArt)과 같은지. 그림이 바뀌었으면
// `npx tsx apps/web/scripts/gen-yacht-deck.ts`로 다시 만든다.

describe("12/9 요트 갑판 자리표 = 그림", () => {
  it("자리표가 지금 그림에서 뽑은 것과 같다", () => {
    expect(YACHT_GEOM_RAW).toEqual(yachtDeckGeomTable());
  });
  it("정박 자리(그림 왼쪽 위)가 마리나 정박 그림과 같다 (사람이 그림 갑판 위에 선다)", () => {
    // 12/13 + 운영자 어업지도단속선 (1단계 한 장)
    for (const [d, t] of [...(["modern", "runabout", "catamaran", "trawler", "party"] as const).flatMap((d) => ([1, 2, 3] as const).map((t) => [d, t] as const)), ["patrol", 1] as const, ...(["skiff", "lograft", "sloop"] as const).map((d) => [d, 1] as const)]) {
        const art = yachtArt(t, { design: d });
        for (const b of MARINA_BERTHS) {
          const dock = yachtDock(b.n, d, t)!;
          const o = marinaBoatOrigin(b, art);
          expect({ ox: dock.ox, oy: dock.oy, flip: dock.flip }).toEqual(o);
        }
      }
  });
});
