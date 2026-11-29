import { describe, expect, it } from "vitest";
import { ALLEY_BODIES, AVATAR_BODIES, ITEMS } from "@tomb/protocol";
import "./avatar";
import { avatarFrameGrid, AV_COLS, AV_H, AV_W, BODY_BASE, BODY_METRICS } from "./avatarCore";
import { FX_ART, riderLift } from "./cosmeticFx";
import { MOUNT_SEAT } from "./mountArt";
import { cartGrid, ownerSheet, OWNER_W, ropeGrid, spotGrid } from "./selectCart";
import type { Grid } from "./pixel";

// 11/29 비밀 수레 「밤의 셀렉트숍」 그림 잘림 검사 (운영자 규칙: 어떤 몸·방향·프레임에서도 칸 끝 1px 안).
//  ① 외형 「셀렉트숍 주인 유령」 혼자: 덧그림 없는 「고양이 뼈대 + 전설 무지개 테」와 비교해 바뀐 칠이 칸 가장자리(x 0·19, y 0·27)에 닿지 않는다 (4방향 × 28열)
//  ② 꾸미기 머리·목·옷·등·손 전부 하나씩: 이 외형에서 칸 끝에 닿는 프레임 수가 「고양이 + 전설 테」보다 많지 않다 (덧그림 탓 새 잘림 0 —
//     기존 꾸미기·전설 테가 원래 끝에 닿는 것은 그 몸들도 같다)
//  ③ 주인 NPC 네 장 · 수레 · 벨벳 줄 · 스포트 빛 · 말티즈 · 백마: 칸 끝 1px 여백 (펫 발바닥 줄은 제외)

const REF = "zz_catlegend";
// 비교용 몸: 고양이 뼈대 + 전설 등급 (덧그림 없음) — 이 시험 파일 안에서만 더한다
(
  ALLEY_BODIES as unknown as {
    id: string;
    label: string;
    tier: string;
    desc: string;
  }[]
).push({ id: REF, label: "비교용", tier: "legend", desc: "" });
(AVATAR_BODIES as unknown as { id: string }[]).push({ id: REF });
(BODY_BASE as Record<string, string>)[REF] = "cat";
(BODY_METRICS as Record<string, { top: number; shoulder: number }>)[REF] = {
  top: 19,
  shoulder: 7,
};

const VIEWS = [
  ["down", false],
  ["side", true],
  ["side", false],
  ["up", false],
] as const;
const COLOR = "#efe6d8";
const frame = (body: string, view: "down" | "side" | "up", flip: boolean, col: number, look: readonly string[] = []) => {
  const g = avatarFrameGrid(body, view, col, COLOR, look);
  return flip ? g.mirrored() : g;
};
/** a에서 b와 달라진 불투명 칠 중 칸 가장자리에 닿는 수 (수영·잠수 수면 줄은 뺀다) */
function edgeDiff(a: Grid, b: Grid): number {
  let wl = -1;
  for (let y = 0; y < AV_H && wl < 0; y++)
    for (let x = 0; x < AV_W; x++)
      if (a.get(x, y) & 255 && a.get(x, y) >>> 8 === 0xcfe8f4) {
        wl = y;
        break;
      }
  let n = 0;
  for (let y = 0; y < AV_H; y++)
    for (let x = 0; x < AV_W; x++) {
      const v = a.get(x, y);
      if (!(v & 255) || v === b.get(x, y)) continue;
      if (v >>> 8 === 0xcfe8f4 || (wl >= 0 && (y === wl || y === wl + 1))) continue;
      if (Math.min(x, AV_W - 1 - x, y, AV_H - 1 - y) < 1) n++;
    }
  return n;
}

describe("외형 「셀렉트숍 주인 유령」 잘림", () => {
  it("몸 혼자: 4방향 × 28열에서 덧그림이 칸 끝에 닿지 않는다", () => {
    const hits: string[] = [];
    for (const [view, flip] of VIEWS)
      for (let col = 0; col < AV_COLS; col++) if (edgeDiff(frame("boutique", view, flip, col), frame(REF, view, flip, col))) hits.push(`${view}${flip ? "L" : ""}:${col}`);
    expect(hits).toEqual([]);
  });

  it("꾸미기 머리·목·옷·등·손 전부: 덧그림 탓에 칸 끝에 더 닿는 꾸미기 없음", () => {
    const items = ITEMS.filter((i) => i.kind === "cosmetic" && i.slot && ["head", "neck", "back", "pack", "hand"].includes(i.slot)).map((i) => i.id);
    expect(items.length).toBeGreaterThan(150);
    const worse: string[] = [];
    const bare = new Map<string, Grid>();
    const base = (body: string, view: "down" | "side" | "up", flip: boolean, col: number) => {
      const k = `${body}|${view}|${flip}|${col}`;
      if (!bare.has(k)) bare.set(k, frame(body, view, flip, col));
      return bare.get(k)!;
    };
    for (const id of items) {
      let mine = 0;
      let ref = 0;
      for (const [view, flip] of VIEWS)
        for (let col = 0; col < AV_COLS; col++) {
          if (edgeDiff(frame("boutique", view, flip, col, [id]), base("boutique", view, flip, col))) mine++;
          if (edgeDiff(frame(REF, view, flip, col, [id]), base(REF, view, flip, col))) ref++;
        }
      if (mine > ref) worse.push(`${id} ${mine}>${ref}`);
    }
    expect(worse).toEqual([]);
  }, 60_000);

  it("눈을 가리는 머리 꾸미기를 쓰면 선글라스를 벗는다 (안경이 두 겹으로 안 그려진다)", () => {
    const withGlasses = frame("boutique", "down", false, 0, ["hat_glasses"]);
    const ref = frame(REF, "down", false, 0, ["hat_glasses"]);
    // 얼굴 줄(눈 높이)이 비교용 고양이 + 안경과 같다
    const hy = 15;
    for (let x = 0; x < AV_W; x++) expect(withGlasses.get(x, hy - 1) >>> 8, `x${x}`).toBe(ref.get(x, hy - 1) >>> 8);
  });
});

/** 칸 끝 1px 안 (bottom = 아랫줄도 볼지) */
function margins(g: Grid, w: number, frames: number, bottom: boolean): string[] {
  const out: string[] = [];
  for (let f = 0; f < frames; f++)
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < w; x++) {
        if (!(g.px[y * g.w + f * w + x] & 255)) continue;
        if (x === 0 || x === w - 1 || y === 0 || (bottom && y === g.h - 1)) out.push(`f${f}:${x},${y}`);
      }
  return out;
}

describe("수레 · 주인 · 펫 그림 칸 끝 1px", () => {
  it("수레 (기본·눈·크리스마스) · 벨벳 줄 · 스포트 빛", () => {
    for (const o of [{}, { snow: true }, { snow: true, xmas: true }]) {
      const g = cartGrid(o).g;
      expect(margins(g, g.w, 1, true), JSON.stringify(o)).toEqual([]);
    }
    for (const snow of [false, true]) {
      const g = ropeGrid(snow);
      expect(margins(g, g.w, 1, true)).toEqual([]);
    }
    const sp = spotGrid();
    expect(margins(sp, sp.w, 1, true)).toEqual([]);
  });
  it("주인 NPC 네 장 (그림자 줄 y=27은 모든 몸이 같다 — 위·양옆만)", () => {
    expect(margins(ownerSheet(), OWNER_W, 4, false)).toEqual([]);
  });
  it("리본 말티즈 14장 · 금빛 갈기 백마 14장 (발바닥 줄 제외)", () => {
    for (const art of ["pbSelMaltese", "mountHorse"] as const) {
      const a = FX_ART[art];
      const g = a.build();
      expect(a.frames).toBe(14);
      expect(margins(g, a.w, a.frames, false), art).toEqual([]);
    }
    expect(FX_ART.pbSelMaltese.w).toBe(18);
    expect(FX_ART.pbSelMaltese.h).toBe(14);
    expect(FX_ART.mountHorse.w).toBe(28);
  });
  it("백마: 탄 사람 높이 12px (사슴·북극곰과 같은 발 줄 9), 옆모습 안장 자리가 몸 안", () => {
    expect(MOUNT_SEAT.horse).toBe(9);
    expect(riderLift("ns_horse")).toBe(12);
    const a = FX_ART.mountHorse;
    const g = a.build();
    // 옆 걷기 두 장: 발 줄(9) 바로 아래 줄에 가운데 근처 몸이 칠해져 있다 (탄 사람 엉덩이가 등에 닿는다)
    for (const f of [0, 1]) {
      let filled = 0;
      for (let x = 8; x < 18; x++) if (g.px[(MOUNT_SEAT.horse + 1) * g.w + f * a.w + x] & 255) filled++;
      expect(filled, `f${f}`).toBeGreaterThan(6);
    }
  });
});

describe("주인은 수레 옆에 따로 선다 (바퀴와 안 겹친다)", () => {
  it("주인 그림 왼쪽 끝이 수레 그림 오른쪽 끝보다 오른쪽", async () => {
    const { SELECT_OWNER_DX } = await import("@/lib/selectShop/cart");
    const { CART_CX, CART_W } = await import("./selectCart");
    const g = cartGrid({ snow: true, xmas: true }).g;
    let right = 0;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[y * g.w + x] & 255) right = Math.max(right, x);
    const owner = ownerSheet();
    let left = OWNER_W;
    for (let y = 0; y < owner.h; y++) for (let x = 0; x < OWNER_W; x++) if (owner.px[y * owner.w + x] & 255) left = Math.min(left, x);
    // 월드 x: 수레 오른쪽 끝 = right - CART_CX, 주인 왼쪽 끝 = DX - OWNER_W/2 + left
    expect(SELECT_OWNER_DX - OWNER_W / 2 + left).toBeGreaterThan(right - CART_CX);
    expect(CART_W).toBe(68);
  });
});
