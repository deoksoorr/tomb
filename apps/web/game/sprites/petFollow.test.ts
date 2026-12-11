import { describe, expect, it } from "vitest";
import { DIR } from "@tomb/protocol";
import { CosmeticFxSim, type FxCmd, type FxInput } from "./cosmeticFx";
import { PET_BOX_H, PET_STUCK_MS, PetPath, type PetRect, type PetSolid } from "./petFollow";

/** 시험용 장면 충돌: 상자 목록 그대로 */
function solidOf(rects: PetRect[]): PetSolid & { calls: number } {
  const s = {
    calls: 0,
    query(x: number, y: number, w: number, h: number, out: PetRect[]) {
      s.calls++;
      out.length = 0;
      for (const r of rects) if (r.x < x + w && r.x + r.w > x && r.y < y + h && r.y + r.h > y) out.push(r);
    },
  };
  return s;
}

const inside = (rects: PetRect[], x: number, y: number, hw: number, fly = false) =>
  rects.some((r) => !(fly && r.low) && x + hw > r.x + 0.01 && x - hw < r.x + r.w - 0.01 && y > r.y + 0.01 && y - PET_BOX_H < r.y + r.h - 0.01);

/** 점 목록을 speed px/s로 걷는 주인 발자리 (프레임 dt ms) */
function walk(pts: [number, number][], speed = 70, dt = 16): { x: number; y: number; dir: number }[] {
  const out: { x: number; y: number; dir: number }[] = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const d = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(d / ((speed * dt) / 1000)));
    const dir = Math.abs(bx - ax) > Math.abs(by - ay) ? (bx > ax ? DIR.right : DIR.left) : by > ay ? DIR.down : DIR.up;
    for (let k = 1; k <= n; k++) out.push({ x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n, dir });
  }
  return out;
}

const backOf = (dir: number): [number, number] => (dir === DIR.left ? [12, -1] : dir === DIR.right ? [-12, -1] : dir === DIR.up ? [7, 5] : [-9, -5]);

function run(rects: PetRect[], pts: [number, number][], opts: { fly?: boolean; hold?: number } = {}) {
  const path = new PetPath();
  const solid = solidOf(rects);
  const frames = walk(pts);
  for (let i = 0; i < (opts.hold ?? 90); i++) frames.push({ ...frames[frames.length - 1] });
  const o0 = frames[0];
  const b0 = backOf(o0.dir);
  const p = { x: o0.x + b0[0], y: o0.y + b0[1] };
  let bad = 0;
  let snaps = 0;
  for (const f of frames) {
    const b = backOf(f.dir);
    path.step(p, { x: f.x, y: f.y }, { x: f.x + b[0], y: f.y + b[1] }, [[b[0] / 2, b[1] / 2], [-b[0], b[1]], [0, 6]], 1 - Math.exp(-16 / 240), 16, solid, 3, !!opts.fly);
    if (path.snapped) snaps++;
    if (inside(rects, p.x, p.y, 3, opts.fly)) bad++;
  }
  const last = frames[frames.length - 1];
  return { bad, snaps, gap: Math.hypot(p.x - last.x, p.y - last.y), p, solid, frames: frames.length };
}

describe("pet collision (12/11)", () => {
  // 세로 담 (x 100..104, y 40..160): 위에서 내려와 끝(아래)을 돌아 반대쪽으로 올라간다
  const wall: PetRect = { x: 100, y: 40, w: 4, h: 120, low: false };
  const uturn: [number, number][] = [[92, 60], [92, 172], [112, 172], [112, 60]];

  it("never stands on a wall while the owner U-turns around its end, and catches up by the owner's trail", () => {
    const r = run([wall], uturn);
    expect(r.bad).toBe(0);
    expect(r.snaps).toBe(0);
    expect(r.gap).toBeLessThan(16);
    expect(r.p.x).toBeGreaterThan(104); // 담 오른쪽 (주인 쪽)
  });

  it("without the fix the old straight follow would cut through the wall (same path)", () => {
    // 예전 규칙: 뒤 자리로 곧게 늦게 따라감
    const frames = walk(uturn);
    const p = { x: 92 + 9, y: 60 - 5 };
    let bad = 0;
    for (const f of frames) {
      const b = backOf(f.dir);
      const k = 1 - Math.exp(-16 / 240);
      p.x += (f.x + b[0] - p.x) * k;
      p.y += (f.y + b[1] - p.y) * k;
      if (inside([wall], p.x, p.y, 3)) bad++;
    }
    expect(bad).toBeGreaterThan(0);
  });

  it("walking away from a wall: the spot behind is inside the wall, so the pet stays on the owner's side", () => {
    const block: PetRect = { x: 40, y: 40, w: 60, h: 60, low: false };
    // 벽 오른쪽에 붙었다가 오른쪽으로 한 걸음 (뒤 자리 = 12px 왼쪽 = 벽 속)
    const r = run([block], [[130, 70], [106, 70], [110, 70]]);
    expect(r.bad).toBe(0);
    expect(r.gap).toBeLessThan(14);
  });

  it("reappears beside the owner after a warp", () => {
    const path = new PetPath();
    const solid = solidOf([wall]);
    const p = { x: 80, y: 80 };
    path.step(p, { x: 90, y: 80 }, { x: 80, y: 80 }, [], 0.06, 16, solid, 3, false);
    path.step(p, { x: 300, y: 300 }, { x: 288, y: 299 }, [], 0.06, 16, solid, 3, false);
    expect(path.snapped).toBe(true);
    expect(p).toEqual({ x: 288, y: 299 });
  });

  it("reappears when the way is shut for longer than the stuck time", () => {
    const path = new PetPath();
    // 펫을 상자로 가둔다 (사방이 막힘, 펫 자리 자체는 비어 있음)
    const box: PetRect[] = [
      { x: 30, y: 30, w: 40, h: 4, low: false },
      { x: 30, y: 60, w: 40, h: 4, low: false },
      { x: 30, y: 30, w: 4, h: 34, low: false },
      { x: 66, y: 30, w: 4, h: 34, low: false },
    ];
    const solid = solidOf(box);
    const p = { x: 50, y: 50 };
    let snapped = false;
    let t = 0;
    for (; t < PET_STUCK_MS + 400 && !snapped; t += 16) {
      path.step(p, { x: 100, y: 50 }, { x: 88, y: 49 }, [], 0.06, 16, solid, 3, false);
      snapped = path.snapped;
    }
    expect(snapped).toBe(true);
    expect(t).toBeGreaterThan(PET_STUCK_MS - 32);
    expect(p).toEqual({ x: 88, y: 49 });
  });

  it("flying pets cross low things (furniture, graves, fences) but not walls", () => {
    const fence: PetRect = { ...wall, low: true };
    // 낮은 담: 나는 펫은 넘어 날아도 된다 (막힌 칸으로 세지 않는다)
    const fly = run([fence], uturn, { fly: true });
    expect(fly.bad).toBe(0);
    // 벽은 나는 펫도 막힌다
    const wallFly = run([wall], uturn, { fly: true });
    expect(wallFly.bad).toBe(0);
    // 걷는 펫은 담도 막힌다
    const walkPet = run([fence], uturn);
    expect(walkPet.bad).toBe(0);
  });

  it("CosmeticFxSim pets use the scene's solid boxes (and keep the old follow without them)", () => {
    const sim = new CosmeticFxSim();
    sim.setLook(["pet_cat"]);
    const solid = solidOf([wall]);
    const frames = walk(uturn);
    let bad = 0;
    const out: FxCmd[] = [];
    let now = 1000;
    for (const f of frames) {
      out.length = 0;
      now += 16;
      const input: FxInput = { now, dt: 16, x: f.x, y: f.y, headY: f.y, dir: f.dir as FxInput["dir"], moving: true, hidden: false, artTop: 20, shoulder: 10, hand: { dx: 4, up: 8 }, reduced: true, solid };
      sim.step(input, out);
      const pet = out.find((c) => c.art === "petCat")!;
      // 그림 자리는 발밑(oy 1) — 움직임 줄이기라 들썩임 없음
      if (inside([wall], pet.x, pet.y, 2)) bad++;
    }
    expect(bad).toBe(0);
    expect(solid.calls).toBeGreaterThan(0);
  });
});
