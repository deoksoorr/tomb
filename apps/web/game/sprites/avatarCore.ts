import { bodyTier, hasDye, isAvatarBody, isDyeableCosmetic, itemById, withDyeTarget, type AvatarBody, type AvatarDye, type DyeTarget } from "@tomb/protocol";
import { darken, Grid, lighten, mix, parseHex, type Color } from "./pixel";
// 11/22 입은 꾸미기 염색 (모자·목·옷 칸): 꾸미기가 칠한 픽셀만 염색 색으로 다시 칠한다
import { GEAR_DYE_REGIONS, itemRefOf, recolorDrawn, tallyDrawn, type ItemRef } from "./gearDye";
import { drawCapeOver, hasCapeOver } from "./capeArt";
// 11/29 셀렉트숍 주인 유령: 눈을 가리는 머리 꾸미기 목록만 (그림은 seasonSetGear가 등록하는 boutiqueGear — 작은 상수라 직접 부른다)
import { BOUTIQUE_FACE_ITEMS } from "./boutiqueGear";
import { COVERING_HATS, drawBackGear, drawHeadGear, drawHeadGlow, drawNeckGear, extraGearOf, eyes, GEAR_SHEET_IDS, type ExtraGear } from "./avatarGear";
// 11/22 손 꾸미기 크게: 손 칸 꾸미기 그림·자리 잡기·몸 위에 얹기 (heldGear.ts)
import { hasHeldArt, heldGlowDots, heldOrigin, heldSprite, paintHeld, stampHeld } from "./heldGear";
// 11/15 사냥 중 입은 세트 장비 (착용 목록의 "sgw.…" — game/sprites/setGearWear)
import { drawSetSpark, drawWearAcc, drawWearArmor, drawWearHead, isTopWear, sgHeadCovers, sgWearOf, sparkFrame, SGW_PREFIX, type SgWear } from "./setGearWear";
// 11/17 NPC 계절 옷 (겨울·크리스마스판 주민 — 착용 목록의 "nw.…")
import { drawNwBoots, drawNwCoat, drawNwGlow, drawNwScarf, drawNwTop, npcWearOf, nwHatCovers, nwHatWorn, NW_PREFIX, type NpcWear, type NwCtx } from "./npcWear";
// 11/19 계절 한정 세트 (첫눈 출근길 · 산타 견습 요정)의 시트 그림 — 무거워서 여기서 직접 부르지 않고 avatar.ts(전체판)가 등록한다
import { NB, type NbC } from "./newBodies";
import type * as SeasonSetGear from "./seasonSetGear";

// 방문자 아바타 6종 (모두 오리지널 디자인, 같은 색 팔레트 규칙):
//  hood  두건 쓴 작은 순례자 (두건 끝이 새싹처럼 접힘, 어두운 얼굴 구멍에 눈 두 점)
//  cat   고양이 유령 (세모 귀, 밝은 주둥이, 꼬리)
//  bun   토끼 유령 (긴 귀 — 오른쪽 귀 끝이 살짝 접힘, 동그란 꼬리)
//  sheet 이불 유령 (머리와 몸이 한 덩어리, 물결치는 밑단, 발 없음)
//  tall  키다리 유령 (가늘고 길쭉, 뾰족한 두건 끝)
//  round 동글 유령 (공처럼 둥근 몸, 얼굴 구멍, 머리 위 새싹)
// 프레임 20×28, 발바닥(원점) y=27. 시트 = 4행(DIR: down,left,right,up) × AV_COLS열.
//
// 25번 프리미엄 외형(PREMIUM_BODIES)·운영자 외형(STAFF_BODIES)은 위 6종 중 하나를 바탕(BODY_BASE)으로 뼈대·자세·동작을 그대로 쓰고
// 몸통·머리에 덧그린다 (drawBodyExtra) → 앞·옆·뒤 모든 자세·동작·별칭 프레임이 저절로 맞는다.
//  suit 정장(두건 + 반듯한 각진 양복·셔츠·넥타이)  box 박스(두건 머리 + 택배 상자)
//  umbrella 우산(두건 + 노란 비옷·장화 + 머리 위로 활짝 편 큰 우산 — 이불 유령과 실루엣부터 다르다)
//  catmask 고양이 탈 직장인(고양이 머리 + 밖으로 뻗은 수염·볼터치 + 셔츠·사원증 줄 + 서류 가방, 꼬리 없음)
//  cup 커피잔(동글이 + 머그잔)  tube 오리 튜브(동글이 + 튜브)
//  king 왕관(두건 + 왕관 + 바닥까지 퍼지는 담비털 망토)  reaper 저승사자(키다리 + 갓·검은 도포·갓끈)
// 등급 연출: 희귀 = 금 외곽선, 전설 = 무지개 외곽선 (시트에 굽는다). 빛·반짝이 입자는 cosmeticFx bodyFx

/** 처음 6종 (그림의 뼈대) */
export type BaseBody = "hood" | "cat" | "bun" | "sheet" | "tall" | "round";
/** 몸마다 뼈대가 되는 처음 6종 */
export const BODY_BASE: Readonly<Record<AvatarBody, BaseBody>> = {
  hood: "hood",
  cat: "cat",
  bun: "bun",
  sheet: "sheet",
  tall: "tall",
  round: "round",
  suit: "hood",
  box: "hood",
  umbrella: "hood",
  catmask: "cat",
  cup: "round",
  tube: "round",
  king: "hood",
  reaper: "tall",
  collector: "hood",
  vendor: "hood",
  boutique: "cat",
  // 12/12 하이엔드 외형 6종 (newBodies.ts — 뼈대 위에 실루엣을 갈고리로 바꿔 그린다)
  otter: "round",
  penguin: "hood",
  octo: "sheet",
  bear: "hood",
  raccoon: "cat",
  deer: "tall",
};
/** 염색하지 않은 몸 부위의 원래 색 (몸 부위 = 상자·머그잔·망토·도포. 없으면 고른 색) */
const BODY_DEFAULT: Partial<Record<AvatarBody, Color>> = { suit: 0x3e465c, box: 0xc89a5e, umbrella: 0xe8b83a, cup: 0xf0ebe2, king: 0xb02a3a, reaper: 0x2c2a34, collector: 0xc4a66a, vendor: 0x3e4c6a, boutique: 0x2b2433 };

export const AV_W = 20;
export const AV_H = 28;
/** 스프라이트 원점 (발바닥) */
export const AV_ORIGIN_Y = (AV_H - 1) / AV_H;

export const AV_ANIM = {
  idle: { col: 0, frames: 2, fps: 2 },
  walk: { col: 2, frames: 4, fps: 8 },
  run: { col: 6, frames: 6, fps: 13 },
  sitGround: { col: 12, frames: 1, fps: 1 },
  sitChair: { col: 13, frames: 1, fps: 1 },
  /** 점프: 다리를 웅크린 프레임 (그림자 없음 — 높이는 그리는 쪽에서 띄우고 그림자는 바닥에 따로) */
  jump: { col: 14, frames: 1, fps: 1 },
  /** 나무에 매달리기: 두 팔을 위로, 발이 흔들린다 (들어 올리는 높이는 AvatarView.HANG_LIFT) */
  hang: { col: 15, frames: 2, fps: 2 },
  /** 수영: 머리·어깨만 물 위, 팔을 젓는다 */
  swim: { col: 17, frames: 2, fps: 4 },
  /** 잠수: 머리 끝과 눈만 물 위 */
  dive: { col: 19, frames: 2, fps: 2 },
  /** 그네: 앉은 자세 + 줄 두 가닥 + 발판 (앞뒤로 다리를 굴린다) */
  swing: { col: 21, frames: 2, fps: 1.25 },
  /** 해먹: 그림자 없는 선 자세 (AvatarView가 90° 눕혀 그린다) */
  hammock: { col: 27, frames: 1, fps: 1 },
  // 50번 조각배·광장 놀거리: 새 그림 없이 있던 프레임을 쓴다 (AV_ALIASES — 배·시소·목마는 앉은 자세, 트램펄린은 웅크린 점프 자세)
  boat: { col: 13, frames: 1, fps: 1 },
  seesaw: { col: 13, frames: 1, fps: 1 },
  trampoline: { col: 14, frames: 1, fps: 1 },
  carousel: { col: 13, frames: 1, fps: 1 },
  // 3번 집 안 가구: 시트에는 서 있는 프레임만 두고(AV_ALIASES), 이불·책·거품은 AvatarView가 sprites/indoorPose로 덧그린다
  lie: { col: 27, frames: 1, fps: 1 },
  read: { col: 0, frames: 2, fps: 2 },
  bath: { col: 27, frames: 1, fps: 1 },
  // 놀이기구 2: 관람차 칸에는 앉고, 열기구 바구니에는 선다 (AV_ALIASES)
  ferris: { col: 13, frames: 1, fps: 1 },
  balloon: { col: 0, frames: 2, fps: 2 },
  // 11/16 범퍼카: 차 안에 앉은 자세 (AV_ALIASES)
  bumper: { col: 13, frames: 1, fps: 1 },
} as const;

/** 다른 상태의 프레임을 그대로 쓰는 상태 (시트 열을 따로 차지하지 않는다) */
export const AV_ALIASES: Readonly<Partial<Record<keyof typeof AV_ANIM, keyof typeof AV_ANIM>>> = {
  boat: "sitChair",
  seesaw: "sitChair",
  trampoline: "jump",
  carousel: "sitChair",
  lie: "hammock",
  read: "idle",
  bath: "hammock",
  ferris: "sitChair",
  balloon: "idle",
  bumper: "sitChair",
};

/** 한 번 하는 동작 애니메이션 (act) */
export const AV_ACT_ANIM = {
  wave: { col: 23, frames: 2, fps: 5 },
  cheer: { col: 25, frames: 2, fps: 5 },
} as const;
export type AvatarActAnim = keyof typeof AV_ACT_ANIM;

export const AV_COLS = 28;

/** 몸마다 머리 꼭대기·어깨 높이 (발바닥에서 위로 px). 이름표·날개·후광 위치에 쓴다 */
export const BODY_METRICS: Record<AvatarBody, { top: number; shoulder: number }> = {
  hood: { top: 18, shoulder: 7 },
  cat: { top: 19, shoulder: 7 },
  bun: { top: 23, shoulder: 7 },
  sheet: { top: 18, shoulder: 9 },
  tall: { top: 24, shoulder: 12 },
  round: { top: 16, shoulder: 9 },
  suit: { top: 18, shoulder: 7 },
  box: { top: 18, shoulder: 7 },
  umbrella: { top: 25, shoulder: 7 },
  catmask: { top: 19, shoulder: 7 },
  cup: { top: 16, shoulder: 9 },
  tube: { top: 16, shoulder: 9 },
  king: { top: 21, shoulder: 7 },
  reaper: { top: 24, shoulder: 12 },
  collector: { top: 21, shoulder: 7 },
  vendor: { top: 21, shoulder: 7 },
  boutique: { top: 19, shoulder: 7 },
  otter: { top: 18, shoulder: 9 },
  penguin: { top: 18, shoulder: 7 },
  octo: { top: 21, shoulder: 9 },
  bear: { top: 19, shoulder: 7 },
  raccoon: { top: 19, shoulder: 7 },
  deer: { top: 25, shoulder: 12 },
};

export function bodyOf(body: string | null | undefined): AvatarBody {
  return isAvatarBody(body) ? body : "hood";
}

type View = "down" | "side" | "up";
type Arms = "none" | "up" | "wave0" | "wave1" | "cheer0" | "cheer1" | "paddle0" | "paddle1" | "rope";
type Pose = {
  /** 윗몸 세로 흔들림 */
  bob: number;
  /** 옆모습 달리기: 앞으로 기울기 */
  lean: number;
  /** 두 발 오프셋 [dx,dy] (side: 0=뒷발, 1=앞발) */
  f0: [number, number];
  f1: [number, number];
  sit: 0 | 1 | 2; // 0 서기, 1 바닥, 2 의자
  /** 공중 (점프·매달리기): 발밑 그림자를 그리지 않는다 */
  air?: boolean;
  arms?: Arms;
  /** 물에 잠긴 깊이 (px) */
  sink?: number;
  /** 이불 유령 밑단 물결 위상 */
  hem: number;
  /** 팔 없는 몸(동글이·이불 유령)의 몸짓: 몸 전체를 좌우로 기울인다 (-1 왼쪽, 1 오른쪽) */
  tilt?: number;
  /** 해먹·눕기 자세 (25번: 옆으로 삐져나온 덧그림을 줄여 천 위로 몸이 보이게) */
  lie?: boolean;
};

type Pal = {
  hoodHi: Color;
  hood: Color;
  hoodLo: Color;
  cloak: Color;
  cloakLo: Color;
  line: Color;
  face: Color;
  eye: Color;
  scarf: Color;
  scarfLo: Color;
  /** 46번: 몸 부위 색을 머리와 같은 밝기로 (이불 유령 자락·동글이 배) */
  bodyHi: Color;
  bodyMid: Color;
  bodyLo: Color;
  /** 46번: 염색한 포인트 색 (null = 몸마다 원래 포인트 색: 목도리 베이지·분홍 귀 안쪽·흰 꼬리·새싹 초록) */
  accent: Color | null;
  accentLo: Color;
  feet: Color;
  muzzle: Color;
  /** 손 흔들기·환호 때 보이는 손 (몸보다 밝게) */
  hand: Color;
  handLo: Color;
  /** 11/22 아이템마다 염색 색 (없는 아이템은 원래 색) */
  itemDye: ReadonlyMap<string, Color>;
};

/**
 * 11/20 계절 한정 세트 그림 (seasonSetGear·2·3, 수십 KB)은 avatar.ts(전체판)가 registerSeasonArt로 끼워 넣는다.
 * 입장 화면 캐릭터 미리보기(기본 몸·색만)는 이 파일(avatarCore)만 불러 첫 화면 묶음에 계절 그림이 안 들어간다.
 * 게임·상점·꾸미기 등 나머지는 모두 avatar.ts를 부르므로 등록이 먼저 끝난 뒤에 그린다.
 */
type SeasonArt = Pick<typeof SeasonSetGear, "SEASON_SHEET_IDS" | "seasonGearOf" | "ssCovers" | "ssHeadWorn" | "drawSsBack" | "drawSsNeck" | "drawSsHead" | "drawSsHand" | "drawSsGlow" | "ssFrameCtx"> & Partial<Pick<typeof SeasonSetGear, "ssBeginFrame" | "ssHidesEars">>;
const noop = (): void => {};
let ssArt: SeasonArt = { SEASON_SHEET_IDS: [], seasonGearOf: () => [], ssCovers: () => false, ssHeadWorn: () => false, drawSsBack: noop, drawSsNeck: noop, drawSsHead: noop, drawSsHand: noop, drawSsGlow: noop, ssFrameCtx: noop };
/** 시트에 그려지는 꾸미기 (같은 조합이면 텍스처를 같이 쓴다) */
const BASE_SHEET_COSMETICS = ["hat_straw", "hat_cat", "hat_flower", "hat_halo", "hand_lantern", "neck_scarf", ...GEAR_SHEET_IDS] as const;
let SHEET_COSMETICS: readonly string[] = BASE_SHEET_COSMETICS;
/** 시트에 그려지는 꾸미기 id 전부 (계절 세트는 등록된 뒤에만) */
export const sheetCosmeticIds = (): readonly string[] => SHEET_COSMETICS;
/** avatar.ts(전체판)가 한 번 부른다. 그 전에 만든 기준점 캐시는 비운다 (입장 화면 미리보기는 꾸미기가 없어 같다) */
export function registerSeasonArt(art: SeasonArt): void {
  ssArt = art;
  SHEET_COSMETICS = [...BASE_SHEET_COSMETICS, ...art.SEASON_SHEET_IDS];
  for (const c of [handCache, faceCache, artTopCache, previewCache, seatedCache, refCache, edgeRefCache]) c.clear();
  bareGearJson = null;
}
type Gear = { hat: "hat_straw" | "hat_cat" | "hat_flower" | "hat_halo" | null; lantern: boolean; scarf: boolean; /** F8 추가분 (avatarGear.ts) */ extra: ExtraGear; /** 11/15 사냥 중 세트 장비 */ sg: SgWear; /** 11/17 NPC 계절 옷 */ nw: NpcWear | null; /** 11/19 계절 한정 세트 (seasonSetGear.ts) */ ss: string[] };

export function gearOf(look: readonly string[]): Gear {
  const hat = look.find((id) => id === "hat_straw" || id === "hat_cat" || id === "hat_flower" || id === "hat_halo") as Gear["hat"] | undefined;
  return { hat: hat ?? null, lantern: look.includes("hand_lantern"), scarf: look.includes("neck_scarf"), extra: extraGearOf(look), sg: sgWearOf(look), nw: npcWearOf(look), ss: ssArt.seasonGearOf(look) };
}

/** 시트 키에 들어가는 꾸미기 부분 (같은 조합이면 텍스처를 같이 쓴다) */
export function lookKey(look: readonly string[]): string {
  const base = SHEET_COSMETICS.filter((id) => look.includes(id));
  // 11/15 사냥 중 세트 장비 조합도 시트 키에 (장비가 바뀔 때만 시트를 새로 만든다)
  const sg = look.filter((id) => id.startsWith(SGW_PREFIX)).sort();
  // 11/17 NPC 계절 옷 한 벌
  const nw = look.filter((id) => id.startsWith(NW_PREFIX)).slice(0, 1);
  return [...base, ...sg, ...nw].join(".");
}

/**
 * 46번 아바타 3부위 색. 색 표기(spec)는 "#기본색" 하나이거나, 염색했으면 "#기본색|머리|몸|포인트"(빈 칸 = 기본).
 * 11/22 아이템을 염색했으면 뒤에 "|아이템id:rrggbb;아이템id:rrggbb~x"가 더 붙는다 (없으면 예전 모양 그대로).
 * 게임·미리보기는 이 문자열 하나를 색으로 넘기고(텍스처 키에도 그대로 들어간다), 시트를 그릴 때만 색으로 푼다.
 */
export type AvatarColors = { base: Color; head: Color; body: Color; accent: Color | null; items: ReadonlyMap<string, Color> };

/** 아이템 색 → 색 표기 끝 칸 (id 순서) */
function itemSpec(items: Record<string, string> | undefined): string {
  return Object.entries(items ?? {})
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
    .map(([id, c]) => `${id}:${c}`)
    .join(";");
}

/** 46·25번: 실시간 서버가 알리는 염색·몸 모양 변경 (look 이벤트에 실린다, 없는 값은 그대로) */
/** champ = 주간 랭킹 1위 값 (새 웹이 낸 착용 증서에만, 0 = 1위 아님) */
/** mgr = 11/16 매니저 표시 (1·0, 없으면 그대로) */
export type AppearanceChange = { dye?: AvatarDye; body?: string; champ?: number; mgr?: number };

/** 기본색 + 염색 → 색 표기. 염색이 없으면 기본색 그대로 (옛 텍스처 키와 같다) */
export function avatarColorSpec(base: string, dye?: AvatarDye | null): string {
  const b = base.split("|")[0];
  if (!hasDye(dye)) return b;
  const char = [b, dye!.head ?? "", dye!.body ?? "", dye!.accent ?? ""];
  const items = itemSpec(dye!.items);
  return (items ? [...char, items] : char).join("|");
}

/** 염색한 색 표기인지 (avatarColorSpec은 염색이 없으면 기본색 하나만 돌려준다) */
export function isDyedSpec(spec: string): boolean {
  return hasDye(specDye(spec));
}

/** 색 표기에 담긴 염색 (미리보기에서 한 부위·아이템만 바꿔 볼 때) */
export function specDye(spec: string): AvatarDye {
  const [, h, b, a, it] = spec.split("|");
  const out: AvatarDye = { ...(h ? { head: h } : {}), ...(b ? { body: b } : {}), ...(a ? { accent: a } : {}) };
  if (it) {
    const items: Record<string, string> = {};
    for (const cell of it.split(";")) {
      const i = cell.indexOf(":");
      if (i > 0) items[cell.slice(0, i)] = cell.slice(i + 1);
    }
    if (Object.keys(items).length) out.items = items;
  }
  return out;
}

/** 색 표기의 한 부위(또는 11/22 아이템 id)만 바꾼다 (color = null이면 기본색·원래 색으로) */
export function withDyePart(spec: string, target: DyeTarget, color: string | null): string {
  return avatarColorSpec(spec, withDyeTarget(specDye(spec), target, color));
}

/** 색 표기 → 3부위 색 (머리·몸은 염색 안 했으면 기본색) + 아이템 색 */
export function avatarColors(spec: string): AvatarColors {
  const [b, h, bo, a] = spec.split("|");
  const base = parseHex(b ?? "");
  const items = new Map<string, Color>();
  for (const [id, c] of Object.entries(specDye(spec).items ?? {})) items.set(id, parseHex(c));
  return { base, head: h ? parseHex(h, base) : base, body: bo ? parseHex(bo, base) : base, accent: a ? parseHex(a) : null, items };
}

/** 짧은 해시 (FNV-1a, 16진 8자리) — 텍스처 키에 아이템 색을 넣을 때 */
function hash8(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * 텍스처 키에 들어가는 색 부분: 염색이 없으면 기본색 hex 6자리(예전 키와 같다), 있으면 "기본_머리_몸_포인트"(빈 칸 = 기본).
 * 색 표기 전체를 hex 하나로 읽으면 염색한 아바타가 모두 같은 키가 되어 낡은 그림을 다시 쓴다 (11/12 머리 염색 풀림).
 * 11/22 아이템 색은 끝에 해시 8자리 (키에 쓸 수 없는 글자가 많아서)
 */
export function avatarColorKey(spec: string): string {
  const hex = (c: number) => c.toString(16).padStart(6, "0");
  const [b] = spec.split("|");
  const base = hex(parseHex(b ?? ""));
  const d = specDye(spec);
  if (!hasDye(d)) return base;
  const part = (c: string | undefined) => (c ? hex(parseHex(c)) : "");
  const char = [base, part(d.head), part(d.body), part(d.accent)];
  const items = itemSpec(d.items);
  return (items ? [...char, hash8(items)] : char).join("_");
}

function palette(colors: AvatarColors, body: AvatarBody): Pal {
  // 이불 유령은 천처럼 밝게. 명암은 부위마다 그 부위 색에서 계산한다 (염색 전에는 머리 = 몸 = 기본색이라 예전과 똑같다)
  const fb = BODY_BASE[body];
  const h = fb === "sheet" ? lighten(colors.head, 0.3) : colors.head;
  // 25번: 상자·머그잔·망토·도포는 몸을 염색하기 전까지 원래 색 (기본색으로 칠한 것도 염색 전과 같게 본다)
  const bodyDefault = BODY_DEFAULT[body];
  const b0 = bodyDefault !== undefined && colors.body === colors.base ? bodyDefault : colors.body;
  const b = fb === "sheet" ? lighten(b0, 0.3) : b0;
  // 손(손 흔들기·환호)은 원래 몸 색에서 (상자·도포 색이 아니라 유령 손)
  const bh = fb === "sheet" ? lighten(colors.body, 0.3) : colors.body;
  const accent = colors.accent;
  return {
    hoodHi: lighten(h, 0.28),
    hood: h,
    hoodLo: darken(h, 0.22),
    cloak: darken(b, 0.12),
    cloakLo: darken(b, 0.34),
    bodyHi: lighten(b, 0.28),
    bodyMid: b,
    bodyLo: darken(b, 0.22),
    accent,
    accentLo: accent === null ? 0xb0a589 : darken(accent, 0.2),
    // 외곽선은 염색과 무관하게 처음 고른 색에서 (발·눈과 함께 고정)
    line: mix(darken(colors.base, 0.72), 0x15141b, 0.5),
    face: 0x17161d,
    eye: 0xf6efd4,
    scarf: accent ?? 0xd9ceb2,
    scarfLo: accent === null ? 0xb0a589 : darken(accent, 0.19),
    feet: 0x2a2520,
    muzzle: lighten(colors.head, 0.62),
    hand: mix(lighten(bh, 0.5), 0xfff4dc, 0.45),
    handLo: darken(mix(lighten(bh, 0.5), 0xfff4dc, 0.45), 0.14),
    itemDye: colors.items,
  };
}

// ── 11/22 입은 꾸미기 염색 (모자·목·옷 칸) ──
// 꾸미기 하나를 그리는 호출을 감싸, 그 호출이 칠한 픽셀만 그 아이템의 염색 색으로 다시 칠한다 (gearDye.ts). 몸·눈·외곽선(외곽선은 나중에 두른다)은 건드리지 않는다.
// 기준 색(바탕 천)은 꾸미기마다 한 번, 두건 유령에 앞·옆·뒤로 그려 모은다 → 몸·자세·프레임이 달라도 같은 색으로 칠해진다.
// 고양이 귀처럼 캐릭터 색을 따라 칠하는 꾸미기가 있어서 기준은 캐릭터 색(팔레트)마다 따로 둔다.

/** 기준 색을 모으는 중인 꾸미기 (그동안 drawFrame은 그 꾸미기가 칠한 색을 센다) */
let refCapture: { id: string; hist: Map<Color, number> } | null = null;
const refCache = new Map<string, ItemRef | null>();

function gearRef(id: string, pal0: Pal): ItemRef | null {
  const key = [id, pal0.hood, pal0.hoodHi, pal0.hoodLo, pal0.cloak, pal0.bodyMid, pal0.accent, pal0.scarf].join("|");
  const hit = refCache.get(key);
  if (hit !== undefined) return hit;
  const hist = new Map<Color, number>();
  refCapture = { id, hist };
  try {
    const pal: Pal = { ...pal0, itemDye: new Map() };
    for (const view of ["down", "side", "up"] as const) drawFrame("hood", view, framesFor(view)[0], pal, gearOf([id]));
  } finally {
    refCapture = null;
  }
  const ref = itemRefOf(hist, GEAR_DYE_REGIONS[id]);
  if (refCache.size > 600) refCache.delete(refCache.keys().next().value!);
  refCache.set(key, ref);
  return ref;
}

/** 그 아이템의 염색 색 (안 칠했으면 null) */
function itemDye(pal: Pal, id: string | null | undefined): Color | null {
  return id ? (pal.itemDye.get(id) ?? null) : null;
}

/** 꾸미기 id를 그리는 fn을 감싼다: 칸 색이 있고 염색할 수 있는 꾸미기면 칠한 픽셀을 그 색으로 */
function wornDraw(g: Grid, pal: Pal, id: string | null | undefined, fn: () => void): void {
  const color = itemDye(pal, id);
  const capture = id && refCapture?.id === id ? refCapture : null;
  const ref = !capture && id && color !== null && isDyeableCosmetic(id) ? gearRef(id, pal) : null;
  if (!capture && !ref) return fn();
  const before = g.px.slice();
  fn();
  if (capture) tallyDrawn(g.px, before, capture.hist);
  else recolorDrawn(g.px, before, ref!, color!);
}

const P = (bob = 0, f0: [number, number] = [0, 0], f1: [number, number] = [0, 0], lean = 0, sit: 0 | 1 | 2 = 0, hem = 0): Pose => ({
  bob,
  lean,
  f0,
  f1,
  sit,
  hem,
});

/** 11/27 시트 열의 동작 묶음 (서기·걷기·뛰기 stand / 앉기 sit / 점프 jump / 매달리기 hang / 수영·잠수 water / 그네 swing / 손 흔들기·환호 act / 해먹 lie) */
function poseGroup(p: Pose): string {
  if (p.lie) return "lie";
  const a = p.arms ?? "";
  if (a === "rope") return "swing";
  if (a.startsWith("wave") || a.startsWith("cheer")) return "act";
  if (p.sink) return "water";
  if (a === "up") return "hang";
  if (p.air) return "jump";
  if (p.sit) return "sit";
  return "stand";
}
/** 시트 열 col(앞·옆·뒤)의 동작 묶음 (테스트용) */
export const avatarPoseGroup = (view: View, col: number): string => poseGroup(framesFor(view)[col]);

function framesFor(view: View): Pose[] {
  const side = view === "side";
  const idle = [P(0, [0, 0], [0, 0], 0, 0, 0), P(1, [0, 0], [0, 0], 0, 0, 1)];
  const walk = side
    ? [P(0, [-2, 0], [2, 0], 0, 0, 0), P(1, [0, -1], [0, 0], 0, 0, 1), P(0, [2, 0], [-2, 0], 0, 0, 2), P(1, [0, 0], [0, -1], 0, 0, 0)]
    : [P(0, [0, -1], [0, 0], 0, 0, 0), P(1, [0, 0], [0, 0], 0, 0, 1), P(0, [0, 0], [0, -1], 0, 0, 2), P(1, [0, 0], [0, 0], 0, 0, 0)];
  const run: Pose[] = [];
  for (let i = 0; i < 6; i++) {
    const s = Math.sin((i / 6) * Math.PI * 2);
    const bob = i % 3 === 1 ? 1 : 0;
    if (side) run.push(P(bob, [Math.round(-3 * s), s < -0.3 ? -1 : 0], [Math.round(3 * s), s > 0.3 ? -1 : 0], 1, 0, i % 3));
    else run.push(P(bob, [0, s > 0.3 ? -2 : 0], [0, s < -0.3 ? -2 : 0], 0, 0, i % 3));
  }
  const jump: Pose = side ? { ...P(0, [-2, -1], [2, -2]), air: true } : { ...P(0, [0, -1], [0, -1]), air: true };
  // 17번: 두 손으로 가지를 잡고 매달려 다리를 번갈아 흔든다 (기본은 나무를 보는 뒷모습 — Player.attach)
  const hang: Pose[] = [
    { ...P(0, side ? [-1, 2] : [0, 2], side ? [1, 0] : [0, 0], 0, 0, 0), air: true, arms: "up" },
    { ...P(0, side ? [1, 0] : [0, 0], side ? [-1, 2] : [0, 2], 0, 0, 1), air: true, arms: "up" },
  ];
  const swim: Pose[] = [
    { ...P(0), arms: "paddle0", sink: 2, air: true },
    { ...P(1, [0, 0], [0, 0], 0, 0, 1), arms: "paddle1", sink: 2, air: true },
  ];
  const dive: Pose[] = [
    { ...P(0), sink: 6, air: true },
    { ...P(1, [0, 0], [0, 0], 0, 0, 1), sink: 6, air: true },
  ];
  const swing: Pose[] = [
    { ...P(0, [0, 0], [2, -1], 0, 2, 0), arms: "rope" },
    { ...P(0, [0, 0], [-1, 1], 0, 2, 1), arms: "rope" },
  ];
  const wave: Pose[] = [
    { ...P(0, [0, 0], [0, 0], 0, 0, 0), arms: "wave0", tilt: -1 },
    { ...P(0, [0, 0], [0, 0], 0, 0, 1), arms: "wave1", tilt: 1 },
  ];
  const cheer: Pose[] = [
    { ...P(0, [0, 0], [0, 0], 0, 0, 0), arms: "cheer0", tilt: -1 },
    { ...P(-1, [0, -1], [0, -1], 0, 0, 1), arms: "cheer1", air: true, tilt: 1 },
  ];
  // 해먹에 누운 자세 (그림자 없음). 시트에서는 서 있는 모양, 화면에서 눕혀 그린다
  const lie: Pose = { ...P(0), air: true, lie: true };
  return [...idle, ...walk, ...run, P(0, [0, 0], [0, 0], 0, 1), P(0, [0, 0], [0, 0], 0, 2), jump, ...hang, ...swim, ...dive, ...swing, ...wave, ...cheer, lie];
}

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color, a = 255): void {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    g.set(x0, y0, c, a);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** 몸 종류·자세에 따른 기준점 */
type M = {
  cx: number;
  /** 머리 중심 */
  hy: number;
  rx: number;
  ry: number;
  /** 머리 윗면 (모자 자리) */
  top: number;
  /** 귀·꼭지를 포함한 맨 위 */
  crown: number;
  /** 목 (목도리 줄) */
  neck: number;
  /** 어깨 (팔이 시작하는 줄과 좌우 x) */
  shY: number;
  shL: number;
  shR: number;
  /** 손등불 자리 */
  hx: number;
  hY: number;
};

function metrics(body: AvatarBody, view: View, pose: Pose): M {
  const m = baseMetrics(BODY_BASE[body], view, pose);
  // 머리 위에 늘 쓰는 것이 있는 몸은 후광을 그 위로 (crown = 맨 위)
  if (body === "king") return { ...m, crown: m.hy - 9 };
  if (body === "umbrella") return { ...m, crown: m.hy - 13 };
  // 12/12 하이엔드 외형: 머리 위에 늘 있는 것(보드 끝·스노클·뿔) 위로 후광
  const nbc = NB[body]?.crown;
  // 몸째 기우는 손 흔들기·환호 프레임(뼈대 이불·동글이)은 어깨 기준점을 한 칸씩 안쪽으로 (등급 테 여백 — 망토 걸쇠가 칸 끝 여백에 걸리지 않게)
  const nbSh = NB[body] && pose.tilt && (BODY_BASE[body] === "sheet" || BODY_BASE[body] === "round") ? { shL: m.shL + 1, shR: m.shR - 1 } : null;
  if (nbc) return { ...m, ...nbSh, crown: nbc(m.hy) };
  if (nbSh) return { ...m, ...nbSh };
  return m;
}

function baseMetrics(body: BaseBody, view: View, pose: Pose): M {
  const sitDrop = pose.sit === 1 ? 3 : pose.sit === 2 ? 2 : 0;
  const by = pose.bob + sitDrop;
  const cx = 10 + (view === "side" ? pose.lean : 0);
  const side = view === "side";
  switch (body) {
    case "tall": {
      const hy = 11 + by;
      return { cx, hy, rx: 4, ry: 4.5, top: hy - 5, crown: hy - 8, neck: 15 + by, shY: 16 + by, shL: cx - 3, shR: cx + 2, hx: side ? cx + 3 : cx + 4, hY: 17 + by };
    }
    case "round": {
      const yb = 19 + pose.bob + (pose.sit ? 2 : 0);
      return { cx, hy: yb, rx: 6.5, ry: 6, top: yb - 6, crown: yb - 8, neck: yb + 1, shY: yb, shL: cx - 7, shR: cx + 6, hx: side ? cx + 5 : cx + 7, hY: yb + 1 };
    }
    case "sheet": {
      const hy = 15 + by;
      return { cx, hy, rx: 6, ry: 6, top: hy - 6, crown: hy - 6, neck: hy + 4, shY: hy + 4, shL: cx - 7, shR: cx + 6, hx: side ? cx + 5 : cx + 7, hY: hy + 5 };
    }
    case "cat":
    case "bun":
    case "hood":
    default: {
      const hy = 15 + by;
      const crown = body === "bun" ? hy - 11 : body === "cat" ? hy - 8 : hy - 6;
      return { cx, hy, rx: 5, ry: 5, top: hy - 5, crown, neck: 20 + by, shY: 21 + by, shL: cx - 4, shR: cx + 3, hx: side ? cx + 4 : cx + 5, hY: 21 + by };
    }
  }
}

/**
 * 물에 잠기는 깊이 (px): 수영은 목까지, 잠수는 눈만 수면 위에 남도록 몸마다 다르다.
 * AvatarView가 이름표를 같은 만큼 내린다.
 */
export function waterSink(body: string, state: "swim" | "dive"): number {
  switch (BODY_BASE[bodyOf(body)]) {
    case "tall":
      return state === "swim" ? 6 : 10;
    case "sheet":
      return state === "swim" ? 2 : 6;
    case "round":
      return state === "swim" ? 1 : 4;
    case "cat":
    case "bun":
      return state === "swim" ? 1 : 6;
    default:
      return state === "swim" ? 1 : 5;
  }
}

/** 프레임 하나를 그린다 (오른쪽을 보는 옆모습 기준, 왼쪽은 좌우 반전) */
function drawFrame(body: AvatarBody, view: View, pose: Pose, pal: Pal, gear0: Gear): Grid {
  // 11/28 칸 둘레 지킴: 맨몸 기준 프레임을 먼저 그려 둔다 (다 그린 뒤 꾸미기가 둘레 1px에 닿은 칸만 안으로 당긴다 — guardItemEdge)
  const edgeRef = edgeGuardOn && !refCapture && !gearIsBare(gear0) ? edgeRefFrame(body, view, pose, pal) : null;
  // 11/27 계절 꾸미기 그림에 몸·동작 묶음을 먼저 알린다 (좌대 코디가 동작마다 크기를 맞춘다 — seasonSetGear ssBeginFrame)
  // 11/29 셀렉트숍 주인 유령은 꾸미기가 없어도 (꼬리를 물속에 넣을지 동작 묶음을 알아야 한다 — boutiqueGear)
  if (gear0.ss.length || body === "boutique") ssArt.ssBeginFrame?.(body, poseGroup(pose), gear0.ss);
  let g = new Grid(AV_W, AV_H);
  // 11/22 골목 외형 「붕어빵 장수 유령」: 앞치마·머리 수건·집게 붕어빵(bd_vendor)을 계절 꾸미기 자리 맨 나중에 덧그린다
  // (누빔 조끼 bd_vendor_base는 아래 몸통 덧그림 자리에서). 그림은 bungeoGear.ts — 등록 전(입장 화면 미리보기)이면 그리지 않는다
  const vendor = body === "vendor";
  // 11/29 셀렉트숍 외형 「셀렉트숍 주인 유령」: 꼬리·아스콧·선글라스(bd_boutique)를 같은 자리에, 재킷(bd_boutique_base)은 몸통 덧그림 자리에 (boutiqueGear.ts)
  const boutique = body === "boutique";
  const gear: Gear = vendor ? { ...gear0, ss: [...gear0.ss, "bd_vendor"] } : boutique ? { ...gear0, ss: [...gear0.ss, "bd_boutique"] } : gear0;
  // 11/22 손 칸 꾸미기 하나 (처음 등불 · F8 · 계절·골목 한정 어느 쪽이든) — 칸 맨 끝(외곽선 직전)에 몸 위로 얹는다
  const heldId = gear.extra.hand ?? (gear.lantern ? "hand_lantern" : null) ?? gear.ss.find((id) => itemById(id)?.slot === "hand") ?? null;
  if (gear.scarf) pal = { ...pal, scarf: 0xc8463c, scarfLo: 0x8e2a25 };
  const m = metrics(body, view, pose);
  const { cx, hy } = m;
  // 25번: 뼈대 (프리미엄 외형은 처음 6종 중 하나)
  const fb = BODY_BASE[body];
  // 11/17 NPC 계절 옷: 장갑 낀 손(손 흔들기·환호) · 장화 색
  const nw = gear.nw;
  if (nw?.mitt) pal = { ...pal, hand: nw.mitt, handLo: darken(nw.mitt, 0.2) };
  if (nw?.boot) pal = { ...pal, feet: nw.boot.c };
  const nwc: NwCtx | null = nw
    ? { view, fb, body, m, sit: pose.sit, bob: pose.bob, hem: pose.hem, f0: pose.f0, f1: pose.f1, lie: !!pose.lie, sink: !!pose.sink, arms: pose.arms ?? "none", handBusy: !!heldId || body === "catmask" || body === "collector" || vendor }
    : null;
  // 12/12 하이엔드 외형 (newBodies.ts — 실루엣을 바꾸는 갈고리)
  const nb = NB[body];
  const headWorn = !!gear.hat || (!!gear.extra.head && gear.extra.head !== "hat_glasses") || nwHatWorn(nw) || ssArt.ssHeadWorn(gear.ss);
  // 계절·골목 꾸미기 그림에 이 프레임의 색·착용 상태를 넘긴다 (붕어빵 장수: 다른 모자면 수건을 벗고, 손에 든 게 있으면 집게를 내려놓는다)
  if (vendor || boutique)
    ssArt.ssFrameCtx({
      accent: pal.accent,
      body: pal.bodyMid,
      ids: gear.ss,
      headBusy: !!gear.hat || (!!gear.extra.head && gear.extra.head !== "hat_glasses") || nwHatWorn(nw) || !!gear.sg.h,
      handBusy: !!heldId,
      neckBusy: gear.scarf || !!gear.extra.neck || !!nw?.scarf || !!gear.sg.a,
      ...(boutique
        ? {
            head: pal.hood,
            outfit: !!gear.extra.back || !!gear.sg.a || !!nw?.coat || gear.ss.some((id) => itemById(id)?.slot === "back"),
            cape: hasCapeOver(gear.extra.pack) || gear.ss.some(hasCapeOver),
            face: BOUTIQUE_FACE_ITEMS.has(gear.extra.head ?? "") || gear.ss.some((id) => BOUTIQUE_FACE_ITEMS.has(id)),
            neckItem: gear.scarf || !!gear.extra.neck || !!nw?.scarf || gear.ss.some((id) => itemById(id)?.slot === "neck"),
          }
        : {}),
    });
  const side = view === "side";
  const sitDrop = pose.sit === 1 ? 3 : pose.sit === 2 ? 2 : 0;
  // 12/12 하이엔드 외형 갈고리에 넘기는 것: 그리는 칸 · 자세 · 기준점 · 색 · 입은 것 (모자를 쓰면 귀를 가리고, 손 꾸미기를 들면 스틱을 내려놓는 등)
  const nbc: NbC | null = nb
    ? {
        g,
        view,
        pose,
        m,
        pal,
        fb,
        body,
        worn: {
          outfit: !!gear.extra.back || !!gear.sg.a || !!nw?.coat || gear.ss.some((id) => itemById(id)?.slot === "back"),
          head: headWorn,
          neck: gear.scarf || !!gear.extra.neck || !!nw?.scarf || gear.ss.some((id) => itemById(id)?.slot === "neck"),
          hand: !!heldId,
          pack: !!gear.extra.pack || gear.ss.some((id) => itemById(id)?.slot === "pack"),
          packId: gear.extra.pack ?? gear.ss.find((id) => itemById(id)?.slot === "pack") ?? null,
          covers: false,
          earsHidden: false,
        },
      }
    : null;
  // 11/22 입은 꾸미기 염색: 옷 칸 꾸미기 그리기 (칸 색이 있으면 그 색으로 다시 칠한다)
  // 11/22 옷(back)을 먼저, 등에 메는 것(pack)은 그 위에 (배낭을 코트 위에 멘다) — F8 꾸미기·계절 꾸미기를 섞어도 이 순서
  const backGear = (layer: "back" | "front", ss = true) => {
    const extra = (id: string | null) => {
      if (id) wornDraw(g, pal, id, () => drawBackGear(g, view, id, m, fb, layer, pose.hem, pose.sit));
    };
    const season = (pack: boolean) => {
      if (ss) for (const id of gear.ss) if ((itemById(id)?.slot === "pack") === pack) wornDraw(g, pal, id, () => ssArt.drawSsBack(g, view, [id], m, fb, layer, pose.hem, pose.sit, body));
    };
    extra(gear.extra.back);
    season(false);
    extra(gear.extra.pack);
    season(true);
  };
  // 계절·골목 한정 꾸미기는 한 벌을 한꺼번에 그리는 함수라 하나씩 나눠 그 꾸미기 칸 색으로 (롱패딩의 높은 깃도 옷 칸 색)
  const ssEach = (draw: (ids: readonly string[]) => void) => {
    for (const id of gear.ss) wornDraw(g, pal, id, () => draw([id]));
  };

  // F8 등 꾸미기: 몸 뒤로 삐져나오는 부분 (배낭·망토)
  backGear("back");
  // 11/19 계절 한정 등 꾸미기: 몸 뒤로 삐져나오는 부분 (롱패딩 후드 뭉치)
  if (nbc) nb!.behind?.(nbc);

  // ── 발 (망토 밑단 아래로 살짝). 이불 유령은 발이 없다 ──
  const footY = 25;
  // 머그잔 유령은 잔에 잠겨 발이 안 보인다 (매달릴 때만 잔 밑으로 대롱대롱)
  if (nbc && nb!.feet) nb!.feet(nbc, "stand");
  else if (pose.sit === 0 && fb !== "sheet" && (body !== "cup" || pose.arms === "up")) {
    const w = 2;
    const lx = fb === "round" ? 6 : 7;
    const rx = fb === "round" ? 12 : 11;
    // 매달리면 발이 밑단 아래로 늘어진다: 내려간 만큼 다리(발 색)로 잇는다
    const hangLeg = pose.arms === "up";
    g.rect(lx + pose.f0[0], footY + (hangLeg ? 0 : pose.f0[1]), w, 2 + (hangLeg ? pose.f0[1] : 0), side ? darken(pal.feet, 0.2) : pal.feet);
    g.rect(rx + pose.f1[0], footY + (hangLeg ? 0 : pose.f1[1]), w, 2 + (hangLeg ? pose.f1[1] : 0), pal.feet);
  }

  // ── 몸 뒤에 있는 꼬리 (옆·앞모습) ──
  if (body === "cat") {
    if (side) {
      line(g, cx - 4, 23, cx - 7, 21, pal.cloak);
      line(g, cx - 7, 21, cx - 7, 18, pal.cloak);
      g.set(cx - 6, 17, pal.accent ?? pal.hoodHi);
    } else if (view === "down") {
      line(g, cx + 4, 23, cx + 6, 21, pal.cloak);
      g.set(cx + 6, 20, pal.cloak);
      g.set(cx + 5, 19, pal.accent ?? pal.hoodHi);
    }
  } else if (body === "bun" && side) {
    g.ellipse(cx - 5, 22, 1.6, 1.6, pal.accent ?? 0xf4efe6);
  }

  // ── 몸통 ──
  if (nbc && nb!.torso) nb!.torso(nbc);
  else if (fb === "sheet") {
    // 머리와 몸이 한 덩어리인 천: 둥근 윗머리 + 아래로 살짝 퍼지는 자락 + 물결 밑단
    const hemY = pose.sit === 1 ? 26 : pose.sit === 2 ? 24 : 25;
    g.ellipse(cx, hy, 6, 6, pal.hood);
    for (let y = hy; y < hemY; y++) {
      const flare = y >= hemY - 3 ? 1 + (pose.sit === 1 ? 1 : 0) : 0;
      // 46번: 얼굴 아래(hy+3)부터는 몸 부위 색 (천 자락)
      for (let x = cx - 6 - flare; x < cx + 6 + flare; x++) g.set(x, y, x >= cx + 4 + flare ? pal.cloakLo : y < hy + 3 ? pal.hood : pal.bodyMid);
    }
    const flare = 1 + (pose.sit === 1 ? 1 : 0);
    // 포인트 = 밑단 물결·주름 (염색 전에는 몸 색의 그늘)
    const hem = pal.accent ?? pal.cloakLo;
    const fold = pal.accent === null ? pal.bodyLo : pal.accentLo;
    for (let x = cx - 6 - flare; x < cx + 6 + flare; x++) if ((x + pose.hem + 9) % 3 !== 2) g.set(x, hemY, hem);
    g.recolor((x, y) => x - cx + (y - hy) < -5 && y < hy + 2, pal.hoodHi);
    g.recolor((x, y) => y === hemY - 1 && (x + pose.hem) % 3 === 0, pal.accent ?? pal.bodyLo);
    // 천 주름
    if (view !== "side") {
      g.vline(cx - 3, hy + 6, hemY - 2, fold);
      g.vline(cx + 2, hy + 7, hemY - 1, fold);
    } else g.vline(cx - 2, hy + 6, hemY - 1, fold);
  } else if (fb === "round") {
    const ry = pose.sit ? 5.5 : 6;
    g.ellipse(cx, hy, 6.5, ry, pal.hood);
    // 46번: 위쪽 = 머리 부위, 가운데 줄(hy)부터 아래 = 몸 부위(배). 공 모양 안쪽만 (뒤의 꾸미기·발은 그대로)
    const inBall = (x: number, y: number) => ((x + 0.5 - cx) / 6.5) ** 2 + ((y + 0.5 - hy) / ry) ** 2 <= 1;
    const lower = (y: number) => y >= hy;
    g.recolor((x, y) => lower(y) && inBall(x, y), pal.bodyMid);
    g.recolor((x, y) => x - cx + (y - hy) < -6, pal.hoodHi);
    g.recolor((x, y) => x - cx + (y - hy) < -6 && lower(y) && inBall(x, y), pal.bodyHi);
    g.recolor((x, y) => x - cx - (y - hy) > 3.5 || y >= hy + ry - 1, pal.hoodLo);
    g.recolor((x, y) => (x - cx - (y - hy) > 3.5 || y >= hy + ry - 1) && lower(y) && inBall(x, y), pal.bodyLo);
    if (view === "down") g.ellipse(cx, hy + 3, 3.4, 2.2, pal.bodyHi);
  } else {
    // 망토 (사다리꼴)
    const tall = fb === "tall";
    const cloakTop = (tall ? 13 : 18) + sitDrop;
    const cloakBot = pose.sit === 1 ? 26 : 24 + (pose.sit === 2 ? 1 : 0);
    const spread = pose.sit === 1 ? (tall ? 0.55 : 0.75) : tall ? 0.3 : 0.5;
    const hw0 = tall ? 2.5 : 3;
    for (let y = cloakTop; y <= cloakBot; y++) {
      const hw = hw0 + (y - cloakTop) * spread;
      for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
        const shade = x >= cx + hw - 2 || y === cloakBot;
        g.set(x, y, shade ? pal.cloakLo : pal.cloak);
      }
    }
    if (view !== "side") {
      g.set(cx - 2, cloakBot - 1, pal.cloakLo);
      g.set(cx + 1, cloakBot - 2, pal.cloakLo);
      if (tall) g.vline(cx - 1, cloakTop + 3, cloakBot - 3, pal.cloakLo);
    } else {
      g.set(cx - 1, cloakBot - 1, pal.cloakLo);
    }
  }

  // 25번: 몸통 덧그림 (정장·고양이 탈 셔츠·왕관 망토·저승사자 도포)
  drawBodyExtra(g, body, "torso", view, pose, m, pal, headWorn, !!heldId);
  if (nbc) nb!.after?.(nbc);
  // 11/22 붕어빵 장수 유령: 누빔 조끼 (몸 부위 색 — NPC 겨울 외투·사냥 갑옷·겉옷은 그 위에)
  if (vendor) ssArt.drawSsBack(g, view, ["bd_vendor_base"], m, fb, "front", pose.hem, pose.sit, body);
  if (boutique) ssArt.drawSsBack(g, view, ["bd_boutique_base"], m, fb, "front", pose.hem, pose.sit, body);
  // 11/17 NPC 계절 외투 (몸통 위)
  if (nw && nwc) drawNwCoat(g, nwc, nw);

  // ── 팔 (머리보다 먼저: 머리와 겹치는 곳은 머리가 덮는다) ──
  drawArms(g, view, pose, m, pal, false);
  // 11/15 사냥 중 세트 갑옷: 몸통·팔을 세트 색으로 (머리는 그 위에 그린다)
  const sgSpots: [number, number][] = [];
  if (gear.sg.a) {
    const spot = drawWearArmor(g, view, fb, m, [pal.cloak, pal.cloakLo, pal.bodyMid, pal.bodyLo, pal.bodyHi, pal.hood, pal.hoodLo, pal.hoodHi], [pal.cloakLo, pal.bodyLo, pal.hoodLo], gear.sg.a);
    if (spot && isTopWear(gear.sg.a)) sgSpots.push(spot);
  }
  // 12/12 하이엔드 외형(다리 사이가 빈 사슴·다리 끝이 갈라진 문어 등): 옷·등 꾸미기가 뼈대 몸처럼 칠할 수 있게
  //  뼈대 맨몸이 칠한 아래 띠(발 쪽 y 22~26)의 빈칸에 잠깐 받침을 깔았다가, 꾸미기가 덮지 않은 받침은 바로 지운다 (실루엣은 그대로 — 꾸미기가 칸 끝 빈칸이라 버리던 칠이 없다)
  // (누운 자세·물에 잠긴 자세는 뼈대 몸 칸은 빼고 다리 사이 빈칸만)
  //  손 흔들기·환호로 몸째 기우는 프레임(동글이·이불 뼈대)은 받침 없이 (기운 뒤 칸 끝에 닿는다)
  const prop = nb && !nbOwnBusy && !gearIsBare(gear) && !pose.tilt && !pose.lie && !pose.sink ? nbBacking(g, edgeRefFrame(BODY_BASE[body], view, pose, pal), pose.sit === 2 ? null : nbOwnFrame(body, view, pose, pal), pal.line, !pose.lie && !pose.sink) : null;
  // F8 등 꾸미기: 뒷모습에서 등을 덮는 부분·앞모습 어깨끈 (머리보다 먼저)
  backGear("front");
  if (prop) nbBackingClear(g, prop);
  // 11/19 계절 한정: 롱패딩 외투 · 선물 자루 어깨끈 (뒷모습은 자루가 등을 덮는다)
  // 붕어빵 장수 앞치마 위로 배낭·망토 끈이 다시 보이게
  if (vendor) backGear("front", false);

  // ── 목도리 (두건·키다리는 기본 천 목도리, 나머지는 목도리를 했을 때만) ──
  const plainNeck = body === "hood" || body === "tall";
  // 11/15 세트 갑옷을 입으면 기본 천 목도리는 옷깃에 가린다
  if (nw?.scarf && nwc) drawNwScarf(g, nwc, nw);
  // 빨간 목도리(neck_scarf)를 했으면 목 칸 색으로 (기본 천 목도리는 캐릭터 포인트 색 그대로)
  // 11/22 빨간 목도리는 옷 깃을 그린 뒤 한 번 더 그린다 (아래 목 꾸미기 차례 — 옷 깃이 목도리를 덮지 않게)
  const drawScarf = () =>
    wornDraw(g, pal, gear.scarf ? "neck_scarf" : null, () => {
      const sy = m.neck;
      const half = fb === "round" ? 6 : fb === "sheet" ? 6 : fb === "tall" ? 3 : 4;
      for (let x = cx - half; x < cx + half; x++) if (g.filled(x, sy) || x >= cx - half + 1) g.set(x, sy, pal.scarf);
      if (view === "down") {
        g.set(cx + 2, sy + 1, pal.scarfLo);
        g.set(cx + 2, sy + 2, pal.scarfLo);
      } else if (side) {
        g.set(cx - half, sy + 1, pal.scarfLo);
        if (pose.lean) g.set(cx - half - 1, sy + 1, pal.scarfLo);
      } else if (!hasCapeOver(gear.extra.pack) && !gear.ss.some(hasCapeOver)) {
        // 뒷모습 늘어진 끝 (11/22 등에 망토·재킷·숄을 걸치면 그 아래로 들어가 안 보인다)
        g.set(cx - 2, sy + 1, pal.scarfLo);
        g.set(cx - 2, sy + 2, pal.scarfLo);
      }
    });
  if (!(nw?.scarf && nwc) && ((plainNeck && !gear.sg.a) || gear.scarf)) drawScarf();

  // ── 머리 ──
  if (fb === "hood" || fb === "tall" || fb === "cat" || fb === "bun") {
    g.ellipse(cx, hy, m.rx, m.ry, pal.hood);
    g.recolor((x, y) => x - cx + (y - hy) < -m.rx + 1 && y < hy + m.ry, pal.hoodHi);
    g.recolor((x, y) => x - cx - (y - hy) > m.rx / 2 && y < hy + m.ry && y > hy - m.ry, pal.hoodLo);
    if (fb === "hood" || fb === "tall") g.recolor((x, y) => y === Math.floor(hy + m.ry - 1) && Math.abs(x + 0.5 - cx) < m.rx - 1, pal.hoodLo);
  }
  if (nbc) nb!.head?.(nbc);

  const hatCovers = COVERING_HATS.has(gear.hat ?? "") || COVERING_HATS.has(gear.extra.head ?? "") || sgHeadCovers(gear.sg) || nwHatCovers(nw) || ssArt.ssCovers(gear.ss);
  if ((body === "hood" || body === "suit" || body === "box") && !hatCovers) {
    // 두건 끝: 새싹처럼 접힌 꼭지
    if (view === "down") {
      g.set(cx + 2, hy - 5, pal.hood);
      g.set(cx + 3, hy - 6, pal.hoodHi);
      g.set(cx + 4, hy - 6, pal.hood);
      g.set(cx + 5, hy - 5, pal.hoodLo);
    } else {
      g.set(cx - 3, hy - 5, pal.hood);
      g.set(cx - 4, hy - 6, pal.hoodHi);
      g.set(cx - 5, hy - 6, pal.hood);
      g.set(cx - 6, hy - 5, pal.hoodLo);
    }
    if (view === "up") g.vline(cx, hy - 3, hy + 2, pal.hoodLo);
  } else if (body === "tall" && !hatCovers) {
    // 뾰족한 두건 끝 (뒤로 살짝 휜다)
    const d = view === "down" ? 1 : -1;
    g.rect(cx - 1, hy - 6, 2, 2, pal.hood);
    g.set(cx - 1 + (d > 0 ? 1 : 0), hy - 7, pal.hoodHi);
    g.set(cx + d, hy - 8, pal.hood);
    if (view === "up") g.vline(cx, hy - 2, hy + 2, pal.hoodLo);
  } else if (fb === "round" && !hatCovers && !nb) {
    // 머리 위 새싹 (모자를 쓰면 모자 속에)
    // 포인트 = 새싹 (염색 전에는 초록)
    const a = pal.accent;
    g.set(cx, hy - 7, a === null ? 0x6f9a4c : pal.accentLo);
    g.set(cx, hy - 8, a === null ? 0x6f9a4c : pal.accentLo);
    g.set(cx + 1, hy - 8, a === null ? 0x9cc46a : lighten(a, 0.2));
    g.set(cx - 1, hy - 8, a ?? 0x86b25a);
  }

  // ── 얼굴 ──
  if (nbc && nb!.face) {
    nbc.worn.covers = hatCovers;
    nb!.face(nbc);
  } else drawFace(g, fb, view, m, pal);
  // 25번: 머리·앞 덧그림 (상자·머그잔·튜브는 머리 아래를 가리고, 갓·왕관·우산은 머리 위에)
  drawBodyExtra(g, body, "front", view, pose, m, pal, headWorn, !!heldId);
  // 앞을 가리는 몸(상자·머그잔·튜브)이면 뒷모습 등 꾸미기를 그 위에 다시 (배낭이 상자에 묻히지 않게)
  if (view !== "side" && (body === "box" || body === "cup" || body === "tube")) backGear("front");
  // 11/15 사냥 중 갑옷: 몸통을 가리는 몸(상자·머그잔·튜브)은 그 위에 한 번 더 입힌다 (사냥 장비가 먼저 보이게)
  if (gear.sg.a && (body === "box" || body === "cup" || body === "tube"))
    drawWearArmor(g, view, fb, m, [pal.cloak, pal.cloakLo, pal.bodyMid, pal.bodyLo, pal.bodyHi], [pal.cloakLo, pal.bodyLo], gear.sg.a);

  // 11/22 옷 깃·셔츠 넥타이(계절·골목·잡화점 옷의 neck 자리)를 목 꾸미기보다 먼저 → 사원증·목도리·넥타이가 깃 위로 보인다
  if (gear.ss.length) {
    ssEach((ids) => ssArt.drawSsNeck(g, view, ids, m, fb, body));
    if (gear.scarf && !(nw?.scarf && nwc) && fb !== "round" && fb !== "sheet") drawScarf();
  }
  // 처음 모자 3종(밀짚·고양이 귀·꽃 핀)은 모자 칸 색으로 (손등불은 11/22부터 손 꾸미기 레이어 — drawHeld)
  wornDraw(g, pal, gear.hat, () => drawGear(g, view, gear, m, pal, fb));
  // F8 머리·목·손 꾸미기 (avatarGear.ts). 11/22 머리·목은 모자·목 칸 색으로
  const neckId = gear.extra.neck;
  const headId = gear.extra.head;
  if (neckId) wornDraw(g, pal, neckId, () => drawNeckGear(g, view, neckId, m, fb));
  if (headId) wornDraw(g, pal, headId, () => drawHeadGear(g, view, headId, m, fb, fb === "round" ? m.top - 1 : m.top, pose.hem));
  // 11/19 계절 한정: 모자 → 손에 든 것 (선물 자루는 머리를 다 그린 뒤 몸 뒤 빈칸에). 옷 깃(롱패딩 높은 깃 등)은 위에서 목 꾸미기보다 먼저
  if (gear.ss.length) {
    ssEach((ids) => ssArt.drawSsHead(g, view, ids, m, fb, fb === "round" ? m.top - 1 : m.top, body));
    // 손 칸 꾸미기는 아래 heldLayer에서 (여기는 붕어빵 장수 집게처럼 몸에 딸린 손 그림만)
    for (const id of gear.ss) if (id !== heldId) wornDraw(g, pal, id, () => ssArt.drawSsHand(g, view, [id], m, fb, body));
  }
  // 11/22 등에 걸친 망토·재킷·숄: 머리·목·계절 꾸미기까지 그린 뒤 뒷덜미를 감싸는 어깨 깃 (뒷모습에서 어깨부터 자락까지 이어진다 — capeArt.ts)
  //  뒷모습은 망토 몸판을 한 번 더 (롱패딩 털 후드처럼 목 칸에 그린 옷이 등판을 덮지 않게 — 망토는 옷 위에 걸친다)
  for (const id of [gear.extra.pack, ...gear.ss])
    if (hasCapeOver(id))
      wornDraw(g, pal, id, () => {
        if (view === "up") {
          if (id === gear.extra.pack) drawBackGear(g, view, id, m, fb, "front", pose.hem, pose.sit);
          else ssArt.drawSsBack(g, view, [id], m, fb, "front", pose.hem, pose.sit, body);
        }
        drawCapeOver(g, view, id, m, fb, body);
      });
  // 11/15 사냥 중 세트 장신구·머리 + 임원급 반짝임 (시트 프레임 홀짝으로 두 장)
  for (const c of gear.sg.c) drawWearAcc(g, view, fb, m, c);
  if (gear.sg.h) {
    const spot = drawWearHead(g, view, fb, m, gear.sg.h);
    if (isTopWear(gear.sg.h)) sgSpots.unshift(spot);
  }
  const sgTop = [gear.sg.a, gear.sg.h, ...gear.sg.c].some(isTopWear);
  if (sgTop) drawSetSpark(g, sgSpots.length ? sgSpots : [[cx, m.shY]], sparkFrame(pose));
  // 11/17 NPC 계절 옷: 앞치마·장갑·브로치·루돌프 코·모자 (귀는 그 위로)
  if (nw && nwc) drawNwTop(g, nwc, nw, fb === "round" ? m.top - 1 : m.top);

  // 귀는 모자 위로 튀어나오게 모자 다음에 (고양이 탈의 귀 안쪽은 늘 분홍 — 포인트 색은 사원증 줄)
  // 11/28 셀렉트숍 머리 꾸미기는 귀까지 천으로 덮는다 (운영자 「귀 안 나오게 다 가려 줘」 — seasonSetGear ssHidesEars)
  const earsHidden = gear.ss.length > 0 && !!ssArt.ssHidesEars?.(gear.ss);
  if (nbc) {
    nbc.worn.covers = hatCovers;
    nbc.worn.earsHidden = earsHidden;
  }
  // 12/12 하이엔드 외형은 귀를 late 갈고리에서 (모자를 쓰면 가린다)
  if (nb) {
    /* late */
  } else if (fb === "cat" && !earsHidden) drawCatEars(g, view, m, body === "catmask" ? { ...pal, accent: null } : pal);
  else if (fb === "bun" && !earsHidden) drawBunEars(g, view, m, pal);

  // 뒷모습 꼬리 (몸 앞에 보인다)
  if (view === "up") {
    if (body === "cat") {
      line(g, cx, 24, cx + 2, 21, pal.cloak);
      line(g, cx + 2, 21, cx + 2, 18, pal.cloak);
      g.set(cx + 1, 17, pal.accent ?? pal.hoodHi);
    } else if (body === "bun") g.ellipse(cx, 22, 1.6, 1.6, pal.accent ?? 0xf4efe6);
  }
  if (nbc) nb!.late?.(nbc);

  // ── 앉은 자세의 발 ──
  if (nbc && nb!.feet) nb!.feet(nbc, "sit");
  else if (fb !== "sheet" && body !== "cup") {
    if (pose.sit === 1) {
      if (view === "down") {
        g.set(cx - 3, 26, pal.feet);
        g.set(cx + 2, 26, pal.feet);
      } else if (side) {
        g.rect(cx + 3, 25, 2, 1, pal.feet);
        g.set(cx + 5, 25, pal.feet);
      }
    } else if (pose.sit === 2) {
      const swing = pose.arms === "rope" ? pose.f1[0] : 0;
      if (view === "down") {
        g.set(cx - 2, 26, pal.feet);
        g.set(cx + 1, 26, pal.feet);
        g.set(cx - 2, 27, pal.feet);
        g.set(cx + 1, 27, pal.feet);
      } else if (side) {
        g.rect(cx + 3, 24, 2 + Math.max(0, swing), 1, pal.cloakLo);
        g.set(cx + 5 + swing, 25 + pose.f1[1], pal.feet);
        g.set(cx + 5 + swing, 26 + pose.f1[1], pal.feet);
      }
    }
  }

  // 17번 매달리기: 손으로 잡는 가지 (빈칸에만 → 몸·머리 뒤에 놓이고 외곽선이 함께 둘러진다)
  if (pose.arms === "up") drawHangBranch(g, m, view);
  if (nw && nwc) drawNwBoots(g, nwc, nw);
  // 11/22 손 꾸미기: 맨 나중에 몸 위로 (몸과 맞닿는 둘레에 외곽선) · 뒷모습은 반대편 손에 몸 뒤로
  const heldAt = heldId ? drawHeld(g, heldId, view, pose, m, pal, fb, body, gear.ss.includes(heldId)) : null;
  g.outline(pal.line);
  for (const id of gear.ss) if (id !== heldId || !hasHeldArt(id)) wornDraw(g, pal, id, () => ssArt.drawSsGlow(g, view, [id], m, fb, fb === "round" ? m.top - 1 : m.top, body));
  // 25번: 외곽선 밖으로 가늘게 뻗는 덧그림 (고양이 탈 수염)
  drawBodyAfterOutline(g, body, view, pose, m, !!heldId);
  // 손 꾸미기 불빛·김·반짝임 (외곽선 뒤에도 밝게)
  if (heldAt) {
    for (const [x, y, c, a] of heldGlowDots(heldAt.art, pose.hem)) glowDot(g, heldAt.x + x, heldAt.y + y, c, a ?? 255);
  }
  // 외곽선 뒤에 찍는 빛도 같은 칸 색 기준으로 (무리 밖의 흰 반짝임은 그대로 남는다)
  if (headId) wornDraw(g, pal, headId, () => drawHeadGlow(g, view, headId, m, fb === "round" ? m.top - 1 : m.top));
  if (gear.hat === "hat_halo") wornDraw(g, pal, "hat_halo", () => drawHalo(g, m, view));
  // 11/17 유령 산타 모자(반투명 — 외곽선 없이) · 방울 반짝
  if (nw && nwc) drawNwGlow(g, nwc, nw, fb === "round" ? m.top - 1 : m.top);
  // 손 흔들기·환호: 팔 없는 몸은 몸 전체를 기울이고, 손은 밝은 색 + 외곽선으로 몸 밖에 크게 그린다
  const tilt = (fb === "round" || fb === "sheet") && pose.tilt ? pose.tilt : 0;
  if (tilt) g = shear(g, tilt);
  for (const h of actHands(view, pose.arms, m)) drawHand(g, h, tilt, m, view, pal);
  if (pose.arms === "rope") drawRopes(g, view, m, pose);

  // ── 물 ── 몸을 가라앉히고 수면 아래는 지운다
  if (pose.sink) {
    const wl = 22;
    const sunk = new Grid(AV_W, AV_H);
    sunk.draw(g, 0, waterSink(body, pose.sink > 2 ? "dive" : "swim"));
    for (let y = wl; y < AV_H; y++) for (let x = 0; x < AV_W; x++) sunk.px[y * AV_W + x] = 0;
    // 몸이 수면을 가르는 자리에 밝은 물결 줄
    let x0 = AV_W;
    let x1 = -1;
    for (let x = 0; x < AV_W; x++)
      if (sunk.filled(x, wl - 1)) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
    if (x1 >= 0) for (let x = x0 - 2; x <= x1 + 2; x++) sunk.set(x, wl, 0xcfe8f4, x === x0 - 2 || x === x1 + 2 ? 90 : 170);
    g = sunk;
    drawArms(g, view, pose, m, pal, true);
  }

  // 25번 등급 외곽선: 희귀 = 금, 전설 = 무지개 (어두운 외곽선 바깥에 한 줄 더)
  const tier = bodyTier(body);
  if (tier === "rare" || tier === "legend") tierRim(g, tier === "legend");
  if (edgeRef) guardItemEdge(g, edgeRef, pal.line);

  // 발밑 그림자 (외곽선 뒤, 투명한 곳에만). 공중·물·의자에서는 그리지 않는다
  if (pose.sit !== 2 && !pose.air) {
    for (let x = 5; x < 15; x++) if (!g.filled(x, 27)) g.set(x, 27, 0x000000, x === 5 || x === 14 ? 40 : 80);
  }
  return g;
}

// ── 11/28 칸 둘레 지킴 ──
// 규칙: 꾸미기는 아바타 칸(20×28) 둘레 1px(x 0·19, y 0)에 닿지 않는다 — 닿으면 그 바깥 외곽선이 칸 밖이라 잘려 보인다.
// 몸마다·동작마다(손 흔들기·환호 기울이기, 등급 테, 매달리기·그네) 꾸미기 그림을 하나하나 고치는 대신, 다 그린 프레임에서
// 맨몸 프레임이 비어 있던 둘레 칸에 꾸미기가 칠한 것만 지우고, 바로 안쪽 칸을 외곽선으로 닫는다
// (= 그 프레임에서만 꾸미기를 1px 안으로 당긴다). 둘레에 닿지 않는 프레임은 한 픽셀도 바뀌지 않는다.
// 바닥 줄(y 27)은 발바닥 외곽선·그림자 줄이라 몸도 닿는다 → 꾸미기 천(외곽선·등급 테·그림자가 아닌 칠)만 지운다.
// 맨몸도 이미 칠한 둘레 칸(넓은 외형·등급 테·매달리기 가지·그네 줄)에 꾸미기 천이 덮였으면 맨몸 색으로 되돌린다.
let edgeGuardOn = true;
/** 테스트 전용: 칸 둘레 지킴 끄기·켜기 (전·후 픽셀 비교) */
export function setAvatarEdgeGuard(on: boolean): void {
  edgeGuardOn = on;
}
const AV_WATER = 0xcfe8f4;
const bareGearMemo = new WeakMap<Gear, boolean>();
let bareGearJson: string | null = null;
function gearIsBare(gear: Gear): boolean {
  const hit = bareGearMemo.get(gear);
  if (hit !== undefined) return hit;
  bareGearJson ??= JSON.stringify(gearOf([]));
  const bare = JSON.stringify(gear) === bareGearJson;
  bareGearMemo.set(gear, bare);
  return bare;
}
const edgeRefCache = new Map<string, Grid>();
function edgeRefFrame(body: AvatarBody, view: View, pose: Pose, pal: Pal): Grid {
  // 몸 색만 열쇠에 (아이템 염색 itemDye는 맨몸 그림과 무관)
  const colors = Object.entries(pal).flatMap(([k, v]) => (k === "itemDye" ? [] : [v]));
  const key = `${body}|${view}|${JSON.stringify(pose)}|${colors.join(",")}`;
  const hit = edgeRefCache.get(key);
  if (hit) return hit;
  if (edgeRefCache.size > 1200) edgeRefCache.clear();
  const plain: Pal = { ...pal, itemDye: new Map() };
  const ref = drawFrame(body, view, pose, plain, gearOf([]));
  edgeRefCache.set(key, ref);
  return ref;
}
/**
 * 12/12 하이엔드 외형 받침용 「이 몸 자체」 칸: 맨몸 그림과, 손·목·머리 꾸미기를 든 그림 둘 다에서 몸인 칸
 * (곰 등산 스틱·펭귄 목 깃처럼 꾸미기를 들면 내려놓는 몸 부분은 빼야 한다 — 그 자리에 옷을 칠하면 실루엣이 는다)
 */
const nbOwnCache = new Map<string, Grid>();
let nbOwnBusy = false;
function nbOwnFrame(body: AvatarBody, view: View, pose: Pose, pal: Pal): Grid {
  const bare = edgeRefFrame(body, view, pose, pal);
  const colors = Object.entries(pal).flatMap(([k, v]) => (k === "itemDye" ? [] : [v]));
  const key = `${body}|${view}|${JSON.stringify(pose)}|${colors.join(",")}`;
  const hit = nbOwnCache.get(key);
  if (hit) return hit;
  if (nbOwnCache.size > 1200) nbOwnCache.clear();
  const plain: Pal = { ...pal, itemDye: new Map() };
  nbOwnBusy = true;
  let worn: Grid;
  try {
    worn = drawFrame(body, view, pose, plain, gearOf(["hand_lantern", "neck_scarf", "hat_straw"]));
  } finally {
    nbOwnBusy = false;
  }
  const out = new Grid(bare.w, bare.h);
  for (let i = 0; i < out.px.length; i++) if (bare.px[i] === worn.px[i]) out.px[i] = bare.px[i];
  nbOwnCache.set(key, out);
  return out;
}
function guardItemEdge(g: Grid, bare: Grid, line: Color): void {
  const W = g.w;
  const H = g.h;
  // 외곽선·등급 테(금 200 · 무지개 215)·그림자처럼 얇은 칸 (천이 아니다)
  const thin = (v: number) => ((v & 255) === 255 && v >>> 8 === line) || (v & 255) === 215 || (v & 255) === 200 || v >>> 8 === 0;
  const close: number[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (x > 0 && x < W - 1 && y > 0 && y < H - 1) continue;
      const v = g.px[y * W + x];
      if (!(v & 255) || v === bare.px[y * W + x] || v >>> 8 === AV_WATER) continue;
      const bottom = y === H - 1 && x > 0 && x < W - 1;
      const b = bare.px[y * W + x];
      if (b & 255) {
        // 몸도 닿는 칸: 꾸미기 천만 맨몸 색으로 (외곽선·테 색이 바뀐 건 몸 그림의 끝)
        if (thin(v)) continue;
        g.px[y * W + x] = b;
      } else {
        if (bottom && thin(v)) continue;
        g.px[y * W + x] = 0;
      }
      close.push(x === 0 ? 1 : x === W - 1 ? W - 2 : x, y === 0 ? 1 : y === H - 1 ? H - 2 : y);
    }
  // 지운 칸 바로 안쪽의 꾸미기 천은 외곽선으로 닫는다 (몸 그림 칸은 그대로)
  for (let i = 0; i < close.length; i += 2) {
    const k = close[i + 1] * W + close[i];
    const v = g.px[k];
    if (v & 255 && v !== bare.px[k] && !thin(v) && v >>> 8 !== AV_WATER) g.px[k] = Grid.rgba(line, 255);
  }
}

/** 12/12 하이엔드 외형 받침 색 (꾸미기 색과 겹치지 않는 값) */
const NB_BACKING = 0x010203;
/** 뼈대 맨몸이 칠한 아래 띠(y 22~26)의 빈칸에 받침을 깐다 (외곽선·얇은 칸은 몸이 아니다). 깐 칸 목록 */
function nbBacking(g: Grid, base: Grid, own: Grid | null, line: Color, useBase: boolean): number[] {
  const out: number[] = [];
  for (let y = 3; y <= 26; y++) {
    // 이 줄 몸의 양 끝 (갈라진 다리 사이 빈칸도 메운다 — 큰 몸 꾸미기는 칠한 칸으로 줄 너비를 잰다)
    let l = g.w;
    let r = -1;
    for (let x = 0; x < g.w; x++)
      if (g.filled(x, y)) {
        l = Math.min(l, x);
        r = Math.max(r, x);
      }
    // 받침은 x 3~16만 (꾸미기가 거기까지 칠해도 외곽선·등급 테가 칸 안 x 1~18에 든다)
    for (let x = 3; x <= g.w - 4; x++) {
      if (g.filled(x, y)) continue;
      const b = base.get(x, y);
      const solid = (v: number) => (v & 255) === 255 && v >>> 8 !== line;
      // 발치 줄(y 20~24)은 뼈대 몸 옆 한 칸까지 (뼈대 몸엔 등급 테 여백이 없어 꾸미기가 몸 옆 한 칸까지 칠한다 — 곰·해달 옆 걷기 발치)
      // 칸 끝 두 줄(y 25·26)은 이 몸의 다리 사이 빈칸만 (꾸미기 밑단이 이 몸보다 넓게 내려와 바닥 줄에 외곽선·등급 테가 닿지 않게)
      const inBase = useBase && y < 25 && (solid(b) || (y >= 20 && (solid(base.get(x - 1, y)) || solid(base.get(x + 1, y)))));
      // 이 몸 맨몸이 나중에 칠하는 칸 · 다리 사이 안쪽 외곽선(양옆이나 위아래가 몸인 칸)(발·꼬리처럼 꾸미기 뒤 차례에 그리는 칸)도 받침 — 실루엣이 그대로다
      //  (그네·해먹 자리(sit 2)는 빼고: 맨몸의 그네 판까지 몸으로 치면 옷 밑단이 판 위로 내려와 등급 테가 바닥 줄에 닿는다)
      if (!inBase && !(own && y <= 25 && ownIn(own, x, y, line)) && !(useBase && y >= 22 && y < 25 && x > l && x < r)) continue;
      g.set(x, y, NB_BACKING);
      out.push(y * g.w + x);
    }
  }
  return out;
}
/** 맨몸 그림에서 몸 칸이거나, 양옆·위아래가 몸인 안쪽 외곽선 칸 (덮어도 실루엣이 그대로) */
function ownIn(own: Grid, x: number, y: number, line: Color): boolean {
  const v = own.get(x, y);
  if ((v & 255) !== 255) return false;
  if (v >>> 8 !== line) return true;
  const op = (xx: number, yy: number) => (own.get(xx, yy) & 255) === 255 && own.get(xx, yy) >>> 8 !== line;
  // 네 이웃이 모두 불투명(몸이나 외곽선)이어야 — 아니면 이 칸이 바깥 외곽선 노릇을 해서 덮으면 실루엣이 한 칸 는다
  const any = (xx: number, yy: number) => (own.get(xx, yy) & 255) === 255;
  if (!any(x - 1, y) || !any(x + 1, y) || !any(x, y - 1) || !any(x, y + 1)) return false;
  return (op(x - 1, y) && op(x + 1, y)) || (op(x, y - 1) && op(x, y + 1));
}
/** 꾸미기가 덮지 않은 받침을 지운다 */
function nbBackingClear(g: Grid, cells: readonly number[]): void {
  const v = Grid.rgba(NB_BACKING, 255);
  for (const k of cells) if (g.px[k] === v) g.px[k] = 0;
}

/** 무지개 외곽선 색 (대각선 띠) */
const RAINBOW: readonly Color[] = [0xff6a7a, 0xffaa4a, 0xffe85a, 0x7ae88a, 0x5ac8ff, 0xb48aff];

/** 등급 외곽선: 지금 그림의 바깥 테두리에 한 줄 (희귀 금, 전설 무지개) */
function tierRim(g: Grid, rainbow: boolean): void {
  const add: number[] = [];
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (g.filled(x, y)) continue;
      if (g.filled(x - 1, y) || g.filled(x + 1, y) || g.filled(x, y - 1) || g.filled(x, y + 1)) add.push(x, y);
    }
  for (let i = 0; i < add.length; i += 2) {
    const x = add[i];
    const y = add[i + 1];
    if (rainbow) g.set(x, y, RAINBOW[Math.floor((x + y) / 2) % RAINBOW.length], 215);
    else g.set(x, y, (x + y) % 4 === 0 ? 0xfff2b0 : 0xe8b440, 200);
  }
}

/** 외곽선 다음에 그리는 가는 선 (외곽선에 묻히지 않게): 고양이 탈의 밖으로 뻗은 수염 */
function drawBodyAfterOutline(g: Grid, body: AvatarBody, view: View, pose: Pose, m: M, handHeld = false): void {
  if (body === "collector") return handHeld ? undefined : collectorGlow(g, view, pose, m);
  if (body !== "catmask" || pose.lie || view === "up") return;
  const { cx } = m;
  const hy = Math.round(m.hy);
  const w = 0xf4efe6;
  if (view === "down") {
    for (const [d, x0] of [[-1, cx - 6], [1, cx + 5]] as const) {
      g.set(x0, hy + 1, w, 230);
      g.set(x0 + d, hy + 1, w, 230);
      g.set(x0 + d * 2, hy, w, 200);
      g.set(x0, hy + 3, w, 230);
      g.set(x0 + d, hy + 3, w, 200);
      g.set(x0 + d * 2, hy + 4, w, 170);
    }
  } else {
    g.set(cx + 5, hy + 1, w, 230);
    g.set(cx + 6, hy + 1, w, 230);
    g.set(cx + 7, hy, w, 200);
    g.set(cx + 5, hy + 3, w, 230);
    g.set(cx + 6, hy + 3, w, 200);
  }
}

/** 11/15 수집가 유령: 등불 불꽃 · 표본병 반짝 (외곽선 뒤에도 밝게) */
function collectorGlow(g: Grid, view: View, pose: Pose, m: M): void {
  if (pose.lie || pose.sink || pose.arms === "up" || pose.arms === "rope" || view === "up") return;
  g.set(m.hx, m.hY + 1, 0xfff6c8);
  g.set(m.hx, m.hY, 0xffe08a);
}

// ── 25번 프리미엄·운영자 외형 덧그림 ──
// phase "torso" = 망토(몸통) 위·팔과 머리 전 (셔츠·넥타이·담비털·띠), "front" = 얼굴 다음·꾸미기 전 (상자·머그잔·튜브·갓·왕관·우산·수염)
// 머리 위에 늘 쓰는 것(우산·왕관·갓)은 머리 꾸미기를 쓰면(headWorn) 벗는다.

/** handHeld = 11/22 손 꾸미기를 들었다 (고양이 탈 서류 가방·수집가 채집 등불을 내려놓는다 — 손 꾸미기가 그 자리를 크게 덮어서) */
function drawBodyExtra(g: Grid, body: AvatarBody, phase: "torso" | "front", view: View, pose: Pose, m: M, pal: Pal, headWorn: boolean, handHeld = false): void {
  const { cx, hy, neck, top } = m;
  const side = view === "side";
  const up = view === "up";
  const sitDrop = pose.sit === 1 ? 3 : pose.sit === 2 ? 2 : 0;
  const cloakBot = pose.sit === 1 ? 26 : 24 + (pose.sit === 2 ? 1 : 0);
  const accent = (c: Color) => pal.accent ?? c;
  const accentLo = (c: Color) => (pal.accent === null ? c : pal.accentLo);
  const shirt = 0xf2efe6;
  if (phase === "torso") {
    switch (body) {
      case "suit": {
        // 각진 양복: 두건 망토(아래로 퍼지는 사다리꼴) 대신 어깨가 반듯한 직사각형 → 실루엣부터 다르다
        if (!pose.lie) {
          const half = side ? 4 : 5;
          for (let y = neck; y <= cloakBot; y++)
            for (let x = 0; x < AV_W; x++) {
              const inside = x >= cx - half && x < cx + half;
              if (inside) g.set(x, y, y === cloakBot || x >= cx + half - 2 ? pal.cloakLo : pal.cloak);
              else if (y < 25 && (g.get(x, y) === Grid.rgba(pal.cloak) || g.get(x, y) === Grid.rgba(pal.cloakLo))) g.set(x, y, 0, 0);
            }
          // 소매 끝 흰 셔츠 단
          if (!side) {
            g.set(cx - half, cloakBot - 1, shirt);
            g.set(cx + half - 1, cloakBot - 1, shirt);
          } else g.set(cx + half - 1, cloakBot - 1, shirt);
        }
        // 흰 셔츠 V + 넥타이 (포인트, 원래 빨강) + 옷깃 그늘
        const tie = accent(0xb8323c);
        const tieLo = accentLo(0x8a2430);
        if (view === "down") {
          g.hline(cx - 3, cx + 2, neck, shirt);
          g.hline(cx - 2, cx + 1, neck + 1, shirt);
          g.set(cx - 3, neck + 1, pal.cloakLo);
          g.set(cx + 2, neck + 1, pal.cloakLo);
          g.set(cx - 2, neck + 2, pal.cloakLo);
          g.set(cx + 1, neck + 2, pal.cloakLo);
          g.rect(cx - 1, neck, 2, 3, tie);
          g.set(cx, neck + 1, tieLo);
          g.set(cx - 1, neck + 3, tie);
          g.set(cx, cloakBot - 1, shirt);
        } else if (side) {
          g.vline(cx + 2, neck, neck + 1, shirt);
          g.vline(cx + 3, neck, neck + 3, tie);
          g.set(cx + 3, neck + 1, tieLo);
          g.vline(cx + 1, neck + 1, neck + 3, pal.cloakLo);
        } else {
          g.hline(cx - 2, cx + 1, neck, shirt);
          g.vline(cx, neck + 2, cloakBot - 1, pal.cloakLo);
        }
        return;
      }
      case "catmask": {
        // 셔츠 V + 사원증 목줄(포인트, 원래 파랑) + 사원증
        const cord = accent(0x3a8ae8);
        if (view === "down") {
          g.hline(cx - 2, cx + 1, neck, shirt);
          g.hline(cx - 1, cx, neck + 1, shirt);
          g.set(cx - 3, neck, cord);
          g.set(cx + 2, neck, cord);
          g.set(cx - 3, neck + 1, cord);
          g.set(cx + 2, neck + 1, cord);
          g.rect(cx - 2, neck + 2, 4, 2, 0xf6f6f2);
          g.hline(cx - 2, cx + 1, neck + 2, cord);
          g.set(cx - 2, neck + 3, 0x8a7a6a);
        } else if (side) {
          g.vline(cx + 2, neck, neck + 1, shirt);
          g.set(cx + 1, neck, cord);
          g.set(cx + 2, neck + 2, cord);
          g.rect(cx + 2, neck + 3, 2, 2, 0xf6f6f2);
        } else {
          g.hline(cx - 3, cx + 2, neck, cord);
        }
        return;
      }
      case "umbrella": {
        // 노란 비옷 (몸 부위 색): 가운데 여밈·단추 + 장화 (포인트 색 = 우산과 같은 색)
        const boot = accentLo(0xa8303a);
        const feet = [Grid.rgba(pal.feet), Grid.rgba(darken(pal.feet, 0.2))];
        for (let y = 24; y < AV_H; y++) for (let x = 0; x < AV_W; x++) if (feet.includes(g.get(x, y))) g.set(x, y, boot);
        if (view === "down") {
          g.vline(cx - 1, neck + 1, cloakBot - 1, pal.cloakLo);
          g.set(cx, neck + 2, 0xf4efe6);
          g.set(cx, neck + 4, 0xf4efe6);
        } else if (side) {
          g.hline(cx - 1, cx + 1, neck + 3, pal.cloakLo);
        }
        return;
      }
      case "king": {
        // 망토가 아래로 넓게 퍼져 바닥에 끌린다 (옆모습은 뒤로 긴 자락) → 두건 유령과 실루엣부터 다르다
        if (!pose.lie) {
          const top = 18 + sitDrop;
          for (let y = top + 1; y <= cloakBot; y++) {
            let l = AV_W;
            let r = -1;
            for (let x = 0; x < AV_W; x++)
              if (g.filled(x, y)) {
                l = Math.min(l, x);
                r = Math.max(r, x);
              }
            if (r < 0) continue;
            const e = Math.min(2, Math.floor((y - top) / 2));
            const back = side ? e + Math.min(2, Math.floor((y - top) / 3)) : e;
            for (let i = 1; i <= back; i++) g.set(l - i, y, i === back ? pal.cloakLo : pal.cloak);
            for (let i = 1; i <= (side ? Math.min(1, e) : e); i++) g.set(r + i, y, pal.cloakLo);
          }
        }
        // 담비털 옷깃·밑단 (흰 바탕에 까만 점) + 금 걸쇠
        const ermine = (y: number) => {
          for (let x = 0; x < AV_W; x++) if (g.filled(x, y)) g.set(x, y, (x + y) % 3 === 0 ? 0x1e1c22 : 0xf4f0e6);
        };
        ermine(cloakBot);
        if (view === "down") g.rect(cx - 1, neck + 1, 2, 1, 0xf2c43a);
        else if (side) g.set(cx + 2, neck + 1, 0xf2c43a);
        return;
      }
      case "collector": {
        // 11/15 수집가 유령: 탐험 외투(몸 부위 색) + 초록 목수건 + 가슴을 가로지르는 가방 끈(포인트, 원래 적갈색) + 단추
        const strap = accent(0xb8582e);
        const strapLo = accentLo(0x8a3e1e);
        const kerchief = 0x3a9a72;
        if (view === "down") {
          g.hline(cx - 2, cx + 1, neck, kerchief);
          g.set(cx - 1, neck + 1, kerchief);
          g.set(cx, neck + 1, 0x2a7a58);
          // 오른 어깨에서 왼쪽 허리 가방으로 (오른손엔 등불)
          line(g, m.shR - 1, neck, cx - 4, cloakBot - 2, strap);
          line(g, m.shR - 1, neck + 1, cx - 4, cloakBot - 1, strapLo);
          g.set(cx, neck + 2, 0xe0b040);
        } else if (side) {
          g.vline(cx + 2, neck, neck + 1, kerchief);
          g.vline(cx, neck, cloakBot - 2, strap);
          g.set(cx + 2, neck + 3, 0xe0b040);
        } else {
          g.hline(cx - 3, cx + 2, neck, kerchief);
          line(g, m.shL + 1, neck, cx + 3, cloakBot - 2, strap);
        }
        return;
      }
      case "reaper": {
        // 흰 동정(V 옷깃) + 붉은 띠
        const sash = 0x9a2a2a;
        const sy = m.shY + 3;
        for (let x = 0; x < AV_W; x++) if (g.filled(x, sy)) g.set(x, sy, sash);
        if (view === "down") {
          g.set(cx - 2, neck, shirt);
          g.set(cx + 1, neck, shirt);
          g.set(cx - 1, neck + 1, shirt);
          g.set(cx, neck + 1, shirt);
          g.set(cx + 1, sy + 1, sash);
          g.set(cx + 1, sy + 2, sash);
        } else if (side) {
          g.vline(cx + 2, neck, neck + 1, shirt);
          g.set(cx - 2, sy + 1, sash);
        }
        return;
      }
    }
    return;
  }
  switch (body) {
    case "box": {
      // 택배 상자: 몸 부위 색(원래 골판지), 위 날개는 바깥으로 벌어지고, 포인트 = 테이프
      const y0 = 18 + sitDrop;
      const x0 = side ? cx - 5 : cx - 6;
      const x1 = side ? cx + 4 : cx + 5;
      for (let y = y0; y <= cloakBot; y++)
        for (let x = x0; x <= x1; x++) g.set(x, y, y === y0 ? pal.bodyHi : x >= x1 - 1 || y === cloakBot ? pal.bodyLo : pal.bodyMid);
      const flap = pal.bodyHi;
      const out = pose.lie ? 0 : 1;
      g.set(x0 - out, y0 - 1, flap);
      g.set(x0 - 2 * out, y0 - 2, flap);
      g.set(x0, y0 - 1, flap);
      g.set(x1 + out, y0 - 1, pal.bodyMid);
      g.set(x1 + 2 * out, y0 - 2, pal.bodyMid);
      g.set(x1, y0 - 1, pal.bodyMid);
      const tape = accent(0xe6d6a6);
      const tx = side ? cx - 1 : cx - 1;
      g.rect(tx, y0, 2, cloakBot - y0 + 1, tape);
      if (view === "down") {
        // 송장 + 이쪽이 위 화살표
        g.rect(cx + 2, y0 + 2, 3, 2, 0xf6f4ec);
        g.hline(cx + 2, cx + 4, y0 + 3, 0x9a9488);
        g.vline(cx - 4, y0 + 2, y0 + 4, 0x6a4a2a);
        g.set(cx - 5, y0 + 3, 0x6a4a2a);
        g.set(cx - 3, y0 + 3, 0x6a4a2a);
      } else if (up) g.hline(x0 + 1, x1 - 1, y0 + 3, 0x8a6a3a);
      return;
    }
    case "cup": {
      // 머그잔: 몸 부위 색(원래 흰 사기), 포인트 = 컵 띠, 손잡이는 앞모습 오른쪽·옆모습 뒤쪽
      const y0 = Math.round(hy) + 1;
      const y1 = Math.min(26, y0 + 6);
      for (let y = y0; y <= y1; y++) {
        const h = y >= y1 - 1 ? 6 : 7;
        for (let x = cx - h; x < cx + h; x++) g.set(x, y, y === y0 ? pal.bodyHi : x === cx - h ? pal.bodyHi : x >= cx + h - 2 || y === y1 ? pal.bodyLo : pal.bodyMid);
      }
      const band = accent(0x8a5a3a);
      for (let x = cx - 7; x < cx + 7; x++) {
        g.set(x, y0 + 2, band);
        g.set(x, y0 + 3, x >= cx + 5 ? accentLo(0x6a4028) : band);
      }
      if (view === "down") g.rect(cx - 1, y0 + 2, 2, 2, 0xf6efe0);
      if (pose.lie) return;
      const hx = view === "down" ? cx + 7 : cx - 9;
      g.vline(hx + (view === "down" ? 1 : 0), y0 + 1, y0 + 4, pal.bodyMid);
      g.set(view === "down" ? hx : hx + 1, y0 + 1, pal.bodyMid);
      g.set(view === "down" ? hx : hx + 1, y0 + 4, pal.bodyMid);
      return;
    }
    case "tube": {
      // 오리 튜브: 포인트 색(원래 노랑) 고리 + 앞쪽 오리 머리
      const c = accent(0xf6d23a);
      const lo = accentLo(0xd4a020);
      const hi = pal.accent === null ? 0xfff09a : lighten(pal.accent, 0.3);
      // 해먹에 누울 때는 튜브를 잠깐 벗어 둔다
      if (pose.lie) return;
      const y0 = Math.round(hy) + 1;
      g.hline(cx - 7, cx + 6, y0, hi);
      g.hline(cx - 8, cx + 7, y0 + 1, c);
      g.hline(cx - 7, cx + 6, y0 + 2, lo);
      if (up) return;
      const dx = side ? cx + 7 : cx + 5;
      g.ellipse(dx, y0 - 2, 1.8, 1.8, c);
      g.set(dx - 1, y0 - 3, hi);
      g.set(dx + 2, y0 - 2, 0xf08a2a);
      g.set(dx + 2, y0 - 1, 0xd8701a);
      g.set(dx, y0 - 3, 0x1e1a14);
      return;
    }
    case "catmask": {
      // 고양이 탈: 볼터치 + (옆·뒤) 탈 끈 (수염은 외곽선 다음에 밖으로 뻗게 — drawBodyAfterOutline)
      const blush = 0xf08a98;
      if (view === "down") {
        g.set(cx - 4, hy + 2, blush);
        g.set(cx + 3, hy + 2, blush);
      } else if (side) {
        g.set(cx + 2, hy + 2, blush);
        g.hline(cx - 4, cx - 2, hy, 0x5a4a3a);
      } else {
        g.hline(cx - 4, cx + 3, hy, 0x5a4a3a);
        g.rect(cx - 1, hy - 1, 2, 2, 0x5a4a3a);
      }
      // 서류 가방 (손에 들고 다닌다 — 매달리기·그네·해먹·물에서는 내려놓는다)
      if (pose.lie || pose.sink || pose.arms === "up" || pose.arms === "rope" || handHeld) return;
      const hy0 = Math.round(hy);
      const bx = view === "down" ? cx + 4 : up ? cx - 9 : cx - 2;
      const by = hy0 + 5;
      g.rect(bx, by, 5, 4, 0x5a3a24);
      g.hline(bx, bx + 4, by, 0x7a5232);
      g.vline(bx + 4, by + 1, by + 3, 0x40281a);
      g.set(bx + 2, by + 1, 0xd8b058);
      g.set(bx + 1, by - 1, 0x40281a);
      g.set(bx + 3, by - 1, 0x40281a);
      g.set(bx + 2, by - 1, pal.hand);
      return;
    }
    case "collector": {
      // 11/15 수집가 유령: 허리의 표본 가방(유리 표본병이 삐죽) + 손에 든 채집 등불 (불꽃은 외곽선 다음 collectorGlow)
      if (pose.lie) break;
      const strap = accent(0xb8582e);
      // 왼쪽 허리 (뒷모습은 보는 쪽 오른편, 옆모습은 등 뒤)
      const bx = view === "down" ? cx - 9 : side ? cx - 8 : cx + 4;
      const by = cloakBot - 4;
      g.rect(bx, by, 5, 4, 0x5e3620);
      g.hline(bx, bx + 4, by, 0x9a6a3a);
      g.hline(bx, bx + 4, by + 1, 0x8a5a30);
      g.vline(bx + 4, by + 1, by + 3, 0x40220f);
      g.set(bx + 2, by + 1, 0xf0c048);
      g.set(bx + 2, by + 2, 0x7a4a28);
      g.set(bx + (view === "up" ? 0 : 4), by - 1, strap);
      // 표본병 (뚜껑 + 유리 + 안의 잎)
      g.set(bx + 1, by - 2, 0xc89a5a);
      g.set(bx + 1, by - 1, 0xbfe8f0);
      g.set(bx + 2, by - 1, 0x6ac06a);
      if (pose.sink || pose.arms === "up" || pose.arms === "rope" || up || handHeld) break;
      // 채집 등불: 고리 + 놋쇠 틀 + 따뜻한 유리
      const lx = m.hx;
      const ly = m.hY;
      g.set(lx, ly - 2, 0x2a2018);
      g.hline(lx - 1, lx + 1, ly - 1, 0x4a3418);
      g.rect(lx - 1, ly, 3, 3, 0xffe9a0);
      g.set(lx - 1, ly, 0x6a4a1e);
      g.set(lx + 1, ly, 0x6a4a1e);
      g.set(lx - 1, ly + 2, 0xf0b84a);
      g.set(lx + 1, ly + 2, 0xf0b84a);
      g.hline(lx - 1, lx + 1, ly + 3, 0x4a3418);
      break;
    }
    case "umbrella": {
      // 우산: 매달리기·그네·해먹에서는 내려놓는다
      if (pose.lie || pose.arms === "up" || pose.arms === "rope") return;
      // 손 흔들기·환호는 손이 우산 밑에 묻히지 않게 잠깐 접어 옆에 낀다
      const act = pose.arms === "wave0" || pose.arms === "wave1" || pose.arms === "cheer0" || pose.arms === "cheer1";
      const red = accent(0xd8434f);
      const redLo = accentLo(0xa8303a);
      const redHi = pal.accent === null ? 0xf0808a : lighten(pal.accent, 0.3);
      const white = 0xf4efe6;
      const whiteLo = 0xcfc8bb;
      const stick = 0x3a3a48;
      const hy0 = Math.round(hy);
      if (headWorn || act) {
        // 머리 꾸미기를 쓰면(또는 손을 흔드는 동안) 우산을 접어 지팡이처럼 옆에 든다
        const sx = up ? cx - 7 : side ? cx + 5 : cx + 6;
        const d = up ? 1 : -1;
        g.set(sx, hy0 - 3, stick);
        g.set(sx + d, hy0 - 3, stick);
        g.set(sx + d, hy0 - 2, stick);
        g.vline(sx, hy0 - 2, hy0, stick);
        g.rect(sx - 1, hy0 + 1, 2, 7, red);
        g.vline(sx, hy0 + 2, hy0 + 7, redLo);
        g.vline(sx, hy0 + 8, 25, stick);
        if (!up && !act) g.set(sx - 1, hy0, pal.hand);
        return;
      }
      // 머리 위로 활짝 편 큰 우산: 포인트 색(원래 빨강)과 흰 칸이 번갈아, 아래 가장자리는 살 끝마다 물결
      const ty = hy0 - 13;
      const ucx = side ? cx + 3 : cx;
      const halves = side ? [2, 4, 6, 7, 7] : [2, 5, 7, 9, 9];
      g.set(ucx - 1, ty, stick);
      g.set(ucx, ty, stick);
      halves.forEach((h, i) => {
        const y = ty + 1 + i;
        const edge = i === halves.length - 1;
        for (let x = ucx - h; x < ucx + h; x++) {
          const k = x - ucx + 12;
          if (edge && k % 3 === 1) continue;
          const seg = Math.floor(k / 3) % 2 === 0;
          const shade = edge || x >= ucx + h - 2;
          const hi = i <= 1 && x < ucx - 1;
          g.set(x, y, seg ? (shade ? redLo : hi ? redHi : red) : shade ? whiteLo : white);
        }
      });
      // 손잡이 대: 우산 밑에서 머리 위까지 (머리 뒤로 지나간다) + 앞·옆모습은 가슴 앞에서 손으로 잡은 J자 손잡이
      const sx = side ? cx + 5 : cx - 1;
      for (let y = ty + 6; y <= hy0 + 8; y++) {
        const inFront = side || (!up && y >= hy0 + 5);
        if (inFront || !g.filled(sx, y)) g.set(sx, y, stick);
      }
      if (up) return;
      const hy2 = hy0 + 8;
      g.set(sx + 1, hy2 + 1, stick);
      g.set(sx + 2, hy2, stick);
      g.rect(sx - (side ? 1 : 0), hy0 + 5, 2, 2, pal.hand);
      g.set(sx + (side ? 0 : 1), hy0 + 6, pal.handLo);
      return;
    }
  }
  if (headWorn) return;
  switch (body) {
    case "collector": {
      // 탐험 모자 (크림빛 둥근 헬멧 + 띠는 포인트 색 + 넓은 챙)
      const c = 0xeee2b8;
      const lo = 0xc4b282;
      const band = accent(0xb8582e);
      const sh = side ? -1 : 0;
      g.hline(cx - 2 + sh, cx + 1 + sh, top - 3, c);
      g.hline(cx - 4 + sh, cx + 3 + sh, top - 2, c);
      g.set(cx + 3 + sh, top - 2, lo);
      g.set(cx - 3 + sh, top - 3, 0xfff8e0);
      g.hline(cx - 4 + sh, cx + 3 + sh, top - 1, band);
      if (side) g.hline(cx - 6, cx + 5, top, lo);
      else g.hline(cx - 6, cx + 5, top, view === "down" ? lo : c);
      return;
    }
    case "king": {
      // 왕관: 포인트 색(원래 금색), 보석 셋
      const gold = accent(0xf2c43a);
      const lo = accentLo(0xb88a1a);
      const hi = pal.accent === null ? 0xfff0a0 : lighten(pal.accent, 0.35);
      // 옆모습은 뒤로 살짝 (손 흔들 때 손이 왕관에 묻히지 않게)
      const x0 = side ? cx - 5 : cx - 4;
      const w = side ? 6 : 8;
      g.rect(x0, top - 2, w, 2, gold);
      g.hline(x0, x0 + w - 1, top - 1, lo);
      const spikes = side ? [x0, x0 + 3, x0 + w - 1] : [x0, x0 + 3, x0 + 4, x0 + w - 1];
      for (const x of spikes) {
        g.set(x, top - 3, gold);
        g.set(x, top - 4, hi);
      }
      if (!up) {
        g.set(x0 + 1, top - 2, 0xe0405a);
        g.set(x0 + w - 2, top - 2, 0x4a8ae8);
        if (!side) g.set(x0 + 3, top - 2, 0x5ad07a);
      }
      return;
    }
    case "reaper": {
      // 갓: 검은 통 + 넓은 챙(성긴 말총 결) + 갓끈 구슬(포인트, 원래 호박색)
      const ink = 0x1c1b22;
      const ucx = side ? cx - 1 : cx;
      g.rect(ucx - 2, top - 3, 4, 4, ink);
      g.hline(ucx - 2, ucx + 1, top - 3, 0x2e2c38);
      g.set(ucx - 2, top - 2, 0x3a3846);
      for (let x = ucx - 5; x < ucx + 5; x++) g.set(x, top + 1, (x + 20) % 2 ? 0x24232c : 0x3a3846);
      const bead = accent(0xd09a3a);
      const beadLo = accentLo(0x9a6a22);
      const strings = side ? [cx + 3] : [cx - 5, cx + 4];
      for (const sx of strings) for (let y = top + 2; y <= hy + 2; y++) g.set(sx, y, (y + 20) % 2 ? bead : beadLo);
      return;
    }
  }
}

function drawArms(g: Grid, view: View, pose: Pose, m: M, pal: Pal, water: boolean): void {
  const arms = pose.arms ?? "none";
  if (arms === "none") return;
  const { cx, shY, shL, shR } = m;
  const c = pal.cloak;
  const hand = pal.hoodHi;
  const side = view === "side";
  if (water) {
    if (arms !== "paddle0" && arms !== "paddle1") return;
    // 수면에서 팔 젓기 (외곽선 없이 가늘게)
    const wl = 22;
    const a = arms === "paddle0";
    if (side) {
      line(g, cx + 2, wl, cx + 6, a ? wl - 2 : wl, c);
      g.set(cx + 6, a ? wl - 2 : wl, hand);
    } else {
      line(g, cx - 4, wl, cx - 8, a ? wl - 2 : wl, c);
      line(g, cx + 3, wl, cx + 7, a ? wl : wl - 2, c);
      g.set(cx - 8, a ? wl - 2 : wl, hand);
      g.set(cx + 7, a ? wl : wl - 2, hand);
    }
    return;
  }
  // 매달리기(up) 팔·손은 외곽선 뒤에 drawHand로 (actHands "up")
  if (arms === "rope") {
    // 줄을 잡은 손 (줄은 외곽선 뒤에 그린다)
    if (side) g.set(cx + 1, shY + 1, hand);
    else {
      g.set(shL - 1, shY + 1, hand);
      g.set(shR + 1, shY + 1, hand);
    }
  }
}

type Hand = { x: number; y: number; back?: boolean };

/**
 * 손 흔들기·환호 때 손 자리 (2×2 손의 왼쪽 위, 기울이기 전 좌표). 머리 옆·위로 몸 밖에 크게:
 *  wave0 머리 옆으로 쭉 뻗음 → wave1 머리 위로 올려 안쪽으로 (좌우 2~5px, 위아래 4px 흔들림)
 *  cheer0 두 팔을 비스듬히 → cheer1 두 팔을 머리 위로 곧게 (옆모습은 뒷손이 머리 뒤로 보인다)
 */
function actHands(view: View, arms: Arms | undefined, m: M): Hand[] {
  const { cx, rx, top } = m;
  const R = Math.round(cx + rx);
  const L = Math.round(cx - rx) - 2;
  const side = view === "side";
  switch (arms) {
    // 17번 매달리기: 두 손이 머리 위 가지를 잡는다 (옆모습은 뒷손이 앞손 뒤로 살짝)
    case "up":
      return side
        ? [
            { x: cx - 3, y: top - HANG_GRIP, back: true },
            { x: cx, y: top - HANG_GRIP },
          ]
        : [
            { x: L + 1, y: top - HANG_GRIP },
            { x: R, y: top - HANG_GRIP },
          ];
    case "wave0":
      return [{ x: R + 1, y: top }];
    case "wave1":
      return [{ x: side ? cx + 1 : R - 1, y: top - 4 }];
    case "cheer0":
      return side
        ? [
            { x: L + 1, y: top - 1, back: true },
            { x: R, y: top - 2 },
          ]
        : [
            { x: L, y: top - 1 },
            { x: R + 1, y: top - 1 },
          ];
    case "cheer1":
      return side
        ? [
            { x: cx - 4, y: top - 5, back: true },
            { x: cx + 2, y: top - 5 },
          ]
        : [
            { x: L + 1, y: top - 5 },
            { x: R, y: top - 5 },
          ];
    default:
      return [];
  }
}

/** 매달리기: 손(2×2 위쪽 줄)이 머리 윗면에서 이만큼 위 */
const HANG_GRIP = 4;

/** 매달리기 가지: 손 높이에 가로로 뻗은 나뭇가지 + 잔가지·잎 몇 장. 빈칸에만 칠해 몸·머리(귀) 뒤에 놓인다 */
function drawHangBranch(g: Grid, m: M, view: View): void {
  const bark = 0x6b4f32;
  const barkHi = 0x8a6a44;
  const leaf = 0x5f8f4a;
  const put = (x: number, y: number, c: Color) => {
    if (!g.filled(x, y)) g.set(x, y, c);
  };
  const y = Math.max(1, Math.round(m.top - HANG_GRIP));
  const x0 = view === "side" ? Math.round(m.cx) - 7 : 1;
  const x1 = view === "side" ? Math.round(m.cx) + 6 : AV_W - 2;
  for (let x = x0; x <= x1; x++) {
    put(x, y, barkHi);
    // 끝은 한 줄로 가늘게
    if (x > x0 && x < x1) put(x, y + 1, bark);
  }
  // 잔가지와 잎
  put(x1 - 1, y - 1, bark);
  put(x1, y - 2, leaf);
  put(x0 + 1, y - 1, leaf);
  put(x0 + 2, y + 2, leaf);
}

/** 기울이기: 발바닥(26줄)은 그대로, 위로 갈수록 tilt 쪽으로 밀린다 (8줄마다 1px) */
const shearDx = (tilt: number, y: number) => Math.round((tilt * Math.max(0, 26 - y)) / 8);

function shear(g: Grid, tilt: number): Grid {
  const out = new Grid(g.w, g.h);
  for (let y = 0; y < g.h; y++) {
    const dx = shearDx(tilt, y);
    for (let x = 0; x < g.w; x++) {
      const v = g.px[y * g.w + x];
      const nx = x + dx;
      if (v && nx >= 0 && nx < g.w) out.px[y * g.w + nx] = v;
    }
  }
  return out;
}

/**
 * 팔 + 2×2 밝은 손 (외곽선 뒤에 그린다). 팔은 몸 밖으로 나온 부분만 칠하고 따로 외곽선을 두른다.
 * 손 둘레는 몸 위에 겹쳐도 테두리가 보이게 외곽선 색으로 덮는다.
 */
function drawHand(g: Grid, h: Hand, tilt: number, m: M, view: View, pal: Pal): void {
  const x = Math.max(1, Math.min(AV_W - 3, h.x + shearDx(tilt, h.y)));
  const y = Math.max(1, h.y);
  // 팔: 어깨 → 손목. 비었거나 외곽선인 칸에만 (몸 안쪽은 몸이 가린다)
  const side = view === "side";
  const ax = (side ? (h.back ? m.cx - 2 : m.cx + 1) : h.x < m.cx ? m.shL : m.shR) + shearDx(tilt, m.shY);
  const armC = h.back ? pal.cloakLo : pal.cloak;
  const drawn: number[] = [];
  const wx = x + (h.x < m.cx ? 1 : 0);
  const wy = y + 1;
  {
    let x0 = Math.round(ax);
    let y0 = Math.round(m.shY);
    const dx = Math.abs(wx - x0);
    const dy = -Math.abs(wy - y0);
    const sx = x0 < wx ? 1 : -1;
    const sy = y0 < wy ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      const v = g.get(x0, y0);
      if (!(v & 255) || v >>> 8 === pal.line) {
        g.set(x0, y0, armC);
        drawn.push(x0, y0);
      }
      if (x0 === wx && y0 === wy) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  for (let i = 0; i < drawn.length; i += 2)
    for (const [ox, oy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      if (!g.filled(drawn[i] + ox, drawn[i + 1] + oy)) g.set(drawn[i] + ox, drawn[i + 1] + oy, pal.line);
  for (let j = -1; j <= 2; j++)
    for (let i = -1; i <= 2; i++) {
      const inside = i >= 0 && i <= 1 && j >= 0 && j <= 1;
      if (inside) continue;
      // 모서리는 둥글게 (대각선 칸은 비어 있을 때 칠하지 않는다)
      const corner = (i === -1 || i === 2) && (j === -1 || j === 2);
      if (corner && !g.filled(x + i, y + j)) continue;
      g.set(x + i, y + j, pal.line);
    }
  const c = h.back ? darken(pal.hand, 0.18) : pal.hand;
  const lo = h.back ? darken(pal.handLo, 0.18) : pal.handLo;
  g.set(x, y, c);
  g.set(x + 1, y, c);
  g.set(x, y + 1, lo);
  g.set(x + 1, y + 1, h.back ? lo : c);
}

function drawRopes(g: Grid, view: View, m: M, pose: Pose): void {
  const rope = 0x9a7a4c;
  const plank = 0x6b4f32;
  const handY = m.shY + 1;
  const seatY = 25;
  if (view === "side") {
    for (let y = 0; y < handY; y++) if (!g.filled(m.cx + 1, y) || y < m.crown - 1) g.set(m.cx + 1, y, rope);
    g.hline(m.cx - 4, m.cx + 4 + Math.max(0, pose.f1[0]), seatY, plank);
  } else {
    for (const x of [m.shL - 1, m.shR + 1]) for (let y = 0; y < handY; y++) if (!g.filled(x, y)) g.set(x, y, rope);
    g.hline(m.shL - 2, m.shR + 2, seatY, plank);
    g.set(m.shL - 2, seatY + 1, darken(plank, 0.3));
    g.set(m.shR + 2, seatY + 1, darken(plank, 0.3));
  }
}

function drawFace(g: Grid, body: BaseBody, view: View, m: M, pal: Pal): void {
  const { cx, hy } = m;
  if (view === "up") return;
  const side = view === "side";
  switch (body) {
    case "cat":
    case "bun": {
      // 밝은 주둥이 + 까만 눈 + 분홍 코
      if (side) {
        g.ellipse(cx + 3, hy + 2, 2, 1.6, pal.muzzle);
        g.set(cx + 2, hy, pal.face);
        if (body === "bun") g.set(cx + 2, hy - 1, pal.face);
        g.set(cx + 4, hy + 1, 0xe68a9a);
      } else {
        g.ellipse(cx, hy + 2, 3, 1.8, pal.muzzle);
        g.set(cx - 3, hy, pal.face);
        g.set(cx + 2, hy, pal.face);
        if (body === "bun") {
          g.set(cx - 3, hy - 1, pal.face);
          g.set(cx + 2, hy - 1, pal.face);
          g.set(cx - 4, hy + 2, 0xf0a0ae);
          g.set(cx + 3, hy + 2, 0xf0a0ae);
          g.set(cx - 1, hy + 1, 0xe68a9a);
        } else {
          g.set(cx - 1, hy + 1, 0xe68a9a);
          g.set(cx, hy + 1, 0xe68a9a);
        }
      }
      break;
    }
    case "sheet": {
      // 뚫린 눈 구멍 두 개 + 작은 입
      if (side) {
        g.rect(cx + 3, hy - 1, 1, 2, pal.face);
        g.set(cx + 4, hy + 3, pal.face);
      } else {
        g.rect(cx - 3, hy - 1, 1, 2, pal.face);
        g.rect(cx + 2, hy - 1, 1, 2, pal.face);
        g.rect(cx - 1, hy + 2, 2, 1, pal.face);
      }
      break;
    }
    case "round": {
      const fy = hy - 1.5;
      if (side) {
        g.ellipse(cx + 3.5, fy, 2.2, 2.3, pal.face);
        g.set(cx + 4, fy - 0.5, pal.eye);
      } else {
        g.ellipse(cx, fy, 3.2, 2.4, pal.face);
        g.set(cx - 2, fy - 0.5, pal.eye);
        g.set(cx + 1, fy - 0.5, pal.eye);
      }
      break;
    }
    case "tall": {
      if (side) {
        g.ellipse(cx + 2, hy + 1, 1.8, 2.3, pal.face);
        g.set(cx + 2, hy, pal.eye);
      } else {
        g.ellipse(cx, hy + 1, 2.6, 2.6, pal.face);
        g.set(cx - 2, hy, pal.eye);
        g.set(cx + 1, hy, pal.eye);
      }
      break;
    }
    default: {
      if (side) {
        g.ellipse(cx + 2.6, hy + 1.5, 2.2, 2.3, pal.face);
        g.set(cx + 3, hy + 1, pal.eye);
      } else {
        g.ellipse(cx, hy + 1.5, 3.2, 2.4, pal.face);
        g.set(cx - 2, hy + 1, pal.eye);
        g.set(cx + 1, hy + 1, pal.eye);
      }
    }
  }
}

function drawCatEars(g: Grid, view: View, m: M, pal: Pal): void {
  const { cx, hy } = m;
  const inner = view === "up" ? pal.hoodLo : (pal.accent ?? 0xe6a3b0);
  const ear = (x0: number, d: 1 | -1) => {
    g.set(x0, hy - 7, pal.hood);
    g.set(x0, hy - 6, pal.hood);
    g.set(x0 + d, hy - 6, pal.hood);
    g.set(x0, hy - 5, pal.hood);
    g.set(x0 + d, hy - 5, inner);
    g.set(x0 + 2 * d, hy - 5, pal.hood);
  };
  if (view === "side") {
    ear(cx - 1, 1);
    g.set(cx - 3, hy - 6, pal.hoodLo);
    g.set(cx - 3, hy - 5, pal.hoodLo);
  } else {
    ear(cx - 4, 1);
    ear(cx + 3, -1);
  }
}

function drawBunEars(g: Grid, view: View, m: M, pal: Pal): void {
  const { cx, hy } = m;
  const inner = view === "up" ? pal.hoodLo : (pal.accent ?? 0xeaa6b4);
  if (view === "side") {
    g.rect(cx - 4, hy - 9, 2, 5, pal.hoodLo);
    g.rect(cx - 2, hy - 11, 2, 7, pal.hood);
    g.vline(cx - 1, hy - 10, hy - 6, inner);
    return;
  }
  // 왼쪽 귀는 곧게, 오른쪽 귀는 끝이 살짝 접힌다
  g.rect(cx - 4, hy - 11, 2, 7, pal.hood);
  g.vline(cx - 3, hy - 10, hy - 6, inner);
  g.rect(cx + 2, hy - 9, 2, 5, pal.hood);
  g.vline(cx + 2, hy - 8, hy - 6, inner);
  g.rect(cx + 3, hy - 11, 2, 2, pal.hoodLo);
}

function drawHalo(g: Grid, m: M, view: View): void {
  const y0 = Math.max(1, m.crown - 4);
  const cx = m.cx + (view === "side" ? -1 : 0);
  const gold = 0xffe27a;
  const hi = 0xfffbe0;
  g.hline(cx - 3, cx + 2, y0, hi);
  g.set(cx - 4, y0 + 1, gold);
  g.set(cx + 3, y0 + 1, gold);
  g.hline(cx - 3, cx + 2, y0 + 2, gold);
}

/** 머리·손 꾸미기 (외곽선 전에 그려 같이 테두리를 두른다) */
/**
 * 11/22 손 꾸미기: 빈 레이어에 그려 몸 위에 얹는다 (heldGear.ts). 뒷모습은 앞모습을 그려 좌우로 뒤집어 반대편 손 자리에 몸 뒤로 깐다.
 * 그림이 heldGear에 없는 것(골목 수레 얼죽아 컵·붕어빵 봉투)은 계절 그림 함수(bungeoGear)를 레이어에 그대로 부른다.
 * 돌려주는 값 = 불빛 점을 찍을 그림 자리 (뒷모습·원래 그림이면 null)
 */
function drawHeld(g: Grid, id: string, view: View, pose: Pose, m: M, pal: Pal, fb: BaseBody, body: AvatarBody, season: boolean): { x: number; y: number; art: NonNullable<ReturnType<typeof heldSprite>>["art"] } | null {
  const layer = new Grid(AV_W, AV_H);
  const v = view === "up" ? "down" : view;
  const s = heldSprite(id, view, pose.hem);
  let at: { x: number; y: number } | null = null;
  if (s) {
    // 눈(과 그 둘레 한 칸)은 가리지 않는다
    const e = eyes(fb, v, m);
    const guard: [number, number][] = [];
    if (view !== "up") for (const ex of e.xs) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 2; dy++) guard.push([ex + dx, e.y + dy]);
    at = heldOrigin(s.rows, s.grip, m.hx, m.hY, guard, !!s.art.float);
    paintHeld(layer, s.rows, s.art, at.x, at.y);
  } else if (season) ssArt.drawSsHand(layer, v, [id], m, fb, body);
  if (view === "up") {
    stampHeld(g, layer.mirrored(), pal.line, "behind");
    return null;
  }
  stampHeld(g, layer, pal.line, "front");
  return s && at ? { ...at, art: s.art } : null;
}

/** 외곽선 뒤에 찍는 빛 점 (반투명이면 밑 색과 섞는다, 칸 둘레 한 칸은 비운다) */
function glowDot(g: Grid, x: number, y: number, c: Color, a: number): void {
  if (x < 1 || x > AV_W - 2 || y < 3 || y > AV_H - 2) return;
  const d = g.get(x, y);
  if (a >= 255 || (d & 255) === 0) return g.set(x, y, c, a);
  g.set(x, y, mix(d >>> 8, c, a / 255), d & 255);
}

function drawGear(g: Grid, view: View, gear: Gear, m: M, pal: Pal, body: BaseBody): void {
  const { cx } = m;
  // 동글이는 얼굴이 머리 위쪽까지 올라와 있어 모자를 조금 더 얹는다
  const top = body === "round" ? m.top - 1 : m.top;
  if (gear.hat === "hat_straw") {
    const straw = 0xe2c27a;
    const shade = 0xb8964f;
    g.hline(cx - 6, cx + 5, top + 2, straw);
    g.hline(cx - 5, cx + 4, top + 3, shade);
    g.rect(cx - 3, top - 1, 6, 3, straw);
    g.hline(cx - 3, cx + 2, top + 1, 0x8c4a32);
    g.set(cx - 2, top - 1, 0xf0d898);
  } else if (gear.hat === "hat_cat") {
    const inner = 0xe6a3b0;
    const ear = (x: number, mirror: boolean) => {
      const d = mirror ? -1 : 1;
      g.set(x, top - 2, pal.hood);
      g.set(x, top - 1, pal.hood);
      g.set(x + d, top - 1, pal.hood);
      g.set(x, top, pal.hood);
      g.set(x + d, top, view === "up" ? pal.hood : inner);
      g.set(x + 2 * d, top, pal.hood);
    };
    if (view === "side") {
      ear(cx - 2, false);
      g.set(cx + 1, top - 1, pal.hoodLo);
      g.set(cx + 1, top, pal.hoodLo);
    } else {
      ear(cx - 4, false);
      ear(cx + 3, true);
    }
  } else if (gear.hat === "hat_flower") {
    // 꽃 머리핀: 3×3 꽃잎 + 노란 꽃술 + 잎 (멀리서도 보이게 밝은 분홍)
    const fx = view === "side" ? cx - 3 : cx + 3;
    const fy = top;
    const petal = 0xff9fc0;
    const petalHi = 0xffd6e4;
    g.rect(fx - 1, fy - 1, 3, 3, petal);
    g.set(fx - 2, fy, petal);
    g.set(fx + 2, fy, petal);
    g.set(fx, fy - 2, petal);
    g.set(fx, fy + 2, petal);
    g.set(fx - 1, fy - 1, petalHi);
    g.set(fx, fy, 0xffe066);
    g.set(fx + (view === "side" ? 2 : -2), fy + 2, 0x7fbf5a);
  }
}

const handCache = new Map<string, { dx: number; up: number }>();
const faceCache = new Map<string, { dx: number; up: number; top: number }>();

/**
 * 11/18 눈싸움: 얼굴 가운데(눈 줄) 자리와 머리 윗면 높이 — 발바닥 원점에서 옆으로 dx, 위로 up·top (px). 눈 묻은 얼굴을 여기에 붙인다.
 * 옆모습은 얼굴이 앞쪽(보는 방향)으로 치우쳐 있다
 */
export function faceAnchor(body: string, dir: "down" | "left" | "right" | "up"): { dx: number; up: number; top: number } {
  const b = bodyOf(body);
  const key = `${b}|${dir}`;
  const hit = faceCache.get(key);
  if (hit) return hit;
  const view: View = dir === "left" || dir === "right" ? "side" : dir === "up" ? "up" : "down";
  const m = metrics(b, view, framesFor(view)[0]);
  const side = view === "side" ? 2.5 : 0;
  const dx = Math.round(m.cx - AV_W / 2 + side);
  const out = { dx: dir === "left" ? -dx : dx, up: AV_H - 1 - (m.hy + 1), top: AV_H - 1 - m.top };
  faceCache.set(key, out);
  return out;
}

/**
 * 손 자리: 발바닥 원점에서 옆으로 dx, 위로 up (px). 손에 드는 따로 그리는 꾸미기(우산·풍선, cosmeticFx)가 쓴다.
 * 뒷모습은 손이 몸에 가려 앞모습의 반대편에 둔다.
 */
export function handAnchor(body: string, dir: "down" | "left" | "right" | "up"): { dx: number; up: number } {
  const b = bodyOf(body);
  const key = `${b}|${dir}`;
  const hit = handCache.get(key);
  if (hit) return hit;
  const view: View = dir === "left" || dir === "right" ? "side" : "down";
  const m = metrics(b, view, framesFor(view)[0]);
  const dx = m.hx - AV_W / 2 + 0.5;
  const out = { dx: dir === "left" || dir === "up" ? -dx : dx, up: AV_H - 1 - m.hY };
  handCache.set(key, out);
  return out;
}

/** 프레임 하나의 픽셀 (테스트·머리 위 높이 계산용). col = 시트 열, view = 앞·옆·뒤 */
export function avatarFrameGrid(body: string, view: "down" | "side" | "up", col: number, color = "#9fb8d8", look: readonly string[] = []): Grid {
  const b = bodyOf(body);
  return drawFrame(b, view, framesFor(view)[col], palette(avatarColors(color), b), gearOf(look));
}

const artTopCache = new Map<string, number>();

/**
 * 발바닥(원점)에서 그림 맨 위까지 높이 (px): 귀·모자·후광 같은 머리 꾸미기까지 포함해 서 있는 프레임(앞·옆·뒤) 중 가장 높은 곳.
 * 이름표는 이 위에 놓는다 (머리 꾸미기 → 이름표 → 말풍선 순으로 쌓기). 몸·꾸미기 조합마다 한 번만 계산한다.
 */
export function avatarArtTop(body: string, look: readonly string[] = []): number {
  const b = bodyOf(body);
  const key = `${b}|${lookKey(look)}`;
  const hit = artTopCache.get(key);
  if (hit !== undefined) return hit;
  let top = BODY_METRICS[b].top;
  for (const view of ["down", "side", "up"] as const)
    for (let col = AV_ANIM.idle.col; col < AV_ANIM.idle.col + AV_ANIM.idle.frames; col++) {
      const g = avatarFrameGrid(b, view, col, "#9fb8d8", look);
      for (let y = 0; y < AV_H; y++) {
        let found = false;
        for (let x = 0; x < AV_W; x++)
          if ((g.get(x, y) & 255) >= 128) {
            found = true;
            break;
          }
        if (found) {
          top = Math.max(top, AV_H - 1 - y);
          break;
        }
      }
    }
  artTopCache.set(key, top);
  return top;
}

const VIEWS: readonly [number, View, boolean][] = [
  [0, "down", false],
  [1, "side", true], // left = 오른쪽 옆모습 반전
  [2, "side", false],
  [3, "up", false],
];

/** 색 + 꾸미기 + 몸 조합에 대한 전체 스프라이트 시트 (4행 × AV_COLS열) */
export function buildAvatarSheet(color: string, look: readonly string[] = [], body: string = "hood"): HTMLCanvasElement {
  return buildAvatarSheetGrid(color, look, body).toCanvas();
}

/** 12/1 시트 그리드 (캔버스 없이 — 요리 몸 색 버프가 픽셀을 다시 칠한다, 시험도 node에서 같은 것을 본다) */
export function buildAvatarSheetGrid(color: string, look: readonly string[] = [], body: string = "hood"): Grid {
  const b = bodyOf(body);
  const pal = palette(avatarColors(color), b);
  const gear = gearOf(look);
  const sheet = new Grid(AV_W * AV_COLS, AV_H * 4);
  for (const [row, view, flip] of VIEWS) {
    if (flip) continue;
    framesFor(view).forEach((pose, col) => {
      const f = drawFrame(b, view, pose, pal, gear);
      sheet.draw(f, col * AV_W, row * AV_H);
      // 왼쪽(1행)은 오른쪽 옆모습을 좌우 반전해서 그대로 쓴다
      if (view === "side") sheet.draw(f.mirrored(), col * AV_W, AV_H);
    });
  }
  return sheet;
}

const previewCache = new Map<string, string>();

/** 미리보기 크기 (정수 배율) */
export function avatarPreviewSize(scale = 3): { width: number; height: number } {
  const s = Math.max(1, Math.round(scale));
  return { width: AV_W * s, height: AV_H * s };
}

/**
 * UI 몸 고르기용 미리보기: 정면 서 있는 프레임의 PNG dataURL (브라우저 전용, 같은 인자면 캐시).
 *   import { avatarPreview, avatarPreviewSize } from "@/game/sprites/avatar";
 *   <img src={avatarPreview("cat", "#9fb8d8", 3)} {...avatarPreviewSize(3)} style={{ imageRendering: "pixelated" }} />
 */
export function avatarPreview(body: string, color: string, scale = 3): string {
  const s = Math.max(1, Math.round(scale));
  const b = bodyOf(body);
  const key = `${b}|${color}|${s}`;
  const hit = previewCache.get(key);
  if (hit) return hit;
  const f = drawFrame(b, "down", framesFor("down")[0], palette(avatarColors(color), b), gearOf([])).toCanvas();
  const c = document.createElement("canvas");
  c.width = AV_W * s;
  c.height = AV_H * s;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/png");
  previewCache.set(key, url);
  return url;
}

/** 24번 벤치 상태 소품 자리 (의자에 앉은 자세, 발바닥 원점에서 위로 px): 머리 가운데·머리 윗면·머리 반지름·무릎(두 손) 높이 */
export type SeatedAnchors = { headUp: number; headTop: number; headRx: number; lapUp: number };
const seatedCache = new Map<AvatarBody, SeatedAnchors>();

export function seatedAnchors(body: string): SeatedAnchors {
  const b = bodyOf(body);
  const hit = seatedCache.get(b);
  if (hit) return hit;
  const m = metrics(b, "down", framesFor("down")[AV_ANIM.sitChair.col]);
  const out = { headUp: AV_H - 1 - m.hy, headTop: AV_H - 1 - m.top, headRx: m.rx, lapUp: AV_H - 1 - Math.min(m.shY + 3, 24) };
  seatedCache.set(b, out);
  return out;
}
