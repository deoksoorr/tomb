import { describe, expect, it } from "vitest";
import {
  MARINA_BERTHS,
  MARINA_FINGERS,
  YACHT_DECK_DESIGNS,
  YACHT_FISH_R,
  YACHT_FURN_R,
  YACHT_TRAP_R,
  yachtDock,
  yachtGeom,
  yachtHelmR,
  yachtHelmStand,
  yachtSeatSpots,
  yachtTrapArtPoint,
  yachtTrapPoint,
  yachtFlipY,
  yachtToWorld,
} from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { yachtArt } from "./yachtArt";
import { yachtTrapFolded, yachtTrapOpen } from "./yachtTrap";
const SHIPS = [...YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => [d, t] as const)), ["patrol", 1] as const] as const; // 12/13 + 운영자 어업지도단속선(1단계 한 장)

// 12/10 운영자 「부잔교 쪽으로 가서 내리기를 해야 하는데, 그쪽에 낚시하는 곳이 있으면 버튼이 겹치잖아」:
// 트랩(내리기)·키(출항·운전)·갑판 낚시 자리의 E 반지름이 서로 안 겹치고, 트랩 둘레 칸엔 가구를 못 놓는다. 트랩 그림은 잘리지 않고 늘 부잔교 쪽에 걸친다.

const CONCEPTS: MapConcept[] = ["default", "winter", "christmas"];
const cellDist = (cx: number, cy: number, g: number, p: { x: number; y: number }) => Math.hypot(Math.max(cx - p.x, 0, p.x - (cx + g)), Math.max(cy - p.y, 0, p.y - (cy + g)));

describe("12/10 요트 트랩 · 상호작용 자리", () => {
  it("15척 모두: 트랩·키·낚시 자리 E 반지름이 서로 겹치지 않는다 (갑판 자리표 = 그림)", () => {
    const bad: string[] = [];
    for (const [d, t] of SHIPS) {
        const g = yachtGeom(d, t)!;
        const a = yachtArt(t, { design: d });
        expect(g.seats.map((s) => [s.x, s.y]), `${d}${t} 자리표 = 그림`).toEqual(a.seats.map((s) => [s.x, s.y]));
        const trap = yachtTrapArtPoint(g);
        const hR = yachtHelmR(g);
        // 12/10 키 E 자리 (런어바웃 2·3단계는 걷는 줄 위 가까운 자리 — 키에 실제로 닿는다)
        const hs = yachtHelmStand(g);
        if (Math.hypot(hs.x - trap.x, hs.y - trap.y) < hR + YACHT_TRAP_R) bad.push(`${d}${t} 키-트랩`);
        for (const s of g.seats) {
          if (Math.hypot(s.x - trap.x, s.y - trap.y) < YACHT_FISH_R + YACHT_TRAP_R) bad.push(`${d}${t} 낚시(${s.x},${s.y})-트랩`);
          if (Math.hypot(s.x - hs.x, s.y - hs.y) < YACHT_FISH_R + hR) bad.push(`${d}${t} 낚시(${s.x},${s.y})-키`);
        }
        // 걷는 줄 위에서 키 E 반지름 안에 설 자리가 넉넉히 있다 (반지름 − 4 안쪽)
        let reach = Infinity;
        for (let i = 0; i < g.n.length; i++) if (g.n[i] >= 0) reach = Math.min(reach, Math.hypot(g.x0 + i - hs.x, Math.max(g.n[i], Math.min(g.s[i], hs.y)) - hs.y));
        if (!g.helm.lift && reach > hR - 4) bad.push(`${d}${t} 키에 못 닿음 ${reach.toFixed(1)}`);
        // 키 E 자리 둘레엔 가구를 못 놓는다 (키 자리와 같은 규칙 — 칸 가운데가 가로 12 · 세로 10 안이면 막힌 칸)
        const half = a.deckGrid!.size / 2;
        for (const c of a.deckGrid!.cells) if (!c.blocked && !c.lift && Math.abs(c.x + half - hs.x) < 12 && Math.abs(c.y + half - hs.y) < 10) bad.push(`${d}${t} 키-가구 ${c.c}.${c.r}`);
      }
    expect(bad).toEqual([]);
  });

  it("15척 모두: 트랩 E 반지름 둘레 칸엔 가구를 못 놓는다 (가구 E 자리 반지름까지)", () => {
    const bad: string[] = [];
    for (const [d, t] of SHIPS) {
        const a = yachtArt(t, { design: d });
        const trap = yachtTrapArtPoint(a);
        for (const c of a.deckGrid!.cells) {
          if (c.blocked || c.lift) continue;
          if (cellDist(c.x, c.y, a.deckGrid!.size, trap) < YACHT_TRAP_R + YACHT_FURN_R) bad.push(`${d}${t} ${c.c}.${c.r}`);
        }
      }
    expect(bad).toEqual([]);
  });

  it("트랩 그림 잘림 0: 펼침·접힘 × 판 3가지 — 양 끝(고무 발·경첩)까지 그림 칸 안에 다 그려진다", () => {
    for (const c of CONCEPTS)
      for (const art of [yachtTrapOpen(20, 60, c), yachtTrapFolded(20, 60, c)]) {
        const { g } = art;
        let x0 = g.w;
        let x1 = -1;
        let y0 = g.h;
        let y1 = -1;
        for (let y = 0; y < g.h; y++)
          for (let x = 0; x < g.w; x++)
            if ((g.px[y * g.w + x] & 255) > 0) {
              x0 = Math.min(x0, x);
              x1 = Math.max(x1, x);
              y0 = Math.min(y0, y);
              y1 = Math.max(y1, y);
            }
        // 칸을 꽉 채워 그렸다 (빈 줄이 없다 = 넘쳐서 잘린 그림도 없다 — 그리는 좌표는 모두 칸 안 숫자)
        expect([x0, y0, x1, y1], `${c} ${g.w}×${g.h}`).toEqual([0, 0, g.w - 1, g.h - 1]);
      }
  });

  it("6칸 × 15척: 펼친 트랩은 고물 갑판과 부잔교(손가락)에 걸친다 — 서쪽 칸(뒤집힘)도 부잔교 쪽", () => {
    const bad: string[] = [];
    for (const b of MARINA_BERTHS)
      for (const [d, t] of SHIPS) {
          const dock = yachtDock(b.n, d, t)!;
          const g = dock.g;
          const tr = yachtTrapOpen(g.hb.x, g.board.y);
          // 그림 좌표 → 월드 (뒤집힌 배는 그림 칸을 뒤집어 놓는다 — SeaMarina placeBoat와 같은 셈)
          const xa = yachtToWorld(dock, tr.x, 0).x;
          const xb = yachtToWorld(dock, tr.x + tr.g.w - 1, 0).x;
          const [tx0, tx1] = [Math.min(xa, xb), Math.max(xa, xb)];
          const f = MARINA_FINGERS[b.finger];
          const onPier = tx0 <= f.x1 && tx1 >= f.x0;
          const hull0 = yachtToWorld(dock, g.hb.x, 0).x;
          const hull1 = yachtToWorld(dock, g.hb.x + g.hb.w - 1, 0).x;
          const [hx0, hx1] = [Math.min(hull0, hull1), Math.max(hull0, hull1)];
          const onDeck = tx0 <= hx1 - 2 && tx1 >= hx0 + 2;
          // 부잔교 쪽 = 손가락 가운데 방향 (서쪽 칸은 고물이 동쪽)
          const towardPier = b.side === "W" ? tx1 > hx1 : tx0 < hx0;
          if (!onPier || !onDeck || !towardPier) bad.push(`${b.n}번 ${d}${t} 트랩 x ${tx0}~${tx1} 손가락 ${f.x0}~${f.x1} 선체 ${hx0}~${hx1}`);
          // 트랩 E 자리는 갑판 위 (트랩 안쪽 끝 가까이)
          const tp = yachtTrapPoint(dock);
          // 12/12 서쪽 칸은 실제로 180° 돌린 배 — 오르는 곳 y도 배 가운데 줄 기준으로 뒤집힌 자리 (서쪽 옆모습 그림 board와 같다)
          const by = dock.flip ? yachtFlipY(g, g.board.x, g.board.y) : g.board.y;
          if (Math.abs(tp.y - (dock.oy + by)) > 0.01) bad.push(`${b.n}번 ${d}${t} 트랩 E 자리 y`);
          // 낚시 자리(월드)와도 안 겹친다. 서쪽은 고물 끝 1px 들림(갑판 휨 — 트랩 자리만 그 안)이 화면에서 두 번 들어가 2px까지 가까워진다 (3D 거리는 같다)
          const slack = dock.flip ? 2 : 0;
          for (const s of yachtSeatSpots(dock)) if (Math.hypot(s.x - tp.x, s.y - tp.y) < YACHT_FISH_R + YACHT_TRAP_R - slack) bad.push(`${b.n}번 ${d}${t} ${s.id}`);
        }
    expect(bad).toEqual([]);
  });
});
