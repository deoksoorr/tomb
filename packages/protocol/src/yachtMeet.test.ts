import { describe, expect, it } from "vitest";
import { OPEN_SEA_ISLANDS, OPEN_SEA_SCHOOL_BOAT_CLEAR, initSchools, openSeaIslandRects, openSeaOk, openSeaStart, schoolAt, tendSchools } from "./openSea";
import { yachtGeom } from "./yachtDeck";
import { yachtCoastOk, yachtCoastStart, type YachtPose } from "./yachtSail";
import { YACHT_BUMP_MS, openSeaStartFree, yachtBoatsTouch, yachtBump, yachtBumpEase, yachtBumpRect } from "./yachtMeet";

// 12/10 같은 바다 (A안): 배끼리 부딪힘(튕김) · 먼바다 시작 자리 나눠 주기 · 내 어군은 다른 배 밑을 피한다

const g = yachtGeom("modern", 1)!;
const g3 = yachtGeom("catamaran", 3)!;
const oo = (gg: typeof g, p: YachtPose) => openSeaOk(gg, p);

/** a 오른쪽에 b를 gap만큼 띄워 놓는다 (몸통 상자 기준) */
function sideBySide(a: YachtPose, gap: number, gb = g): YachtPose {
  const ra = yachtBumpRect(g, a);
  const rb0 = yachtBumpRect(gb, { x: 0, y: a.y, f: 1 });
  return { x: ra.x + ra.w + gap - rb0.x, y: a.y, f: 1 };
}

describe("배끼리 부딪힘", () => {
  const a0 = openSeaStart(2);

  it("옆으로 들이받으면 서로 반대쪽으로 튕기고, 끝자리는 겹치지 않는다 (0.3~0.6초)", () => {
    const b = sideBySide(a0, 6);
    const to = { ...a0, x: a0.x + 10 };
    const r = yachtBump({ g, from: a0, to, dtMs: 125 }, { g, pose: b }, oo);
    expect(r.kind).toBe("bump");
    if (r.kind !== "bump") return;
    expect(r.a.x).toBeLessThan(to.x);
    expect(r.b.x).toBeGreaterThan(b.x);
    expect(r.a.y).toBe(a0.y);
    expect(yachtBoatsTouch(g, r.a, g, r.b)).toBe(false);
    expect(r.ms).toBeGreaterThanOrEqual(YACHT_BUMP_MS.min);
    expect(r.ms).toBeLessThanOrEqual(YACHT_BUMP_MS.max);
    expect(openSeaOk(g, r.a) && openSeaOk(g, r.b)).toBe(true);
  });

  it("빠를수록 멀리·오래 (너무 세게 날아가지 않게 위 한도)", () => {
    const b = sideBySide(a0, 3);
    const slow = yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 4 }, dtMs: 125 }, { g, pose: b }, oo);
    const fast = yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 30 }, dtMs: 125 }, { g, pose: b }, oo);
    const huge = yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 60 }, dtMs: 125 }, { g, pose: b }, oo);
    expect(slow.kind === "bump" && fast.kind === "bump" && huge.kind === "bump").toBe(true);
    if (slow.kind !== "bump" || fast.kind !== "bump" || huge.kind !== "bump") return;
    expect(fast.b.x - b.x).toBeGreaterThan(slow.b.x - b.x);
    expect(fast.ms).toBeGreaterThan(slow.ms);
    expect(huge.b.x - b.x).toBeLessThanOrEqual(35);
  });

  it("전속으로 닻 배를 들이받으면 들이받은 배 약 48px · 닻 배 약 20px (12/10 운영자)", () => {
    const b = sideBySide(a0, 3);
    const r = yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 16 }, dtMs: 125 }, { g, pose: b, anc: true }, oo);
    if (r.kind !== "bump") throw new Error("bump expected");
    // 보낸 자리가 이미 겹쳐서 지난 자리(닿기 직전)에서 튕긴다
    expect(a0.x - r.a.x).toBeGreaterThan(44);
    expect(a0.x - r.a.x).toBeLessThanOrEqual(48);
    expect(r.b.x - b.x).toBeGreaterThan(18);
    expect(r.b.x - b.x).toBeLessThanOrEqual(21);
    expect(r.ms).toBeGreaterThanOrEqual(700);
  });

  it("화면이 바로 앞에서 멈춰 마지막 걸음이 짧아도, 바로 전 빠르기(v)로 세게 튕긴다", () => {
    const b = sideBySide(a0, 2);
    const slow = yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 2.5 }, dtMs: 125 }, { g, pose: b, anc: true }, oo);
    const fast = yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 2.5 }, dtMs: 125, v: { x: 110, y: 0 } }, { g, pose: b, anc: true }, oo);
    if (slow.kind !== "bump" || fast.kind !== "bump") throw new Error("bump expected");
    expect(fast.b.x - b.x).toBeGreaterThan(slow.b.x - b.x + 8);
    expect(fast.ms).toBeGreaterThan(slow.ms);
  });

  it("닻 내린 배는 덜 밀린다 (둘 다 조금씩은 밀린다)", () => {
    const b = sideBySide(a0, 6);
    const to = { ...a0, x: a0.x + 12 };
    const free = yachtBump({ g, from: a0, to, dtMs: 125 }, { g, pose: b }, oo);
    const anc = yachtBump({ g, from: a0, to, dtMs: 125 }, { g, pose: b, anc: true }, oo);
    if (free.kind !== "bump" || anc.kind !== "bump") throw new Error("bump expected");
    const db = anc.b.x - b.x;
    const da = to.x - anc.a.x;
    expect(db).toBeGreaterThan(0);
    expect(db).toBeLessThan(free.b.x - b.x);
    expect(da).toBeGreaterThan(db);
  });

  it("위아래로 다가오면 위아래로 튕긴다 · 살살 대면 튕기지 않는다", () => {
    const ra = yachtBumpRect(g, a0);
    const rb0 = yachtBumpRect(g, { x: a0.x, y: 0, f: 1 });
    const b: YachtPose = { x: a0.x, y: ra.y + ra.h + 3 - rb0.y, f: 1 };
    const r = yachtBump({ g, from: a0, to: { ...a0, y: a0.y + 8 }, dtMs: 125 }, { g, pose: b }, oo);
    if (r.kind !== "bump") throw new Error("bump expected");
    expect(r.a.y).toBeLessThan(a0.y + 8);
    expect(r.b.y).toBeGreaterThan(b.y);
    expect(r.a.x).toBe(a0.x);
    // 아주 느리게 (1px / 125ms = 8px/s) 대면 막기만 하거나 그대로
    const soft = yachtBump({ g, from: a0, to: { ...a0, y: a0.y + 1 }, dtMs: 125 }, { g, pose: b }, oo);
    expect(soft.kind).not.toBe("bump");
  });

  it("멀면 그대로 · 이미 겹쳐 있던 자리는 빠져나가는 쪽만 받는다", () => {
    const far = sideBySide(a0, 80);
    expect(yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 10 }, dtMs: 125 }, { g, pose: far }, oo).kind).toBe("free");
    const stuck = sideBySide(a0, -10);
    expect(yachtBump({ g, from: a0, to: { ...a0, x: a0.x - 5 }, dtMs: 125 }, { g, pose: stuck }, oo).kind).toBe("free");
    expect(yachtBump({ g, from: a0, to: { ...a0, x: a0.x + 5 }, dtMs: 125 }, { g, pose: stuck }, oo).kind).toBe("block");
  });

  it("튕겨서 섬·땅 안으로 들어가지 않는다 (밀릴 자리가 섬이면 줄이거나 제자리)", () => {
    // 실제 섬 바로 왼쪽에 b를 세우고 a가 왼쪽에서 들이받는다 → b는 섬 쪽(오른쪽)으로 밀려야 하지만 섬
    const isl = OPEN_SEA_ISLANDS.find((i) => i.v === 1)!;
    const ir = openSeaIslandRects(isl)[0];
    const rb0 = yachtBumpRect(g, { x: 0, y: 0, f: 1 });
    const by = ir.y + ir.h - 4 - (rb0.y + rb0.h);
    const b: YachtPose = { x: ir.x - 2 - (rb0.x + rb0.w), y: Math.round(by), f: 1 };
    expect(openSeaOk(g, b)).toBe(true);
    const ra0 = yachtBumpRect(g, { x: 0, y: b.y, f: 1 });
    const a: YachtPose = { x: yachtBumpRect(g, b).x - 5 - (ra0.x + ra0.w), y: b.y, f: 1 };
    const r = yachtBump({ g, from: a, to: { ...a, x: a.x + 14 }, dtMs: 125 }, { g, pose: b }, oo);
    if (r.kind !== "bump") throw new Error("bump expected");
    expect(openSeaOk(g, r.b)).toBe(true);
    expect(openSeaOk(g, r.a)).toBe(true);
    expect(r.b.x - b.x).toBeLessThan(2);
    expect(yachtBoatsTouch(g, r.a, g, r.b)).toBe(false);
  });

  it("다른 배(rest) 쪽으로는 튕기지 않는다 · 연안 판정도 같은 규칙", () => {
    const c = yachtCoastStart(1);
    const b = sideBySide(c, 5);
    const r = yachtBump({ g, from: c, to: { ...c, x: c.x + 12 }, dtMs: 125 }, { g, pose: b }, yachtCoastOk);
    if (r.kind !== "bump") throw new Error("coast bump expected");
    expect(yachtCoastOk(g, r.a) && yachtCoastOk(g, r.b)).toBe(true);
    // b 오른쪽 바로 옆에 세 번째 배 → b는 거의 못 밀린다
    const third = sideBySide(b, 2);
    const r2 = yachtBump({ g, from: c, to: { ...c, x: c.x + 12 }, dtMs: 125 }, { g, pose: b }, yachtCoastOk, [{ g, pose: third }]);
    if (r2.kind !== "bump") throw new Error("bump expected");
    expect(yachtBoatsTouch(g, r2.b, g, third)).toBe(false);
  });

  it("감속 곡선: 처음 빠르고 끝에서 멈춘다", () => {
    expect(yachtBumpEase(0)).toBe(0);
    expect(yachtBumpEase(1)).toBe(1);
    expect(yachtBumpEase(0.5)).toBeGreaterThan(0.6);
    expect(yachtBumpEase(2)).toBe(1);
  });
});

describe("먼바다 시작 자리 나눠 주기", () => {
  it("칸 자리가 비어 있으면 그 자리, 다른 배가 떠 있으면 겹치지 않는 다른 자리", () => {
    expect(openSeaStartFree(3, g, [])).toEqual(openSeaStart(3));
    const parked = [{ g: g3, pose: openSeaStart(3) }];
    const p = openSeaStartFree(3, g, parked);
    expect(p).not.toEqual(openSeaStart(3));
    expect(openSeaOk(g, p)).toBe(true);
    expect(yachtBoatsTouch(g, p, g3, parked[0].pose, 20)).toBe(false);
  });

  it("6척이 한 자리에 몰려도 모두 따로 (먼바다 안·섬 아님)", () => {
    const taken: { g: typeof g; pose: YachtPose }[] = [];
    for (let i = 0; i < 6; i++) {
      const p = openSeaStartFree(2, g3, taken);
      expect(openSeaOk(g3, p)).toBe(true);
      for (const t of taken) expect(yachtBoatsTouch(g3, p, t.g, t.pose, 20)).toBe(false);
      taken.push({ g: g3, pose: p });
    }
  });
});

describe("내 어군은 다른 배 바로 밑에 생기지 않는다", () => {
  it("출항 때·새로 생길 때 다른 배에서 OPEN_SEA_SCHOOL_BOAT_CLEAR 밖", () => {
    const me = openSeaStart(2);
    for (let seed = 1; seed < 40; seed++) {
      // 다른 배를 내 배 오른쪽 어군이 잘 생기는 자리에
      const avoid = [
        { x: me.x + 700, y: me.y },
        { x: me.x - 800, y: me.y + 200 },
      ];
      const st = initSchools(seed * 7919, me, 0, avoid);
      for (const s of st.g) for (const b of avoid) expect(Math.hypot(s.x - b.x, (s.y - b.y) * 1.6)).toBeGreaterThanOrEqual(OPEN_SEA_SCHOOL_BOAT_CLEAR);
      // 멀리 가서 새로 생긴 어군도
      const far = { x: me.x + 2600, y: me.y + 1300 };
      const avoid2 = [{ x: far.x + 600, y: far.y }];
      tendSchools(st, far, 10_000, { x: 1, y: 0 }, avoid2);
      for (const s of st.g) {
        if (s.t0 !== 10_000) continue;
        const c = schoolAt(s, 10_000);
        expect(Math.hypot(c.x - avoid2[0].x, (c.y - avoid2[0].y) * 1.6)).toBeGreaterThanOrEqual(OPEN_SEA_SCHOOL_BOAT_CLEAR);
      }
    }
  });
});
