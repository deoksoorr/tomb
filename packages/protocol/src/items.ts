// 상점 아이템 카탈로그 (web 구매·사용, game 렌더링, realtime 폭죽 검증이 함께 쓴다).
// 모든 아이템은 "1회성"이다: 사면 가방에 1개가 들어가고, 쓰면 사라진다.
//  - 폭죽: 쏘는 순간 소모. 같은 채널 모두에게 보이고 들린다.
//  - 캐릭터 꾸미기: 착용하는 순간 소모, 24시간 동안 유지된다(같은 부위에 새로 입으면 입던 것은 남은 시간 그대로 벗어 둔 꾸미기로 간다).
//  - 묘비 꾸미기: 내 묘비 하나에 놓는 순간 소모, 7일 동안 유지된다(묘비당 최대 3개).
//  - 묘비 디자인권: 묘비를 세우거나 내 묘비의 디자인을 바꿀 때 소모, 그 묘비는 그 디자인으로 계속 남는다.

import type { DyeTicketSpec } from "./dye";
import { BOUTIQUE_PET_FALLBACK, BOUTIQUE_PET_ROWS } from "./boutiquePets";
import { BUBBLE_THEMES } from "./bubbleThemes";
import { NAME_THEME_GRADE_SCORE_PRICE, NAME_THEMES } from "./nameThemes";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// megaphone(23번): 확성기. 쓰는 순간 소모되고, 채널(또는 모든 채널) 사람들의 왼쪽 위 확성기 창에 한마디가 뜬다
// dye(46번): 염색권. 쓰면 부위 하나의 색이 바뀐다 (random = 무작위 팔레트에서 찾기, fixed = 정해진 색)
// unlock(11/15 수집 의뢰): 쓰는 물건이 아니라 가지고 있으면 열리는 것 (이모티콘 묶음 · 외형). 소모되지 않는다
/** box = 11/15 긴급 의뢰 「수집가의 뒷주머니」처럼 가방에서 [열기]로 여는 상자 (상점에 없다) */
export type ItemKind = "firework" | "cosmetic" | "decor" | "graveStyle" | "megaphone" | "dye" | "unlock" | "box";
// nameColor·namePlate(닉네임 꾸미기): 머리 위 이름표 글자 색 · 이름표 바탕판. 몸 그림에는 그려지지 않고 이름표·화면의 이름에만 보인다
// 11/22 back(화면 「옷」) = 몸에 입는 옷(코트·패딩·니트·후드티·도포), pack(화면 「등」) = 등에 메거나 걸치는 것(배낭·가방·자루·악기·날개·연·망토·걸친 재킷·숄).
//  11/22 운영자 결정: 망토 5종(퇴근·딸기우유·털 달린 빨간·서리꽃·채집왕)과 어깨 걸친 재킷·체크 담요 숄은 등 뒤에 걸치는 것이라 pack (롱패딩 위에 망토를 두른다)
// 옷과 등은 같이 입는다. 예전엔 둘 다 back이라 하나만 입었다 — 저장소는 칸 이름(back)에 남은 등 꾸미기를 읽을 때 pack으로 옮긴다 (web lib/store)
// 12/5 raceAura(화면 「레이스 오라」) = 레이스 1위 오라 칸 (이번 주 레이스·회장님 독대, 나중에 심해 레이스). 일반 오라(aura)와 따로라 둘이 겹쳐 보인다.
//  아이템은 모두 1위 보상 대여(사거나 영구로 살 수 없다 — RACE_AURA). 예전 aura 칸에 입혀 둔 독대 오라는 저장소가 읽을 때 raceAura 칸으로 옮긴다 (web lib/store)
// 12/5 mate(화면 「동료 물고기」) = 달물결 심해 동료 물고기 칸. 펫과 따로 하나 (머리 옆에서 헤엄친다). 꾸미기 창에 새 칩은 없고 [펫] 칩 안 아래 줄에서 끼운다 (web lib/deep/mates)
// 12/17 bubble(화면 「말풍선」) = 반짝 공방 말풍선 테마 칸 (몸 그림에 안 그려지고 채팅 말풍선 모양만 바뀐다 — protocol bubbleThemes)
export type CosmeticSlot = "head" | "hand" | "aura" | "raceAura" | "neck" | "back" | "pack" | "pet" | "feet" | "nameColor" | "namePlate" | "mate" | "bubble";

export type ItemDef = {
  id: string;
  kind: ItemKind;
  name: string;
  desc: string;
  price: number;
  /** 12/18 값 올리기 전 24시간 이용권 값 (raiseShopPrices가 채운다 — 드롭·출석 가격대 기준, tierPriceOf) */
  tierPrice?: number;
  /** 캐릭터 꾸미기 부위 */
  slot?: CosmeticSlot;
  /** 효과 지속 시간 (꾸미기류) */
  durationMs?: number;
  /** 폭죽 세기 1~5: 비쌀수록 크게, 넓게, 오래 터진다 (게임이 반경·발수·지속을 이 값으로 정한다) */
  power?: number;
  /** 46번 염색권 종류 (kind = "dye") */
  dye?: DyeTicketSpec;
  /** 운영자(31번) 전용 꾸미기: 상점 목록에 없고, 운영자만 영구로 받아 입는다 (서버·실시간 서버가 운영자가 아니면 뺀다) */
  staff?: true;
  /** 주간 랭킹 1위 전용 꾸미기: 상점 목록에 없고 사거나 영구로 살 수 없다. 1위가 되면 다음 1위가 정해질 때까지 빌려 입는다 (값 0 → 꾸미기 점수 0) */
  champ?: true;
  /** 11/20 「회장님 독대」 주간 1위 보상 꾸미기: 상점 목록에 없고 사거나 영구로 살 수 없다. 1위(보통·지옥 따로)가 되면 한 주 동안 빌려 입는다 (값 0 → 꾸미기 점수 0) */
  chair?: true;
  /**
   * 12/5 「달물결 심해」 심해 레이스(심해 깊이 · 결재권자 피해량) 주간 1위 보상 꾸미기: 상점 목록에 없고 사거나 영구로 살 수 없다. 1위가 한 주 빌려 입는다 (값 0 → 꾸미기 점수 0).
   * 다른 레이스 모자와 달리 머리 셋은 기본 염색이 된다 (운영자 12/5 시안 — 천·금속 4톤만, 장식은 그대로)
   */
  deepRace?: true;
  /** 11/15 수집 의뢰 보상: 상점 목록에 없고 포인트로 살 수 없다. 의뢰 도장 교환소에서 받기만 한다 (꾸미기는 영구로) */
  quest?: true;
  /** 11/15 긴급 의뢰 보상 (가장 많이 낸 사람의 사이렌 모자): 상점 목록에 없고 살 수 없다. 받으면 24시간 빌려 입는다 (값 0 → 꾸미기 점수 0) */
  urgent?: true;
  /** 11/17 유령선 한정: 상점 목록에 없고 토요일 밤 유령선 장터에서만 영구로 산다 (값 = price × 영구 배율 — web lib/sea/ghostShip GHOST_LIMITED) */
  ghost?: true;
  /** 12월 크리스마스 이벤트 한정: 상점 목록에 없고 살 수 없다. 관리자가 선물함으로 뿌리는 「크리스마스 선물상자」(xm_box)를 열면 영구로 나온다 (web lib/xmas/box) */
  event?: true;
  /** 11/19 친구 초대 한정: 상점 목록에 없고 살 수 없다. 추천으로 데려온 이웃이 자리 잡으면 두 사람에게 선물함으로 영구로 간다 (web lib/referralService) */
  invite?: true;
  /** 11/20 별자리 잇기(망원경) 전용 「유성우 오라」: 상점 목록에 없고 사거나 팔거나 선물할 수 없다. 맑은 밤 판에서 아주 드물게 영구로 떨어진다 (web lib/rpg/meteorDrop) */
  stargaze?: true;
  /** 12/3 이야기 보상 꾸미기 (2장 「조개껍데기 목걸이」): 상점·교환소에 없고 사거나 팔 수 없다. 그 장을 끝내면 선물함으로 영구로 한 번 (web lib/storyServer) */
  story?: true;
  /** 11/27 캠핑장 좌대 전용 코디: 상점·교환소에 없고 살 수 없다. 내 좌대 자동 낚시로 한 마리 걸릴 때 아주 드물게 7일·30일·영구로 나온다 (protocol raft.ts RAFT_GEAR · web lib/raft/gear) */
  raft?: true;
  /** 12/9 바닷가 「달물결 양식장」 전용 코디: 좌대 코디(raft)와 같은 규칙 — 상점·교환소에 없고 살 수 없다. 내 양식장 좌대 자동 낚시에서만 7일·30일·영구로 나온다 (protocol seaFarm.ts FARM_GEAR · web lib/raft/gear) */
  farm?: true;
  /**
   * 11/22 골목 붕어빵 수레 한정 (이스터에그): 상점·계절 보따리상·상자·관리자 선물 목록에 없고, 밤에 가끔 나오는 수레에서만 영구로 산다 (web lib/bungeo).
   * 영구 값 = price × 영구 배율 (꾸미기 점수도 같은 셈 — BUNGEO_PRICES)
   */
  alley?: true;
  /**
   * 11/28 비밀 수레 「밤의 셀렉트숍」 한정 (이스터에그 둘째): 상점·계절 보따리상·상자·물에 빠진 꾸미기·유령선·출석·관리자 선물 어디에도 없고,
   * 수레에서만 영구로 산다 (판매처는 아직 없음 — 운영자 시안 대기). price = 영구 값 ÷ 4 (꾸미기 점수도 같은 셈 — selectPrice)
   */
  select?: true;
  /** 11/28 셀렉트숍 코디 한 벌 id (SELECT_SETS — 한 벌 덤 칭호 + 세트 연출) */
  selectSet?: string;
  /**
   * 12/12 하이엔드 코디: 그 맵의 부티크에서만 영구로 산다 (sea = 바닷가 마리나 선박용품점 창구 「마리나 부티크」, camp = 캠핑장 좌대 매표소 「트레일 부티크」 — web lib/boutique).
   * 상점·보따리상·상자·물에 빠진 꾸미기·유령선·출석·관리자 일반 선물 목록에 없다. price = 영구 값 ÷ 4 (boutiquePrice). 세트 효과 없음
   */
  boutique?: "sea" | "camp";
  /** 12/12 하이엔드 코디 한 벌 id (BOUTIQUE_SETS — 부티크 창에서 묶음으로 보여 줄 뿐, 덤은 없다) */
  boutiqueSet?: string;
  /** 12/17 마을 「반짝 공방」(반짝 씨) 전용 말풍선 테마: 상점·보따리상·상자 목록에 없고 공방에서만 영구로 산다 (web lib/sparkShop). price = 영구 값 그대로. 되팔 수 없다 */
  spark?: true;
  /** 11/22 붕어빵 수레 코디 한 벌 id (ALLEY_SETS — 한 벌 덤 칭호. 계절 보따리상 세트와 같은 틀이지만 그 노점에선 안 판다) */
  alleySet?: string;
  /**
   * 11/19 계절 한정 세트 id (예: "snow-commute"): 잡화점 목록에 없고, 기간 한정 노점 「계절 보따리상」에서만 판다 (web lib/seasonShop).
   * 하루권·영구 값은 seasonPrice, 한 벌 덤(칭호·꾸미기 점수·연출)은 SEASON_SETS
   */
  seasonSet?: string;
  /**
   * 11/19 「멍냥 분양소」(동물원 옆) 전용 품종 펫: 잡화점 목록에 없고 동물원 사육사(ZOO_PETS)도 팔지 않는다.
   * 동물원 펫처럼 영구로만 산다 (값 = price — MUNGNYANG_PETS · mungnyangPetPrice). 꾸미기 점수는 동물원 펫과 같이 price ÷ PET_PRICE_UP
   */
  petShop?: "mungnyang";
  /** 11/15 수집 의뢰 보상 등급 (프리미엄 외형 등급과 같은 색·연출: 일반·고급·희귀·전설) */
  grade?: "common" | "fine" | "rare" | "legend";
  /** kind = "unlock": 여는 것 (emo = 의뢰 이모티콘 묶음 QUEST_EMO_IDS, body = 외형 body) */
  unlock?: "emo" | "body";
  /** unlock = "body"일 때 여는 몸 id (constants QUEST_BODIES) */
  body?: string;
  /**
   * 11/22 입은 꾸미기 염색(모자·목·옷 칸)을 받지 않는 꾸미기. 머리·목·등 꾸미기는 기본으로 모두 염색되고, 색을 바꾸면 안 되는 것만
   * 카탈로그 줄에 noDye: true를 단다 (isDyeableCosmetic). 지금은 붙인 꾸미기가 없다
   */
  noDye?: true;
};

export const COSMETIC_DURATION_MS = DAY;
export const DECOR_DURATION_MS = 7 * DAY;
export const MAX_DECOR_PER_GRAVE = 3;

/** 캐릭터 꾸미기 줄 [id, 부위, 이름, 설명, 가격] → ItemDef (지속 시간은 모두 24시간) */
function cosmetics(rows: readonly (readonly [string, CosmeticSlot, string, string, number])[]): ItemDef[] {
  return rows.map(([id, slot, name, desc, price]) => ({ id, kind: "cosmetic", slot, name, desc, price, durationMs: COSMETIC_DURATION_MS }));
}

/** 12월 크리스마스 이벤트 꾸미기 등급 (선물상자에서 나올 때의 색·연출. 확률은 web lib/xmas/box.ts XMAS_BOX_TABLE) */
const XMAS_GRADES: Readonly<Record<string, NonNullable<ItemDef["grade"]>>> = {
  xm_bells: "common",
  xm_name: "common",
  xm_scarf: "fine",
  xm_cane: "fine",
  xm_plate: "fine",
  xm_crown: "rare",
  xm_snow: "rare",
  xm_cape: "rare",
  xm_deer: "legend",
  xm_sleigh: "legend",
};

/** 11/19 계절 한정 세트 꾸미기 등급 (코디 기획안 사다리: 입문 = 일반 · 보통 = 고급 · 고급 = 희귀 · 한정 대표 = 전설) */
const SEASON_GRADES: Readonly<Record<string, NonNullable<ItemDef["grade"]>>> = {
  sc_earflap: "fine",
  sc_padding: "rare",
  sc_goguma: "common",
  sc_breath: "fine",
  sc_snowduck: "rare",
  si_elfhat: "fine",
  si_sack: "legend",
  si_cookie: "common",
  si_bulbs: "fine",
  si_wrap: "fine",
  // 11/20 나머지 여섯 벌도 계절 보따리상에서 (운영자 결정)
  of_antenna: "fine",
  of_a4wings: "rare",
  of_drink: "common",
  of_postit: "fine",
  of_blueglow: "common",
  gk_moonwreath: "rare",
  gk_firefly: "fine",
  gk_stonepack: "rare",
  gk_fadesteps: "fine",
  gk_owl: "legend",
  sm_jobawi: "rare",
  sm_saekdong: "fine",
  sm_pouch: "common",
  sm_magpie: "legend",
  sm_saekname: "fine",
  vc_heartband: "fine",
  vc_chocobox: "fine",
  vc_letters: "rare",
  vc_chocosteps: "common",
  vc_envelope: "fine",
  sp_buckethat: "fine",
  sp_matpack: "fine",
  sp_gimbap: "common",
  sp_sprouts: "fine",
  sp_bee: "rare",
  sd_headband: "common",
  sd_baton: "common",
  sd_flag: "fine",
  sd_dash: "fine",
  // 11/20 새 다섯 벌 (12/26 ~ 1/23 출시, 코디 기획안 시안 값 그대로)
  ye_tiehead: "fine",
  ye_mic: "common",
  ye_tambo: "fine",
  ye_tipsy: "fine",
  ye_raccoon: "rare",
  su_beanie: "fine",
  su_pack: "rare",
  su_flask: "common",
  su_sunrise: "fine",
  su_goat: "legend",
  rs_band: "common",
  rs_shake: "common",
  rs_gymbag: "rare",
  rs_planner: "fine",
  rs_day3: "fine",
  ic_earmuff: "fine",
  ic_rod: "common",
  ic_icebox: "rare",
  ic_hotpack: "fine",
  ic_penguin: "rare",
  fr_icicle: "rare",
  fr_cloak: "legend",
  fr_rime: "fine",
  fr_icename: "fine",
  fr_snowbun: "rare",
};

/** 12/5 동료 물고기 [종, 이름, 설명, 색 이름 4개] (web lib/deep/mates MATE_FISH와 같다 — mates.test가 본다) */
export const MATE_FISH_ROWS: readonly (readonly [string, string, string, readonly [string, string, string, string]])[] = [
  ["sardine", "결재 서류 정어리", "결재 올리러 가다 바다로 흘러온 서류예요. 떨어진 보상 줍는 범위 +20%.", ["기본", "산호빛", "금빛", "보랏빛"]],
  ["jelly", "형광펜 해파리", "중요한 데만 칠하다 온몸이 형광이 됐어요. 밤에 내 주변이 은은하게 밝아져요.", ["기본", "분홍 형광", "하늘 형광", "보라 형광"]],
  ["angler", "야근 초롱아귀", "불 끄고 퇴근하는 법을 아직 몰라요. 심해 잠수 시작 산소 +5.", ["기본", "새벽 남색", "심해 청록", "와인빛"]],
  ["seahorse", "출근길 해마", "사원증은 목에, 지각은 0번이에요. 마을 이동 속도 +3%.", ["기본", "산호빛", "물빛", "연둣빛"]],
  ["turtle", "정년퇴임 바다거북", "꽃다발 들고 마지막 출근 중이에요. 받는 피해 −2% (심해 구역에서만).", ["기본", "물빛", "단풍빛", "보랏빛"]],
];
/** 동료 물고기 아이템인지 (mf_*) */
export const isMateFishItem = (id: unknown): boolean => typeof id === "string" && /^mf_[a-z]+(?:_c[1-3])?$/.test(id) && byId.get(id)?.slot === "mate";

export const SHOP_KINDS: readonly ItemKind[] = ["cosmetic", "graveStyle", "dye"];

/**
 * 12/18 잡화점 꾸미기 값 올리기 (운영자): 아래 표에 적힌 값(= tierPrice, 올리기 전 24시간 이용권 값)에서
 *  - 200P 이하(싼 것) ×3 · 210~480P ×2.5 (10P 단위) — 단 「600P + 200P 넘는 만큼」보다 싸지지 않게 (220P가 550P로 200P짜리 600P보다 싸지던 역전 막기)
 *  - 500P 이상(겨울 출근룩) ×2 — 대표님 코트가 1,200P 모자·날개와 같아지던 것 정리 (600~1,200 → 1,200~2,400P, 순서 그대로)
 *  - 상점에서 파는 캐릭터 꾸미기만 (이벤트·보상·한정·반짝 공방은 그대로). 영구 = ×PERMANENT_MULTIPLIER, 되팔기 = 영구의 30%라 함께 오른다
 * tierPrice는 드롭·출석 보상 가격대처럼 「값으로 등급을 나누던 곳」이 예전과 같은 후보를 고르게 남겨 둔다.
 */
export function raisedShopPrice(price: number): number {
  if (price <= 200) return price * 3;
  if (price <= 480) return Math.max(Math.round((price * 2.5) / 10) * 10, 600 + (price - 200));
  return price * 2;
}
/**
 * 12/18 계절 보따리상(기간 한정 코디) 값 ×1.5 (잡화점보다 덜): 하루권 10P 단위 · 펫(영구 값) 100P 단위.
 * 올리기 전 값은 tierPrice로 남겨 꾸미기 점수·랭킹은 그대로. 계절 한정은 되팔 수 없어 차익이 없다
 */
export const SEASON_PRICE_UP = 1.5;
export function raisedSeasonPrice(price: number, pet: boolean): number {
  const unit = pet ? 100 : 10;
  return Math.round((price * SEASON_PRICE_UP) / unit) * unit;
}
function raiseSeasonPrices(items: ItemDef[]): ItemDef[] {
  return items.map((it) => (it.seasonSet ? { ...it, price: raisedSeasonPrice(it.price, it.slot === "pet"), tierPrice: it.price } : it));
}
function raiseShopPrices(items: ItemDef[]): ItemDef[] {
  return items.map((it) => (it.kind === "cosmetic" && it.slot && isShopListed(it) && raisedShopPrice(it.price) !== it.price ? { ...it, price: raisedShopPrice(it.price), tierPrice: it.price } : it));
}
/** 값으로 등급을 나누는 곳(드롭·출석 보상 후보)이 쓰는 값: 12/18 올리기 전 값 */
export const tierPriceOf = (it: Pick<ItemDef, "price" | "tierPrice">): number => it.tierPrice ?? it.price;

export const ITEMS: readonly ItemDef[] = raiseSeasonPrices(raiseShopPrices([
  { id: "fw_small", kind: "firework", name: "작은 폭죽", desc: "밤하늘에 한 발. 채널 모두가 함께 봐요.", price: 60, power: 1 },
  { id: "fw_fountain", kind: "firework", name: "분수 폭죽", desc: "발밑에서 금빛 불티가 솟구쳐요. 탕비실 커피 머신보다 화끈하게.", price: 80, power: 1 },
  { id: "fw_ring", kind: "firework", name: "고리 폭죽", desc: "청록 고리가 동그랗게 퍼져요. 회의실 원형 테이블 같은 평화.", price: 100, power: 1 },
  { id: "fw_heart", kind: "firework", name: "하트 폭죽", desc: "하트 모양으로 퍼지는 분홍 불꽃.", price: 120, power: 2 },
  { id: "fw_twinring", kind: "firework", name: "고리 두 겹 폭죽", desc: "비스듬한 분홍 고리 안에 청록 고리가 한 겹 더. 토성이 놀러 왔어요.", price: 130, power: 2 },
  { id: "fw_star", kind: "firework", name: "별 폭죽", desc: "노란 오각별이 반짝. 이번 달 고과는 별 다섯 개.", price: 140, power: 2 },
  { id: "fw_butterfly", kind: "firework", name: "나비 폭죽", desc: "보랏빛 나비가 날개를 활짝 펴요. 퇴근길 발걸음처럼 가볍게.", price: 150, power: 2 },
  { id: "fw_snow", kind: "firework", name: "눈꽃 폭죽", desc: "여섯 갈래 눈꽃이 피고 가지 끝이 반짝여요.", price: 160, power: 2 },
  { id: "fw_spiral", kind: "firework", name: "나선 폭죽", desc: "불꽃이 빙글빙글 돌며 풀려요. 결재 라인처럼 돌고 돌아.", price: 170, power: 2 },
  { id: "fw_strobe", kind: "firework", name: "별빛 점멸 폭죽", desc: "흩어진 불티가 멈춰 서서 저마다 깜빡여요. 야근하는 사무실 창문처럼.", price: 180, power: 2 },
  { id: "fw_triple", kind: "firework", name: "삼연발 폭죽", desc: "세 발이 연달아 터져요.", price: 200, power: 3 },
  { id: "fw_chameleon", kind: "firework", name: "색바꿈 국화", desc: "꼬리를 끌며 빨갛게 퍼지다가 중간에 초록으로 바뀌어요.", price: 210, power: 3 },
  { id: "fw_willow", kind: "firework", name: "버드나무 폭죽", desc: "금빛 가지가 축 늘어지며 오래 남아요. 금요일 오후의 어깨처럼.", price: 220, power: 3 },
  { id: "fw_glitter", kind: "firework", name: "금가루 폭죽", desc: "반짝이는 금가루가 천천히 흩날리며 내려와요. 성과급도 이렇게 내리면 좋겠어요.", price: 230, power: 3 },
  { id: "fw_crossette", kind: "firework", name: "이중 폭발", desc: "한 번 터지고, 그 끝에서 또 터져요. 회식 2차처럼.", price: 240, power: 3 },
  { id: "fw_palm", kind: "firework", name: "야자수 폭죽", desc: "금빛 줄기 끝에서 초록 잎이 휘어져 내려요. 마음만은 휴양지.", price: 250, power: 3 },
  { id: "fw_smile", kind: "firework", name: "스마일 폭죽", desc: "하늘에 웃는 얼굴이 떠요. 월급날 표정 그대로.", price: 280, power: 3 },
  { id: "fw_tower", kind: "firework", name: "3단 불꽃탑", desc: "한 자리에서 세 발이 점점 높이, 점점 크게 터져요.", price: 290, power: 3 },
  { id: "fw_waterfall", kind: "firework", name: "폭포 폭죽", desc: "불꽃 줄에서 은빛 불티가 커튼처럼 쏟아져요.", price: 300, power: 3 },
  { id: "fw_big", kind: "firework", name: "대형 폭죽", desc: "화면을 가득 채우는 커다란 불꽃.", price: 380, power: 4 },
  { id: "fw_meteor", kind: "firework", name: "별똥별", desc: "하늘을 가로지르는 별똥별 비가 쏟아져요.", price: 260, power: 3 },
  { id: "fw_letter", kind: "firework", name: "글자 폭죽", desc: "내 이름이 불꽃 글자로 떠올라요.", price: 320, power: 3 },
  { id: "fw_grand", kind: "firework", name: "밤하늘 피날레", desc: "채널 하늘 전체를 몇 초 동안 수놓아요.", price: 740, power: 5 },
  // 11/20 새 폭죽: 터지는 방식이 저마다 다르다 (web game/world/fwShapes)
  { id: "fw_crackle", kind: "firework", name: "반짝 팝콘", desc: "퍼진 불티가 타닥타닥 연달아 또 터져요. 전자레인지 앞 탕비실 소리 그대로.", price: 185, power: 2 },
  { id: "fw_emoji", kind: "firework", name: "하늘 이모티콘", desc: "^^·하트·별 중 하나가 픽셀 불꽃으로 떠요. 메신저 답장은 이걸로 갈음해요.", price: 190, power: 2 },
  { id: "fw_parachute", kind: "firework", name: "낙하산 별", desc: "작은 별들이 둥실 떠서 아주 천천히 내려와요. 퇴근 10분 전 시계처럼 느긋하게.", price: 195, power: 2 },
  { id: "fw_whistle", kind: "firework", name: "휘슬 로켓", desc: "휘이익 소리를 내며 지그재그로 오르다 펑. 부장님 호출보다 먼저 들려요.", price: 215, power: 3 },
  { id: "fw_fish", kind: "firework", name: "물고기 떼", desc: "터진 불티가 꼬물꼬물 헤엄치듯 흩어져요. 점심시간 직원들처럼 사방으로.", price: 235, power: 3 },
  { id: "fw_pinwheel", kind: "firework", name: "회전 바람개비", desc: "공중에서 빙글빙글 돌며 불티를 뿌려요. 결재판 돌리는 속도로.", price: 255, power: 3 },
  { id: "fw_rainbow", kind: "firework", name: "무지개 아치", desc: "일곱 빛깔 띠가 하늘에 아치를 그려요. 야근 끝에도 무지개는 떠요.", price: 270, power: 3 },
  { id: "fw_kiku", kind: "firework", name: "국화 겹꽃", desc: "꼬리 끄는 큰 국화 안에 다른 색 꽃술이 한 겹 더. 여의도 그 국화예요.", price: 285, power: 3 },
  { id: "fw_cascade", kind: "firework", name: "연쇄 국화", desc: "큰 꽃이 진 자리에서 작은 국화가 네 송이 더 피어요. 회의가 회의를 낳듯이.", price: 305, power: 3 },
  { id: "fw_fountainrow", kind: "firework", name: "분수 다섯 줄", desc: "발밑 좌우로 분수 다섯 개가 차례로 솟아요. 출근 도장처럼 줄줄이.", price: 310, power: 3 },
  { id: "fw_aurora", kind: "firework", name: "오로라 커튼", desc: "밤하늘 위쪽에 초록·보라 빛 띠가 일렁여요. 채널 모두의 하늘에 걸려요.", price: 340, power: 3 },
  { id: "fw_kamuro", kind: "firework", name: "왕관 버드나무", desc: "금빛 가지가 왕관처럼 퍼졌다가 반짝이며 아주 천천히 내려앉아요.", price: 420, power: 4 },
  { id: "fw_niagara", kind: "firework", name: "나이아가라", desc: "하늘에 금빛 줄이 길게 그어지고 불티가 폭포처럼 쏟아져요. 화면 끝에서 끝까지.", price: 460, power: 4 },
  // 11/20 광역 불꽃쇼: 채널 모두의 하늘 전체에서 정해진 순서로. 한 채널에 한 번에 하나 (실시간 서버가 막는다)
  { id: "fw_town", kind: "firework", name: "동네 불꽃 한마당", desc: "15초 동안 동네 하늘 끝에서 끝까지 불꽃이 차례로 올라가요. 채널 모두가 같이 봐요.", price: 900, power: 5 },
  { id: "fw_hangang", kind: "firework", name: "한강 불꽃쇼", desc: "35초짜리 여의도급 불꽃쇼. 일제 발사부터 나이아가라, 금빛 피날레까지 채널 하늘 전체를 덮어요.", price: 2000, power: 5 },

  { id: "hat_straw", kind: "cosmetic", slot: "head", name: "밀짚모자", desc: "여름휴가 계획만 세 번 세웠다.", price: 80, durationMs: COSMETIC_DURATION_MS },
  { id: "hat_cat", kind: "cosmetic", slot: "head", name: "고양이 귀", desc: "쫑긋.", price: 100, durationMs: COSMETIC_DURATION_MS },
  { id: "hat_flower", kind: "cosmetic", slot: "head", name: "꽃 머리핀", desc: "헌화하다 하나 꽂았어요.", price: 80, durationMs: COSMETIC_DURATION_MS },
  { id: "hand_lantern", kind: "cosmetic", slot: "hand", name: "손등불", desc: "내 주변이 더 환해져요.", price: 120, durationMs: COSMETIC_DURATION_MS },
  { id: "aura_firefly", kind: "cosmetic", slot: "aura", name: "반딧불 오라", desc: "반딧불이 졸졸 따라와요.", price: 140, durationMs: COSMETIC_DURATION_MS },
  { id: "neck_scarf", kind: "cosmetic", slot: "neck", name: "빨간 목도리", desc: "밤바람이 차요.", price: 60, durationMs: COSMETIC_DURATION_MS },
  { id: "hat_halo", kind: "cosmetic", slot: "head", name: "후광", desc: "머리 위에 은은한 빛의 고리.", price: 160, durationMs: COSMETIC_DURATION_MS },
  { id: "back_wings", kind: "cosmetic", slot: "pack", name: "작은 날개", desc: "등에서 파닥이는 유령 날개.", price: 180, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_ghost", kind: "cosmetic", slot: "pet", name: "그림자 유령 친구", desc: "작은 그림자 유령이 졸졸 따라와요.", price: 1300, durationMs: COSMETIC_DURATION_MS },
  { id: "feet_flowers", kind: "cosmetic", slot: "feet", name: "발자국 꽃", desc: "걷는 자리마다 작은 꽃이 피어요.", price: 140, durationMs: COSMETIC_DURATION_MS },
  { id: "aura_fog", kind: "cosmetic", slot: "aura", name: "안개 망토", desc: "발밑에 푸른 안개가 일렁여요.", price: 120, durationMs: COSMETIC_DURATION_MS },

  // ── F8 캐릭터 꾸미기 추가분 (11/12): 사무실·일상 이름. 시트에 그려지는 것(머리·목·손·배낭·망토)과
  //    따로 붙는 연출(우산·풍선·날개·발자국·오라·펫)은 web game/sprites/avatarGear.ts · cosmeticFx.ts 참고
  ...cosmetics([
    // 머리
    ["hat_beanie", "head", "털 비니", "안 감은 머리를 감쪽같이 숨겨 줘요.", 80],
    ["hat_headphones", "head", "노이즈캔슬링 헤드폰", "팀장님 목소리만 골라서 막아 줘요. (아마도)", 160],
    ["hat_crown", "head", "작은 왕관", "오늘만큼은 내가 이 구역 대표.", 480],
    ["hat_ribbon", "head", "리본 머리띠", "회식 2차 노래방에서 받은 거예요.", 80],
    ["hat_party", "head", "고깔모자", "누군가의 생일. 케이크는 이미 없어요.", 100],
    ["hat_glasses", "head", "뿔테 안경", "엑셀 셀이 한 칸 더 잘 보여요.", 80],
    ["hat_wizard", "head", "마법사 모자", "엑셀 매크로를 쓸 줄 알면 다 마법사.", 240],
    ["hat_cap", "head", "체육대회 모자", "회사 체육대회 기념품. 팀 색깔은 파랑.", 80],
    ["hat_sprout", "head", "새싹 머리핀", "물 주면 자랄지도 몰라요.", 60],
    // 목
    ["neck_tie", "neck", "넥타이", "금요일엔 살짝 풀어도 돼요.", 80],
    ["neck_badge", "neck", "사원증 목걸이", "삑. 출입이 허가되었습니다.", 60],
    ["neck_bowtie", "neck", "나비넥타이", "결혼식 하객 모드 켜짐.", 100],
    ["neck_bell", "neck", "방울 목걸이", "어디 있는지 다 들켜요. 땡그랑.", 80],
    ["neck_lei", "neck", "꽃 목걸이", "휴가 사진에서만 본 그 목걸이.", 120],
    // 손
    ["hand_coffee", "hand", "아이스 아메리카노", "얼음이 다 녹을 때까지 회의 중.", 60],
    ["hand_umbrella", "hand", "편의점 우산", "비 오는 날 회사 앞에서 산 그 우산. 집에 일곱 개 있어요.", 120],
    ["hand_briefcase", "hand", "서류 가방", "안에는 점심 도시락뿐.", 100],
    ["hand_phone", "hand", "스마트폰", "알림 99+. 안 읽은 척하는 중.", 80],
    ["hand_lantern_blue", "hand", "도깨비 등롱", "푸르스름한 불빛이 흔들흔들. 주변도 환해져요.", 180],
    ["hand_balloon", "hand", "풍선", "창립기념일에 받은 풍선. 바람 따라 둥실.", 100],
    // 등
    ["back_backpack", "pack", "출근 배낭", "노트북, 충전기, 그리고 한 줌의 희망.", 100],
    ["back_cape", "pack", "퇴근 망토", "6시 정각, 망토를 휘날리며 퇴근.", 160],
    ["back_wings_bat", "pack", "박쥐 날개", "야근 사흘째에 돋아났어요.", 200],
    ["back_wings_butterfly", "pack", "나비 날개", "봄바람 타고 출근하는 날개.", 320],
    // 발
    ["feet_prints", "feet", "발도장", "지나간 자리마다 콩콩 발자국.", 60],
    ["feet_puddle", "feet", "첨벙 장화", "맑은 날에도 걸음마다 첨벙첨벙.", 100],
    ["feet_sparkle", "feet", "반짝이 운동화", "새로 산 운동화라서 반짝반짝.", 160],
    ["feet_leaves", "feet", "낙엽 산책", "바스락바스락, 가을 출근길.", 80],
    ["feet_hearts", "feet", "하트 발자국", "월급날의 발걸음.", 120],
    // 오라
    ["aura_sparkle", "aura", "반짝이 오라", "첫 출근 날의 반짝이는 기분.", 140],
    ["aura_snow", "aura", "나만의 눈", "내 머리 위에만 펑펑 내리는 눈.", 160],
    ["aura_petals", "aura", "벚꽃 바람", "벚꽃 엔딩이 흘러나올 것 같아요.", 180],
    ["aura_raincloud", "aura", "월요병 먹구름", "머리 위에만 보슬보슬. 월요일 아침의 시각화.", 120],
    ["aura_notes", "aura", "흥얼흥얼 음표", "이어폰 없이도 흥얼흥얼.", 120],
    ["aura_zzz", "aura", "회의 시간 졸음", "회의만 시작하면 머리 위로 Zzz.", 80],
    // 펫
    ["pet_cat", "pet", "사무실 고양이", "키보드 위가 제일 따뜻하대요.", 1800],
    ["pet_duck", "pet", "고무 오리", "디버깅 상담 전문 오리. 말없이 들어 줘요.", 900],
    ["pet_slime", "pet", "말랑 슬라임", "말랑말랑. 스트레스 볼 대용.", 900],
    ["pet_bird", "pet", "참새", "어깨에 앉고 싶어서 졸졸 날아와요.", 1100],
    ["pet_wisp", "pet", "도깨비불 친구", "푸른 불꽃이 둥실둥실 따라와요.", 1400],
    ["pet_dog", "pet", "퇴근 강아지", "퇴근하면 제일 먼저 반겨 주는 친구.", 1800],
  ]),
  // ── 캐릭터 꾸미기 추가분 2 (11/12): 부위마다 5~6종. 그림은 avatarGear.ts(머리·목·손·등 시트) · cosmeticFx.ts(날개·발자국·오라) ──
  ...cosmetics([
    // 머리
    ["hat_beret", "head", "베레모", "디자인팀 막내의 상징. 시안은 백 번째.", 120],
    ["hat_hardhat", "head", "안전모", "현장 점검 나왔습니다. 안전제일!", 100],
    ["hat_chef", "head", "요리사 모자", "구내식당 셰프님께 잠깐 빌려 왔어요.", 140],
    ["hat_horns", "head", "도깨비 뿔", "마감 사흘 전부터 슬슬 돋아나요.", 180],
    ["hat_santa", "head", "산타 모자", "연말 파티 사회는 결국 내 차지.", 200],
    // 목
    ["neck_collar", "neck", "셔츠 깃", "목 위만 보면 완벽한 출근룩.", 60],
    ["neck_whistle", "neck", "호루라기", "체육대회 심판은 늘 신입 몫.", 80],
    ["neck_camera", "neck", "목걸이 카메라", "워크숍 사진 담당. 정작 내 사진은 없어요.", 160],
    ["neck_pearl", "neck", "진주 목걸이", "돌잔치 하객룩 완성.", 200],
    ["neck_medal", "neck", "금메달", "이달의 사원. 진짜예요.", 300],
    // 손
    ["hand_donut", "hand", "도넛", "탕비실 마지막 도넛. 눈치 싸움 승리.", 60],
    ["hand_clipboard", "hand", "결재판", "결재 부탁드립니다… (세 번째)", 80],
    ["hand_mic", "hand", "마이크", "회식 2차 노래방 마이크 독점.", 120],
    ["hand_bouquet", "hand", "꽃다발", "승진 축하 꽃다발. 남의 거 아니에요.", 160],
    ["hand_wand", "hand", "요술봉", "야근을 없애 주는 요술봉. (효과는 아직)", 240],
    // 등
    ["back_shell", "pack", "거북 등껍질", "느긋하게, 그래도 지각은 안 하게.", 140],
    ["back_guitar", "pack", "통기타", "퇴근 후엔 밴드 동아리 기타리스트.", 200],
    ["back_jetpack", "pack", "제트팩", "지각 1분 전 비상 출근용.", 360],
    ["back_wings_angel", "pack", "천사 날개", "칼퇴를 허락받은 자의 날개.", 400],
    ["back_wings_dragon", "pack", "용 날개", "결재 반려 세 번이면 돋아나요.", 480],
    // 발
    ["feet_snowprints", "feet", "눈 발자국", "첫눈 온 날 출근길, 뽀득뽀득.", 80],
    ["feet_paws", "feet", "젤리 발도장", "고양이 발바닥 젤리 도장, 꾹꾹.", 100],
    ["feet_bubbles", "feet", "비눗방울 걸음", "걸을 때마다 퐁퐁.", 120],
    ["feet_confetti", "feet", "색종이 걸음", "퇴근길이 매일 축하 파티.", 160],
    ["feet_coins", "feet", "짤랑 동전", "주머니에 구멍이 났어요. 월급날 한정.", 240],
    ["feet_stars", "feet", "별가루 걸음", "밟는 곳마다 별이 반짝.", 300],
    // 오라
    ["aura_steam", "aura", "커피 김", "카페인 충전 완료. 머리에서 김이 모락모락.", 100],
    ["aura_bubbles", "aura", "비눗방울 오라", "머리 위로 비눗방울이 둥실둥실.", 120],
    ["aura_leaves", "aura", "낙엽 비", "내 머리 위에만 가을.", 140],
    ["aura_hearts", "aura", "하트 뿅뿅", "사내 연애 들킴.", 180],
    ["aura_ghosts", "aura", "꼬마 유령 친구들", "꼬마 유령들이 머리 둘레를 빙글빙글.", 300],
    ["aura_money", "aura", "보너스 비", "성과급이 들어왔어요! (꿈)", 480],
  ]),
  // ── 닉네임 꾸미기 (11/14): 이름 글자(nameColor)와 이름표 바탕판(namePlate)은 다른 부위라 함께 낄 수 있다.
  //    값은 같은 등급 꾸미기와 비슷하게: 단색(80~100) < 그라데이션(140~200) < 빛나고 움직이는 이름(300~420), 바탕판은 종류별(100~240).
  //    다른 꾸미기처럼 24시간 이용권·영구 소장(×PERMANENT_MULTIPLIER) 둘 다 상점에서 판다. 색·그림은 web lib/nameStyle.ts.
  //    id가 짧은 까닭: 착용 증서(look)에 실린다 — 옛 실시간 서버의 착용 증서 상한(400자)·소켓 메시지 상한(512바이트) 참고
  ...cosmetics([
    // 단색 (밤·낮 모두 잘 읽히는 밝기)
    ["nc_sakura", "nameColor", "벚꽃 분홍 이름", "이름이 벚꽃잎처럼 분홍빛으로 물들어요.", 80],
    ["nc_sky", "nameColor", "하늘색 이름", "맑은 날 점심시간 하늘색.", 80],
    ["nc_mint", "nameColor", "민트 이름", "민트초코처럼 호불호 없는 산뜻한 민트.", 80],
    ["nc_lemon", "nameColor", "레몬 이름", "졸린 오후를 깨우는 레몬빛.", 80],
    ["nc_lilac", "nameColor", "라벤더 이름", "은은한 라벤더 향이 날 것 같은 보랏빛.", 80],
    ["nc_orange", "nameColor", "귤빛 이름", "탕비실 귤 바구니에서 막 꺼낸 색.", 80],
    ["nc_silver", "nameColor", "은빛 이름", "달빛 아래 반짝이는 은빛.", 100],
    ["nc_dawn", "nameColor", "새벽 남색 이름", "해 뜨기 직전 새벽하늘의 푸른 남빛. 밤에도 또렷해요.", 100],
    // 그라데이션 (글자마다 색이 이어진다)
    ["ng_sunset", "nameColor", "노을 이름", "퇴근길 노을처럼 귤빛에서 분홍·보랏빛으로 물들어요.", 160],
    ["ng_sea", "nameColor", "바다 이름", "얕은 물빛에서 깊은 바다색으로 이어져요.", 160],
    ["ng_aurora", "nameColor", "오로라 이름", "초록·청록·보랏빛이 이어지는 밤하늘 오로라.", 200],
    ["ng_peach", "nameColor", "복숭아 이름", "말랑한 복숭아빛에서 분홍으로.", 140],
    ["ng_forest", "nameColor", "숲 이름", "새순 연두에서 짙은 숲 초록으로.", 140],
    ["ng_grape", "nameColor", "포도 이름", "청포도에서 거봉까지, 보랏빛으로 익어 가요.", 160],
    // 빛나고 움직이는 이름 (움직임 줄이기 설정이면 멈춘 그림)
    ["nf_glow", "nameColor", "은은한 빛 이름", "이름 둘레가 달빛처럼 은은하게 숨 쉬듯 빛나요.", 300],
    ["nf_rainbow", "nameColor", "흐르는 무지개 이름", "무지개 색이 글자를 따라 천천히 흘러가요.", 420],
    ["nf_stars", "nameColor", "별가루 이름", "이름 둘레에 별가루가 반짝반짝 내려앉아요.", 360],
    ["nf_flame", "nameColor", "불꽃 이름", "글자 끝이 모닥불처럼 일렁여요. 열정 과다 주의.", 400],
    // 이름표 바탕판
    ["np_wood", "namePlate", "나무 팻말", "이름을 나무 팻말에 새겨 걸어요.", 100],
    ["np_ribbon", "namePlate", "리본 이름표", "끝이 갈라진 붉은 리본 위에 이름을.", 120],
    ["np_cloud", "namePlate", "구름 이름표", "몽실몽실 구름 위에 이름이 둥실.", 120],
    ["np_wreath", "namePlate", "꽃 화환 이름표", "작은 꽃들이 이름 둘레를 감싸요.", 160],
    ["np_tomb", "namePlate", "묘비석 이름표", "이 마을다운 작은 묘비석에 이름을 새겨요.", 180],
    ["np_star", "namePlate", "별 이름표", "밤하늘 조각에 별이 콕콕 박힌 이름표.", 240],
  ]),
  // ── 11/15: 말랑 꾸미기 묶음 — 작고 말랑한 동물 친구 느낌(파스텔·동그란 귀·볼터치·점 눈). 다른 꾸미기와 같은 24시간·영구 규칙.
  //    그림: 머리·목·손·등 web game/sprites/cuteGear.ts · 발자국·오라·펫 cuteFx.ts. 펫 둘은 동물원 사육사가 판다 (ZOO_PETS)
  ...cosmetics([
    // 머리
    ["hat_bearband", "head", "말랑 곰 귀 머리띠", "쓰는 순간 결재 서류도 조금 말랑해 보여요.", 100],
    ["hat_mochibun", "head", "찹쌀떡 토끼 모자", "귀가 축 처진 찹쌀떡 토끼. 월요일 아침 컨디션 그대로.", 180],
    ["hat_hamhood", "head", "햄찌 털모자", "볼에 간식을 숨긴 채 회의에 들어가요.", 160],
    ["hat_chicknest", "head", "병아리 둥지", "머리 위 둥지에 병아리가 삐약. 신입 시절의 나.", 140],
    // 목
    ["neck_bib", "neck", "딸기우유 턱받이", "점심 메뉴가 짬뽕인 날의 필수품.", 80],
    ["neck_mochi", "neck", "찹쌀 목도리", "말랑한 크림색 털실 목도리. 분홍 줄무늬는 덤.", 100],
    // 손
    ["hand_bungeo", "hand", "붕어빵", "머리부터 먹을지 꼬리부터 먹을지, 오늘의 최대 고민.", 60],
    ["hand_plush", "hand", "곰돌이 인형", "책상 위 모니터 옆을 지키던 그 곰돌이.", 140],
    ["hand_dango", "hand", "삼색 경단 꼬치", "분홍·하양·연두. 하나씩 아껴 먹어요.", 80],
    // 등
    ["back_bunnybag", "pack", "토끼 백팩", "뒤에서 보면 토끼가 빤히 쳐다봐요.", 180],
    ["back_milkcape", "pack", "딸기우유 망토", "분홍 물방울 망토. 퇴근길이 조금 달콤해져요.", 200],
    // 발
    ["feet_jelly", "feet", "젤리 발자국", "분홍·민트·레몬 젤리 발바닥 도장이 콩콩.", 120],
    ["feet_mochi", "feet", "말랑 찹쌀 걸음", "걸을 때마다 볼 빨간 찹쌀떡이 퐁퐁.", 160],
    // 오라
    ["aura_cotton", "aura", "솜사탕 구름 오라", "분홍·하늘색 솜사탕 구름이 몽실몽실 떠올라요.", 180],
    ["aura_sweets", "aura", "디저트 비", "머리 위로 마카롱·사탕·딸기가 톡톡. 다이어트는 내일부터.", 200],
    // 펫 (동물원 사육사에게서 영구로만 — ZOO_PETS)
    // id가 짧은 까닭: 착용 증서 길이 (옛 실시간 서버 400자 — 부위마다 가장 긴 id보다 길지 않게)
    ["pet_ham", "pet", "꼬마 햄찌", "볼 빵빵한 꼬마 햄스터가 종종걸음으로 따라와요.", 1000],
    ["pet_mochi", "pet", "찹쌀 토끼", "말랑말랑 하얀 토끼가 통통 튀며 따라와요.", 1200],
  ]),
  // ── 11/17 유령선 한정 꾸미기 (토요일 밤 유령선 장터에서만 영구로 — 값 = price × 영구 배율). 그림 web game/sprites/ghostGear.ts ──
  ...cosmetics([
    ["gh_capt", "head", "유령 선장 모자", "녹색 도깨비불이 깃든 낡은 삼각 선장 모자. 유령선에서만 팔아요.", 420],
    ["gh_mist", "aura", "안개 오라", "발치에 바다 안개가 낮게 깔리고 녹색 불씨가 떠다녀요. 유령선에서만 팔아요.", 450],
  ]).map((it): ItemDef => ({ ...it, ghost: true })),
  // ── 11/22 골목 붕어빵 수레 한정 (alley: 밤에 가끔 나오는 붕어빵 수레에서만 영구로 — web lib/bungeo). price = 영구 값 ÷ 4.
  //    그림: 머리·목·손·등 web game/sprites/bungeoGear.ts · 오라·발자국 bungeoFx.ts · 외형 「붕어빵 장수 유령」(vendor)은 avatarCore
  ...cosmetics([
    // 「캠퍼스 후드핏」
    ["kc_cap", "head", "워싱 볼캡", "물 빠진 남색 볼캡에 작은 꽃 자수. 1교시 지각 각이면 일단 눌러 써요.", 1500],
    ["kc_hoodie", "back", "오버핏 후드티", "회색 멜란지 오버핏 후드티. 소매가 손을 다 덮어야 제맛이에요.", 2500],
    ["kc_phones", "neck", "목에 건 헤드폰", "크림색 큰 무선 헤드폰. 안 듣고 목에 걸고만 다녀도 감성이에요.", 1250],
    ["kc_icecoffee", "hand", "얼죽아 컵", "한겨울에도 얼음 가득 아이스 아메리카노. 얼어 죽어도 아이스예요.", 2000],
    ["kc_sneaker", "feet", "운동화 발자국", "걸음마다 하얀 운동화 밑창 자국이 콕콕 찍혀요.", 1250],
  ]).map((it): ItemDef => ({ ...it, alley: true, alleySet: "campus-hoodie", grade: "rare" })),
  ...cosmetics([
    // 「겨울 데이트룩」
    ["kd_beanie", "head", "골지 니트 비니", "오트밀색 골지 비니. 단을 한 번 접어 올려 귀까지 따뜻해요.", 1500],
    ["kd_coat", "back", "캐멀 롱코트", "무릎 아래까지 오는 캐멀 싱글 코트. 주머니에 손 넣고 걸으면 완성이에요.", 2500],
    ["kd_muffler", "neck", "체크 머플러", "빨강 바탕 타탄 체크 머플러. 두 번 감고 한쪽 끝은 길게 늘어뜨려요.", 1250],
    ["kd_bungeo", "hand", "붕어빵 봉투", "갓 구운 붕어빵 세 마리가 든 종이봉투. 김이 모락모락 나요.", 2000],
    ["kd_lights", "aura", "거리 전구 오라", "머리 위로 노란 전구 줄이 늘어져요. 밤에 은은하게 빛나요.", 2000],
  ]).map((it): ItemDef => ({ ...it, alley: true, alleySet: "winter-date", grade: "rare" })),
  ...cosmetics([
    // 낱개 겉옷
    ["kn_cable", "back", "꽈배기 니트", "아이보리 꽈배기 니트에 접은 폴라 목. 할머니가 떠 주신 것 같은 포근함이에요.", 2500],
    ["kn_fleece", "back", "뽀글이 플리스", "양털처럼 뽀글뽀글한 크림 플리스. 밤색 테두리와 가슴 주머니가 포인트예요.", 2500],
  ]).map((it): ItemDef => ({ ...it, alley: true, grade: "rare" })),
  // ── 11/17 테마 꾸미기 묶음 (적은 부위 위주: 등·목·손·발·이름표). 겨울 니트 · 회사원 정장 소품 · 캠핑룩 · 바닷가룩.
  //    다른 꾸미기와 같은 24시간·영구(×4) 규칙. 그림: 등·목·손 web game/sprites/themeGear.ts · 발자국 themeFx.ts · 이름표 lib/nameStyle.ts
  ...cosmetics([
    // 겨울 니트
    ["neck_knit", "neck", "꽈배기 니트 목도리", "할머니 손뜨개 꽈배기 무늬. 출근길 칼바람도 끄떡없어요.", 100],
    ["back_shawl", "pack", "체크 담요 숄", "사무실 의자에 늘 걸려 있던 그 담요. 어깨에 두르면 반차 기분.", 180],
    ["np_knit", "namePlate", "니트 이름표", "포근한 털실 꽈배기 무늬 위에 이름을 떠 넣어요.", 140],
    // 회사원 정장 소품
    ["back_jacket", "pack", "어깨 걸친 재킷", "퇴근길엔 재킷을 어깨에 툭. 넥타이는 이미 주머니 속.", 140],
    ["np_card", "namePlate", "사원증 이름표", "파란 띠 사원증에 이름이 또박또박. 삑, 출입 허가.", 120],
    // 캠핑룩
    ["back_camppack", "pack", "캠핑 배낭", "돌돌 만 침낭을 얹은 큰 배낭. 주말엔 무조건 숲으로.", 160],
    ["neck_bandana", "neck", "등산 반다나", "주황 바탕에 흰 점무늬. 산꼭대기 인증 사진 필수품.", 60],
    ["hand_mug", "hand", "캠핑 머그", "법랑 머그에 코코아가 모락모락. 불멍엔 이게 최고.", 80],
    ["feet_embers", "feet", "모닥불 불씨 걸음", "걸음마다 작은 불씨가 톡톡 튀어 올라요.", 180],
    // 바닷가룩
    ["back_surf", "pack", "서핑보드", "파도 기다리는 중. 일단 메고 다니면 서퍼예요.", 240],
    ["neck_shell", "neck", "조개 목걸이", "바닷가에서 주운 조개를 엮었어요. 파도 소리가 들릴지도.", 100],
    ["hand_icecream", "hand", "아이스크림 콘", "녹기 전에 빨리! 딸기 한 스쿱, 바닐라 한 스쿱.", 60],
    ["feet_sand", "feet", "모래사장 발자국", "모래 위에 콕콕 발자국. 가끔 작은 조개가 빼꼼.", 100],
    ["np_beach", "namePlate", "모래사장 이름표", "따끈한 모래 위에 불가사리와 조개를 콕콕.", 160],
  ]),
  // ── 11/22 잡화점 「옷」 다섯 벌 (옷 칸 — 다른 꾸미기와 같은 24시간·영구(×4)·되팔기 규칙, 염색 기본 가능).
  //    벌마다 윤곽을 바꾸는 큰 특징 하나 (휘날리는 넥타이 · 부푼 점퍼 · 바닥까지 끌리는 가운 · 솟은 가슴판 · 세운 깃). 그림 web game/sprites/shopWearGear.ts
  ...cosmetics([
    ["wr_shirt", "back", "지각 셔츠", "지각 직전 전력 질주 중. 넥타이는 벌써 어깨 너머로 넘어갔어요.", 140],
    ["wr_puffer", "back", "지하철 숏패딩", "빵빵해서 출근 지하철에선 한 사람 반 자리를 차지해요.", 200],
    ["wr_robe", "back", "재택 수면 가운", "재택근무 정장이에요. 바닥까지 끌려서 슬리퍼만 빼꼼 보여요.", 180],
    ["wr_apron", "back", "탕비실 앞치마", "커피 머신 청소 당번의 앞치마. 주머니엔 믹스커피 세 봉이에요.", 120],
    ["wr_coat", "back", "말 걸지 마 코트", "깃을 끝까지 세우면 아무도 말을 안 걸어요.", 220],
  ]),
  // ── 11/29 잡화점 「옷」 겨울 출근룩 여섯 벌 (옷 칸 — wr_*와 같은 24시간·영구(×4)·되팔기 규칙, 능력치 없음, 염색 기본 가능).
  //    값이 오를수록 길이·장식이 늘어난다 (조끼 → 가디건 → 더플·체스터(무릎) → 터틀넥+블레이저 → 발목까지 캐시미어). 그림 web game/sprites/officeWearGear.ts
  //    id가 짧은 까닭: 착용 증서 길이 (옷 칸 가장 긴 id sc_padding 10자보다 길지 않게)
  ...cosmetics([
    ["wo_vest", "back", "판교 패딩 조끼", "셔츠 위에 이것만 걸치면 엘리베이터에서 다들 같은 회사인 줄 알아요.", 600],
    ["wo_cardi", "back", "야근 꽈배기 가디건", "밤 열 시 사무실은 추워요. 소매의 볼펜 자국은 오늘 회의의 흔적이에요.", 700],
    ["wo_duffle", "back", "퇴근길 더플코트", "떡볶이 단추 잠그고 체크 머플러 두르면 퇴근길 발걸음이 가벼워요.", 800],
    ["wo_chester", "back", "출장 체스터 코트", "서류 가방 끈 자국이 비스듬히 남았어요. KTX 첫차 단골이에요.", 900],
    ["wo_turtle", "back", "임원 회의 터틀넥", "검정 터틀넥에 블레이저. 회의실에 들어서면 다들 자세를 고쳐 앉아요.", 1000],
    ["wo_ceo", "back", "대표님 캐시미어 코트", "발목까지 오는 캐시미어 코트는 앞을 열고 입어요. 금단추는 잠근 적이 없어요.", 1200],
  ]),
  // ── 12월 크리스마스 이벤트 한정 (event: 상점 목록에 없고 살 수 없다 — 관리자가 선물함으로 뿌리는 선물상자에서만 영구로).
  //    빨간 벨벳 · 흰 털 · 금빛 · 얼음빛이 한 벌로 이어진다. price = 꾸미기 점수용 가치 (영구 가치 = ×4, 펫도 같은 식)
  //    그림: 머리·목·손·등 web game/sprites/xmasGear.ts · 발자국·오라·펫 xmasFx.ts · 이름 lib/nameStyle.ts. 나올 확률은 web lib/xmas/box.ts XMAS_BOX_TABLE
  //    id가 짧은 까닭: 착용 증서 길이 (부위마다 가장 긴 id보다 길지 않게)
  ...([
    ...cosmetics([
      ["xm_crown", "head", "눈꽃 왕관", "얼음 결정으로 빚은 은빛 왕관. 가운데 눈꽃 보석이 반짝여요. 12월 이벤트 한정.", 360],
      ["xm_scarf", "neck", "리본 목도리", "흰 털 단을 두른 빨간 목도리에 금방울 리본. 걸으면 딸랑. 12월 이벤트 한정.", 160],
      ["xm_cane", "hand", "별 지팡이 사탕", "빨강·하양 줄무늬 지팡이 사탕 끝에 금별이 반짝. 12월 이벤트 한정.", 200],
      ["xm_cape", "pack", "털 달린 빨간 망토", "흰 털 깃과 밑단을 두른 빨간 벨벳 망토. 등에 금실 눈꽃 자수. 12월 이벤트 한정.", 400],
      ["xm_bells", "feet", "썰매 방울 걸음", "걸음마다 금방울이 딸랑, 눈송이가 포슬. 12월 이벤트 한정.", 160],
      ["xm_snow", "aura", "눈송이 오라", "커다란 눈 결정이 몸 둘레를 천천히 돌며 반짝여요. 12월 이벤트 한정.", 400],
      ["xm_deer", "pet", "꼬마 루돌프", "빨간 코가 반짝이는 꼬마 순록. 목에 금방울을 달고 종종 따라와요. 12월 이벤트 한정.", 300],
      ["xm_name", "nameColor", "크리스마스 이름", "빨강·하양·초록으로 물든 이름에 별가루가 반짝. 12월 이벤트 한정.", 200],
      ["xm_plate", "namePlate", "호랑가시 이름표", "눈 덮인 초록 판 양끝에 호랑가시 잎과 빨간 열매. 12월 이벤트 한정.", 240],
      // 타는 펫 (EVENT_RIDES — 속도 1.3, 가장 빠른 사슴 1.35보다 느리다). 그림 web game/sprites/mountArt.ts
      ["xm_sleigh", "pet", "루돌프 썰매", "꼬마 루돌프가 끄는 빨간 나무 썰매. 뒤칸엔 선물 자루가 한가득이에요. 12월 이벤트 한정. (타고 다닐 수 있어요)", 700],
    ]).map((it): ItemDef => ({ ...it, grade: XMAS_GRADES[it.id] })),
    // 선물상자: 받으면 가방(소모품)에 들어가고 [열기]로 연다 (web /api/xmas/open — 무엇이 나올지는 서버가 정한다)
    { id: "xm_box", kind: "box", grade: "rare", name: "크리스마스 선물상자", desc: "금빛 리본으로 묶은 빨간 상자. 열면 크리스마스 한정 꾸미기 하나가 나와요.", price: 0 },
  ] satisfies ItemDef[]).map((it): ItemDef => ({ ...it, event: true })),
  // ── 11/19 계절 한정 세트 (seasonSet: 잡화점 목록에 없고, 기간 한정 노점 「계절 보따리상」에서만 판다 — SEASON_SETS).
  //    price = 하루권 값 (영구 = ×4, 펫은 하루권 없이 price가 곧 영구 값 — seasonPrice). 꾸미기 점수는 다른 꾸미기와 같은 공식.
  //    그림: 머리·목·손·등 web game/sprites/seasonSetGear.ts · 오라·발자국·펫·세트 덤 연출 seasonSetFx.ts · 이름표 lib/nameStyle.ts
  ...cosmetics([
    // 「첫눈 출근길」 (겨울)
    ["sc_earflap", "head", "귀달이 털모자", "귀를 폭 덮는 털 귀달이에 방울까지. 부장님 잔소리도 반쯤 막아 줘요.", 400],
    ["sc_padding", "back", "무릎까지 롱패딩", "출근길 정류장의 국룰. 지퍼를 끝까지 올리면 아무도 못 알아봐요.", 1200],
    ["sc_goguma", "hand", "군고구마 봉투", "누런 종이봉투에서 김이 모락모락. 손난로 겸 간식이에요.", 150],
    ["sc_breath", "aura", "하얀 입김 오라", "숨 쉴 때마다 하얀 입김이 폴폴. 추운 날 출근 인증이에요.", 300],
    // 펫은 하루권 없이 영구로만 (price = 영구 값, 꾸미기 점수는 동물원 펫처럼 PET_PRICE_UP으로 나눠 센다)
    ["sc_snowduck", "pet", "꼬마 눈오리", "눈오리 집게로 찍어 낸 꼬마 오리예요. 뒤뚱뒤뚱 따라오다 가끔 눈 위에 폭 앉아요.", 5000],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "snow-commute", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「산타 견습 요정」 (크리스마스)
    ["si_elfhat", "head", "견습 요정 모자", "끝에 금방울 달린 초록과 빨강 줄무늬 모자. 수습 기간 석 달째예요.", 450],
    ["si_sack", "pack", "선물 배달 자루", "산타 사무소 물류팀 지급품. 오늘 배송 물량은 묻지 마세요.", 2600],
    ["si_cookie", "hand", "진저브레드 쿠키", "포장하다 하나 슬쩍. 단추는 초코칩이에요.", 120],
    ["si_bulbs", "feet", "꼬마전구 발자국", "걸음마다 알록달록 꼬마전구가 톡톡 켜졌다 꺼져요.", 500],
    ["si_wrap", "namePlate", "선물 포장 이름표", "빨강과 초록 줄무늬 포장지에 금 리본을 묶은 이름표예요.", 350],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "santa-intern", grade: SEASON_GRADES[it.id] })),
  // 11/20 나머지 여섯 벌 (기획안에서 상설·유령선·동물원·미션 보상이던 것도 모두 계절 보따리상 판매로 — 운영자 결정).
  //  기획안에 하루권이 없던 펫 아닌 것(안개 묘지기 넷·체육대회 넷)은 하루권 = 영구 ÷ 4. 펫은 영구로만 (price = 영구 값)
  ...cosmetics([
    // 「야근 요정」 (회사원). 이름 글자 id는 착용 증서 길이 때문에 기획안 of_bluelight 대신 짧게
    ["of_antenna", "head", "형광등 더듬이", "머리띠 끝에 달린 형광등이 깜빡깜빡. 밤 10시가 넘으면 더 밝아져요.", 350],
    ["of_a4wings", "pack", "A4 종이 날개", "이면지를 접어 만든 날개. 집게 두 개로 겨우 붙어 있어요.", 1200],
    ["of_drink", "hand", "에너지 드링크", "번개 무늬 캔. 마시면 날개가 돋는다는 그 음료예요.", 100],
    ["of_postit", "aura", "포스트잇 소용돌이", "할 일 메모가 머리 둘레를 빙글빙글. 다 떼면 퇴근이에요.", 400],
    ["of_blueglow", "nameColor", "블루라이트 이름", "모니터 불빛처럼 푸르게 빛나는 이름이에요.", 200],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "overtime-fairy", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「안개 묘지기」 (기억숲 묘지 마을)
    ["gk_moonwreath", "head", "달맞이꽃 화관", "밤에만 피는 하얀 달맞이꽃을 엮은 화관. 안개 속에서 은은하게 빛나요.", 1200],
    ["gk_firefly", "hand", "반딧불 유리병", "기억숲 반딧불을 잠깐 빌려 담은 병. 아침이면 꼭 놓아줘요.", 600],
    ["gk_stonepack", "pack", "이끼 비석 배낭", "이끼 낀 작은 비석에 끈을 달아 멨어요. 위에 켠 촛불은 바람에도 안 꺼져요.", 1500],
    ["gk_fadesteps", "feet", "흐려지는 발자국", "푸른 발자국이 안개처럼 천천히 사라져요.", 500],
    ["gk_owl", "pet", "등불 부엉이", "눈이 등불처럼 빛나는 유령 부엉이. 밤엔 발밑을 밝혀 줘요.", 12000],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "fog-keeper", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「설날 까치」 (설날)
    ["sm_jobawi", "head", "복 조바위", "검은 비단 조바위에 다홍 술과 금 매듭. 세배하면 덕담이 두 배예요.", 1100],
    ["sm_saekdong", "neck", "색동 목도리", "다섯 빛깔 색동 줄무늬 목도리. 설빔은 목도리부터예요.", 400],
    ["sm_pouch", "hand", "복주머니", "세뱃돈은 아직 0원. 그래도 주머니는 빵빵하게 채워 다녀요.", 180],
    ["sm_magpie", "pet", "까치 친구", "반가운 소식을 물어 오는 까치. 가끔 깡충 뛰며 꼬리를 까딱여요.", 10000],
    ["sm_saekname", "nameColor", "색동 이름", "글자마다 색동 빛깔이 차례로 이어지는 이름이에요.", 300],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "seollal-magpie", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「의리 초콜릿」 (발렌타인)
    ["vc_heartband", "head", "하트 더듬이 머리띠", "통통 튀는 분홍 하트 더듬이. 회의 중에도 흔들려요.", 300],
    ["vc_chocobox", "hand", "의리 초콜릿 상자", "부서 전원 몫을 담은 하트 상자. 받는 사람 이름은 다 적었어요.", 450],
    ["vc_letters", "aura", "러브레터 오라", "분홍 편지봉투가 둥실 떠올라 하트로 열려요.", 1000],
    ["vc_chocosteps", "feet", "녹은 초코 발자국", "걸음마다 초코가 살짝 녹아 하트 자국이 남아요.", 160],
    ["vc_envelope", "namePlate", "편지봉투 이름표", "하트 봉인을 찍은 편지봉투 이름표예요.", 350],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "giri-choco", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「벚꽃 소풍」 (봄)
    ["sp_buckethat", "head", "벚꽃 버킷햇", "벚꽃 무늬를 콕콕 박은 버킷햇. 햇빛도 꽃가루도 막아 줘요.", 350],
    ["sp_matpack", "pack", "돗자리 배낭", "돌돌 만 체크 돗자리를 얹은 배낭. 명당은 일찍 맡아야 해요.", 600],
    ["sp_gimbap", "hand", "김밥 도시락", "꼬마 김밥이 줄줄이 든 도시락. 꼬다리는 내 몫이에요.", 150],
    ["sp_sprouts", "feet", "새싹 걸음", "밟는 자리마다 연두 새싹이 퐁퐁 돋아요.", 400],
    ["sp_bee", "pet", "꼬마 꿀벌", "김밥 냄새를 맡고 따라온 통통한 꿀벌. 붕붕 날다 가끔 머리 위에 앉아요.", 4400],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "spring-picnic", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「사내 체육대회」 (회사원, 네 점 — 펫 없음)
    ["sd_headband", "head", "청팀 머리띠", "이마에 질끈 묶은 파란 머리띠. 끝자락이 바람에 휘날려요.", 200],
    ["sd_baton", "hand", "계주 바통", "마지막 주자에게만 오는 빨간 바통. 떨어뜨리면 큰일 나요.", 150],
    ["sd_flag", "pack", "응원 깃발", "등에 꽂은 청팀 응원 깃발. 부장님이 직접 그린 호랑이예요.", 500],
    ["sd_dash", "feet", "흙먼지 질주", "달릴 때마다 흙먼지가 뽀얗게 일어요.", 400],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "sports-day", grade: SEASON_GRADES[it.id] })),
  // 11/20 새 다섯 벌 (코디 기획안 2차 시안 — 운영자 확정). 12/26부터 토요일마다 한 벌씩, 2주씩 판다 (web lib/seasonShop/schedule COS_RELEASES).
  //  그림: 시트 web game/sprites/seasonSetGear3.ts · 오라·발자국·펫·세트 덤 seasonSetFx3.ts · 이름 글자·이름표 lib/nameStyle.ts
  ...cosmetics([
    // 「송년회 3차」 (회식 끝자락)
    ["ye_tiehead", "head", "넥타이 머리띠", "풀었던 넥타이를 이마에 질끈. 3차부터는 이게 정장이에요.", 350],
    ["ye_mic", "hand", "애창곡 마이크", "금빛 노래방 마이크. 번호만 누르면 손이 먼저 올라가요.", 150],
    ["ye_tambo", "pack", "흥부자 탬버린", "등에 메고 다니다 전주만 나오면 꺼내요. 리본이 박자보다 먼저 흔들려요.", 600],
    ["ye_tipsy", "aura", "알딸딸 오라", "볼이 발그레해지고 분홍 거품이 보글보글 올라가요. 내일 아침 일은 내일 생각해요.", 450],
    ["ye_raccoon", "pet", "꼬마 너구리", "3차까지 따라온 너구리예요. 머리에 넥타이를 맨 건 누가 봐도 부장님 따라 한 거예요.", 6000],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "year-end", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「해맞이 산행」 (새해 첫 해돋이)
    ["su_beanie", "head", "해돋이 털모자", "빨강에서 노랑으로 물드는 털모자. 정수리에 해가 하나 떠 있어요.", 400],
    ["su_pack", "pack", "등산 배낭", "돗자리 말아 얹고 양은 컵까지 매단 배낭이에요. 정상 리본도 하나 묶었어요.", 1200],
    ["su_flask", "hand", "믹스커피 보온병", "정상에서 따라 마시는 믹스커피 한 잔. 산 위에선 뭐든 맛있어요.", 150],
    ["su_sunrise", "aura", "첫 햇살 오라", "등 뒤로 새해 첫 해가 둥실 떠올라요. 사진 찍으면 다들 실루엣만 나와요.", 700],
    ["su_goat", "pet", "꼬마 산양", "바위 타기 선수 산양이에요. 새해라고 빨간 목도리를 둘렀고 정상엔 늘 먼저 가 있어요.", 10000],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "sunrise-hike", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「작심삼일」 (신년 계획, 펫 없음)
    ["rs_band", "head", "헬스 머리띠", "형광 줄무늬 땀 머리띠. 아직 땀은 한 방울도 안 묻었어요.", 200],
    ["rs_shake", "hand", "단백질 쉐이크", "초코 맛 단백질 쉐이크. 운동은 건너뛰어도 이건 꼭 마셔요.", 150],
    ["rs_gymbag", "pack", "새 운동 가방", "1년권 사은품 운동 가방이에요. 가격표가 아직 그대로 달려 있어요.", 1100],
    ["rs_planner", "namePlate", "새해 계획표 이름표", "체크 칸이 세 개인 계획표 이름표예요. 셋째 칸은 늘 비어 있어요.", 350],
    ["rs_day3", "feet", "사흘째 발자국", "운동화 자국 두 번 다음엔 꼭 삼선 슬리퍼 자국이 찍혀요.", 450],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "resolution", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「빙어 축제」 (겨울 얼음낚시)
    ["ic_earmuff", "head", "털 귀마개", "복슬복슬 털 귀마개. 입질 소리만 빼고 다 막아 줘요.", 350],
    ["ic_rod", "hand", "빙어 낚싯대", "손바닥만 한 얼음낚시 낚싯대. 줄 끝에 빙어가 파닥파닥 매달려 있어요.", 200],
    ["ic_icebox", "pack", "빙어 아이스박스", "어깨에 멘 하늘색 아이스박스. 오늘 잡은 건 세 마리, 펭귄이 가져간 건 열 마리예요.", 1100],
    ["ic_hotpack", "aura", "핫팩 오라", "주머니마다 핫팩을 넣었더니 몸 둘레로 따뜻한 김이 아른아른 올라가요.", 300],
    ["ic_penguin", "pet", "빙어 도둑 펭귄", "아이스박스 빙어를 하나씩 물고 가는 펭귄이에요. 들키면 모른 척 뒤뚱거려요.", 7000],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "smelt-fest", grade: SEASON_GRADES[it.id] })),
  ...cosmetics([
    // 「서리 내린 묘역」 (마을다운 겨울 유령)
    ["fr_icicle", "head", "고드름 왕관", "처마 끝 고드름을 엮은 왕관이에요. 해가 뜨면 한 방울씩 녹으니 밤에만 써요.", 1000],
    ["fr_cloak", "pack", "서리꽃 망토", "새벽 비석에 핀 서리꽃을 수놓은 망토예요. 자락 끝엔 작은 고드름이 달랑거려요.", 2800],
    ["fr_rime", "feet", "성에 발자국", "밟는 자리마다 유리창 성에 같은 얼음 꽃이 사르르 번져요.", 500],
    ["fr_icename", "nameColor", "서리 앉은 이름", "글자 윗머리마다 하얀 서리가 소복이 앉은 얼음빛 이름이에요.", 350],
    ["fr_snowbun", "pet", "꼬마 눈토끼", "눈을 뭉쳐 잎사귀 귀를 꽂았더니 깡충 따라왔어요. 밤엔 몸이 푸르스름하게 빛나요.", 6000],
  ]).map((it): ItemDef => ({ ...it, seasonSet: "frost-yard", grade: SEASON_GRADES[it.id] })),
  // ── 31번 운영자 전용 꾸미기 (값 0: 운영자만 상점에서 영구로 받는다. 일반 계정은 사거나 입을 수 없다) ──
  ...cosmetics([
    ["staff_crown", "head", "운영자 왕관", "마을을 지키는 운영자의 검은 왕관. 운영자 전용.", 0],
    ["staff_armband", "neck", "관리자 완장", "\"관리\"가 박힌 빨간 완장. 운영자 전용.", 0],
    ["staff_ledger", "hand", "저승 명부", "이름이 적혀 있는지 확인해 볼까요? 운영자 전용.", 0],
    ["staff_lamp", "hand", "저승 등불", "길 잃은 유령을 비추는 푸른 등불. 운영자 전용.", 0],
    ["staff_robe", "back", "저승 도포", "붉은 안감의 검은 도포 자락. 운영자 전용.", 0],
    ["staff_steps", "feet", "저승길 발자국", "지나간 자리에 푸른 안개 발자국. 운영자 전용.", 0],
    ["staff_souls", "aura", "혼불", "푸른 혼불이 둘레를 맴돌아요. 운영자 전용.", 0],
  ]).map((it) => ({ ...it, staff: true as const })),
  // ── 주간 랭킹 1위 전용 꾸미기 (값 0: 상점에 없고, 1위가 되면 한 주 동안 빌려 입는다 — constants CHAMP_HAT) ──
  ...cosmetics([
    ["champ_crown", "head", "금화 왕관", "이번 주 포인트를 가장 많이 모은 사람의 금화 왕관. 주간 포인트 1위 전용.", 0],
    ["champ_plume", "head", "붉은 깃털 투구", "붉은 깃털을 꽂은 사냥꾼의 투구 장식. 주간 사냥 처치 1위 전용.", 0],
    ["champ_fishhat", "head", "황금 물고기 모자", "가장 큰 물고기를 낚은 사람의 황금 물고기 모자. 주간 낚시 1위 전용.", 0],
    // 다관왕 전용 (2개 이상 1위면 랭킹 모자 대신 이것 하나 — constants CHAMP_MULTI_HAT)
    ["champ_duo_ph", "head", "금홍 쌍둥이 왕관", "금빛·붉은빛 두 왕관이 겹친 쌍둥이 왕관. 주간 포인트·사냥 2관왕 전용.", 0],
    ["champ_duo_pf", "head", "금청 쌍둥이 왕관", "금빛·푸른빛 두 왕관이 겹친 쌍둥이 왕관. 주간 포인트·낚시 2관왕 전용.", 0],
    ["champ_duo_hf", "head", "홍청 쌍둥이 왕관", "붉은빛·푸른빛 두 왕관이 겹친 쌍둥이 왕관. 주간 사냥·낚시 2관왕 전용.", 0],
    ["champ_triple", "head", "삼관왕 대관", "무지개 보석이 박힌 커다란 대관. 주간 포인트·사냥·낚시 3관왕 전용.", 0],
  ]).map((it) => ({ ...it, champ: true as const })),
  // ── 12/5 이번 주 레이스 1위 오라 (raceAura 칸, 값 0 — RACE_AURA.weekly). 예전 1위 자격(champ 비트)으로 그리던 오라를 그대로 아이템으로.
  //    다관왕은 랭킹 오라 대신 다관왕 오라 하나 (2관왕·3관왕). 그림 web game/sprites/cosmeticFx champAura ──
  ...cosmetics([
    ["race_points", "raceAura", "포인트왕 금빛 오라", "발밑 금빛 고리가 돌고 금화와 반짝이가 솟아올라요. 이번 주 레이스 포인트 1위 전용.", 0],
    ["race_kills", "raceAura", "사냥왕 불꽃 오라", "발밑 붉은 고리 둘레로 불티와 불꽃 혀가 날름거려요. 이번 주 레이스 사냥 처치 1위 전용.", 0],
    ["race_fish", "raceAura", "낚시왕 물결 오라", "발밑 푸른 고리에서 물방울 분수와 거품이 솟아요. 이번 주 레이스 낚시 1위 전용.", 0],
    ["race_duo", "raceAura", "2관왕 쌍둥이 고리 오라", "금빛·은빛 고리 두 겹이 발밑과 허리에서 서로 거꾸로 돌아요. 이번 주 레이스 2관왕 전용.", 0],
    ["race_trio", "raceAura", "3관왕 무지개 오라", "무지개 고리가 발밑과 허리에서 돌고 금화·불티·물방울이 함께 솟아요. 이번 주 레이스 3관왕 전용.", 0],
  ]).map((it) => ({ ...it, champ: true as const })),
  // ── 11/20 「회장님 독대」(판교 회장님) 주간 1위 보상 (값 0: 상점에 없고, 1위가 한 주 동안 빌려 입는다 — CHAIR_REWARD). 그림 web game/sprites/chairGear·chairFx ──
  ...cosmetics([
    ["chair_crown", "head", "황금 사원증 왕관", "회장님과의 연봉 협상을 이겨 낸 사람의 금관. 파란 목줄 끝에 회장실 사원증이 달려 있어요. 회장님 독대(보통) 주간 1위 전용.", 0],
    ["chair_aura_gold", "raceAura", "연봉 인상 금박 오라", "따뜻한 금빛 속에 금박 조각과 작은 ↑ 화살표가 둥실 떠올라요. 회장님 독대(보통) 주간 1위 전용.", 0],
    ["chair_band", "head", "불타는 사직서 머리띠", "이마에 질끈 묶은 빨간 머리띠. 앞에 꽂은 사직서 끝이 타닥타닥 타올라요. 회장님 독대(지옥) 주간 1위 전용.", 0],
    ["chair_aura_ember", "raceAura", "사직서 불씨 오라", "주홍빛 속에 불씨와 타다 남은 사직서 조각이 피어올라요. 회장님 독대(지옥) 주간 1위 전용.", 0],
    // 11/23 노멀·헬을 같은 사람이 모두 1위 하면 두 벌 대신 이 한 벌만 (CHAIR_REWARD.duo)
    ["chair_duo_crown", "head", "회장실 금장 명패 왕관", "회장실 책상 위 금장 명패를 이마에 두른 보랏빛 금관. 꼭대기 에메랄드가 반짝여요. 회장님 독대 노멀과 헬 2관왕 전용.", 0],
    ["chair_aura_stamp", "raceAura", "결재 도장 금빛 소나기", "하늘에서 금빛 조명이 내려오고 금·진홍 빛살이 위로 퍼지며, 금화가 솟고 결재 도장이 발밑에 꾹 찍혀요. 회장님 독대 노멀과 헬 2관왕 전용.", 0],
  ]).map((it) => ({ ...it, chair: true as const })),
  // ── 12/5 「달물결 심해」 심해 레이스 주간 1위 보상 (값 0: 상점에 없고 1위가 한 주 빌려 입는다 — DEEP_RACE_REWARD). 그림 web game/sprites/deepRaceGear(머리)·deepRaceFx(오라) ──
  //    2관왕(심해 깊이·결재권자 피해량 모두 1위)은 두 벌 대신 dp_duo_crown · dp_aura_duo 한 벌만
  ...cosmetics([
    ["dp_helmet_gold", "head", "금빛 놋쇠 잠수모", "금빛 돔 투구에 둥근 유리창과 이마 진주, 정수리엔 초롱아귀 미끼등이 청록빛으로 흔들려요. 심해 깊이 주간 1위 전용.", 0],
    ["dp_aura_glow", "raceAura", "심해 생물발광 오라", "발밑에서 소나 물결이 퍼지고, 해파리 둘이 둥실 돌며 거품과 플랑크톤이 반짝여요. 심해 깊이 주간 1위 전용.", 0],
    ["dp_stamp_hat", "head", "초롱 결재 도장 모자", "붉은 인주 밑단에 「반려」 인장이 찍힌 남색 도장 모자. 옆에 청사초롱이 매달려 있어요. 결재권자 피해량 주간 1위 전용.", 0],
    ["dp_aura_ink", "raceAura", "반려 도장 잉크 오라", "큰 도장이 옆에 쾅 찍혀 「반려」 자국이 남고, 잉크 방울과 반려 서류가 팔랑 떠올라요. 결재권자 피해량 주간 1위 전용.", 0],
    ["dp_duo_crown", "head", "심해 전결 진주관", "심연 청록 벨벳 금관에 잠수 창 셋과 큰 진주, 붉은 전결 인장 목걸이까지. 심해 깊이와 결재권자 피해량 2관왕 전용.", 0],
    ["dp_aura_duo", "raceAura", "심해 전결 해류 오라", "청록·금 빛줄기 아래 진주를 태운 해류가 몸을 감아 오르고, 금 「전결」 도장이 발 앞에 꾹 찍혀요. 심해 레이스 2관왕 전용.", 0],
  ]).map((it) => ({ ...it, deepRace: true as const })),
  // ── 동물원 펫 (사육사에게서 영구로만 산다 — 가격은 아래 ZOO_PETS. price는 같은 값을 적어 둔다) ──
  // 11/19 포인트 한도가 없어져 값을 올렸다: 작은 펫 2배, 타는 펫 3배 (이미 산 펫은 그대로) — 배수는 PET_PRICE_UP·PET_RIDE_PRICE_UP (꾸미기 점수는 예전 값으로 센다)
  { id: "pet_fox", kind: "cosmetic", slot: "pet", name: "달빛 여우", desc: "야근하는 밤에만 슬그머니 따라오는 여우. 꼬리가 은은하게 빛나요.", price: 2400, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_hound", kind: "cosmetic", slot: "pet", name: "듬직한 큰 개", desc: "등에 태워 주는 커다란 개. 출근길이 두 배로 즐거워요. (타고 다닐 수 있어요)", price: 6000, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_goose", kind: "cosmetic", slot: "pet", name: "왕거위", desc: "아무도 못 말리는 거위. 등에 타면 뒤뚱뒤뚱 신나게 달려요. (타고 다닐 수 있어요)", price: 7200, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_deer", kind: "cosmetic", slot: "pet", name: "달빛 사슴", desc: "별빛 뿔을 단 사슴. 등에 타면 바람처럼 가볍게 달려요. (타고 다닐 수 있어요)", price: 9000, durationMs: COSMETIC_DURATION_MS },
  // 11/17 동물원 새 펫 묶음 (그림 web game/sprites/petPack.ts · 타는 펫 mountArt.ts). 옛 화면에는 PET_FALLBACK의 비슷한 펫으로 보인다
  { id: "pet_hog", kind: "cosmetic", slot: "pet", name: "밤송이 고슴도치", desc: "등에 단풍잎을 얹은 고슴도치. 오래 쉬면 동그랗게 말아 데굴데굴 굴러요.", price: 1000, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_ducks", kind: "cosmetic", slot: "pet", name: "아기 오리 삼총사", desc: "노란 솜털 아기 오리 셋이 줄지어 종종 따라와요. 가끔 차례로 폴짝 뛰어요.", price: 1100, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_gull", kind: "cosmetic", slot: "pet", name: "솜털 아기 갈매기", desc: "바닷바람을 좋아하는 아기 갈매기. 날아 보려고 파닥파닥 폴짝 뛰어요.", price: 1100, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_jelly", kind: "cosmetic", slot: "pet", name: "몽글 해파리", desc: "분홍빛 해파리가 둥둥 떠서 따라와요. 물 위에서도 둥실둥실해요.", price: 1300, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_snowy", kind: "cosmetic", slot: "pet", name: "꼬마 눈사람", desc: "목도리를 두른 꼬마 눈사람이 통통 튀어요. 가끔 만세 하면 눈송이가 반짝여요.", price: 1400, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_fly", kind: "cosmetic", slot: "pet", name: "반딧불이 무리", desc: "작은 반딧불이 다섯이 반짝반짝 따라와요. 가끔 모여서 하트를 그려요.", price: 1500, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_otter", kind: "cosmetic", slot: "pet", name: "조약돌 수달", desc: "조약돌을 꼭 안고 다니는 수달. 쉴 때는 벌러덩 누워 배 위에서 콩콩 두드려요.", price: 1900, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_panda", kind: "cosmetic", slot: "pet", name: "꼬마 레서판다", desc: "줄무늬 꼬리가 폭신한 레서판다. 가끔 뒷발로 벌떡 서서 두 팔을 번쩍 들어요.", price: 2200, durationMs: COSMETIC_DURATION_MS },
  { id: "pet_paca", kind: "cosmetic", slot: "pet", name: "뭉게 알파카", desc: "구름처럼 폭신한 알파카. 등에 타면 담요 위에서 사뿐사뿐 달려요. (타고 다닐 수 있어요)", price: 6600, durationMs: COSMETIC_DURATION_MS },
  // ── 11/19 멍냥 분양소 품종 펫 (petShop — 그림 web game/sprites/petBreeds.ts, 옆·앞·뒤 네 방향). 영구로만 (값 = price) ──
  //    id 길이: 착용 증서 옛 한도(400자) 계산의 펫 부위 가장 긴 id(sc_snowduck, 11자)보다 길지 않게 (nameStyle.test)
  ...([
    ["pet_cheese", "월급루팡 치즈냥", "근무 시간에도 식빵 굽다 꾸벅꾸벅 졸아요. 그래도 미워할 수가 없어요.", 1700],
    ["pet_godeung", "고등어 대리", "줄무늬 정장이 잘 어울리는 대리님. 틈만 나면 앞발로 세수해요.", 1700],
    ["pet_tuxedo", "야근 턱시도", "언제나 흰 셔츠에 검은 정장. 밤늦게까지 버티다 쩍 하품해요.", 1900],
    ["pet_calico", "행운 삼색이", "삼색이가 따라오면 결재가 한 번에 난대요. 심심하면 냥냥펀치!", 2200],
    ["pet_russian", "연봉협상 러시안블루", "초록 눈으로 빤히 보면 아무도 못 당해요. 기분 좋으면 꾹꾹이.", 2200],
    ["pet_siamese", "샷추가 샴", "얼굴과 발, 꼬리만 진하게 내린 수다쟁이. 말 걸면 꼭 야옹 대답해요.", 2200],
    ["pet_shiba", "월요병 시바", "월요일 아침엔 산책 가자고 해도 납작 엎드려 버텨요.", 2000],
    ["pet_jindo", "정시출근 백구", "출근 도장 한 번 안 빠지는 의리파. 손! 하면 앞발을 척 내밀어요.", 2000],
    ["pet_corgi", "칼퇴 웰시코기", "짧은 다리로 6시 정각에 제일 먼저 나가요. 쉴 땐 뒷다리 쭉 펴고 납작.", 2200],
    ["pet_pom", "쩌렁쩌렁 포메", "작은 솜뭉치인데 목소리는 팀장님급. 신나면 폴짝폴짝 왈!", 1900],
    ["pet_bichon", "솜사탕 비숑", "하얀 솜사탕이 졸졸 따라와요. 가끔 부르르 털면 더 동그래져요.", 2000],
    ["pet_dachs", "결재라인 닥스훈트", "몸이 결재 라인만큼 길어요. 간식 앞에선 뒷발로 서서 조르기.", 1900],
  ] as const).map(([id, name, desc, price]): ItemDef => ({ id, kind: "cosmetic", slot: "pet", name, desc, price, durationMs: COSMETIC_DURATION_MS, petShop: "mungnyang" })),
  { id: "pet_polar", kind: "cosmetic", slot: "pet", name: "포근 북극곰", desc: "목도리를 두른 북극곰. 등에 타면 묵직하고 든든하게 달려요. (타고 다닐 수 있어요)", price: 8100, durationMs: COSMETIC_DURATION_MS },
  // ── 11/15 수집 의뢰 보상 (도장 교환소 전용 — quest: 상점·포인트로는 못 산다. price = 꾸미기 점수용 가치(영구 가치 = ×4, 펫도 같은 식이라
  //    동물원 펫 값에 맞춰 희귀 펫 240 → 960, 타는 잉어 600 → 2,400), 꾸미기는 영구로 받는다) ──
  //    그림: 머리·손·등 avatarGear.ts · 오라·펫·타는 펫 cosmeticFx.ts · 이름 lib/nameStyle.ts · 외형 avatar.ts · 이모티콘 emoArt.ts
  ...([
    { id: "qe_pack", kind: "unlock", unlock: "emo", grade: "fine", name: "수집가 이모티콘 8종 묶음", desc: "월척 자랑·빈 바구니·금빛 곤충·광맥 발견·발굴 성공·도감 완성·낚싯대 휘청·의뢰 완료 도장. 한 번 받으면 계속 써요.", price: 0 },
    { id: "q_dye_pick", kind: "dye", dye: { mode: "pick" }, grade: "fine", name: "색 확정 염색권", desc: "흔들림도 운도 없이, 원하는 색을 골라 그대로 칠해요. (특수 색 제외)", price: 0 },
    { id: "q_dye_special", kind: "dye", dye: { mode: "special" }, grade: "rare", name: "특수색 확정 염색권", desc: "금빛 광택·반짝이·무지개·야광 중 하나를 골라 부위 하나에 확실하게 입혀요.", price: 0 },
    { id: "q_hat_angler", kind: "cosmetic", slot: "head", grade: "common", name: "낚시꾼 모자", desc: "찌와 바늘이 꽂힌 챙 모자. 월척 이야기는 매번 조금씩 커져요.", price: 160 },
    { id: "q_hand_net", kind: "cosmetic", slot: "hand", grade: "common", name: "채집망", desc: "나비도 매미도 잠자리도. 놓친 건 다음 의뢰 때.", price: 160 },
    { id: "q_hat_miner", kind: "cosmetic", slot: "head", grade: "fine", name: "광부 헬멧", desc: "이마 등불이 어두운 밤길을 비춰요. 광맥은 늘 한 칸 옆에.", price: 240 },
    { id: "q_hand_brush", kind: "cosmetic", slot: "hand", grade: "common", name: "발굴 붓", desc: "살살, 아주 살살. 유물은 서두르면 깨져요.", price: 160 },
    { id: "q_name_wave", kind: "cosmetic", slot: "namePlate", grade: "rare", name: "물결 이름표", desc: "잔잔한 물결이 이름 밑을 일렁이며 흘러가요.", price: 300 },
    { id: "q_name_leaf", kind: "cosmetic", slot: "nameColor", grade: "fine", name: "나뭇잎 이름 글자", desc: "새순 연두에서 짙은 잎 초록으로. 가끔 작은 잎이 팔랑 떨어져요.", price: 240 },
    { id: "q_aura_firefly", kind: "cosmetic", slot: "aura", grade: "rare", name: "반딧불 수집가 오라", desc: "모아 둔 반딧불이 줄지어 몸 둘레를 돌아요. 밤엔 더 환하게.", price: 360 },
    { id: "q_pet_goldfish", kind: "cosmetic", slot: "pet", grade: "rare", name: "금붕어 펫", desc: "동그란 물방울 어항 속 금붕어가 둥실둥실 따라와요.", price: 240 },
    { id: "q_aura_nightfish", kind: "cosmetic", slot: "aura", grade: "rare", name: "밤낚시 오라", desc: "발밑에 물결이 번지고, 달빛 윤슬이 몸 둘레에서 반짝여요. 가끔 은빛 물고기가 뛰어올라요.", price: 480 },
    { id: "q_back_cape", kind: "cosmetic", slot: "pack", grade: "rare", name: "채집왕 망토", desc: "등에 금실 나비 문장을 수놓은 보랏빛 금테 망토. 끝자락에서 금가루가 흩날려요.", price: 480 },
    { id: "q_ride_carp", kind: "cosmetic", slot: "pet", grade: "rare", name: "월척 잉어 (타는 펫)", desc: "전설의 월척 비단잉어. 등에 타면 물 흐르듯 미끄러져요. (타고 다닐 수 있어요)", price: 600 },
    { id: "q_body_collector", kind: "unlock", unlock: "body", body: "collector", grade: "legend", name: "수집가 유령 (전설 외형)", desc: "등불과 표본 가방을 든 채집 장인 유령. 받으면 외형에서 언제든 바꿀 수 있어요.", price: 0 },
    // 11/15 월마다 바뀌는 교환소 겨울·새해 묶음 (전설 없음)
    { id: "q_hat_snow", kind: "cosmetic", slot: "head", grade: "common", name: "눈 털모자", desc: "눈꽃 무늬 털모자. 방울에서 가끔 눈송이가 톡 떨어져요.", price: 160 },
    { id: "q_aura_snowglobe", kind: "cosmetic", slot: "aura", grade: "rare", name: "스노볼 오라", desc: "유리 돔 안에 눈이 천천히 소용돌이쳐요. 밤엔 더 반짝여요.", price: 360 },
    { id: "q_hand_wishlamp", kind: "cosmetic", slot: "hand", grade: "fine", name: "새해 소원 등불", desc: "소원을 적은 한지 풍등. 밤이면 둘레를 따뜻하게 밝혀요.", price: 240 },
    { id: "q_name_newyear", kind: "cosmetic", slot: "namePlate", grade: "rare", name: "새해 복 이름표", desc: "금테 두른 다홍 이름표에 복 매듭. 금가루가 둥실 떠올라요.", price: 300 },
    { id: "q_pet_penguin", kind: "cosmetic", slot: "pet", grade: "rare", name: "꼬마 펭귄 펫", desc: "뒤뚱뒤뚱 따라오다가 가끔 배로 쭉 미끄러져요.", price: 240 },
    { id: "q_back_kite", kind: "cosmetic", slot: "pack", grade: "fine", name: "연 날리는 등", desc: "등에 맨 얼레에서 방패연이 바람 따라 펄럭여요.", price: 240 },
  ] satisfies ItemDef[]).map((it) => ({ ...it, ...(it.kind === "cosmetic" ? { durationMs: COSMETIC_DURATION_MS } : {}), quest: true as const })),

  // ── 11/15 긴급 의뢰 가장 많이 낸 사람 (24시간 대여 — 상점·교환소에 없다). 그림: 머리 avatarGear.ts · 도는 불빛 cosmeticFx.ts ──
  { id: "u_hat_siren", kind: "cosmetic", slot: "head", grade: "rare", name: "사이렌 모자", desc: "긴급 의뢰 무작위 꾸미기에서 아주 드물게 나오는 모자. 머리 위 경광등이 빙글빙글 돌아요.", price: 0, durationMs: COSMETIC_DURATION_MS, urgent: true },
  // 11/19 친구 초대 한정 (상점·교환소에 없다 — 추천 보상 선물함으로 영구). 그림: 손 avatarGear.ts · 아이콘 itemIcons.ts · 불빛 cosmeticFx.ts
  { id: "inv_hand_lantern", kind: "cosmetic", slot: "hand", grade: "rare", name: "마중 등불", desc: "친구를 마을로 데려온 이웃이 드는 초롱. 두 사람의 하트가 따뜻하게 빛나요.", price: 300, durationMs: COSMETIC_DURATION_MS, invite: true },
  // 12/3 이야기 2장 「물때를 기다리는 법」 보상 (상점·교환소에 없다 — 2장을 끝내면 조개 할매가 선물함으로 영구, web lib/storyServer). 그림 web game/sprites/themeGear.ts
  { id: "neck_seashell", kind: "cosmetic", slot: "neck", grade: "rare", name: "조개껍데기 목걸이", desc: "조개 할매가 손주 졸업식 날 걸어 주려고 꿴 목걸이. 걸고 다니면 바닷바람이 좀 덜 차요.", price: 200, durationMs: COSMETIC_DURATION_MS, story: true },
  // 11/20 별자리 잇기 전용 전설 오라 (상점·교환소·유령선에 없다 — 맑은 밤 판에서 아주 드물게 영구로, web lib/rpg/meteorDrop). 그림 web game/sprites/meteorFx.ts
  { id: "st_meteor", kind: "cosmetic", slot: "aura", grade: "legend", name: "유성우 오라", desc: "망원경으로 오래 들여다본 사람에게만 떨어지는 별똥별 부스러기예요. 머리 위로 작은 별똥별이 가끔 스쳐 가요.", price: 1500, durationMs: COSMETIC_DURATION_MS, stargaze: true },
  // 11/27 캠핑장 좌대 전용 코디 (상점·교환소에 없다 — 내 좌대 자동 낚시로 7일·30일·영구, protocol raft.ts RAFT_GEAR · web lib/raft/gear). 그림 web game/sprites/raftGear.ts
  //  영구 넷(삿갓·찌 목걸이·가슴장화·망토)을 함께 입으면 세트 연출 「금빛 월척」(raftSetFx) + 칭호 「좌대의 전설」
  ...([
    { id: "jw_carphat", slot: "head", grade: "fine", name: "붕어 털모자", desc: "붕어가 머리를 덥석 문 니트 모자. 왕눈이 둘이 서로 다른 데를 봐요.", price: 200 },
    { id: "jw_vest", slot: "back", grade: "rare", name: "좌대 낚시 조끼", desc: "주머니가 많은 낚시 조끼. 등에 꽂은 낚싯대 초릿대가 어깨 너머로 보여요.", price: 360 },
    { id: "jw_net", slot: "pack", grade: "rare", name: "월척 뜰채", desc: "은빛 월척이 든 큰 뜰채를 등에 메요.", price: 360 },
    { id: "jw_sedge", slot: "head", grade: "legend", name: "물빛 삿갓", desc: "물빛으로 물들인 삿갓. 금테 챙 끝에 작은 금 잉어가 달려 있어요.", price: 600 },
    { id: "jw_bell", slot: "neck", grade: "legend", name: "금방울 찌 목걸이", desc: "큰 찌 둘 사이에 금방울을 꿴 목걸이예요.", price: 600 },
    { id: "jw_waders", slot: "back", grade: "legend", name: "물빛 가슴장화", desc: "가슴까지 올라오는 낚시 장화 바지. 노란 고무장화를 신어요.", price: 600 },
    { id: "jw_cape", slot: "pack", grade: "legend", name: "황금 월척 망토", desc: "등에 금 월척을 수놓은 물빛 망토. 밑단이 꼬리지느러미처럼 갈라져요.", price: 600 },
  ] as const).map((it): ItemDef => ({ ...it, kind: "cosmetic", durationMs: COSMETIC_DURATION_MS, raft: true })),
  // 12/9 바닷가 「달물결 양식장」 전용 코디 (상점·교환소에 없다 — 내 양식장 좌대 자동 낚시로 7일·30일·영구, protocol seaFarm.ts FARM_GEAR · web lib/raft/gear).
  //  좌대 코디와 같은 단계·값, 서로의 자리에서는 안 나온다. 그림 web game/sprites/farmGear.ts · 영구 넷을 함께 입으면 세트 연출 「은빛 물결」(farmSetFx) + 칭호 「양식장의 전설」
  ...([
    { id: "fm_buoycap", slot: "head", grade: "fine", name: "부표 비니", desc: "주황 부표처럼 동글동글한 니트 비니. 꼭대기에 작은 부표 방울이 달려 있어요.", price: 200 },
    { id: "fm_apron", slot: "back", grade: "rare", name: "방수 작업 앞치마", desc: "양식장 일꾼들이 두르는 고무 앞치마. 앞주머니에 노란 고무장갑을 꽂아 뒀어요.", price: 360 },
    { id: "fm_creel", slot: "pack", grade: "rare", name: "전복 망태", desc: "초록 그물 망태를 등에 메요. 망태 위로 전복 껍데기가 보여요.", price: 360 },
    { id: "fm_sowester", slot: "head", grade: "legend", name: "물결 방수모", desc: "뒤챙이 목덜미까지 내려오는 남색 방수모. 은빛 물결 띠에 작은 부표를 꽂았어요.", price: 600 },
    { id: "fm_pearl", slot: "neck", grade: "legend", name: "진주 부표 목걸이", desc: "진주알 사이에 빨강·흰 작은 부표를 매단 목걸이예요.", price: 600 },
    { id: "fm_oilskin", slot: "back", grade: "legend", name: "은물결 작업복", desc: "가슴에 은빛 물결 띠를 두른 방수 멜빵 작업복. 흰 고무장화를 신어요.", price: 600 },
    { id: "fm_netcape", slot: "pack", grade: "legend", name: "황금 넙치 그물 망토", desc: "그물로 짠 바다색 망토. 등에 금 넙치를 수놓고 밑단에 흰 부표를 줄줄이 달았어요.", price: 600 },
  ] as const).map((it): ItemDef => ({ ...it, kind: "cosmetic", durationMs: COSMETIC_DURATION_MS, farm: true })),
  // 11/28 비밀 수레 「밤의 셀렉트숍」 한정 (select — 상점·보따리상·상자·유령선·물에 빠진 꾸미기·출석·선물 어디에도 없다. 판매처는 아직 없음).
  //  price = 영구 값 ÷ 4 (selectPrice). 그림 web game/sprites/selectGear.ts · 발자국·세트 연출 selectFx.ts. 실제 브랜드·로고 없음
  ...([
    // 세트 ① 「겨울 런웨이」 (다 입으면 칭호 「런웨이 모델」 + 레드카펫·카메라 플래시)
    { id: "ns_cateye", slot: "head", name: "캣아이 선글라스", desc: "검정 광택 테 끝이 위로 살짝 치켜 올라간 선글라스. 장밋빛 렌즈에 금 징이 반짝여요.", price: 3750, selectSet: "winter-runway" },
    { id: "ns_fur", slot: "back", name: "실버 퍼 코트", desc: "무릎 아래까지 오는 은회색 털 코트. 어깨를 감싼 털 숄 깃이 포근해요.", price: 8000, selectSet: "winter-runway" },
    { id: "ns_chain", slot: "neck", name: "골드 체인 목걸이", desc: "굵은 금 체인을 두 줄 겹쳐 걸었어요. 가슴께에 루비빛 펜던트가 달려 있어요.", price: 3500, selectSet: "winter-runway" },
    { id: "ns_quilt", slot: "hand", name: "미니 퀼팅 백", desc: "와인빛 마름모 퀼팅에 금 체인 손잡이를 단 작은 가방이에요.", price: 6250, selectSet: "winter-runway" },
    { id: "ns_heels", slot: "feet", name: "또각또각 하이힐", desc: "걸음마다 뾰족한 하이힐 자국이 찍히고, 굽 자리에 금빛이 반짝해요.", price: 3500, selectSet: "winter-runway" },
    // 세트 ③ 「스키 리조트」 (다 입으면 칭호 「파우더 데이」 + 스키 자국·가루눈)
    { id: "ns_goggle", slot: "head", name: "미러 스키 고글", desc: "금빛에서 보랏빛으로 비치는 큰 미러 렌즈 고글. 뒤통수에 금 조임쇠가 있어요.", price: 3750, selectSet: "ski-resort" },
    { id: "ns_ski", slot: "back", name: "화이트 스키 수트", desc: "몸에 붙는 흰 스키복. 금 지퍼와 검정 벨트, 금 버클로 마무리했어요.", price: 8000, selectSet: "ski-resort" },
    { id: "ns_warmer", slot: "neck", name: "캐시미어 넥워머", desc: "목을 두 겹으로 감싸는 캐멀색 캐시미어 넥워머예요.", price: 3500, selectSet: "ski-resort" },
    { id: "ns_pole", slot: "hand", name: "금장 스키 폴", desc: "가죽 손잡이를 단 금빛 스키 폴 두 자루예요.", price: 5500, selectSet: "ski-resort" },
    { id: "ns_powder", slot: "feet", name: "파우더 스노우 자국", desc: "걸음마다 눈이 푹 꺼진 자국이 남고, 발끝에서 가루눈이 포슬 튀어요.", price: 3500, selectSet: "ski-resort" },
    // 낱개
    { id: "ns_carrier", slot: "pack", name: "금장 하드 캐리어", desc: "금 테를 두른 남색 미니 하드 캐리어를 등에 메요. 손잡이가 머리 뒤로 쏙 올라와요.", price: 7000 },
    { id: "ns_velvet", slot: "pack", name: "벨벳 케이프", desc: "허리까지 오는 에메랄드 벨벳 케이프. 밑단에 금 술이 찰랑여요.", price: 6500 },
    // 11/29 2차 (SELECT_WAVE2_IDS — 수레 판매는 web lib/selectShop/cart SELECT_WAVE2_OPEN을 켤 때부터). 세트 ② 「호텔 라운지」 · ④ 「요트 클럽」 (발 칸 대신 오라)
    { id: "ns_fedora", slot: "head", name: "벨벳 페도라", desc: "가운데가 눌린 블랙 벨벳 페도라. 샴페인 금 리본 띠에 와인 보석 핀을 꽂았어요.", price: 3750, selectSet: "hotel-lounge" },
    { id: "ns_vsuit", slot: "back", name: "와인 벨벳 수트", desc: "와인빛 벨벳 재킷과 바지. 검정 공단 깃에 금 단추 두 줄, 가슴엔 샴페인 행커치프예요.", price: 8000, selectSet: "hotel-lounge" },
    { id: "ns_silk", slot: "neck", name: "실크 스카프", desc: "목에 감아 매듭 짓고 앞으로 부풀린 사파이어 실크 스카프. 매듭에 진주 핀을 꽂았어요.", price: 3500, selectSet: "hotel-lounge" },
    { id: "ns_flute", slot: "hand", name: "샴페인 잔", desc: "금빛 샴페인이 찰랑이는 가는 플루트 잔. 기포가 보글보글 올라와요.", price: 5500, selectSet: "hotel-lounge" },
    { id: "ns_chand", slot: "aura", name: "샹들리에 오라", desc: "크리스탈 물방울 다섯이 몸 둘레를 천천히 돌고, 가끔 무지개 빛이 반짝여요. 밤엔 금빛이 은은해요.", price: 6250, selectSet: "hotel-lounge" },
    { id: "ns_ycap", slot: "head", name: "화이트 요트 캡", desc: "흰 크라운에 남색 띠, 금 배지와 검정 광택 챙을 단 요트 캡이에요.", price: 3750, selectSet: "yacht-club" },
    { id: "ns_blazer", slot: "back", name: "네이비 블레이저", desc: "금 단추 두 줄 남색 블레이저에 흰 바지. 가슴엔 빨간 행커치프, 발엔 보트 슈즈예요.", price: 8000, selectSet: "yacht-club" },
    { id: "ns_knit", slot: "neck", name: "스트라이프 니트 숄", desc: "크림과 빨강 줄무늬 니트를 어깨에 걸치고 소매를 가슴 앞에서 묶었어요.", price: 3500, selectSet: "yacht-club" },
    { id: "ns_scope", slot: "hand", name: "황동 망원경", desc: "가죽을 감은 황동 접이식 망원경. 렌즈 끝이 푸르게 반짝여요.", price: 5500, selectSet: "yacht-club" },
    { id: "ns_spray", slot: "aura", name: "물보라 오라", desc: "발밑에 흰 거품이 찰랑이고, 몸 옆에서 물보라가 튀어 물방울이 흩어져요. 가끔 작은 무지개가 떠요.", price: 6250, selectSet: "yacht-club" },
  ] as const).map((it): ItemDef => ({ ...it, kind: "cosmetic", grade: "legend", durationMs: COSMETIC_DURATION_MS, select: true })),
  // 11/29 셀렉트숍 펫 둘 (select — 수레에서만 영구로. price = 영구 값 ÷ 4 = selectPrice). 그림 web game/sprites/selectPets.ts · 백마 mountArt horse
  //  ns_horse는 타는 펫 (SELECT_RIDES — 속도 1.35, 가장 빠른 사슴과 같다)
  ...([
    { id: "ns_maltese", name: "리본 말티즈", desc: "바닥까지 찰랑이는 흰 생머리에 장미빛 실크 리본을 묶고, 진주 목걸이를 한 말티즈예요.", price: 6250 },
    { id: "ns_horse", name: "금빛 갈기 백마", desc: "금빛 갈기와 꼬리를 휘날리는 백마. 자줏빛 안장에 올라타면 바람처럼 달려요. (타고 다닐 수 있어요)", price: 13750 },
    // 11/29 2차 펫 (SELECT_WAVE2_IDS)
    { id: "ns_persian", name: "진주 목걸이 페르시안", desc: "샴페인 크림빛 긴 털에 납작한 얼굴, 구리빛 눈. 진주 목걸이를 한 도도한 페르시안 고양이예요.", price: 7000 },
  ] as const).map((it): ItemDef => ({ ...it, kind: "cosmetic", slot: "pet", grade: "legend", durationMs: COSMETIC_DURATION_MS, select: true })),
  // 12/12 하이엔드 코디 (boutique — 영구로만, 그 맵의 부티크에서만 판다: 바닷가 = 마리나 선박용품점 창구 「마리나 부티크」, 캠핑장 = 좌대 매표소 「트레일 부티크」 — web lib/boutique).
  //  상점·보따리상·상자·물에 빠진 꾸미기·유령선·출석 어디에도 없다 (isShopListed). 세트 효과 없음. price = 영구 값 ÷ 4 (boutiquePrice — 목 10,000 · 모자 12,000 · 손·등 15,000 · 옷 20,000 · 벌마다 프리미엄 한 점 25,000~30,000).
  //  손 칸 말고는 기본 염색. 그림 web game/sprites/highEndSea.ts·highEndCamp.ts (도구 highEndKit.ts) · 프리미엄(grade legend)은 테두리 빛·광택
  // 바닷가 「마리나 부티크」
  ...([
    // 샌드 리넨
    { id: "hs_raffia", slot: "head", name: "라피아 와이드 버킷햇", desc: "결이 살아 있는 라피아 챙 넓은 버킷햇. 검정 그로그랭 띠를 둘렀어요.", price: 3000, grade: "rare", boutiqueSet: "sand-linen" },
    { id: "hs_linen", slot: "back", name: "샌드 리넨 셋업", desc: "슬럽 결 리넨 오픈칼라 셔츠와 와이드 팬츠 한 벌. 거북 단추와 가죽 슬라이드로 마무리했어요.", price: 7500, grade: "legend", boutiqueSet: "sand-linen" },
    { id: "hs_shadecord", slot: "neck", name: "선글라스 스트랩", desc: "거북 등딱지 테 선글라스를 가죽 끈에 걸어 가슴에 내렸어요.", price: 2500, grade: "rare", boutiqueSet: "sand-linen" },
    { id: "hs_pvctote", slot: "hand", name: "투명 PVC 토트", desc: "속이 비치는 투명 토트. 가죽 손잡이예요.", price: 3750, grade: "rare", boutiqueSet: "sand-linen" },
    { id: "hs_parasol", slot: "pack", name: "접이식 비치 파라솔", desc: "샌드·화이트 줄무늬 파라솔을 접어 가죽 끈으로 등에 멨어요.", price: 3750, grade: "rare", boutiqueSet: "sand-linen" },
    // 블랙 서프 테크
    { id: "hs_shield", slot: "head", name: "쉴드 스포츠 선글라스", desc: "한 장으로 이어진 랩 렌즈. 라임에서 보라로 비치는 미러예요.", price: 3000, grade: "rare", boutiqueSet: "black-surf" },
    { id: "hs_rash", slot: "back", name: "블랙 래시가드 & 보드숏", desc: "라임 박음선과 라임 소맷단의 블랙 래시가드에 옆선 라임 보드숏. 맨발이 기본이에요.", price: 5000, grade: "rare", boutiqueSet: "black-surf" },
    { id: "hs_drybag", slot: "neck", name: "방수 폰 파우치", desc: "라임 끈에 건 투명 방수 파우치. 물에 들어가도 폰이 멀쩡해요.", price: 2500, grade: "rare", boutiqueSet: "black-surf" },
    { id: "hs_actioncam", slot: "hand", name: "액션캠 셀카봉", desc: "파도 타는 순간을 찍는 작은 액션캠과 짧은 셀카봉이에요.", price: 3750, grade: "rare", boutiqueSet: "black-surf" },
    { id: "hs_carbon", slot: "pack", name: "카본 숏보드", desc: "카본 결이 비치는 검정 숏보드. 라임 레일과 핀이 포인트예요.", price: 7000, grade: "legend", boutiqueSet: "black-surf" },
    // 선셋 비치 클럽
    { id: "hs_visor", slot: "head", name: "테리 선바이저", desc: "코랄 테리 선바이저에 크림 파이핑. 머리는 시원하게 열려 있어요.", price: 3000, grade: "rare", boutiqueSet: "sunset-club" },
    { id: "hs_terry", slot: "back", name: "선셋 테리 셋업", desc: "코랄 테리 쿠바 셔츠와 쇼츠 한 벌. 크림 파이핑과 흰 스니커즈예요.", price: 7000, grade: "legend", boutiqueSet: "sunset-club" },
    { id: "hs_beads", slot: "neck", name: "레이어드 비즈 목걸이", desc: "진주 한 줄과 터쿼이즈·코랄 비즈 한 줄을 겹쳐 걸었어요.", price: 2500, grade: "rare", boutiqueSet: "sunset-club" },
    { id: "hs_spritz", slot: "hand", name: "선셋 하이볼", desc: "노을처럼 노랑에서 분홍으로 물든 하이볼. 종이 우산이 꽂혀 있어요.", price: 3750, grade: "rare", boutiqueSet: "sunset-club" },
    { id: "hs_towelroll", slot: "pack", name: "비치 타월 롤", desc: "코랄 줄무늬 타월을 돌돌 말아 가죽 끈으로 등에 가로로 멨어요.", price: 3750, grade: "rare", boutiqueSet: "sunset-club" },
    // 하버 스트릿
    { id: "hs_beanie", slot: "head", name: "피셔맨 숏 비니", desc: "귀 위로 짧게 올려 쓰는 오렌지 골지 비니예요.", price: 3000, grade: "rare", boutiqueSet: "harbor-street" },
    { id: "hs_anorak", slot: "back", name: "코발트 하프집 아노락", desc: "후드를 쓴 오버핏 코발트 나일론 아노락에 흰 배색 띠, 캥거루 주머니. 회색 카고 쇼츠와 흰 청키 스니커즈예요.", price: 7500, grade: "legend", boutiqueSet: "harbor-street" },
    { id: "hs_cuban", slot: "neck", name: "실버 쿠반 체인", desc: "굵은 은빛 쿠반 체인에 작은 검정 태그를 달았어요.", price: 2500, grade: "rare", boutiqueSet: "harbor-street" },
    { id: "hs_cruiser", slot: "hand", name: "크루저 보드", desc: "코발트 데크에 오렌지 바퀴. 포구 길을 미끄러지듯 달려요.", price: 3750, grade: "rare", boutiqueSet: "harbor-street" },
    { id: "hs_sling", slot: "pack", name: "나일론 슬링백", desc: "등에 비스듬히 멘 검정 나일론 슬링백. 은 버클이 반짝여요.", price: 3750, grade: "rare", boutiqueSet: "harbor-street" },
    // 코스트 러너
    { id: "hs_runcap", slot: "head", name: "러닝 캡", desc: "구멍이 송송 난 가벼운 흰 러닝 캡. 민트 챙이에요.", price: 3000, grade: "rare", boutiqueSet: "coast-runner" },
    { id: "hs_runset", slot: "back", name: "크롭 윈드 재킷 & 바이크 쇼츠", desc: "턱까지 지퍼를 올린 민트 크롭 바람막이에 검정 바이크 쇼츠와 흰 러닝화예요.", price: 5000, grade: "rare", boutiqueSet: "coast-runner" },
    { id: "hs_neckband", slot: "neck", name: "넥밴드 이어폰", desc: "목에 두른 흰 넥밴드 이어폰. 민트 이어버드가 달랑여요.", price: 2500, grade: "rare", boutiqueSet: "coast-runner" },
    { id: "hs_bottle", slot: "hand", name: "인퓨저 보틀", desc: "레몬과 민트 잎을 띄운 투명 물병이에요.", price: 3750, grade: "rare", boutiqueSet: "coast-runner" },
    { id: "hs_hydro", slot: "pack", name: "하이드레이션 베스트", desc: "가슴 양쪽에 물 플라스크를 꽂은 민트 메시 러닝 베스트. 등엔 번지 끈 주머니예요.", price: 6250, grade: "legend", boutiqueSet: "coast-runner" },
    // 딥블루 프리다이브
    { id: "hs_mask", slot: "head", name: "프리다이빙 마스크", desc: "이마 위로 올린 저용적 마스크. 실버 테에 푸른 미러 렌즈예요.", price: 3000, grade: "rare", boutiqueSet: "deep-free" },
    { id: "hs_neo", slot: "back", name: "네오프렌 다이브 재킷", desc: "턱까지 감싸는 딥 틸 네오프렌 재킷에 대각선 은 지퍼와 가슴 테이핑. 네이비 레깅스와 다이브 부츠예요.", price: 7500, grade: "legend", boutiqueSet: "deep-free" },
    { id: "hs_pearl", slot: "neck", name: "바로크 진주 초커", desc: "네이비 초커에 진주 한 줄과 울퉁불퉁한 바로크 진주 드롭을 달았어요.", price: 2500, grade: "rare", boutiqueSet: "deep-free" },
    { id: "hs_fins", slot: "hand", name: "롱 블레이드 핀", desc: "프리다이빙용 긴 날 오리발을 손에 들었어요.", price: 3750, grade: "rare", boutiqueSet: "deep-free" },
    { id: "hs_meshbag", slot: "pack", name: "메시 다이브 백", desc: "물이 빠지는 틸 메시 가방에 노란 손잡이. 등에 멨어요.", price: 3750, grade: "rare", boutiqueSet: "deep-free" },
    // 낱개
    { id: "hs_pin", slot: "head", name: "진주 헤어핀", desc: "금 막대 핀 둘과 진주 셋을 엇갈려 꽂았어요.", price: 3000, grade: "rare" },
    { id: "hs_robe", slot: "back", name: "시스루 비치 로브", desc: "발목까지 오는 비치는 흰 로브. 허리에 금빛 끈을 묶었어요.", price: 5000, grade: "rare" },
    { id: "hs_crochet", slot: "back", name: "크로셰 니트 셋업", desc: "구멍이 송송 난 크림 크로셰 니트에 네이비 쇼츠예요.", price: 5000, grade: "rare" },
    { id: "hs_cooler", slot: "hand", name: "미니 하드 쿨러", desc: "흰 뚜껑 코랄 쿨러. 시원한 음료가 가득해요.", price: 3750, grade: "rare" },
    { id: "hs_sup", slot: "pack", name: "패들보드 패들", desc: "선셋 오렌지 날의 카본 패들을 등에 비스듬히 멨어요.", price: 3750, grade: "rare" },
    // 오라·발자국 (그림 web game/sprites/highEndFx.ts — 몸에 맞춘 컴팩트 오라 · 8방향 발자국)
    { id: "hs_aura_sunset", slot: "aura", name: "선셋 글로우 오라", desc: "몸 뒤로 노을 해가 빛살을 돌리고 발밑엔 노을 고리와 윤슬이 반짝여요. 금빛 불티가 허리를 돌다 2.8초마다 해넘이 섬광이 터져요.", price: 10000, grade: "legend" },
    { id: "hs_aura_biolum", slot: "aura", name: "바다 반딧불 오라", desc: "발밑에 빛나는 물웅덩이가 고이고 플랑크톤이 두 높이로 엇갈려 돌며 색이 바뀌어요. 2.4초마다 물결이 퍼지며 빛 방울이 톡톡 터져요.", price: 8750, grade: "legend" },
    { id: "hs_feet_ripple", slot: "feet", name: "물결 발자국", desc: "걸음마다 젖은 발자국에서 물결 두 겹이 퍼지고 물방울 왕관이 튀어요. 밤엔 물결이 푸르게 빛나요.", price: 6250, grade: "legend" },
    { id: "hs_aura_seaglass", slot: "aura", name: "시글라스 오라", desc: "민트·하늘·호박·흰·분홍 유리 조각이 두 높이로 구르며 돌아요. 2.6초마다 몸 뒤로 무지개 프리즘이 번쩍해요.", price: 8750, grade: "legend" },
    { id: "hs_aura_pearl", slot: "aura", name: "진주 버블 오라", desc: "발밑 진주 목걸이 고리 위로 무지갯빛 방울이 흔들흔들 솟아 터져요. 3초마다 큰 방울이 부풀어 펑 터져요.", price: 7500, grade: "legend" },
    { id: "hs_aura_neon", slot: "aura", name: "네온 서프 링", desc: "발밑에 두 겹 네온 고리가 돌고 빛이 고리를 달려요. 네온 기둥이 솟고 2.5초마다 빛 고리가 몸을 훑으며 네온 물방울이 솟아요.", price: 8750, grade: "legend" },
    { id: "hs_feet_glitter", slot: "feet", name: "반짝 모래 발자국", desc: "모래에 발자국이 눌리고 찍을 때마다 금빛 별이 반짝, 무지개 유리가루가 튀어요.", price: 6250, grade: "legend" },
  ] as const).map((it): ItemDef => ({ ...it, kind: "cosmetic", durationMs: COSMETIC_DURATION_MS, boutique: "sea" })),
  // 캠핑장 「트레일 부티크」
  ...([
    // 알파인 셸
    { id: "hc_tbucket", slot: "head", name: "테크 버킷햇", desc: "발수 차콜 버킷햇에 오렌지 턱끈. 비 와도 끄떡없어요.", price: 3000, grade: "rare", boutiqueSet: "alpine-shell" },
    { id: "hc_shell", slot: "back", name: "3레이어 셸 재킷", desc: "후드를 푹 눌러쓴 블레이즈 오렌지 방수 셸. 방수 지퍼와 차콜 소맷단, 차콜 팬츠와 트레일 러너예요.", price: 7500, grade: "legend", boutiqueSet: "alpine-shell" },
    { id: "hc_sacoche", slot: "neck", name: "사코슈", desc: "가슴에 비스듬히 멘 작은 검정 사코슈. 오렌지 지퍼예요.", price: 2500, grade: "rare", boutiqueSet: "alpine-shell" },
    { id: "hc_tmug", slot: "hand", name: "티타늄 머그", desc: "은은한 보랏빛이 도는 티타늄 머그예요.", price: 3750, grade: "rare", boutiqueSet: "alpine-shell" },
    { id: "hc_rolltop", slot: "pack", name: "롤탑 백팩", desc: "윗단을 돌돌 말아 잠그는 차콜 방수 백팩. 오렌지 버클이에요.", price: 3750, grade: "rare", boutiqueSet: "alpine-shell" },
    // 블랙 테크 트레일
    { id: "hc_nylcap", slot: "head", name: "나일론 볼캡", desc: "검정 나일론 볼캡에 반사 띠. 밤길에 은빛으로 빛나요.", price: 3000, grade: "rare", boutiqueSet: "black-trail" },
    { id: "hc_puffer", slot: "back", name: "글로시 퍼퍼 베스트 & 카고 조거", desc: "턱까지 올라오는 광택 블랙 패딩 조끼를 회색 후디 위에. 카고 조거와 블루 포인트 스니커즈예요.", price: 7500, grade: "legend", boutiqueSet: "black-trail" },
    { id: "hc_gaiter", slot: "neck", name: "넥 게이터", desc: "턱까지 올라오는 그래파이트 넥 게이터. 반사 줄이 있어요.", price: 2500, grade: "rare", boutiqueSet: "black-trail" },
    { id: "hc_poles", slot: "hand", name: "카본 트레킹 폴", desc: "가벼운 검정 카본 폴. 블루 손목 끈이에요.", price: 3750, grade: "rare", boutiqueSet: "black-trail" },
    { id: "hc_harness", slot: "pack", name: "X 하네스 데이팩", desc: "은빛 번지 끈을 X로 건 작은 블랙 데이팩이에요.", price: 3750, grade: "rare", boutiqueSet: "black-trail" },
    // 유틸리티 카고
    { id: "hc_campcap", slot: "head", name: "5패널 캠프캡", desc: "납작한 챙의 카키 캠프캡. 오렌지 탭이 포인트예요.", price: 3000, grade: "rare", boutiqueSet: "utility-cargo" },
    { id: "hc_utility", slot: "back", name: "유틸리티 셔츠재킷 & 카고", desc: "가슴 덮개 주머니 둘 달린 올리브 셔츠재킷에 탄 카고 팬츠와 갈색 부츠예요.", price: 5000, grade: "rare", boutiqueSet: "utility-cargo" },
    { id: "hc_lanyard", slot: "neck", name: "카라비너 랜야드", desc: "오렌지·올리브 파라코드 끝에 은 카라비너와 열쇠를 걸었어요.", price: 2500, grade: "rare", boutiqueSet: "utility-cargo" },
    { id: "hc_lantern", slot: "hand", name: "LED 원통 랜턴", desc: "따뜻한 빛이 나는 올리브 원통 랜턴. 고리 손잡이예요.", price: 3750, grade: "rare", boutiqueSet: "utility-cargo" },
    { id: "hc_molle", slot: "pack", name: "몰리 데이팩", desc: "웨빙 줄이 촘촘한 올리브 데이팩. 옆엔 은빛 물병을 꽂았어요.", price: 7000, grade: "legend", boutiqueSet: "utility-cargo" },
    // 폴라 플리스
    { id: "hc_earwarmer", slot: "head", name: "셰르파 이어워머", desc: "초콜릿 밴드에 복슬복슬 크림 셰르파 귀마개예요.", price: 3000, grade: "rare", boutiqueSet: "polar-fleece" },
    { id: "hc_sherpa", slot: "back", name: "셰르파 하프집 플리스", desc: "크림 부클 셰르파에 턱까지 올라오는 초콜릿 깃과 어깨·주머니. 금 지퍼, 초콜릿 팬츠와 스웨이드 클로그예요.", price: 7500, grade: "legend", boutiqueSet: "polar-fleece" },
    { id: "hc_camera", slot: "neck", name: "미러리스 카메라", desc: "가죽 끈에 건 은빛 미러리스 카메라. 렌즈가 푸르게 반짝여요.", price: 2500, grade: "rare", boutiqueSet: "polar-fleece" },
    { id: "hc_tumbler", slot: "hand", name: "빅 텀블러", desc: "은빛 뚜껑의 세이지 대용량 텀블러예요.", price: 3750, grade: "rare", boutiqueSet: "polar-fleece" },
    { id: "hc_chairbag", slot: "pack", name: "캠핑 체어 백", desc: "접은 캠핑 의자를 넣은 원통 가방을 등에 비스듬히 멨어요.", price: 3750, grade: "rare", boutiqueSet: "polar-fleece" },
    // 오로라 트레커
    { id: "hc_lampbeanie", slot: "head", name: "헤드램프 비니", desc: "라일락 골지 비니 위에 검정 헤드램프. 밤엔 민트빛으로 비춰요.", price: 3000, grade: "rare", boutiqueSet: "aurora-trek" },
    { id: "hc_holo", slot: "back", name: "오로라 숏 패딩", desc: "보랏빛 위로 민트·분홍·하늘빛이 비치는 홀로그램 숏 패딩. 검정 레깅스와 흰 부츠예요.", price: 7500, grade: "legend", boutiqueSet: "aurora-trek" },
    { id: "hc_reflect", slot: "neck", name: "리플렉티브 넥워머", desc: "은빛 반사 원단 넥워머에 라일락 줄이에요.", price: 2500, grade: "rare", boutiqueSet: "aurora-trek" },
    { id: "hc_orb", slot: "hand", name: "오로라 구슬 랜턴", desc: "유리구슬 안에서 오로라 빛이 일렁이는 작은 랜턴이에요.", price: 3750, grade: "rare", boutiqueSet: "aurora-trek" },
    { id: "hc_sleeping", slot: "pack", name: "슬리핑백 롤", desc: "라일락 침낭을 돌돌 말아 검정 끈으로 등에 가로로 멨어요.", price: 3750, grade: "rare", boutiqueSet: "aurora-trek" },
    // 글램핑 라운지
    { id: "hc_knitband", slot: "head", name: "꼬임 니트 헤어밴드", desc: "앞을 한 번 꼰 아이보리 꽈배기 니트 헤어밴드예요.", price: 3000, grade: "rare", boutiqueSet: "glamping-lounge" },
    { id: "hc_liner", slot: "back", name: "퀼티드 라이너 롱코트", desc: "양파 누빔 세이지 롱코트를 앞을 열고. 안엔 아이보리 니트, 크림 뮬이에요.", price: 7500, grade: "legend", boutiqueSet: "glamping-lounge" },
    { id: "hc_stole", slot: "neck", name: "블랭킷 스톨", desc: "세이지 줄이 들어간 아이보리 블랭킷을 어깨에 둘렀어요. 끝에 술이 달랑여요.", price: 2500, grade: "rare", boutiqueSet: "glamping-lounge" },
    { id: "hc_kettle", slot: "hand", name: "구스넥 드립 주전자", desc: "크림 무광 구스넥 주전자. 손잡이는 나무예요.", price: 3750, grade: "rare", boutiqueSet: "glamping-lounge" },
    { id: "hc_tote", slot: "pack", name: "캔버스 토트", desc: "아이보리 캔버스에 가죽 손잡이. 어깨에 툭 걸쳤어요.", price: 3750, grade: "rare", boutiqueSet: "glamping-lounge" },
    // 낱개
    { id: "hc_trapper", slot: "head", name: "테크 트래퍼 햇", desc: "올리브 나일론 트래퍼에 크림 셰르파 귀덮개를 내렸어요.", price: 3000, grade: "rare" },
    { id: "hc_poncho", slot: "back", name: "테크 판초", desc: "후드를 쓰고 무릎까지 내려오는 테라코타 방수 판초. 크림 배색 띠예요.", price: 5000, grade: "rare" },
    { id: "hc_track", slot: "back", name: "나일론 트랙 셋업", desc: "흰 줄 넣은 네이비 나일론 트랙 재킷과 팬츠 한 벌이에요.", price: 5000, grade: "rare" },
    { id: "hc_radio", slot: "hand", name: "포터블 라디오", desc: "안테나를 뽑은 작은 캠핑 라디오. 오렌지 다이얼이 켜져 있어요.", price: 3750, grade: "rare" },
    { id: "hc_downcape", slot: "pack", name: "다운 블랭킷 케이프", desc: "머스터드 다운 블랭킷을 망토처럼 어깨에 둘렀어요. 목 앞 은 스냅이에요.", price: 3750, grade: "rare" },
    // 오라·발자국 (그림 web game/sprites/highEndFx.ts — 몸에 맞춘 컴팩트 오라 · 8방향 발자국)
    { id: "hc_aura_aurora", slot: "aura", name: "오로라 커튼 오라", desc: "머리 위로 오로라 두 겹이 일렁이고 양옆으로 빛 커튼이 내려와요. 3초마다 오로라가 환해지며 별똥별이 가로질러요.", price: 10000, grade: "legend" },
    { id: "hc_aura_ember", slot: "aura", name: "캠프파이어 불씨 오라", desc: "발밑 불 고리 위로 모닥불꽃 넷이 돌고 불씨가 나선으로 솟아요. 2.6초마다 장작이 탁 튀며 큰 불꽃이 날아올라요.", price: 8750, grade: "legend" },
    { id: "hc_feet_lug", slot: "feet", name: "러그 솔 부츠 자국", desc: "깊은 러그 밑창 자국이 찍히고 걸음마다 흙과 눈덩이가 튀며 흙먼지가 피어요. 밤엔 밑창 반사 점이 빛나요.", price: 6250, grade: "legend" },
    { id: "hc_aura_stars", slot: "aura", name: "별자리 오라", desc: "머리 위 별 다섯이 차례로 이어져 금빛으로 번쩍하고, 가슴 둘레엔 별이 돌아요. 2.4초마다 별똥별이 발밑 별지도로 떨어져요.", price: 8750, grade: "legend" },
    { id: "hc_aura_lantern", slot: "aura", name: "플로팅 랜턴 오라", desc: "종이 랜턴 여섯이 두 높이로 둥실 돌고 발밑엔 꼬마전구 고리가 깜빡여요. 3초마다 새 랜턴이 하나 떠올라요.", price: 8750, grade: "legend" },
    { id: "hc_aura_compass", slot: "aura", name: "트레일 컴퍼스 링", desc: "발밑 홀로그램 나침반이 돌고 웨이포인트 넷이 허리를 돌아요. 2.6초마다 방향 핑이 퍼지며 주황으로 번쩍해요.", price: 7500, grade: "legend" },
    { id: "hc_feet_firefly", slot: "feet", name: "반딧불 발자국", desc: "풀이 눌린 발자국마다 반딧불이 꼬리 빛을 끌며 날아올라요. 밤엔 연둣빛으로 번져요.", price: 7000, grade: "legend" },
  ] as const).map((it): ItemDef => ({ ...it, kind: "cosmetic", durationMs: COSMETIC_DURATION_MS, boutique: "camp" })),
  // 12/12 부티크 펫·탈것 30종 (boutique · slot pet — 그 맵 부티크 상인 창 「펫·탈것」 묶음에서 영구로만. 표 boutiquePets.ts, 그림 web game/sprites/boutiquePets).
  //  price = 영구 값 ÷ 4 (boutiquePrice). 등급은 부티크 규칙 그대로: 25,000P 넘는 프리미엄(탈것) = 전설, 펫 = 희귀
  ...BOUTIQUE_PET_ROWS.map((r): ItemDef => ({ id: r.id, kind: "cosmetic", slot: "pet", name: r.name, desc: r.desc, price: r.value / 4, grade: r.ride ? "legend" : "rare", durationMs: COSMETIC_DURATION_MS, boutique: r.map })),
  // 12/5 달물결 심해 동료 물고기 5종 × 색 4 (기본 + 비늘 10개로 여는 색 셋). 상점·교환소에 없고 사거나 팔 수 없다 — 심해 판에서 영구로 나온다 (web lib/deep/mateService).
  //  값 0 (꾸미기 점수 0). 그림·따라다니기 web game/sprites/mateFish.ts
  ...MATE_FISH_ROWS.flatMap(([sp, name, desc, colors]) =>
    colors.map((c, i): ItemDef => ({ id: i ? `mf_${sp}_c${i}` : `mf_${sp}`, kind: "cosmetic", slot: "mate", name: i ? `${name} (${c})` : name, desc, price: 0 })),
  ),
  // 긴급 의뢰 100% 보상 상자: 받으면 가방(소모품)에 들어가고 [열기]로 연다. 내용물은 (의뢰, 계정)으로 미리 정해진다 (web lib/forage/quests/urgent openBox)
  { id: "u_box_pocket", kind: "box", grade: "rare", name: "수집가의 뒷주머니", desc: "수집가 유령이 슬쩍 건넨 주머니. 열면 도장이나 염색권, 희귀 물고기가 나와요.", price: 0, urgent: true },

  { id: "decor_candles", kind: "decor", name: "촛불 한 쌍", desc: "묘비 양옆에 작은 촛불.", price: 90, durationMs: DECOR_DURATION_MS },
  { id: "decor_wreath", kind: "decor", name: "꽃 화환", desc: "묘비 앞에 둥근 화환.", price: 150, durationMs: DECOR_DURATION_MS },
  { id: "decor_ribbon", kind: "decor", name: "추모 리본", desc: "검은 리본 하나.", price: 90, durationMs: DECOR_DURATION_MS },
  { id: "decor_lantern", kind: "decor", name: "작은 석등", desc: "묘비 옆을 은은히 밝혀요.", price: 180, durationMs: DECOR_DURATION_MS },
  { id: "decor_ghostcat", kind: "decor", name: "유령 고양이", desc: "묘비 위에서 졸고 있어요.", price: 240, durationMs: DECOR_DURATION_MS },
  { id: "decor_stars", kind: "decor", name: "별빛", desc: "묘비 위로 별가루가 내려요.", price: 360, durationMs: DECOR_DURATION_MS },
  { id: "decor_rainbow", kind: "decor", name: "무지개", desc: "묘비 위에 작은 무지개가 걸려요.", price: 300, durationMs: DECOR_DURATION_MS },
  { id: "decor_butterfly", kind: "decor", name: "나비", desc: "나비 몇 마리가 묘비 둘레를 날아요.", price: 210, durationMs: DECOR_DURATION_MS },
  { id: "decor_snowman", kind: "decor", name: "눈사람", desc: "묘비 옆을 지키는 작은 눈사람.", price: 150, durationMs: DECOR_DURATION_MS },
  { id: "decor_flowerpot", kind: "decor", name: "화분", desc: "묘비 앞에 작은 화분 하나.", price: 90, durationMs: DECOR_DURATION_MS },

  // ── 23번 확성기: 지금 채널 / 모든 채널. 문장은 서버가 금칙어·도배를 거른 뒤 서명한 증서로만 퍼진다 ──
  { id: "mega_ch", kind: "megaphone", name: "확성기", desc: "지금 채널 모두의 확성기 창에 한마디(60자)를 띄워요.", price: 100 },
  { id: "mega_all", kind: "megaphone", name: "전체 확성기", desc: "모든 채널에 한마디(60자)를 크게 외쳐요.", price: 300 },

  // ── 46번 염색권: 부위(머리·몸·포인트) 하나를 무작위 팔레트에서 60초 안에 찾아 칠한다. 종류마다 색 범위·흔들림·특수 색 확률이 다르다 ──
  // 11/12: 원색·파스텔·형광·금속·반짝 추가 (값 순). 특수 색(금빛 광택·반짝이·무지개·야광)은 판 어딘가에 드물게 숨어 있다.
  // 값은 economy.ts 경제 표 기준 (하루 약 200P): 얼룩 450 ~ 무지개 1,500 사이에 끼우고, 특수 색이 잘 나오는 반짝만 1,800
  { id: "dye_basic", kind: "dye", name: "얼룩 염색권", desc: "물감이 몇 가지뿐인 팔레트. 조준점이 많이 흔들려요. 운이 좋으면 마음에 드는 색이!", price: 500, dye: { mode: "random", tier: 1 } },
  { id: "dye_vivid", kind: "dye", name: "원색 염색권", desc: "새빨강·샛노랑·새파랑처럼 쨍한 원색과 흑백이 가득한 팔레트. 조준점은 조금 흔들려요.", price: 750, dye: { mode: "random", tier: 4 } },
  { id: "dye_pastel", kind: "dye", name: "파스텔 염색권", desc: "솜사탕처럼 부드러운 파스텔 색 팔레트. 조준점은 조금 흔들려요.", price: 750, dye: { mode: "random", tier: 5 } },
  { id: "dye_neon", kind: "dye", name: "형광 염색권", desc: "눈이 번쩍 뜨이는 형광 색 팔레트. 어두운 곳에서 빛나는 야광 색이 가끔 숨어 있어요.", price: 1000, dye: { mode: "random", tier: 6 } },
  { id: "dye_fine", kind: "dye", name: "고운 염색권", desc: "색이 꽤 다양한 팔레트. 조준점도 덜 흔들려요.", price: 1250, dye: { mode: "random", tier: 2 } },
  { id: "dye_metal", kind: "dye", name: "금속 염색권", desc: "금·은·동과 흑백의 금속 팔레트. 번쩍이는 금빛 광택이 비교적 잘 나와요.", price: 1500, dye: { mode: "random", tier: 7 } },
  { id: "dye_rainbow", kind: "dye", name: "무지개 염색권", desc: "온갖 색이 다 있는 큰 팔레트. 조준점이 거의 흔들리지 않아요.", price: 2000, dye: { mode: "random", tier: 3 } },
  { id: "dye_sparkle", kind: "dye", name: "반짝 염색권", desc: "특수 색(금빛 광택·반짝이·무지개·야광)이 다른 염색권보다 조금 더 잘 나오는 팔레트. 조준점은 덜 흔들려요.", price: 3000, dye: { mode: "random", tier: 8 } },

  // 묘비 디자인권 (포인트로 만드는 특별 묘비). id = "gs_" + 디자인 id
  { id: "gs_coffee", kind: "graveStyle", name: "식은 커피잔 묘비", desc: "마지막 한 모금은 끝내 마시지 못했다.", price: 450 },
  { id: "gs_duck", kind: "graveStyle", name: "오리 인형 묘비", desc: "모니터 옆에서 하소연을 끝까지 들어 준 친구.", price: 540 },
  { id: "gs_404", kind: "graveStyle", name: "404호 비석", desc: "아무리 찾아도 안 나오는 그 호실.", price: 540 },
  { id: "gs_monitor", kind: "graveStyle", name: "모니터 묘비", desc: "퇴근하고도 안 끈 모니터. 커서가 아직 깜빡여요.", price: 680 },
  { id: "gs_sakura", kind: "graveStyle", name: "벚꽃 비석", desc: "꽃잎이 내려앉는 비석.", price: 680 },
  { id: "gs_server", kind: "graveStyle", name: "자판기 묘비", desc: "동전만 삼키고 끝내 아무것도 안 내줬다. 불은 아직 깜빡여요.", price: 810 },
  { id: "gs_rocket", kind: "graveStyle", name: "못 쏜 로켓", desc: "카운트다운만 세 번 하고 멈춘 로켓.", price: 900 },
  { id: "gs_angel", kind: "graveStyle", name: "대리석 천사상", desc: "날개를 접은 작은 천사.", price: 1080 },
  { id: "gs_crystal", kind: "graveStyle", name: "수정 묘비", desc: "밤에 은은하게 빛나요.", price: 1440 },
  { id: "gs_gold", kind: "graveStyle", name: "황금 비석", desc: "가장 빛나던 아이디어에게.", price: 1800 },

  // 12/17 반짝 공방 말풍선 테마 18종 (protocol bubbleThemes — 영구로만, 값 = price)
  ...BUBBLE_THEMES.map((r): ItemDef => ({ id: r.id, kind: "cosmetic", slot: "bubble", name: r.name, desc: r.desc, price: r.price, grade: r.grade, spark: true })),
  // 12/17 반짝 공방 이름표 테마 18종 (protocol nameThemes — 이름 글자 칸, 영구로만, 값 = price)
  ...NAME_THEMES.map((r): ItemDef => ({ id: r.id, kind: "cosmetic", slot: "nameColor", name: r.name, desc: r.desc, price: r.price, tierPrice: NAME_THEME_GRADE_SCORE_PRICE[r.grade], grade: r.grade, spark: true })),
]));

/**
 * 묘비 디자인. 맵 분위기는 모두 같고, 묘비마다 디자인을 골라 세운다.
 * free = 누구나 고를 수 있음, 나머지는 같은 id의 "gs_" 디자인권이 있어야 한다(쓰면 소모).
 * "auto"는 명세의 생존 기간 규칙(나무 팻말 → 작은 비석 → 큰 비석 → 석탑)을 따른다.
 */
export const GRAVE_STYLES = [
  { id: "auto", name: "자동 (살아온 기간에 따라)", free: true },
  { id: "wood", name: "나무 팻말", free: true },
  { id: "stone", name: "둥근 비석", free: true },
  { id: "tall", name: "큰 비석", free: true },
  { id: "cross", name: "십자 묘비", free: true },
  { id: "pagoda", name: "석탑", free: true },
  { id: "coffee", name: "식은 커피잔 묘비", free: false },
  { id: "duck", name: "오리 인형 묘비", free: false },
  { id: "404", name: "404호 비석", free: false },
  { id: "monitor", name: "모니터 묘비", free: false },
  { id: "sakura", name: "벚꽃 비석", free: false },
  { id: "server", name: "자판기 묘비", free: false },
  { id: "rocket", name: "못 쏜 로켓", free: false },
  { id: "angel", name: "대리석 천사상", free: false },
  { id: "crystal", name: "수정 묘비", free: false },
  { id: "gold", name: "황금 비석", free: false },
] as const;
export type GraveStyleId = (typeof GRAVE_STYLES)[number]["id"];
const styleMap = new Map<string, (typeof GRAVE_STYLES)[number]>(GRAVE_STYLES.map((g) => [g.id, g]));
export function isGraveStyle(id: unknown): id is GraveStyleId {
  return typeof id === "string" && styleMap.has(id);
}
export function isFreeStyle(id: string): boolean {
  return styleMap.get(id)?.free === true;
}
/** 유료 디자인의 디자인권 아이템 id (무료면 null) */
export function styleItemId(id: string): string | null {
  return isGraveStyle(id) && !isFreeStyle(id) ? `gs_${id}` : null;
}

/**
 * 상점에서 파는 종류 (F8: 묘비 꾸미기는 당분간 상점 목록에서 숨긴다 — 데이터·API·가방의 묘비에 놓기는 그대로).
 */
// 11/21 확성기는 판매 중지 (마을 소식으로 바뀜 — 아이템·API는 그대로, 가진 것은 가방에 남는다)
/** 11/28 폭죽은 상점에서 내렸다 (운영자 「어차피 안 써서」 — 가진 것은 그대로 쏘고, 꾸러미·초대·선물상자 보상도 그대로) */
/** 상점 목록에 나오는지. 펫은 상점에서 팔지 않는다 (동물원 사육사에게서 영구로만 — ZOO_PETS) */
/** 11/19 계절 한정 세트(seasonSet)도 잡화점에 없다 (계절 보따리상에서만 — SEASON_SETS). 11/22 붕어빵 수레 한정(alley)도 */
export function isShopListed(item: Pick<ItemDef, "kind"> & { slot?: CosmeticSlot; staff?: true; champ?: true; chair?: true; deepRace?: true; quest?: true; urgent?: true; ghost?: true; event?: true; invite?: true; stargaze?: true; story?: true; seasonSet?: string; alley?: true; raft?: true; farm?: true; select?: true; boutique?: string; spark?: true }): boolean {
  return SHOP_KINDS.includes(item.kind) && item.slot !== "pet" && item.slot !== "mate" && !item.staff && !item.champ && !item.chair && !item.deepRace && !item.quest && !item.urgent && !item.ghost && !item.event && !item.invite && !item.stargaze && !item.story && !item.seasonSet && !item.alley && !item.raft && !item.farm && !item.select && !item.boutique && !item.spark;
}
/** 12월 크리스마스 이벤트 한정인지 (상점·포인트로 살 수 없다 — 선물상자에서만) */
export function isEventItem(id: unknown): boolean {
  return typeof id === "string" && byId.get(id)?.event === true;
}
/** 크리스마스 선물상자 아이템 id */
export const XMAS_BOX_ID = "xm_box";
/** 크리스마스 선물상자에서 나오는 꾸미기 id 전부 (카탈로그 순서) */
export const XMAS_SET_IDS: readonly string[] = ITEMS.filter((i) => i.event && i.kind === "cosmetic").map((i) => i.id);

const byId = new Map(ITEMS.map((i) => [i.id, i]));
export function itemById(id: string): ItemDef | undefined {
  return byId.get(id);
}

// ── 11/19 계절 한정 세트: 기간 한정 노점 「계절 보따리상」에서만 파는 한 벌 (판매 일정·노점은 web lib/seasonShop) ──

/** 한 벌 덤: 한 벌(다섯 점, 사내 체육대회는 네 점)을 다 입으면 칭호(title — 처음 다 입은 날 얻고 남는다)와 꾸미기 점수 +look, 작은 겉모습 연출 (능력치·포인트는 주지 않는다) */
export type SeasonSetDef = {
  id: string;
  name: string;
  /** 한 벌 (부위마다 하나) */
  items: readonly string[];
  /** 다 입으면 얻는 칭호 (TITLE_IDS) */
  title: TitleId;
  /** 다 입은 동안 꾸미기 점수 + (web lib/lookScore) */
  look: number;
  /** 덤 연출 한 줄 (화면 안내) */
  fx: string;
};
export const SEASON_SETS: readonly SeasonSetDef[] = [
  { id: "snow-commute", name: "첫눈 출근길", items: ["sc_earflap", "sc_padding", "sc_goguma", "sc_breath", "sc_snowduck"], title: "t_ssSnow", look: 100, fx: "다 입으면 발밑에 눈송이가 가끔 반짝여요." },
  { id: "santa-intern", name: "산타 견습 요정", items: ["si_elfhat", "si_sack", "si_cookie", "si_bulbs", "si_wrap"], title: "t_ssSanta", look: 120, fx: "다 입으면 이름표 옆에 작은 금종이 달려요." },
  // 11/20 나머지 여섯 벌 (코디 기획안 값 그대로)
  { id: "overtime-fairy", name: "야근 요정", items: ["of_antenna", "of_a4wings", "of_drink", "of_postit", "of_blueglow"], title: "t_ssOvertime", look: 80, fx: "다 입으면 밤에 머리 위 형광등이 한 번 더 깜빡여요." },
  { id: "fog-keeper", name: "안개 묘지기", items: ["gk_moonwreath", "gk_firefly", "gk_stonepack", "gk_fadesteps", "gk_owl"], title: "t_ssFog", look: 150, fx: "다 입으면 밤에 발밑 안개가 푸르게 빛나요." },
  { id: "seollal-magpie", name: "설날 까치", items: ["sm_jobawi", "sm_saekdong", "sm_pouch", "sm_magpie", "sm_saekname"], title: "t_ssMagpie", look: 120, fx: "다 입으면 걸을 때 금빛 복 글자가 가끔 떠올라요." },
  { id: "giri-choco", name: "의리 초콜릿", items: ["vc_heartband", "vc_chocobox", "vc_letters", "vc_chocosteps", "vc_envelope"], title: "t_ssGiri", look: 80, fx: "다 입으면 손 흔들 때 작은 하트가 퐁 터져요." },
  { id: "spring-picnic", name: "벚꽃 소풍", items: ["sp_buckethat", "sp_matpack", "sp_gimbap", "sp_sprouts", "sp_bee"], title: "t_ssPicnic", look: 80, fx: "다 입으면 서 있을 때 벚꽃잎이 한 장씩 내려앉아요." },
  { id: "sports-day", name: "사내 체육대회", items: ["sd_headband", "sd_baton", "sd_flag", "sd_dash"], title: "t_ssSports", look: 60, fx: "다 입으면 달릴 때 흙먼지가 조금 더 크게 일어요." },
  // 11/20 새 다섯 벌 (코디 기획안 2차 시안 값 그대로)
  { id: "year-end", name: "송년회 3차", items: ["ye_tiehead", "ye_mic", "ye_tambo", "ye_tipsy", "ye_raccoon"], title: "t_ssYearEnd", look: 100, fx: "다 입으면 서 있을 때 머리 위로 작은 음표가 통통 떠올라요." },
  { id: "sunrise-hike", name: "해맞이 산행", items: ["su_beanie", "su_pack", "su_flask", "su_sunrise", "su_goat"], title: "t_ssSunrise", look: 120, fx: "다 입으면 아침(6~9시)에 몸 둘레가 금빛으로 물들어요." },
  { id: "resolution", name: "작심삼일", items: ["rs_band", "rs_shake", "rs_gymbag", "rs_planner", "rs_day3"], title: "t_ssResol", look: 60, fx: "다 입으면 멈춰 서 있을 때 이마에 땀방울이 반짝 맺혀요." },
  { id: "smelt-fest", name: "빙어 축제", items: ["ic_earmuff", "ic_rod", "ic_icebox", "ic_hotpack", "ic_penguin"], title: "t_ssSmelt", look: 100, fx: "다 입으면 멈춰 서 있을 때 가끔 발밑에서 빙어가 퐁 튀어 올라요." },
  { id: "frost-yard", name: "서리 내린 묘역", items: ["fr_icicle", "fr_cloak", "fr_rime", "fr_icename", "fr_snowbun"], title: "t_ssFrost", look: 150, fx: "다 입으면 밤에 몸 둘레로 작은 눈 결정이 천천히 돌아요." },
];
/**
 * 11/22 골목 붕어빵 수레 코디 한 벌 (계절 세트와 같은 틀 — 칭호·꾸미기 점수 덤. 계절 보따리상 일정에는 없고 수레에서만 판다).
 * 덤 연출은 따로 없다 (fx 빈 문자열)
 */
export const ALLEY_SETS: readonly SeasonSetDef[] = [
  { id: "campus-hoodie", name: "캠퍼스 후드핏", items: ["kc_cap", "kc_hoodie", "kc_phones", "kc_icecoffee", "kc_sneaker"], title: "t_ssCampus", look: 100, fx: "" },
  { id: "winter-date", name: "겨울 데이트룩", items: ["kd_beanie", "kd_coat", "kd_muffler", "kd_bungeo", "kd_lights"], title: "t_ssDate", look: 100, fx: "" },
];
/** 11/22 붕어빵 수레 한정인지 */
export function isAlleyItem(id: unknown): boolean {
  return typeof id === "string" && !!byId.get(id)?.alley;
}
/**
 * 11/28 비밀 수레 「밤의 셀렉트숍」 코디 한 벌 (계절 세트와 같은 틀 — 칭호·꾸미기 점수 덤 + 세트 연출 web game/sprites/selectFx.ts).
 * 영구로만 판다 (selectPrice). 11/29 네 벌 칭호를 모두 얻으면 「셀렉트숍 VIP」 (SELECT_VIP_TITLES)
 */
export const SELECT_SETS: readonly SeasonSetDef[] = [
  { id: "winter-runway", name: "겨울 런웨이", items: ["ns_cateye", "ns_fur", "ns_chain", "ns_quilt", "ns_heels"], title: "t_ssRunway", look: 200, fx: "다 입으면 걸을 때 발밑에 레드카펫이 펼쳐지고 카메라 플래시가 터져요. 앉아 있거나 서 있을 때도 작은 레드카펫이 깔려요." },
  { id: "ski-resort", name: "스키 리조트", items: ["ns_goggle", "ns_ski", "ns_warmer", "ns_pole", "ns_powder"], title: "t_ssPowder", look: 200, fx: "다 입으면 걸음마다 스키 자국이 이어지고 점프하면 가루눈이 터져요. 앉아 있거나 서 있을 때는 발 둘레에 눈 결정이 반짝여요." },
  // 11/29 2차 (발 칸 대신 오라 — 한 벌 다섯 점)
  { id: "hotel-lounge", name: "호텔 라운지", items: ["ns_fedora", "ns_vsuit", "ns_silk", "ns_flute", "ns_chand"], title: "t_ssLounge", look: 200, fx: "다 입으면 머리 위에 작은 금 샹들리에가 떠서 빙글 돌고, 발밑에 따뜻한 빛과 금빛 반짝이가 내려앉아요. 앉아 있거나 서 있을 때도 그대로예요." },
  { id: "yacht-club", name: "요트 클럽", items: ["ns_ycap", "ns_blazer", "ns_knit", "ns_scope", "ns_spray"], title: "t_ssYacht", look: 200, fx: "다 입으면 걸을 때 배가 지나간 듯 물길과 흰 물마루가 퍼지고 금빛 윤슬이 반짝여요. 멈춰 있거나 앉아 있으면 발밑에 바다 한 조각이 찰랑여요." },
];
/** 11/29 셀렉트숍 2차 (세트 ② 호텔 라운지 · ④ 요트 클럽 · 진주 목걸이 페르시안) — 11/29 1차와 같이 상시 판매 (스위치 web lib/selectShop/cart SELECT_WAVE2_OPEN = true) */
export const SELECT_WAVE2_IDS: readonly string[] = ["ns_fedora", "ns_vsuit", "ns_silk", "ns_flute", "ns_chand", "ns_ycap", "ns_blazer", "ns_knit", "ns_scope", "ns_spray", "ns_persian"];
/** 11/29 4세트 칭호 「셀렉트숍 VIP」에 필요한 셀렉트숍 한 벌 칭호 넷 (그 넷을 모두 얻으면 — web lib/titlesServer) */
export const SELECT_VIP_TITLES: readonly string[] = ["t_ssRunway", "t_ssPowder", "t_ssLounge", "t_ssYacht"];
/** 11/28 셀렉트숍 한정인지 */
export function isSelectItem(id: unknown): boolean {
  return typeof id === "string" && !!byId.get(id)?.select;
}
/** 11/28 셀렉트숍 영구 값 (price × 영구 배율, 셀렉트숍 물건이 아니면 null) */
export function selectPrice(id: string): number | null {
  const it = byId.get(id);
  return it?.select ? it.price * PERMANENT_MULTIPLIER : null;
}

// ── 12/12 하이엔드 코디 (바닷가 「마리나 부티크」 · 캠핑장 「트레일 부티크」 — web lib/boutique) ──
export type BoutiqueMap = "sea" | "camp";
/** 한 벌 (머리 · 옷 · 목 · 손 · 등). 세트 효과 없음 — 부티크 창 묶음 줄·한 벌 입어 보기에만 쓴다 */
export type BoutiqueSetDef = { id: string; name: string; genre: string; map: BoutiqueMap; items: readonly string[] };
export const BOUTIQUE_SETS: readonly BoutiqueSetDef[] = [
  { id: "sand-linen", name: "샌드 리넨", genre: "미니멀 럭셔리", map: "sea", items: ["hs_raffia",  "hs_linen",  "hs_shadecord",  "hs_pvctote",  "hs_parasol"] },
  { id: "black-surf", name: "블랙 서프 테크", genre: "테크웨어", map: "sea", items: ["hs_shield",  "hs_rash",  "hs_drybag",  "hs_actioncam",  "hs_carbon"] },
  { id: "sunset-club", name: "선셋 비치 클럽", genre: "리조트", map: "sea", items: ["hs_visor",  "hs_terry",  "hs_beads",  "hs_spritz",  "hs_towelroll"] },
  { id: "harbor-street", name: "하버 스트릿", genre: "스트릿", map: "sea", items: ["hs_beanie",  "hs_anorak",  "hs_cuban",  "hs_cruiser",  "hs_sling"] },
  { id: "coast-runner", name: "코스트 러너", genre: "애슬레저", map: "sea", items: ["hs_runcap",  "hs_runset",  "hs_neckband",  "hs_bottle",  "hs_hydro"] },
  { id: "deep-free", name: "딥블루 프리다이브", genre: "네오프렌 쿠튀르", map: "sea", items: ["hs_mask",  "hs_neo",  "hs_pearl",  "hs_fins",  "hs_meshbag"] },
  { id: "alpine-shell", name: "알파인 셸", genre: "고프코어", map: "camp", items: ["hc_tbucket",  "hc_shell",  "hc_sacoche",  "hc_tmug",  "hc_rolltop"] },
  { id: "black-trail", name: "블랙 테크 트레일", genre: "테크웨어", map: "camp", items: ["hc_nylcap",  "hc_puffer",  "hc_gaiter",  "hc_poles",  "hc_harness"] },
  { id: "utility-cargo", name: "유틸리티 카고", genre: "유틸리티", map: "camp", items: ["hc_campcap",  "hc_utility",  "hc_lanyard",  "hc_lantern",  "hc_molle"] },
  { id: "polar-fleece", name: "폴라 플리스", genre: "셰르파 무드", map: "camp", items: ["hc_earwarmer",  "hc_sherpa",  "hc_camera",  "hc_tumbler",  "hc_chairbag"] },
  { id: "aurora-trek", name: "오로라 트레커", genre: "홀로그램 아웃도어", map: "camp", items: ["hc_lampbeanie",  "hc_holo",  "hc_reflect",  "hc_orb",  "hc_sleeping"] },
  { id: "glamping-lounge", name: "글램핑 라운지", genre: "미니멀 럭셔리", map: "camp", items: ["hc_knitband",  "hc_liner",  "hc_stole",  "hc_kettle",  "hc_tote"] },
];
/** 12/12 하이엔드 코디인지 (맵 상관없이) */
export function isBoutiqueItem(id: unknown): boolean {
  return typeof id === "string" && !!byId.get(id)?.boutique;
}
/** 12/12 하이엔드 코디 영구 값 (price × 영구 배율, 아니면 null) */
export function boutiquePrice(id: string): number | null {
  const it = byId.get(id);
  return it?.boutique ? it.price * PERMANENT_MULTIPLIER : null;
}
/** 12/12 그 맵 부티크에서 파는 꾸미기 id (카탈로그 순서 — 한 벌씩, 낱개는 맨 뒤) */
export function boutiqueIds(map: BoutiqueMap): string[] {
  return ITEMS.filter((i) => i.boutique === map).map((i) => i.id);
}
const seasonSetById = new Map([...SEASON_SETS, ...ALLEY_SETS, ...SELECT_SETS].map((s) => [s.id, s]));
/** 계절 한정 세트 정의 (없으면 undefined) */
export function seasonSetDef(id: string | null | undefined): SeasonSetDef | undefined {
  return id ? seasonSetById.get(id) : undefined;
}
/** 계절 한정 세트 아이템인지 */
export function isSeasonItem(id: unknown): boolean {
  return typeof id === "string" && !!byId.get(id)?.seasonSet;
}
/** 착용 목록에서 다 입은 계절 한정 세트들 (한 벌 다섯 점이 모두 있어야) */
export function seasonSetsOfLook(look: readonly string[] | null | undefined): SeasonSetDef[] {
  if (!look?.length) return [];
  // 11/22 붕어빵 수레 두 벌(ALLEY_SETS)도 같은 덤 (칭호·꾸미기 점수). 11/28 셀렉트숍 두 벌(SELECT_SETS)도
  return [...SEASON_SETS, ...ALLEY_SETS, ...SELECT_SETS].filter((s) => s.items.every((id) => look.includes(id)));
}
/**
 * 계절 한정 아이템 값: day = 하루권(24시간) 값 (펫은 하루권이 없어 null), perm = 영구 값 (하루권 × 영구 배율, 10P 단위 — 펫은 price 그대로).
 * 계절 한정이 아니면 null
 */
export function seasonPrice(id: string): { day: number | null; perm: number } | null {
  const it = byId.get(id);
  if (!it?.seasonSet) return null;
  if (it.slot === "pet") return { day: null, perm: it.price };
  return { day: it.price, perm: Math.round((it.price * PERMANENT_MULTIPLIER) / 10) * 10 };
}
/** 23번 확성기 한마디 최대 글자 수 (코드포인트) */
export const MEGAPHONE_MAX = 60;
/** 실시간 서버가 같은 방송(nonce)을 한 번만 보내려고 기억하는 시간 (5분). 화면·저장 보관 시간은 MEGA_FEED_TTL_MS */
export const MEGAPHONE_TTL_MS = 5 * 60_000;
/** 11/21 마을 소식(옛 확성기 기록) 보관 시간: 하루. 지나면 목록에서 빠지고 저장소에서도 지운다 */
export const MEGA_FEED_TTL_MS = 24 * 60 * 60_000;
export type MegaphoneScope = "channel" | "all";
/** 확성기 아이템이면 퍼지는 범위 (mega_all = 모든 채널), 아니면 null */
export function megaphoneScope(id: unknown): MegaphoneScope | null {
  if (typeof id !== "string" || byId.get(id)?.kind !== "megaphone") return null;
  return id === "mega_all" ? "all" : "channel";
}
/** 화면에 보일 아이템 이름: 카탈로그 이름, 관리자가 만든 고정 색 염색권(dyefix_*)은 "고정 색 염색권", 모르면 id 그대로 */
export function itemName(id: string): string {
  return byId.get(id)?.name ?? (id.startsWith("dyefix_") ? "고정 색 염색권" : id);
}
/** 운영자 전용 꾸미기인지 */
export function isStaffItem(id: unknown): boolean {
  return typeof id === "string" && byId.get(id)?.staff === true;
}
/** 주간 랭킹 1위 전용 모자인지 (사거나 영구로 살 수 없다). 12/5 레이스 1위 오라(raceAura 칸)는 빼고 — 그건 isRaceAura */
export function isChampItem(id: unknown): boolean {
  const it = typeof id === "string" ? byId.get(id) : undefined;
  return it?.champ === true && it.slot !== "raceAura";
}
/** 12/5 레이스 1위 오라 칸(raceAura) 아이템인지 (모두 1위 보상 대여 — 사거나 팔 수 없다) */
export function isRaceAura(id: unknown): boolean {
  return typeof id === "string" && byId.get(id)?.slot === "raceAura";
}
/** 12/5 레이스 오라 칸 아이템 id 전부 */
export const RACE_AURA_IDS: readonly string[] = ITEMS.filter((i) => i.slot === "raceAura").map((i) => i.id);
/**
 * 12/5 레이스마다 1위 오라 (raceAura 칸 대여): single = 랭킹(모드)별 1위 오라, multi = 다관왕 수 → 다관왕 오라 하나.
 * 한 사람이 여러 랭킹 1위면 각각 대신 다관왕 오라 한 벌만 (회장님 독대 duo와 같은 규칙). 같은 레이스의 다른 오라는 새로 줄 때 거둔다
 * (web lib/raceAura lendRaceAura). 다른 레이스 오라끼리는 함께 가지고 [레이스 오라] 칸에서 골라 낀다.
 * 새 레이스(예: 심해 레이스 — 심해 깊이·결재권자 피해량·2관왕)는 여기에 한 줄 + 아이템(raceAura 칸) + 그림(cosmeticFx)만 더하면 된다
 */
export type RaceAuraSet = { readonly single: Readonly<Record<string, string>>; readonly multi: Readonly<Record<number, string>> };
export const RACE_AURA = {
  weekly: { single: { points: "race_points", huntKills: "race_kills", fish: "race_fish" }, multi: { 2: "race_duo", 3: "race_trio" } },
  chair: { single: { normal: "chair_aura_gold", hell: "chair_aura_ember" }, multi: { 2: "chair_aura_stamp" } },
  // 12/5 심해 레이스 (web lib/deep/settle): 심해 깊이 · 결재권자 피해량 · 2관왕
  deep: { single: { depth: "dp_aura_glow", boss: "dp_aura_ink" }, multi: { 2: "dp_aura_duo" } },
} as const satisfies Record<string, RaceAuraSet>;
export type RaceKind = keyof typeof RACE_AURA;
/** 그 레이스 1위 랭킹들 → 받을 오라 하나 (하나면 그 랭킹 오라, 여럿이면 다관왕 오라, 없으면 null) */
export function raceAuraOf(race: RaceKind, boards: readonly string[]): string | null {
  const set: RaceAuraSet = RACE_AURA[race];
  const won = [...new Set(boards)].filter((b) => Object.hasOwn(set.single, b));
  if (won.length === 0) return null;
  if (won.length === 1) return set.single[won[0]];
  return set.multi[won.length] ?? set.multi[Math.max(...Object.keys(set.multi).map(Number))] ?? null;
}
/** 그 레이스의 오라 id 전부 (랭킹별 + 다관왕) */
export function raceAuraIds(race: RaceKind): string[] {
  const set: RaceAuraSet = RACE_AURA[race];
  return [...new Set([...Object.values(set.single), ...Object.values(set.multi)])];
}
/** 11/20 「회장님 독대」 주간 1위 보상 꾸미기인지 (사거나 영구로 살 수 없다) */
export function isChairItem(id: unknown): boolean {
  return typeof id === "string" && byId.get(id)?.chair === true;
}
/** 11/20 「회장님 독대」 주간 1위 보상 꾸미기 id 전부 */
export const CHAIR_ITEM_IDS: readonly string[] = ITEMS.filter((i) => i.chair).map((i) => i.id);
/** 11/20 「회장님 독대」 난이도별 주간 1위 보상 (칭호 · 머리 · 오라 — 한 주 동안 빌려 준다). 11/23 duo = 노멀·헬 모두 1위면 두 벌 대신 이것만 */
export const CHAIR_REWARD = {
  normal: { title: "t_chairNormal", hat: "chair_crown", aura: "chair_aura_gold" },
  hell: { title: "t_chairHell", hat: "chair_band", aura: "chair_aura_ember" },
  duo: { title: "t_chairDuo", hat: "chair_duo_crown", aura: "chair_aura_stamp" },
} as const satisfies Record<string, { title: TitleId; hat: string; aura: string }>;
/** 12/5 심해 레이스 주간 1위 보상 꾸미기인지 (사거나 영구로 살 수 없다 — 머리는 염색은 된다) */
export function isDeepRaceItem(id: unknown): boolean {
  return typeof id === "string" && byId.get(id)?.deepRace === true;
}
/** 12/5 심해 레이스 주간 1위 보상 꾸미기 id 전부 */
export const DEEP_RACE_ITEM_IDS: readonly string[] = ITEMS.filter((i) => i.deepRace).map((i) => i.id);
/** 12/5 심해 레이스 1위 보상 (칭호 · 머리 · 오라 — 한 주 빌려 준다). duo = 두 레이스 모두 1위면 두 벌 대신 이것만 */
export const DEEP_RACE_REWARD = {
  depth: { title: "t_deepDepth", hat: "dp_helmet_gold", aura: "dp_aura_glow" },
  boss: { title: "t_deepBoss", hat: "dp_stamp_hat", aura: "dp_aura_ink" },
  duo: { title: "t_deepDuo", hat: "dp_duo_crown", aura: "dp_aura_duo" },
} as const satisfies Record<string, { title: TitleId; hat: string; aura: string }>;
/** 11/15 수집 의뢰 보상인지 (상점·포인트로 살 수 없다 — 도장 교환소에서 받기만) */
export function isQuestItem(id: unknown): boolean {
  return typeof id === "string" && byId.get(id)?.quest === true;
}
/** 11/15 수집 의뢰 보상 id 전부 (도장 교환소·검증용) */
export const QUEST_ITEM_IDS: readonly string[] = ITEMS.filter((i) => i.quest).map((i) => i.id);
/** 의뢰 이모티콘 묶음 아이템 (가방에 1개 있으면 constants QUEST_EMO_IDS를 쓸 수 있다) */
export const QUEST_EMO_PACK = "qe_pack";
/**
 * 의뢰 보상을 받는 방법: permanent = 영구 꾸미기(착용·벗어 둔 꾸미기에 PERMANENT_UNTIL로, 이미 있으면 못 받음),
 * count = 가방 개수 +1 (염색권 — 쓰면 1개 소모), own = 가방에 1개 (이모티콘 묶음 — 소모되지 않음, 이미 있으면 못 받음),
 * body = 외형 해금 (style 저장소의 소장 외형 목록에 추가)
 */
export function questGrantKind(id: string): "permanent" | "count" | "own" | "body" | null {
  const it = byId.get(id);
  if (!it?.quest) return null;
  if (it.kind === "cosmetic") return "permanent";
  if (it.kind === "dye") return "count";
  if (it.unlock === "body") return "body";
  return it.unlock === "emo" ? "own" : null;
}
/** 주간 랭킹 1위 전용 꾸미기 id 전부 (랭킹 모자 3종 · 쌍둥이 왕관 3종 · 삼관왕 대관) — 새 전용 모자를 줄 때 나머지를 거둔다 */
export const CHAMP_ITEM_IDS: readonly string[] = ITEMS.filter((i) => i.champ && i.slot !== "raceAura").map((i) => i.id);
/** 운영자 전용 꾸미기 id (상점의 운영자 칸·검증용) */
export const STAFF_ITEM_IDS: readonly string[] = ITEMS.filter((i) => i.staff).map((i) => i.id);
/** 운영자가 아니면 착용 목록에서 운영자 전용 꾸미기를 뺀다 (입장 토큰·실시간 서버) */
export function staffGateLook(look: Look, staff: boolean): Look {
  return staff ? look : look.filter((id) => !isStaffItem(id));
}
export function isFireworkId(id: unknown): id is string {
  return typeof id === "string" && byId.get(id)?.kind === "firework";
}
/**
 * 11/20 광역 불꽃쇼 길이 (ms, 마지막 불티가 사라질 때까지). 쇼가 아니면 0.
 * 실시간 서버는 이 길이로 채널(맵)마다 한 번에 하나만 돌린다 — 이미 돌고 있으면 끝난 뒤로 미루거나 거절한다
 */
export const FIREWORK_SHOW_MS: Readonly<Record<string, number>> = { fw_town: 18_000, fw_hangang: 39_000 };
export function fireworkShowMs(id: string): number {
  return FIREWORK_SHOW_MS[id] ?? 0;
}
/** 착용 부위 수 = 착용 목록 최대 길이 (몸 9 + 닉네임 꾸미기 2). 11/22 옷·등 칸을 나눠 9 → 10, 12/5 레이스 오라 칸으로 11, 12/5 동료 물고기 칸으로 12, 12/17 말풍선 칸으로 13 */
export const LOOK_MAX_PARTS = 13;
/** 착용 중인 꾸미기 (부위별 최대 1개, 최대 LOOK_MAX_PARTS개). 서버 브로드캐스트·렌더링용.
 * 이 빌드가 모르는 id는 버린 뒤에 센다 → 옛 실시간 서버(최대 7개)도 새 닉네임 꾸미기만 버리고 나머지는 그대로 받는다 */
export type Look = string[];
/**
 * 11/15 사냥 장비 표시 (사냥터 방에서만 그린다 — web game/sprites/setGearWear): "sgw.{a|h|c}.{세트}{직급}" 또는 "sgw.{a|h|c}.{상점 장비 id}[+]".
 * 서버(web)가 캐릭터 저장값에서 꺼내 증서에 서명해 넣는다. 꾸미기 칸 수(LOOK_MAX_PARTS)에는 세지 않고 최대 HUNT_GEAR_MAX개
 */
// 12/5 세트 순번 4 = 달물결 심해 「심해 출장 패키지」 (옛 실시간 서버는 sgw.?.4?를 버린다 — 그 사람 화면에서만 잠수 장비가 안 보일 뿐)
export const HUNT_GEAR_RE = /^sgw\.[ahc]\.(?:[0-4][0-3]|[a-z]_[a-z_]{1,30}\+?)$/;
export const HUNT_GEAR_MAX = 4;
export const isHuntGearId = (id: unknown): id is string => typeof id === "string" && HUNT_GEAR_RE.test(id);

export function sanitizeLook(raw: unknown): Look {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<CosmeticSlot>();
  const out: string[] = [];
  const gear: string[] = [];
  // 칭호(TITLE_IDS)는 꾸미기가 아니지만 같은 착용 목록에 하나만 실려 다른 사람 화면 머리 위에 보인다 (맨 뒤에 둔다)
  let title: string | null = null;
  for (const id of raw) {
    if (isTitleId(id)) {
      title ??= id;
      continue;
    }
    if (isHuntGearId(id)) {
      if (gear.length < HUNT_GEAR_MAX && !gear.includes(id)) gear.push(id);
      continue;
    }
    const it = typeof id === "string" ? byId.get(id) : undefined;
    if (!it || it.kind !== "cosmetic" || !it.slot || seen.has(it.slot)) continue;
    seen.add(it.slot);
    out.push(it.id);
  }
  const parts = [...out.slice(0, LOOK_MAX_PARTS), ...gear];
  return title ? [...parts, title] : parts;
}

// ── 30번 영구 소유 코디: 상점에서 파는 캐릭터 꾸미기는 모두 영구로도 산다 (24시간 이용권 가격의 4배, 10P 단위 반올림). 영구 착용품·벗어 둔 것은 만료 시각이 PERMANENT_UNTIL ──

/** 영구 소유의 "만료 시각" (2286년). 기간제와 같은 자리(착용·벗어 둠)에 저장되고, 이보다 크거나 같으면 영구로 표시한다 */
export const PERMANENT_UNTIL = 9_999_999_999_999;
export function isPermanentUntil(until: number): boolean {
  return until >= PERMANENT_UNTIL;
}
/** 24시간 이용권 가격 → 영구 소장 가격 배율 (7배에서 4배로 내렸다. 이미 영구로 산 것은 그대로 — 환불하지 않는다) */
export const PERMANENT_MULTIPLIER = 4;
/**
 * 영구로 살 수 있는 꾸미기 → 영구 가격: 상점 목록에 나오는(isShopListed) 부위 있는 캐릭터 꾸미기 전부.
 * 펫(동물원 사육사에게서 영구로만 — ZOO_PETS)·운영자 전용(아래에서 값 0)은 빠지고, 묘비 꾸미기(decor)는 꾸미기 종류가 달라 해당 없음
 */
const permanentPrices = new Map<string, number>(
  ITEMS.filter((it) => it.kind === "cosmetic" && it.slot && isShopListed(it)).map((it) => [it.id, Math.round((it.price * PERMANENT_MULTIPLIER) / 10) * 10] as const),
);
// 운영자 전용 꾸미기는 값 0으로 영구로만 받는다 (운영자인지는 web 서버가 확인한다)
for (const id of STAFF_ITEM_IDS) permanentPrices.set(id, 0);
/** 영구로 살 수 있으면 그 가격, 아니면 null (운영자 전용은 0) */
export function permanentPrice(id: string): number | null {
  return permanentPrices.get(id) ?? null;
}

// ── 동물원 펫: 버드나무 묘역 자리의 동물원 사육사에게서 영구로만 산다 (상점의 기간제 펫 판매는 멈췄다 — isShopListed) ──
// 펫은 착용 부위 "pet" 하나라 한 번에 한 마리만 데리고 다닌다. 산 펫은 영구(PERMANENT_UNTIL)로 착용·벗어 둔 꾸미기에 들어가고,
// 바꾸기·집에 두기는 다른 꾸미기와 같은 입기(/api/me/wear)·벗기(/api/me/unequip)로 한다.
// 가격(I0d 경제 재조정): 보통 유저(하루 20~30분, 약 200P)가 입문 펫(450P)은 2~3번 플레이, 타는 펫(2,000~3,000P)은 열흘~보름쯤 모으는 값.

/** 타는 펫 (ride = 타고 걷는 속도 배율 — 달리기 × 배율이 서버 속도 검증(MAX_VALID_SPEED) 안에 들도록 1.35 이하) */
export type PetDef = { id: string; price: number; ride?: { speed: number } };
/** 사육사 창 순서 (싼 것부터). 하우징이 최종 목표라 펫은 작은 집터(2,000P)보다 싸게 (11/12 사용자 요청) */
/** 11/19 펫 값 올림 배수 (작은 펫·타는 펫). 꾸미기 점수(web lib/lookScore)는 값을 이 배수로 나눠 예전 값으로 센다 */
export const PET_PRICE_UP = 2;
export const PET_RIDE_PRICE_UP = 3;
export const ZOO_PETS: readonly PetDef[] = [
  { id: "pet_slime", price: 900 },
  { id: "pet_duck", price: 900 },
  { id: "pet_ham", price: 1000 }, // 11/15 말랑 꾸미기 묶음
  { id: "pet_hog", price: 1000 }, // 11/17 새 펫 묶음 (이하 같은 표시)
  { id: "pet_bird", price: 1100 },
  { id: "pet_ducks", price: 1100 }, // 11/17
  { id: "pet_gull", price: 1100 }, // 11/17
  { id: "pet_mochi", price: 1200 }, // 11/15 말랑 꾸미기 묶음
  { id: "pet_ghost", price: 1300 },
  { id: "pet_jelly", price: 1300 }, // 11/17
  { id: "pet_wisp", price: 1400 },
  { id: "pet_snowy", price: 1400 }, // 11/17
  { id: "pet_fly", price: 1500 }, // 11/17
  { id: "pet_cat", price: 1800 },
  { id: "pet_dog", price: 1800 },
  { id: "pet_otter", price: 1900 }, // 11/17
  { id: "pet_panda", price: 2200 }, // 11/17
  { id: "pet_fox", price: 2400 },
  { id: "pet_hound", price: 6000, ride: { speed: 1.25 } },
  { id: "pet_paca", price: 6600, ride: { speed: 1.2 } }, // 11/17
  { id: "pet_goose", price: 7200, ride: { speed: 1.2 } },
  { id: "pet_polar", price: 8100, ride: { speed: 1.3 } }, // 11/17
  { id: "pet_deer", price: 9000, ride: { speed: 1.35 } },
];
const petMap = new Map(ZOO_PETS.map((p) => [p.id, p]));
/** 11/19 「멍냥 분양소」 품종 펫 (영구로만 — 동물원 펫과 같은 규칙. 사육사 목록 ZOO_PETS·petPrice에는 없다). 싼 것부터 */
export const MUNGNYANG_PETS: readonly PetDef[] = ITEMS.filter((i) => i.petShop === "mungnyang")
  .map((i) => ({ id: i.id, price: i.price }))
  .sort((a, b) => a.price - b.price);
const mungnyangMap = new Map(MUNGNYANG_PETS.map((p) => [p.id, p]));
/** 멍냥 분양소에서 사는 영구 가격 (분양소 펫이 아니면 null) */
export function mungnyangPetPrice(id: string): number | null {
  return mungnyangMap.get(id)?.price ?? null;
}
/**
 * 11/20 분양사 보리만 파는 강아지·고양이 (사육사 창과 겹치지 않게 사육사 판매 목록에서 뺐다).
 * 값·타기·꾸미기 점수·옛 화면 대체는 ZOO_PETS·petDef·petPrice 그대로 (이미 가진 사람·하루권은 그대로 쓴다). 보리 쪽 값은 web lib/mungnyang
 */
export const BORI_ONLY_PETS: readonly string[] = ["pet_dog", "pet_cat", "pet_hound"];
const boriOnlySet = new Set(BORI_ONLY_PETS);
/** 동물원 사육사 창에서 파는 펫 (ZOO_PETS에서 보리 전용 셋을 뺀 것, 싼 것부터) */
export const ZOO_SHOP_PETS: readonly PetDef[] = ZOO_PETS.filter((p) => !boriOnlySet.has(p.id));
/** 사육사에게서 살 수 있으면 그 값 (사육사가 팔지 않으면 null — 보리 전용·품종 펫·의뢰 보상) */
export function zooShopPrice(id: string): number | null {
  return boriOnlySet.has(id) ? null : petPrice(id);
}
/** 11/15 수집 의뢰 보상 타는 펫 (사육사에게서 팔지 않는다 — petDef·petPrice엔 없고, 타기 규칙만 같다). 속도는 같은 1.35 이하 규칙 */
export const QUEST_RIDES: readonly PetDef[] = [{ id: "q_ride_carp", price: 0, ride: { speed: 1.3 } }];
/** 12월 크리스마스 선물상자 전용 타는 펫 (사육사에게서 팔지 않는다 — event). 같은 1.35 이하 규칙 */
export const EVENT_RIDES: readonly PetDef[] = [{ id: "xm_sleigh", price: 0, ride: { speed: 1.3 } }];
/** 11/29 비밀 수레 「밤의 셀렉트숍」 타는 펫 (사육사에게서 팔지 않는다 — select). 같은 1.35 이하 규칙 */
export const SELECT_RIDES: readonly PetDef[] = [{ id: "ns_horse", price: 0, ride: { speed: 1.35 } }];
/** 12/12 부티크 타는 펫 12종 (사육사에게서 팔지 않는다 — boutique). 같은 1.35 이하 규칙 */
export const BOUTIQUE_RIDES: readonly PetDef[] = BOUTIQUE_PET_ROWS.filter((r) => r.ride).map((r) => ({ id: r.id, price: 0, ride: { speed: r.ride! } }));
const rideMap = new Map([...ZOO_PETS, ...QUEST_RIDES, ...EVENT_RIDES, ...SELECT_RIDES, ...BOUTIQUE_RIDES].filter((p) => p.ride).map((p) => [p.id, p.ride!]));
/** 동물원 펫이면 그 정의 */
export function petDef(id: string): PetDef | undefined {
  return petMap.get(id);
}
/** 사육사에게서 사는 영구 가격 (동물원 펫이 아니면 null) */
export function petPrice(id: string): number | null {
  return petMap.get(id)?.price ?? null;
}
/** 타고 다닐 수 있는 펫인지 */
export function isRideablePet(id: string | null | undefined): boolean {
  return !!id && rideMap.has(id);
}
/** 착용 목록에서 데리고 다니는 펫 (없으면 null) */
export function petOfLook(look: readonly string[] | null | undefined): string | null {
  for (const id of look ?? []) if (byId.get(id)?.slot === "pet") return id;
  return null;
}
/** 착용 목록의 펫이 타는 펫이면 그 id (아니면 null) */
export function ridePetOfLook(look: readonly string[] | null | undefined): string | null {
  const pet = petOfLook(look);
  return isRideablePet(pet) ? pet : null;
}
/** 타고 걷는 속도 배율 (타는 펫이 아니면 1) */
export function rideSpeed(id: string | null | undefined): number {
  return (id && rideMap.get(id)?.speed) || 1;
}

// 11/17 옛 화면 호환: 새 펫 → 옛 화면이 아는 비슷한 펫 (타는 펫은 타는 펫으로). 실시간 서버가 다른 사람에게 착용 목록을 보낼 때 끝(칭호 앞)에 덧붙인다.
// 옛 화면은 모르는 새 펫 id를 건너뛰고 이 펫을 그리고, 새 화면은 앞의 펫 하나만 그린다 (web cosmeticFx CosmeticFxSim.setLook).
// 저장·검증하는 착용 목록(sanitizeLook)에는 넣지 않는다 — 보낼 때만.
export const PET_FALLBACK: Readonly<Record<string, string>> = {
  pet_hog: "pet_ham",
  pet_ducks: "pet_duck",
  pet_gull: "pet_bird",
  pet_jelly: "pet_wisp",
  pet_snowy: "pet_slime",
  pet_fly: "pet_wisp",
  pet_otter: "pet_cat",
  pet_panda: "pet_fox",
  pet_paca: "pet_deer",
  pet_polar: "pet_hound",
  xm_sleigh: "pet_deer",
  // 11/19 계절 한정 꼬마 눈오리 → 꼬마 오리
  sc_snowduck: "pet_duck",
  // 11/20 계절 한정 펫: 등불 부엉이 → 도깨비불 (떠다니는 유령빛), 까치 친구·꼬마 꿀벌 → 꼬마 새
  gk_owl: "pet_wisp",
  sm_magpie: "pet_bird",
  sp_bee: "pet_bird",
  // 11/20 새 다섯 벌 펫: 꼬마 너구리 → 달빛 여우 · 꼬마 산양 → 퇴근 강아지 (네 발로 걷는 펫) · 빙어 도둑 펭귄 → 꼬마 오리 (뒤뚱 새) · 꼬마 눈토끼 → 꼬마 햄찌
  ye_raccoon: "pet_fox",
  su_goat: "pet_dog",
  ic_penguin: "pet_duck",
  fr_snowbun: "pet_ham",
  // 11/19 멍냥 분양소 품종 펫 → 사무실 고양이·퇴근 강아지
  pet_cheese: "pet_cat",
  pet_godeung: "pet_cat",
  pet_tuxedo: "pet_cat",
  pet_calico: "pet_cat",
  pet_russian: "pet_cat",
  pet_siamese: "pet_cat",
  pet_shiba: "pet_dog",
  pet_jindo: "pet_dog",
  pet_corgi: "pet_dog",
  pet_pom: "pet_dog",
  pet_bichon: "pet_dog",
  pet_dachs: "pet_dog",
  // 11/29 셀렉트숍 펫: 리본 말티즈 → 퇴근 강아지 · 금빛 갈기 백마 → 달빛 사슴 (타는 펫은 타는 펫으로)
  ns_maltese: "pet_dog",
  ns_horse: "pet_deer",
  // 11/29 2차: 진주 목걸이 페르시안 → 사무실 고양이
  ns_persian: "pet_cat",
  // 12/12 부티크 펫·탈것 30종 (boutiquePets.ts)
  ...BOUTIQUE_PET_FALLBACK,
};
/** 다른 사람에게 보낼 착용 목록: 새 펫이면 옛 화면용 비슷한 펫을 칭호 앞(없으면 끝)에 덧붙인다. 해당 없으면 그대로 */
export function lookWithPetFallback(look: readonly string[]): string[] {
  const pet = petOfLook(look);
  const fb = pet ? PET_FALLBACK[pet] : undefined;
  if (!fb) return [...look];
  const out = [...look];
  const at = out.findIndex((id) => isTitleId(id));
  out.splice(at < 0 ? out.length : at, 0, fb);
  return out;
}

// ── 닉네임 꾸미기: 착용 목록에서 이름 글자·이름표 바탕판 (그리기는 web lib/nameStyle.ts) ──

/** 닉네임 꾸미기 부위 (몸 그림이 아니라 이름표에 보인다) */
export const NAME_SLOTS: readonly CosmeticSlot[] = ["nameColor", "namePlate"];
export function isNameSlot(slot: CosmeticSlot | undefined): boolean {
  return slot === "nameColor" || slot === "namePlate";
}
/** 12/17 몸 그림에 그리지 않는 칸 (닉네임 꾸미기 둘 + 말풍선 테마) */
export function isOffBodySlot(slot: CosmeticSlot | undefined): boolean {
  return isNameSlot(slot) || slot === "bubble";
}
/** 착용 목록의 닉네임 꾸미기 (없는 부위는 null, 이 빌드가 모르는 id는 무시) */
export function nameStyleOfLook(look: readonly string[] | null | undefined): { color: string | null; plate: string | null } {
  let color: string | null = null;
  let plate: string | null = null;
  for (const id of look ?? []) {
    const slot = byId.get(id)?.slot;
    if (slot === "nameColor") color ??= id;
    else if (slot === "namePlate") plate ??= id;
  }
  return { color, plate };
}

// ── 칭호: 도감 절반·전부, 주간 1위, 집 꾸밈 점수로 얻는다 (이름·얻는 방법·얻었는지는 web lib/titles.ts). ──
// 착용한 칭호 하나는 착용 목록(look)에 꾸미기와 같이 실려(입장 토큰·착용 증서 → 실시간 서버 → 다른 사람) 머리 위 이름표 위에 보인다.
// 옛 실시간 서버·옛 화면은 이 id를 몰라 버리거나 무시한다 (깨지지 않는다). id는 증서 길이 때문에 짧게.

export const TITLE_IDS = [
  // 도감 칸 절반(50)·전부(100): 물고기·곤충·약초버섯·광석·발굴품·별자리 (몬스터는 아래 11/16)
  "t_fish50",
  "t_fish100",
  "t_bug50",
  "t_bug100",
  "t_herb50",
  "t_herb100",
  "t_ore50",
  "t_ore100",
  "t_dig50",
  "t_dig100",
  "t_star50",
  "t_star100",
  // 11/16 몬스터 도감 절반·전부
  "t_mob50",
  "t_mob100",
  // 주간 랭킹 1위 (한 번이라도)
  "t_champ_points",
  "t_champ_hunt",
  "t_champ_fish",
  // 집 꾸밈 점수 (HOUSE_TITLES 구간)
  "t_house50",
  "t_house150",
  "t_house400",
  "t_house900",
  // ── 11/14 단계별 칭호 ──
  // 주간 1위 누적 횟수
  "t_champ3",
  "t_champ10",
  // 사냥 레벨
  "t_lv10",
  "t_lv20",
  "t_lv30",
  "t_lv40",
  "t_lv50",
  // 사냥 누적 처치 수
  "t_kill100",
  "t_kill1k",
  "t_kill5k",
  "t_kill20k",
  // 사냥터 끝까지 깨기 (어려움·지옥)
  "t_hard",
  "t_hell",
  // 11/15 사냥 끝판: 초월 레벨 ★60·★75·★90·★100 (12/6 기준 ★65·★82·★95·★100, id는 그대로) · 야근 빌딩 층 10·20·30·50·100 · 개척자 (끝판이 열린 뒤 14일 안, 번호는 web이 따로 저장)
  "t_tlv60",
  "t_tlv75",
  "t_tlv90",
  "t_tlv100",
  "t_floor10",
  "t_floor20",
  "t_floor30",
  "t_floor50",
  "t_floor100",
  "t_pioneer",
  // 11/15 세트 장비: 세트마다 4세트 처음 완성 (야근·결재·회의·출장) · 장비 하나 +15
  "t_sgOvertime",
  "t_sgApproval",
  "t_sgMeeting",
  "t_sgTrip",
  "t_enh15",
  // 11/15 신화 (서버에 한 사람): 서버 최초 30·50·100층 · 첫 ★100 · 꼭대기 층 주인(기록을 뺏기면 넘어감) · 이번 주 최고층(지난주 1위, 한 주 동안)
  "t_first30",
  "t_first50",
  "t_first100",
  "t_firstStar100",
  "t_topFloor",
  "t_weekFloor",
  // 11/15 서버 최초 +15 (신화)
  "t_firstEnh15",
  // 낚시 누적 마리 수
  "t_fishn50",
  "t_fishn300",
  "t_fishn1k",
  "t_fishn3k",
  // 가장 큰 물고기
  "t_big50",
  "t_big100",
  "t_big150",
  // 채집 누적 (곤충·약초버섯·광석·발굴품)
  "t_gath100",
  "t_gath500",
  "t_gath2k",
  "t_gath5k",
  // 연속 출석
  "t_att7",
  "t_att30",
  "t_att100",
  "t_att365",
  // 누적 접속 시간
  "t_stay1",
  "t_stay10",
  "t_stay50",
  "t_stay100",
  "t_stay300",
  // 꾸미기 점수
  "t_look200",
  "t_look600",
  "t_look1500",
  "t_look3000",
  // 11/15 수집 의뢰: 끝낸 수 50·300·1000·2500 · 수집왕 (도장 교환소 수집가 유령 외형)
  "t_quest50",
  "t_quest300",
  "t_quest1k",
  "t_quest2500",
  "t_qking",
  // 추천 코드로 데려온 이웃이 조건을 넘긴 수 3·10 (web lib/referralRules)
  "t_ref3",
  "t_ref10",
  // 11/18 내일의 약속(신입 7일 선물길) 7번째 선물 — 한정 칭호 (web lib/retain PATH_TITLE_ID)
  "t_grad",
  // 11/15 긴급 의뢰 (받은 뒤 하루만): 가장 많이 낸 사람 · 마지막 1분에 100%를 채운 사람
  "t_urgKing",
  "t_urgLast",
  // 11/16 매니저 전용 (관리자가 임명한 계정만 — web lib/managers). 실시간 서버는 입장 토큰·착용 증서의 매니저 표시(mgr)가 있을 때만 받는다 (mgrGateLook)
  "t_mgr",
  // 11/19 계절 한정 세트 한 벌을 다 입으면 (SEASON_SETS): 「첫눈 출근길」 · 「산타 견습 요정」
  "t_ssSnow",
  "t_ssSanta",
  // 11/20 나머지 여섯 벌: 「야근 요정」 · 「안개 묘지기」 · 「설날 까치」 · 「의리 초콜릿」 · 「벚꽃 소풍」 · 「사내 체육대회」
  "t_ssOvertime",
  "t_ssFog",
  "t_ssMagpie",
  "t_ssGiri",
  "t_ssPicnic",
  "t_ssSports",
  // 11/20 새 다섯 벌: 「송년회 3차」 · 「해맞이 산행」 · 「작심삼일」 · 「빙어 축제」 · 「서리 내린 묘역」
  "t_ssYearEnd",
  "t_ssSunrise",
  "t_ssResol",
  "t_ssSmelt",
  "t_ssFrost",
  // 11/22 골목 붕어빵 수레 두 벌 (ALLEY_SETS): 「캠퍼스 후드핏」 · 「겨울 데이트룩」
  "t_ssCampus",
  "t_ssDate",
  // 11/20 「회장님 독대」 주간 1위 (보통 · 지옥 — 한 주 동안 빌려 준다, web lib/titles TitleFacts.timed)
  "t_chairNormal",
  "t_chairHell",
  // 11/23 회장님 독대 2관왕 (노멀·헬 모두 1위 — 두 칭호 대신 이것 하나)
  "t_chairDuo",
  // 11/27 캠핑장 좌대 입장권: 「좌대 단골」(20장) · 「밤낚시 장인」(50시간) · 「좌대의 전설」(좌대 전용 코디 넷을 영구로 함께 — protocol raft.ts RAFT_GEAR_IDS)
  "t_raftReg",
  "t_raftNight",
  "t_raftLegend",
  // 12/9 바닷가 양식장 입장권: 「양식장 단골」(20장) · 「가두리 밤지기」(50시간) · 「양식장의 전설」(300시간 또는 양식장 영구 코디 넷을 영구로 함께 — protocol seaFarm.ts FARM_SET_IDS)
  "t_farmReg",
  "t_farmNight",
  "t_farmLegend",
  // 11/28 비밀 수레 「밤의 셀렉트숍」 두 벌 (SELECT_SETS): 「런웨이 모델」 · 「파우더 데이」 — 게임에서 가장 화려한 칭호 (web game/entities/TitleView 셀렉트숍 모양)
  "t_ssRunway",
  "t_ssPowder",
  // 11/29 2차 두 벌 「VIP 라운지」 · 「요트 클럽 회원」 + 네 벌 칭호를 모두 얻으면 「셀렉트숍 VIP」 (금 도금 이름표)
  "t_ssLounge",
  "t_ssYacht",
  "t_ssVip",
  // 12/1 요리 숙련도 (web lib/cooking/catalog COOK_TITLES): 냄비 들고 온 유령 · 동네 맛집 사장 · 마을 셰프 · 야근 식당 주방장 · 별 셋 주방장
  "t_cook30",
  "t_cook150",
  "t_cook500",
  "t_cook1200",
  "t_cook3000",
  // 12/2 이야기 1장 「신규 입주 교육」 끝 (= 첫 걸음 큰 선물 — web lib/story1): 출근 첫날부터 퇴근함
  "t_story1",
  // 12/3 이야기 3장 「언젠가는 오늘」·4장 「회장님의 퇴근」 끝 (web lib/story): 연차 소진 완료 · 사직서 수리 완료 (2장 보상은 꾸미기라 칭호 없음)
  "t_story3",
  "t_story4",
  // 12/3 눈싸움 배틀존 (web lib/arena/rules): 센 승 10·50·200·1,000 · 지난주 승 수 1·2·3위 (다음 한 주 동안 — web lib/titles TitleFacts.timed)
  "t_arena10",
  "t_arena50",
  "t_arena200",
  "t_arena1000",
  "t_arenaW1",
  "t_arenaW2",
  "t_arenaW3",
  // 12/5 칭호 개편 v2: 쉬운데 높았던 칭호 위로 한 단계 더 (등급은 내리지 않는다 — web lib/titles). 빌딩 200층 · 처치 50만 · 2.5m 대물은 전설 + 희귀 휘장
  "t_floor200",
  "t_kill500k",
  "t_big250",
  "t_look12k",
  "t_house2500",
  "t_fishn20k",
  "t_gath20k",
  // 12/5 채집 종류별 누적 (광석 · 곤충 · 약초·버섯 · 발굴품(갯벌 빼고) · 갯벌) 동·은·금 — 도감 마릿수(n)로 세서 예전 기록도 그대로 들어간다
  "t_gOre1",
  "t_gOre2",
  "t_gOre3",
  "t_gBug1",
  "t_gBug2",
  "t_gBug3",
  "t_gHerb1",
  "t_gHerb2",
  "t_gHerb3",
  "t_gDig1",
  "t_gDig2",
  "t_gDig3",
  "t_gShell1",
  "t_gShell2",
  "t_gShell3",
  // 12/5 심해 레이스 주간 1위 (심해 깊이 「지난주 심해 ○○m」 · 결재권자 피해량 · 2관왕 — 한 주 동안 빌려 준다, web lib/deep/settle · lib/titles TitleFacts.timed)
  "t_deepDepth",
  "t_deepBoss",
  "t_deepDuo",
  // 12/5 심해 평생 기록 (한 번 얻으면 남는다 — web lib/deep/feats · lib/titles): 처음 100·250·450·700m 도달 · 결재권자 첫 기록 · 체력 60% 깎기(분노) · 첫 처치
  "t_dpM100",
  "t_dpM250",
  "t_dpM450",
  "t_dpM700",
  "t_dpBoss1",
  "t_dpBoss60",
  "t_dpBossKill",
  // 12/5 운영자 전용 「서버비 내는 사람」 (운영자 계정만 얻은 것으로 — 골라 끼는 칭호, 머리 위 강제 표시 없음. web lib/titles staffOnly)
  "t_svr",
  // 12/7 포인트 소각 레이스 평생 소각 칭호 (1만 · 5만 · 10만 · 50만 · 100만P — 한 번 얻으면 남는다. 판은 불타는 판, web lib/titles BURN_TITLES · lib/burnTitle)
  "t_burn10k",
  "t_burn50k",
  "t_burn100k",
  "t_burn500k",
  "t_burn1m",
  // 12/10 요트 2차 먼바다 도감 전부 (먼바다 물고기 40종 — web lib/forage/catalog DEX_TITLES.open)
  "t_open100",
  // 12/10 「가장 큰 물고기」에 먼바다도 넣으면서 위로 두 단계 (5m 전설 · 10m 신화 — 둘 다 희귀 휘장, web lib/titles)
  "t_big500",
  "t_big1000",
] as const;
export type TitleId = (typeof TITLE_IDS)[number];
const titleSet = new Set<string>(TITLE_IDS);
/** 칭호 id인지 */
export function isTitleId(id: unknown): id is TitleId {
  return typeof id === "string" && titleSet.has(id);
}
/** 11/16 매니저 전용 칭호 id */
export const MANAGER_TITLE_ID = "t_mgr" satisfies TitleId;
/** 12/5 운영자 전용 칭호 id (운영자 계정만 낄 수 있다 — web lib/titlesServer) */
export const STAFF_TITLE_ID = "t_svr" satisfies TitleId;
/** 매니저 표시가 없으면 착용 목록에서 매니저 전용 칭호를 뺀다 (입장 토큰·실시간 서버 — 해제된 계정의 옛 착용 목록이 남아도 안 보이게) */
export function mgrGateLook(look: Look, mgr: boolean): Look {
  return mgr || !look.includes(MANAGER_TITLE_ID) ? look : look.filter((id) => id !== MANAGER_TITLE_ID);
}
/** 착용 목록의 칭호 (없으면 null) */
export function titleOfLook(look: readonly string[] | null | undefined): TitleId | null {
  for (const id of look ?? []) if (isTitleId(id)) return id;
  return null;
}

// ── 11/22 입은 꾸미기 염색 (아이템마다 색 — dye.ts AvatarDye.items) ──
// 머리·목·옷·등 칸 꾸미기는 기본으로 모두 염색된다 (web game/sprites/gearDye.ts가 그 아이템이 칠한 픽셀만 다시 칠한다).
// 한정·계절·이벤트·운영자 꾸미기도 된다. 안 되게 할 꾸미기만 카탈로그 줄에 noDye: true를 단다 (지금은 하나도 없다).
// 레이스 1위 모자(champ·chair)·긴급 의뢰 사이렌 모자(urgent)·수집 의뢰 보상(quest)은 보상 표시라 빠진다 (isDyeableCosmetic)
// 12/5 심해 레이스 1위 머리 셋(deepRace)은 예외로 염색된다 (운영자 시안 — 4톤만, 장식은 그대로: web game/sprites/deepRaceGear)
// 11/22 운영자 「날개까지 염색 가능하게 되면 안 돼? 어차피 등이잖아」: 시트 밖에 따로 그리는 날개 5종(web cosmeticFx)도 날개 그림을 같은 규칙으로 다시 칠해 염색된다.
// 연 날리는 등(q_back_kite)만 시트 밖 그림인데 다시 칠하지 않는다 (수집 의뢰 보상이라 어차피 염색 불가 — GEAR_DYE_SEPARATE)

/** 염색되는 꾸미기 칸 (화면 순서: 머리 · 목 · 옷 · 등) */
export const DYE_GEAR_SLOTS: readonly CosmeticSlot[] = ["head", "neck", "back", "pack"];

/** 등 칸이지만 아바타 시트 밖에 따로 그려 염색이 닿지 않는 꾸미기 (web avatar.ts SPRITE_COSMETICS 중 시트 밖 — 11/22 날개는 빠지고 연만 남았다) */
export const GEAR_DYE_SEPARATE: ReadonlySet<string> = new Set(["q_back_kite"]);

/** 염색되는 칸의 꾸미기인지 (염색할 수 있는지와 별개 — 「못 바꿔요」로 보여 줄 대상) */
export function isDyeSlotCosmetic(id: string | null | undefined): boolean {
  const it = id ? byId.get(id) : undefined;
  return !!it && it.kind === "cosmetic" && !!it.slot && DYE_GEAR_SLOTS.includes(it.slot);
}

/** 이 꾸미기를 염색할 수 있는지: 머리·목·옷·등 꾸미기면 기본으로 된다 (noDye 표시 · 다시 칠하지 않는 시트 밖 그림(연) · 순위·수집 의뢰 보상만 빠진다) */
export function isDyeableCosmetic(id: string | null | undefined): boolean {
  if (!isDyeSlotCosmetic(id)) return false;
  const it = byId.get(id!)!;
  // 11/22 운영자: 레이스(주간 랭킹·회장님 독대) 1위 모자, 긴급 의뢰 사이렌 모자, 수집 의뢰 보상은 그 모습이 곧 「보상 표시」라 염색 불가
  return !it.noDye && !it.champ && !it.chair && !it.urgent && !it.quest && !GEAR_DYE_SEPARATE.has(id!);
}

/** 착용 목록에서 염색되는 칸에 입은 꾸미기 (머리 · 목 · 옷 · 등 순서, 칸마다 하나) */
export function wornDyeItems(look: readonly string[] | null | undefined): { slot: CosmeticSlot; id: string; dyeable: boolean }[] {
  return DYE_GEAR_SLOTS.flatMap((slot) => {
    const id = (look ?? []).find((x) => byId.get(x)?.kind === "cosmetic" && byId.get(x)?.slot === slot);
    return id ? [{ slot, id, dyeable: isDyeableCosmetic(id) }] : [];
  });
}

// ── 11/22 색 보관함: 아이템마다 칠한 색을 여러 칸에 두고 가방에서 공짜로 바꿔 입는다 ──
// 「원래 색」은 늘 있고 칸 수에 들지 않는다. 처음 염색하면 커스텀 칸 1개가 저절로 생기고, 2·3번째 칸은 포인트로 산다 (최대 3칸)
export const DYE_COLOR_SLOTS_MAX = 3;
/** 커스텀 칸 n번째(1부터)를 여는 값 — 1번째는 처음 염색할 때 저절로 */
// 11/22 운영자: 여러 옷을 재미로 칠해 보게 칸 값을 낮췄다 (2,000 · 5,000 → 500 · 1,500P — 한 벌 꽉 채워도 잡화점 옷 한두 벌 값)
export const DYE_COLOR_SLOT_PRICES: readonly number[] = [0, 2500, 7500];
