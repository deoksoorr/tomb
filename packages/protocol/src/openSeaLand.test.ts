import { describe, expect, it } from "vitest";
import {
  OPEN_SEA,
  OPEN_SEA_EDGE,
  OPEN_SEA_ISLANDS,
  OPEN_SEA_NO_GO_TEXT,
  initSchools,
  openSeaBlockedRect,
  openSeaIslandRects,
  openSeaNoGoAt,
  openSeaOk,
  openSeaStart,
  spawnSchool,
  tendSchools,
} from "./openSea";
import { OPEN_SEA_LANDS, inLandPoly, landHitsRect, landShoreDist, nearOpenSeaLand, openSeaLandAt, type OpenSeaLand } from "./openSeaLand";
import { yachtGeom, type YachtGeom } from "./yachtDeck";
import { yachtBump } from "./yachtMeet";
import type { YachtPose } from "./yachtSail";

// 12/10 먼바다 큰 땅 (큰 섬 둘 + 가장자리 해안 절벽 둘): 상륙 불가 · 해안선 모양 판정 · 좁은 틈 없음 · 시작 자리·어군 넓은 물

type Rect = { x: number; y: number; w: number; h: number };
const geoms: YachtGeom[] = (["modern", "classic"] as const).flatMap((d) => [1, 2, 3].map((t) => yachtGeom(d, t as 1 | 2 | 3)).filter((g): g is YachtGeom => !!g));
const g = yachtGeom("modern", 3)!;

/** 상자를 둘레로 m만큼 키운 것 */
const grow = (r: Rect, m: number): Rect => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
/** 상자에서 땅(쓸어 올린 모양)까지 거리 (겹치면 -1, 4px 단위) */
function gapToLand(l: OpenSeaLand, r: Rect): number {
  if (landHitsRect(l, r)) return -1;
  let lo = 0;
  let hi = 900;
  while (hi - lo > 4) {
    const m = (lo + hi) / 2;
    if (landHitsRect(l, grow(r, m))) hi = m;
    else lo = m;
  }
  return lo;
}

describe("먼바다 큰 땅", () => {
  it("3~5곳 · 해안선이 촘촘하고 먼바다에 걸쳐 있다", () => {
    expect(OPEN_SEA_LANDS.length).toBeGreaterThanOrEqual(3);
    expect(OPEN_SEA_LANDS.length).toBeLessThanOrEqual(5);
    for (const l of OPEN_SEA_LANDS) {
      expect(l.pts.length).toBeGreaterThan(60);
      expect(l.lift).toBeGreaterThan(30);
      // 화면 여러 개 크기 (PC 한 화면 ≈ 640×310)
      const vis = { x: Math.max(OPEN_SEA.x0, l.box.x), y: Math.max(OPEN_SEA.y0, l.box.y), x1: Math.min(OPEN_SEA.x0 + OPEN_SEA.w, l.box.x + l.box.w), y1: Math.min(OPEN_SEA.y0 + OPEN_SEA.h, l.box.y + l.box.h) };
      expect((vis.x1 - vis.x) * (vis.y1 - vis.y)).toBeGreaterThan(640 * 310 * 4);
    }
  });

  it("상륙 불가: 땅 안 어디든 배가 못 들어가고 「land」 (4방향 상자 모두)", () => {
    for (const l of OPEN_SEA_LANDS) {
      let n = 0;
      for (let i = 0; i < l.pts.length; i += 7) {
        const [x, y] = l.pts[i];
        // 해안선에서 안쪽으로 30px
        for (const [dx, dy] of [
          [0, 30],
          [0, -30],
          [30, 0],
          [-30, 0],
        ]) {
          const px = x + dx;
          const py = y + dy;
          if (!inLandPoly(l.pts, px, py) || px < OPEN_SEA.x0 + 200 || px > OPEN_SEA.x0 + OPEN_SEA.w - 200 || py < OPEN_SEA.y0 + 200 || py > OPEN_SEA.y0 + OPEN_SEA.h - 200) continue;
          for (const o of [undefined, 1, -1] as const) {
            const p: YachtPose = o ? { x: px, y: py, f: 1, o } : { x: px, y: py, f: 1 };
            // 3차 QA: 절벽이면 「land」(깎아지른 벼랑) · 낮은 풀밭·모래 물가면 「shore」(얕은 물)
            expect(["land", "shore"]).toContain(openSeaNoGoAt(g, p));
          }
          n++;
        }
      }
      expect(n).toBeGreaterThan(10);
    }
    expect(OPEN_SEA_NO_GO_TEXT.land).toContain("벼랑");
    expect(OPEN_SEA_NO_GO_TEXT.shore).toContain("얕아서");
  });

  it("북쪽 물가는 솟은 윗면 높이만큼 앞에서 막힌다 (배가 그림 속 땅 위에 올라가 보이지 않게) · 남쪽은 물가 가까이까지", () => {
    const isle = OPEN_SEA_LANDS.find((l) => l.id === "isle")!;
    const cx = isle.box.x + isle.box.w / 2;
    // 그 줄에서 가장 북쪽·남쪽 물가
    let north = Infinity;
    let south = -Infinity;
    for (let y = isle.box.y; y < isle.box.y + isle.box.h + 10; y += 2)
      if (inLandPoly(isle.pts, cx, y)) {
        north = Math.min(north, y);
        south = Math.max(south, y);
      }
    // 북쪽: 3차 QA — 그 물가 점이 솟은 높이(점마다 다름)만큼 앞에서 막히고, 그보다 조금 더 떨어지면 다닌다 (보이지 않는 벽 없음)
    let k = 0;
    for (let i = 0; i < isle.pts.length; i++) if (Math.hypot(isle.pts[i][0] - cx, isle.pts[i][1] - north) < Math.hypot(isle.pts[k][0] - cx, isle.pts[k][1] - north)) k = i;
    const lv = isle.lifts[k];
    expect(lv).toBeLessThan(isle.lift);
    expect(openSeaNoGoAt(g, { x: cx, y: north - lv + 4, f: 1 })).not.toBeNull();
    expect(openSeaNoGoAt(g, { x: cx, y: north - lv - 24, f: 1 })).toBeNull();
    // 남쪽: 물가 가까이까지 (선체 위 끝이 물가에서 40px 안 — 이 줄은 등대곶 모래 해변이라 얕은 물 안내)
    expect(openSeaNoGoAt(g, { x: cx, y: south + 4, f: 1 })).toBe("shore");
    let free = south;
    while (!openSeaOk(g, { x: cx, y: free, f: 1 }) && free < south + 400) free += 2;
    expect(free - g.hb.h - south).toBeLessThan(40);
  });

  it("3차 QA: 물가 갈래 — 북녘 갈매기 벼랑 남쪽 절벽 발치는 「land」(깎아지른 벼랑), 모래곶 섬 북쪽 낮은 물가는 「shore」(얕은 물)이고 예전 lift보다 한참 가까이까지", () => {
    const north = OPEN_SEA_LANDS.find((l) => l.id === "north")!;
    const x = OPEN_SEA.x0 + 900;
    let ys = -Infinity;
    for (let y = 0; y < 1200; y += 2) if (inLandPoly(north.pts, x, y)) ys = y;
    let free = ys + 4;
    expect(openSeaNoGoAt(g, { x, y: free, f: 1 })).toBe("land");
    const sl = OPEN_SEA_LANDS.find((l) => l.id === "south")!;
    const sx = OPEN_SEA.x0 + 2760;
    let yn = Infinity;
    for (let y = sl.box.y; y < sl.box.y + sl.box.h; y += 2) if (inLandPoly(sl.pts, sx, y)) yn = Math.min(yn, y);
    free = yn;
    while (!openSeaOk(g, { x: sx, y: free, f: 1 }) && free > yn - 200) free -= 2;
    expect(openSeaNoGoAt(g, { x: sx, y: free + 4, f: 1 })).toBe("shore");
    // 막히는 자리(선체 아래 끝)가 물가에서 40px 안 (예전 lift 52 — 60px 넘게 앞에서 막혔다)
    expect(yn - free).toBeLessThan(40);
  });

  it("좁은 틈 없음: 땅끼리 · 땅과 섬 · 땅과 먼바다 끝은 붙었거나 300px 넘게 떨어져 있다", () => {
    const e = OPEN_SEA_EDGE;
    const edges: Rect[] = [
      { x: OPEN_SEA.x0 - 1000, y: OPEN_SEA.y0 - 1000, w: OPEN_SEA.w + 2000, h: 1000 + e },
      { x: OPEN_SEA.x0 - 1000, y: OPEN_SEA.y0 + OPEN_SEA.h - e, w: OPEN_SEA.w + 2000, h: 1000 },
      { x: OPEN_SEA.x0 - 1000, y: OPEN_SEA.y0 - 1000, w: 1000 + e, h: OPEN_SEA.h + 2000 },
      { x: OPEN_SEA.x0 + OPEN_SEA.w - e, y: OPEN_SEA.y0 - 1000, w: 1000, h: OPEN_SEA.h + 2000 },
    ];
    for (const l of OPEN_SEA_LANDS) {
      for (const r of edges) {
        const d = gapToLand(l, r);
        expect(d === -1 || d >= 300, `${l.id} ↔ 먼바다 끝 ${d}`).toBe(true);
      }
      for (const i of OPEN_SEA_ISLANDS)
        for (const r of openSeaIslandRects(i)) expect(gapToLand(l, r), `${l.id} ↔ 섬 ${i.v} ${i.x},${i.y}`).toBeGreaterThanOrEqual(296);
      for (const m of OPEN_SEA_LANDS) if (m !== l) expect(gapToLand(m, l.box)).toBeGreaterThan(300);
    }
  });

  it("좁은 물굽이 없음: 해안선의 먼 두 점이 가까우면 그 사이는 땅이다 (배가 끼는 좁은 만이 없다)", () => {
    for (const l of OPEN_SEA_LANDS) {
      const p = l.pts;
      const arc: number[] = [0];
      for (let i = 1; i < p.length; i++) arc.push(arc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      const total = arc[arc.length - 1];
      for (let i = 0; i < p.length; i += 2)
        for (let j = i + 2; j < p.length; j += 2) {
          const along = Math.min(arc[j] - arc[i], total - (arc[j] - arc[i]));
          if (along < 500) continue;
          const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
          if (d >= 240) continue;
          const mx = (p[i][0] + p[j][0]) / 2;
          const my = (p[i][1] + p[j][1]) / 2;
          expect(inLandPoly(p, mx, my), `${l.id} 좁은 만 ${Math.round(mx)},${Math.round(my)} 폭 ${Math.round(d)}`).toBe(true);
        }
    }
  });

  it("배가 끼지 않는다: 땅 둘레 물 위 어느 자리(모든 요트·4방향)든 어느 한쪽으로는 빠져나간다", () => {
    for (const geom of geoms)
      for (const l of OPEN_SEA_LANDS)
        for (let i = 0; i < l.pts.length; i += 3) {
          const [x, y] = l.pts[i];
          for (const off of [70, 140])
            for (const [dx, dy] of [
              [0, off],
              [0, -off - l.lift],
              [off, 0],
              [-off, 0],
            ]) {
              for (const o of [undefined, 1, -1] as const) {
                const p: YachtPose = o ? { x: x + dx, y: y + dy, f: 1, o } : { x: x + dx, y: y + dy, f: 1 };
                if (!openSeaOk(geom, p)) continue;
                let out = false;
                for (let a = 0; a < 8 && !out; a++) {
                  const ang = (a / 8) * Math.PI * 2;
                  const q = { ...p, x: p.x + Math.cos(ang) * 24, y: p.y + Math.sin(ang) * 24 };
                  out = openSeaOk(geom, q);
                }
                expect(out, `${geom.key} ${l.id} ${Math.round(p.x)},${Math.round(p.y)} o${o ?? 0}`).toBe(true);
              }
            }
        }
  });

  it("시작 자리 둘레 600px 안엔 땅이 없다 (출항하자마자 넓은 물)", () => {
    for (let b = 1; b <= 12; b++) {
      const p = openSeaStart(b);
      expect(openSeaOk(g, p)).toBe(true);
      expect(nearOpenSeaLand(p.x, p.y, 600)).toBe(false);
    }
  });

  it("어군은 땅과 물가 그림자를 피해 넓은 물에 생긴다 (땅 가까이 배가 있어도)", () => {
    for (const l of OPEN_SEA_LANDS)
      for (let i = 0; i < l.pts.length; i += 11) {
        const [x, y] = l.pts[i];
        // 땅 둘레 물 위 배 자리
        const cand = [
          { x, y: y + 160 },
          { x, y: y - l.lift - 160 },
          { x: x + 200, y },
          { x: x - 200, y },
        ].filter((q) => !openSeaBlockedRect({ x: q.x - 80, y: q.y - 60, w: 160, h: 60 }) && q.x > OPEN_SEA.x0 + 300 && q.x < OPEN_SEA.x0 + OPEN_SEA.w - 300 && q.y > 300 && q.y < OPEN_SEA.h - 300);
        for (const [k, near] of cand.entries()) {
          const st = initSchools(i * 31 + k, near, 0);
          for (const s of st.g) {
            expect(openSeaLandAt({ x: s.x - 110, y: s.y - 50, w: 220, h: 100 }), `${l.id} 어군 ${s.x},${s.y}`).toBeNull();
            expect(landShoreDist(l, s.x, s.y)).toBeGreaterThan(60);
          }
        }
      }
  });

  it("흘러가다 땅에 닿은 어군은 지우고 새로 (머무는 어장은 그대로)", () => {
    const isle = OPEN_SEA_LANDS.find((l) => l.id === "isle")!;
    const cx = isle.box.x + isle.box.w / 2;
    let south = 0;
    for (let y = isle.box.y; y < isle.box.y + isle.box.h + 10; y += 2) if (inLandPoly(isle.pts, cx, y)) south = y;
    const boat = { x: cx, y: south + 500 };
    const s0 = { k: 0, x: cx, y: south + 130, vx: 0, vy: -5, t0: 0, big: false, held: false };
    const st = { seed: 5, n: 1, g: [s0, { ...s0, k: 9, x: cx + 800, held: true }] };
    tendSchools(st, boat, 1_000);
    expect(st.g.some((s) => s.k === 0)).toBe(true);
    tendSchools(st, boat, 40_000); // 40초 뒤 200px 위 → 땅
    expect(st.g.some((s) => s.k === 0)).toBe(false);
    expect(st.g.some((s) => s.k === 9 && s.held)).toBe(true);
    for (const s of st.g) expect(openSeaLandAt({ x: s.x - 110, y: s.y - 50, w: 220, h: 100 })).toBeNull();
  });

  it("땅 가까이에서도 새 어군 자리는 같은 입력이면 같다 (서버·화면 같은 결과)", () => {
    const north = OPEN_SEA_LANDS.find((l) => l.id === "north")!;
    const [x, y] = north.pts[Math.floor(north.pts.length * 0.6)];
    const near = { x, y: y + 200 };
    expect(spawnSchool(77, 3, near, 0, [])).toEqual(spawnSchool(77, 3, near, 0, []));
  });

  it("배끼리 튕겨도 큰 땅 속으로 들어가지 않는다 (절벽 쪽으로 밀리면 줄이거나 안 밀림)", () => {
    let bumps = 0;
    for (const l of OPEN_SEA_LANDS)
      for (let i = 0; i < l.pts.length; i += 9) {
        const [x] = l.pts[i];
        // 그 줄 가장 남쪽 물가 바로 아래에 닻 내린 배 b, 그 아래에서 a가 위로 들이받음
        let south = -Infinity;
        for (let y = l.box.y; y < l.box.y + l.box.h + 10; y += 2) if (inLandPoly(l.pts, x, y)) south = y;
        if (!Number.isFinite(south)) continue;
        let by = south + 4;
        while (!openSeaOk(g, { x, y: by, f: 1 }) && by < south + 300) by += 2;
        const b = { x, y: by, f: 1 as const };
        if (!openSeaOk(g, b) || x < OPEN_SEA.x0 + 300 || x > OPEN_SEA.x0 + OPEN_SEA.w - 300) continue;
        const from = { x, y: by + g.hb.h + 40, f: 1 as const };
        const to = { x, y: by + g.hb.h + 2, f: 1 as const };
        if (!openSeaOk(g, from) || !openSeaOk(g, to)) continue;
        const r = yachtBump({ g, from, to, dtMs: 100, v: { x: 0, y: -160 } }, { g, pose: b, anc: true }, openSeaOk);
        if (r.kind !== "bump") continue;
        bumps++;
        expect(openSeaOk(g, r.a)).toBe(true);
        expect(openSeaOk(g, r.b)).toBe(true);
        expect(openSeaLandAt({ x: r.b.x - g.hb.w / 2, y: r.b.y - g.hb.h, w: g.hb.w, h: g.hb.h })).toBeNull();
      }
    expect(bumps).toBeGreaterThan(5);
  });
});
