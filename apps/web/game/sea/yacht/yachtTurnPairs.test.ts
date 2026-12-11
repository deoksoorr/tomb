import { describe, expect, it } from "vitest";
import { yachtGeom, type YachtMotion, type YachtPose } from "@tomb/protocol";
import { stepYachtView } from "./yachtDriveFace";
import { yachtTurnTick, type YachtTurnState } from "./yachtTurnStep";

// 12/11 운영자 「좌측으로 가다가 아래키만 누른 상태에서 오른쪽으로 돌면, 약간 좌측으로 살짝 돌고 오른쪽으로 간다」:
// 8방향 모든 쌍·세 단계(가운데 짧게~길게)를 PC 방향키·폰 조이스틱으로 몰아 보이는 각(장·뱃머리)을 프레임마다 적고,
// 같은 입력 동안 도는 쪽이 한 번이라도 거꾸로 바뀌거나(반대 회전) 180°보다 길게 돌면 실패. 내 화면 · 손님 화면(서버로 받은 자리) 둘 다

const g = yachtGeom("modern", 2)!;
const okAll = (): boolean => true;
const FRAME = 16;
const DRIVE_SEND_MS = 125;
const INTERP_MS = 140;
const NET_MS = 40;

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
/** 폰 조이스틱: 단위 벡터 + 손 흔들림 (8° 비틀림) */
const PAD = (tw: number): Dir[] =>
  PC.map((d) => {
    const a = Math.atan2(d.ay, d.ax) + (tw * Math.PI) / 180;
    return { n: d.n, ax: Math.cos(a) * 0.95, ay: Math.sin(a) * 0.95 };
  });

/** 보이는 각 (도 — 0 동 · 90 남(앞모습) · 180 서 · 270 북(뒷모습)) */
const angOf = (step: number, vf: 1 | -1) => (((vf === 1 ? step * 22.5 : 180 - step * 22.5) % 360) + 360) % 360;
const dAng = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

type Frame = { t: number; seg: number; step: number; vf: 1 | -1; ang: number; head: number; f: number; o: number };
type Seg = { d: Dir; ms: number };

/** 내 배 몰기 + 보이는 장 · 손님 화면(보낸 자리를 늦춰 이은 것) */
function sim(segs: Seg[], f0: 1 | -1): { own: Frame[]; guest: Frame[] } {
  const m: YachtMotion = { x: 2000, y: 2000, vx: 0, vy: 0, f: f0 };
  const ts: YachtTurnState = { step: 0, vf: f0, turnAt: 0, flipAt: 0, fast: false };
  const gs: YachtTurnState = { step: 0, vf: f0, turnAt: 0, flipAt: 0, fast: false };
  const own: Frame[] = [];
  const guest: Frame[] = [];
  const buf: { t: number; p: YachtPose; seg: number }[] = [{ t: 0, p: { x: m.x, y: m.y, f: f0 }, seg: 0 }];
  let sent = "";
  let sendAt = 0;
  let prevY = m.y;
  let gPrev: YachtPose = { x: m.x, y: m.y, f: f0 };
  let t = 1000;
  segs.forEach((sg, si) => {
    for (let e = 0; e < sg.ms; e += FRAME, t += FRAME) {
      stepYachtView(m, { ax: sg.d.ax, ay: sg.d.ay, run: false }, FRAME, 2, g, okAll, t, ts.step === 0 && ts.vf === m.f);
      const p: YachtPose = m.o ? { x: m.x, y: m.y, f: m.f, o: m.o } : { x: m.x, y: m.y, f: m.f };
      yachtTurnTick(ts, { target: m.o ? m.o * 4 : 0, tf: m.f, free: true, ready: true, reduced: false, vy: m.y - prevY, now: t });
      own.push({ t, seg: si, step: ts.step, vf: ts.vf, ang: angOf(ts.step, ts.vf), head: (Math.atan2(m.vy, m.vx) * 180) / Math.PI, f: m.f, o: m.o ?? 0 });
      prevY = m.y;
      const sig = `${Math.round(p.x * 10)},${Math.round(p.y * 10)},${p.f},${p.o ?? 0}`;
      if (sig !== sent && t >= sendAt) {
        sent = sig;
        sendAt = t + DRIVE_SEND_MS;
        buf.push({ t: t + NET_MS, p, seg: si });
      }
      // 손님: SeaYachtSail interp 그대로 (받은 것만)
      const have = buf.filter((x) => x.t <= t);
      const at = t - INTERP_MS;
      while (have.length > 2 && have[1].t <= at) have.shift();
      const a = have[0];
      const c = have[1];
      // 손님 구간 = 그 자리를 보낸 때 선장이 누르던 구간 (늦게 받는 만큼 밀림)
      let q: YachtPose;
      let gseg = a.seg;
      if (!c || at <= a.t) q = a.p;
      else {
        const k = Math.min(1, (at - a.t) / Math.max(1, c.t - a.t));
        const w = k < 0.5 ? a : c;
        gseg = w.seg;
        q = { x: a.p.x + (c.p.x - a.p.x) * k, y: a.p.y + (c.p.y - a.p.y) * k, f: w.p.f, ...(w.p.o ? { o: w.p.o } : {}) };
      }
      yachtTurnTick(gs, { target: q.o ? q.o * 4 : 0, tf: q.f, free: true, ready: true, reduced: false, vy: q.y - gPrev.y, now: t });
      guest.push({ t, seg: gseg, step: gs.step, vf: gs.vf, ang: angOf(gs.step, gs.vf), head: 0, f: q.f, o: q.o ?? 0 });
      gPrev = q;
    }
  });
  return { own, guest };
}

/** 같은 입력 동안 도는 쪽이 바뀐 횟수 · 180°보다 길게 돈 것 · 끝 각 */
function judge(fr: Frame[], segs: number): { rev: number; long: number } {
  let rev = 0;
  let long = 0;
  for (let s = 0; s < segs; s++) {
    // 앞 구간 마지막 프레임부터 (키를 바꾼 그 프레임에 거꾸로 한 장 가는 것도 센다)
    const i0 = fr.findIndex((x) => x.seg === s);
    const xs = fr.filter((x, i) => x.seg === s || (i === i0 - 1 && i0 > 0));
    let dir = 0;
    let arc = 0;
    for (let i = 1; i < xs.length; i++) {
      const d = dAng(xs[i - 1].ang, xs[i].ang);
      if (!d) continue;
      if (dir && Math.sign(d) !== dir) rev++;
      dir = Math.sign(d);
      arc += Math.abs(d);
    }
    if (arc > 180 + 1e-6) long++;
  }
  return { rev, long };
}

/** YT_TABLE=1: 보고용 표 (내 화면·손님 · 반대 회전 있는 경우 수 · 좌→아래→우 같은 대표 쌍) */
function report(k: string, bad: string[], n: number) {
  const own = bad.filter((x) => x.startsWith("내 화면"));
  const gst = bad.filter((x) => x.startsWith("손님"));
  console.log(`[표] ${k} 경우 ${n} · 내 화면 반대 ${own.length} · 손님 반대 ${gst.length}`);
  for (const q of ["f-1 ←→↓(1500ms)→→", "f1 →→↓(1500ms)→←", "f-1 ←→↑(1500ms)→→", "f1 →→↑(1500ms)→←"]) console.log(`[표]   ${q}: ${bad.filter((x) => x.includes(q)).join(" / ") || "0"}`);
}

const HOLD = [80, 200, 450, 1500];

function sweep(dirs: Dir[]) {
  const bad: string[] = [];
  let n = 0;
  for (const f0 of [1, -1] as const)
    for (const a of dirs)
      for (const b of dirs)
        for (const c of dirs)
          for (const h of HOLD) {
            if (a === b || b === c) continue;
            const segs = [
              { d: a, ms: 1500 },
              { d: b, ms: h },
              { d: c, ms: 1800 },
            ];
            const r = sim(segs, f0);
            n++;
            for (const [who, fr] of [
              ["내 화면", r.own],
              ["손님", r.guest],
            ] as const) {
              const j = judge(fr, 3);
              if (j.rev || j.long) bad.push(`${who} f${f0} ${a.n}→${b.n}(${h}ms)→${c.n} 반대 ${j.rev} 먼 길 ${j.long}`);
            }
          }
  return { bad, n };
}

describe("요트 돌기: 8방향 모든 쌍 · 언제나 짧은 쪽", () => {
  it("PC 방향키: 반대로 도는 프레임 0", () => {
    const { bad, n } = sweep(PC);
    if (process.env.YT_TABLE) report("PC", bad, n);
    expect(n).toBeGreaterThan(1000);
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it("폰 조이스틱(흔들림 ±8°): 반대로 도는 프레임 0", () => {
    for (const tw of [-8, 0, 8]) {
      const { bad, n } = sweep(PAD(tw));
      if (process.env.YT_TABLE) report(`폰 ${tw}°`, bad, n);
      expect(bad.slice(0, 20), `흔들림 ${tw}°`).toEqual([]);
    }
  });

  it("← → ↓ → → : 앞모습에서 오른쪽은 앞 → 오른쪽 아래 → 오른쪽 (왼쪽으로 한 장도 안 감)", () => {
    const { own, guest } = sim(
      [
        { d: PC[4], ms: 1500 },
        { d: PC[2], ms: 1500 },
        { d: PC[0], ms: 1500 },
      ],
      -1,
    );
    for (const fr of [own, guest]) {
      const i0 = fr.findIndex((x) => x.seg === 2);
      const last = fr.filter((x, i) => x.seg === 2 || i === i0 - 1);
      const angs = last.map((x) => x.ang).filter((a, i, l) => i === 0 || a !== l[i - 1]);
      expect(angs[0]).toBe(90);
      expect(angs.at(-1)).toBe(0);
      expect(angs.every((a) => a <= 90)).toBe(true);
    }
  });

  it("어제 고친 것 그대로: 앞·뒷모습에서 대각선 ↖ ↔ ↗ 은 좌우(뱃머리)가 안 바뀐다", () => {
    for (const [up, l, r] of [
      [PC[6], PC[5], PC[7]],
      [PC[2], PC[3], PC[1]],
    ])
      for (const f0 of [1, -1] as const) {
        const { own } = sim(
          [
            { d: up, ms: 1200 },
            { d: l, ms: 900 },
            { d: r, ms: 900 },
            { d: l, ms: 900 },
          ],
          f0,
        );
        const after = own.filter((x) => x.seg >= 1);
        expect(new Set(after.map((x) => x.f)).size).toBe(1);
        expect(new Set(after.map((x) => `${x.step},${x.vf}`)).size).toBe(1);
      }
  });
});
