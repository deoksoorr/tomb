// 12/5 달물결 심해 — 행선지 표·캐릭터 저장 칸(CharacterState.dp) (Phaser·야근 빌딩 표 없음: lib/rpg/character가 가져다 쓴다 — 순환이 없게 따로 둔다).
// 규칙 전체는 lib/deep/rules.ts (여기를 다시 내보낸다)

// ── 행선지 ──

export const DEEP_ZONE_IDS = ["ship", "maze", "dive", "boss"] as const;
export type DeepZoneId = (typeof DEEP_ZONE_IDS)[number];
export const isDeepZone = (v: unknown): v is DeepZoneId => typeof v === "string" && (DEEP_ZONE_IDS as readonly string[]).includes(v);

export type DeepZoneDef = {
  id: DeepZoneId;
  name: string;
  /** 입장 ★ (50 + 초월 레벨) — 12/6 운영자 「초월이면 다 들어올 수 있게」: 네 곳 모두 ★51 (DEEP_ENTRY_STAR) */
  star: number;
  /** 판 길이 (행선지 창) */
  len: string;
  /** 주간 레이스 이름 (없으면 null) */
  race: string | null;
  /** 대표 보상 (행선지 창 — 위에서부터. 12/6 네 곳 모두 넷째 줄 「잡화점 코디 (기간제)」 — 카드 높이 같게 네 줄씩). hi = 이곳 강점 줄 (강조색) */
  rewards: readonly { text: string; kind: "pearl" | "exp" | "gear" | "seal" | "point" | "mat" | "cos"; hi?: true }[];
  /** 12/6 강점 (행선지 카드 배지 「강점 · …」 — 평균 보상은 비슷하게, 곳마다 하나를 더 준다) */
  edge: string;
  /** 판당 포인트 */
  points: number;
  /** 1단계: 지금 들어갈 수 있는 곳 (아니면 창에 「준비 중」) */
  open: boolean;
};

// 12/6 운영자 「포인트 제한이랑 입장 제한 걸지 말자」: 입장 ★ 조건(51·58·62·67)·하루·주 보상 판 수·「입장 ★보다 15 넘게 높으면 진주 절반」을 모두 뺐다.
// 초월(★51 이상)이면 네 곳 모두 들어가고, 판마다 늘 정상 보상.
export const DEEP_ENTRY_STAR = 51;
/** 12/6 끝난 판 8% 잡화점 코디 기간제 (lib/deep/cosRules) — 네 카드 같은 줄. 12/6 운영자 「어려운 말」: 대표 보상 줄은 손님이 한 번에 알아듣는 짧은 말로, 숫자는 꼭 필요한 것만 */
const COS_LINE = { text: "가끔 잡화점 코디 (기간제)", kind: "cos" } as const;
// 12/6 운영자 「다 평균은 똑같은데 약간 특징 있는 건 드롭률이나 그런 걸 더 높여서」 — 강점: 유람선 = 포인트·재료 · 산호 미로 = 초월 경험치 ·
// 심해 잠수 = 심해 진주 · 결재권자 = 인장·잠수 장비 (잠수 장비는 네 곳 다 나오되 결재권자가 가장 높게 — lib/deep/diveGear DEEP_GEAR_ZONE_ODDS)
export const DEEP_ZONES: Record<DeepZoneId, DeepZoneDef> = {
  ship: {
    id: "ship",
    name: "침몰한 회사 유람선",
    star: DEEP_ENTRY_STAR,
    len: "15분 · 3층",
    race: null,
    edge: "포인트와 재료",
    rewards: [{ text: "층을 깰 때마다 30P", kind: "point", hi: true }, { text: "층마다 강화 재료 20장 이상", kind: "mat", hi: true }, { text: "진주도 조금", kind: "pearl" }, COS_LINE],
    points: 90,
    open: true,
  },
  maze: {
    id: "maze",
    name: "산호 미로",
    star: DEEP_ENTRY_STAR,
    len: "15분 · 거점 3곳",
    race: null,
    edge: "초월 경험치",
    rewards: [{ text: "초월 경험치 1.4배", kind: "exp", hi: true }, { text: "진주 10개쯤", kind: "pearl" }, { text: "거점을 지킬 때마다 40P", kind: "point" }, COS_LINE],
    points: 160,
    open: true,
  },
  dive: {
    id: "dive",
    name: "심해 잠수",
    star: DEEP_ENTRY_STAR,
    len: "산소가 끝날 때까지",
    race: "심해 깊이",
    edge: "심해 진주",
    rewards: [{ text: "내려갈수록 진주가 쌓여요", kind: "pearl", hi: true }, { text: "내려간 만큼 포인트", kind: "point" }, { text: "초월 경험치", kind: "exp" }, COS_LINE],
    points: 0,
    open: true,
  },
  // 12/6 운영자 확정: 상자마다 20P(5개 100P) + 버틴 2:30마다 40P + 처치 150P (최대 330P. lib/deep/trenchRules trenchPoints)
  boss: {
    id: "boss",
    name: "해구의 결재권자",
    star: DEEP_ENTRY_STAR,
    len: "5분",
    race: "결재권자 피해량",
    edge: "인장과 잠수 장비",
    rewards: [{ text: "2분 30초씩 버티면 인장 1개", kind: "seal", hi: true }, { text: "잠수 장비가 가장 잘 나와요", kind: "gear", hi: true }, { text: "피해를 많이 줄수록 포인트", kind: "point" }, COS_LINE],
    points: 330,
    open: true,
  },
};

/** 게임의 ★ 표시 (50 + 초월 레벨) */
export const deepStar = (tLevel: number) => 50 + Math.max(0, Math.floor(tLevel));
/** 잠긴 카드 글 (초월 전 — 레벨 50 · 초월 1 이상이면 네 곳 모두) */
export const deepLockText = () => `초월(★${DEEP_ENTRY_STAR})부터 들어가요`;

// ── 캐릭터 저장 칸 (CharacterState.dp) ──

export type DeepState = {
  /** 심해 진주 (팔 수 없다 — 각인·수족관 가구에만) */
  pr: number;
  /** 결재권자의 인장 (각인 등급 올리기에만) */
  sl: number;
  /** 지금까지 잡은 심해 몬스터·보스 (2차 수족관 미니어처 — 1차부터 남긴다) */
  mb?: string[];
  /** 2단계 심해 각인: 장비 칸마다 "옵션 + 등급(0 얕은·1 깊은·2 심연)" (예: weapon "atk2") — 칸에 붙어 장비를 바꿔도 그대로 (lib/deep/engrave) */
  eg?: Partial<Record<EgSlot, string>>;
  /** 다시 새기기 결과를 고르기 전 (새 결과 — 고르면 지운다, 다른 각인 일을 하면 「이전 것 그대로」) */
  ep?: { s: EgSlot; v: string };
  /** 2단계 동료 물고기 비늘 (같은 종이 또 나오면 1개, 10개로 색 바꾸기 — lib/deep/mates) */
  fs?: number;
  /** 2단계 잠수 장비 「심해 출장 패키지」 염색 번호 0..3 (다섯 부위 공통 — lib/deep/diveGear DEEP_GEAR_DYES, 사냥 장비 표시 sgw.?.4{번호}) */
  gd?: number;
};

/** 각인이 붙는 장비 칸 (lib/rpg/catalog GEAR_SLOTS와 같은 이름) */
export const EG_SLOTS = ["weapon", "armor", "head", "acc1", "acc2"] as const;
export type EgSlot = (typeof EG_SLOTS)[number];
/** 각인 한 칸 값 모양 (옵션 id + 등급 0..3 — 옵션 id가 맞는지는 lib/deep/engrave decodeEg가 본다) */
export const EG_CODE_RE = /^([a-z]{2,8})([0-3])$/;

export const DEEP_PEARL_MAX = 999_999;
export const DEEP_SEAL_MAX = 9_999;
const nat = (v: unknown, max = Number.MAX_SAFE_INTEGER) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** 저장값 정리 (옛 저장값에는 없다 → undefined 그대로. 12/6 옛 보상 판 수 칸 d·r·w·wr은 버린다) */
export function normDeep(raw: unknown): DeepState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<DeepState>;
  const mb = Array.isArray(r.mb) ? [...new Set(r.mb.filter((x): x is string => typeof x === "string" && /^ds_[a-z_]{2,30}$/.test(x)))].slice(0, 200) : [];
  const eg: Partial<Record<EgSlot, string>> = {};
  if (r.eg && typeof r.eg === "object") for (const k of EG_SLOTS) if (typeof r.eg[k] === "string" && EG_CODE_RE.test(r.eg[k]!)) eg[k] = r.eg[k];
  const ep = r.ep && typeof r.ep === "object" && (EG_SLOTS as readonly string[]).includes(r.ep.s) && typeof r.ep.v === "string" && EG_CODE_RE.test(r.ep.v) ? { s: r.ep.s, v: r.ep.v } : undefined;
  const fs = nat(r.fs, 9_999);
  const gd = Number.isInteger(r.gd) && r.gd! >= 1 && r.gd! <= 3 ? r.gd! : 0;
  return {
    pr: nat(r.pr, DEEP_PEARL_MAX),
    sl: nat(r.sl, DEEP_SEAL_MAX),
    ...(mb.length ? { mb } : {}),
    ...(Object.keys(eg).length ? { eg } : {}),
    ...(ep ? { ep } : {}),
    ...(fs > 0 ? { fs } : {}),
    ...(gd > 0 ? { gd } : {}),
  };
}

export const emptyDeep = (): DeepState => ({ pr: 0, sl: 0 });

/** 진주·인장 더하기 (상한에서 자른다) */
export const deepGain = (dp: DeepState | undefined, pearls: number, seals = 0): DeepState => {
  const b = dp ?? emptyDeep();
  return { ...b, pr: Math.min(DEEP_PEARL_MAX, b.pr + Math.max(0, Math.floor(pearls))), sl: Math.min(DEEP_SEAL_MAX, b.sl + Math.max(0, Math.floor(seals))) };
};
/** 잡은 심해 몬스터 기록 (처음 잡은 것만 더한다) */
export function deepMet(dp: DeepState | undefined, ids: readonly string[]): DeepState {
  const b = dp ?? emptyDeep();
  const add = ids.filter((id) => /^ds_/.test(id) && !b.mb?.includes(id));
  return add.length ? { ...b, mb: [...(b.mb ?? []), ...add].slice(0, 200) } : b;
}

