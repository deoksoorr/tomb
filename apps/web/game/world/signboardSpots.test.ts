import { describe, expect, it } from "vitest";
import { campFurnitureColliders, campGroundKind, campStandable, campStaticColliders, CAMP_TREES, inStream, LAMPS, SITES } from "../camp/campLayout";
import { TIDE_HIGH_Y, SEA_SCOPES } from "@tomb/protocol";
import { SEA_DECOR, SEA_INTERACTABLES, SEA_TREES, seaFurnitureColliders, seaStandable, seaStaticColliders } from "../sea/seaLayout";
import { allFurnitureColliders, allProps, inWater, interactables, standable, staticColliders } from "./layout";
import { statuePlan } from "./statuePlazaLayout";
import { SIGN_H, SIGN_LEG, SIGN_ROOF, signboardBox, signboardColliders, SIGNBOARD_SPOTS, signboardTalkAt } from "./signboardSpots";

// 12/17 맵 전광판 자리 점검: 다른 충돌과 안 겹침 · 다리가 물·길 위가 아님 · 말 걸기 자리에 설 수 있음 · 판 둘레로 지나갈 수 있음 · 가리는 나무·장식 없음

type R = { x: number; y: number; w: number; h: number };
const hit = (a: R, b: R) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const same = (a: R, b: R) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const others = (all: R[], mine: R[]) => all.filter((r) => !mine.some((m) => same(m, r)));

describe("마을 (기부 동상 앞)", () => {
  const mine = signboardColliders("village");
  it("받침이 다른 충돌과 겹치지 않고 물 밖에 있다", () => {
    const rest = others([...staticColliders(), ...allFurnitureColliders()], mine);
    for (const m of mine) {
      expect(rest.filter((r) => hit(m, r))).toEqual([]);
      for (const [x, y] of [[m.x, m.y], [m.x + m.w, m.y + m.h]]) expect(inWater(x, y)).toBe(false);
    }
  });
  it("동상 받침·화로·화분을 가리지 않는다 (판 위 끝이 화로·화분 발보다 아래)", () => {
    const plan = statuePlan()!;
    const box = signboardBox("village");
    for (const b of [...plan.braziers, ...plan.pots]) if (b.x > box.x && b.x < box.x + box.w) expect(box.y).toBeGreaterThanOrEqual(b.y);
    for (const p of plan.pedestals) expect(box.y).toBeGreaterThan(p.y);
  });
  it("말 걸기 자리가 마을 목록에 있고 그 둘레에 설 수 있다 · 광장에서 다리로 가는 길이 열려 있다", () => {
    expect(interactables().some((o) => o.id === "portal:signboard")).toBe(true);
    const t = signboardTalkAt("village");
    expect([standable(t.x, t.y - 8), standable(t.x - 20, t.y - 10), standable(t.x + 20, t.y - 10)].some(Boolean)).toBe(true);
    // 판 오른쪽 끝 ~ 다리 난간 사이 · 판 뒤(광장 앞 띠)
    for (const x of [700, 712, 720]) expect(standable(x, 672)).toBe(true);
    for (const x of [640, 664, 690]) expect(standable(x, 664)).toBe(true);
  });
});

describe("바닷가 (매점 앞 선착장 망원경 아래)", () => {
  const mine = signboardColliders("sea");
  const s = SIGNBOARD_SPOTS.sea;
  it("받침이 다른 충돌과 겹치지 않고 만조에도 물 밖이다", () => {
    const rest = others([...seaStaticColliders(), ...seaFurnitureColliders()], mine);
    for (const m of mine) {
      expect(rest.filter((r) => hit(m, r))).toEqual([]);
      expect(m.y + m.h).toBeLessThan(TIDE_HIGH_Y - 4);
    }
  });
  it("선착장 망원경 바로 아래 (판 위 끝이 망원경 발보다 아래 · 판 가로 안에 망원경)", () => {
    const scope = SEA_SCOPES.find((p) => p.id === "scope:pier")!;
    const box = signboardBox("sea");
    expect(box.y).toBeGreaterThanOrEqual(scope.y);
    expect(scope.x).toBeGreaterThan(box.x);
    expect(scope.x).toBeLessThan(box.x + box.w);
  });
  it("판 앞을 가리는 나무·장식이 없고 다른 말 걸기 자리와 안 겹친다", () => {
    const box = signboardBox("sea");
    const inBox = (p: { x: number; y: number }) => p.x > box.x - 8 && p.x < box.x + box.w + 8 && p.y > box.y && p.y < box.y + box.h + 14;
    expect(SEA_TREES.filter((t) => t.y > 60 && inBox(t))).toEqual([]);
    expect(SEA_DECOR.filter(inBox)).toEqual([]);
    const t = signboardTalkAt("sea");
    expect(SEA_INTERACTABLES.filter((o) => Math.hypot(o.x - t.x, o.y - t.y) < o.r + 30)).toEqual([]);
  });
  it("말 걸기 자리에 설 수 있고 판 둘레(선착장 머리 · 화로 앞)로 지나갈 수 있다", () => {
    const t = signboardTalkAt("sea");
    expect(seaStandable(t.x, t.y)).toBe(true);
    expect(t.y).toBeLessThan(TIDE_HIGH_Y);
    for (let x = 896; x <= 960; x += 8) expect(seaStandable(x, s.y - 20)).toBe(true);
    for (let y = 470; y <= 540; y += 8) expect(seaStandable(860, y)).toBe(true);
  });
});

describe("캠핑장 (폭포 앞)", () => {
  const mine = signboardColliders("camp");
  const s = SIGNBOARD_SPOTS.camp;
  it("받침이 다른 충돌과 겹치지 않고 계곡·소 밖이다", () => {
    const rest = others([...campStaticColliders(), ...campFurnitureColliders()], mine);
    for (const m of mine) {
      expect(rest.filter((r) => hit(m, r))).toEqual([]);
      expect(inStream(m.x, m.y)).toBe(false);
      expect(["pool", "water", "river"]).not.toContain(campGroundKind(m.x + 3, m.y + 1));
    }
  });
  it("카라반 터·가로등·나무와 겹치지 않는다", () => {
    const box = signboardBox("camp");
    for (const site of SITES) expect(hit(box, site.lot)).toBe(false);
    for (const l of LAMPS) expect(hit(box, { x: l.x - 2, y: l.y - 30, w: 4, h: 30 })).toBe(false);
    expect(CAMP_TREES.filter((t) => hit(box, { x: t.x - 10, y: t.y - 30, w: 20, h: 30 }))).toEqual([]);
  });
  it("말 걸기 자리에 설 수 있고 폭포 다리 동쪽 끝에서 판 뒤로 지나갈 수 있다", () => {
    const t = signboardTalkAt("camp");
    expect(campStandable(t.x, t.y)).toBe(true);
    for (const x of [690, 712, 735]) expect(campStandable(x, s.y - 10)).toBe(true);
  });
});

it("판 높이: 차양 + 판 + 다리 = 44 (시안 그대로)", () => {
  expect(SIGN_ROOF + SIGN_H + SIGN_LEG).toBe(44);
  expect(allProps().length).toBeGreaterThan(0);
});
