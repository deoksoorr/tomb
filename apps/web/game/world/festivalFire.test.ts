import { describe, expect, it, vi } from "vitest";

// 11/29 긴급 의뢰 축제 금빛 모닥불 (마을·바닷가·캠핑장·캠핑장 집 마당 불이 같이 쓴다)

vi.mock("phaser", () => ({
  BlendModes: { ADD: 1 },
  GameObjects: { Events: { DESTROY: "destroy" } },
  Scenes: { Events: { SHUTDOWN: "shutdown" } },
}));
vi.mock("../assets/manifest", () => ({ TEX: { spark: "spark", glow: "glow" } }));
vi.mock("../config", () => ({ DEPTH: { lights: 100 } }));

import { FEST_FLAME_TINT, FEST_LIGHT_TINT, festFires, FestivalFires } from "./festivalFire";

/** 무엇을 불러도 자기를 돌려주는 가짜 그림 (만든 것·지운 것을 센다) */
function fakeScene() {
  const made: { destroyed: boolean; visible: boolean; active: boolean }[] = [];
  const obj = () => {
    const o = {
      destroyed: false,
      visible: true,
      active: true,
      setBlendMode: () => o,
      setTint: () => o,
      setScale: () => o,
      setAlpha: () => o,
      setDepth: () => o,
      setVisible: (v: boolean) => ((o.visible = v), o),
      setActive: (v: boolean) => ((o.active = v), o),
      explode: () => undefined,
      destroy: () => void (o.destroyed = true),
    };
    made.push(o);
    return o;
  };
  const events = new Map<string, () => void>();
  const scene = {
    add: { particles: obj, image: obj },
    tweens: { add: () => ({ remove: () => undefined }) },
    time: { addEvent: () => ({ remove: () => undefined }) },
    events: { once: (k: string, fn: () => void) => events.set(k, fn) },
  };
  return { scene: scene as never, made, events };
}

function flame() {
  const ev = new Map<string, () => void>();
  const s = {
    scene: {},
    visible: true,
    tint: [] as number[],
    setTint: (...t: number[]) => ((s.tint = t), s),
    clearTint: () => ((s.tint = []), s),
    once: (k: string, fn: () => void) => ev.set(k, fn),
    destroy: () => ev.get("destroy")?.(),
  };
  return s;
}

describe("FestivalFires", () => {
  it("켜면 불꽃·빛이 금색 + 빛 1.5배, 끄면 원래대로", () => {
    const { scene, made } = fakeScene();
    const ff = new FestivalFires(scene, false);
    const fl = flame();
    const light = { scale: 2, tint: 0xffa048 };
    ff.add({ flames: [fl as never], lights: [light], x: 0, y: 0 });
    expect(made).toHaveLength(0); // 축제 전엔 아무것도
    ff.set(true);
    expect(fl.tint).toEqual([FEST_FLAME_TINT.top, FEST_FLAME_TINT.top, FEST_FLAME_TINT.bottom, FEST_FLAME_TINT.bottom]);
    expect(light).toEqual({ scale: 3, tint: FEST_LIGHT_TINT });
    expect(made.length).toBeGreaterThan(0); // 금가루·후광·바닥 빛·터짐
    ff.set(false);
    expect(fl.tint).toEqual([]);
    expect(light).toEqual({ scale: 2, tint: 0xffa048 });
    expect(made.every((o) => o.destroyed)).toBe(true);
  });

  it("축제 중에 그린 불(판 바뀜·집 다시 그림)은 바로 금빛, 불꽃이 지워지면 얹은 것도 치운다", () => {
    const { scene, made } = fakeScene();
    const ff = new FestivalFires(scene, false);
    ff.set(true);
    const fl = flame();
    ff.add({ flames: [fl as never], x: 0, y: 0 });
    expect(fl.tint.length).toBe(4);
    fl.destroy();
    expect(made.every((o) => o.destroyed)).toBe(true);
    ff.set(false);
    ff.set(true);
    expect(made.filter((o) => !o.destroyed)).toHaveLength(0); // 지운 불은 다시 꾸미지 않는다
  });

  it("아궁이처럼 불꽃 색만 (빛 크기·후광 없음)", () => {
    const { scene, made } = fakeScene();
    const ff = new FestivalFires(scene, false);
    const light = { scale: 1, tint: 0xff8040 };
    ff.add({ flames: [flame() as never], lights: [light], x: 0, y: 0, tintOnly: true });
    ff.set(true);
    expect(light).toEqual({ scale: 1, tint: FEST_LIGHT_TINT });
    expect(made).toHaveLength(0);
  });

  it("불꽃이 숨으면(컬링·낮에 꺼진 바닷가 불) 얹은 것도 숨기고 입자를 멈춘다", () => {
    const { scene, made } = fakeScene();
    const ff = new FestivalFires(scene, false);
    const fl = flame();
    fl.visible = false;
    ff.add({ flames: [fl as never], x: 0, y: 0 });
    ff.set(true);
    expect(made.every((o) => !o.visible)).toBe(true);
    fl.visible = true;
    ff.sync();
    expect(made.every((o) => o.visible && o.active)).toBe(true);
  });

  it("장면마다 하나, 장면이 끝나면 비운다 (캠핑장·바닷가 장면은 여행마다 다시 쓴다)", () => {
    const { scene, events } = fakeScene();
    const a = festFires(scene);
    expect(festFires(scene)).toBe(a);
    a.set(true);
    events.get("shutdown")?.();
    expect(a.festival).toBe(false);
    const b = festFires(scene);
    expect(b).not.toBe(a);
    expect(b.festival).toBe(false);
  });
});
