import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AVATAR_BODIES, isDeepRaceItem, isDyeableCosmetic, isShopListed, itemById } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarColorSpec, avatarFrameGrid, lookKey, setAvatarEdgeGuard, SPRITE_COSMETICS } from "./avatar";
import { CLIP, DEEP_RACE_TONES, DP_ITEMS, DUO_CAND, DUO_PICK, DUO_SKIP, DUO_TRY } from "./deepRaceGear";
import { GEAR_DYE_REGIONS } from "./gearDye";
import { hasItemIcon } from "./itemIcons";
import { SEASON_SHEET_IDS, seasonGearIcon } from "./seasonSetGear";

// 12/5 심해 레이스 주간 1위 머리 3종 (deepRaceGear.ts): 카탈로그·그림·아이콘·염색 묶음,
// 잘림 (칸 둘레 지킴 끔 — 17몸 × 앞·옆·뒤(왼쪽 = 옆 거울) × 28열, 1px 여백 · 다른 꾸미기와 겹쳐 입어도), 염색은 4톤만 바뀐다.

const IDS = ["dp_helmet_gold", "dp_stamp_hat", "dp_duo_crown"];
const COLOR = "#9fb8d8";
const BODIES = AVATAR_BODIES.map((b) => b.id);
const VIEWS = ["down", "side", "up"] as const;
const WATER = 0xcfe8f4;

describe("심해 레이스 머리 3종 — 카탈로그", () => {
  it("머리 칸 · 값 0 · 상점에 없음 · 심해 레이스 보상 표시 · 기본 염색이 된다", () => {
    for (const id of IDS) {
      const it = itemById(id)!;
      expect(it, id).toBeTruthy();
      expect(it.slot, id).toBe("head");
      expect(it.price, id).toBe(0);
      expect(isShopListed(it), id).toBe(false);
      expect(isDeepRaceItem(id), id).toBe(true);
      expect(isDyeableCosmetic(id), id).toBe(true);
    }
  });

  it("시트·아이콘·염색 묶음에 모두 있다 (gearDye 묶음 = 그림 4톤)", () => {
    expect(Object.keys(DP_ITEMS)).toEqual(IDS);
    for (const id of IDS) {
      expect(SEASON_SHEET_IDS, id).toContain(id);
      expect(SPRITE_COSMETICS as readonly string[], id).toContain(id);
      expect(lookKey([id])).toBe(id);
      expect(hasItemIcon(id), id).toBe(true);
      const icon = seasonGearIcon(id)!;
      expect([icon.w, icon.h]).toEqual([16, 16]);
      expect(icon.px.filter((v) => v & 255).length, id).toBeGreaterThan(60);
      const region = GEAR_DYE_REGIONS[id];
      expect(region?.colors, id).toEqual(DEEP_RACE_TONES[id]);
      expect(region?.main, id).toBe(DEEP_RACE_TONES[id][1]);
    }
  });
});

describe("심해 레이스 머리 3종 — 그림", () => {
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));

  /** look 프레임이 base 프레임과 달라진 불투명 칸이 칸 둘레 1px에 닿는지 + 칸 밖이라 버린 칠 */
  function clipFails(look: string[], base: string[]): string[] {
    const fails: string[] = [];
    for (const body of BODIES)
      for (const view of VIEWS)
        for (let col = 0; col < AV_COLS; col++) {
          const b = avatarFrameGrid(body, view, col, COLOR, base);
          // 머리 꾸미기를 쓰면 몸 쪽 규칙으로 바뀌는 칸 (우산 몸 손잡이 끝 등 — 산타 모자도 똑같이 바뀐다)은 이 모자 탓이 아니다
          const ref = avatarFrameGrid(body, view, col, COLOR, ["hat_santa", ...base]);
          CLIP.drops.length = 0;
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
              if (v === ref.get(x, y) && ref.get(x, y) !== b.get(x, y)) continue;
              fails.push(`${body}/${view}/${col} (${x},${y})`);
            }
        }
    return fails;
  }
  for (const id of IDS)
    it(`${id}: 23몸 × 앞·옆·뒤 × 28열 — 칸 둘레 1px에 닿지 않고 버린 칠도 없다 (목도리·배낭 / 빨간 망토·넥타이와 겹쳐도)`, () => {
      expect(BODIES.length).toBe(23);
      expect(clipFails([id], [])).toEqual([]);
      expect(clipFails(["xm_scarf", id, "back_backpack"], ["xm_scarf", "back_backpack"])).toEqual([]);
      expect(clipFails([id, "xm_cape", "neck_tie"], ["xm_cape", "neck_tie"])).toEqual([]);
    }, 300_000);

  it("진주관: 몸마다 고른 크기(DUO_PICK)로 모든 동작에서 빠지는 칸이 없다 (크기가 동작마다 바뀌지 않는다)", () => {
    DUO_TRY.force = -1;
    for (const body of BODIES) {
      expect(DUO_PICK[body], body).toBeGreaterThanOrEqual(0);
      expect(DUO_PICK[body], body).toBeLessThan(DUO_CAND.length);
      DUO_SKIP.length = 0;
      for (const view of VIEWS) for (let col = 0; col < AV_COLS; col++) avatarFrameGrid(body, view, col, COLOR, ["dp_duo_crown"]);
      expect(DUO_SKIP, body).toEqual([]);
    }
  });

  it("두건·키다리·동글이 앞·옆·뒤 모두 머리가 보이고, 셋이 서로 갈린다", () => {
    for (const body of ["hood", "tall", "round"])
      for (const view of VIEWS) {
        const bare = [...avatarFrameGrid(body, view, 0, COLOR, []).px];
        for (const id of IDS) {
          const px = [...avatarFrameGrid(body, view, 0, COLOR, [id]).px];
          expect(px.filter((v, i) => v !== bare[i]).length, `${id} ${body} ${view}`).toBeGreaterThanOrEqual(12);
        }
      }
    const fr = IDS.map((id) => [...avatarFrameGrid("hood", "down", 0, COLOR, [id]).px]);
    for (let a = 0; a < IDS.length; a++) for (let b = a + 1; b < IDS.length; b++) expect(fr[a].filter((v, i) => v !== fr[b][i]).length, `${IDS[a]} vs ${IDS[b]}`).toBeGreaterThanOrEqual(20);
  });

  it("염색: 4톤만 바뀌고 진주·미끼등·인주·상아·초롱·금 띠 같은 장식 색은 그대로 남는다", () => {
    for (const id of IDS)
      for (const body of ["hood", "tall", "cat"])
        for (const view of VIEWS) {
          const plain = [...avatarFrameGrid(body, view, 0, COLOR, [id]).px];
          const dyed = [...avatarFrameGrid(body, view, 0, avatarColorSpec(COLOR, { items: { [id]: "#d83a3a" } }), [id]).px];
          const tones = new Set<number>(DEEP_RACE_TONES[id]);
          let cloth = 0;
          plain.forEach((v, i) => {
            if (!(v & 255)) return;
            if (tones.has(v >>> 8)) {
              cloth++;
              expect(dyed[i], `${id} ${body} ${view} 천 칸 ${i}`).not.toBe(v);
            } else if (v >>> 8 !== 0x21242c) expect(dyed[i], `${id} ${body} ${view} 장식 칸 ${i}`).toBe(v);
          });
          // 키다리 몸은 도장 모자 원통이 작아 염색 칸이 적다
          expect(cloth, `${id} ${body} ${view} 염색 칸 수`).toBeGreaterThanOrEqual(body === "tall" ? 3 : 6);
        }
  });
});
