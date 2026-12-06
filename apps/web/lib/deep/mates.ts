// 12/5 달물결 심해 2단계 「동료 물고기」 표·굴림·효과 (Phaser·저장소 없음 — 게임·창·서버·테스트가 같은 표를 쓴다).
// 기준: ~/Desktop/목요일작업/심해구현/기획서.md 「동료 물고기」 표 (처음 값 — 출시 뒤 2주 보고 다시 맞춘다).
//  - 꾸미기 아이템이다 (protocol items.ts 칸 "mate" · id mf_{종} / mf_{종}_c1..c3 = 비늘로 바꾸는 색). 새 칸은 없고 꾸미기 창 [펫] 칩 안 아래 줄에서 끼운다
//  - 펫과 따로 하나 (펫은 발밑, 물고기는 머리 옆). 효과는 끼운 한 마리 것만
//  - 같은 종이 또 나오면 비늘 1개 (캐릭터 dp.fs), 비늘 10개로 색 하나를 영구로 연다 (지급·색 바꾸기 서버: lib/deep/mateService)

export const MATE_SPECIES = ["sardine", "jelly", "angler", "seahorse", "turtle"] as const;
export type MateSpecies = (typeof MATE_SPECIES)[number];
export const isMateSpecies = (v: unknown): v is MateSpecies => typeof v === "string" && (MATE_SPECIES as readonly string[]).includes(v);

/** 색 수 (0 = 기본, 1..3 = 비늘로 여는 색) */
export const MATE_COLORS = 4;
/** 비늘 10개로 색 하나 */
export const MATE_SCALE_COLOR_COST = 10;
/** 비늘 최대 (DeepState.fs 상한과 같다) */
export const MATE_SCALE_MAX = 9_999;

/** 물고기가 나오는 판 (행선지) */
export type MateZone = "maze" | "dive" | "boss";

export type MateFishDef = {
  id: MateSpecies;
  no: number;
  name: string;
  /** 도감 한 줄 (시안 fish_cards) */
  line: string;
  zone: MateZone;
  /** 나오는 곳 글 */
  where: string;
  /** 판당 확률 (0.03 = 3%) */
  p: number;
  /** 효과 글 (초록 굵게) */
  eff: string;
  /** 색 이름 (0 = 기본) */
  colors: readonly [string, string, string, string];
  /** 색 1..3 = 기본 그림의 색상을 돌릴 각도 (도). 회색·흰색·검정은 그대로 */
  hues: readonly [number, number, number];
};

export const MATE_FISH: Readonly<Record<MateSpecies, MateFishDef>> = {
  sardine: {
    id: "sardine",
    no: 1,
    name: "결재 서류 정어리",
    line: "결재 올리러 가다 바다로 흘러온 서류예요.",
    zone: "maze",
    where: "산호 미로",
    p: 0.03,
    eff: "떨어진 보상 줍는 범위 +20%",
    colors: ["기본", "산호빛", "금빛", "보랏빛"],
    hues: [140, 195, 65],
  },
  jelly: {
    id: "jelly",
    no: 2,
    name: "형광펜 해파리",
    line: "중요한 데만 칠하다 온몸이 형광이 됐어요.",
    zone: "maze",
    where: "산호 미로",
    p: 0.02,
    eff: "밤에 내 주변이 은은하게 밝아짐",
    colors: ["기본", "분홍 형광", "하늘 형광", "보라 형광"],
    hues: [270, 120, 200],
  },
  angler: {
    id: "angler",
    no: 3,
    name: "야근 초롱아귀",
    line: "불 끄고 퇴근하는 법을 아직 몰라요.",
    zone: "dive",
    where: "심해 잠수",
    p: 0.02,
    eff: "심해 잠수 시작 산소 +5",
    colors: ["기본", "새벽 남색", "심해 청록", "와인빛"],
    hues: [-30, -80, 90],
  },
  seahorse: {
    id: "seahorse",
    no: 4,
    name: "출근길 해마",
    line: "사원증은 목에, 지각은 0번이에요.",
    zone: "dive",
    where: "심해 잠수",
    p: 0.01,
    eff: "마을 이동 속도 +3%",
    colors: ["기본", "산호빛", "물빛", "연둣빛"],
    hues: [-35, 155, 60],
  },
  turtle: {
    id: "turtle",
    no: 5,
    name: "정년퇴임 바다거북",
    line: "꽃다발 들고 마지막 출근 중이에요.",
    zone: "boss",
    where: "해구의 결재권자",
    p: 0.005,
    eff: "받는 피해 −2% (심해 구역에서만)",
    colors: ["기본", "물빛", "단풍빛", "보랏빛"],
    hues: [75, -80, 155],
  },
};

/** 판당 확률 표 (기획서 그대로) */
export const MATE_ODDS: Readonly<Record<MateSpecies, number>> = Object.fromEntries(MATE_SPECIES.map((s) => [s, MATE_FISH[s].p])) as Record<MateSpecies, number>;

// ── 아이템 id ──

export const MATE_ITEM_PREFIX = "mf_";
/** 꾸미기 아이템 id (color 0 = 기본 mf_sardine, 1..3 = mf_sardine_c1..) */
export const mateItemId = (s: MateSpecies, color = 0): string => (color > 0 ? `${MATE_ITEM_PREFIX}${s}_c${color}` : `${MATE_ITEM_PREFIX}${s}`);
const ITEM_RE = /^mf_(sardine|jelly|angler|seahorse|turtle)(?:_c([1-3]))?$/;
/** 아이템 id → 종·색 (물고기가 아니면 null) */
export function mateOfItem(id: string | null | undefined): { species: MateSpecies; color: number } | null {
  const m = id ? ITEM_RE.exec(id) : null;
  return m ? { species: m[1] as MateSpecies, color: m[2] ? Number(m[2]) : 0 } : null;
}
/** 모든 동료 물고기 아이템 id (종 × 색) */
export const MATE_ITEM_IDS: readonly string[] = MATE_SPECIES.flatMap((s) => Array.from({ length: MATE_COLORS }, (_, c) => mateItemId(s, c)));
/** 착용 목록에서 끼운 물고기 (없으면 null — 여럿이면 앞의 하나) */
export function mateOfLook(look: readonly string[] | null | undefined): { species: MateSpecies; color: number; id: string } | null {
  for (const id of look ?? []) {
    const m = mateOfItem(id);
    if (m) return { ...m, id };
  }
  return null;
}

// ── 굴림 (판당 한 번) ──

/**
 * 판 끝에 한 번 굴린다 (서버가 판 시드로 만든 r을 넘긴다). 한 판에 최대 한 마리 — 숫자 하나로 후보 종 칸을 차례로 나눠
 * 종마다 표의 확률 그대로 나온다 (산호 미로 = 해파리 2% + 정어리 3%, 아무것도 안 나올 확률 95%).
 * 12/6 운영자 「허들 없애기」: 심해 잠수도 깊이와 상관없이 (예전 초롱아귀·해마 깊이 조건을 뺐다). 아무것도 안 나오면 null
 */
export function rollMateFish(zone: MateZone, r: () => number): MateSpecies | null {
  const cands = MATE_SPECIES.filter((s) => MATE_FISH[s].zone === zone).sort((a, b) => MATE_FISH[a].p - MATE_FISH[b].p);
  if (!cands.length) return null;
  const u = r();
  let acc = 0;
  for (const s of cands) {
    acc += MATE_FISH[s].p;
    if (u < acc) return s;
  }
  return null;
}

// ── 효과 (끼운 한 마리만) ──

export type MateFx = {
  /** 사냥터 떨어진 보상 줍는 반경 배율 (정어리 1.2) */
  pickupMul: number;
  /** 밤에 내 둘레가 밝아진다 (해파리 — 손등불과 같은 빛 반경) */
  nightGlow: boolean;
  /** 심해 잠수 시작 산소 + (초롱아귀 5) */
  diveO2: number;
  /** 마을 이동 속도 배율 (해마 1.03 — 마을 맵만, 실시간 서버 속도 검증 MAX_GROUND_MUL 안) */
  villageMove: number;
  /** 받는 피해 감소 (바다거북 0.02 — 심해 구역 판에서만. 받는 피해 감소 상한 40%와 합쳐서 자른다) */
  deepGuard: number;
};
export const MATE_FX_NONE: MateFx = { pickupMul: 1, nightGlow: false, diveO2: 0, villageMove: 1, deepGuard: 0 };
export const MATE_FX_VALUES = { pickupMul: 1.2, diveO2: 5, villageMove: 1.03, deepGuard: 0.02 } as const;

export function mateFxOf(look: readonly string[] | null | undefined): MateFx {
  const m = mateOfLook(look);
  if (!m) return MATE_FX_NONE;
  switch (m.species) {
    case "sardine":
      return { ...MATE_FX_NONE, pickupMul: MATE_FX_VALUES.pickupMul };
    case "jelly":
      return { ...MATE_FX_NONE, nightGlow: true };
    case "angler":
      return { ...MATE_FX_NONE, diveO2: MATE_FX_VALUES.diveO2 };
    case "seahorse":
      return { ...MATE_FX_NONE, villageMove: MATE_FX_VALUES.villageMove };
    case "turtle":
      return { ...MATE_FX_NONE, deepGuard: MATE_FX_VALUES.deepGuard };
  }
}

/** 심해 잠수 시작 산소 + (초롱아귀를 끼면 5) — 심해 잠수 판이 부른다 */
export const mateDiveO2 = (look: readonly string[] | null | undefined) => mateFxOf(look).diveO2;
/** 심해 구역 판의 받는 피해 감소 + (바다거북 0.02) — 심해 판(잠수·유람선·미로·결재권자)이 부른다. 밖에서는 부르지 않는다 */
export const mateDeepGuard = (look: readonly string[] | null | undefined) => mateFxOf(look).deepGuard;

// ── 색 바꾸기 (순수 판단 — 서버 lib/deep/mateService가 저장소와 함께 쓴다) ──

export type MateRecolorVerdict = { ok: true; cost: number } | { ok: false; code: "NOT_OWNED" | "HAVE_COLOR" | "NO_SCALES" | "BAD_COLOR"; message: string };
/** 그 종 color 색을 비늘로 열 수 있나 (ownedColors = 이미 가진 색 번호들) */
export function mateRecolorCheck(species: MateSpecies, color: number, ownedColors: readonly number[], scales: number): MateRecolorVerdict {
  if (!Number.isInteger(color) || color < 1 || color >= MATE_COLORS) return { ok: false, code: "BAD_COLOR", message: "없는 색이에요." };
  if (!ownedColors.includes(0)) return { ok: false, code: "NOT_OWNED", message: `${MATE_FISH[species].name}을(를) 아직 못 만났어요.` };
  if (ownedColors.includes(color)) return { ok: false, code: "HAVE_COLOR", message: "이미 가진 색이에요." };
  if (scales < MATE_SCALE_COLOR_COST) return { ok: false, code: "NO_SCALES", message: `비늘이 모자라요. (${scales}/${MATE_SCALE_COLOR_COST})` };
  return { ok: true, cost: MATE_SCALE_COLOR_COST };
}
