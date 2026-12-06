import { DC_MONSTERS } from "./coralMonsters";
import { DT_MONSTERS } from "./trenchMonsters";
import { DV_MONSTERS } from "./diveMonsters";
import { DS_MONSTERS } from "./shipMonsters";

// 12/5 달물결 심해 2단계 「심해 수족관 가구」 표 (Phaser·서버 없음 — 판매 창·집 장면·서버·테스트가 같이 쓴다).
// 기준: ~/Desktop/목요일작업/심해구현/기획서.md 「심해 수족관 가구」·「동료 물고기 · 수족관」
//  - 해변 가운데 (852, 386) 「수족관 문어」에게 심해 진주로 산다: 어항 300 · 벽 수족관 800 · 대형 수조 2,000 (12/6 운영자: 판 수 제한이 없어져 진주 소모를 크게 — 처음 값 80·200·500). 보상으로 주지 않는다
//  - 집이 있어야 산다 (산 건 가구 가방으로 — 가구 상점과 같은 npcHouseZone 규칙). 진주로 산 가구라 되팔 수 없다 (진주는 포인트로 바뀌지 않는다)
//  - 크기 어항 1×1 · 벽 수족관 2×1 · 대형 수조 3×2, 미니어처 1 · 3 · 5마리. 네 방향으로 놓는다
//  - 안에서 헤엄치는 미니어처 = 지금까지 잡은 심해 몬스터·보스(dp.mb) + 가진 동료 물고기 중에서 집주인이 고른다
//    고른 것은 집 가구 상태(lib/housing/states — 배치마다 정수 하나)에 비트로 싣는다 → 손님 화면에도 같은 미니어처가 헤엄친다
//    비트 번호 = AQ_MINIS 순서라 이 표는 뒤에 덧붙이기만 한다 (순서를 바꾸면 이미 고른 미니어처가 바뀐다)

export const AQ_IDS = ["aq_bowl", "aq_wall", "aq_big"] as const;
export type AqId = (typeof AQ_IDS)[number];
export const isAqId = (id: string): id is AqId => (AQ_IDS as readonly string[]).includes(id);

export type AqDef = { id: AqId; name: string; desc: string; pearls: number; w: number; h: number; minis: number; up: number };
export const AQ_DEFS: Record<AqId, AqDef> = {
  aq_bowl: { id: "aq_bowl", name: "어항", desc: "책상 위에 쏙 들어가는 작은 어항이에요. 미니어처 한 마리가 살아요.", pearls: 300, w: 1, h: 1, minis: 1, up: 10 },
  aq_wall: {
    id: "aq_wall",
    name: "벽 수족관",
    desc: "벽에 딱 붙는 길쭉한 수족관이에요. 미니어처 세 마리가 살아요.",
    pearls: 800,
    w: 2,
    h: 1,
    minis: 3,
    up: 18,
  },
  aq_big: {
    id: "aq_big",
    name: "대형 수조",
    desc: "거실 한쪽을 차지하는 큰 수조예요. 미니어처 다섯 마리가 살아요.",
    pearls: 2_000,
    w: 3,
    h: 2,
    minis: 5,
    up: 16,
  },
};
/** 판매 창 한 줄 아래 (「1×1 · 미니어처 1마리」) */
export const aqSizeNote = (id: AqId) => `${AQ_DEFS[id].w}×${AQ_DEFS[id].h} · 미니어처 ${AQ_DEFS[id].minis}마리`;
/** 집에서 E 안내 · 판매 창 설명 */
export const AQ_USE = "수조 들여다보기";

// ── 미니어처 ──

/** 동료 물고기 다섯 종 (기획서 「동료 물고기」 표 순서). 키 = 미니어처 id "mf:{종}" */
export const AQ_FISH = [
  { key: "sardine", name: "결재 서류 정어리" },
  { key: "jelly", name: "형광펜 해파리" },
  { key: "angler", name: "야근 초롱아귀" },
  { key: "seahorse", name: "출근길 해마" },
  { key: "turtle", name: "정년퇴임 바다거북" },
] as const;
export type AqFishKey = (typeof AQ_FISH)[number]["key"];
export const aqFishMini = (k: AqFishKey) => `mf:${k}`;

export type AqMini = { id: string; name: string; kind: "mob" | "boss" | "fish" };

/** 심해 보스 (★보스 표시) — 유람선 층 보스 셋 · 대왕문어 · 심해 수문장 · 해구의 결재권자 */
const BOSSES: ReadonlySet<string> = new Set(["ds_lifeguard", "ds_janitor", "ds_bujang", "ds_octo_king", "ds_warden", "ds_kyul"]);
/** 몬스터가 아닌 것 (잠긴 보물 상자 · 야근 연장 결재서)은 미니어처에서 뺀다 */
const mob = (id: string, name: string): AqMini => ({ id, name, kind: BOSSES.has(id) ? "boss" : "mob" });

/** 심해 몬스터 이름 (행선지 몬스터 표에서) */
const MOB_NAMES: Record<string, string> = Object.fromEntries(
  [DS_MONSTERS, DC_MONSTERS, DV_MONSTERS, DT_MONSTERS].flatMap((t) => Object.values(t).map((m) => [m.id, m.name] as const)),
);
/**
 * 미니어처 표 (비트 번호 = 이 목록 순서 — 다른 표의 순서와 상관없이 여기 적은 차례. 뒤에 덧붙이기만 한다).
 * 0~7 유람선 · 8~12 동료 물고기 · 13~18 산호 미로 · 19~25 심해 잠수 · 26~27 해구의 결재권자 · 28 사원증 유령(유람선, 뒤에 생김).
 * 잠긴 보물 상자·야근 연장 결재서는 몬스터가 아니라 뺀다. 표에 없는 새 심해 몬스터는 맨 뒤에 덧붙인다 (aquariumArt AQ_SPR 그림도)
 */
const ORDER: readonly string[] = [
  "ds_paper_ghost",
  "ds_jelly_intern",
  "ds_cooler_golem",
  "ds_vest_ghost",
  "ds_barnacle_lead",
  "ds_lifeguard",
  "ds_janitor",
  "ds_bujang",
  ...AQ_FISH.map((f) => aqFishMini(f.key)),
  "ds_coral_sprite",
  "ds_puffer_lead",
  "ds_seahorse_audit",
  "ds_moray_hr",
  "ds_shark_intern",
  "ds_octo_king",
  "ds_lantern",
  "ds_toxjelly",
  "ds_ironfish",
  "ds_ghostsquid",
  "ds_ventcrab",
  "ds_abysseel",
  "ds_warden",
  "ds_kyul",
  "ds_wait_ghost",
  "ds_idcard_ghost",
];
export const AQ_MINIS: readonly AqMini[] = ORDER.map((id) => {
  const f = AQ_FISH.find((x) => aqFishMini(x.key) === id);
  return f ? { id, name: f.name, kind: "fish" as const } : mob(id, MOB_NAMES[id] ?? id);
});
const MINI_INDEX = new Map(AQ_MINIS.map((m, i) => [m.id, i]));
export const aqMini = (id: string): AqMini | undefined => {
  const i = MINI_INDEX.get(id);
  return i === undefined ? undefined : AQ_MINIS[i];
};
/** 심해 몬스터 미니어처 (전체 n종 — 물고기 빼고) */
export const AQ_MOB_IDS: readonly string[] = AQ_MINIS.filter((m) => m.kind !== "fish").map((m) => m.id);
/** 가구 상태 최댓값 (모든 비트) */
export const AQ_STATE_MAX = 2 ** AQ_MINIS.length - 1;

/** 고른 미니어처 → 상태 값 (모르는 id는 뺀다, 같은 것은 한 번) */
export function aqEncode(ids: readonly string[]): number {
  let v = 0;
  for (const i of new Set(ids.map((id) => MINI_INDEX.get(id)).filter((i): i is number => i !== undefined))) v += 2 ** i;
  return v;
}
/** 상태 값 → 고른 미니어처 (표 순서) */
export function aqDecode(v: number): string[] {
  const out: string[] = [];
  if (!Number.isInteger(v) || v <= 0) return out;
  let n = v;
  for (let i = 0; i < AQ_MINIS.length && n > 0; i++) {
    if (n % 2 === 1) out.push(AQ_MINIS[i].id);
    n = Math.floor(n / 2);
  }
  return out;
}

export type AqPickVerdict = { ok: true; value: number } | { ok: false; why: string };
/**
 * 미니어처 고르기 검사: 그 수조 칸 수(1·3·5) 안, 잡은 심해 몬스터(dp.mb)·가진 동료 물고기만.
 * fish = 가진 동료 물고기 종 키 (sardine…)
 */
export function aqCheckPicks(item: AqId, picks: readonly string[], caught: readonly string[], fish: readonly string[]): AqPickVerdict {
  const uniq = [...new Set(picks)];
  if (uniq.length > AQ_DEFS[item].minis) return { ok: false, why: `${AQ_DEFS[item].name}에는 미니어처를 ${AQ_DEFS[item].minis}마리까지 넣을 수 있어요.` };
  for (const id of uniq) {
    const m = aqMini(id);
    if (!m) return { ok: false, why: "알 수 없는 미니어처예요." };
    if (m.kind === "fish" ? !fish.includes(id.slice(3)) : !caught.includes(id))
      return { ok: false, why: m.kind === "fish" ? `${m.name}은 아직 없어요.` : "아직 잡지 않은 몬스터예요." };
  }
  return { ok: true, value: aqEncode(uniq) };
}

/** 가진 꾸미기 id 목록 → 가진 동료 물고기 종 키 (동료 물고기는 꾸미기 「mf_{종}…」 — 색 변형까지 같은 종) */
export function aqFishOwned(itemIds: Iterable<string>): AqFishKey[] {
  const ids = [...itemIds];
  return AQ_FISH.filter((f) => ids.some((id) => id === `mf_${f.key}` || id.startsWith(`mf_${f.key}_`))).map((f) => f.key);
}
