import { describe, expect, it } from "vitest";
import {
  MAP_CARD_PLACES,
  MAP_CARD_THEMES,
  MAP_CARD_TIMING,
  MAP_CARD_TIMING_SHORT,
  mapCardArt,
  mapCardFade,
  mapCardScale,
} from "./mapCardArt";

describe("12/10 맵 이름 카드 시간·배율", () => {
  it("나타나기 → 머물기 → 사라지기, 내려오기는 들어올 때만", () => {
    const T = MAP_CARD_TIMING;
    expect(mapCardFade(0, T)).toMatchObject({
      alpha: 0,
      dy: T.drop,
      done: false,
    });
    expect(mapCardFade(T.fadeIn / 2, T).alpha).toBeCloseTo(0.5);
    expect(mapCardFade(T.fadeIn, T)).toMatchObject({ alpha: 1, dy: 0 });
    expect(mapCardFade(T.fadeIn + T.hold + T.fadeOut / 2, T).alpha).toBeCloseTo(
      0.5,
    );
    expect(mapCardFade(T.fadeIn + T.hold + T.fadeOut, T).done).toBe(true);
    expect(mapCardFade(-0.1, T).alpha).toBe(0);
    const S = MAP_CARD_TIMING_SHORT;
    expect(S.fadeIn + S.hold + S.fadeOut).toBeLessThan(
      T.fadeIn + T.hold + T.fadeOut,
    );
  });

  it("배율: 줌 반올림 정수 배, 폰 폭에서 넘치면 줄임", () => {
    expect(mapCardScale(3, 140, 1280)).toBe(3);
    expect(mapCardScale(2.6, 140, 1280)).toBe(3);
    expect(mapCardScale(2, 140, 390)).toBe(2);
    expect(mapCardScale(3, 140, 390)).toBe(2);
    const s = mapCardScale(2, 400, 390);
    expect(s).toBeLessThan(1);
    expect(400 * s).toBeLessThanOrEqual(390 - 24);
  });

  it("판 폭은 글자 폭을 따라 넓어져요", () => {
    expect(mapCardArt(200, "openSea").g.w).toBeGreaterThan(
      mapCardArt(60, "openSea").g.w,
    );
  });

  it("맵에 들어설 때 이름: 시안 문구 · 맵마다 다른 색", () => {
    expect(MAP_CARD_PLACES.village).toEqual({ title: "기억숲 마을", sub: "기억이 머무는 숲속 마을", theme: "village" });
    expect(MAP_CARD_PLACES.harbor).toEqual({ title: "달물결 포구", sub: "달빛 물결이 닿는 바닷가", theme: "harbor" });
    expect(MAP_CARD_PLACES.camp).toEqual({ title: "언젠가 캠핑장", sub: "언젠가 꼭 가 보고 싶던 숲", theme: "camp" });
    const themes = Object.values(MAP_CARD_PLACES).map((p) => p.theme);
    expect(new Set(themes).size).toBe(themes.length);
    for (const t of themes) expect(MAP_CARD_THEMES[t]).toBeDefined();
  });

  it("폰(390px)에서도 2배로 들어가요 (갈무리9 10px: 한글 10px · 빈칸 4px쯤)", () => {
    for (const p of Object.values(MAP_CARD_PLACES)) {
      const spaces = p.sub.split(" ").length - 1;
      const w = mapCardArt((p.sub.length - spaces) * 10 + spaces * 4, p.theme).g.w;
      expect(mapCardScale(2.5, w, 390)).toBe(2);
    }
  });
});
