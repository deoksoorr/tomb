import {
  CAMP_HOME_KIND_NAME,
  CAMP_LOTS,
  CAMP_TITLE,
  campLotByNo,
  campLotName,
  campLotShort,
  DEFAULT_MAX_CHANNELS,
  isOpenLot,
  SEA_LOTS,
  VILLAGE_TITLE,
  WORLD_LOTS,
  type CampHomeKind,
  type CampYard,
  type CaravanDesign,
  type CaravanGrade,
} from "@tomb/protocol";
import { CAMP_EXCLUSIVE_DEFS, CX_SELLER } from "./campExclusive";
import { AQ_DEFS, AQ_IDS, AQ_USE } from "../deep/aquaCatalog";
import { APT_SKINS } from "./aptSkins";

// 하우징(개인 집) 카탈로그와 밸런스 값. 서버(검증·가격)와 클라이언트(상점·게임 그림)가 같이 쓴다.
// 가격·점수를 바꾸면 상점 화면과 서버 검증이 함께 바뀐다. 이미 놓인 물건의 점수는 다음 저장 때 다시 계산된다.

export type PlotTierId = "small" | "wide" | "manor";

export type PlotTier = {
  id: PlotTierId;
  name: string;
  /** 안쪽 칸 수 (울타리 제외) */
  w: number;
  h: number;
  /** small은 분양가, 나머지는 바로 아래 단계에서 올리는 값 */
  price: number;
  /** 한 번에 놓을 수 있는 물건 수 (점수 부풀리기 상한) */
  maxItems: number;
};

/** 폭은 짝수로 둔다 (아래 가운데 문 2칸) */
export const PLOT_TIERS: readonly PlotTier[] = [
  // 11/19 포인트 한도가 없어지고 채널마다 15채뿐이라 값을 3배로 (예전 값은 LEGACY_PLOT_PRICE — 값을 기록하지 않은 옛 집의 환불용)
  { id: "small", name: "작은 터", w: 10, h: 8, price: 6_000, maxItems: 30 },
  { id: "wide", name: "넓은 터", w: 14, h: 10, price: 9_000, maxItems: 50 },
  { id: "manor", name: "대저택", w: 18, h: 12, price: 15_000, maxItems: 80 },
];

/** 11/19 값을 올리기 전 필지 값 (낸 값 paid를 기록하지 않은 옛 집이 비워질 때 돌려줄 값) */
export const LEGACY_PLOT_PRICE: Record<PlotTierId, number> = { small: 2_000, wide: 3_000, manor: 5_000 };
export const legacyPlotCost = (id: PlotTierId): number => {
  const i = PLOT_TIERS.findIndex((t) => t.id === id);
  return PLOT_TIERS.slice(0, Math.max(0, i) + 1).reduce((sum, t) => sum + LEGACY_PLOT_PRICE[t.id], 0);
};
export const tierById = (id: string): PlotTier | undefined => PLOT_TIERS.find((t) => t.id === id);
export const nextTier = (id: PlotTierId): PlotTier | undefined => PLOT_TIERS[PLOT_TIERS.findIndex((t) => t.id === id) + 1];
/** 처음 분양 때 이 크기를 바로 살 때의 값: 작은 터 분양가 + 그 위 단계 넓히기 값의 누적 (업그레이드로 올린 것과 같은 합) */
export const plotCost = (id: PlotTierId): number => {
  const i = PLOT_TIERS.findIndex((t) => t.id === id);
  if (i < 0) throw new Error(`unknown tier ${id}`);
  return PLOT_TIERS.slice(0, i + 1).reduce((sum, t) => sum + t.price, 0);
};

/** 11/26 fixture = 캠핑장 집 종류별 기본 가구 (가구점 갈래가 아니다 — 가구점 탭 목록에 없어서 보이지 않는다) */
/** 11/27 camp = 캠핑장 집 종류별 전용 가구 (campOnly — 가구점 탭에 없고 그 종류 NPC 판매 창에서만) */
export type FurnitureCategory = "furniture" | "living" | "dev" | "nature" | "mood" | "sea" | "season" | "skin" | "exterior" | "fixture" | "camp";

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  furniture: "가구",
  living: "생활",
  dev: "사무실",
  nature: "자연",
  mood: "분위기",
  sea: "바닷가 세트",
  season: "시즌",
  skin: "바닥·벽지",
  exterior: "외관",
  fixture: "기본 가구",
  camp: "캠핑장 전용",
};

export type FurnitureDef = {
  id: string;
  name: string;
  desc: string;
  category: FurnitureCategory;
  price: number;
  /** 꾸밈 점수 */
  score: number;
  /** 차지하는 칸 (r=0 기준) */
  w: number;
  h: number;
  /** 바닥층(러그·돌길·꽃밭): 걸어서 지나갈 수 있고, 위에 다른 물건을 올릴 수 있다 */
  floor?: boolean;
  /** 돌리면 가로·세로가 바뀐다. 아니면 돌리기 = 좌우 뒤집기 (서 있는 물건이 눕지 않게) */
  turn?: boolean;
  /**
   * 4방향 가구: 앞·옆·뒤 모습을 따로 그려 네 방향으로 돌린다 (옆을 보면 가로·세로 칸 수가 바뀐다).
   * 배치 r 4~7 = 방향(0 앞 · 1 왼쪽을 봄 · 2 뒤 · 3 오른쪽을 봄). 예전에 놓은 r 0~3은 그대로 앞모습(홀수 = 좌우 뒤집기)
   */
  spin?: boolean;
  /** 밤에 빛을 내는 물건 (색, 반지름 px) */
  light?: { color: number; r: number; /** 11/27 빛 자리 (차지 칸 아래 가운데에서 px, dy 위로 음수). 없으면 그림 높이로 어림 */ dx?: number; dy?: number };
  /**
   * 바닥·담장 스킨: 칸에 놓지 않고 집 전체에 입힌다.
   * 11/24 "window" = 안쪽 벽 창문 모양 (눈꽃 창가). 바닥·벽지·창문 모두 두 집 공용 가방 (하나로 집 한 채 — isHouseOwnDef는 외관만)
   */
  skin?: "floor" | "wall" | "window";
  /** 외관 아이템: 마을에 보이는 집 바깥의 한 자리 (지붕·벽·울타리…). 칸에 놓지 않는다 */
  ext?: ExtSlot;
  /** 집 안에서 E로 할 수 있는 일 (상점 안내용 짧은 말. 실제 동작은 game/housing/interact.ts) */
  use?: string;
  /** 11/17 유령선 한정: 가구점에 없고 토요일 밤 유령선 장터에서만 팔아요 (lib/sea/ghostShip) */
  ghost?: true;
  /**
   * 11/19 시즌 가구: 가구점에 없고 「가구 보따리상」(기간 한정 노점, lib/seasonShop)에서만 팔아요.
   * 값 = 묶음 이름 ("w1"…"w4": 겨울 첫눈 오는 거실 · 크리스마스 이브 · 연말 파티 · 새해 아침)
   */
  seasonWeek?: string;
  /** 11/19 「멍냥 분양소」(동물원 옆) 전용 품종 펫 가구: 가구점에 없고 분양소에서만 (buyFurniture 한정 판매 인자). 그림 game/housing/breedFurnitureArt.ts */
  petShop?: "mungnyang";
  /**
   * 11/20 분양사 보리만 파는 기존 강아지·고양이 가구 (잠자는 강아지·고양이 쿠션·잠든 유령 고양이): 가구점 목록·일반 구매에서 빠지고
   * 분양사 창(buyFurniture 한정 판매 인자)으로만 산다. 그림·쓰다듬기는 예전 그대로 (petShop과 달리 품종 동작이 아니다). 이미 가진·놓은 것은 그대로
   */
  boriOnly?: true;
  /**
   * 11/20 야근 빌딩 옆 「총무팀 문대리」(사무실 가구 카트)만 파는 사무실 가구 15종: 가구점 목록·일반 구매에서 빠지고
   * 문대리 창(buyFurniture 한정 판매 인자 — lib/office)으로만 산다. 그림 game/housing/officeFurnitureArt.ts, 모두 네 방향
   */
  officeShop?: true;
  /**
   * 11/26 캠핑장 집 종류별 기본 가구 (CAMP_FIXTURES): 그 종류 집에 딸려 있다 — 사기·팔기·없애기 불가, 가방에 없음, 가구 수(maxItems)에 안 셈,
   * 옮기기·돌리기는 된다 (배치 저장 때 그 종류 기본 가구가 정확히 하나씩 있어야 한다 — layout.ts validateLayout). 값·점수 0
   */
  fixture?: CampHomeKind;
  /**
   * 11/27 캠핑장 집 종류별 전용 가구·바닥·벽지 (lib/housing/campExclusive — 종류마다 파일 하나): 가구점 목록·일반 구매에서 빠지고
   * 그 종류 NPC(언젠가 씨 카라반 · 소슬댁 펜션 · 순이 할머니 촌캉스) 판매 창(buyFurniture 한정 판매 인자 — campExclusive/service)으로만,
   * 그 종류 집 주인만 산다. 놓기·바닥·벽지 입히기도 그 종류 집에서만 (layout.ts validateLayout · campOnlyBlock).
   * 공용 가방에 남아 다른 집으로 옮기지는 못해도 되팔 수는 있다. 그림 game/housing/campExclusive/<종류>Art.ts
   */
  campOnly?: CampHomeKind;
  /**
   * 12/5 달물결 심해 수족관 가구 (lib/deep/aquaCatalog): 포인트가 아니라 심해 진주로 해변 「수족관 문어」에게서만 산다 (lib/deep/aquarium).
   * 가구점 목록·일반 구매에서 빠지고, 진주로 산 것이라 되팔 수 없다 (진주는 포인트로 바뀌지 않는다). 값 = 진주 개수 (price는 0)
   */
  pearl?: number;
  /** 12/12 가구점 [바닥]·[벽지] 탭의 묶음 (「새로 나온 바닥·벽지」 — lib/housing/aptSkins). 없으면 「기존」 */
  line?: "apt";
  /** 12/12 고급 (가구점 타일에 작은 「고급」 표시) */
  premium?: true;
};

/** 11/20 사용자 「가구 값을 두 배 정도로 올려, 문대리도. 특별이니까」: 시즌 가구·문대리 사무실 가구 값만 표의 2배 (꾸미기 점수는 표 그대로) */
export const SPECIAL_FURNITURE_PRICE_MUL = 2;
/** 12/18 가구 보따리상(시즌 가구) 값 올림 배수 */
export const SEASON_FURNITURE_PRICE_UP = 1.5;

/** 12/5 수족관 가구 집 점수 (진주 처음 값 80·200·500 ÷ 20 — 12/6 진주 값을 올려도 그대로) */
const AQ_SCORE: Record<(typeof AQ_IDS)[number], number> = { aq_bowl: 4, aq_wall: 10, aq_big: 25 };
/**
 * 12/12 운영자 「기존 가구 가격들도 요즘 시세에 맞게 올려 줘」: 이날까지 있던 포인트 가구·바닥·벽지·창문·외관 값 ×4 (10P 단위 반올림).
 * 아래 표의 값은 올리기 전 값 그대로 두고 FURNITURE를 만들 때 곱한다 (점수 = 값 ÷ 20인 묶음도 점수는 옛 값 기준 그대로).
 * 집 외관(지붕·벽·울타리…)도 같이. 캠핑장 전용(campExclusive — 아래 ×2 따로)·진주 가구·캠핑장 기본 가구(값 0)는 빼고, 이날 뒤에 넣는 물건도 목록에 없으니 표 값 그대로. 되팔기는 지금처럼 새 값 × 50%
 */
export const PRICE_UP_1212_MUL = 4;
export const PRICE_UP_1212_IDS: ReadonlySet<string> = new Set([
  "desk", "chair", "sofa", "bed", "bookshelf", "table", "rug", "piano", "radio", "fireplace", "floor_lamp", "fridge", "bathtub", "grand_clock", "monitor_desk", "server_rack", "whiteboard", "postit_wall", "duck_shelf", "coffee_machine", "frame_404", "pot", "tree", "pond", "flowerbed", "stone_path", "bush", "mushrooms", "stone_lantern", "candles", "firefly_jar", "wind_chime", "memorial", "sea_hammock", "rattan_chair", "rattan_bench", "surfboard", "shell_decor", "life_ring", "sea_lantern", "ship_wheel",
  "cat_cushion", "sleepy_dog", "ghost_cat",
  "nap_cheese", "nap_godeung", "nap_tuxedo", "nap_calico", "nap_russian", "nap_siamese", "nap_shiba", "nap_jindo", "nap_corgi", "nap_pom", "nap_bichon", "nap_dachs",
  "partition", "leaf_shade", "swivel_chair", "copier", "water_cooler", "file_cabinet", "meeting_table", "rubber_tree", "quit_clock", "approval_tray", "paper_pile", "boss_desk", "banker_lamp", "massage_chair", "leave_button",
  "ghost_lamp",
  "winter_stove", "knit_rug", "frost_window", "log_basket", "cocoa_table", "scarf_grave", "xmas_tree", "paper_tree", "stocking_fireplace", "gift_pile", "nutcracker", "wreath_stand", "cake_table", "balloon_bunch", "disco_ball", "party_sofa", "champagne_tower", "karaoke", "folding_screen", "tteokguk_table", "lucky_pouch", "shield_kite", "cheongsa_lantern", "resolution_scroll",
  "floor_moss", "floor_wood", "floor_stone", "floor_tile", "floor_petal", "floor_deck", "floor_sand", "floor_mosaic", "wall_stone", "wall_hedge", "wall_paper", "wall_sea", "wall_shell", "wall_driftwood", "wall_iron",
  // 운영자 「집 외관 값도 올려 버려」 (같은 날)
  "roof_red", "roof_teal", "roof_thatch", "roof_moss", "facade_brick", "facade_stone", "facade_white", "fence_picket", "fence_stone", "fence_hedge", "door_red", "door_arch", "mailbox_red", "mailbox_ghost", "garden_pots", "garden_flowers", "garden_lanterns", "sign_wood", "sign_neon",
]);
/** 12/12 운영자 확정 (같은 날): 캠핑장 집 종류별 전용 가구·바닥·벽지 42종은 ×2 (600~2,080 → 1,200~4,160P). 점수는 표 값 ÷ 20 그대로 */
export const CAMP_PRICE_UP_1212_MUL = 2;
export const CAMP_PRICE_UP_1212_IDS: ReadonlySet<string> = new Set([
  "cx_cv_camp_chair", "cx_cv_icebox", "cx_cv_radio", "cx_cv_lantern", "cx_cv_mug_shelf", "cx_cv_relax_chair", "cx_cv_canopy", "cx_cv_bunk", "cx_cv_floor_check", "cx_cv_floor_rug", "cx_cv_floor_mint", "cx_cv_wall_ply", "cx_cv_wall_cherry", "cx_cv_wall_canvas",
  "cx_pn_firewood", "cx_pn_ski_rack", "cx_pn_check_rug", "cx_pn_rocking", "cx_pn_boardgame", "cx_pn_karaoke", "cx_pn_long_table", "cx_pn_stove", "cx_pn_floor_log", "cx_pn_floor_herring", "cx_pn_floor_terra", "cx_pn_wall_plaster", "cx_pn_wall_snow", "cx_pn_wall_check",
  "cx_rr_cushion", "cx_rr_lamp", "cx_rr_dadumi", "cx_rr_gotgam", "cx_rr_fan", "cx_rr_ssal", "cx_rr_tv", "cx_rr_bedding", "cx_rr_floor_vinyl", "cx_rr_floor_kongdam", "cx_rr_floor_daecheong", "cx_rr_wall_changho", "cx_rr_wall_hwangto", "cx_rr_wall_news",
]);
const priceUp1212 = (f: FurnitureDef): FurnitureDef => {
  const mul = PRICE_UP_1212_IDS.has(f.id) ? PRICE_UP_1212_MUL : CAMP_PRICE_UP_1212_IDS.has(f.id) ? CAMP_PRICE_UP_1212_MUL : 1;
  return mul === 1 ? f : { ...f, price: Math.round((f.price * mul) / 10) * 10 };
};

/** 표 값 (12/12 값 올리기 전). 쓰는 곳은 아래 FURNITURE */
const FURNITURE_TABLE: readonly FurnitureDef[] = [
  // ── 가구 ──
  { id: "desk", name: "책상", desc: "끝내지 못한 기획서가 올려져 있다. 앉으면 타닥타닥 자판 소리.", category: "furniture", price: 120, score: 6, w: 2, h: 1, turn: true, use: "앉아서 일하기" },
  { id: "chair", name: "의자", desc: "삐걱거리지만 아직 앉을 만하다.", category: "furniture", price: 60, score: 3, w: 1, h: 1, use: "앉기", spin: true },
  { id: "sofa", name: "소파", desc: "누우면 일어나기 싫어지는 소파. 둘이 나란히 앉을 수 있다.", category: "furniture", price: 220, score: 12, w: 2, h: 1, turn: true, use: "앉기 (2자리)" },
  { id: "bed", name: "침대", desc: "푹 자고 나면 다시 시작할 수 있을지도.", category: "furniture", price: 280, score: 15, w: 2, h: 2, use: "눕기", spin: true },
  { id: "bookshelf", name: "책장", desc: "읽다 만 자기계발서가 빼곡하다.", category: "furniture", price: 200, score: 10, w: 2, h: 1, use: "책 읽기" },
  { id: "table", name: "둥근 탁자", desc: "찻잔 하나 놓기 좋은 크기.", category: "furniture", price: 80, score: 4, w: 1, h: 1, use: "차 한 잔 마시기" },
  { id: "rug", name: "러그", desc: "발이 따뜻해지는 낡은 러그. 위에 물건을 올릴 수 있다.", category: "furniture", price: 160, score: 8, w: 3, h: 2, floor: true, turn: true, use: "러그에 앉기" },
  // ── 생활 (3번 집 안 개편: 써 보는 가구) ──
  { id: "piano", name: "피아노", desc: "건반을 누르면 방 안 모두에게 들린다. 컴퓨터에서는 숫자 1~8로 음을 고른다.", category: "living", price: 520, score: 26, w: 2, h: 1, use: "앉아서 연주", spin: true },
  { id: "radio", name: "라디오", desc: "다이얼을 돌리면 지직, 노래가 바뀐다.", category: "living", price: 160, score: 8, w: 1, h: 1, use: "채널 돌리기", spin: true },
  { id: "fireplace", name: "벽난로", desc: "불을 지피면 방이 주황빛으로 따뜻해진다. 타닥타닥.", category: "living", price: 480, score: 24, w: 2, h: 1, use: "불 켜기·끄기" },
  { id: "floor_lamp", name: "스탠드 조명", desc: "딸깍 켜면 노란 빛이 동그랗게 번진다.", category: "living", price: 140, score: 7, w: 1, h: 1, use: "켜기·끄기" },
  { id: "fridge", name: "냉장고", desc: "열 때마다 뭔가 하나씩 나온다. 누가 채워 두는 걸까.", category: "living", price: 260, score: 12, w: 1, h: 1, use: "간식 꺼내기", spin: true },
  { id: "bathtub", name: "욕조", desc: "거품이 뽀글뽀글. 들어가면 나오기 싫다.", category: "living", price: 380, score: 18, w: 2, h: 1, use: "들어가기" },
  { id: "cat_cushion", name: "고양이 쿠션", desc: "쿠션 위의 고양이. 쓰다듬으면 골골 소리를 낸다.", category: "living", price: 180, score: 10, w: 1, h: 1, use: "쓰다듬기", spin: true, boriOnly: true },
  { id: "sleepy_dog", name: "잠자는 강아지", desc: "담요 위에서 꿈속 산책 중이에요.", category: "living", price: 200, score: 10, w: 1, h: 1, use: "살살 쓰다듬기", spin: true, boriOnly: true },
  // ── 11/19 멍냥 분양소 품종 펫 가구 (petShop — 가구점에 없다). 네 방향, 쓰다듬으면 품종 동작. 점수 = 값 ÷ 20 ──
  ...([
    ["nap_cheese", "택배 상자 치즈냥", "택배 상자만 오면 일단 들어가 앉아요. 쓰다듬으면 꾸벅꾸벅.", 200, "쓰다듬기"],
    ["nap_godeung", "뜨개 방석 고등어 대리", "민트 뜨개 방석에서 결재 대기 중이에요. 쓰다듬으면 앞발로 세수해요.", 200, "쓰다듬기"],
    ["nap_tuxedo", "키보드 위 야근 턱시도", "따뜻한 키보드 위가 제 자리래요. 쓰다듬으면 쩍 하품.", 220, "쓰다듬기"],
    ["nap_calico", "라탄 바구니 행운 삼색이", "바구니 속 행운 한 덩이. 쓰다듬으면 냥냥펀치로 답해요.", 260, "쓰다듬기"],
    ["nap_russian", "벨벳 쿠션 러시안블루", "보라 벨벳 위에서 협상 준비 중. 쓰다듬으면 눈 감고 꾹꾹이.", 260, "쓰다듬기"],
    ["nap_siamese", "원두 자루 샷추가 샴", "고소한 원두 자루가 제일 좋대요. 말 걸면 야옹 대답해요.", 260, "말 걸기"],
    ["nap_shiba", "방석 위 월요병 시바", "월요일엔 방석에서 안 내려와요. 쓰다듬으면 납작 엎드려 흘끔.", 240, "쓰다듬기"],
    ["nap_jindo", "현관 매트 정시출근 백구", "현관 매트에서 주인 퇴근을 기다려요. 쓰다듬으면 손!", 240, "손!"],
    ["nap_corgi", "퇴근 후 웰시코기", "6시 땡 하자마자 침대로 직행했어요. 쓰다듬으면 납작 엎드려요.", 260, "쓰다듬기"],
    ["nap_pom", "구름 방석 쩌렁쩌렁 포메", "구름 방석 위 솜뭉치. 쓰다듬으면 폴짝 뛰며 왈!", 220, "쓰다듬기"],
    ["nap_bichon", "솜 담요 솜사탕 비숑", "담요랑 구분이 안 될 만큼 폭신해요. 쓰다듬으면 부르르.", 240, "쓰다듬기"],
    ["nap_dachs", "체크 담요 결재라인 닥스훈트", "긴 몸을 담요에 돌돌 말았어요. 쓰다듬으면 고개 들고 조르기.", 220, "쓰다듬기"],
  ] as const).map(([id, name, desc, price, use]): FurnitureDef => ({ id, name, desc, category: "living", price, score: price / 20, w: 1, h: 1, use, spin: true, petShop: "mungnyang" })),
  { id: "grand_clock", name: "괘종시계", desc: "지금 몇 시인지 댕— 하고 알려 준다.", category: "living", price: 240, score: 11, w: 1, h: 1, use: "시간 보기", spin: true },
  // ── 사무실 ──
  { id: "monitor_desk", name: "모니터 책상", desc: "듀얼 모니터. 한쪽엔 아직 엑셀이 열려 있다.", category: "dev", price: 340, score: 18, w: 2, h: 1, light: { color: 0x8ac8ff, r: 26 }, spin: true, use: "앉아서 일하기" },
  { id: "server_rack", name: "사무실 자판기", desc: "초록 불이 깜빡인다. 동전을 넣으면 가끔 뭔가 나온다.", category: "dev", price: 420, score: 22, w: 1, h: 1, light: { color: 0x7fe0a0, r: 20 }, spin: true, use: "음료 뽑기" },
  { id: "whiteboard", name: "화이트보드", desc: "지난 분기 회의 내용이 아직 안 지워졌다.", category: "dev", price: 260, score: 12, w: 2, h: 1, use: "끄적이기" },
  { id: "postit_wall", name: "메모지 벽", desc: "할 일, 할 일, 진짜 할 일.", category: "dev", price: 140, score: 8, w: 2, h: 1, use: "메모 붙이기" },
  { id: "duck_shelf", name: "오리 인형 선반", desc: "하소연을 들어 준 오리들이 줄지어 있다.", category: "dev", price: 160, score: 10, w: 1, h: 1, use: "오리 꾹 누르기 (삑)" },
  { id: "coffee_machine", name: "커피 머신", desc: "야근의 동반자. 아직 따뜻하다.", category: "dev", price: 200, score: 9, w: 1, h: 1, use: "커피 내리기", spin: true },
  { id: "frame_404", name: "사훈 액자", desc: "사훈은 \"404\". 무슨 뜻인지 아무도 모른다.", category: "dev", price: 120, score: 6, w: 1, h: 1, use: "액자 바로잡기" },
  // 11/20 「총무팀 문대리」(야근 빌딩 옆 사무실 가구 카트) 전용 15종 (officeShop — 가구점에 없다). 네 방향, 점수 = 값 ÷ 20
  ...([
    ["partition", "파티션", "칸막이 하나면 나만의 섬이 생겨요. 포스트잇은 서비스예요.", 260, 1, "포스트잇 붙이기"],
    ["leaf_shade", "이파리 햇빛가리개", "창가 자리 눈부심 차단! 광합성은 각자 알아서 해요.", 300, 1, "그늘에서 한숨 돌리기"],
    ["swivel_chair", "바퀴 달린 사무 의자", "앉으면 괜히 한 바퀴 돌게 돼요. 바퀴 하나는 늘 삐걱.", 280, 1, "앉기 (빙그르르)"],
    ["copier", "복합기", "급할 때만 용지가 걸려요. 오늘은 기분이 좋은가 봐요.", 380, 1, "복사하기 (위잉)"],
    ["water_cooler", "정수기", "꼴깍꼴깍. 사내 소문은 다 여기서 시작돼요.", 320, 1, "물 받기"],
    ["file_cabinet", "철제 캐비닛", "맨 아래 칸엔 3년 전 기획서가 잠들어 있어요.", 300, 1, "서랍 열기"],
    ["meeting_table", "회의 테이블", "10분이면 끝난다던 회의가 시작되는 곳이에요.", 400, 2, "회의 시작하기"],
    ["rubber_tree", "사무실 고무나무", "물을 깜빡해도 잘 버텨요. 우리처럼요.", 280, 1, "물 주기"],
    ["quit_clock", "칼퇴 시계", "늘 5시 59분이에요. 누르면 6시 정각, 땡!", 260, 1, "시간 확인 (땡!)"],
    ["approval_tray", "결재함", "올리면 반려, 다시 올리면… 쾅! 승인이에요.", 280, 1, "도장 쾅"],
    ["paper_pile", "서류 산더미", "치워도 치워도 줄지 않는 마법의 더미예요.", 260, 1, "한 장 처리하기"],
    ["boss_desk", "부장님 책상", "명패는 비워 뒀어요. 언젠가 내 이름을!", 420, 2, "앉아서 결재하기"],
    ["banker_lamp", "야근 스탠드", "딸깍 켜면 야근 모드, 딸깍 끄면 퇴근 모드예요.", 300, 1, "켜기·끄기"],
    ["massage_chair", "안마의자", "월요병도 거북목도 어깨 결림도 한 번에 덜덜덜.", 420, 1, "앉아서 안마받기"],
    ["leave_button", "퇴근 버튼", "누르면 퇴근하는 기분이 들어요. 기분만요.", 340, 1, "누르기 (딸깍)"],
  ] as const).map(
    ([id, name, desc, price, w, use]): FurnitureDef => ({
      id,
      name,
      desc,
      category: "dev",
      price: price * SPECIAL_FURNITURE_PRICE_MUL,
      score: price / 20,
      w,
      h: 1,
      use,
      spin: true,
      officeShop: true,
      // 야근 스탠드는 처음부터 켜진 은행원 스탠드 (석등처럼 값 1 = 꺼짐)
      ...(id === "banker_lamp" ? { light: { color: 0xffd890, r: 30 } } : {}),
    }),
  ),
  // ── 자연 ──
  { id: "pot", name: "화분", desc: "물만 주면 잘 자란다. 내 다짐과 달리. 물을 주면 며칠에 걸쳐 꽃이 핀다.", category: "nature", price: 40, score: 2, w: 1, h: 1, use: "물 주기" },
  { id: "tree", name: "나무", desc: "그늘이 넓은 늙은 나무.", category: "nature", price: 340, score: 16, w: 2, h: 2, use: "기대어 앉기" },
  { id: "pond", name: "연못", desc: "달이 비치는 작은 연못.", category: "nature", price: 440, score: 22, w: 3, h: 2, turn: true, use: "연못가에 앉아 발 담그기" },
  { id: "flowerbed", name: "꽃밭", desc: "밤에도 은은하게 향이 난다. 밟아도 괜찮다.", category: "nature", price: 120, score: 7, w: 2, h: 1, floor: true, turn: true, use: "앉아서 꽃 향기 맡기" },
  { id: "stone_path", name: "돌길", desc: "한 칸짜리 디딤돌. 이어 놓으면 길이 된다.", category: "nature", price: 40, score: 1, w: 1, h: 1, floor: true },
  { id: "bush", name: "덤불", desc: "동글동글한 작은 덤불.", category: "nature", price: 80, score: 3, w: 1, h: 1, use: "덤불 뒤지기" },
  { id: "mushrooms", name: "버섯 무리", desc: "어둠 속에서 살짝 빛난다.", category: "nature", price: 60, score: 3, w: 1, h: 1, floor: true, light: { color: 0x9fe8d0, r: 10 }, use: "톡 건드리기 (포자 반짝)" },
  // ── 분위기 ──
  { id: "stone_lantern", name: "석등", desc: "집을 지키는 돌 등불.", category: "mood", price: 260, score: 14, w: 1, h: 1, light: { color: 0xffc070, r: 34 }, use: "불 켜기·끄기" },
  { id: "candles", name: "촛대", desc: "세 갈래 촛불이 흔들린다.", category: "mood", price: 100, score: 5, w: 1, h: 1, light: { color: 0xffb060, r: 22 }, use: "불 켜기·끄기" },
  { id: "firefly_jar", name: "반딧불 병", desc: "잡아 둔 반딧불이 천천히 떠다닌다.", category: "mood", price: 160, score: 9, w: 1, h: 1, light: { color: 0xd8ff8a, r: 20 }, use: "뚜껑 열기 (반딧불이 날아올라요)" },
  { id: "wind_chime", name: "풍경", desc: "바람이 불면 맑은 소리가 난다.", category: "mood", price: 120, score: 7, w: 1, h: 1, use: "흔들기" },
  { id: "memorial", name: "추억 비석", desc: "내 집 마당에 세우는 작은 비석.", category: "mood", price: 140, score: 8, w: 1, h: 1, use: "꽃 놓고 묵념" },
  // 11/17 유령선 한정 (가구점엔 없어요 — 토요일 밤 유령선 장터)
  { id: "ghost_lamp", name: "해골 등불", desc: "유령선 돛대에 걸려 있던 해골 등. 녹색 도깨비불이 눈구멍으로 새어 나와요.", category: "mood", price: 680, score: 30, w: 1, h: 1, light: { color: 0x7dffb0, r: 36 }, use: "불 켜기·끄기", ghost: true },
  { id: "ghost_cat", name: "잠든 유령 고양이", desc: "방석 위에서 반투명하게 졸고 있다.", category: "mood", price: 300, score: 16, w: 1, h: 1, use: "쓰다듬기", spin: true, boriOnly: true },
  // ── 11/16 바닷가 세트 (포구 오두막 기본 가구 + 가구점). 모두 네 방향으로 돌린다 (spin) ──
  { id: "sea_hammock", name: "해먹", desc: "기둥 둘 사이에 걸친 줄무늬 해먹. 누우면 살랑살랑 흔들린다.", category: "sea", price: 380, score: 19, w: 3, h: 1, spin: true, use: "해먹에 눕기" },
  { id: "rattan_chair", name: "라탄 의자", desc: "등나무로 엮은 둥근 의자. 바닷바람이 솔솔 통한다.", category: "sea", price: 140, score: 7, w: 1, h: 1, spin: true, use: "앉기" },
  { id: "rattan_bench", name: "라탄 벤치", desc: "둘이 나란히 앉기 좋은 등나무 벤치.", category: "sea", price: 240, score: 12, w: 2, h: 1, spin: true, use: "앉기 (2자리)" },
  { id: "surfboard", name: "서핑보드", desc: "벽에 세워 둔 하늘색 보드. 파도만 오면 언제든.", category: "sea", price: 220, score: 11, w: 1, h: 1, spin: true, use: "보드 타는 흉내" },
  { id: "shell_decor", name: "소라 장식", desc: "유목 받침에 올린 커다란 소라. 귀를 대면 바다 소리가 난다.", category: "sea", price: 100, score: 5, w: 1, h: 1, spin: true, use: "바다 소리 듣기" },
  { id: "life_ring", name: "구명 튜브", desc: "말뚝에 걸어 둔 빨강·하양 구명 튜브.", category: "sea", price: 120, score: 6, w: 1, h: 1, spin: true, use: "구명 튜브 끼기" },
  { id: "sea_lantern", name: "뱃등", desc: "고깃배에서 쓰던 놋쇠 등. 밤바다처럼 은은하다.", category: "sea", price: 200, score: 10, w: 1, h: 1, spin: true, light: { color: 0xffd08a, r: 28 }, use: "불 켜기·끄기" },
  { id: "ship_wheel", name: "조타륜", desc: "낡은 배에서 떼어 온 나무 키. 돌리면 어디든 갈 것 같다.", category: "sea", price: 260, score: 13, w: 1, h: 1, spin: true, use: "키 돌리기" },
  // 12/5 달물결 심해 수족관 가구 3종 (해변 「수족관 문어」에게 진주로만 — pearl). 집 점수는 처음 값(진주 80·200·500 ÷ 20) 그대로 — 12/6 진주 값만 올렸다. 그림 game/housing/aquariumArt.ts, 네 방향, 안에서 미니어처가 헤엄친다
  ...AQ_IDS.map((id): FurnitureDef => {
    const a = AQ_DEFS[id];
    return { id, name: a.name, desc: a.desc, category: "sea", price: 0, score: AQ_SCORE[id], w: a.w, h: a.h, spin: true, use: AQ_USE, pearl: a.pearls, light: { color: 0x4ab8e0, r: 14 + a.minis * 4 } };
  }),
  // ── 11/19 시즌 가구 (가구 보따리상 한정 — seasonWeek). 그림 game/housing/seasonFurnitureArt.ts, 러그만 빼고 모두 네 방향 ──
  ...season("w1", [
    ["winter_stove", "무쇠 난로", "연통 달린 까만 난로예요. 위에서 주전자가 보글보글 끓어요.", 360, 18, 1, 1, "불 켜기·끄기", { color: 0xffa050, r: 30 }],
    ["knit_rug", "니트 러그", "눈꽃을 떠 넣은 도톰한 뜨개 러그예요. 위에 다른 가구를 올려도 돼요.", 200, 10, 3, 2, "러그에 앉기"],
    // 11/24 바닥에 놓는 가구가 아니라 벽 창문 모양 (skin "window"). 예전에 놓은 것은 읽을 때 창문으로 옮긴다 (layout.ts liftWindowSkins)
    ["frost_window", "눈꽃 창가", "서리 낀 창에 종이 눈꽃을 붙였어요. 집 꾸미기에서 벽 창문을 눈꽃 창가로 바꿀 수 있어요. 하나로 집 한 채에 쓸 수 있어요.", 220, 11, 2, 1, "창문 열기·닫기"],
    ["log_basket", "장작 바구니", "통나무를 가득 담은 바구니예요. 솔방울은 덤이에요.", 120, 6, 1, 1, "장작 한 아름 안기"],
    ["cocoa_table", "코코아 탁자", "생크림 코코아 두 잔이 식기 전에 와요.", 160, 8, 1, 1, "코코아 마시기"],
    ["scarf_grave", "털모자 쓴 비석", "추울까 봐 털모자랑 목도리를 씌워 줬어요. 묘지 마을의 겨울 인사예요.", 180, 9, 1, 1, "목도리 고쳐 매 주기"],
  ]),
  ...season("w2", [
    ["xmas_tree", "작은 전나무 트리", "꼬마전구가 반짝이는 한 칸짜리 트리예요.", 300, 15, 1, 1, "전구 켜기·끄기", { color: 0xffd27a, r: 28 }],
    ["paper_tree", "결재 서류 트리", "올해 못 끝낸 결재 서류로 쌓았어요. 꼭대기엔 빨간 승인 도장이 별 대신 있어요.", 260, 13, 1, 1, "결재 도장 쾅 (승인)"],
    ["stocking_fireplace", "양말 걸린 벽난로", "산타가 들를 양말 셋을 걸어 뒀어요. 선반엔 스노볼이 있어요.", 420, 21, 2, 1, "불 켜기·끄기", { color: 0xff9a50, r: 34 }],
    ["gift_pile", "선물 더미", "리본 맨 상자가 차곡차곡. 뭐가 들었는지는 아직 비밀이에요.", 140, 7, 1, 1, "선물 흔들어 보기"],
    ["nutcracker", "호두까기 인형", "높은 모자를 쓴 늠름한 병정이에요. 입으로 호두를 딱 깨요.", 180, 9, 1, 1, "호두 까기 (딱!)"],
    ["wreath_stand", "리스 걸이", "솔잎 리스에 금방울 두 개를 달았어요.", 120, 6, 1, 1, "방울 흔들기"],
  ]),
  ...season("w3", [
    ["cake_table", "송년 케이크 테이블", "딸기 케이크에 초를 꽂았어요. 한 해 수고했어요.", 320, 16, 2, 1, "촛불 끄고 소원 빌기", { color: 0xffc878, r: 18 }],
    ["balloon_bunch", "풍선 다발", "금빛, 분홍, 민트 풍선 다섯 개가 둥실 떠 있어요.", 120, 6, 1, 1, "풍선 톡 치기"],
    ["disco_ball", "디스코볼 조명", "켜면 방 안에 색색 반짝이가 돌아요.", 380, 19, 1, 1, "조명 켜기·끄기", { color: 0xe0b0ff, r: 34 }],
    ["party_sofa", "벨벳 파티 소파", "자줏빛 벨벳에 금빛 술을 단 소파예요. 고깔모자는 덤이에요.", 340, 17, 2, 1, "앉기 (2자리)"],
    ["champagne_tower", "샴페인 타워", "잔을 쌓아 맨 위에 부으면 아래까지 넘쳐흘러요.", 200, 10, 1, 1, "잔 부딪히기 (짠)"],
    ["karaoke", "회식 노래방 기계", "회식 2차의 그 기계예요. 부장님 18번이 아직 예약돼 있어요.", 280, 14, 1, 1, "18번 부르기", { color: 0x9ad0ff, r: 22 }],
  ]),
  ...season("w4", [
    ["folding_screen", "매화 병풍", "해돋이 아래 매화가 핀 네 폭 병풍이에요.", 340, 17, 2, 1, "병풍 접기·펴기"],
    ["tteokguk_table", "떡국 소반", "한 그릇 먹으면 한 살 더. 두 그릇은 안 돼요.", 140, 7, 1, 1, "떡국 먹기 (한 살 더)"],
    ["lucky_pouch", "복주머니 걸이", "붉은 비단 복주머니에 새해 복을 담아 걸어요.", 120, 6, 1, 1, "복 담기"],
    ["shield_kite", "방패연", "가운데 구멍이 뚫린 한지 방패연이에요. 얼레도 같이 와요.", 160, 8, 1, 1, "연 날리는 흉내"],
    ["cheongsa_lantern", "청사초롱", "붉은 비단에 푸른 단을 두른 초롱이에요. 밤길을 은은히 밝혀요.", 240, 12, 1, 1, "불 켜기·끄기", { color: 0xffb070, r: 30 }],
    ["resolution_scroll", "새해 다짐 족자", "올해 다짐을 붓으로 크게 썼어요. 「칼퇴」. 올해는 꼭이에요.", 200, 10, 1, 1, "다짐 소리 내어 읽기"],
  ]),
  // ── 바닥·벽지 스킨 (기본 낡은 장판·나무 판자 벽은 무료). id는 예전 마당 시절 그대로 (가진 것·저장된 배치 유지) ──
  { id: "floor_moss", name: "초록 카펫", desc: "이끼처럼 폭신한 초록 카펫.", category: "skin", price: 220, score: 10, w: 1, h: 1, skin: "floor" },
  { id: "floor_wood", name: "나무 마루", desc: "길쭉한 널을 엇갈려 깐 반들반들한 마루.", category: "skin", price: 340, score: 14, w: 1, h: 1, skin: "floor" },
  { id: "floor_stone", name: "대리석 바닥", desc: "반듯하게 다듬은 회색 판석.", category: "skin", price: 280, score: 12, w: 1, h: 1, skin: "floor" },
  { id: "floor_tile", name: "체크 타일", desc: "크림색과 갈색이 번갈아 깔린 타일.", category: "skin", price: 240, score: 11, w: 1, h: 1, skin: "floor" },
  { id: "floor_petal", name: "꽃잎 카펫", desc: "분홍 꽃잎 무늬를 수놓은 카펫.", category: "skin", price: 500, score: 20, w: 1, h: 1, skin: "floor" },
  { id: "floor_deck", name: "갑판 마루", desc: "바닷바람에 바랜 옅은 나무 널 마루.", category: "skin", price: 340, score: 14, w: 1, h: 1, skin: "floor" },
  { id: "floor_sand", name: "모래빛 타일", desc: "모래색 타일 사이사이 작은 조개 무늬.", category: "skin", price: 300, score: 12, w: 1, h: 1, skin: "floor" },
  { id: "floor_mosaic", name: "물빛 모자이크", desc: "하늘색·청록 조각을 촘촘히 박은 바닥.", category: "skin", price: 380, score: 15, w: 1, h: 1, skin: "floor" },
  { id: "wall_stone", name: "돌벽", desc: "회색 돌을 차곡차곡 쌓은 서늘한 벽.", category: "skin", price: 280, score: 12, w: 1, h: 1, skin: "wall" },
  { id: "wall_hedge", name: "풀잎 벽지", desc: "연둣빛 잎사귀 무늬 벽지.", category: "skin", price: 260, score: 10, w: 1, h: 1, skin: "wall" },
  { id: "wall_paper", name: "꽃무늬 벽지", desc: "크림색 바탕에 작은 장미가 흩어진 벽지.", category: "skin", price: 240, score: 11, w: 1, h: 1, skin: "wall" },
  { id: "wall_sea", name: "하늘색 판자 벽", desc: "하늘빛으로 칠한 판자 벽. 창밖 바다와 닮았다.", category: "skin", price: 300, score: 12, w: 1, h: 1, skin: "wall" },
  { id: "wall_shell", name: "조개 벽지", desc: "크림색 바탕에 조개와 불가사리가 흩어진 벽지.", category: "skin", price: 280, score: 11, w: 1, h: 1, skin: "wall" },
  { id: "wall_driftwood", name: "유목 판자 벽", desc: "바랜 회갈색 가로 널. 오래된 배 창고 같다.", category: "skin", price: 320, score: 13, w: 1, h: 1, skin: "wall" },
  { id: "wall_iron", name: "남색 장식 벽지", desc: "짙은 남색 바탕에 금빛 무늬가 들어간 고풍스러운 벽지.", category: "skin", price: 420, score: 18, w: 1, h: 1, skin: "wall" },
  // 12/12 「요즘 아파트 인테리어」 바닥 15 · 벽지 15 (lib/housing/aptSkins — 값 표 그대로, 값 올리기 목록에 없다)
  ...APT_SKINS,
  // ── 11/26 캠핑장 집 기본 가구 (fixture — 가구점·보따리상에 없고, 분양 때 그 종류 집에 놓여 있다. 값·점수 0). 모두 네 방향 ──
  ...fixtures("caravan", [
    ["fx_cv_bed", "카라반 침대", "창가에 붙은 좁은 침대예요.", 2, 2, "눕기"],
    ["fx_cv_dinette", "카라반 식탁", "둘이 마주 앉는 작은 식탁과 의자예요.", 2, 2, "앉기"],
    ["fx_cv_kitchen", "간이 부엌", "버너 하나, 개수대 하나. 라면 끓이기엔 충분해요.", 2, 1, "요리하기"],
    ["fx_cv_toilet", "화장실 칸", "문이 달린 작은 화장실이에요.", 2, 2, "문 열기·닫기"],
  ]),
  ...fixtures("pension", [
    ["fx_pn_tv", "펜션 TV", "벽에 건 큰 TV예요.", 2, 1, "켜기·끄기"],
    ["fx_pn_sofa", "펜션 소파", "TV 앞에 둔 푹신한 소파예요.", 2, 1, "앉기 (2자리)"],
    ["fx_pn_kitchen", "펜션 주방", "싱크대와 가스레인지가 나란히 있어요.", 3, 1, "요리하기"],
    ["fx_pn_bed", "펜션 침대", "하얀 이불을 깐 더블 침대예요.", 2, 2, "눕기"],
  ]),
  ...fixtures("rural", [
    ["fx_rr_jagae", "자개장", "자개로 꽃과 학을 새긴 옛날 장롱이에요.", 2, 1, "문 열어 보기"],
    ["fx_rr_ibul", "이불장", "두툼한 솜이불이 차곡차곡 들어 있어요.", 2, 1, "이불 꺼내기"],
    ["fx_rr_bapsang", "밥상", "다리를 펴서 쓰는 둥근 밥상이에요.", 2, 1, "앉아서 밥 먹기"],
  ]),
  // ── 외관 (마을에서 보이는 집 바깥. 자리마다 하나씩 고른다) ──
  ...ext("roof", [
    ["roof_red", "붉은 기와 지붕", "멀리서도 눈에 띄는 붉은 기와.", 240, 8],
    ["roof_teal", "청록 지붕", "달빛에 반짝이는 청록 함석.", 240, 8],
    ["roof_thatch", "초가지붕", "볏짚을 엮어 올린 포근한 지붕.", 320, 10],
    ["roof_moss", "이끼 지붕", "세월이 내려앉은 초록 지붕.", 400, 12],
  ]),
  ...ext("facade", [
    ["facade_brick", "벽돌 벽", "빨간 벽돌을 차곡차곡.", 320, 10],
    ["facade_stone", "돌벽", "튼튼한 회색 돌벽.", 400, 12],
    ["facade_white", "흰 회벽", "깔끔한 하얀 벽.", 280, 9],
  ]),
  ...ext("fence", [
    ["fence_picket", "흰 울타리", "앞마당을 두르는 하얀 나무 울타리.", 160, 5],
    ["fence_stone", "낮은 돌담", "이끼 낀 낮은 돌담.", 240, 8],
    ["fence_hedge", "생울타리", "둥글게 다듬은 초록 울타리.", 200, 7],
  ]),
  ...ext("door", [
    ["door_red", "빨간 문", "반가운 손님을 부르는 빨간 문.", 120, 4],
    ["door_arch", "아치 문", "둥근 아치에 작은 창이 난 문.", 240, 8],
  ]),
  ...ext("mailbox", [
    ["mailbox_red", "빨간 우편함", "편지가 올 것만 같은 우편함.", 120, 4],
    ["mailbox_ghost", "유령 우편함", "밤마다 덜컹거리는 우편함.", 200, 7],
  ]),
  ...ext("garden", [
    ["garden_pots", "앞마당 화분", "문 앞에 놓은 화분 셋.", 120, 4],
    ["garden_flowers", "앞마당 꽃밭", "현관까지 이어진 꽃길.", 160, 6],
    ["garden_lanterns", "정원 등불", "문 양옆을 밝히는 작은 등불.", 240, 9],
  ]),
  ...ext("sign", [
    ["sign_wood", "나무 간판", "집 이름을 새긴 나무 간판.", 120, 4],
    ["sign_neon", "네온 간판", "밤에 은은하게 빛나는 간판.", 360, 12],
  ]),
  // ── 11/27 캠핑장 집 종류별 전용 가구 8 · 바닥 3 · 벽지 3씩 (campOnly — lib/housing/campExclusive/<종류>.ts. 값 확정, 점수 = 값 ÷ 20) ──
  ...CAMP_EXCLUSIVE_DEFS,
];
export const FURNITURE: readonly FurnitureDef[] = FURNITURE_TABLE.map(priceUp1212);

/** 11/19 시즌 가구 한 묶음: 니트 러그만 바닥에 까는 물건(돌리면 90°씩 돌아감), 11/24 눈꽃 창가는 벽 창문 모양, 나머지는 모두 네 방향 가구 */
function season(week: string, rows: [string, string, string, number, number, number, number, string, FurnitureDef["light"]?][]): FurnitureDef[] {
  return rows.map(([id, name, desc, price, score, w, h, use, light]) => ({
    id,
    name,
    desc,
    category: "season" as const,
    // 12/18 가구 보따리상 값 ×1.5 (잡화점보다 덜, 10P 단위). 집 점수는 표의 score 그대로, 되팔기는 값의 50%라 산 값보다 적다
    price: Math.round((price * SPECIAL_FURNITURE_PRICE_MUL * SEASON_FURNITURE_PRICE_UP) / 10) * 10,
    score,
    w,
    h,
    use,
    ...(id === "knit_rug" ? { floor: true, turn: true } : id === "frost_window" ? { skin: "window" as const } : { spin: true }),
    ...(light ? { light } : {}),
    seasonWeek: week,
  }));
}

/** 11/26 캠핑장 집 기본 가구 한 종류 묶음 (값·점수 0, 네 방향) */
function fixtures(kind: CampHomeKind, rows: [string, string, string, number, number, string][]): FurnitureDef[] {
  return rows.map(([id, name, desc, w, h, use]) => ({ id, name, desc, category: "fixture" as const, price: 0, score: 0, w, h, use, spin: true, fixture: kind }));
}

function ext(slot: ExtSlot, rows: [string, string, string, number, number][]): FurnitureDef[] {
  return rows.map(([id, name, desc, price, score]) => ({ id, name, desc, category: "exterior" as const, price, score, w: 1, h: 1, ext: slot }));
}

// ── 외관 자리 ──

export type ExtSlot = "roof" | "facade" | "fence" | "door" | "mailbox" | "garden" | "sign";
export const EXT_SLOTS: readonly { slot: ExtSlot; label: string; base: string; baseName: string }[] = [
  { slot: "roof", label: "지붕", base: "roof_slate", baseName: "슬레이트 지붕" },
  { slot: "facade", label: "벽", base: "facade_plank", baseName: "나무 판자 벽" },
  { slot: "door", label: "문", base: "door_wood", baseName: "나무 문" },
  { slot: "fence", label: "울타리", base: "fence_none", baseName: "없음" },
  { slot: "mailbox", label: "우편함", base: "mailbox_none", baseName: "없음" },
  { slot: "garden", label: "정원", base: "garden_none", baseName: "없음" },
  { slot: "sign", label: "간판", base: "sign_none", baseName: "없음" },
];
export type HouseExteriorMap = Record<ExtSlot, string>;
export const defaultExterior = (): HouseExteriorMap =>
  Object.fromEntries(EXT_SLOTS.map((s) => [s.slot, s.base])) as HouseExteriorMap;
export const isExtBase = (id: string) => EXT_SLOTS.some((s) => s.base === id);

/** 처음부터 깔려 있는 무료 스킨 (카탈로그에서 팔지 않고 점수도 없다). id는 마당 시절 그대로, 지금은 집 안 바닥·벽 */
export const DEFAULT_FLOOR = "floor_grass";
export const DEFAULT_WALL = "wall_fence";
/** 기본 스킨 이름 (화면 표시용) */
export const DEFAULT_FLOOR_NAME = "낡은 장판";
export const DEFAULT_WALL_NAME = "나무 판자 벽";
/** 11/24 안쪽 벽 기본 창문 (배치에 window가 없으면 이것). 무료·점수 없음 */
export const DEFAULT_WINDOW = "window_plain";
export const DEFAULT_WINDOW_NAME = "기본";

const BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));
export const furnitureById = (id: string): FurnitureDef | undefined => BY_ID.get(id);
/** 바닥·벽·창문 이름 (기본 것은 가구 목록에 없어 따로) */
export const skinName = (id: string): string =>
  id === DEFAULT_FLOOR
    ? DEFAULT_FLOOR_NAME
    : id === DEFAULT_WALL
      ? DEFAULT_WALL_NAME
      : id === DEFAULT_WINDOW
        ? DEFAULT_WINDOW_NAME
        : (CAMP_SKIN_NAMES[id] ?? furnitureById(id)?.name ?? id);
/**
 * 11/20 판매처가 따로 있는 전용·기간 한정 가구인지: 유령선 한정(ghost)·가구 보따리상 시즌 가구(seasonWeek)·
 * 분양사 보리 품종 가구(petShop)·보리만 파는 강아지·고양이 가구(boriOnly)·총무팀 문대리 사무실 가구(officeShop). 유령선 주간 할인 후보 등 「아무 가구나」 고르는 곳에서 뺀다
 */
export const isExclusiveFurniture = (f: Pick<FurnitureDef, "ghost" | "seasonWeek" | "petShop" | "boriOnly" | "officeShop" | "fixture" | "campOnly" | "pearl">): boolean =>
  !!(f.ghost || f.seasonWeek || f.petShop || f.boriOnly || f.officeShop || f.fixture || f.campOnly || f.pearl);

/** 11/27 그 종류 집 전용 물건 ids (판매 창 순서: 가구 → 바닥 → 벽지) */
export const CAMP_ONLY_IDS: Record<CampHomeKind, readonly string[]> = {
  caravan: CAMP_EXCLUSIVE_DEFS.filter((f) => f.campOnly === "caravan").map((f) => f.id),
  pension: CAMP_EXCLUSIVE_DEFS.filter((f) => f.campOnly === "pension").map((f) => f.id),
  rural: CAMP_EXCLUSIVE_DEFS.filter((f) => f.campOnly === "rural").map((f) => f.id),
};
/** 11/27 그 종류 집 주인만 살 수 있다는 말 (판매 창 단추·서버 거절) */
export const campOnlyOwnerMsg = (kind: CampHomeKind): string => `${CAMP_HOME_KIND_NAME[kind]} 주인만 살 수 있어요.`;
/** 11/27 가구점 등 다른 판매처에서 전용 물건을 사려 할 때 */
export const campOnlyShopMsg = (kind: CampHomeKind): string =>
  `${CAMP_HOME_KIND_NAME[kind]} 전용 물건은 ${CX_SELLER[kind].where} ${CX_SELLER[kind].name}에게서 사요.`;
/**
 * 11/27 이 집(종류 kind — 마을 집·포구 오두막이면 null)에 이 물건을 놓거나 입힐 수 없으면 그 까닭 (되면 null).
 * 서버 배치 검사(validateLayout)·꾸미기 가방·편집 장면이 같은 말을 쓴다
 */
export function campOnlyBlock(def: Pick<FurnitureDef, "name" | "campOnly" | "skin"> | undefined, kind: CampHomeKind | null | undefined): string | null {
  if (!def?.campOnly || def.campOnly === kind) return null;
  const k = CAMP_HOME_KIND_NAME[def.campOnly];
  if (def.skin === "floor") return `${def.name}: ${k} 전용 바닥이라 ${k}에만 깔 수 있어요.`;
  if (def.skin === "wall") return `${def.name}: ${k} 전용 벽지라 ${k}에만 바를 수 있어요.`;
  return `${def.name}: ${k} 전용 가구라 ${k}에만 놓을 수 있어요.`;
}

/** 바닥 스킨인지 (11/26 캠핑장 집 기본 바닥 floor_caravan 등도 — 그 종류 집에만 쓰는지는 validateLayout이 본다) */
export const isFloorSkin = (id: string) => id === DEFAULT_FLOOR || CAMP_FLOOR_SET.has(id) || furnitureById(id)?.skin === "floor";
export const isWallSkin = (id: string) => id === DEFAULT_WALL || CAMP_WALL_SET.has(id) || furnitureById(id)?.skin === "wall";
export const isWindowSkin = (id: string) => id === DEFAULT_WINDOW || furnitureById(id)?.skin === "window";
/** 창문 스킨 목록 (꾸미기 「창문」 칸: 기본 + 가진 것·못 가진 것 모두) */
export const WINDOW_SKINS: readonly string[] = [DEFAULT_WINDOW, ...FURNITURE.filter((f) => f.skin === "window").map((f) => f.id)];
/**
 * 집에 딸린 물건 (외관만 — 산 집 가방에 남는다).
 * 11/24 바닥·벽지도 창문 스킨(눈꽃 창가)처럼 두 집 공용 가방: 하나로 집 한 채 (예전 집 가방의 바닥·벽지는 저장소가 읽을 때 공용 가방으로 옮긴다)
 */
export const isHouseOwnDef = (d: Pick<FurnitureDef, "skin" | "ext"> | undefined): boolean => !!d?.ext;
/** 11/24 공용 가방으로 옮기는 예전 집 몫 바닥·벽지 (store.ts·store-redis.ts 이전) */
export const isSharedSkinDef = (d: Pick<FurnitureDef, "skin" | "ext"> | undefined): boolean => !d?.ext && (d?.skin === "floor" || d?.skin === "wall");
/** 11/24 바닥·벽지·창문 스킨이 다른 집에서 쓰이고 있을 때 (꾸미기 칸·되팔기·저장 오류가 같은 말) */
export const SKIN_AWAY_MSG = "다른 집에 쓰고 있어요. 하나로 집 한 채에 쓸 수 있어요.";
/** 11/24 상점 미리보기 한 줄: 산 집에만 남는 것(외관)·바닥·벽지·두 집 공용 가방 가구를 구분 (창문 스킨은 설명에 「하나로 집 한 채」가 있어 없음) */
export const houseUseNote = (d: Pick<FurnitureDef, "skin" | "ext" | "campOnly"> | undefined): string | null =>
  !d || d.skin === "window"
    ? null
    : d.campOnly
      ? `${CAMP_HOME_KIND_NAME[d.campOnly]}에서만 쓸 수 있어요.`
    : isHouseOwnDef(d)
      ? "산 집에서만 쓸 수 있어요."
      : d.skin
        ? "마을·바닷가·캠핑장 집 어디든 쓸 수 있어요. 하나로 집 한 채에 써요."
        : "마을·바닷가·캠핑장 집 어디든 놓을 수 있어요.";

/** 되팔 때 돌려받는 비율 */
export const SELL_BACK_RATE = 0.5;
export const sellPrice = (def: FurnitureDef) => Math.floor(def.price * SELL_BACK_RATE);
/** 한 종류를 이만큼까지 가질 수 있다 */
export const MAX_OWN_PER_ITEM = 20;

/** 11/16 가구는 마을 집·오두막 공용 가방: 가진 것이 모두 다른 집에 놓여 있을 때 (가방·상점·저장 오류가 같은 말) */
export const AWAY_MSG = "다른 집에 놓여 있어요. 거기서 치우면 여기 놓을 수 있어요.";

/** 꾸밈 점수 = 놓은 물건 점수 합 + 좋아요 × LIKE_WEIGHT + 터 크기 점수(TIER_SCORE_BONUS) */
export const LIKE_WEIGHT = 3;

/**
 * 11/22 터 크기 꾸밈 점수 (누적 값: 대저택은 합쳐서 80). 마을 집·포구 오두막 같은 값.
 * 확장 값의 가구 비율(30P당 1점)의 10% — 넓은 터 9,000P → 30점, 대저택 누적 24,000P → 80점.
 * 저장된 placedScore는 물건 몫만이고, 이 값은 읽을 때(scoreOf)와 순위 ZSET을 쓸 때(store-redis TIER_FN) 더한다.
 * 캠핑장 앞마당 단계(아직 없음)도 생기면 같은 규칙(확장 값 30P당 1점의 10%)으로 여기 옆에 둔다
 */
export const TIER_SCORE_BONUS: Record<PlotTierId, number> = { small: 0, wide: 30, manor: 80 };
export const tierScoreBonus = (tier: string | null | undefined): number => TIER_SCORE_BONUS[tier as PlotTierId] ?? 0;
/** 꾸밈 점수 한 곳 계산 (저장소·화면 공용) */
/** sizeBonus를 주면 터 크기 점수 대신 그 값 (11/26 캠핑장 집 — houseSizeBonus) */
export const houseScore = (placed: number, likes: number, tier: string | null | undefined, sizeBonus?: number): number =>
  placed + likes * LIKE_WEIGHT + (sizeBonus ?? tierScoreBonus(tier));
/** "넓은 터 +30점, 대저택 +80점" (화면 안내용) */
export const TIER_SCORE_NOTE = PLOT_TIERS.filter((t) => TIER_SCORE_BONUS[t.id] > 0)
  .map((t) => `${t.name} +${TIER_SCORE_BONUS[t.id]}점`)
  .join(", ");
/** 좋아요를 받으면 주인이 받는 포인트 (lib/economy.ts의 houseLike 규칙과 같은 값) */
export const LIKE_REWARD = 2;

export type HouseTitle = { min: number; name: string; desc: string };

/** 꾸밈 점수 구간별 호칭 (낮은 것부터) */
export const HOUSE_TITLES: readonly HouseTitle[] = [
  { min: 0, name: "쓸쓸한 터", desc: "아직 바람 소리만 머무는 곳" },
  { min: 50, name: "아늑한 보금자리", desc: "누군가 머문 온기가 느껴지는 곳" },
  { min: 150, name: "정갈한 정원", desc: "손길이 닿은 티가 나는 곳" },
  { min: 400, name: "소문난 별장", desc: "지나가던 유령도 들르는 곳" },
  { min: 900, name: "전설의 명당", desc: "마을 사람들이 입을 모아 말하는 곳" },
  // 12/5 칭호 개편 v2: 900점 위 한 단계 (칭호 t_house2500 — 전설)
  { min: 2500, name: "동네 랜드마크 집주인", desc: "길을 물으면 다들 이 집을 기준으로 알려 주는 곳" },
];

export function houseTitle(score: number): HouseTitle {
  let t = HOUSE_TITLES[0];
  for (const x of HOUSE_TITLES) if (score >= x.min) t = x;
  return t;
}

/** 다음 호칭까지 (마지막 단계면 null) */
export function nextTitle(score: number): HouseTitle | null {
  return HOUSE_TITLES.find((t) => t.min > score) ?? null;
}

/** 가장 많이 놓은 갈래에 따라 붙는 별칭 (물건이 3개 이상일 때) */
export const STYLE_TAGS: Record<Exclude<FurnitureCategory, "skin" | "exterior" | "fixture">, string> = {
  furniture: "살림꾼의 집",
  living: "생활의 온기",
  dev: "야근 감성",
  nature: "숲속 정원",
  mood: "달빛 정취",
  sea: "바닷바람 오두막",
  season: "계절 손님맞이",
  camp: "캠핑장 감성",
};

export const SORTS = ["score", "likes", "new"] as const;
export type HouseSort = (typeof SORTS)[number];
export const SORT_LABELS: Record<HouseSort, string> = { score: "꾸밈 점수", likes: "좋아요", new: "새로 분양" };
/** 랭킹·둘러보기 목록 길이 */
export const LIST_LIMIT = 50;

/** 방명록 */
export const GUEST_MAX_LEN = 80;
/** 집마다 최근 이만큼만 남긴다 */
export const GUEST_KEEP = 50;
/** 한 사람이 하루에 남길 수 있는 방명록 수 (모든 집 합계) */
export const GUEST_PER_DAY = 10;
/** 서로 다른 계정의 신고가 이만큼 모이면 그 글을 가린다 (11/18 IP가 아니라 계정 단위 — 만든 지 3일 지난 계정만 센다) */
export const GUEST_REPORT_HIDE = 3;

export const HOUSE_NAME_MAX = 20;
export const HOUSE_INTRO_MAX = 60;

// ── 분양 마을 ──

/** 마을 한 줄에 놓이는 필지 수. 집이 늘면 아래로 한 줄씩 늘어난다 */
export const VILLAGE_COLS = 4;
/** 처음부터 보여 주는 필지 수 (빈 필지는 "분양 중") */
export const VILLAGE_MIN_LOTS = 8;
/** 고를 수 있는 번지 상한 (마을이 끝없이 길어지지 않게) */
export const VILLAGE_MAX_LOTS = 400;
/** 지금 마을에 그릴 필지 수: 가장 큰 번지 다음 줄까지 + 빈 필지를 늘 몇 개 남긴다 */
export function villageLots(maxLot: number, count: number): number {
  const need = Math.max(VILLAGE_MIN_LOTS, maxLot, count + 4);
  return Math.min(VILLAGE_MAX_LOTS, Math.ceil(need / VILLAGE_COLS) * VILLAGE_COLS);
}

// ── 채널별 주거 구역 ──

/** 주거 구역이 따로 있는 채널 1..HOUSING_CHANNELS (묘지 채널 수와 같다. lib/store/channels.ts GRAVE_CHANNELS) */
export const HOUSING_CHANNELS = DEFAULT_MAX_CHANNELS;
/** 채널이 생기기 전에 분양된 집(채널 정보 없음)이 속하는 채널 */
export const LEGACY_HOUSING_CHANNEL = 1;
export const isHousingChannel = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= HOUSING_CHANNELS;
/** 저장된 값 → 채널 (없거나 이상하면 LEGACY_HOUSING_CHANNEL) */
export const housingChannelOf = (raw: unknown): number => {
  const n = Number(raw);
  return isHousingChannel(n) ? n : LEGACY_HOUSING_CHANNEL;
};
/** "3채널 기억숲 마을 5번지" (11/25 운영자: 바닷가·캠핑장 집과 헷갈리지 않게 마을 이름을 붙인다) */
export const lotLabel = (ch: number, lot: number) => `${ch}채널 ${VILLAGE_TITLE} ${lot}번지`;

/** 주인이 이만큼 들어오지 않으면 집을 비우고 낸 포인트를 돌려준다 (lib/housing/reclaim.ts) */
export const RECLAIM_DAYS = 7;
/** 관리자 화면에서 「곧 비워져요」로 보여 줄 날수 */
export const RECLAIM_WARN_DAYS = 5;
/**
 * 정리 규칙을 켠 시각 = 2026-11-16 05:00 KST. 그 전 접속은 이 시각에 들어온 것으로 센다 (규칙을 모르고 떠난 집이 배포 날 한꺼번에 비워지지 않게)
 * → 가장 이른 정리는 2026-11-23 05:00 KST
 */
export const RECLAIM_SINCE = Date.UTC(2026, 10, 15, 20, 0, 0);
/** 정리 기준이 되는 마지막 접속: 실제 마지막 접속과 RECLAIM_SINCE 중 늦은 것 (0 = 기록 없음 → 비우지 않는다) */
export const reclaimLastSeen = (lastSeenAt: number, since: number = RECLAIM_SINCE): number => (lastSeenAt > 0 ? Math.max(lastSeenAt, since) : 0);

// ── 11/16 포구 오두막 (바닷가 별장) ──

/** 집이 있는 곳: 마을 주거 구역 · 달물결 포구 오두막 터 · 11/26 언젠가 캠핑장 집터 (카라반·펜션·촌캉스). 한 계정이 구역마다 한 채 */
export type HouseZone = "village" | "sea" | "camp";
export const HOUSE_ZONES: readonly HouseZone[] = ["village", "sea", "camp"];
export const isHouseZone = (z: unknown): z is HouseZone => z === "village" || z === "sea" || z === "camp";
/** 포구 오두막 터 수 (채널마다, protocol SEA_LOTS와 같다 — 11/19 6 → 11) */
export const SEA_LOT_COUNT = SEA_LOTS.length;
/** 오두막 값 = 같은 크기 마을 집 값 × 이 배수. 마을 집이 이미 있으면 별장이라 SEA_VILLA_RATE */
export const SEA_COTTAGE_RATE = 1.5;
export const SEA_VILLA_RATE = 2;
export const seaRate = (villa: boolean) => (villa ? SEA_VILLA_RATE : SEA_COTTAGE_RATE);
/** 오두막 바로 사기 값 (마을 plotCost × 배수, 10P 단위 올림) */
export const seaPlotCost = (id: PlotTierId, villa: boolean): number => Math.ceil((plotCost(id) * seaRate(villa)) / 10) * 10;
/** 오두막 넓히기 값 */
export const seaUpgradeCost = (price: number, villa: boolean): number => Math.ceil((price * seaRate(villa)) / 10) * 10;

export type CottageStyleId = "wood" | "blue" | "keeper";
export const COTTAGE_STYLES: readonly { id: CottageStyleId; name: string; desc: string }[] = [
  { id: "wood", name: "나무 오두막", desc: "통나무 벽에 낮은 지붕, 처마에 그물을 걸었어요." },
  { id: "blue", name: "파란 지붕 어부집", desc: "하얀 회벽에 파란 함석지붕을 얹었어요." },
  { id: "keeper", name: "등대지기 집", desc: "빨강·하양 줄무늬 벽에 작은 망루가 있어요." },
];
export const isCottageStyle = (s: unknown): s is CottageStyleId => COTTAGE_STYLES.some((c) => c.id === s);
export const cottageStyleOf = (s: unknown): CottageStyleId => (isCottageStyle(s) ? s : "wood");
/** "3채널 포구 2번 오두막" */
export const seaLotLabel = (ch: number, lot: number) => `${ch}채널 포구 ${lot}번 오두막`;
/** 11/26 "3채널 언젠가 캠핑장 폭포 앞 2번 카라반" · "3채널 언젠가 캠핑장 솔바람채 펜션" */
export const campHomeLabel = (ch: number, lot: number) => `${ch}채널 ${CAMP_TITLE} ${campLotName(lot)}`;
/** 집 번지 표시 (오두막이면 포구 번호, 캠핑장이면 터 이름) */
export const houseLabel = (h: { ch: number; lot: number; zone?: HouseZone }) =>
  h.zone === "sea" ? seaLotLabel(h.ch, h.lot) : h.zone === "camp" ? campHomeLabel(h.ch, h.lot) : lotLabel(h.ch, h.lot);
/**
 * 11/26 짧은 집 이름 (친구 창 버튼처럼 폭이 좁은 곳 — 채널·긴 이름은 houseLabel로 둘째 줄·title에):
 * 「마을 12번지」·「포구 2번」·「캠핑장 카라반 2번」·「캠핑장 솔바람채」
 */
export const houseShortLabel = (h: { lot: number; zone?: HouseZone }) =>
  h.zone === "sea" ? `포구 ${h.lot}번` : h.zone === "camp" ? `캠핑장 ${campLotShort(h.lot)}` : `마을 ${h.lot}번지`;
/** 오두막 기본 바닥·벽 (분양 때 가방에 넣어 준다) */
export const SEA_FLOOR = "floor_deck";
export const SEA_WALL = "wall_sea";
/** 오두막 분양 때 함께 주는 가구 (가방 +1씩, 한 집에 한 번만) */
export const SEA_STARTER: readonly string[] = ["sea_hammock", "rattan_chair", "surfboard", "shell_decor", "life_ring", SEA_FLOOR, SEA_WALL];

// ── 11/23 별장 규칙 (11/26 구현): 두 번째로 산 집부터 별장 ──

/**
 * 살 때 이미 다른 집(마을·포구·캠핑장 어느 구역이든)이 있으면 그 집은 별장: 분양·넓히기 값 × 4/3 (10P 올림).
 * 집마다 산 때 표시(villa)를 남기고 이후 바뀌지 않는다 (먼저 산 집이 철거돼도 그대로). 11/26 캠핑장 앞마당 단계 값도 별장이면 × 4/3.
 * 포구 오두막은 마을 값의 1.5배라 별장이면 2배 (SEA_VILLA_RATE = 1.5 × 4/3 — 예전 값과 같다)
 */
export const villaPrice = (base: number, villa: boolean): number => (villa ? Math.ceil((base * 4) / 30) * 10 : base);
/** 마을 집 바로 사기 값 (별장이면 × 4/3) */
export const villagePlotCost = (id: PlotTierId, villa: boolean): number => villaPrice(plotCost(id), villa);
/** 마을 집 넓히기 값 (price = 그 단계 PLOT_TIERS 값) */
export const villageUpgradeCost = (price: number, villa: boolean): number => villaPrice(price, villa);

// ── 11/26 언젠가 캠핑장 집 (zone "camp" — 카라반 12 · 펜션 2 · 촌캉스 2, 터 자리·이름은 protocol campHomes.ts) ──

export type { CampHomeKind, CampYard, CaravanDesign, CaravanGrade };
/** 캠핑장 집 정보 (집 기록 camp). kind는 터(lot)로 정해지고, yard = 앞마당 단계 1~3 */
export type CampInfo = {
  kind: CampHomeKind;
  yard: CampYard;
  /** 11/26 카라반 디자인 (카라반만. 저장된 칸이 없는 옛 카라반은 읽을 때 그 자리 기본 모습 — protocol caravanDesignOf) */
  design?: CaravanDesign;
};
export const CAMP_LOT_COUNT = CAMP_LOTS.length;
export const CAMP_HOME_KINDS: readonly CampHomeKind[] = ["caravan", "pension", "rural"];
export { CAMP_HOME_KIND_NAME, campLotByNo, campLotName, campLotShort };

/**
 * 11/26 운영자 「바닷가와 같게 + 방도 같게」: 캠핑장 집 단계 값 = 포구 오두막과 같은 9,000 · +13,500 · +22,500 (끝까지 45,000).
 * 카라반은 자리로 배수 — 숲 쪽 ×1 · 강가 ×1.25 · 폭포 앞 ×1.5 (10P 올림). 펜션·촌캉스 ×1.
 * 별장이면 단계마다 그 값의 × 4/3 (villaPrice — 분양도 앞마당도. 포구 넓히기처럼)
 */
export const CAMP_STAGE_PRICE: Record<CampYard, number> = { 1: 9_000, 2: 13_500, 3: 22_500 };
/** 카라반 자리 등급 배수 (폭포 앞 · 강가 · 숲 쪽) */
export const CARAVAN_GRADE_RATE: Record<CaravanGrade, number> = { falls: 1.5, river: 1.25, forest: 1 };
/** 그 터의 단계 값 배수 (모르는 터면 0) */
const campRate = (lot: number): number => {
  const l = campLotByNo(lot);
  if (!l) return 0;
  return l.kind === "caravan" ? CARAVAN_GRADE_RATE[l.grade ?? "forest"] : 1;
};
/** 그 터 stage단계의 무주택 값 (1 = 분양, 2·3 = 바로 아래 단계에서 앞마당 올리기. 10P 올림, 모르는 터면 0) */
export const campStagePrice = (lot: number, stage: CampYard): number => Math.ceil((CAMP_STAGE_PRICE[stage] * campRate(lot)) / 10) * 10;
/** 무주택(첫 집) 분양가: 카라반 폭포 앞 13,500 · 강가 11,250 · 숲 쪽 9,000, 펜션·촌캉스 9,000 */
export const CARAVAN_PRICE: Record<CaravanGrade, number> = { falls: 13_500, river: 11_250, forest: 9_000 };
export const CAMP_HOME_PRICE: Record<"pension" | "rural", number> = { pension: 9_000, rural: 9_000 };
/** 카라반 방 크기·가구 수 (앞마당 단계마다) */
export const CARAVAN_ROOM: Record<CampYard, { w: number; h: number; maxItems: number }> = {
  1: { w: 10, h: 6, maxItems: 22 },
  2: { w: 12, h: 7, maxItems: 30 },
  3: { w: 14, h: 8, maxItems: 40 },
};

/** 11/26 펜션·촌캉스 방 크기·가구 수 (앞마당 단계마다 — 카라반처럼 방 하나가 커진다. 포구 오두막·마을 집 터와 같은 10×8 → 14×10 → 18×12. 옛 「넓힌 집」 기록은 3단계 방) */
export const CAMP_HOME_ROOM: Record<CampYard, { w: number; h: number; maxItems: number }> = {
  1: { w: 10, h: 8, maxItems: 30 },
  2: { w: 14, h: 10, maxItems: 50 },
  3: { w: 18, h: 12, maxItems: 80 },
};

/** 그 터의 무주택 분양가 (모르는 터면 0) */
export const campBasePrice = (lot: number): number => campStagePrice(lot, 1);
/** 캠핑장 집 분양가 (별장이면 × 4/3) */
export const campBuyCost = (lot: number, villa: boolean): number => villaPrice(campBasePrice(lot), villa);
/** 앞마당 to단계로 올리는 값 (바로 아래 단계에서. 11/26 별장이면 × 4/3 — 포구 넓히기와 같다) */
export const campYardCost = (lot: number, to: 2 | 3, villa = false): number => villaPrice(campStagePrice(lot, to), villa);

// ── 12/9 이사 (같은 종류 집 안에서 빈 자리로 옮기기 — 집 단계·가구·바닥·벽지·외관은 그대로, 자리만 바뀐다) ──

/** 이전비 = 지금 집값 × 이 비율 (10P 올림) */
export const MOVE_FEE_RATE = 0.5;
/** 이사한 뒤 다시 이사할 수 있을 때까지 */
export const MOVE_COOLDOWN_MS = 7 * 86_400_000;

/**
 * 12/9 집값 = 그 자리에서 지금 단계까지 사는 값 (분양가 + 넓히기·앞마당 누적, 그 집의 다주택자 표시 그대로 — 서버 값표와 같은 함수).
 * 마을·포구는 터 크기 바로 사기 값(자리와 상관없다), 캠핑장은 그 터 분양가 + 앞마당 단계 값(카라반은 자리 등급 배수).
 * 옛 「넓힌 집」(tier wide) 펜션·촌캉스는 houseShape처럼 3단계로 센다
 */
export function houseValue(h: { zone?: HouseZone; lot: number; tier: string; camp?: { yard: number } }, villa: boolean): number {
  const tier = (tierById(h.tier) ?? PLOT_TIERS[0]).id;
  if (h.zone === "sea") return seaPlotCost(tier, villa);
  if (h.zone !== "camp") return villagePlotCost(tier, villa);
  const l = campLotByNo(h.lot);
  if (!l) return 0;
  const yard = Math.max(h.camp?.yard ?? 1, l.kind !== "caravan" && tier !== "small" ? 3 : 1);
  let v = campBuyCost(h.lot, villa);
  for (let s = 2; s <= yard; s++) v += campYardCost(h.lot, s as 2 | 3, villa);
  return v;
}

/** 이사 값: 이전비(지금 집값의 50%) + 더 비싼 자리면 차액 (싼 자리로 가도 돌려주지 않는다) */
export type MoveQuote = { fee: number; diff: number; total: number };
export function moveQuote(h: { zone?: HouseZone; lot: number; tier: string; camp?: { yard: number } }, toLot: number, villa: boolean): MoveQuote {
  const now = houseValue(h, villa);
  const fee = Math.ceil((now * MOVE_FEE_RATE) / 10) * 10;
  const diff = Math.max(0, houseValue({ ...h, lot: toLot }, villa) - now);
  return { fee, diff, total: fee + diff };
}

/** 같은 종류 집인지 (마을↔마을, 포구↔포구, 카라반↔카라반, 펜션↔펜션, 촌캉스↔촌캉스) — 터 번호로 */
export function sameMoveKind(zone: HouseZone, fromLot: number, toLot: number): boolean {
  if (zone !== "camp") return true;
  const a = campLotByNo(fromLot);
  const b = campLotByNo(toLot);
  return !!a && !!b && a.kind === b.kind;
}

/** 11/26 분양 창 종류 (마을 집 · 포구 오두막 · 캠핑장 집 셋) — 「남은 ○○이 없어요」 */
export type SaleKind = "village" | "sea" | CampHomeKind;
export const SALE_KINDS: readonly SaleKind[] = ["village", "sea", "caravan", "pension", "rural"];
/** 그 종류 집터 (채널마다 같은 번호) */
const saleLots = (kind: SaleKind): number[] =>
  kind === "village"
    ? Array.from({ length: WORLD_LOTS }, (_, i) => i + 1).filter(isOpenLot)
    : kind === "sea"
      ? SEA_LOTS.map((l) => l.n)
      : CAMP_LOTS.filter((l) => l.kind === kind).map((l) => l.lot);
/** 집 기록 → 그 집이 차지한 분양 종류 (메인 맵 밖 2단지 번지·모르는 터는 null) */
const saleKindOf = (h: { zone?: HouseZone; lot: number }): SaleKind | null => {
  if (h.zone === "camp") return campLotByNo(h.lot)?.kind ?? null;
  if (h.zone === "sea") return SEA_LOTS.some((l) => l.n === h.lot) ? "sea" : null;
  return isOpenLot(h.lot) && h.lot <= WORLD_LOTS ? "village" : null;
};
/**
 * 11/26 종류마다 터가 다 찬 채널 (분양 창 「지금 N채널에는 남은 ○○이 없어요」 아래 「남은 채널」 — GET /api/housing/channels가 이미 읽은 집 목록으로 센다).
 * 숨긴 집도 터를 차지하니 센다. 2단지 번지·모르는 터는 세지 않는다
 */
export function fullSaleChannels(houses: readonly { zone?: HouseZone; ch: number; lot: number }[]): Record<SaleKind, number[]> {
  const taken = new Map<string, Set<number>>();
  for (const h of houses) {
    const kind = saleKindOf(h);
    if (!kind) continue;
    const k = `${kind}|${h.ch}`;
    let set = taken.get(k);
    if (!set) taken.set(k, (set = new Set()));
    set.add(h.lot);
  }
  const out = Object.fromEntries(SALE_KINDS.map((k) => [k, [] as number[]])) as Record<SaleKind, number[]>;
  for (const [k, set] of taken) {
    const [kind, ch] = k.split("|") as [SaleKind, string];
    if (set.size >= saleLots(kind).length) out[kind].push(Number(ch));
  }
  for (const kind of SALE_KINDS) out[kind].sort((a, b) => a - b);
  return out;
}

/**
 * 11/26 운영자: 캠핑장 집 크기 꾸밈 점수는 쓴 값이 아니라 방 크기로 (마을·포구 터 크기 점수 TIER_SCORE_BONUS처럼).
 * 펜션·촌캉스 방은 마을·포구 터와 같은 크기라 같은 점수 +0 · +30 · +80, 카라반은 방이 작아 +0 · +15 · +30.
 * 별장이어도 같다. 옛 「넓힌 집」(tier wide) 펜션·촌캉스 기록은 houseShape처럼 3단계 방으로 센다
 */
export const CAMP_SIZE_SCORE: Record<"caravan" | "home", Record<CampYard, number>> = {
  caravan: { 1: 0, 2: 15, 3: 30 },
  home: { 1: TIER_SCORE_BONUS.small, 2: TIER_SCORE_BONUS.wide, 3: TIER_SCORE_BONUS.manor },
};
export function campSizeBonus(lot: number, tier: string | null | undefined, yard: number): number {
  const l = campLotByNo(lot);
  if (!l) return 0;
  const y = (yard === 2 || yard === 3 ? yard : 1) as CampYard;
  if (l.kind === "caravan") return CAMP_SIZE_SCORE.caravan[y];
  return CAMP_SIZE_SCORE.home[tier && tier !== "small" && tierById(tier) ? 3 : y];
}
/** 집 크기 꾸밈 점수 (마을·포구 = 터 크기, 캠핑장 = 앞마당 단계의 방 크기). 화면 미리보기는 totalScore(placed, likes, tier, houseSizeBonus(house)) */
export const houseSizeBonus = (h: { zone?: HouseZone; tier: string; lot: number; camp?: { yard: number } }): number =>
  h.zone === "camp" ? campSizeBonus(h.lot, h.tier, h.camp?.yard ?? 1) : tierScoreBonus(h.tier);

/** 방 크기·가구 수 (배치 검증·집 안 그림 공용). id = 방 구조(rooms.ts roomPlan), camp = 캠핑장 집 종류 (기본 가구·전용 바닥·벽 검사) */
export type HouseShape = { id: PlotTierId; name: string; w: number; h: number; maxItems: number; camp?: CampHomeKind };
/**
 * 집 하나의 방 (11/26): 마을·포구는 터 크기 그대로. 캠핑장은 앞마당 단계로 방 하나가 커진다 —
 * 카라반 10×6(22) → 12×7(30) → 14×8(40), 펜션·촌캉스 10×8(30) → 14×10(50) → 18×12(80).
 * 방이 늘기만 하고 칸막이가 없어 단계를 올려도 놓아 둔 가구는 늘 방 안이다. 옛 「넓힌 집」(tier wide) 기록은 3단계 방으로 읽는다
 */
export function houseShape(h: { zone?: HouseZone; tier: string; camp?: { kind: CampHomeKind; yard: number } }): HouseShape {
  const t = tierById(h.tier) ?? PLOT_TIERS[0];
  if (h.zone !== "camp" || !h.camp) return { id: t.id, name: t.name, w: t.w, h: t.h, maxItems: t.maxItems };
  const kind = h.camp.kind;
  if (kind === "caravan") {
    const room = CARAVAN_ROOM[h.camp.yard as CampYard] ?? CARAVAN_ROOM[1];
    return { id: "small", name: CAMP_HOME_KIND_NAME.caravan, ...room, camp: kind };
  }
  const stage = Math.max(h.camp.yard, t.id !== "small" ? 3 : 1) as CampYard;
  const room = CAMP_HOME_ROOM[stage] ?? CAMP_HOME_ROOM[1];
  return { id: "small", name: CAMP_HOME_KIND_NAME[kind], ...room, camp: kind };
}

/** 종류별 기본 가구 id (FurnitureDef.fixture) */
export const CAMP_FIXTURES: Record<CampHomeKind, readonly string[]> = {
  caravan: FURNITURE.filter((f) => f.fixture === "caravan").map((f) => f.id),
  pension: FURNITURE.filter((f) => f.fixture === "pension").map((f) => f.id),
  rural: FURNITURE.filter((f) => f.fixture === "rural").map((f) => f.id),
};
export const isFixtureId = (id: string): boolean => !!furnitureById(id)?.fixture;

/** 종류별 전용 바닥·벽 (집 기본 — 가방에 없고 무료·점수 없음. 주인이 산 바닥·벽지를 입히면 그것으로) */
export const CAMP_FLOOR: Record<CampHomeKind, string> = { caravan: "floor_caravan", pension: "floor_pension", rural: "floor_rural" };
export const CAMP_WALL: Record<CampHomeKind, string> = { caravan: "wall_caravan", pension: "wall_pension", rural: "wall_rural" };
const CAMP_SKIN_NAMES: Record<string, string> = {
  floor_caravan: "카라반 바닥",
  wall_caravan: "카라반 벽",
  floor_pension: "펜션 마루",
  wall_pension: "통나무 벽",
  floor_rural: "노란 장판",
  wall_rural: "한지 벽",
};
const CAMP_FLOOR_SET = new Set(Object.values(CAMP_FLOOR));
const CAMP_WALL_SET = new Set(Object.values(CAMP_WALL));
/** 캠핑장 집 기본 바닥·벽이면 그 종류 (아니면 null) */
export const campSkinKind = (id: string): CampHomeKind | null =>
  (CAMP_HOME_KINDS.find((k) => CAMP_FLOOR[k] === id || CAMP_WALL[k] === id) as CampHomeKind | undefined) ?? null;
/** 무료 스킨 (가방에서 쓰지 않고 점수 없음): 기본 바닥·벽·창문 + 캠핑장 집 기본 바닥·벽 */
export const isFreeSkin = (id: string): boolean => id === DEFAULT_FLOOR || id === DEFAULT_WALL || id === DEFAULT_WINDOW || campSkinKind(id) !== null;

/**
 * 분양 때 놓이는 기본 가구 자리 (u = "f1"…, r 4 = 앞을 봄). 가장 작은 방(카라반 10×6 · 펜션·촌캉스 10×8)에 겹치지 않게,
 * 넓힌 뒤 방 구조(넓은 터 칸막이 x=9, 문 앞 줄 6~7)와 앞마당 단계로 커진 방에서도 그대로 맞는 자리. 주인이 옮기고 돌릴 수 있다
 */
export type StarterSpot = { u: string; i: string; x: number; y: number; r: number };
/**
 * 11/26 카라반 기본 가구 자리 (앞마당 단계마다 — 운영자 시안처럼 침대는 왼쪽 위 구석, 화장실 칸은 오른쪽 위 구석, 식탁·부엌은 그 사이 안쪽 벽).
 * 키 큰 부엌·화장실 칸은 둥근 창(rooms.ts roomPlan 창 자리)을 되도록 가리지 않게, 문(아래 줄 가운데)·가운데 바닥은 비운다 (손님 가구 자리).
 * 단계를 올릴 때 기본 가구를 한 번도 옮기지 않은 집은 다음 단계 자리로 옮겨 준다 (layout.ts caravanFixturesForYard)
 */
export const CARAVAN_STARTER: Record<CampYard, readonly StarterSpot[]> = {
  1: [
    { u: "f1", i: "fx_cv_bed", x: 0, y: 0, r: 4 },
    { u: "f2", i: "fx_cv_kitchen", x: 5, y: 0, r: 4 },
    { u: "f3", i: "fx_cv_dinette", x: 3, y: 0, r: 4 },
    { u: "f4", i: "fx_cv_toilet", x: 8, y: 0, r: 4 },
  ],
  2: [
    { u: "f1", i: "fx_cv_bed", x: 0, y: 0, r: 4 },
    { u: "f2", i: "fx_cv_kitchen", x: 6, y: 0, r: 4 },
    { u: "f3", i: "fx_cv_dinette", x: 4, y: 0, r: 4 },
    { u: "f4", i: "fx_cv_toilet", x: 10, y: 0, r: 4 },
  ],
  3: [
    { u: "f1", i: "fx_cv_bed", x: 0, y: 0, r: 4 },
    { u: "f2", i: "fx_cv_kitchen", x: 8, y: 0, r: 4 },
    { u: "f3", i: "fx_cv_dinette", x: 4, y: 0, r: 4 },
    { u: "f4", i: "fx_cv_toilet", x: 12, y: 0, r: 4 },
  ],
};
/** 11/26 첫 판 카라반 시작 자리 (침대·부엌·식탁이 왼쪽에 몰렸던 것) — 이 자리 그대로인 집도 「안 옮긴 집」으로 본다 */
export const CARAVAN_STARTER_OLD: readonly StarterSpot[] = [
  { u: "f1", i: "fx_cv_bed", x: 0, y: 0, r: 4 },
  { u: "f2", i: "fx_cv_kitchen", x: 3, y: 0, r: 4 },
  { u: "f3", i: "fx_cv_dinette", x: 3, y: 2, r: 4 },
  { u: "f4", i: "fx_cv_toilet", x: 8, y: 0, r: 4 },
];
/**
 * 11/26 펜션·촌캉스 기본 가구 자리 (앞마당 단계마다 — 카라반과 같은 방식: 방이 커지면 안 옮긴 기본 가구는 넓어진 벽·바닥으로 옮겨 준다).
 * 창(위 벽 1/4·3/4 자리)과 문(아래 줄 가운데)은 비운다. 2·3단계 펜션 침대는 오른쪽 위 구석, 촌캉스 이불장은 오른쪽 벽 쪽.
 * 방은 10×8 → 14×10 → 18×12 (3단계는 창 3~4·13~14칸, 문 8~9칸 — 주방·밥상은 가운데, 침대·이불장은 오른쪽 끝)
 */
export const CAMP_HOME_STARTER: Record<"pension" | "rural", Record<CampYard, readonly StarterSpot[]>> = {
  pension: {
    1: [
      { u: "f1", i: "fx_pn_tv", x: 1, y: 0, r: 4 },
      { u: "f2", i: "fx_pn_sofa", x: 1, y: 3, r: 6 },
      { u: "f3", i: "fx_pn_kitchen", x: 5, y: 0, r: 4 },
      { u: "f4", i: "fx_pn_bed", x: 0, y: 5, r: 4 },
    ],
    2: [
      { u: "f1", i: "fx_pn_tv", x: 1, y: 0, r: 4 },
      { u: "f2", i: "fx_pn_sofa", x: 1, y: 3, r: 6 },
      { u: "f3", i: "fx_pn_kitchen", x: 6, y: 0, r: 4 },
      { u: "f4", i: "fx_pn_bed", x: 12, y: 0, r: 4 },
    ],
    3: [
      { u: "f1", i: "fx_pn_tv", x: 1, y: 0, r: 4 },
      { u: "f2", i: "fx_pn_sofa", x: 1, y: 3, r: 6 },
      { u: "f3", i: "fx_pn_kitchen", x: 8, y: 0, r: 4 },
      { u: "f4", i: "fx_pn_bed", x: 16, y: 0, r: 4 },
    ],
  },
  rural: {
    1: [
      { u: "f1", i: "fx_rr_jagae", x: 1, y: 0, r: 4 },
      { u: "f2", i: "fx_rr_ibul", x: 4, y: 0, r: 4 },
      { u: "f3", i: "fx_rr_bapsang", x: 4, y: 3, r: 4 },
    ],
    2: [
      { u: "f1", i: "fx_rr_jagae", x: 1, y: 0, r: 4 },
      { u: "f2", i: "fx_rr_ibul", x: 12, y: 0, r: 4 },
      { u: "f3", i: "fx_rr_bapsang", x: 6, y: 4, r: 4 },
    ],
    3: [
      { u: "f1", i: "fx_rr_jagae", x: 1, y: 0, r: 4 },
      { u: "f2", i: "fx_rr_ibul", x: 16, y: 0, r: 4 },
      { u: "f3", i: "fx_rr_bapsang", x: 8, y: 5, r: 4 },
    ],
  },
};
export const CAMP_STARTER: Record<CampHomeKind, readonly StarterSpot[]> = {
  caravan: CARAVAN_STARTER[1],
  pension: CAMP_HOME_STARTER.pension[1],
  rural: CAMP_HOME_STARTER.rural[1],
};
/** 그 종류·단계 기본 가구 시작 자리 */
export const campStarterFor = (kind: CampHomeKind, yard: CampYard): readonly StarterSpot[] => (kind === "caravan" ? CARAVAN_STARTER : CAMP_HOME_STARTER[kind])[yard];
