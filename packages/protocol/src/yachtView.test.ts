import { describe, expect, it } from "vitest";
import { YACHT_DECK_DESIGNS, clampYachtDeck, onYachtDeck, yachtDock, yachtGeom, yachtToArt, yachtToWorld } from "./yachtDeck";
import { stepYacht, yachtAcceptPose, yachtDockAt, yachtHullRect, yachtWantFace, yachtWetRect, type YachtMotion, type YachtPose } from "./yachtSail";
import { yachtFaceRect, yachtFlipY, yachtViewToArt, yachtViewToWorld } from "./yachtView";

// 12/10 요트 위·아래 방향: 옆모습 그림 좌표 ↔ 돌린 화면 자리, 방향에 맞는 선체 상자, 운전 방향 (움직일 때만 4방향 · 돌다 끼이지 않게).

const DOCKS = YACHT_DECK_DESIGNS.flatMap((d) => [1, 2, 3].map((t) => yachtDock(t === 2 ? 4 : 1, d, t)!));

describe("옆모습 그림 좌표 ↔ 돌린 자리", () => {
  it("각 0은 옛 옆모습 식과 같다 (12/12 뒤집힌 배는 좌우 + 갑판 가로를 뒤집은 실제 180° 회전 — yachtFlipY)", () => {
    for (const d of DOCKS)
      for (const flip of [false, true]) {
        const dk = { ...d, flip };
        for (const [x, y] of [[dk.g.board.x, dk.g.board.y], [dk.g.helm.x, dk.g.helm.y], ...dk.g.seats.map((s) => [s.x, s.y])]) {
          const a = yachtViewToWorld(dk, 0, x, y);
          expect(a.x).toBeCloseTo(flip ? dk.ox + (dk.g.w - 1 - x) : dk.ox + x, 6);
          expect(a.y).toBeCloseTo(dk.oy + (flip ? yachtFlipY(dk.g, x, y) : y), 6);
        }
      }
  });

  it("앞·뒷모습·돌기 각에서 갑판 자리 → 월드 → 그림 좌표가 제자리로 (갑판 휨 계단에선 화면 한 점이 두 자리라 1/C px 안 — 뒤집힌 배는 휨이 두 번 들어가 2/C·cos 안, 되돌린 자리는 같은 화면 점)", () => {
    for (const d of DOCKS)
      for (const ph of [90, -90, 22.5, 45, -67.5])
        for (const flip of [false, true]) {
          const dk = { ...d, flip, ph };
          for (const s of [...dk.g.seats, dk.g.helm, dk.g.board]) {
            const w = yachtToWorld(dk, s.x, s.y);
            const a = yachtToArt(dk, w.x, w.y);
            const tol = flip ? 2.2 : 1.5;
            expect(Math.abs(a.x - s.x), `${dk.g.key} ${ph}`).toBeLessThan(tol);
            expect(Math.abs(a.y - s.y), `${dk.g.key} ${ph}`).toBeLessThan(tol);
            const back = yachtToWorld(dk, a.x, a.y);
            expect(Math.hypot(back.x - w.x, back.y - w.y), `${dk.g.key} ${ph} 되돌림`).toBeLessThan(0.01);
          }
        }
  });

  it("앞모습(90°)은 뱃머리가 아래, 뒷모습(−90°)은 위 · 배 가운데는 그대로", () => {
    for (const d of DOCKS) {
      const g = d.g;
      const stern = { x: g.hb.x + 4, y: g.hb.y + g.hb.h / 2 - 4 };
      const bow = { x: g.hb.x + g.hb.w - 20, y: stern.y };
      const f0 = yachtViewToWorld(d, 90, stern.x, stern.y);
      const f1 = yachtViewToWorld(d, 90, bow.x, bow.y);
      expect(f1.y).toBeGreaterThan(f0.y + g.hb.w * 0.5);
      const b0 = yachtViewToWorld(d, -90, stern.x, stern.y);
      const b1 = yachtViewToWorld(d, -90, bow.x, bow.y);
      expect(b1.y).toBeLessThan(b0.y - g.hb.w * 0.5);
    }
  });

  it("갑판 걷기·되돌리기가 돌린 자리표에서도 갑판 안", () => {
    for (const d of DOCKS)
      for (const ph of [90, -90]) {
        const dk = { ...d, ph };
        const s = dk.g.seats[0];
        const w = yachtToWorld(dk, s.x, s.y);
        expect(onYachtDeck(dk, w.x, w.y)).toBe(true);
        // 갑판 밖으로 크게 나가면 되돌린다
        const c = clampYachtDeck(dk, w.x + 400, w.y, w.x, w.y);
        expect(onYachtDeck(dk, c.x, c.y)).toBe(true);
      }
  });
});

describe("방향에 맞는 선체 상자", () => {
  it("앞·뒷모습은 세로로 길다 (폭 = 배 폭, 높이 ≈ 길이×0.75 + 옆구리) · 물 상자는 조금 더 크다", () => {
    for (const d of DOCKS) {
      const g = d.g;
      const p: YachtPose = { x: 1000, y: 1200, f: 1 };
      const side = yachtHullRect(g, p);
      for (const o of [1, -1] as const) {
        const r = yachtHullRect(g, { ...p, o });
        expect(r.h, g.key).toBeGreaterThan(r.w);
        expect(r.w).toBeLessThan(side.w);
        expect(r.x + r.w / 2).toBeCloseTo(p.x, 6);
        const wet = yachtWetRect(g, { ...p, o });
        expect(wet.w).toBeGreaterThan(r.w);
        expect(wet.h).toBeGreaterThan(r.h);
        expect(yachtFaceRect(g, p, o)).toEqual(r);
      }
    }
  });

  it("뱃머리 쪽 끝 = 그림 갑판 끝 (앞모습: 아래로 뱃머리, 고물 발판은 위)", () => {
    const g = yachtGeom("modern", 3)!;
    const p: YachtPose = { x: 1000, y: 1200, f: 1 };
    const r = yachtWetRect(g, { ...p, o: 1 });
    const dk = yachtDockAt(yachtDock(1, "modern", 3)!, { ...p, o: 1 });
    const bow = yachtToWorld(dk, g.hb.x + g.hb.w - 2, g.hb.y + g.hb.h / 2);
    expect(bow.y).toBeLessThan(r.y + r.h);
    expect(bow.y).toBeGreaterThan(r.y + r.h - 40);
  });
});

describe("운전 방향 (움직일 때만 4방향)", () => {
  it("방향키가 위아래에 가까우면 앞·뒷모습, 옆에 가까우면 옆, 딱 대각선은 그대로 · 멈추면 옆", () => {
    expect(yachtWantFace(undefined, 0, 1, true, false)).toBe(1);
    expect(yachtWantFace(undefined, 0, -1, true, false)).toBe(-1);
    expect(yachtWantFace(1, 1, 0.2, true, false)).toBeUndefined();
    expect(yachtWantFace(1, 0.707, 0.707, true, false)).toBe(1);
    expect(yachtWantFace(undefined, 0.707, 0.707, true, false)).toBeUndefined();
    expect(yachtWantFace(1, 0, 0, false, false)).toBe(1);
    expect(yachtWantFace(1, 0, 0, false, true)).toBeUndefined();
  });

  it("아래로 몰면 앞모습이 되고, 놓으면 멈춰 옆모습으로", () => {
    const g = yachtGeom("modern", 2)!;
    const m: YachtMotion = { x: 1300, y: 1300, vx: 0, vy: 0, f: 1 };
    const free = () => true;
    for (let i = 0; i < 20; i++) stepYacht(m, { ax: 0, ay: 1, run: false }, 50, 2, g, free);
    expect(m.o).toBe(1);
    for (let i = 0; i < 40; i++) stepYacht(m, { ax: 0, ay: 0, run: false }, 50, 2, g, free);
    expect(m.vx === 0 && m.vy === 0).toBe(true);
    expect(m.o).toBeUndefined();
  });

  it("돌린 상자가 막히면 돌지 않고 그 방향 그대로 (바위·부두에 돌다 끼이지 않게)", () => {
    const g = yachtGeom("modern", 3)!;
    const m: YachtMotion = { x: 1300, y: 1300, vx: 0, vy: 0, f: 1 };
    const side = yachtHullRect(g, m);
    // 옆모습 상자 위로 조금만 비운 곳 — 세로로 긴 앞·뒷모습 상자는 들어가지 않는다
    const ok = (p: YachtPose) => {
      const r = yachtHullRect(g, p);
      return r.y >= side.y - 6 && r.y + r.h <= side.y + side.h + 6;
    };
    stepYacht(m, { ax: 0, ay: -1, run: false }, 50, 3, g, ok);
    expect(m.o).toBeUndefined();
    // 앞모습으로 몰던 배가 멈출 때 옆 상자가 막히면 앞모습 그대로
    const n: YachtMotion = { x: 1300, y: 1300, vx: 0, vy: 0, f: 1, o: 1 };
    const front = yachtHullRect(g, n);
    const ok2 = (p: YachtPose) => {
      const r = yachtHullRect(g, p);
      return r.x >= front.x - 4 && r.x + r.w <= front.x + front.w + 4;
    };
    for (let i = 0; i < 10; i++) stepYacht(n, { ax: 0, ay: 0, run: false }, 50, 3, g, ok2);
    expect(n.o).toBe(1);
  });

  it("서버가 받은 방향을 그대로 (돌린 상자로 금지 구역 판정)", () => {
    const g = yachtGeom("party", 3)!;
    const from: YachtPose = { x: 1300, y: 1300, f: 1 };
    const p = yachtAcceptPose(g, from, { x: 1301, y: 1302, f: 1, o: -1 }, 100, () => true);
    expect(p?.o).toBe(-1);
    const q = yachtAcceptPose(g, from, { x: 1301, y: 1302, f: 1, o: 1 }, 100, (_g, pp) => !pp.o);
    expect(q).toBeNull();
  });

  it("자리표: 방향이 있으면 보는 각 (앞 90 · 뒤 −90), 화면이 돌기 장 각을 넣을 수 있다", () => {
    const base = yachtDock(1, "trawler", 2)!;
    expect(yachtDockAt(base, { x: 1000, y: 1000, f: 1, o: 1 }).ph).toBe(90);
    expect(yachtDockAt(base, { x: 1000, y: 1000, f: 1, o: -1 }).ph).toBe(-90);
    expect(yachtDockAt(base, { x: 1000, y: 1000, f: 1 }).ph).toBeUndefined();
    expect(yachtDockAt(base, { x: 1000, y: 1000, f: 1, o: 1 }, 45).ph).toBe(45);
    const a = yachtViewToArt(base, 45, ...(Object.values(yachtViewToWorld(base, 45, 60, base.g.hb.y + 10)) as [number, number]));
    expect(a.x).toBeCloseTo(60, 0);
  });
});
