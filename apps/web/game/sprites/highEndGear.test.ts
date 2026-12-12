import { describe, expect, it } from "vitest";
import { BOUTIQUE_SETS, boutiqueIds, boutiquePrice, isDyeableCosmetic, isShopListed, ITEMS, itemById, PERMANENT_MULTIPLIER } from "@tomb/protocol";
import { AV_COLS, avatarColorSpec, avatarFrameGrid, lookKey, SPRITE_COSMETICS } from "./avatar";
import { GEAR_DYE_REGIONS } from "./gearDye";
import { HE_BACK_IDS, HE_DYE, HE_ITEMS } from "./highEndGear";
import { BODIES, clipFails, COLOR, VIEWS } from "./highEndClip";
import { hasItemIcon } from "./itemIcons";
import { SEASON_SHEET_IDS, seasonGearOf, seasonGearIcon } from "./seasonSetGear";

// 12/12 하이엔드 코디 70점 (바닷가 hs_* · 캠핑장 hc_* — highEndGear.ts): 카탈로그·값·그림·아이콘·염색 묶음·그리는 순서.
// 잘림은 highEndClipSea·highEndClipCamp.test.ts (17몸 × 앞·옆·뒤 × 28열).

/** 시트에 그리는 70점 (12/12 오라·발자국 14점은 highEndFx.test) */
// 12/12 부티크 펫·탈것(slot pet — boutiquePets.test)은 코디 시트 밖
const ALL = ITEMS.filter((i) => i.boutique && i.slot !== "aura" && i.slot !== "feet" && i.slot !== "pet").map((i) => i.id);
const sheetIds = (map: "sea" | "camp") => boutiqueIds(map).filter((id) => ALL.includes(id));
/** 영구 값 (운영자 확정: 목 10,000 · 모자 12,000 · 손·등 15,000 · 옷 20,000 · 벌마다 프리미엄 한 점 25,000~30,000) */
const PERM: Record<string, number> = { neck: 10_000, head: 12_000, hand: 15_000, pack: 15_000, back: 20_000 };

describe("하이엔드 코디 — 카탈로그", () => {
  it("바닷가 35 · 캠핑장 35, 한 벌 다섯 점(머리·옷·목·손·등) 여섯 벌씩 + 낱개 다섯", () => {
    expect(ALL.length).toBe(70);
    expect(sheetIds("sea").length).toBe(35);
    expect(boutiqueIds("sea").filter((id) => itemById(id)?.slot !== "pet").every((id) => id.startsWith("hs_"))).toBe(true);
    expect(sheetIds("camp").length).toBe(35);
    expect(boutiqueIds("camp").filter((id) => itemById(id)?.slot !== "pet").every((id) => id.startsWith("hc_"))).toBe(true);
    for (const map of ["sea", "camp"] as const) {
      const sets = BOUTIQUE_SETS.filter((s) => s.map === map);
      expect(sets.length).toBe(6);
      for (const s of sets) {
        expect(s.items.map((id) => itemById(id)?.slot)).toEqual(["head", "back", "neck", "hand", "pack"]);
        for (const id of s.items) expect(itemById(id)?.boutiqueSet, id).toBe(s.id);
        // 벌마다 프리미엄(전설) 한 점
        expect(s.items.filter((id) => itemById(id)?.grade === "legend").length, s.id).toBe(1);
      }
      const inSets = new Set(sets.flatMap((s) => s.items));
      expect(sheetIds(map).filter((id) => !inSets.has(id)).length).toBe(5);
    }
  });

  it("영구로만 · 값은 부위대로 (프리미엄은 25,000~30,000) · 상점 목록 밖 · 손 칸 말고는 기본 염색 · 착용 증서 길이", () => {
    const longest = new Map<string, number>();
    for (const i of ITEMS) if (i.kind === "cosmetic" && i.slot && !i.boutique) longest.set(i.slot, Math.max(longest.get(i.slot) ?? 0, i.id.length));
    for (const id of ALL) {
      const it = itemById(id)!;
      expect(it.kind, id).toBe("cosmetic");
      expect(isShopListed(it), id).toBe(false);
      const perm = boutiquePrice(id)!;
      expect(perm, id).toBe(it.price * PERMANENT_MULTIPLIER);
      if (it.grade === "legend") {
        expect(perm, id).toBeGreaterThanOrEqual(25_000);
        expect(perm, id).toBeLessThanOrEqual(30_000);
      } else expect(perm, id).toBe(PERM[it.slot!]);
      expect(isDyeableCosmetic(id), id).toBe(it.slot !== "hand");
      expect(id.length, `${id} 착용 증서 길이`).toBeLessThanOrEqual(longest.get(it.slot!)!);
      expect(it.desc.length, id).toBeGreaterThan(10);
    }
    expect(new Set(ALL.map((id) => itemById(id)!.name)).size).toBe(70);
  });

  it("시트·아이콘·염색 묶음에 모두 있다 (gearDye 묶음 = 그림 천 4톤, 손 칸은 묶음 없음)", () => {
    expect(Object.keys(HE_ITEMS).sort()).toEqual([...ALL].sort());
    for (const id of ALL) {
      expect(SEASON_SHEET_IDS, id).toContain(id);
      expect(SPRITE_COSMETICS as readonly string[], id).toContain(id);
      expect(lookKey([id])).toBe(id);
      expect(hasItemIcon(id), id).toBe(true);
      const icon = seasonGearIcon(id)!;
      expect([icon.w, icon.h], id).toEqual([16, 16]);
      expect(icon.px.filter((v) => v & 255).length, id).toBeGreaterThan(12);
      if (itemById(id)!.slot === "hand") {
        expect(HE_DYE[id], id).toBeUndefined();
        continue;
      }
      expect(GEAR_DYE_REGIONS[id]?.colors, id).toEqual(HE_DYE[id].colors);
      expect(GEAR_DYE_REGIONS[id]?.main, id).toBe(HE_DYE[id].main);
    }
  });
});

describe("하이엔드 코디 — 그림", () => {
  it("옷은 다른 계절·골목 목 꾸미기보다 먼저 그린다 (옷 목 자리가 머리 아랫부분까지 덮어도 목걸이가 위로 보인다)", () => {
    const look = ["jw_bell", "hs_cuban", "hs_linen", "fm_pearl"];
    const order = seasonGearOf(look);
    expect(order[0]).toBe("hs_linen");
    expect(HE_BACK_IDS.has("hs_linen")).toBe(true);
    // 옷 + 목걸이: 목걸이만 입은 칸 중 목걸이 색이 옷 위에도 남는다
    for (const [outfit, neck] of [["hs_linen", "hs_cuban"], ["hc_shell", "hc_lanyard"], ["hs_neo", "hs_pearl"], ["hc_sherpa", "hc_camera"]] as const) {
      const n = [...avatarFrameGrid("hood", "down", 0, COLOR, [neck]).px];
      const bare = [...avatarFrameGrid("hood", "down", 0, COLOR, []).px];
      const both = [...avatarFrameGrid("hood", "down", 0, COLOR, [outfit, neck]).px];
      const neckPx = n.map((v, i) => (v !== bare[i] ? i : -1)).filter((i) => i >= 0);
      const kept = neckPx.filter((i) => both[i] === n[i]).length;
      expect(kept / neckPx.length, `${outfit} + ${neck}`).toBeGreaterThan(0.6);
    }
  });

  it("모든 몸에서 그 꾸미기가 보이고, 옷·모자·목은 앞·옆·뒤 모두 보인다 · 검사 프레임은 17몸 × 3 × 28", () => {
    // 손·등은 몸 뒤로 들거나 메서 상자·머그잔·튜브·왕관(담비털 망토) 몸의 한두 방향에선 가려진다 (다른 손·등 꾸미기와 같은 규칙) → 그 몸의 한 방향 이상
    for (const id of ALL) {
      const slot = itemById(id)!.slot;
      for (const body of BODIES) {
        const seen = VIEWS.filter((view) => {
          const a = avatarFrameGrid(body, view, 0, COLOR, [id]).px;
          const b = avatarFrameGrid(body, view, 0, COLOR, []).px;
          return a.some((v, i) => v !== b[i]);
        });
        if (slot === "hand" || slot === "pack") expect(seen.length, `${id} ${body}`).toBeGreaterThan(0);
        // 쉴드 선글라스는 뒤에서 머리 옆 다리만 보여 둥근 몸·이불·상자류 뒤에선 숨는다
        else if (id === "hs_shield") expect(seen, `${id} ${body}`).toContain("down");
        else expect(seen, `${id} ${body}`).toEqual([...VIEWS]);
      }
    }
    expect(clipFails([]).frames).toBe(BODIES.length * 3 * AV_COLS);
  }, 120_000);

  it("염색: 천 4톤만 바뀌고 지퍼·단추·렌즈·금속·밑창·테두리 빛 같은 장식 색은 그대로 남는다", () => {
    for (const id of ALL) {
      const r = HE_DYE[id];
      if (!r) continue;
      const tones = new Set<number>(r.colors);
      for (const body of ["hood", "tall"]) {
        let cloth = 0;
        for (const view of VIEWS) {
          const plain = [...avatarFrameGrid(body, view, 0, COLOR, [id]).px];
          const dyed = [...avatarFrameGrid(body, view, 0, avatarColorSpec(COLOR, { items: { [id]: "#d83a3a" } }), [id]).px];
          const bare = [...avatarFrameGrid(body, view, 0, COLOR, []).px];
          plain.forEach((v, i) => {
            if (!(v & 255) || v === bare[i]) return;
            if (tones.has(v >>> 8)) {
              cloth++;
              expect(dyed[i], `${id} ${body} ${view} 천 칸 ${i}`).not.toBe(v);
            } else if (v >>> 8 !== 0x21242c) expect(dyed[i], `${id} ${body} ${view} 장식 칸 ${i}`).toBe(v);
          });
        }
        // 등에 멘 패들 날처럼 앞에선 몸에 가려지는 천도 있어 앞·옆·뒤를 합쳐 센다
        expect(cloth, `${id} ${body} 천 칸 수`).toBeGreaterThan(0);
      }
    }
  }, 120_000);
});
