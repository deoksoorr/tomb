import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AVATAR_BODIES, isDyeableCosmetic, isShopListed, ITEMS, itemById, PERMANENT_MULTIPLIER, permanentPrice } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarColorSpec, avatarFrameGrid, lookKey, setAvatarEdgeGuard, SPRITE_COSMETICS } from "./avatar";
import { GEAR_DYE_REGIONS } from "./gearDye";
import { hasItemIcon } from "./itemIcons";
import { CLIP, GEAR9, OFFICE_WEAR_TONES } from "./officeWearGear";
import { SEASON_SHEET_IDS, seasonGearIcon } from "./seasonSetGear";

// 11/29 잡화점 「옷」 겨울 출근룩 여섯 벌 (officeWearGear.ts): 카탈로그·값(영구 ×4)·그림·아이콘·염색 묶음,
// 잘림 (칸 둘레 지킴 끔 — 17몸 × 앞·옆·뒤 × 28열, 1px 여백 · 원래 꾸미기와 겹쳐 입어도), 염색은 천만 바뀐다.

const IDS = ["wo_vest", "wo_cardi", "wo_duffle", "wo_chester", "wo_turtle", "wo_ceo"];
const DAY = [1200, 1400, 1600, 1800, 2000, 2400]; // 12/18 ×2 (옛 값 600~1,200 = tierPrice)
const COLOR = "#9fb8d8";
// 12/12 하이엔드 외형 6종(BOUTIQUE_BODIES)까지 모든 몸 (운영자 규칙: 코디는 모든 몸 × 방향 × 프레임 잘림 0)
const BODIES = AVATAR_BODIES.map((b) => b.id);
const VIEWS = ["down", "side", "up"] as const;
const WATER = 0xcfe8f4;

describe("겨울 출근룩 여섯 벌 — 카탈로그", () => {
  it("옷 칸 잡화점 꾸미기: 24시간 값 1,200~2,400P (12/18 ×2) · 영구 = ×4 (4,800~9,600P) · 염색 · 능력치 없음 · 잡화점 옷(wr_*) 바로 뒤에 모여 있다", () => {
    IDS.forEach((id, i) => {
      const it = itemById(id)!;
      expect(it, id).toBeTruthy();
      expect(it.kind, id).toBe("cosmetic");
      expect(it.slot, id).toBe("back");
      expect(it.price, id).toBe(DAY[i]);
      expect(isShopListed(it), id).toBe(true);
      expect(permanentPrice(id), id).toBe(DAY[i] * PERMANENT_MULTIPLIER);
      expect(isDyeableCosmetic(id), id).toBe(true);
      expect(it.grade, id).toBeUndefined();
      expect(id.length, `${id} 착용 증서 길이`).toBeLessThanOrEqual(10);
      expect(it.desc.length, id).toBeGreaterThan(10);
    });
    const order = ITEMS.map((i) => i.id);
    const at = order.indexOf("wr_coat");
    expect(order.slice(at + 1, at + 1 + IDS.length)).toEqual(IDS);
    expect(new Set(ITEMS.filter((i) => IDS.includes(i.id)).map((i) => i.name)).size).toBe(IDS.length);
  });

  it("시트·아이콘·염색 묶음에 모두 있다 (gearDye 묶음 = 그림 천 4톤)", () => {
    expect(Object.keys(GEAR9)).toEqual(IDS);
    for (const id of IDS) {
      expect(SEASON_SHEET_IDS, id).toContain(id);
      expect(SPRITE_COSMETICS as readonly string[], id).toContain(id);
      expect(lookKey([id])).toBe(id);
      expect(hasItemIcon(id), id).toBe(true);
      const icon = seasonGearIcon(id)!;
      expect([icon.w, icon.h]).toEqual([16, 16]);
      expect(icon.px.filter((v) => v & 255).length, id).toBeGreaterThan(80);
      const region = GEAR_DYE_REGIONS[id];
      expect(region?.colors, id).toEqual(OFFICE_WEAR_TONES[id]);
      expect(region?.main, id).toBe(OFFICE_WEAR_TONES[id][1]);
    }
  });
});

describe("겨울 출근룩 여섯 벌 — 그림", () => {
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));

  /** look 프레임이 base 프레임과 달라진 불투명 칸이 칸 둘레 1px에 닿는지 + 칸 밖이라 버린 칠 */
  function clipFails(look: string[], base: string[]): string[] {
    const fails: string[] = [];
    for (const body of BODIES)
      for (const view of VIEWS)
        for (let col = 0; col < AV_COLS; col++) {
          const b = avatarFrameGrid(body, view, col, COLOR, base);
          CLIP.drops.length = 0;
          CLIP.soft = 0;
          const g = avatarFrameGrid(body, view, col, COLOR, look);
          if (CLIP.drops.length || CLIP.soft) fails.push(`${body}/${view}/${col} 버린 칠 ${CLIP.drops.length + CLIP.soft}`);
          let wl = -1;
          for (let y = 0; y < AV_H && wl < 0; y++) for (let x = 0; x < AV_W; x++) if (g.get(x, y) & 255 && g.get(x, y) >>> 8 === WATER) { wl = y; break; }
          for (let y = 0; y < AV_H; y++)
            for (let x = 0; x < AV_W; x++) {
              if (x > 0 && x < AV_W - 1 && y > 0 && y < AV_H - 1) continue;
              const v = g.get(x, y);
              if ((v & 255) < 128 || v === b.get(x, y) || v >>> 8 === WATER || (wl >= 0 && (y === wl || y === wl + 1))) continue;
              // 원래 꾸미기(털 달린 빨간 망토)가 이미 칸 끝까지 칠한 칸의 색만 바뀐 것은 이 옷이 칸을 넘은 게 아니다
              if (base.length && b.get(x, y) & 255) continue;
              fails.push(`${body}/${view}/${col} (${x},${y})`);
            }
        }
    return fails;
  }
  for (const id of IDS)
    it(`${id}: 17몸 × 앞·옆·뒤 × 28열 — 칸 둘레 1px에 닿지 않고 버린 칠도 없다 (산타 모자·리본 목도리·배낭 / 빨간 망토·넥타이와 겹쳐도)`, () => {
      expect(clipFails([id], [])).toEqual([]);
      expect(clipFails(["hat_santa", "xm_scarf", id, "back_backpack"], ["hat_santa", "xm_scarf", "back_backpack"])).toEqual([]);
      expect(clipFails([id, "xm_cape", "neck_tie"], ["xm_cape", "neck_tie"])).toEqual([]);
    }, 300_000);

  it("두건·키다리·동글이 앞·옆·뒤 모두 옷이 보이고, 여섯 벌을 같은 색으로 칠해도 서로 갈린다 (두건 앞 10칸 이상 차이)", () => {
    for (const body of ["hood", "tall", "round"])
      for (const view of VIEWS) {
        const bare = [...avatarFrameGrid(body, view, 0, COLOR, []).px];
        for (const id of IDS) {
          const px = [...avatarFrameGrid(body, view, 0, COLOR, [id]).px];
          expect(px.filter((v, i) => v !== bare[i]).length, `${id} ${body} ${view}`).toBeGreaterThanOrEqual(view === "down" || body !== "round" ? 12 : 6);
        }
      }
    const spec = (id: string) => avatarColorSpec(COLOR, { items: { [id]: "#3a6ad8" } });
    const fr = IDS.map((id) => [...avatarFrameGrid("hood", "down", 0, spec(id), [id]).px]);
    for (let a = 0; a < IDS.length; a++)
      for (let b = a + 1; b < IDS.length; b++) expect(fr[a].filter((v, i) => v !== fr[b][i]).length, `${IDS[a]} vs ${IDS[b]}`).toBeGreaterThanOrEqual(10);
  });

  it("염색: 천 4톤만 바뀌고 셔츠·넥타이·토글·머플러·터틀넥·금단추 같은 장식 색은 그대로 남는다", () => {
    for (const id of IDS)
      for (const body of ["hood", "tall"])
        for (const view of VIEWS) {
          const plain = [...avatarFrameGrid(body, view, 0, COLOR, [id]).px];
          const dyed = [...avatarFrameGrid(body, view, 0, avatarColorSpec(COLOR, { items: { [id]: "#d83a3a" } }), [id]).px];
          const tones = new Set<number>(OFFICE_WEAR_TONES[id]);
          let cloth = 0;
          plain.forEach((v, i) => {
            if (!(v & 255)) return;
            if (tones.has(v >>> 8)) {
              cloth++;
              expect(dyed[i], `${id} ${body} ${view} 천 칸 ${i}`).not.toBe(v);
            } else if (v >>> 8 !== 0x21242c) expect(dyed[i], `${id} ${body} ${view} 장식 칸 ${i}`).toBe(v);
          });
          expect(cloth, `${id} ${body} ${view} 천 칸 수`).toBeGreaterThan(6);
        }
  });
});
