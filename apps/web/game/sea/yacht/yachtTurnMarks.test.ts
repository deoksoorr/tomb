import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { DIR, YACHT_DECK_DESIGNS, yachtFlipY, yachtGeom, yachtViewPivot, yachtViewToWorld } from "@tomb/protocol";
import { isDinghyArt, yachtArt, type YachtDesign } from "./yachtArt";
import { loadTurn, setTurnLoader, type TurnData } from "./yachtTurnArt";
import { deckQuarter, turnDir } from "./SeaYachtDeck";
const SHIPS = [...YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => [d, t] as const)), ["patrol", 1] as const, ...(["skiff", "lograft", "sloop"] as const).map((d) => [d, 1] as const)] as const; // 12/13 + 운영자 어업지도단속선(1단계 한 장) · 12/16 + 1인 쪽배 3안(1단계 한 장씩)

// 12/12 운영자 「요트 모양 바뀐 거 하나도 없잖아」·「270°의 오른쪽 위 깃발이 반대편으로 가면 왼쪽 아래로 가야 하는데 엉망」:
// 서쪽 옆모습은 거울이 아니라 배를 실제로 180° 돌린 그림, 돌기 16각(구운 3D 모형)도 동쪽 손그림(원본)과 같은 갑판 자리에 붙이를 세운다.
//  1) 서쪽 그림 표식(낚시 깃발·고물 깃대·선장 의자·구조물·오르는 곳) = 동쪽 표식을 protocol yachtFlipY로 돌린 자리 (서버 자리표와 같은 식)
//  2) 구운 16각 그림의 고물 깃대 끝(v.flag)이 동쪽 손그림 깃대를 실제로 돌려 투영한 자리 (protocol yachtViewToWorld — 사람·가구 놓는 식)
//  3) 배가 90° 넘게 돌면 서 있는 사람이 보는 쪽도 같이 돈다 (SeaYachtDeck)

const ROOT = join(__dirname, "..", "..", "..", "public", "yacht-turn");
const all = new Map<string, TurnData>();
beforeAll(async () => {
  setTurnLoader(async (key) => {
    try {
      const b = readFileSync(join(ROOT, `${key}.bin`));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    } catch {
      return null;
    }
  });
  for (const [d, t] of SHIPS) all.set(`${d}${t}`, (await loadTurn(`${d}${t}`))!);
});

describe("요트 반대편 = 실제 180° 회전 (표식 기하)", { timeout: 60_000 }, () => {
  it("15척: 서쪽 그림 표식·낚시 자리·키·오르는 곳 = 동쪽 것을 protocol yachtFlipY로 돌린 자리 (보는 쪽 위 ↔ 아래)", () => {
    for (const [d, t] of SHIPS) {
        const g = yachtGeom(d, t)!;
        const e = yachtArt(t, { design: d as YachtDesign });
        const w = yachtArt(t, { design: d as YachtDesign, west: true });
        expect(w.west, `${d}${t}`).toBe(true);
        expect([w.w, w.h], `${d}${t} 크기`).toEqual([e.w, e.h]);
        const wm = new Map((w.marks ?? []).map((m) => [m.id, m]));
        // 12/17 쪽배 표식은 등불(staff)·가운데 자리(helm)·이름판 정도 (낚시 좌판 표식 없음)
        expect(e.marks?.length, `${d}${t} 표식`).toBeGreaterThan(isDinghyArt(d) ? 1 : 3);
        for (const m of e.marks ?? []) {
          const q = wm.get(m.id);
          expect(q, `${d}${t} ${m.id}`).toBeTruthy();
          expect([q!.x, q!.y, q!.z], `${d}${t} ${m.id}`).toEqual([m.x, yachtFlipY(g, m.x, m.y), m.z]);
        }
        const flipFace = { down: "up", up: "down", right: "right", left: "left" } as const;
        expect(w.seats, `${d}${t} 낚시 자리`).toEqual(e.seats.map((s) => ({ x: s.x, y: yachtFlipY(g, s.x, s.y), facing: flipFace[s.facing] })));
        expect(w.helm, `${d}${t} 키`).toEqual({ ...e.helm, y: yachtFlipY(g, e.helm.x, e.helm.y) });
        expect(w.board, `${d}${t} 오르는 곳`).toEqual({ x: e.board.x, y: yachtFlipY(g, e.board.x, e.board.y) });
        // 동쪽 그림 칸(가구·걷는 칸)은 그대로 (서버 자리표 하나)
        expect(w.deckGrid?.cells).toEqual(e.deckGrid?.cells);
      }
  });

  it("15척 × 16각: 구운 그림 고물 깃대 끝 = 동쪽 손그림 깃대를 실제로 돌려 투영한 자리 (2px 안) · 90° ↔ 270° 점대칭", () => {
    const bad: string[] = [];
    for (const [d, t] of SHIPS) {
        const g = yachtGeom(d, t)!;
        const st = yachtArt(t, { design: d as YachtDesign }).marks!.find((m) => m.id === "staff")!;
        const dock = { g, flip: false, ox: 0, oy: 0 };
        const piv = yachtViewPivot(dock);
        const rel: Record<number, [number, number]> = {};
        for (const v of all.get(`${d}${t}`)!.views) {
          if (!v.flag) {
            bad.push(`${d}${t} ${v.n} 깃대 없음`);
            continue;
          }
          const w = yachtViewToWorld(dock, v.phi, st.x, st.y);
          // 구운 v.flag = 깃대 꼭대기 공 한 칸 위
          const ex = [w.x - piv.x, w.y - st.z - 1 - piv.y];
          const ac = [v.flag[0] - v.ax, v.flag[1] - v.ay];
          rel[Math.round(v.phi)] = ac as [number, number];
          const e = Math.hypot(ac[0] - ex[0], ac[1] - ex[1]);
          if (e > 2) bad.push(`${d}${t} ${v.n} ${e.toFixed(1)}px`);
        }
        // 앞모습(90°) ↔ 뒷모습(270°): 바닥면 자리가 배 가운데를 두고 반대 (x 부호 반대)
        expect(Math.sign(rel[90][0]) * Math.sign(rel[270][0]), `${d}${t} 90↔270`).toBeLessThanOrEqual(0);
      }
    expect(bad).toEqual([]);
  });

  it("서 있는 사람 보는 쪽: 배가 90° 칸을 넘을 때만 같이 돈다 (오른쪽 → 아래 → 왼쪽 → 위)", () => {
    expect(deckQuarter({ flip: false, ph: 0 })).toBe(0);
    expect(deckQuarter({ flip: false, ph: 90 })).toBe(1);
    expect(deckQuarter({ flip: true, ph: 90 })).toBe(1);
    expect(deckQuarter({ flip: true, ph: 0 })).toBe(2);
    expect(deckQuarter({ flip: true, ph: -90 })).toBe(3);
    expect(turnDir(DIR.right, 1)).toBe(DIR.down);
    expect(turnDir(DIR.right, 2)).toBe(DIR.left);
    expect(turnDir(DIR.up, 1)).toBe(DIR.right);
    expect(turnDir(DIR.down, -1)).toBe(DIR.right);
  });
});
