import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { YACHT_DECK_DESIGNS, YACHT_VIEW_C, yachtDock, yachtDockPose, yachtFaceRect, yachtViewPivot, yachtViewToWorld } from "@tomb/protocol";
import { isDinghyArt } from "./yachtArt";
import { loadTurn, setTurnLoader, stepViewName, turnAtlas, turnFurnDir, turnLayers, turnPalette, turnStrips, turnTheme, turnWake, TURN_VIEWS, type TurnData } from "./yachtTurnArt";
const SHIPS = [...YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => [d, t] as const)), ["patrol", 1] as const, ...(["skiff", "lograft", "sloop"] as const).map((d) => [d, 1] as const)] as const; // 12/13 + 운영자 어업지도단속선(1단계 한 장) · 12/16 + 1인 쪽배 3안(1단계 한 장씩)

// 12/10 요트 위·아래 방향 그림 (public/yacht-turn — scripts/yacht-turn/bake.py로 구움): 5디자인 × 3단계 × 14장(12/11 앞·뒷모습 너머 p·q 6장 더)이 다 있고,
// 굽은 그림의 배 가운데·각도가 protocol yachtView(사람·가구·낚시 자리를 돌린 자리)와 같아 갑판 낚시 자리 발 자리가 매트 위에 떨어지는지 본다.

const ROOT = join(__dirname, "..", "..", "..", "public", "yacht-turn");
const FISH = new Set([0xeefaff, 0x9ed8ff, 0xffffff, 0x6abcf0, 0x163a6a]);
const FLAG = new Set([0xffb35a, 0xff7a1e, 0xc8520e]);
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
  for (const [d, t] of SHIPS) {
      const x = await loadTurn(`${d}${t}`);
      if (x) all.set(`${d}${t}`, x);
    }
});

// 12/11 전체 시험을 같이 돌리면 큰 그림 검사(1~2초)가 기본 5초를 넘겨 가끔 실패했다 → 넉넉히
describe("요트 앞·뒷모습·돌기 그림", { timeout: 20_000 }, () => {
  it("5디자인 × 3단계 모두 14장 (앞·뒤·돌기 3장씩 + 12/11 앞·뒷모습 너머 3장씩)", () => {
    expect(all.size).toBe(19); // 15척 + 어업지도단속선 + 12/16 쪽배 3안
    for (const [k, d] of all) {
      expect(d.views.map((v) => v.n).sort(), k).toEqual([...TURN_VIEWS].sort());
      for (const v of d.views) {
        expect(v.b0.length, k).toBe(v.w * v.h);
        expect(v.b0.some((x) => x > 0)).toBe(true);
        // 조각 번호는 배 칸에만 · 255 안
        for (let i = 0; i < v.sl.length; i++) if (v.sl[i]) expect(v.b0[i] > 0).toBe(true);
      }
    }
  });

  it("보이는 장: −4 뒷모습 · −3~−1 위로 돌기 · 0 옆 · 1~3 아래로 돌기 · 4 앞모습", () => {
    expect([-4, -3, -2, -1, 0, 1, 2, 3, 4].map(stepViewName)).toEqual(["b", "u3", "u2", "u1", null, "d1", "d2", "d3", "f"]);
    // 12/11 원래 모형을 서쪽 쪽으로 돌린 장 (앞모습 너머 5~7 · 뒷모습 너머 −5~−7 — 각 ÷ 22.5)
    expect([5, 6, 7, -5, -6, -7, 12, -12].map(stepViewName)).toEqual(["p3", "p2", "p1", "q3", "q2", "q1", "b", "f"]);
  });

  it("굽은 그림 배 가운데 = protocol yachtView 배 가운데 (조각 깊이 = 사람 발 깊이 규칙과 같은 축)", () => {
    for (const [k, d] of all) {
      const dock = { ...yachtDock(1, k.slice(0, -1), Number(k.slice(-1)))!, flip: false };
      expect(d.C).toBe(YACHT_VIEW_C);
      expect(d.L, k).toBe(dock.g.hb.w);
      expect(d.D + d.S, k).toBe(dock.g.hb.h);
    }
  });

  it("앞·뒷모습 선체 상자(protocol yachtFaceRect)의 가까운 끝·폭 = 구운 그림 끝 (놀거리 밀어내기·충돌이 그림과 맞게)", () => {
    for (const [k, d] of all) {
      const dock = { ...yachtDock(1, k.slice(0, -1), Number(k.slice(-1)))!, flip: false };
      const piv = yachtViewPivot(dock);
      const pose = yachtDockPose(dock);
      for (const [n, o] of [["f", 1], ["b", -1]] as const) {
        const v = d.views.find((x) => x.n === n)!;
        let y1 = -1;
        let x0 = 1e9;
        let x1 = -1;
        for (let i = 0; i < v.b0.length; i++)
          if (v.b0[i]) {
            const x = i % v.w;
            const y = (i / v.w) | 0;
            y1 = Math.max(y1, y + 1);
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x + 1);
          }
        const r = yachtFaceRect(dock.g, pose, o);
        expect(Math.abs(r.y + r.h - piv.y - (y1 - v.ay)), `${k} ${n} 아래 끝`).toBeLessThanOrEqual(1);
        // 12/16 나무 쪽배는 노 둘이 선체 밖 물로 나온다 (선체 상자 폭은 선체만) — 노깃 끝까지 7px 안
        const side = k === "skiff1" ? 7 : 4;
        expect(Math.abs(r.x - piv.x - (x0 - v.ax)), `${k} ${n} 왼쪽`).toBeLessThanOrEqual(side);
        expect(Math.abs(r.x + r.w - piv.x - (x1 - v.ax)), `${k} ${n} 오른쪽`).toBeLessThanOrEqual(side);
      }
    }
  });

  it("앞·뒷모습에도 갑판 낚시 자리(매트)가 낚시 자리 발 자리 바로 밑에 보이고, 주황 낚시 깃발도 보인다", () => {
    for (const [k, d] of all) {
      if (isDinghyArt(d.design)) continue; // 12/16 쪽배는 낚시 매트·깃발이 없다 (1인 좌판)
      const dock = { ...yachtDock(1, k.slice(0, -1), Number(k.slice(-1)))!, flip: false };
      const pal = turnPalette(d);
      for (const n of ["f", "b"] as const) {
        const v = d.views.find((x) => x.n === n)!;
        const { body } = turnLayers(d, v, pal, "default");
        const piv = yachtViewPivot(dock);
        let flags = 0;
        for (let i = 0; i < body.px.length; i++) if (FLAG.has(body.px[i] >>> 8)) flags++;
        expect(flags, `${k} ${n} 깃발`).toBeGreaterThan(20);
        let seen = 0;
        for (const s of dock.g.seats) {
          const w = yachtViewToWorld(dock, v.phi, s.x, s.y);
          const px = Math.round(v.ax + (w.x - piv.x));
          const py = Math.round(v.ay + (w.y - piv.y));
          let hit = false;
          for (let dy = -3; dy <= 3 && !hit; dy++)
            for (let dx = -3; dx <= 3 && !hit; dx++) {
              const c = body.get(px + dx, py + dy);
              if ((c & 255) && FISH.has(c >>> 8)) hit = true;
            }
          if (hit) seen++;
        }
        // 구조물·사람 앞에 가린 자리 하나쯤은 빼고 거의 다
        expect(seen, `${k} ${n} 매트`).toBeGreaterThanOrEqual(Math.max(1, dock.g.seats.length - 2));
      }
    }
  });

  it("염색: 선체 색을 바꾸면 그림이 바뀌고(4단계 명암 조리법), 고정색(낚시 깃발)은 그대로", () => {
    const d = all.get("modern3")!;
    const v = d.views.find((x) => x.n === "f")!;
    const a = turnLayers(d, v, turnPalette(d), "default").body;
    const b = turnLayers(d, v, turnPalette(d, 0xd84a4a, 0xf6f2ea), "default").body;
    let diff = 0;
    let red = 0;
    for (let i = 0; i < a.px.length; i++) {
      if (a.px[i] !== b.px[i]) diff++;
      const c = b.px[i] >>> 8;
      if ((b.px[i] & 255) && ((c >> 16) & 255) > 170 && ((c >> 8) & 255) < 110 && (c & 255) < 110) red++;
      if (FLAG.has(a.px[i] >>> 8)) expect(b.px[i]).toBe(a.px[i]);
    }
    expect(diff).toBeGreaterThan(300);
    expect(red).toBeGreaterThan(60);
  });

  it("겨울·크리스마스: 눈 판은 흰 눈이 더 많고, 크리스마스는 전구가 보이며 밤 불빛 층에도 들어간다", () => {
    for (const k of ["modern2", "party3", "trawler1"]) {
      const d = all.get(k)!;
      const v = d.views.find((x) => x.n === "b")!;
      const pal = turnPalette(d);
      const white = (g: { px: Uint32Array }) => [...g.px].filter((p) => (p & 255) && [0xf6fbff, 0xffffff, 0xd6e4f2].includes(p >>> 8)).length;
      const def = turnLayers(d, v, pal, "default");
      const win = turnLayers(d, v, pal, "winter");
      const xm = turnLayers(d, v, pal, "christmas");
      expect(white(win.body), k).toBeGreaterThan(white(def.body) + 100);
      expect(v.bulbs.length, k).toBeGreaterThan(10);
      const bulbLit = [...xm.lit.px].filter((p) => (p & 255) === 255 && [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff].includes(p >>> 8)).length;
      expect(bulbLit, k).toBeGreaterThan(8);
    }
  });

  it("조명 테마: 수중등 색이 테마 색으로", () => {
    const d = all.get("modern3")!;
    const v = d.views.find((x) => x.n === "b")!;
    const p0 = turnPalette(d);
    const p1 = turnPalette(d, undefined, undefined, turnTheme(null, null, "yl_under_violet"));
    const L0 = turnLayers(d, v, p0, "default").lit;
    const L1 = turnLayers(d, v, p1, "default").lit;
    expect([...L0.px].some((p) => p >>> 8 === 0x5ae6ff)).toBe(true);
    expect([...L1.px].some((p) => p >>> 8 === 0x5ae6ff)).toBe(false);
    expect([...L1.px].some((p) => p >>> 8 === 0xb06aff)).toBe(true);
  });

  it("조각: 앞모습은 뱃머리(아래) 쪽 조각일수록 번호가 크다 (앞) · 판에 다 들어간다", () => {
    for (const [k, d] of all) {
      for (const n of ["f", "b"] as const) {
        const v = d.views.find((x) => x.n === n)!;
        const st = turnStrips(v).filter((s) => s.k > 0);
        expect(st.length, k).toBeGreaterThan(10);
        expect(Math.max(...st.map((s) => s.k)), k).toBeLessThan(255);
        // 맨 앞 조각의 아래 끝이 맨 뒤 조각의 아래 끝보다 아래
        const first = st[0];
        const last = st[st.length - 1];
        expect(last.y + last.h, `${k} ${n}`).toBeGreaterThan(first.y + first.h);
        const { body } = turnLayers(d, v, turnPalette(d), "default");
        const at = turnAtlas(v, body, st, false);
        expect(at.g.h).toBeLessThanOrEqual(2048);
        let n0 = 0;
        let n1 = 0;
        for (const p of body.px) if (p & 255) n0++;
        for (const p of at.g.px) if (p & 255) n1++;
        expect(n1, `${k} ${n} 판`).toBe(n0);
      }
    }
  });

  it("조각 이음매 밑칠: 앞 조각 칸이 닿은 뒤 조각에 같은 색이 깔려 있고, 정수 줌으로 겹쳐 그리면 원래 그림과 같다", () => {
    for (const [k, d] of all) {
      for (const v of d.views) {
        const { body } = turnLayers(d, v, turnPalette(d), "default");
        const st = turnStrips(v, true).filter((s) => s.k > 0);
        const at = turnAtlas(v, body, st, false, true);
        expect(at.g.w * at.g.h, `${k} ${v.n}`).toBeGreaterThan(0);
        // 뒤 조각부터 정수 자리에 겹쳐 그림 (화면 그대로)
        const out = new Uint32Array(v.w * v.h);
        const has = new Map<number, Set<number>>();
        st.forEach((s, i) => {
          const a = at.at[i];
          const mine = new Set<number>();
          for (let y = 0; y < s.h; y++)
            for (let x = 0; x < s.w; x++) {
              const p = at.g.px[(a.sy + y) * at.g.w + (a.sx + x)];
              if (!(p & 255)) continue;
              const j = (s.y + y) * v.w + (s.x + x);
              out[j] = p;
              mine.add(j);
            }
          has.set(s.k, mine);
        });
        for (let j = 0; j < out.length; j++) if (v.sl[j] && (body.px[j] & 255) === 255) expect(out[j], `${k} ${v.n} ${j}`).toBe(body.px[j]);
        // 경계: 앞 조각 칸(불투명)에 8방향으로 닿은 뒤 조각은 그 칸을 갖고 있다 → 줌이 정수가 아니어도 둘 중 하나는 칠한다
        let miss = 0;
        for (let j = 0; j < v.sl.length; j++) {
          const K = v.sl[j];
          if (!K || (body.px[j] & 255) !== 255) continue;
          const x = j % v.w;
          const y = (j / v.w) | 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx;
              const yy = y + dy;
              if (xx < 0 || yy < 0 || xx >= v.w || yy >= v.h) continue;
              const kk = v.sl[yy * v.w + xx];
              if (kk && kk < K && !has.get(kk)?.has(j)) miss++;
            }
        }
        expect(miss, `${k} ${v.n} 밑칠 빠짐`).toBe(0);
      }
    }
  });

  it("가구 방향: 앞모습은 시계 방향으로 한 칸 (아래→왼쪽), 뒷모습은 반대, 옆·첫 돌기는 그대로", () => {
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "f"))).toEqual([1, 2, 3, 0]);
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "b"))).toEqual([3, 0, 1, 2]);
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "d1"))).toEqual([0, 1, 2, 3]);
    // 12/11 앞·뒷모습 너머 (원래 모형을 서쪽 쪽으로 돌린 장): 앞모습 가까이는 앞모습처럼, 뒷모습 가까이는 뒷모습처럼, 서쪽 옆 가까이는 반 바퀴
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "p3"))).toEqual([1, 2, 3, 0]);
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "q3"))).toEqual([3, 0, 1, 2]);
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "p1"))).toEqual([2, 3, 0, 1]);
    expect([0, 1, 2, 3].map((d) => turnFurnDir(d, "q1"))).toEqual([2, 3, 0, 1]);
  });

  it("물살: 뒷모습은 아래로 길게(고물에서), 앞모습은 짧은 물살 + 뱃머리 물보라", () => {
    const b = turnWake("yw_basic", "b", 30, 3, 0);
    const f = turnWake("yw_basic", "f", 30, 3, 0);
    expect(b.g.h).toBeGreaterThan(60);
    expect(f.g.h).toBeLessThan(30);
    expect(f.bow).toBeTruthy();
    expect(b.ay).toBe(0);
    expect(f.ay).toBe(f.g.h - 1);
  });
});
