import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AVATAR_BODIES, isHuntGearId, sanitizeLook } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarFrameGrid, lookKey, setAvatarEdgeGuard } from "./avatar";
import { CLIP, DV_TONES, dvIconGrid } from "./deepDiveGear";
import { seasonGearOf } from "./seasonSetGear";
import { setGearIconGrid } from "./setGear";
import { huntLook, isTopWear, sgHeadCovers, sgWearOf } from "./setGearWear";
import { DEEP_GEAR_DYES } from "@/lib/deep/gearDye";

// 12/5 달물결 심해 「심해 출장 패키지」 잠수 장비 착용 그림 (deepDiveGear.ts — 시안 gear_sheet·gear_clipcheck 그대로):
// 착용 목록 sgw.a.4{염색}(잠수복)·sgw.h.4{염색}(잠수모) → 계절 꾸미기 자리 dv_suit·dv_helmet. 잘림은 겨울 출근룩 검사와 같다
// (칸 둘레 지킴 끔 — 17몸 × 앞·옆·뒤(왼쪽 = 옆 거울) × 28열, 칸 둘레 1px · 칸 밖이라 버린 칠 0).

const COLOR = "#9fb8d8";
const BODIES = AVATAR_BODIES.map((b) => b.id);
const VIEWS = ["down", "side", "up"] as const;
const WATER = 0xcfe8f4;
const SUIT = "sgw.a.40";
const HELM = "sgw.h.40";
const ACC = "sgw.c.40";

describe("심해 출장 패키지 — 착용 목록", () => {
  it("사냥 장비 표시 id가 프로토콜을 통과하고 계절 꾸미기 자리 dv_*로 바뀐다", () => {
    for (const id of [SUIT, HELM, ACC]) expect(isHuntGearId(id), id).toBe(true);
    expect(sanitizeLook(["hat_santa", SUIT, HELM, ACC])).toEqual(["hat_santa", SUIT, HELM, ACC]);
    expect(seasonGearOf([SUIT, HELM])).toEqual(["dv_suit", "dv_helmet"]);
    expect(seasonGearOf(["sgw.a.31", "sgw.h.21"])).toEqual([]);
    expect(seasonGearOf(["sgw.a.41", "sgw.h.43"])).toEqual(["dv_suit_1", "dv_helmet_3"]);
    const w = sgWearOf([SUIT, HELM]);
    expect(w.a && "set" in w.a ? w.a.set : null).toBe("deep");
    expect(sgHeadCovers(w)).toBe(true);
    // 잠수모를 쓰면 같은 자리 머리 꾸미기는 빠진다 (다른 세트 머리 장비와 같은 규칙)
    expect(
      huntLook(["hat_santa", "neck_scarf"], {
        weapon: null,
        armor: null,
        head: "s421.1.0.c3t8.0.0",
        acc1: null,
        acc2: null,
      }),
    ).not.toContain("hat_santa");
    expect(lookKey([SUIT, HELM])).toContain(SUIT);
  });

  it("아이콘 다섯 개: 16×16, 칠이 충분하고 서로 다르다 (세트 장비 아이콘 경로도 같은 그림)", () => {
    const pieces = ["weapon", "armor", "head", "acc1", "acc2"] as const;
    const px = pieces.map((p) => {
      const g = dvIconGrid(p);
      expect([g.w, g.h]).toEqual([16, 16]);
      expect(g.px.filter((v) => v & 255).length, p).toBeGreaterThan(60);
      expect([...setGearIconGrid("deep", p, 1).px], p).toEqual([...g.px]);
      return [...g.px];
    });
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) expect(px[a].filter((v, i) => v !== px[b][i]).length).toBeGreaterThan(40);
  });
});

describe("심해 출장 패키지 — 그림", () => {
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));

  function clipFails(look: string[], base: string[]): string[] {
    const fails: string[] = [];
    for (const body of BODIES)
      for (const view of VIEWS)
        for (let col = 0; col < AV_COLS; col++) {
          const b = avatarFrameGrid(body, view, col, COLOR, base);
          CLIP.drops.length = 0;
          CLIP.soft = 0;
          const g = avatarFrameGrid(body, view, col, COLOR, look);
          if (CLIP.drops.length) fails.push(`${body}/${view}/${col} 버린 칠 ${CLIP.drops.length}`);
          let wl = -1;
          for (let y = 0; y < AV_H && wl < 0; y++)
            for (let x = 0; x < AV_W; x++)
              if (g.get(x, y) & 255 && g.get(x, y) >>> 8 === WATER) {
                wl = y;
                break;
              }
          for (let y = 0; y < AV_H; y++)
            for (let x = 0; x < AV_W; x++) {
              if (x > 0 && x < AV_W - 1 && y > 0 && y < AV_H - 1) continue;
              const v = g.get(x, y);
              if ((v & 255) < 128 || v === b.get(x, y) || v >>> 8 === WATER || (wl >= 0 && (y === wl || y === wl + 1))) continue;
              if (base.length && b.get(x, y) & 255) continue;
              fails.push(`${body}/${view}/${col} (${x},${y})`);
            }
        }
    return fails;
  }
  for (const [name, look] of [
    ["잠수모", [HELM]],
    ["잠수복", [SUIT]],
    ["둘 다 + 장신구", [HELM, SUIT, ACC]],
  ] as const)
    it(`${name}: 17몸 × 앞·옆·뒤 × 28열 — 칸 둘레 1px에 닿지 않고 버린 칠도 없다 (기본 목도리와 겹쳐도)`, () => {
      // 우산 몸은 모자를 쓰면 우산을 접어 드는데 그 끝이 바닥 줄에 닿는다 (기존 모자도 똑같은 몸 쪽 그림 — 시안 gear_clipcheck) → 덮는 머리 장비(회의 세트 왕관)를 쓴 모습과 비교
      const hat = (look as readonly string[]).includes(HELM) ? ["sgw.h.21"] : [];
      expect(clipFails([...look], hat)).toEqual([]);
      expect(clipFails([...look, "neck_scarf"], [...hat, "neck_scarf"])).toEqual([]);
    }, 300_000);

  it("두건·키다리·동글이 앞·옆·뒤에서 잠수모·잠수복이 보인다 (놋쇠·청록 천 칸)", () => {
    const brass = new Set<number>(DV_TONES.dv_helmet);
    const cloth = new Set<number>(DV_TONES.dv_suit);
    for (const body of ["hood", "tall", "round", "cat"])
      for (const view of VIEWS) {
        const px = [...avatarFrameGrid(body, view, 0, COLOR, [HELM, SUIT]).px];
        expect(px.filter((v) => v & 255 && brass.has(v >>> 8)).length, `${body} ${view} 놋쇠`).toBeGreaterThan(20);
        expect(px.filter((v) => v & 255 && cloth.has(v >>> 8)).length, `${body} ${view} 잠수복`).toBeGreaterThan(body === "round" && view !== "down" ? 2 : 6);
      }
  });
});

describe("심해 출장 패키지 — 염색 4색 (시안 gear_dye)", () => {
  it("sgw.?.4{번호}가 그 색 그림으로 바뀌고, 천·놋쇠 4톤만 바뀐다 (반사띠·로고·벨트·유리창은 그대로) · 반짝임 없음", () => {
    expect(seasonGearOf(["sgw.a.42", "sgw.h.42"])).toEqual(["dv_suit_2", "dv_helmet_2"]);
    expect(seasonGearOf(["sgw.a.40", "sgw.h.40"])).toEqual(["dv_suit", "dv_helmet"]);
    const base = new Set<number>([...DV_TONES.dv_suit, ...DV_TONES.dv_helmet]);
    for (let n = 1; n <= 3; n++) {
      const tones = new Set<number>([...DEEP_GEAR_DYES[n].suit, ...DEEP_GEAR_DYES[n].brass]);
      for (const body of ["hood", "tall", "round"])
        for (const view of VIEWS) {
          const plain = [...avatarFrameGrid(body, view, 0, COLOR, ["sgw.a.40", "sgw.h.40"]).px];
          const dyed = [...avatarFrameGrid(body, view, 0, COLOR, [`sgw.a.4${n}`, `sgw.h.4${n}`]).px];
          let moved = 0;
          plain.forEach((v, i) => {
            if (!(v & 255)) return;
            if (base.has(v >>> 8)) {
              moved++;
              expect(tones.has(dyed[i] >>> 8), `${n} ${body} ${view} 칸 ${i}`).toBe(true);
            } else expect(dyed[i], `${n} ${body} ${view} 장식 칸 ${i}`).toBe(v);
          });
          expect(moved, `${n} ${body} ${view}`).toBeGreaterThan(20);
        }
      // 기본색 그림은 다음 프레임에 다시 기본으로 (염색 4톤이 남지 않는다)
      expect(DV_TONES.dv_suit[1]).toBe(0x2f7fa0);
    }
    const w = sgWearOf(["sgw.h.43"]);
    expect(isTopWear(w.h)).toBe(false);
  });
});
