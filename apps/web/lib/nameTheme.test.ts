import { describe, expect, it } from "vitest";
import { NAME_THEMES } from "@tomb/protocol";
import { nameColorSpec, nameStyleIds, nameStyleRef, hasNameStyle } from "./nameStyle";
import { resellBuyNote, resellKindBlock } from "./resell";
import { SPARK_COPY, sparkGoods, sparkIsPermanent } from "./sparkShop/catalog";
import {
  bakeNameTheme,
  NAME_THEME_ART,
  NAME_THEME_FRAMES,
  NAME_THEME_LOOP_MS,
  nameThemeExtents,
  nameThemeFrameAt,
  nameThemeFrameSize,
  nameThemeMoves,
  nameThemeTopLift,
  NAME_THEME_PLATE_H,
  NAME_THEME_TOP,
  nameThemePlateW,
  drawNameTheme,
  nameThemeHaloRects,
  NAME_THEME_SWEEP,
  nameThemeSweepRgb,
  NAME_THEME_MOTION,
  NAME_THEME_SWEEP_W,
  nameThemeDecoMove,
  nameThemeWaveDy,
  nameThemeSweepAt,
  nameThemeNeonOn,
} from "@/game/sprites/nameThemeArt";

// 12/17 반짝 공방 이름표 테마: 색 표 · 채팅/랭킹(HTML)용 spec · 가게 · 굽기

/** 가짜 2D 캔버스 (그리기 호출만 받는다, 글자 폭 = 글자 수 × 11) */
function fakeCanvas(): HTMLCanvasElement {
  const grad = { addColorStop: () => undefined };
  const ctx: Record<string, unknown> = new Proxy(
    {},
    {
      get: (t: Record<string, unknown>, k: string) => {
        if (k in t) return t[k];
        if (k === "measureText") return (s: string) => ({ width: s.length * 11 });
        if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
        return () => undefined;
      },
      set: (t, k: string, v) => {
        t[k] = v;
        return true;
      },
    },
  );
  const cv = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return cv;
}

describe("이름표 테마 색 표", () => {
  it("18종 모두 그림이 있고 HTML용 spec(kind theme)이 나온다", () => {
    for (const r of NAME_THEMES) {
      expect(NAME_THEME_ART[r.theme]).toBeTruthy();
      const s = nameColorSpec(r.id);
      expect(s?.kind).toBe("theme");
      if (s?.kind !== "theme") continue;
      expect(s.stops.length).toBeGreaterThanOrEqual(2);
      for (const c of s.stops) expect(Number.isInteger(c) && c >= 0 && c <= 0xffffff).toBe(true);
    }
  });

  it("채팅·랭킹 줄에도 실린다 (nameStyleIds) — 기존 이름 글자와 같은 길", () => {
    expect(nameStyleIds(["nt_aurora"])).toEqual(["nt_aurora"]);
    const ref = nameStyleRef(["nt_aurora", "np_wood"]);
    expect(ref.color).toBe("nt_aurora");
    expect(hasNameStyle(ref)).toBe(true);
  });

  it("움직임: 프레임 여러 장 · 한 바퀴에 맞아 돈다", () => {
    expect(nameThemeFrameAt(0, NAME_THEME_FRAMES)).toBe(0);
    expect(nameThemeFrameAt(NAME_THEME_LOOP_MS, NAME_THEME_FRAMES)).toBe(0);
    expect(nameThemeFrameAt(NAME_THEME_LOOP_MS - 1, NAME_THEME_FRAMES)).toBe(NAME_THEME_FRAMES - 1);
    expect(nameThemeFrameAt(12345, 1)).toBe(0);
    // 12/17 모든 등급이 움직인다 (고급 한지 족자도 빛줄기·숨쉬기). 16~24장 · 1.5~3초
    for (const r of NAME_THEMES) expect(nameThemeMoves(NAME_THEME_ART[r.theme])).toBe(true);
    expect(NAME_THEME_FRAMES).toBeGreaterThanOrEqual(16);
    expect(NAME_THEME_FRAMES).toBeLessThanOrEqual(24);
    expect(NAME_THEME_LOOP_MS).toBeGreaterThanOrEqual(1500);
    expect(NAME_THEME_LOOP_MS).toBeLessThanOrEqual(3000);
  });

  it("굽기: 움직이면 프레임 NAME_THEME_FRAMES장, 멈춤(절전·움직임 줄이기)이면 1장. 모든 테마가 그려진다", () => {
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      for (const still of [false, true]) {
        const b = bakeNameTheme("홍길동", a, { font: "11px Galmuri11", legend: r.grade === "legend", rare: r.grade !== "fine", still, make: fakeCanvas });
        const want = !still && nameThemeMoves(a) ? NAME_THEME_FRAMES : 1;
        expect(b.frames).toBe(want);
        expect(b.canvas.width).toBe(b.frameW * want);
        expect(b.frameW).toBe(nameThemeFrameSize(33).w);
      }
      // 장식이 프레임 여백 안에 든다 (잘림 없음)
      const ex = nameThemeExtents(a);
      expect(ex.side).toBeLessThan(26);
      expect(ex.top).toBeLessThan(28);
    }
  });
});

describe("반짝 공방 [이름표] 탭", () => {
  it("탭이 열려 있고 18종을 영구로 판다", () => {
    const tab = SPARK_COPY.tabs.find((t) => t.label === "이름 글자")!;
    expect(tab.ready).toBe(true);
    const goods = sparkGoods().filter((g) => g.group.startsWith("이름 글자"));
    expect(goods).toHaveLength(18);
    for (const g of goods) expect(sparkIsPermanent(g.id)).toBe(true);
    expect(sparkIsPermanent("bt_cloud")).toBe(false);
  });

  it("되팔기 불가", () => {
    expect(resellKindBlock("nt_crown")).not.toBeNull();
    expect(resellBuyNote("nt_crown")).toContain("이름 글자");
  });
});

/** WCAG 상대 휘도 · 대비 */
function lum(h: string): number {
  const n = parseInt(h.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** 그리기 자리만 적는 가짜 캔버스 (fillRect·strokeRect·drawImage의 x, y, w, h) */
function recordCanvas(rects: [number, number, number, number][]): HTMLCanvasElement {
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => {
      if (k in t) return t[k];
      if (k === "measureText") return (s: string) => ({ width: s.length * 12 });
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
      if (k === "fillRect" || k === "strokeRect") return (x: number, y: number, w: number, h: number) => rects.push([x, y, w, h]);
      if (k === "drawImage") return (_i: unknown, x: number, y: number) => rects.push([x, y, 0, 0]);
      return () => undefined;
    },
    set: (t, k: string, v) => {
      t[k] = v;
      return true;
    },
  });
  return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

describe("이름표 테마 읽힘 (12/17 손질)", () => {
  it("글자 단마다 외곽선과 WCAG 대비 4.5 이상, 단은 2~3개", () => {
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      const stops = a.tgH ?? a.tg ?? [];
      expect(stops.length, r.theme).toBeGreaterThanOrEqual(2);
      expect(stops.length, r.theme).toBeLessThanOrEqual(3);
      for (const s of stops) expect(contrast(s, a.out), `${r.theme} ${s}/${a.out}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("밝은 판(대리석·한지): 글자 단마다 판과 대비 4.5 이상, 외곽선은 판과 1.8 이상 (12/17 신고)", () => {
    const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
    let light = 0;
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      if (lum(hex(a.fill)) < 0.3) continue;
      light++;
      for (const p of [a.fill, a.light]) {
        for (const s of a.tgH ?? a.tg ?? []) expect(contrast(s, hex(p)), `${r.theme} ${s}/판`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(a.out, hex(p)), `${r.theme} 외곽선/판`).toBeGreaterThanOrEqual(1.5);
      }
      expect(contrast(a.out, hex(a.fill)), `${r.theme} 외곽선/판`).toBeGreaterThanOrEqual(1.8);
    }
    expect(light).toBeGreaterThanOrEqual(2);
  });

  it("한지 족자는 위 장식(매듭)이 없고 칭호 자리도 그만큼 내려온다", () => {
    expect(NAME_THEME_ART.hanji.top).toBeUndefined();
    expect(nameThemeExtents(NAME_THEME_ART.hanji).top).toBeLessThan(nameThemeExtents(NAME_THEME_ART.marble).top);
  });

  it("세로 단은 밝은색끼리 섞지 않는다: 첫 단과 끝 단 대비 1.4 이상", () => {
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      if (a.tgH) continue;
      const s = a.tg!;
      expect(contrast(s[0], s[s.length - 1]), r.theme).toBeGreaterThanOrEqual(1.4);
    }
  });

  it("반짝이·입자·광택·장식이 위로는 칭호 자리(판 윗변 − 위 장식) 아래에만 그려진다 (모든 프레임)", () => {
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      const limit = NAME_THEME_TOP - nameThemeExtents(a).top;
      for (let f = 0; f < NAME_THEME_FRAMES; f++) {
        const rects: [number, number, number, number][] = [];
        const cv = recordCanvas(rects);
        drawNameTheme(cv.getContext("2d")!, 100, NAME_THEME_TOP + NAME_THEME_PLATE_H, "달빛나그네", a, f / NAME_THEME_FRAMES, {
          font: "12px Galmuri11",
          legend: r.grade === "legend",
          rare: r.grade !== "fine",
          still: false,
          scratch: () => recordCanvas([]),
        });
        for (const [, y] of rects) expect(y, `${r.theme} f${f}`).toBeGreaterThanOrEqual(limit - 0.01);
      }
    }
  });

  it("반짝이·입자는 글자 칸(판 안쪽)과 겹치지 않는다", () => {
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      if (!a.spark && !a.part) continue;
      const tw = 5 * 12;
      const W = nameThemePlateW(tw);
      const x0 = 100 - W / 2;
      const y0 = NAME_THEME_TOP;
      // 글자 칸 = 외곽선 포함 글자 자리
      const tx0 = x0 + (W - tw) / 2 - 1;
      const tx1 = tx0 + tw + 2;
      const ty0 = y0 + 3;
      const ty1 = y0 + NAME_THEME_PLATE_H - 3;
      const opt = { font: "12px Galmuri11", legend: r.grade === "legend", rare: r.grade !== "fine", scratch: () => recordCanvas([]) };
      // 광택은 판 바탕 위(글자 밑)에 깔리므로 빼고 본다
      const b = { ...a, shine: false };
      for (let f = 0; f < NAME_THEME_FRAMES; f++) {
        const rects: [number, number, number, number][] = [];
        drawNameTheme(recordCanvas(rects).getContext("2d")!, 100, y0 + NAME_THEME_PLATE_H, "달빛나그네", b, f / NAME_THEME_FRAMES, { ...opt, still: false });
        // 작은 점(반짝이·입자·판 무늬 = 5px 이하)만 본다
        const fx = rects.filter(([, , w, h]) => w > 0 && w <= 5 && h <= 5);
        for (const [x, y, w, h] of fx) {
          const inside = x + w > tx0 && x < tx1 && y + h > ty0 && y < ty1;
          if (inside) expect.fail(`${r.theme} f${f}: (${x}, ${y}) ${w}x${h} 가 글자 칸에`);
        }
      }
    }
  });

  it("칭호 자리: 위 장식이 있으면 장식 꼭대기 위로, 없으면 판 윗변 위로 (글자 칸 위에서 잰 높이)", () => {
    const labelH = 14;
    for (const sc of [1, 2]) {
      for (const r of NAME_THEMES) {
        const a = NAME_THEME_ART[r.theme];
        const ex = nameThemeExtents(a);
        const lift = nameThemeTopLift(a, labelH * sc, sc);
        // 글자 칸 가운데 = 판 가운데 → 칭호 아래 끝(글자 칸 위 − lift)이 장식 꼭대기와 같거나 위
        const cellTop = -labelH * sc / 2;
        const decoTop = -(NAME_THEME_PLATE_H / 2 + ex.top) * sc;
        expect(cellTop - lift, r.theme).toBeLessThanOrEqual(decoTop + 1e-9);
        if (ex.top === 0) expect(cellTop - lift).toBeCloseTo(-(NAME_THEME_PLATE_H / 2) * sc);
        expect(lift).toBeGreaterThan(0);
      }
    }
    // 왕관(장식 있음)은 장식 없는 불씨 화로보다 장식 높이만큼 더 올라간다
    const crownEx = nameThemeExtents(NAME_THEME_ART.crown).top;
    const emberEx = nameThemeExtents(NAME_THEME_ART.ember).top;
    expect(nameThemeTopLift(NAME_THEME_ART.crown, 14, 1) - nameThemeTopLift(NAME_THEME_ART.ember, 14, 1)).toBe(crownEx - emberEx);
  });

  it("판 둘레 빛(헤일로)은 판 밖에만 · 글자 칸과 칭호 자리를 넘지 않는다 (낮·밤·멈춤, 모든 프레임)", () => {
    const tw = 60;
    const W = nameThemePlateW(tw);
    const x0 = 100 - Math.round(W / 2);
    const y0 = NAME_THEME_TOP;
    const H = NAME_THEME_PLATE_H;
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      const top = y0 - nameThemeExtents(a).top;
      for (const night of [false, true])
        for (const still of [false, true])
          for (let f = 0; f < NAME_THEME_FRAMES; f++) {
            const rs = nameThemeHaloRects(a, x0, y0, W, H, f / NAME_THEME_FRAMES, { legend: r.grade === "legend", rare: r.grade !== "fine", still, night });
            expect(rs.length).toBeGreaterThan(0);
            for (const q of rs) {
              const inPlate = q.x + q.w > x0 && q.x < x0 + W && q.y + q.h > y0 && q.y < y0 + H;
              expect(inPlate, `${r.theme} 빛이 판 안에 (${q.x},${q.y})`).toBe(false);
              expect(q.y, r.theme).toBeGreaterThanOrEqual(top);
              expect(q.a).toBeLessThanOrEqual(1);
            }
          }
    }
  });

  it("빛 세기: 전설 > 희귀 > 고급, 밤이 낮보다 밝고, 멈춤이면 프레임마다 같다", () => {
    const sum = (id: keyof typeof NAME_THEME_ART, g: string, night: boolean, still: boolean, p = 0.25) =>
      nameThemeHaloRects(NAME_THEME_ART[id], 0, 40, 80, NAME_THEME_PLATE_H, p, { legend: g === "legend", rare: g !== "fine", still, night }).reduce((s, q) => s + q.a * (q.w + q.h), 0);
    expect(sum("crown", "legend", false, true)).toBeGreaterThan(sum("crown", "rare", false, true));
    expect(sum("crown", "rare", false, true)).toBeGreaterThan(sum("crown", "fine", false, true));
    expect(sum("jewel", "rare", true, true)).toBeGreaterThan(sum("jewel", "rare", false, true));
    expect(sum("jewel", "rare", false, true, 0)).toBe(sum("jewel", "rare", false, true, 0.5));
  });

  it("빛줄기 글자 색(nameThemeSweepRgb)은 모든 등급에서 외곽선과 대비 4.5 이상", () => {
    const rgb = (h: string) => [16, 8, 0].map((sh) => (parseInt(h.slice(1), 16) >> sh) & 255);
    const toHex = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      for (const s of a.tgH ?? a.tg ?? []) expect(contrast(toHex(nameThemeSweepRgb(rgb(s), rgb(a.out))), a.out), `${r.theme} ${s}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

/** 그리기 기록 캔버스: 프레임마다 그린 내용(모양·위치·투명도·색)을 문자열로 모은다 */
function opsCanvas(ops: string[]): HTMLCanvasElement {
  const grad = { addColorStop: () => undefined };
  const st: Record<string, unknown> = { globalAlpha: 1, fillStyle: "#000" };
  const ctx = new Proxy(st, {
    get: (t, k: string) => {
      if (k in t) return t[k];
      if (k === "measureText") return (s: string) => ({ width: s.length * 12 });
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
      if (k === "fillRect" || k === "strokeRect") return (x: number, y: number, w: number, h: number) => ops.push(`${k}${x.toFixed(1)},${y.toFixed(1)},${w.toFixed(1)},${h.toFixed(1)},${Number(t.globalAlpha).toFixed(2)},${String(t.fillStyle)}`);
      return () => undefined;
    },
    set: (t, k: string, v) => {
      t[k] = v;
      return true;
    },
  });
  return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

describe("이름표 테마 움직임 (12/17 「효과가 움직여야 한다」)", () => {
  // 12/17 2차 운영자 「너무 티가 안 난다」: 변화량 최소치를 크게 올림 (옛 15·40·70)
  const MIN = { fine: 120, rare: 180, legend: 600 } as const;
  const frameOps = (theme: keyof typeof NAME_THEME_ART, grade: "fine" | "rare" | "legend", p: number, still = false) => {
    const ops: string[] = [];
    drawNameTheme(opsCanvas(ops).getContext("2d")!, 100, NAME_THEME_TOP + NAME_THEME_PLATE_H, "달빛나그네", NAME_THEME_ART[theme], p, {
      font: "12px Galmuri11",
      legend: grade === "legend",
      rare: grade !== "fine",
      still,
      scratch: () => opsCanvas([]),
    });
    const W = nameThemePlateW(60);
    for (const q of nameThemeHaloRects(NAME_THEME_ART[theme], 100 - W / 2, NAME_THEME_TOP, W, NAME_THEME_PLATE_H, p, { legend: grade === "legend", rare: grade !== "fine", still }))
      ops.push(`halo${q.x},${q.y},${q.w},${q.h},${q.a.toFixed(2)},${q.col}`);
    return ops;
  };
  const diff = (a: string[], b: string[]) => {
    const sa = new Set(a);
    const sb = new Set(b);
    return a.filter((x) => !sb.has(x)).length + b.filter((x) => !sa.has(x)).length;
  };

  it("이웃 프레임끼리 그림이 실제로 다르고, 등급이 높을수록 더 많이 바뀐다 (모든 테마·모든 프레임)", () => {
    const avg = { fine: [] as number[], rare: [] as number[], legend: [] as number[] };
    for (const r of NAME_THEMES) {
      let sum = 0;
      for (let f = 0; f < NAME_THEME_FRAMES; f++) {
        const d = diff(frameOps(r.theme, r.grade, f / NAME_THEME_FRAMES), frameOps(r.theme, r.grade, ((f + 1) % NAME_THEME_FRAMES) / NAME_THEME_FRAMES));
        expect(d, `${r.theme} f${f}→${f + 1}`).toBeGreaterThan(0);
        sum += d;
      }
      const mean = sum / NAME_THEME_FRAMES;
      expect(mean, `${r.theme} 평균 변화량`).toBeGreaterThanOrEqual(MIN[r.grade]);
      avg[r.grade].push(mean);
    }
    const m = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    expect(m(avg.rare)).toBeGreaterThan(m(avg.fine));
    expect(m(avg.legend)).toBeGreaterThan(m(avg.rare));
  });

  it("멈춤(절전·움직임 줄이기)이면 프레임마다 같다", () => {
    for (const r of NAME_THEMES) expect(diff(frameOps(r.theme, r.grade, 0.1, true), frameOps(r.theme, r.grade, 0.6, true)), r.theme).toBe(0);
  });

  it("기본 설정(절전 꺼짐)에서 시간이 흐르면 프레임이 넘어간다", async () => {
    const { DEFAULT_DEVICE_SETTINGS } = await import("./deviceSettings");
    expect(DEFAULT_DEVICE_SETTINGS.powerSave).toBe(false);
    const seen = new Set<number>();
    for (let t = 0; t < NAME_THEME_LOOP_MS; t += 16) seen.add(nameThemeFrameAt(t, NAME_THEME_FRAMES));
    expect(seen.size).toBe(NAME_THEME_FRAMES);
    // 실제 굽기도 기본(still=false)이면 여러 장
    for (const r of NAME_THEMES) {
      const b = bakeNameTheme("홍길동", NAME_THEME_ART[r.theme], { font: "12px Galmuri11", legend: r.grade === "legend", rare: r.grade !== "fine", still: false, make: fakeCanvas });
      expect(b.frames, r.theme).toBe(NAME_THEME_FRAMES);
    }
  });

  it("이름 하나 텍스처는 1MB 이하 (긴 이름은 프레임을 줄인다)", () => {
    for (const name of ["홍길동", "아주아주긴닉네임열두글자요"]) {
      const b = bakeNameTheme(name, NAME_THEME_ART.crown, { font: "12px Galmuri11", legend: true, rare: true, still: false, make: fakeCanvas });
      expect(b.canvas.width * b.canvas.height * 4).toBeLessThanOrEqual(1024 * 1024);
      expect(b.frames).toBeGreaterThanOrEqual(12);
    }
  });
});

describe("이름표 테마 움직임 2차 (12/17 「투명도만 말고 확실히 움직여야」)", () => {
  const opt = (g: string, still = false) => ({ legend: g === "legend", rare: g !== "fine", still });
  const range = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
  const ps = Array.from({ length: NAME_THEME_FRAMES }, (_, f) => f / NAME_THEME_FRAMES);

  it("12/18 글자 고정: 물결 없음 (모든 등급·모든 프레임·모든 글자 0)", () => {
    for (const g of ["fine", "rare", "legend"]) for (const p of ps) for (let k = 0; k < 6; k++) expect(nameThemeWaveDy(k, p, opt(g))).toBe(0);
  });

  it("12/18 글자 고정: 모든 테마·등급·낮밤에서 모든 프레임의 글자 칸 픽셀이 같다", () => {
    // 글자 굽기 칸: 가짜 글자 모양(체크 무늬)을 돌려주고, 칠한 결과(putImageData)를 받아 둔다
    const textPixels = (theme: keyof typeof NAME_THEME_ART, g: string, p: number, night: boolean) => {
      let got = "";
      const sc = () => {
        const ctx = new Proxy({} as Record<string, unknown>, {
          get: (t, k: string) => {
            if (k in t) return t[k];
            if (k === "measureText") return (s: string) => ({ width: s.length * 12 });
            if (k === "getImageData") return (_x: number, _y: number, w: number, h: number) => {
              const data = new Uint8ClampedArray(w * h * 4);
              for (let j = 4; j < 16; j++) for (let i = 2; i < w - 2; i++) if ((i * 7 + j * 3) % 5 < 3) data[(j * w + i) * 4 + 3] = 255;
              return { data };
            };
            if (k === "putImageData") return (img: { data: Uint8ClampedArray }) => { got = Array.from(img.data).join(","); };
            return () => undefined;
          },
          set: (t, k: string, v) => { t[k] = v; return true; },
        });
        return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
      };
      drawNameTheme(opsCanvas([]).getContext("2d")!, 100, NAME_THEME_TOP + NAME_THEME_PLATE_H, "달빛나그네", NAME_THEME_ART[theme], p, { font: "12px Galmuri11", ...opt(g), night, scratch: sc });
      return got;
    };
    for (const r of NAME_THEMES)
      for (const night of [false, true]) {
        const f0 = textPixels(r.theme, r.grade, 0, night);
        expect(f0.length, r.theme).toBeGreaterThan(0);
        for (const p of ps) expect(textPixels(r.theme, r.grade, p, night) === f0, `${r.theme} ${night ? "밤" : "낮"} p${p}`).toBe(true);
        // 멈춘 그림과도 같은 글자
        expect(textPixels(r.theme, r.grade, 0, night) === f0).toBe(true);
      }
  });

  it("장식 자리 움직임: 옆 장식 오르내림·위 장식 떠오름·박동(전설 ×1.25), 등급이 높을수록 크게", () => {
    const a = NAME_THEME_ART.crown;
    const side = (g: string) => range(ps.map((p) => nameThemeDecoMove(a, p, opt(g)).sideDy));
    const top = (g: string) => range(ps.map((p) => nameThemeDecoMove(a, p, opt(g)).topDy));
    const sc = (g: string) => Math.max(...ps.map((p) => nameThemeDecoMove(a, p, opt(g)).topScale));
    expect(side("fine")).toBeGreaterThanOrEqual(2);
    expect(side("fine")).toBeGreaterThanOrEqual(4);
    expect(side("legend")).toBeGreaterThanOrEqual(8);
    expect(side("legend")).toBeGreaterThan(side("rare"));
    expect(side("rare")).toBeGreaterThan(side("fine"));
    expect(top("legend")).toBeGreaterThanOrEqual(3);
    expect(sc("legend")).toBeGreaterThanOrEqual(1.24);
    expect(sc("legend")).toBeLessThanOrEqual(1.25);
    expect(sc("rare")).toBeGreaterThan(sc("fine"));
    expect(nameThemeDecoMove(a, 0.3, opt("legend", true))).toEqual({ sideDy: 0, topDy: 0, topScale: 1 });
  });

  it("장식 좌표가 프레임마다 실제로 옮겨 간다 (2px 장식 점의 위치 집합이 바뀜, 모든 장식 테마)", () => {
    const deco = (theme: keyof typeof NAME_THEME_ART, g: string, p: number) => {
      const rects: [number, number, number, number][] = [];
      drawNameTheme(recordCanvas(rects).getContext("2d")!, 100, NAME_THEME_TOP + NAME_THEME_PLATE_H, "달빛나그네", NAME_THEME_ART[theme], p, {
        font: "12px Galmuri11", ...opt(g), scratch: () => recordCanvas([]),
      });
      // 판 밖 장식 칸 (판 왼쪽 바깥 또는 판 위)
      return rects.filter(([x, y, w, h]) => w >= 2 && w <= 2.6 && h >= 2 && h <= 2.6 && (x < 100 - 37 || y < NAME_THEME_TOP)).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`);
    };
    for (const r of NAME_THEMES) {
      const a = NAME_THEME_ART[r.theme];
      if (!a.side && !a.top) continue;
      const f0 = new Set(deco(r.theme, r.grade, 0));
      const moved = ps.slice(1).some((p) => deco(r.theme, r.grade, p).some((k) => !f0.has(k)));
      expect(moved, r.theme).toBe(true);
    }
  });

  it("빛줄기: 굵기 6~8px, 1~1.5초 주기 (2초 한 바퀴에 두 번 이상 지나간다)", () => {
    expect(NAME_THEME_SWEEP_W).toBeGreaterThanOrEqual(6);
    expect(NAME_THEME_SWEEP_W).toBeLessThanOrEqual(8);
    let starts = 0;
    for (let i = 0; i < 200; i++) if (nameThemeSweepAt(i / 200) >= 0 && nameThemeSweepAt(((i + 199) % 200) / 200) < 0) starts++;
    const period = NAME_THEME_LOOP_MS / starts;
    expect(period).toBeGreaterThanOrEqual(1000);
    expect(period).toBeLessThanOrEqual(1500);
  });

  it("전설 판 둘레 빛 반경이 4px 이상 맥동, 네온은 꺼졌다 켜진다", () => {
    for (const r of NAME_THEMES) {
      if (r.grade !== "legend") continue;
      const reach = (p: number) => {
        const rs = nameThemeHaloRects(NAME_THEME_ART[r.theme], 0, 40, 80, NAME_THEME_PLATE_H, p, { legend: true, rare: true, still: false }).filter((q) => q.w > 1 || q.h > 1);
        return Math.max(...rs.map((q) => q.y + q.h)) - (40 + NAME_THEME_PLATE_H);
      };
      expect(range(ps.map(reach)), r.theme).toBeGreaterThanOrEqual(4);
    }
    expect(ps.filter((p) => !nameThemeNeonOn(p, false)).length).toBeGreaterThanOrEqual(3);
    expect(nameThemeNeonOn(0.8, true)).toBe(true);
  });
});
