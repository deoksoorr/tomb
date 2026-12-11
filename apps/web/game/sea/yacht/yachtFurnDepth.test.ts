import { describe, expect, it, vi } from "vitest";
import { yachtFurnSeatId, yachtFurnSeatOfId, STATE, DIR } from "@tomb/protocol";
import { YACHT_DESIGN_IDS } from "@/lib/yacht/catalog";
import { deckCellMap, checkDeck } from "@/lib/yacht/gear";
import { dressYacht, dirFacing } from "./yachtDress";

vi.mock("phaser", () => ({}));
const { furnDepths, furnSpots, furnFrontGrid } = await import("./yachtDressView");

// 12/9 갑판 가구에 앉은 사람 깊이 (집 소파와 같은 규칙): 앞·옆 보기는 몸통(등받이) 앞·앞 가장자리 뒤, 뒤 보기는 등받이 뒤.
// 사람 깊이 = 자리 y + 1 (내 캐릭터 Player.sit · 다른 사람 RemoteAvatar 둘 다 — 갑판 가구 자리도 id에서 자리를 읽는다)

const SEATED = ["yf_sofa", "yf_bench", "yf_jacuzzi", "yf_beanbag", "yf_mat"];

describe("갑판 가구 앉은 사람 깊이", () => {
  it("4방향 × 소파·벤치·자쿠지·빈백·매트: 사람은 몸통 앞, 앞 가장자리 덧그림 뒤 (뒤 보기는 등받이 뒤)", () => {
    let n = 0;
    for (const design of YACHT_DESIGN_IDS) {
      for (const id of SEATED) {
        for (const r of [0, 1, 2, 3]) {
          const tier = 3 as const;
          // 그 방향으로 놓을 수 있는 첫 칸
          let deck = null;
          for (const [k] of deckCellMap(design, tier)) {
            const [x, y] = k.split(".").map(Number);
            const p = { u: "s1", i: id, x, y, r };
            if (!checkDeck(design, tier, [p], { [id]: 1 })) {
              deck = [p];
              break;
            }
          }
          if (!deck) continue;
          const d = dressYacht({ tier, design, deck });
          const f = d.furn[0];
          if (!f || (f.dir !== r && r !== 0)) continue;
          for (const flip of [false, true]) {
            const spots = furnSpots(4, d, { ox: 0, oy: 0, flip });
            const dz = furnDepths(f);
            for (const q of spots) {
              const person = q.y + 1;
              const face = dirFacing(f.dir);
              n++;
              if (face === "up") expect(person, `${design} ${id} r${r} 뒤 보기`).toBeLessThan(dz.body);
              else {
                expect(person, `${design} ${id} r${r} ${face}`).toBeGreaterThan(dz.body);
                if (dz.front) expect(person, `${design} ${id} r${r} 앞 가장자리`).toBeLessThan(dz.front.depth);
              }
            }
            if (dz.front) {
              const fg = furnFrontGrid(f.g, f)!;
              // 덧그림은 발 줄 근처 아랫줄만 (등받이는 안 들어간다)
              let top = fg.h;
              for (let y = 0; y < fg.h; y++) for (let x = 0; x < fg.w; x++) if ((fg.px[y * fg.w + x] & 255) > 0) top = Math.min(top, y);
              expect(f.y + top, `${design} ${id} r${r}`).toBeGreaterThan(f.fy - dz.front.rows);
            }
          }
        }
      }
    }
    expect(n).toBeGreaterThan(100);
  });

  it("다른 사람 화면: 갑판 가구 자리 id만으로 자리·자세를 읽는다 (맵 좌석표에 없어도 의자 깊이)", () => {
    const id = yachtFurnSeatId(4, 300, 980, "c", DIR.down);
    expect(yachtFurnSeatOfId(id)).toMatchObject({ x: 300, y: 980, state: STATE.sitChair, facing: DIR.down });
    expect(yachtFurnSeatOfId(yachtFurnSeatId(4, 300, 980, "l", DIR.left))).toMatchObject({ state: STATE.lie, facing: DIR.down });
    expect(yachtFurnSeatOfId("f_y4_1")).toBeNull();
  });
});
