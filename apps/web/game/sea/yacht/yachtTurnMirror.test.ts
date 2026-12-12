import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { YACHT_DECK_DESIGNS, yachtGeom, type YachtMotion, type YachtPose } from "@tomb/protocol";
import { stepYachtView } from "./yachtDriveFace";
import { loadTurn, setTurnLoader, stepViewName, type TurnData } from "./yachtTurnArt";
import { yachtSeenAngle, yachtSeenView, yachtTurnTick, type YachtTurnState } from "./yachtTurnStep";

// 12/11 운영자 「달빛낚시 배(폰툰) 360도 돌리면 분홍 천막이 왼쪽 오른쪽 왔다갔다」·「좌→위→우 / 우→위→좌 / 좌→아래→우 / 우→아래→좌 … 흐름대로 안 가고 좌우 반전」:
// 서쪽 옆모습은 동쪽 옆모습의 거울이라, 예전엔 앞·뒷모습에서 거울로 바꿔 그 장에서 비대칭 구조물(천막·선실·키)이 좌우로 통째로 튀었다.
// 구운 그림(public/yacht-turn)의 좌·우현 항해등(빨강 좌현 · 초록 우현)으로 보이는 장마다 「모형이 원래인지 거울인지」(뱃머리 방향 × 좌현→우현 방향의 부호)를 재서,
// 돌기 동안(옆모습 사이)엔 한 번도 바뀌지 않고, 보이는 각이 실제 뱃머리 각과 같으며, 거울 ↔ 원래는 옆모습에 닿을 때만 바뀌는지 본다. 내 화면 · 손님 화면 · PC 방향키 · 폰 조이스틱
// 12/12 운영자 「요트 모양 바뀐 거 하나도 없잖아」: 서쪽 옆모습도 거울이 아니라 실제로 180° 돌린 그림 — 이제 어느 장도 거울로 그리지 않는다.
// 보이는 장 = 원래 모형을 실제 각 A(= f 1 ? ph : 180 − ph)로 본 장 (yachtTurnView). 장마다 모형 쪽이 늘 원래(+1)이고, 장끼리 각이 22.5°씩만 움직이는지 본다

const ROOT = join(__dirname, "..", "..", "..", "public", "yacht-turn");
const NAV_RED = 0xff8a7a;
const NAV_GREEN = 0x9affb0;
const all = new Map<string, TurnData>();
const g = yachtGeom("modern", 2)!;

beforeAll(async () => {
  setTurnLoader(async (key) => {
    try {
      const b = readFileSync(join(ROOT, `${key}.bin`));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    } catch {
      return null;
    }
  });
  for (const d of YACHT_DECK_DESIGNS)
    for (const t of [1, 2, 3]) {
      const x = await loadTurn(`${d}${t}`);
      if (x) all.set(`${d}${t}`, x);
    }
});

type Dir = { n: string; ax: number; ay: number };
const PC: Dir[] = [
  { n: "→", ax: 1, ay: 0 },
  { n: "↘", ax: 1, ay: 1 },
  { n: "↓", ax: 0, ay: 1 },
  { n: "↙", ax: -1, ay: 1 },
  { n: "←", ax: -1, ay: 0 },
  { n: "↖", ax: -1, ay: -1 },
  { n: "↑", ax: 0, ay: -1 },
  { n: "↗", ax: 1, ay: -1 },
];
const [R, , D, , L, , U] = PC;
const PAD = (tw: number): Dir[] =>
  PC.map((d) => {
    const a = Math.atan2(d.ay, d.ax) + (tw * Math.PI) / 180;
    return { n: d.n, ax: Math.cos(a) * 0.95, ay: Math.sin(a) * 0.95 };
  });

/** 보이는 그림 한 장: 뒤집힘 f · 돌린 각 ph · 실제 뱃머리 각 ang (0 동 · 90 남 · 180 서 · 270 북) */
type Fr = { f: 1 | -1; ph: number; ang: number };
type View = (s: YachtTurnState) => { f: 1 | -1; ph: number };
/** 예전 규칙 (앞·뒷모습에서 vf와 같이 거울을 바꿈) — 이 시험이 그 튐을 잡는지 확인용 */
const legacy: View = (s) => ({ f: s.vf, ph: s.step * 22.5 });

/** 내 배 몰기 + 보이는 장 (손님 = 보낸 자리를 늦게 받아 같은 규칙으로 돌림) — 바뀐 장만 */
function sim(segs: { d: Dir; ms: number }[], f0: 1 | -1, view: View = yachtSeenView): { own: Fr[]; guest: Fr[] } {
  const m: YachtMotion = { x: 2000, y: 2000, vx: 0, vy: 0, f: f0 };
  const ts: YachtTurnState = { step: 0, vf: f0, turnAt: 0, flipAt: 0, fast: false };
  const gs: YachtTurnState = { step: 0, vf: f0, turnAt: 0, flipAt: 0, fast: false };
  const own: Fr[] = [];
  const guest: Fr[] = [];
  const sent: { t: number; p: YachtPose }[] = [{ t: 0, p: { x: m.x, y: m.y, f: f0 } }];
  let t = 1000;
  let prevY = m.y;
  let gy = m.y;
  const push = (out: Fr[], s: YachtTurnState) => {
    const v = view(s);
    const ang = (((s.vf === 1 ? s.step * 22.5 : 180 - s.step * 22.5) % 360) + 360) % 360;
    const last = out.at(-1);
    if (!last || last.f !== v.f || last.ph !== v.ph) out.push({ ...v, ang });
  };
  for (const sg of segs)
    for (let e = 0; e < sg.ms; e += 16, t += 16) {
      stepYachtView(m, { ax: sg.d.ax, ay: sg.d.ay, run: false }, 16, 2, g, () => true, t, ts.step === 0 && ts.vf === m.f);
      yachtTurnTick(ts, { target: m.o ? m.o * 4 : 0, tf: m.f, free: true, ready: true, reduced: false, vy: m.y - prevY, now: t });
      prevY = m.y;
      push(own, ts);
      if (t % 128 === 0) sent.push({ t: t + 40, p: m.o ? { x: m.x, y: m.y, f: m.f, o: m.o } : { x: m.x, y: m.y, f: m.f } });
      const q = [...sent].reverse().find((x) => x.t <= t - 140)?.p ?? sent[0].p;
      yachtTurnTick(gs, { target: q.o ? q.o * 4 : 0, tf: q.f, free: true, ready: true, reduced: false, vy: q.y - gy, now: t });
      gy = q.y;
      push(guest, gs);
    }
  return { own, guest };
}

/** 화면이 그리는 장 (12/12 — 실제 각의 원래 모형 장, 뒤집지 않음). legacy = 12/11까지의 그리기 (f −1이면 그 ph 장을 거울로) */
function drawn(fr: Fr, legacyDraw: boolean): { n: ReturnType<typeof stepViewName>; s: number } {
  if (legacyDraw) return { n: stepViewName(Math.round(fr.ph / 22.5)), s: fr.f };
  return { n: stepViewName(Math.round(yachtSeenAngle(fr.f, fr.ph) / 22.5)), s: 1 };
}

/** 구운 그림에서 잰 모형 쪽 (+1 원래 · −1 거울): 뱃머리 방향 × 좌현등→우현등 방향 (보이는 대로 뒤집어서). 옆모습(구운 그림 아님)은 null */
function chirality(d: TurnData, fr: Fr, legacyDraw = false): number | null {
  const { n, s } = drawn(fr, legacyDraw);
  if (!n) return null;
  const v = d.views.find((x) => x.n === n)!;
  const red = v.lights.find((l) => l[2] === NAV_RED)!;
  const grn = v.lights.find((l) => l[2] === NAV_GREEN)!;
  const bx = s * (v.bow[0] - v.stern[0]);
  const by = v.bow[1] - v.stern[1];
  const rx = s * (grn[0] - red[0]);
  const ry = grn[1] - red[1];
  return Math.sign(bx * ry - by * rx);
}

/**
 * 보이는 장 목록에서 문제: 보이는 각 ≠ 실제 뱃머리 각 · 그린 모형이 거울인 장 · 장끼리 22.5°보다 크게 튄 곳.
 * legacyDraw(12/11까지 그리기)는 돌기 중 모형 좌우가 바뀐 곳을 잡는다 (옛 시험 그대로)
 */
function judge(d: TurnData, frs: Fr[], legacyDraw = false): string[] {
  const bad: string[] = [];
  let ch: number | null = null;
  frs.forEach((fr, i) => {
    const seen = yachtSeenAngle(fr.f, fr.ph);
    if (Math.abs(seen - fr.ang) > 1e-6) bad.push(`${i}: 보이는 각 ${seen} ≠ 뱃머리 ${fr.ang}`);
    const c = chirality(d, fr, legacyDraw);
    if (legacyDraw) {
      if (c === null) {
        ch = null;
        return;
      }
      if (ch !== null && c !== ch) bad.push(`${i}: ${fr.ang}°에서 모형 좌우가 뒤집힘 (${ch} → ${c})`);
      ch = c;
      return;
    }
    if (c !== null && c !== 1) bad.push(`${i}: ${fr.ang}° 거울 모형`);
    if (i > 0) {
      const da = Math.abs(((yachtSeenAngle(frs[i - 1].f, frs[i - 1].ph) - seen + 540) % 360) - 180);
      if (da > 22.5 + 1e-6) bad.push(`${i}: ${fr.ang}° 한 번에 ${da}° 튐`);
    }
  });
  return bad;
}

const PATHS: { k: string; f0: 1 | -1; segs: Dir[] }[] = [
  { k: "좌→위→우", f0: -1, segs: [L, U, R] },
  { k: "우→위→좌", f0: 1, segs: [R, U, L] },
  { k: "좌→아래→우", f0: -1, segs: [L, D, R] },
  { k: "우→아래→좌", f0: 1, segs: [R, D, L] },
  { k: "한 바퀴 0→360", f0: 1, segs: [R, D, L, U, R] },
  { k: "한 바퀴 360→0", f0: 1, segs: [R, U, L, D, R] },
];

describe("요트 한 바퀴: 비대칭 구조물이 좌우로 튀지 않는다", { timeout: 60_000 }, () => {
  it("구운 장마다 모형 쪽: 0~90°(옆→앞)·−90~0°(뒤→옆)·앞·뒷모습 너머 p·q(서쪽으로 돈 원래 모형) 모두 원래 모형", () => {
    expect(all.size).toBe(15);
    for (const [k, d] of all)
      for (const v of d.views) {
        const fr: Fr = { f: 1, ph: v.phi > 180 ? v.phi - 360 : v.phi, ang: 0 };
        expect(chirality(d, fr), `${k} ${v.n}`).toBe(1);
      }
  });

  it("예전 그리기(f −1이면 거울)는 이 시험에 걸린다 (앞·뒷모습에서 거울로 바뀌어 천막이 좌우로 튐)", () => {
    const d = all.get("party1")!;
    for (const P of PATHS) {
      const { own } = sim(
        P.segs.map((x) => ({ d: x, ms: 1500 })),
        P.f0,
        legacy,
      );
      const j = judge(d, own, true);
      if (process.env.YT_TABLE) console.log(`[표] 예전 ${P.k}: ${own.map((x) => `${x.ang}${x.f < 0 ? "거울" : ""}`).join(" ")} → ${j.join(" / ")}`);
      expect(j.length, P.k).toBeGreaterThan(0);
    }
  });

  it("운영자 네 경로 + 한 바퀴 (PC·폰 · 가운데 짧게~길게): 15척 모두 거울 장 0 · 한 장씩(22.5°)만 돈다 · 끝은 그 쪽 옆모습", () => {
    const bad: string[] = [];
    for (const [k, d] of all)
      for (const dirs of [PC, PAD(-8), PAD(8)])
        for (const P of PATHS)
          for (const mid of [120, 300, 1500]) {
            const segs = P.segs.map((x, i) => ({ d: dirs[PC.indexOf(x)], ms: i > 0 && i < P.segs.length - 1 ? mid : 1500 }));
            const { own, guest } = sim(segs, P.f0);
            if (process.env.YT_TABLE && k === "party1" && dirs === PC && mid === 1500) console.log(`[표] 지금 ${P.k}: ${own.map((x) => `${x.ang}${x.f < 0 ? "거울" : ""}`).join(" ")}`);
            for (const [who, fr] of [
              ["내 화면", own],
              ["손님", guest],
            ] as const)
              for (const b of judge(d, fr)) bad.push(`${k} ${P.k} ${mid}ms ${who} ${b}`);
            // 끝 옆모습은 그 쪽 (동 · 서 — 서쪽은 실제로 돌린 서쪽 옆모습 그림)
            const end = own.at(-1)!;
            expect(end.ph, `${k} ${P.k}`).toBe(0);
            expect(end.f, `${k} ${P.k}`).toBe(P.segs.at(-1) === R ? 1 : -1);
          }
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it("8방향 모든 세 키 (PC·폰): 거울 장 0 · 한 장씩만 (party1)", () => {
    const d = all.get("party1")!;
    const bad: string[] = [];
    for (const dirs of [PC, PAD(-8), PAD(8)])
      for (const f0 of [1, -1] as const)
        for (const a of dirs)
          for (const b of dirs)
            for (const c of dirs)
              for (const h of [80, 450, 1500]) {
                if (a === b || b === c) continue;
                const { own, guest } = sim(
                  [
                    { d: a, ms: 1500 },
                    { d: b, ms: h },
                    { d: c, ms: 1800 },
                  ],
                  f0,
                );
                for (const x of [...judge(d, own), ...judge(d, guest)]) bad.push(`f${f0} ${a.n}${b.n}${c.n} ${h}ms ${x}`);
              }
    expect(bad.slice(0, 20)).toEqual([]);
  });
});
