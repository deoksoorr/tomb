import { describe, expect, it } from "vitest";
import { applyRpgGifts } from "./giftDeliver";
import { GEAR } from "./rpg/catalog";
import { GEAR_INV_MAX, gearCount, normalize } from "./rpg/character";
import { SG_INV_MAX } from "./rpg/setGear";

// 12/12 선물 대기 칸 → 사냥 캐릭터 (순수 함수): 자리만큼만 넣고 남은 건 대기 칸에 둔다, 재화는 상한에서 자른다
describe("applyRpgGifts", () => {
  const r = () => 0.5;
  it("장비 가방이 차면 들어간 만큼만 빼고, 물약은 한 종류 99개까지", () => {
    const s0 = normalize(null);
    const room = GEAR_INV_MAX - gearCount(s0);
    const id = GEAR[1].id;
    const out = applyRpgGifts({ ...s0, potions: { ...s0.potions, p_coffee: 97 } }, { [`g:${id}`]: room + 3, "p:p_coffee": 5 }, r);
    expect(out.took).toEqual({ [`g:${id}`]: room, "p:p_coffee": 2 });
    expect(gearCount(out.state)).toBe(GEAR_INV_MAX);
    expect(out.state.potions.p_coffee).toBe(99);
    expect(out.state.bought[id] ?? 0).toBe(0);
  });
  it("세트 장비는 고른 세트·부위·직급으로 굴리고 세트 가방만큼만, 재료·인장·비늘은 상한에서 잘라 다 뺀다", () => {
    const s0 = normalize(null);
    const out = applyRpgGifts(s0, { "sg:123": 2, "sg:411": 1, "m:m_prot": 200_000, sl: 20_000, fs: 3 }, r);
    expect(out.took).toEqual({ "sg:123": 2, "sg:411": 1, "m:m_prot": 200_000, sl: 20_000, fs: 3 });
    expect(out.state.sg?.filter((c) => c.startsWith("s123.")).length).toBe(2);
    expect(out.state.sg?.filter((c) => c.startsWith("s411.")).length).toBe(1);
    expect(out.state.mats?.prot).toBe(99_999);
    expect(out.state.dp?.sl).toBe(9_999);
    expect(out.state.dp?.fs).toBe(3);
    const full = { ...s0, sg: Array.from({ length: SG_INV_MAX }, () => out.state.sg![0]) };
    expect(applyRpgGifts(full, { "sg:123": 1 }, r).took).toEqual({});
  });
});
