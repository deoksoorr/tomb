import { afterEach, describe, expect, it } from "vitest";
import { AV_H, AV_W, avatarFrameGrid, setAvatarEdgeGuard } from "./avatar";
import { bare, BODIES, COLOR, edgeTouches, LINE, slotCase, VIEWS } from "./avatarEdgeCheck";

// 11/28 꾸미기 잘림 검사 — 등 + 칸 둘레 지킴 자체 (규칙·뺀 것은 avatarEdgeCheck.ts. 머리·손·목·옷은 avatarEdgeHead·Hand·Wear.test.ts)

afterEach(() => setAvatarEdgeGuard(true));

describe("11/28 꾸미기는 아바타 칸 둘레 1px에 닿지 않는다 (등 · 지킴)", () => {
  it("기본색 외곽선 색이 검사 기준과 같고, 몸이 16가지 이상이다", () => {
    expect([...bare("hood", "down", 0).px].some((v) => (v & 255) === 255 && v >>> 8 === LINE)).toBe(true);
    expect(BODIES.length).toBeGreaterThanOrEqual(16);
  });

  const cpack = slotCase(["pack"]);
  it(cpack.title, () => {
    expect(cpack.count).toBeGreaterThan(0);
    expect(cpack.run().slice(0, 12)).toEqual([]);
  }, 300_000); // 12/12 몸 23종 · 하이엔드 70점까지 — 전체 시험과 함께 돌면 2분을 넘긴다

  it("보고된 자리: 털 달린 빨간 망토 · 캐멀 롱코트 · 무릎까지 롱패딩 — 이불 유령 손 흔들기·환호에서 둘레에 천이 없다", () => {
    for (const id of ["xm_cape", "kd_coat", "sc_padding"])
      for (const view of VIEWS)
        for (let col = 23; col <= 26; col++) expect(edgeTouches(avatarFrameGrid("sheet", view, col, COLOR, [id]), bare("sheet", view, col)), `${id} ${view}/${col}`).toEqual([]);
  });

  it("지킴은 둘레와 바로 안쪽 한 줄만 바꾸고, 둘레에 안 닿는 프레임은 한 픽셀도 안 바꾼다", () => {
    const diff = (id: string, body: string, view: (typeof VIEWS)[number], col: number) => {
      setAvatarEdgeGuard(false);
      const a = avatarFrameGrid(body, view, col, COLOR, [id]);
      setAvatarEdgeGuard(true);
      const b = avatarFrameGrid(body, view, col, COLOR, [id]);
      const at: [number, number][] = [];
      for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) at.push([i % AV_W, Math.floor(i / AV_W)]);
      return at;
    };
    // 지금 닿는 프레임(이불 유령 손 흔들기 + 빨간 망토): 지킴이 있어야 통과한다
    setAvatarEdgeGuard(false);
    expect(edgeTouches(avatarFrameGrid("sheet", "down", 23, COLOR, ["xm_cape"]), bare("sheet", "down", 23)).length).toBeGreaterThan(0);
    setAvatarEdgeGuard(true);
    expect(diff("xm_cape", "sheet", "down", 23).length).toBeGreaterThan(0);
    for (const id of ["xm_cape", "sc_padding", "hand_mug", "kd_coat", "hat_cap"])
      for (const body of ["sheet", "king", "vendor", "cat", "hood", "umbrella"])
        for (const view of VIEWS)
          for (const col of [0, 6, 15, 21, 23, 25])
            for (const [x, y] of diff(id, body, view, col)) expect(Math.min(x, AV_W - 1 - x, y, AV_H - 1 - y), `${id} ${body}/${view}/${col} ${x},${y}`).toBeLessThanOrEqual(1);
    // 안 닿는 프레임은 그대로
    expect(diff("xm_cape", "hood", "down", 0)).toEqual([]);
    expect(diff("kd_coat", "hood", "side", 2)).toEqual([]);
    expect(diff("sc_padding", "hood", "up", 0)).toEqual([]);
  });

  it("꾸미기 없는 맨몸은 지킴이 건드리지 않는다 (넓은 외형·등급 테·매달리기·그네 줄은 몸 그림 그대로)", () => {
    for (const body of BODIES)
      for (const view of VIEWS)
        for (const col of [0, 15, 21, 23]) {
          setAvatarEdgeGuard(false);
          const a = avatarFrameGrid(body, view, col, COLOR, []);
          setAvatarEdgeGuard(true);
          expect([...avatarFrameGrid(body, view, col, COLOR, []).px], `${body}/${view}/${col}`).toEqual([...a.px]);
        }
  });
});
