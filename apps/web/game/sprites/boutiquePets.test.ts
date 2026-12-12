import { describe, expect, it } from "vitest";
import { AVATAR_BODIES, BOUTIQUE_BODIES, BOUTIQUE_PET_ROWS, isRideablePet, itemById, PET_FALLBACK, SEA_SEAHORSE_RIDE } from "@tomb/protocol";
import { AV_ANIM, AV_H, AV_W, avatarFrameGrid } from "./avatar";
import { COSMETIC_FX, FX_ART, fxIconGrid, mountOf, riderBobs, riderLift, type FxArtId } from "./cosmeticFx";
import { MOUNT_H, MOUNT_SIDE_SHIFT, mountLift } from "./mountArt";
import { BOUTIQUE_PET_IDS } from "./boutiquePets";
import { BOUTIQUE_RIDE_IDS, BOUTIQUE_RIDES, SEAHORSE_VARIANTS } from "./boutiquePets/rides";
import type { MountDef } from "./boutiquePets/kit";
import type { Grid } from "./pixel";

// 12/12 부티크 펫·탈것 30종 (protocol boutiquePets · 그림 boutiquePets/). 운영자 규칙: 어떤 몸·방향·프레임에서도 잘리지 않는다.
//  ① 표·그림·연출·아이콘이 서로 맞다 (펫 네 방향 dirs · 나는 펫 hover · 탈것 mount = 아이템 id)
//  ② 게임 그림(FX_ART) 모든 프레임: 왼쪽·오른쪽 끝 열 · 맨 윗줄에 칠이 없다 (1px 여백 — 아랫줄은 발바닥 줄)
//  ③ 타기: 탈것 12종(거대 해마 A·B 둘 다) × 모든 몸(새 외형 6종 포함) × ← → ↓ ↑ × 걸음 두 장 × 출렁 —
//     게임과 같은 합성(cosmeticFx mounted · AvatarView riderLift)에서 탄 사람이 뜨지 않고(엉덩이 아래가 탈것에 닿음), 머리(위 7줄)가 덧그림에 가리지 않는다

const PETS = BOUTIQUE_PET_ROWS.filter((r) => !r.ride).map((r) => r.id);
const RIDES = BOUTIQUE_PET_ROWS.filter((r) => r.ride).map((r) => r.id);

function frameEdge(art: FxArtId): string[] {
  const a = FX_ART[art];
  const g = a.build();
  const bad: string[] = [];
  for (let f = 0; f < a.frames; f++) {
    const at = (x: number, y: number) => g.px[y * g.w + f * a.w + x] & 255;
    let n = 0;
    for (let y = 0; y < a.h; y++) n += (at(0, y) ? 1 : 0) + (at(a.w - 1, y) ? 1 : 0);
    for (let x = 0; x < a.w; x++) n += at(x, 0) ? 1 : 0;
    if (n) bad.push(`f${f}:${n}`);
  }
  return bad;
}

describe("12/12 부티크 펫·탈것 그림", () => {
  it("표 30종 = 그림 30종 · 펫은 네 방향 14장 · 탈것은 mount = 아이템 id · 아이콘이 비지 않는다 · 옛 화면 대체 펫", () => {
    expect([...BOUTIQUE_PET_IDS].sort()).toEqual([...PETS].sort());
    expect([...BOUTIQUE_RIDE_IDS].sort()).toEqual([...RIDES].sort());
    for (const id of [...PETS, ...RIDES]) {
      const s = COSMETIC_FX[id];
      expect(s?.kind, id).toBe("pet");
      if (s?.kind !== "pet") continue;
      expect(s.art, id).toBe(id);
      const icon = fxIconGrid(id)!;
      expect(icon, id).toBeTruthy();
      expect([...icon.px].filter((v) => v & 255).length, id).toBeGreaterThan(40);
      const fb = PET_FALLBACK[id];
      expect(itemById(fb)?.slot, `${id} → ${fb}`).toBe("pet");
      expect(isRideablePet(fb), `${id} → ${fb}`).toBe(isRideablePet(id));
    }
    for (const id of PETS) {
      const s = COSMETIC_FX[id];
      if (s?.kind !== "pet") continue;
      expect(FX_ART[s.art].frames, id).toBe(14);
      expect(s.dirs, id).toBeTruthy();
      expect(mountOf(id), id).toBeNull();
    }
    // 나는 펫 넷 (꼬마 해마·복어·흰동가리·흰머리 오목눈이) — petFollow 나는 규칙
    expect(PETS.filter((id) => (COSMETIC_FX[id] as { hover: number }).hover > 0).sort()).toEqual(["mp_clown", "mp_puffer", "mp_seahorse", "tp_tit"]);
    for (const id of RIDES) {
      expect(mountOf(id), id).toBe(id);
      expect(riderLift(id), id).toBe(mountLift(id as (typeof BOUTIQUE_RIDE_IDS)[number]));
    }
    // 미끄러지는 탈것은 탄 사람이 출렁이지 않는다
    expect(RIDES.filter((id) => !riderBobs(id)).sort()).toEqual(["mr_dolphin", "mr_manta", "mr_orca", "tr_eagle"]);
  });

  it("거대 해마는 protocol SEA_SEAHORSE_RIDE 한 곳으로 A·B를 고른다 (12/12 운영자 B 선택 — 해마 조개 마차)", () => {
    expect(SEA_SEAHORSE_RIDE).toBe("b");
    expect(BOUTIQUE_RIDES.mr_seahorse).toBe(SEAHORSE_VARIANTS[SEA_SEAHORSE_RIDE]);
    expect(itemById("mr_seahorse")?.name).toBe(SEA_SEAHORSE_RIDE === "a" ? "거대 해마" : "해마 조개 마차");
    expect([SEAHORSE_VARIANTS.a.w, SEAHORSE_VARIANTS.b.w]).toEqual([28, 40]);
  });

  for (const id of [...PETS, ...RIDES]) {
    it(`${id} — 모든 프레임이 칸 끝에 닿지 않는다`, () => {
      expect(frameEdge(id as FxArtId)).toEqual([]);
    });
  }
});

// ── 타기 합성 ──

const DIRS = [
  ["right", "side", false, 0],
  ["left", "side", true, 0],
  ["down", "down", false, 2],
  ["up", "up", false, 4],
] as const;

type Layer = { g: Grid; fw: number; f: number; x: number; y: number; flip: boolean };
const alphaAt = (l: Layer, x: number, y: number) => {
  let sx = x - l.x;
  const sy = y - l.y;
  if (sx < 0 || sy < 0 || sx >= l.fw || sy >= l.g.h) return false;
  if (l.flip) sx = l.fw - 1 - sx;
  return (l.g.px[sy * l.g.w + l.f * l.fw + sx] & 255) > 0;
};

function checkRide(d: MountDef, sheet: Grid, body: string, dir: (typeof DIRS)[number], mf: number, bob: number, rider: Grid) {
  const [, view, flip, base] = dir;
  const CW = 80;
  const CH = 70;
  const X = CW / 2;
  const Y = CH - 4;
  const lift = MOUNT_H - 1 - d.seat;
  const sx = X + (view === "side" ? d.shift * (flip ? -1 : 1) : 0);
  const baseL: Layer = { g: sheet, fw: d.w, f: base + mf, x: sx - d.w / 2, y: Y - MOUNT_H, flip };
  const overF = view === "down" ? 6 + mf : view === "up" ? 8 + mf : d.sideOver;
  const overL: Layer | null = overF === undefined ? null : { g: sheet, fw: d.w, f: overF, x: (view === "side" ? sx : X) - d.w / 2, y: Y - MOUNT_H, flip: view === "side" && flip };
  const riderL: Layer = { g: rider, fw: AV_W, f: 0, x: X - AV_W / 2, y: Y - (AV_H - 1) - lift - bob, flip };
  let rtop = Infinity;
  let rbot = -1;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (alphaAt(riderL, x, y)) [rtop, rbot] = [Math.min(rtop, y), Math.max(rbot, y)];
  // 엉덩이 아랫줄 각 열에서 탈것(몸+덧그림) 맨 윗칸까지 (양수면 뜸)
  let gap = 99;
  let overlap = 0;
  let headHidden = 0;
  for (let x = 0; x < CW; x++) {
    if (alphaAt(riderL, x, rbot)) {
      for (let y = 0; y < CH; y++)
        if (alphaAt(baseL, x, y) || (overL && alphaAt(overL, x, y))) {
          gap = Math.min(gap, y - rbot);
          break;
        }
    }
    for (let y = 0; y < CH; y++) {
      if (!alphaAt(riderL, x, y)) continue;
      const covered = alphaAt(baseL, x, y) || (overL && alphaAt(overL, x, y));
      if (covered) overlap++;
      if (overL && y < rtop + 7 && alphaAt(overL, x, y)) headHidden++;
    }
  }
  return { gap, overlap, headHidden, body, dir: dir[0], mf, bob };
}

describe("12/12 부티크 탈것 타기 (모든 몸 × 4방향 × 걸음 두 장 × 출렁)", () => {
  const bodies = AVATAR_BODIES.map((b) => b.id);
  it("새 외형 6종이 몸 목록에 있다", () => {
    for (const b of BOUTIQUE_BODIES) expect(bodies, b.id).toContain(b.id);
  });
  const riders = new Map<string, Grid>();
  const riderOf = (body: string, view: "side" | "down" | "up") => {
    const k = `${body}|${view}`;
    if (!riders.has(k)) riders.set(k, avatarFrameGrid(body, view, AV_ANIM.sitChair.col));
    return riders.get(k)!;
  };
  const defs: [string, MountDef][] = [...BOUTIQUE_RIDE_IDS.filter((id) => id !== "mr_seahorse").map((id) => [id, BOUTIQUE_RIDES[id]] as [string, MountDef]), ["mr_seahorse(A)", SEAHORSE_VARIANTS.a], ["mr_seahorse(B)", SEAHORSE_VARIANTS.b]];
  for (const [name, d] of defs) {
    it(`${name} — 탄 사람이 뜨지 않고 머리가 가리지 않는다`, () => {
      const sheet = d.build();
      const fails: string[] = [];
      let n = 0;
      for (const body of bodies)
        for (const dir of DIRS)
          for (const mf of [0, 1])
            for (const bob of d.glide ? [0] : [0, 1]) {
              const r = checkRide(d, sheet, body, dir, mf, bob, riderOf(body, dir[1]));
              n++;
              if (r.gap > 0 || r.headHidden > 0 || r.overlap === 0) fails.push(JSON.stringify(r));
            }
      expect(n).toBeGreaterThan(bodies.length * 8 - 1);
      expect(fails.slice(0, 5), `${name} 실패 ${fails.length}/${n}`).toEqual([]);
    });
  }
  it("게임 옆모습 밀기(MOUNT_SIDE_SHIFT)는 시안 shift 그대로", () => {
    for (const id of BOUTIQUE_RIDE_IDS) expect(MOUNT_SIDE_SHIFT[id] ?? 0, id).toBe(BOUTIQUE_RIDES[id].shift);
  });
});
