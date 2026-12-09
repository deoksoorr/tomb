import { beforeAll, describe, expect, it, vi } from "vitest";

// 11/30 운영자: 자동 채집 일터(발굴 현장·채석장·약초 텃밭)에서 눈덩이에 맞으면 자동 채집이 꺼졌다.
// 일터 자리는 서 있기 상태라 snowPush가 몇 px 밀었고, WorkZones가 「자리에서 4px 넘게 벗어남」으로 보고 자리를 놓았다.
// → 일터 자리에 선 동안(holdPlace)은 밀리지 않는다. 그냥 서 있는 사람은 그대로 살짝 밀린다.

vi.mock("phaser", () => ({}));
vi.mock("./AvatarView", () => ({
  SIT_CHAIR_LIFT: 0,
  AvatarView: class {
    ridingOn = null;
    sprite = {
      scene: {} as unknown,
      x: 0,
      y: 0,
      width: 16,
      height: 20,
      originX: 0.5,
      originY: 0.95,
      body: { setSize() {}, setOffset() {}, setCollideWorldBounds() {} },
    };
    setStaff() {}
    setDexBadge() {}
    setChamp() {}
    setKingKey() {}
    setMgr() {}
    setSprout() {}
    // 12/1 요리 꾸미기 버프 (Player가 내 버프를 건다)
    setCook() {}
    changeLook() {}
    destroy() {}
  },
}));

type P = { holdPlace: boolean; snowPush(ux: number, uy: number, now: number): void; destroy(): void };
let Player: new (scene: unknown, atlas: unknown, x: number, y: number, color: string, name: string, body?: string) => P;

beforeAll(async () => {
  ({ Player } = (await import("./Player")) as unknown as { Player: typeof Player });
});

const scene = { physics: { add: { existing() {} } } };
/** 밀리는 속도 (private — 다음 update에서 이만큼 움직인다) */
const push = (p: P) => {
  const q = p as unknown as { pushVx: number; pushVy: number };
  return Math.hypot(q.pushVx, q.pushVy);
};

describe("눈덩이에 맞아 밀리기 (Player.snowPush)", () => {
  it("그냥 서 있으면 날아온 쪽으로 살짝 밀린다", () => {
    const p = new Player(scene, {}, 0, 0, "#9fc5a8", "나");
    p.snowPush(1, 0, 10_000);
    expect(push(p)).toBeGreaterThan(0);
    p.destroy();
  });

  it("자동 채집 일터 자리에 선 동안(holdPlace)은 몇 번을 맞아도 밀리지 않는다", () => {
    const p = new Player(scene, {}, 0, 0, "#9fc5a8", "나");
    p.holdPlace = true;
    for (const [i, [ux, uy]] of [[1, 0], [-1, 0], [0, 1], [0, -1], [3, 4]].entries()) p.snowPush(ux, uy, 10_000 + i * 2_000);
    expect(push(p)).toBe(0);
    p.destroy();
  });

  it("자리에서 물러나면(holdPlace 끔) 다시 평소처럼 밀린다", () => {
    const p = new Player(scene, {}, 0, 0, "#9fc5a8", "나");
    p.holdPlace = true;
    p.snowPush(1, 0, 10_000);
    p.holdPlace = false;
    p.snowPush(0, 1, 12_000);
    expect(push(p)).toBeGreaterThan(0);
    p.destroy();
  });
});
