import { beforeAll, describe, expect, it, vi } from "vitest";
import { newCharacter } from "@/lib/rpg/character";
import { derive } from "@/lib/rpg/formulas";
import type { RpgPlay } from "@/lib/rpg/types";

// 12/6 심해 잠수 「달리기 키가 가끔 안 먹혀요」 회귀:
//  1) 달리기가 회장님 독대에만 켜져 있었다 → 심해 잠수도 Shift·폰 [달리기]로 달린다
//  2) 창(처음 보는 것 안내·멈춤 창)이 열린 사이 누른 Shift는 keys에 안 들어가, 창이 닫힌 뒤 손을 뗐다 다시 누를 때까지 달리지 않았다
//     → 키 이벤트마다 e.shiftKey로 Shift 상태를 맞춘다 (멈춤을 풀어 keys가 비워진 뒤도 같다)
//  3) Shift를 누른 채 숫자를 누르면 그 칸 자동만 켜고 꺼서 달리면서 스킬을 못 썼다 → 달릴 수 있는 판은 스킬이 나간다
// 씬은 실제로 돌리지 않고 Phaser·그리기는 가짜 (HuntScene.test와 같은 틀).

function stub(): unknown {
  const f = function () {};
  return new Proxy(f, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : stub()),
    apply: () => stub(),
    construct: () => stub() as object,
  });
}

vi.mock("phaser", () => {
  class Scene {
    constructor() {
      return new Proxy(this, { get: (t, k, r) => (k in t ? Reflect.get(t, k, r) : stub()) });
    }
  }
  return {
    Scene,
    Math: { Clamp: (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)), RandomDataGenerator: stub(), Angle: { Wrap: (a: number) => a }, Vector2: class {} },
    Display: stub(),
    BlendModes: stub(),
    Scale: { Events: { RESIZE: "resize" } },
    Scenes: { Events: { SHUTDOWN: "shutdown", DESTROY: "destroy" } },
    WEBGL: 2,
  };
});
vi.mock("./sprites", () => ({ RTEX: stub(), avFrame: () => 0, ensureFloor: () => "floor", ensureRpgTextures: () => {}, makePlayer: () => {} }));
vi.mock("./sfx", () => ({ RpgSfx: class { play() {} skill() {} synth() {} destroy() {} } }));
vi.mock("../entities/AvatarView", () => ({ AvatarView: class {} }));
vi.mock("../net/RoomPresence", () => ({ RoomPresence: class {} }));

type Key = { code: string; shiftKey: boolean; repeat?: boolean; target?: unknown; preventDefault?: () => void };
type Scene = {
  init(d: unknown): void;
  create(): void;
  step(delta: number): void;
  onKeyDown(e: Key): void;
  onKeyUp(e: Key): void;
  setPaused(p: boolean): void;
  keys: Set<string>;
  px: number;
  py: number;
  runningNow: boolean;
  auto: { on: boolean; ids: string[] };
  skillReady: Record<string, number>;
  dive: unknown;
};

let HuntScene: new () => Scene;
let dialogOpen = false;
beforeAll(async () => {
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("document", { querySelector: (q: string) => (q === "dialog[open]" && dialogOpen ? {} : null), createElement: () => stub() });
  ({ HuntScene } = (await import("./HuntScene")) as unknown as { HuntScene: new () => Scene });
});

function divePlay(): RpgPlay {
  const c = newCharacter();
  return {
    game: "hunt",
    difficulty: "hell",
    seed: 42,
    timeLimitSec: 1800,
    level: 5,
    derived: derive(5, c.stats, c.equip),
    skills: { so_lamp: 1 },
    hotbar: ["so_lamp", null, null, null, null, null],
    potions: {},
    equip: c.equip,
    noDrops: true,
    deep: { zone: "dive", dm: 1000, acct: "검수", ended: () => {} },
  };
}
const key = (code: string, shiftKey: boolean): Key => ({ code, shiftKey, target: null, preventDefault: () => {} });

function launch(): Scene {
  const scene = new HuntScene();
  scene.init({ play: divePlay(), color: "#fff", name: "검수", body: "hood", look: [], atlas: null, reduced: false, onEnd: () => {} });
  scene.create();
  dialogOpen = false;
  return scene;
}
/** 오른쪽으로 n프레임 → 움직인 거리 */
function moveRight(scene: Scene, frames = 20): number {
  const x0 = scene.px;
  for (let i = 0; i < frames; i++) scene.step(16);
  return scene.px - x0;
}

// 12/6 운영자 「심해잠수에서 달리기 기능 그냥 없애 버려」 — 달리기는 회장님 독대만
describe("심해 잠수 달리기 없음", () => {
  it("Shift를 눌러도 걷기와 같은 빠르기 (달리지 않는다)", () => {
    const scene = launch();
    expect(scene.dive).toBeTruthy();
    scene.onKeyDown(key("KeyD", false));
    const walk = moveRight(scene, 10);
    scene.px -= walk;
    scene.onKeyDown(key("ShiftLeft", true));
    const shifted = moveRight(scene, 10);
    expect(scene.runningNow).toBe(false);
    expect(shifted).toBeCloseTo(walk, 0);
  });
});
