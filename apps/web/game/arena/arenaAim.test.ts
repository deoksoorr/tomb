import { ARENA_BALL_RANGE, ARENA_BALL_START, DIR } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { aimEnd, angleGap, autoAim, dirOfAngle, dragAim, DRAG_DEAD_PX, facingAngle, moveAngle } from "./arenaAim";

// 12/3 눈싸움 배틀존 겨누기 (폰 자동 겨누기·끌어 겨누기, PC 점선)

describe("보는 쪽 ↔ 각도", () => {
  it("오른쪽 0, 아래 90, 왼쪽 180, 위 270", () => {
    expect(facingAngle(DIR.right)).toBe(0);
    expect(facingAngle(DIR.down)).toBe(90);
    expect(facingAngle(DIR.left)).toBe(180);
    expect(facingAngle(DIR.up)).toBe(270);
  });
  it("각도 → 가까운 보는 쪽", () => {
    expect(dirOfAngle(10)).toBe(DIR.right);
    expect(dirOfAngle(350)).toBe(DIR.right);
    expect(dirOfAngle(100)).toBe(DIR.down);
    expect(dirOfAngle(-90)).toBe(DIR.up);
    expect(dirOfAngle(200)).toBe(DIR.left);
  });
  it("두 각도 사이는 0..180", () => {
    expect(angleGap(350, 10)).toBe(20);
    expect(angleGap(0, 180)).toBe(180);
    expect(angleGap(90, 90)).toBe(0);
  });
});

describe("자동 겨누기 (부채꼴 안 가장 가까운 상대)", () => {
  it("보는 쪽 부채꼴 안의 가장 가까운 상대를 겨눈다", () => {
    const r = autoAim(0, 0, DIR.right, [
      { sid: 1, x: 100, y: 0 },
      { sid: 2, x: 60, y: 20 },
    ]);
    expect(r.sid).toBe(2);
    expect(r.a).toBe(18);
  });
  it("부채꼴 밖(뒤·옆 45° 넘음)은 겨누지 않는다 — 보는 쪽 그대로", () => {
    const r = autoAim(0, 0, DIR.right, [
      { sid: 1, x: -30, y: 0 },
      { sid: 2, x: 10, y: 40 },
    ]);
    expect(r).toEqual({ a: 0, sid: null });
  });
  it("12/4 마을 눈싸움처럼 걷는 쪽이 먼저: 걷는 중이면 그 쪽(대각선 포함) 부채꼴, 멈춰 있으면 보는 쪽", () => {
    expect(moveAngle({ ax: 0, ay: 0 })).toBeNull();
    expect(moveAngle({ ax: 0.2, ay: 0.1 })).toBeNull();
    expect(moveAngle({ ax: 1, ay: 0 })).toBe(0);
    expect(moveAngle({ ax: 0.7, ay: 0.7 })).toBeCloseTo(45);
    // 보는 쪽은 오른쪽이지만 아래로 걷는 중 → 아래 상대를 겨눈다
    expect(autoAim(0, 0, DIR.right, [{ sid: 1, x: 0, y: 50 }, { sid: 2, x: 60, y: 0 }], undefined, moveAngle({ ax: 0, ay: 1 })).sid).toBe(1);
    // 걷는 쪽에 상대가 없으면 걷는 쪽 그대로
    expect(autoAim(0, 0, DIR.right, [{ sid: 2, x: 60, y: 0 }], undefined, moveAngle({ ax: -1, ay: 0 }))).toEqual({ a: 180, sid: null });
  });
  it("상대가 없으면 보는 쪽", () => {
    expect(autoAim(5, 5, DIR.up, [])).toEqual({ a: 270, sid: null });
  });
  it("거리가 같으면 보는 쪽에 더 가까운 상대, 그것도 같으면 sid가 작은 쪽", () => {
    const a = autoAim(0, 0, DIR.down, [
      { sid: 9, x: 30, y: 40 },
      { sid: 4, x: 0, y: 50 },
    ]);
    expect(a.sid).toBe(4);
    const b = autoAim(0, 0, DIR.down, [
      { sid: 9, x: 30, y: 40 },
      { sid: 4, x: -30, y: 40 },
    ]);
    expect(b.sid).toBe(4);
  });
  it("겹쳐 선 상대(거리 0)는 건너뛴다", () => {
    expect(autoAim(10, 10, DIR.left, [{ sid: 1, x: 10, y: 10 }])).toEqual({ a: 180, sid: null });
  });
  it("부채꼴 경계 45°는 안으로 친다", () => {
    expect(autoAim(0, 0, DIR.right, [{ sid: 3, x: 40, y: 40 }]).sid).toBe(3);
  });
});

describe("끌어 겨누기", () => {
  it("데드존 안이면 방향 없음", () => {
    expect(dragAim(0, 0)).toBeNull();
    expect(dragAim(DRAG_DEAD_PX - 1, 0)).toBeNull();
    expect(dragAim(Number.NaN, 30)).toBeNull();
  });
  it("끈 쪽 각도 (화면 y는 아래)", () => {
    expect(dragAim(40, 0)).toBe(0);
    expect(dragAim(0, 40)).toBe(90);
    expect(dragAim(-40, 0)).toBe(180);
    expect(dragAim(0, -40)).toBe(270);
    expect(dragAim(30, 30)).toBe(45);
  });
});

describe("겨누기 점선 끝", () => {
  it("출발점 + 가장 먼 거리", () => {
    const e = aimEnd(100, 200, 0);
    expect(e.x).toBeCloseTo(100 + ARENA_BALL_START + ARENA_BALL_RANGE);
    expect(e.y).toBeCloseTo(200);
  });
});
