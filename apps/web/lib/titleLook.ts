import type { TitleDef } from "./titles";
import type { PlateGrade, PlateTone, TextTone } from "./titlePlate";

// 12/6 칭호 색 복원 (운영자 「예전에 무지개로 들어가던 게 다 보라색으로 통일됐다」 → 시안 2안 확정):
// 실서버(12/5 전)에 있던 칭호는 그때 모습을 살리고 v2 판 모양을 더한다 — 판 테·희귀 휘장도 그 색으로 물들인다.
//  - 옛 전설: 무지개가 흐르는 글자 + 무지개 테 + 양옆 날개 (예전 머리 위 날개를 판에 맞게 다시 그림)
//  - 옛 신화(서버에 한 사람): 흰금빛 글자에 빛줄기 + 흰금 테 + 금가루 · 운영자 칭호: 금속빛 글자 + 흰금 테
//  - 12/5에 금 → 전설로 올린 9개: 등급(능력·등급 딱지)은 전설, 모습은 예전 금빛 그대로
//  - 동·은·금은 예전과 같은 색 계열이라 v2 그대로
//  - 주간 1위(레이스) 11개: 금 테 + 윗변 무지개 윤슬 + 양옆 금 날개 + 진한 무지개 글자 + 금빛 빛무리 + 반짝이 (가장 화려하게)
// 12/5 뒤에 생긴 칭호는 v2 디자인 그대로 (빛무리·반짝이만 판 둘레 안으로).
// 빛무리·반짝이는 판 둘레 fxUp·fxDown px 안에서만 — TitleView가 그만큼 칭호 자리를 더 비워 이름표·1위 배지·말풍선과 겹치지 않는다.

/** 12/5 뒤에 생긴 칭호 (실서버 3b8aee0에 없던 33개 — 칭호 개편 v2 22개 + 달물결 심해 11개). 운영자 칭호 t_svr는 예전 운영자 모양이 있어 옛 칭호로 본다 */
const NEW_IDS: ReadonlySet<string> = new Set([
  "t_floor200", "t_kill500k", "t_big250", "t_look12k", "t_house2500", "t_fishn20k", "t_gath20k",
  "t_gOre1", "t_gOre2", "t_gOre3", "t_gBug1", "t_gBug2", "t_gBug3", "t_gHerb1", "t_gHerb2", "t_gHerb3",
  "t_gDig1", "t_gDig2", "t_gDig3", "t_gShell1", "t_gShell2", "t_gShell3",
  "t_deepDepth", "t_deepBoss", "t_deepDuo", "t_dpM100", "t_dpM250", "t_dpM450", "t_dpM700", "t_dpBoss1", "t_dpBoss60", "t_dpBossKill",
  // 12/10 먼바다 도감 전부 · 가장 큰 물고기 5m · 10m
  "t_open100",
  "t_big500",
  "t_big1000",
]);
export const isLegacyTitle = (id: string): boolean => !NEW_IDS.has(id);

/** 주간 1위(레이스) 칭호 — 주간 랭킹 1위(포인트왕·사냥왕·낚시왕) · 회장님 독대 · 심해 레이스 · 눈싸움 1위 · 지난주 최고층 */
export const RACE_TITLE_IDS: ReadonlySet<string> = new Set([
  "t_champ_points", "t_champ_hunt", "t_champ_fish",
  "t_chairNormal", "t_chairHell", "t_chairDuo",
  "t_deepDepth", "t_deepBoss", "t_deepDuo",
  "t_arenaW1", "t_weekFloor",
]);

/** 12/5에 금 → 전설로 올린 칭호 (모습은 예전 금빛) */
export const GOLD_LOOK_IDS: ReadonlySet<string> = new Set(["t_fish100", "t_bug100", "t_herb100", "t_ore100", "t_dig100", "t_champ3", "t_tlv90", "t_quest1k", "t_ref10"]);

/** 판 둘레 빛·반짝이 (halo = 빛무리 색, 0 = 없음) */
export type LookFx = {
  halo: number;
  /** orbit = 판 둘레를 도는 반짝 · rise = 판 안에서 위로 오르는 입자 · dust = 판 안에서 내려앉는 금가루 · race = 둘레를 도는 반짝 둘 */
  sparks: "none" | "orbit" | "rise" | "dust" | "race";
  nSparks: number;
  sparkTints: readonly number[];
};

export type TitleLook = {
  plate: PlateTone;
  text: TextTone;
  /** 판 테가 흐르는지 (주간 1위 — 금 테를 지나가는 빛 · 윗변 무지개 윤슬) */
  flow: boolean;
  /** 희귀 휘장을 판 색에 맞춰 물들임 */
  crestTint: boolean;
  /** 판 양옆 날개 (옛 전설) */
  wings: boolean;
  fx: LookFx;
  /** 빛무리·반짝이가 판 둘레 밖으로 나가는 최대 화면 px (위 · 아래) — 칭호 자리에 더한다 */
  fxUp: number;
  fxDown: number;
  /** 판·글자가 등급 색 그대로 (v2 계산 — 전설 빛줄기·신화 무지개 차례) */
  now: boolean;
};

const RAINBOW_SPARKS = [0xff8a8a, 0xffc86a, 0xfff08a, 0x9af08a, 0x7ad8ff, 0x9a9aff, 0xe08aff] as const;
const NONE: LookFx = { halo: 0, sparks: "none", nSparks: 0, sparkTints: [] };
/** 반짝이 그림(5px, 크기 ≤ 1.2)의 반 + 반올림 */
const PAD = 3;

/** 등급 색 그대로 (v2 — 전설 = 둘레 도는 반짝 하나 + 보랏빛 빛무리, 신화 = 오르는 무지개 입자 다섯 + 빛무리) */
function gradeLook(g: PlateGrade): TitleLook {
  const fx: LookFx =
    g === "legend"
      ? { halo: 0xd890ff, sparks: "orbit", nSparks: 1, sparkTints: [0xffe0fa] }
      : g === "mythic"
        ? { halo: 0xfff0c0, sparks: "rise", nSparks: 5, sparkTints: RAINBOW_SPARKS }
        : NONE;
  const pad = fx.halo || fx.nSparks ? PAD : 0;
  return { plate: g, text: g, flow: false, crestTint: false, wings: false, fx, fxUp: pad, fxDown: pad, now: true };
}

/** 칭호 하나의 모습 (머리 위·칭호 창 공용) */
export function titleLook(t: Pick<TitleDef, "id" | "grade">): TitleLook {
  const g = (t.grade === "manager" ? "gold" : t.grade) as PlateGrade;
  if (RACE_TITLE_IDS.has(t.id)) {
    const fx: LookFx = { halo: 0xffc040, sparks: "race", nSparks: 2, sparkTints: [0xfff6c0, 0xffffff] };
    return { plate: "race", text: "race", flow: true, crestTint: true, wings: false, fx, fxUp: PAD + 1, fxDown: PAD + 1, now: false };
  }
  if (!isLegacyTitle(t.id)) return gradeLook(g);
  if (GOLD_LOOK_IDS.has(t.id)) return gradeLook("gold");
  if (t.id === "t_svr" || g === "mythic") {
    const staff = t.id === "t_svr";
    const fx: LookFx = { halo: staff ? 0xa070ff : 0xffb838, sparks: "dust", nSparks: 4, sparkTints: staff ? [0xffe08a, 0xc9a2ff] : [0xffc24a, 0xfff0b0] };
    return { plate: "gilt", text: staff ? "staff" : "goldflow", flow: false, crestTint: true, wings: false, fx, fxUp: PAD, fxDown: PAD, now: false };
  }
  if (g === "legend") {
    const fx: LookFx = { halo: 0xffe8f0, sparks: "orbit", nSparks: 1, sparkTints: [0xffffff] };
    return { plate: "rainbow", text: "rainbow", flow: false, crestTint: true, wings: true, fx, fxUp: PAD, fxDown: PAD, now: false };
  }
  return gradeLook(g);
}
