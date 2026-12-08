import { EG_CODE_RE, EG_SLOTS, type DeepState, type EgSlot } from "./state";

// 12/5 달물결 심해 2단계 — 슬롯 각인 (12/6 운영자: 이름 「각인」 → 「슬롯 각인」, 효과 바꾸기 없앰, 옵션 다양하게·위로 갈수록 드물게, 해구 등급, 등급 올리기 확률).
// Phaser·저장소 없음: 서버(lib/deep/engraveService)·능력치(lib/rpg/formulas derive)·싸움(game/rpg/setGearRun)·생활(lib/deep/engraveLife)·창(components/deep/EngravePanel)이 같은 표를 쓴다.
//  - 장비 칸 5개(무기·갑옷·머리·장신구 2)마다 추가 옵션 1줄. 장비가 아니라 칸에 붙는다 (장비를 바꿔도·빈 칸이어도 그대로)
//  - 어디서나 켜진다 (야근 빌딩·일반 사냥터·심해·마을 생활). 치명타 확률·공격 속도·포인트 직접 증가는 넣지 않는다
//  - 받는 피해 감소·쿨타임 감소는 세트 장비 옵션과 합쳐 40% 상한 그대로 (setGearRun). 생활 옵션은 여러 칸을 합쳐도 해구 한 칸 값까지 (칭호 금 등급 수준 이하)
//  - 새기기·다시 새기기 진주 40: 그 칸 옵션 중 무게대로 하나(센 옵션일수록 드묾) · 등급 얕은 80 · 깊은 15 · 심연 4 · 해구 1% → 새 결과와 이전 것 중 고르기
//  - 등급 올리기 결재권자의 인장 1·2·4 (단계마다): 얕은→깊은 60% · 깊은→심연 30% · 심연→해구 10%, 실패하면 인장만 사라지고 등급은 그대로
//  - 굴림은 서버 (화면은 결과만 받는다). 옛 각인(atk·boss·cdmg·hp·guard·cd·phys·mag, 12/5 효과 바꾸기로 만든 것 포함)은 같은 id·같은 값 그대로

export { EG_SLOTS, type EgSlot } from "./state";

/** 이름 (버튼·창 제목·알림) */
export const EG_NAME = "슬롯 각인";

export const EG_OPTS = [
  // 싸움 (옛 id 그대로)
  "atk",
  "boss",
  "cdmg",
  "hp",
  "guard",
  "cd",
  "phys",
  "mag",
  // 12/6 싸움 더
  "sp",
  "hit",
  "move",
  "potion",
  // 12/6 생활
  "rare",
  "pick",
  "bigfish",
  "bite",
  "cook",
  "pearl",
  "hexp",
] as const;
export type EgOpt = (typeof EG_OPTS)[number];
export const isEgOpt = (v: unknown): v is EgOpt => typeof v === "string" && (EG_OPTS as readonly string[]).includes(v);
/** 0 얕은 · 1 깊은 · 2 심연 · 3 해구 */
export type EgTier = 0 | 1 | 2 | 3;
export const EG_TIERS = [0, 1, 2, 3] as const;
export const EG_TIER_NAMES = ["얕은", "깊은", "심연", "해구"] as const;
/** 등급 색 (칸 테두리·꼬리표): [글자·테, 카드 바탕 위 은은한 색, 꼬리표 바탕]. 해구 = 칠흑 바탕에 금빛 */
export const EG_TIER_COLORS = [
  { line: "#4fd0c4", glow: "rgba(40,120,116,0.22)", deep: "#1d4a48" },
  { line: "#9a8cff", glow: "rgba(84,72,190,0.25)", deep: "#2c2660" },
  { line: "#ff5470", glow: "rgba(170,24,52,0.32)", deep: "#8a1028" },
  { line: "#ffd75a", glow: "rgba(255,190,60,0.22)", deep: "#3a2a06" },
] as const;
/** 새기기 등급 확률 (12/6 운영자: 얕은 80% · 깊은 15% · 심연 4% · 해구 1%) */
export const EG_TIER_ODDS = [0.8, 0.15, 0.04, 0.01] as const;

export type EgGroup = "fight" | "life";
export type EgOptInfo = {
  name: string;
  /** 깎는 옵션 (받는 피해·쿨타임·입질 대기 −) */
  minus?: true;
  /** % 아닌 더하는 값 (명중) */
  flat?: true;
  group: EgGroup;
  /** 등급별 값 (얕은·깊은·심연·해구) */
  vals: readonly [number, number, number, number];
  /** 생활 옵션: 여러 칸을 합친 상한 (= 해구 한 칸 값 — 칭호 금 등급 수준 이하) */
  cap?: number;
  /** 한 줄 설명 (확률 창 아래 칸·도움말) */
  how: string;
};
export const EG_OPT_INFO: Record<EgOpt, EgOptInfo> = {
  atk: { name: "공격력", group: "fight", vals: [2, 4, 6, 8], how: "사냥 공격력" },
  boss: { name: "우두머리 피해", group: "fight", vals: [3, 6, 9, 12], how: "우두머리에게 주는 피해" },
  cdmg: { name: "치명타 피해", group: "fight", vals: [4, 8, 12, 16], how: "치명타가 터질 때 피해" },
  hp: { name: "최대 HP", group: "fight", vals: [3, 5, 8, 11], how: "사냥 최대 HP" },
  guard: { name: "받는 피해", minus: true, group: "fight", vals: [1, 2, 3, 4], how: "받는 피해 감소 (세트 장비와 합쳐 40%까지)" },
  cd: { name: "스킬 쿨타임", minus: true, group: "fight", vals: [1, 3, 5, 7], how: "스킬 쿨타임 감소 (세트 장비와 합쳐 40%까지)" },
  phys: { name: "물공 피해", group: "fight", vals: [3, 5, 8, 10], how: "기본 공격·일꾼 스킬 피해" },
  mag: { name: "마공 피해", group: "fight", vals: [3, 5, 8, 10], how: "모닥불·서리·넋 스킬 피해" },
  sp: { name: "최대 SP", group: "fight", vals: [3, 6, 9, 12], how: "사냥 최대 SP" },
  hit: { name: "명중", flat: true, group: "fight", vals: [2, 4, 6, 9], how: "명중 (더하는 값)" },
  move: { name: "사냥 이동 속도", group: "fight", vals: [1, 2, 3, 4], how: "사냥터 안 이동 속도" },
  potion: { name: "물약 회복량", group: "fight", vals: [5, 10, 15, 20], how: "물약으로 채우는 HP·SP" },
  rare: { name: "희귀 채집 확률", group: "life", vals: [1, 2, 4, 6], cap: 6, how: "손 채집에서 희귀 이상이 나올 무게" },
  pick: { name: "채집 하나 더", group: "life", vals: [1, 2, 4, 6], cap: 6, how: "채집 때 1개 더 얻을 확률 (%p, 자동 채집도)" },
  bigfish: { name: "낚시 대물 확률", group: "life", vals: [1, 2, 4, 6], cap: 6, how: "직접 낚시 큰 물고기 확률" },
  bite: { name: "입질 대기", minus: true, group: "life", vals: [1, 2, 4, 6], cap: 6, how: "낚시 입질 기다리는 시간 (자동 낚시도)" },
  cook: { name: "요리 성공률", group: "life", vals: [1, 2, 3, 5], cap: 5, how: "요리 성공 확률 (%p)" },
  pearl: { name: "심해 진주 획득", group: "life", vals: [1, 2, 4, 6], cap: 6, how: "심해 판에서 받는 진주" },
  hexp: { name: "사냥 경험치", group: "life", vals: [1, 2, 4, 6], cap: 6, how: "사냥 판 경험치 (초월 경험치 포함)" },
};

/** 칸 종류 (장신구 두 칸은 같은 표) */
export type EgKind = "weapon" | "armor" | "head" | "acc";
export const egKindOf = (s: EgSlot): EgKind => (s === "acc1" || s === "acc2" ? "acc" : s);
export const EG_KIND_LABEL: Record<EgKind, string> = { weapon: "무기", armor: "갑옷", head: "머리", acc: "장신구" };
export const EG_SLOT_LABEL: Record<EgSlot, string> = { weapon: "무기", armor: "갑옷", head: "머리", acc1: "장신구 1", acc2: "장신구 2" };
/** 「물공·마공 피해」는 한 줄로 굴려서 내 직업 주력 쪽(phys/mag)으로 나온다 → 표에는 "dmg" */
export type EgRollOpt = Exclude<EgOpt, "phys" | "mag"> | "dmg";
/**
 * 칸 옵션과 뽑힐 무게 (센 옵션일수록 무게가 작다 — 무게 ÷ 그 칸 무게 합 = 옵션 확률). 머리·장신구에 생활 옵션이 많다.
 * 옛 옵션은 칸마다 모두 남아 있다 (무기 공격력·우두머리·치명타 피해 · 갑옷 최대 HP·받는 피해 · 머리 쿨타임·최대 HP · 장신구 치명타 피해·쿨타임·물공/마공)
 */
export const EG_KIND_POOL: Record<EgKind, readonly (readonly [EgRollOpt, number])[]> = {
  weapon: [
    ["hit", 14],
    ["sp", 12],
    ["hexp", 12],
    ["pearl", 10],
    ["atk", 10],
    ["cdmg", 9],
    ["boss", 8],
    ["dmg", 7],
  ],
  armor: [
    ["potion", 14],
    ["sp", 12],
    ["hit", 12],
    ["cook", 12],
    ["hp", 12],
    ["pearl", 10],
    ["move", 10],
    ["guard", 8],
  ],
  head: [
    ["hit", 12],
    ["sp", 12],
    ["potion", 12],
    ["hexp", 12],
    ["bigfish", 12],
    ["bite", 12],
    ["cook", 12],
    ["hp", 12],
    ["rare", 10],
    ["cd", 8],
  ],
  acc: [
    ["potion", 12],
    ["hexp", 12],
    ["bigfish", 12],
    ["bite", 12],
    ["pick", 12],
    ["cook", 12],
    ["move", 10],
    ["rare", 10],
    ["pearl", 10],
    ["cdmg", 9],
    ["cd", 8],
    ["dmg", 7],
  ],
};
export const EG_KIND_OPTS: Record<EgKind, readonly EgRollOpt[]> = {
  weapon: EG_KIND_POOL.weapon.map(([o]) => o),
  armor: EG_KIND_POOL.armor.map(([o]) => o),
  head: EG_KIND_POOL.head.map(([o]) => o),
  acc: EG_KIND_POOL.acc.map(([o]) => o),
};
const poolTotal = (k: EgKind) => EG_KIND_POOL[k].reduce((a, [, w]) => a + w, 0);
export const EG_ROLL_NAME = (o: EgRollOpt) => (o === "dmg" ? "물공·마공 피해" : EG_OPT_INFO[o].name);
const infoOf = (o: EgRollOpt | EgOpt) => (o === "dmg" ? EG_OPT_INFO.phys : EG_OPT_INFO[o]);

// ── 비용 ──
export const EG_CARVE_PEARLS = 150;
/** 12/6 운영자 「등급 올릴 때 단계마다 더 많이」 — 얕은→깊은 1 · 깊은→심연 2 · 심연→해구 4 (그 단계 시도 한 번에 드는 인장) */
export const EG_UP_SEALS: readonly number[] = [1, 2, 4];
export const egUpSeals = (tier: number) => EG_UP_SEALS[Math.max(0, Math.min(2, tier))];
/** 등급 올리기 성공 확률 — 얕은→깊은 60% · 깊은→심연 30% · 심연→해구 10% (실패하면 인장만 사라지고 등급 그대로) */
export const EG_UP_ODDS: readonly number[] = [0.6, 0.3, 0.1];

// ── 값 ──

export type Engrave = { opt: EgOpt; tier: EgTier };
export const encodeEg = (e: Engrave) => `${e.opt}${e.tier}`;
export function decodeEg(code: string | null | undefined): Engrave | null {
  const m = code ? EG_CODE_RE.exec(code) : null;
  return m && isEgOpt(m[1]) ? { opt: m[1], tier: Number(m[2]) as EgTier } : null;
}
/** 그 칸에 붙을 수 있는 옵션인가 */
export function egFits(s: EgSlot, opt: EgOpt): boolean {
  return EG_KIND_OPTS[egKindOf(s)].includes(opt === "phys" || opt === "mag" ? "dmg" : opt);
}
export const egValue = (e: Engrave) => EG_OPT_INFO[e.opt].vals[e.tier];
const fmtVal = (info: EgOptInfo, v: number) => `${info.minus ? "−" : "+"}${v}${info.flat ? "" : "%"}`;
/** "공격력 +6%" · "받는 피해 −3%" · "명중 +6" */
export const egText = (e: Engrave) => `${EG_OPT_INFO[e.opt].name} ${fmtVal(EG_OPT_INFO[e.opt], egValue(e))}`;
/** 값만 ("+6%") */
export const egValText = (opt: EgOpt | EgRollOpt, tier: EgTier) => fmtVal(infoOf(opt), infoOf(opt).vals[tier]);
/** "얕은 +2% · 깊은 +4% · 심연 +6% · 해구 +8%" */
export const egRangeText = (opt: EgOpt | EgRollOpt) => EG_TIERS.map((t) => `${EG_TIER_NAMES[t]} ${egValText(opt, t)}`).join(" · ");
/** "무기 칸 옵션 8개 · 생활 옵션 2개" */
export const egSlotOptsText = (s: EgSlot) => {
  const k = egKindOf(s);
  const life = EG_KIND_OPTS[k].filter((o) => infoOf(o).group === "life").length;
  return `${EG_KIND_LABEL[k]} 칸 옵션 ${EG_KIND_OPTS[k].length}개 (생활 옵션 ${life}개) · [확률 보기]에서 옵션마다 확률을 볼 수 있어요`;
};

// ── 확률 보기 (게임에 그대로 공개 — 옵션 무게 비율 × 등급 확률) ──

export type EgOddsRow = {
  opt: EgRollOpt;
  name: string;
  group: EgGroup;
  weight: number;
  vals: readonly [number, number, number, number];
  minus: boolean;
  flat: boolean;
  /** 옵션 × 등급 확률 (0..1) */
  p: readonly [number, number, number, number];
  pct: readonly [string, string, string, string];
  total: string;
  how: string;
};
export const egPctText = (p: number) => {
  const v = Math.round(p * 1_000_000) / 10_000;
  return `${v < 0.01 ? v.toFixed(3) : Math.round(v * 100) / 100}%`;
};
export function egOdds(kind: EgKind): EgOddsRow[] {
  const W = poolTotal(kind);
  return EG_KIND_POOL[kind].map(([o, w]) => {
    const each = w / W;
    const info = infoOf(o);
    const p = EG_TIER_ODDS.map((t) => each * t) as unknown as [number, number, number, number];
    return {
      opt: o,
      name: EG_ROLL_NAME(o),
      group: info.group,
      weight: w,
      vals: info.vals,
      minus: !!info.minus,
      flat: !!info.flat,
      p,
      pct: p.map(egPctText) as unknown as [string, string, string, string],
      total: egPctText(each),
      how: o === "dmg" ? "내 직업 주력 쪽 (물공 또는 마공)" : info.how,
    };
  });
}

// ── 굴림 ──

/** 주력 쪽 (「물공·마공 피해」): 마공 갈래에 찍은 포인트가 물공(일꾼)보다 많거나 같으면 마공. 둘 다 0이면 무기 종류 */
export function egMainSide(magicPts: number, physPts: number, weaponMagic: boolean): "phys" | "mag" {
  if (magicPts + physPts <= 0) return weaponMagic ? "mag" : "phys";
  return magicPts >= physPts ? "mag" : "phys";
}

/** 등급 굴림 (r = 0..1): 얕은 80 · 깊은 15 · 심연 4 · 해구 1 */
export function rollTier(r: number): EgTier {
  // 만분율 정수로 더한다 (0.8 + 0.15 = 0.9500000000000001 같은 소수 오차 없이 경계가 표와 같게)
  const x = r * 10_000;
  let acc = 0;
  for (const t of EG_TIERS) {
    acc += Math.round(EG_TIER_ODDS[t] * 10_000);
    if (x < acc) return t;
  }
  return 3;
}
/** 한 번 새기기 (r = 0..1 난수 둘): 그 칸 옵션 중 무게대로 하나 · 등급 */
export function rollEngrave(s: EgSlot, side: "phys" | "mag", r1: number, r2: number): Engrave {
  const k = egKindOf(s);
  const pool = EG_KIND_POOL[k];
  let x = r1 * poolTotal(k);
  let o: EgRollOpt = pool[pool.length - 1][0];
  for (const [opt, w] of pool) {
    if (x < w) {
      o = opt;
      break;
    }
    x -= w;
  }
  return { opt: o === "dmg" ? side : o, tier: rollTier(r2) };
}

// ── 할 일 (서버가 캐릭터 저장 칸 dp에 적용 — 순수 함수) ──

export type EgAction = { type: "carve"; slot: EgSlot } | { type: "pick"; slot: EgSlot; keep: "old" | "new" } | { type: "up"; slot: EgSlot };

export class EgError extends Error {
  constructor(
    readonly code: string,
    msg: string,
  ) {
    super(msg);
  }
}

/** 지금 칸 각인 */
export const egOf = (dp: DeepState | undefined, s: EgSlot): Engrave | null => decodeEg(dp?.eg?.[s]);

/**
 * 할 일 하나를 적용한다. 고르기 전 결과(ep)가 있는데 다른 일을 하면 「이전 것 그대로」로 지운다.
 * - carve: 진주 40 → 새 결과. 빈 칸이면 바로 새기고, 각인이 있으면 ep에 두고 고르게 한다
 * - pick: ep를 남기거나(new) 버린다(old)
 * - up: 인장 egUpSeals(등급) (1·2·4), EG_UP_ODDS 확률로 한 단계 (실패하면 인장만 사라지고 그대로, 해구면 거절)
 */
export function applyEngrave(
  dp0: DeepState,
  a: EgAction,
  roll: () => Engrave,
  /** 등급 올리기 굴림 0..1 (EG_UP_ODDS보다 작으면 성공) */
  upRoll: () => number,
): { dp: DeepState; result: Engrave | null; pending: boolean; failed?: boolean } {
  const pendingSame = dp0.ep && dp0.ep.s === a.slot;
  const dp: DeepState = { ...dp0, eg: { ...dp0.eg } };
  if (a.type !== "pick") delete dp.ep;
  const cur = egOf(dp0, a.slot);
  const set = (e: Engrave) => {
    dp.eg = { ...dp.eg, [a.slot]: encodeEg(e) };
  };
  switch (a.type) {
    case "carve": {
      if (dp.pr < EG_CARVE_PEARLS) throw new EgError("NO_PEARLS", `진주가 ${EG_CARVE_PEARLS}개 있어야 해요.`);
      dp.pr -= EG_CARVE_PEARLS;
      const e = roll();
      if (!cur) {
        set(e);
        return { dp, result: e, pending: false };
      }
      dp.ep = { s: a.slot, v: encodeEg(e) };
      return { dp, result: e, pending: true };
    }
    case "pick": {
      if (!pendingSame || !dp0.ep) throw new EgError("NO_PENDING", "고를 새 슬롯 각인이 없어요. 창을 다시 열어 주세요.");
      const e = decodeEg(dp0.ep.v)!;
      delete dp.ep;
      if (a.keep === "new") set(e);
      return { dp, result: a.keep === "new" ? e : cur, pending: false };
    }
    case "up": {
      if (!cur) throw new EgError("EMPTY", "먼저 새겨야 등급을 올릴 수 있어요.");
      if (cur.tier >= 3) throw new EgError("MAX", "이미 해구 슬롯 각인이에요.");
      const need = egUpSeals(cur.tier);
      if (dp.sl < need) throw new EgError("NO_SEALS", `결재권자의 인장이 ${need}개 있어야 해요.`);
      dp.sl -= need;
      // 실패: 인장만 사라지고 등급은 그대로
      if (upRoll() >= EG_UP_ODDS[cur.tier as 0 | 1 | 2]) return { dp, result: cur, pending: false, failed: true };
      const e = { opt: cur.opt, tier: (cur.tier + 1) as EgTier };
      set(e);
      return { dp, result: e, pending: false };
    }
  }
}

// ── 능력치 (어디서나 켜진다) ──

export type EgMap = Partial<Record<EgSlot, string>>;
/** 각인 합 (비율: 0.06 = 6%, 명중은 더하는 값). 같은 옵션이 여러 칸이면 더하고, 생활 옵션은 cap까지 */
export type EgSum = Record<EgOpt, number>;
export const EG_SUM_NONE: EgSum = Object.fromEntries(EG_OPTS.map((o) => [o, 0])) as EgSum;
export function egSum(eg: EgMap | undefined | null): EgSum {
  const out: EgSum = { ...EG_SUM_NONE };
  if (!eg) return out;
  for (const s of EG_SLOTS) {
    const e = decodeEg(eg[s]);
    if (e && egFits(s, e.opt)) out[e.opt] += EG_OPT_INFO[e.opt].flat ? egValue(e) : egValue(e) / 100;
  }
  for (const o of EG_OPTS) {
    const cap = EG_OPT_INFO[o].cap;
    if (cap !== undefined) out[o] = Math.min(cap / 100, Math.round(out[o] * 10000) / 10000);
  }
  return out;
}
/** 받는 피해 감소·쿨타임 감소 상한 (세트 장비 옵션과 합쳐서) */
export const EG_CUT_CAP = 0.4;
/**
 * 처치 속도 상한(lib/rpg/dealCap)에 곱할 각인 싸움 배율: 치명타 피해(늘 치명타라고 넉넉하게)·우두머리 피해·물공/마공 피해 큰 쪽·쿨타임.
 * 공격력·최대 HP·명중은 derive가 이미 넣었다
 */
export function egCombatPower(eg: EgMap | undefined | null): number {
  const s = egSum(eg);
  // 최대 SP +는 스킬을 더 자주 쓰게 한다 (SP 회복도 최대 SP 비례) → 스킬 몫이 그만큼 늘었다고 넉넉하게. 명중은 dealCap이 이미 「매번 맞힘」
  return (((1.5 + s.cdmg) / 1.5) * (1 + s.boss) * (1 + Math.max(s.phys, s.mag)) * (1 + s.sp)) / (1 - Math.min(EG_CUT_CAP, s.cd));
}

/** 심해 진주 + (각인 「심해 진주 획득」 합 — 반올림, 0이면 그대로). 각 행선지 판 끝 진주에 곱한다: egPearls(pearls, (await egLifeOf(acct)).pearl) */
export const egPearls = (pearls: number, bonus: number): number => (pearls > 0 && bonus > 0 ? Math.round(pearls * (1 + bonus)) : pearls);
