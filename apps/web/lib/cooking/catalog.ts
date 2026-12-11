import { gradedPrice, speciesById, SPECIES, type Species } from "../forage/catalog";
import { buildCourses, COURSE_BURNT, COURSE_BURNT_NAME, COURSE_MARKUP, type Course } from "./courseData";

// 12/1 요리 (기획안 ~/Desktop/목요일작업/요리 — 「12/1 운영자 수정」이 위보다 우선). 서버(lib/cooking/service)와 화면이 같은 표를 쓴다 (순수 데이터).
// 확률·판매가·버프 값은 서버만 믿는다. 재료는 채집 가방(lib/forage)의 종 id, 요리·탄 요리는 따로 「요리 칸」(lib/cooking/store)에 들어간다.
// 1차(목요일) 범위 = 기본 40 + 고급 10 + 희귀 5 = 55개와 그 버프. 코스·오늘의 주문·요리사 코디·비밀 레시피는 2차.

// ── 등급 ──

export type CookGrade = "basic" | "adv" | "rare" | "legend";
export const COOK_GRADES: readonly CookGrade[] = ["basic", "adv", "rare", "legend"];
export const COOK_GRADE_LABEL: Record<CookGrade, string> = { basic: "기본", adv: "고급", rare: "희귀", legend: "전설" };
/** 만드는 확률 (칭호 전) — 12/2 운영 결정: 숙련도 없이 등급마다 고정 */
export const COOK_CHANCE: Record<CookGrade, number> = { basic: 0.9, adv: 0.75, rare: 0.55, legend: 0.3 };
/** 요리 경험치 (실패도 같음). 코스 요리는 2차 — COOK_XP_COURSE */
export const COOK_XP: Record<CookGrade, number> = { basic: 1, adv: 2, rare: 4, legend: 8 };
export const COOK_XP_COURSE = 3;
/** 12/2 같은 요리(정체불명 죽은 한 종류로)로 경험치를 받는 하루 횟수 (게임 하루 — KST 새벽 5시에 바뀜, 실패도 한 번 — 그 뒤엔 경험치 0, 요리는 그대로) */
export const COOK_XP_DAILY_PER_RECIPE = 5;
/** 정체불명 죽의 하루 경험치 횟수 열쇠 */
export const MYSTERY_XP_KEY = "mystery";
/** 버프 지속 (분) */
export const COOK_MINUTES: Record<CookGrade, number> = { basic: 30, adv: 30, rare: 45, legend: 60 };
/** 탄 요리 버프(얼굴 그을음) 지속 (분) — 12/1 운영 결정·시안(2a 결과) 10분 */
export const BURNT_MINUTES = 10;
/** 정체불명 죽 버프(체해서 초록) 지속 (분) — 12/1 운영 결정 30분 */
export const MYSTERY_MINUTES = 30;

/** 성공했을 때 대성공(2인분) 확률 (칭호 전 고정) */
export const GREAT_CHANCE = 0.1;
export const GREAT_SERVINGS = 2;

// ── 요리 칸 ──

/** 요리 칸: 채집 가방(500)과 따로. 종류당 20개, 전체 100개 */
export const FOOD_STACK_MAX = 20;
export const FOOD_TOTAL_MAX = 100;
/** 판매가 = 재료 판매가 합 × 1.1 ÷ 성공 확률. 12/4 탄 요리는 그 요리 판매가의 BURNT_SHARE(최소 1P), 탄 코스·정체불명 죽은 고정값 */
export const FOOD_SELL_MARKUP = 1.1;
export const BURNT_PRICE = 1;
/** 12/4 운영자 「실패해도 최소값은 보장」: 탄 요리 = 그 요리 판매가(칭호·버프 전)의 50% */
export const BURNT_SHARE = 0.5;
/** 12/4 탄 코스 (코스 10개가 같은 칸을 쓴다): 가장 싼 코스(84P)의 절반쯤 */
export const COURSE_BURNT_PRICE = 40;
/** 12/4 정체불명 죽 (아무 재료로나 나오니 고정값). 운영자 20P: 가장 싼 재료 둘(4P)로 만들어도 재료가 개당 10P — 중간값 물고기(14P)보다 낮게 */
export const MYSTERY_PRICE = 20;

// ── 요리하는 곳 ──

// 12/10 요트 2차 「선상 그릴」(deck): 요트 갑판 가구 선상 그릴(yf_grill) 앞 — 주인·손님 모두, 정박 중이거나 닻을 내렸을 때 (lib/cooking/spot).
// 모든 레시피를 만들 수 있고, 「선상 요리」(Recipe.deck) 7개는 여기서만
export type CookWhere = "bonfire" | "grill" | "kitchen" | "deck";
export const COOK_WHERES: readonly CookWhere[] = ["bonfire", "grill", "kitchen", "deck"];
export const COOK_WHERE_LABEL: Record<CookWhere, string> = { bonfire: "모닥불", grill: "바베큐 그릴", kitchen: "집 부엌", deck: "선상 그릴" };
/** 선상 요리를 다른 곳에서 만들려 할 때 */
export const DECK_ONLY_MSG = "선상 요리는 요트 갑판의 「선상 그릴」에서만 만들 수 있어요.";

// ── 재료 묶음 (태그) ── 레시피가 「아무 버섯」처럼 묶음으로 받을 수 있다 (1차 55개는 모두 특정 재료라 아직 쓰지 않는다)

export type IngTag =
  | "freshFish"
  | "seaFish"
  | "eel"
  | "mollusk"
  | "clam"
  | "greens"
  | "mushroom"
  | "seaweed"
  | "root"
  | "fruit"
  | "seasoning"
  | "gem"
  | "glowBug"
  | "wingBug"
  | "officeJunk";
export const ING_TAG_LABEL: Record<IngTag, string> = {
  freshFish: "민물고기",
  seaFish: "바다고기",
  eel: "장어·긴 물고기",
  mollusk: "연체·갑각",
  clam: "조개",
  greens: "나물",
  mushroom: "버섯",
  seaweed: "해초",
  root: "뿌리",
  fruit: "열매",
  seasoning: "양념 광물",
  gem: "보석(장식)",
  glowBug: "빛나는 곤충",
  wingBug: "날개 곤충",
  officeJunk: "회사 잡동사니",
};

// 12/10 먼바다: 용궁 산갈치는 긴 물고기, 오징어·한치·대왕오징어·대게는 연체·갑각. 대표님 고래상어·개복치는 요리 재료가 아니다 (어느 묶음에도 넣지 않는다 — 운영자 확정)
const EEL_IDS = ["f_eel", "f_lamprey", "f_moonhair", "os_oarfish"] as const;
const MOLLUSK_IDS = ["f_cuttle", "f_octopus", "d_nakji", "d_mudcrab", "d_fiddler", "os_squid", "os_hanchi", "os_giantsquid", "os_snowcrab"] as const;
/** 요리 재료로 쓰지 않는 물고기 (레시피·재료 묶음에 넣지 않는다) */
export const NOT_FOOD_IDS: readonly string[] = ["os_whaleshark", "os_mola"];
// 12/9 달물결 양식장: 전복은 소라·고둥처럼 조개 묶음 (물고기 칸에 있지만 바다고기 묶음에는 안 넣는다), 다금바리·황금 넙치는 바다고기 (where "farm")
const CLAM_IDS = ["d_clam", "d_razor", "d_turban", "d_whelk", "d_penshell", "d_goldclam", "f_abalone"] as const;
const NOT_FISH: readonly string[] = [...EEL_IDS, ...MOLLUSK_IDS, ...CLAM_IDS];
const isSea = (s: Species) => s.where.includes("sea") || s.where.includes("farm") || s.where.includes("opensea");
const edibleFish = (s: Species) => s.cat === "fish" && !s.junk && !NOT_FISH.includes(s.id) && !NOT_FOOD_IDS.includes(s.id);

/**
 * 태그 → 종 id. 기획안 표의 예시 그대로 (민물고기·바다고기는 「…」라 물고기 표에서 규칙으로: 잡동사니·장어·연체 빼고 바다냐 아니냐).
 * 기획안의 「드렁허리 계열」은 도감에 없는 종이라 뺐다 (장어 묶음은 마감 장어·칠성장어·달빛 은갈치)
 */
export const ING_TAGS: Readonly<Record<IngTag, readonly string[]>> = {
  freshFish: SPECIES.filter((s) => edibleFish(s) && !isSea(s)).map((s) => s.id),
  seaFish: SPECIES.filter((s) => edibleFish(s) && isSea(s)).map((s) => s.id),
  eel: EEL_IDS,
  mollusk: MOLLUSK_IDS,
  clam: CLAM_IDS,
  greens: ["h_shepherd", "h_mugwort", "h_dropwort", "h_fern", "h_gomchwi", "h_wildgarlic", "h_plantain", "h_dandelion"],
  mushroom: ["h_shiitake", "h_oyster", "h_woodear", "h_enoki", "h_songi", "h_neungi", "h_lionmane", "h_reishi"],
  seaweed: ["h_tot", "h_parae", "h_miyeok", "h_laver", "h_agar", "h_hamcho"],
  root: ["h_bellflower", "h_deodeok", "h_kudzu", "h_wasabi", "h_hasuo"],
  fruit: ["h_darae", "h_omija", "h_pinecone", "h_chopi", "h_hovenia"],
  seasoning: ["o_seasalt", "o_coal", "o_flint"],
  gem: ["o_quartz", "o_amethyst", "o_ruby", "o_sapphire", "o_pearl", "o_blackpearl", "o_opal"],
  glowBug: ["b_firefly", "b_wisp", "b_seafirefly"],
  wingBug: SPECIES.filter((s) => s.cat === "bug" && /나비|잠자리|나방/.test(s.name)).map((s) => s.id),
  officeJunk: ["f_shoe", "f_report", "f_badge", "d_cards", "d_mug", "d_usb"],
};
export const tagsOf = (speciesId: string): IngTag[] => (Object.keys(ING_TAGS) as IngTag[]).filter((t) => ING_TAGS[t].includes(speciesId));

// ── 버프 ──

/** 꾸미기 버프 칸 8개 (칸마다 하나, 동시에 최대 COSMETIC_MAX) */
export type CosSlot = "color" | "size" | "aura" | "foot" | "head" | "name" | "walk" | "fun";
export const COS_SLOTS: readonly CosSlot[] = ["color", "size", "aura", "foot", "head", "name", "walk", "fun"];
export const COS_SLOT_LABEL: Record<CosSlot, string> = {
  color: "몸 색",
  size: "몸 크기",
  aura: "둘레 효과",
  foot: "발자국",
  head: "머리 위",
  name: "이름 글자",
  walk: "걸음걸이",
  fun: "재미",
};
export const COSMETIC_MAX = 4;
/** 기능 버프: 서로 다른 종류 최대 2개 (같은 종류는 시간만 처음부터) */
export const FUNCTIONAL_MAX = 2;

/**
 * 기능 버프 종류 (12/1 운영자 수정 값 — 수영·탈것 없음). value 단위:
 *  auto = 자동 낚시 확률에 더하는 %p (0.35 → 0.45), crit = 치명 수치 +, towerSec = 층마다 초 +, 나머지는 비율 (0.1 = 10%).
 *  biteWait·skillCd·snowCd·buyDown은 줄이는 비율
 */
export type FnKind =
  | "auto"
  | "bigFish"
  | "gatherExtra"
  | "biteWait"
  | "rareSpawn"
  | "huntAtk"
  | "huntHp"
  | "huntExp"
  | "skillCd"
  | "potion"
  | "crit"
  | "towerSec"
  | "move"
  | "presence"
  | "snowCd"
  | "sellUp"
  | "buyDown";
export const FN_KINDS: readonly FnKind[] = [
  "auto",
  "bigFish",
  "gatherExtra",
  "biteWait",
  "rareSpawn",
  "huntAtk",
  "huntHp",
  "huntExp",
  "skillCd",
  "potion",
  "crit",
  "towerSec",
  "move",
  "presence",
  "snowCd",
  "sellUp",
  "buyDown",
];
export const FN_VALUE: Record<FnKind, number> = {
  auto: 0.1,
  bigFish: 0.1,
  gatherExtra: 0.15,
  biteWait: 0.15,
  rareSpawn: 0.1,
  huntAtk: 0.1,
  huntHp: 0.1,
  huntExp: 0.1,
  skillCd: 0.1,
  potion: 0.15,
  crit: 5,
  towerSec: 10,
  move: 0.1,
  presence: 0.1,
  snowCd: 0.3,
  sellUp: 0.1,
  buyDown: 0.1,
};
/** 화면에 쓰는 짧은 글 (게임 용어 그대로) */
export const FN_TEXT: Record<FnKind, string> = {
  auto: "자동 낚시·채집 획득 확률 +10%p",
  bigFish: "직접 낚시 대물 확률 +10%",
  gatherExtra: "채집 1개 더 획득 확률 +15%p",
  biteWait: "입질 대기 시간 −15%",
  rareSpawn: "희귀 획득 확률 +10%",
  huntAtk: "사냥 공격력 +10%",
  huntHp: "사냥 최대 HP +10%",
  huntExp: "사냥 경험치 +10%",
  skillCd: "스킬 쿨타임 −10%",
  potion: "물약 회복량 +15%",
  crit: "치명타 +5%",
  towerSec: "야근 빌딩 층 제한 시간 +10초",
  move: "이동 속도 +10%",
  presence: "머무르기 포인트 +10%",
  snowCd: "눈싸움 던지기 쿨타임 −30%",
  sellUp: "상점 판매가 +10%",
  buyDown: "상점 구매가 −10%",
};
/** 전설 요리 전용 기능 버프 */
export const LEGEND_ONLY_FN: readonly FnKind[] = ["sellUp", "buyDown"];

export type CosBuff = { id: string; name: string; slot: CosSlot };
/** v = 그 버프의 값 (없으면 FN_VALUE — 12/3 2차 희귀 사냥 요리 사다리 「사냥 공격력 +15%」처럼 같은 종류의 높은 단계) */
export type FnBuff = { id: string; name: string; fn: FnKind; v?: number };
export type BuffDef = CosBuff | FnBuff;
export const isFnBuff = (b: BuffDef): b is FnBuff => "fn" in b;

/** 탄 요리를 먹으면 붙는 얼굴 그을음 (몸 색 칸 — 칸이 정해지지 않아 얼굴 색으로 둔다) */
export const SOOT_BUFF = "color.soot";

/** 꾸미기 버프 사전 (기획안 3장 — 칸 이름.버프 이름). 1차는 55개 요리에 쓰이는 것만 붙지만 사전은 전부 둔다 */
const COS_ROWS: readonly (readonly [CosSlot, string, string])[] = [
  // 몸 색 (14 + 그을음)
  ["color", "rainbow", "무지개빛"],
  ["color", "goldEdge", "금빛 테두리"],
  ["color", "silver", "은빛"],
  ["color", "ghost", "반투명 유령"],
  ["color", "neon", "네온 형광"],
  ["color", "mono", "흑백 사진"],
  ["color", "sepia", "세피아 옛 사진"],
  ["color", "spicy", "매워서 빨개짐"],
  ["color", "cold", "추워서 새파래짐"],
  ["color", "sick", "체해서 초록"],
  ["color", "glow", "밤에 야광"],
  ["color", "sunset", "노을빛"],
  ["color", "cherry", "벚꽃 분홍"],
  ["color", "sea", "바다 물빛 일렁임"],
  ["color", "soot", "얼굴 그을음"],
  // 몸 크기 (6) — 커짐은 바베큐(protocol bbq grow)와 같은 칸
  ["size", "big", "커짐"],
  ["size", "chubby", "작고 통통"],
  ["size", "tall", "길쭉"],
  ["size", "flat", "납작"],
  ["size", "bighead", "대두"],
  ["size", "tiny", "꼬마"],
  // 둘레 효과 (18)
  ["aura", "firefly", "반딧불"],
  ["aura", "steam", "김 모락"],
  ["aura", "heart", "하트"],
  ["aura", "note", "음표"],
  ["aura", "star", "별 반짝"],
  ["aura", "snow", "눈송이"],
  ["aura", "petal", "꽃잎"],
  ["aura", "bubble", "비눗방울"],
  ["aura", "rain", "머리 위 먹구름 비"],
  ["aura", "zap", "작은 번개"],
  ["aura", "fish", "물고기 맴돌기"],
  ["aura", "butterfly", "나비 두 마리"],
  ["aura", "wisp", "도깨비불"],
  ["aura", "coin", "금화 떨어짐"],
  ["aura", "leaf", "낙엽"],
  ["aura", "paper", "서류 날림"],
  ["aura", "ring", "무지개 고리"],
  ["aura", "foam", "거품 방울"],
  // 12/10 먼바다 레시피 (황금 청새치 선장 정식)
  ["aura", "gull", "갈매기 맴돌기"],
  // 발자국 (12)
  ["foot", "ink", "먹물 발자국"],
  ["foot", "flower", "꽃 발자국"],
  ["foot", "star", "별 발자국"],
  ["foot", "snow", "눈 발자국"],
  ["foot", "puddle", "물웅덩이 발자국"],
  ["foot", "fire", "불꽃 발자국"],
  ["foot", "gold", "금가루 발자국"],
  ["foot", "heart", "하트 발자국"],
  ["foot", "shell", "조개껍데기 발자국"],
  ["foot", "cat", "고양이 발바닥"],
  ["foot", "maple", "단풍잎 발자국"],
  ["foot", "note", "음표 발자국"],
  // 머리 위 (10)
  ["head", "full", "「배불러」"],
  ["head", "yum", "「냠」"],
  ["head", "zzz", "Zzz"],
  ["head", "bulb", "전구"],
  ["head", "question", "물음표"],
  ["head", "offwork", "「퇴근!」 네온"],
  ["head", "crown", "빛나는 작은 왕관"],
  ["head", "chef", "요리사 모자 김"],
  ["head", "sweat", "땀방울"],
  ["head", "hearteye", "반짝 하트 눈"],
  // 이름 글자 (6)
  ["name", "rainbow", "무지개 이름"],
  ["name", "gold", "금빛 이름"],
  ["name", "fire", "불타는 이름"],
  ["name", "ice", "얼음 이름"],
  ["name", "wave", "물결 이름"],
  ["name", "stardust", "별가루 이름"],
  // 걸음걸이 (6)
  ["walk", "bouncy", "통통 튀며 걷기"],
  ["walk", "skate", "미끄러지듯 걷기"],
  ["walk", "sneak", "살금살금 걷기"],
  ["walk", "waddle", "뒤뚱 걷기"],
  ["walk", "float", "둥실 떠서 걷기"],
  ["walk", "hop", "깡충 걷기"],
  // 12/10 먼바다 레시피 (대게 찜)
  ["walk", "crab", "게걸음"],
  // 재미 (8)
  ["fun", "jump", "점프 높이 1.5배"],
  ["fun", "noShadow", "그림자 사라짐"],
  ["fun", "ppyong", "걸을 때 「뿅」"],
  ["fun", "bigSnowball", "눈덩이 2배 크기"],
  ["fun", "sitSteam", "앉으면 김이 남"],
  ["fun", "bubbleHeart", "말풍선 하트 테"],
  ["fun", "bubbleIce", "말풍선 얼음 테"],
  ["fun", "bubbleFire", "말풍선 불꽃 테"],
];

/**
 * 12/3 2차 희귀 사냥 요리 사다리 (운영자 승인 방향 — 기본 공격·HP 버프는 그대로, 희귀 요리에 한 단계 높은 값).
 * 같은 종류(fn)라 기본 단계와 함께 걸리지 않는다 (rules applyEat — 같은 종류는 새 것으로 바꾼다)
 */
export const FN_TIER2: readonly FnBuff[] = [
  { id: "fn.huntAtk2", name: "사냥 공격력 +15%", fn: "huntAtk", v: 0.15 },
  { id: "fn.huntExp2", name: "사냥 경험치 +15%", fn: "huntExp", v: 0.15 },
];

export const BUFFS: readonly BuffDef[] = [
  ...COS_ROWS.map(([slot, key, name]): CosBuff => ({ id: `${slot}.${key}`, name, slot })),
  ...FN_KINDS.map((fn): FnBuff => ({ id: `fn.${fn}`, name: FN_TEXT[fn], fn })),
  ...FN_TIER2,
];
const BUFF_BY_ID = new Map(BUFFS.map((b) => [b.id, b]));
export const buffById = (id: string): BuffDef | undefined => BUFF_BY_ID.get(id);
export const fnBuffId = (fn: FnKind) => `fn.${fn}`;
/** 기능 버프 하나의 값 (단계가 있으면 그 값) */
export const fnValueOf = (b: FnBuff): number => b.v ?? FN_VALUE[b.fn];
/** 그 종류가 가질 수 있는 값들 (사냥 판 티켓 검사 — lib/rpg/foodRun okRunFood) */
export const fnValuesOf = (fn: FnKind): number[] => [...new Set(BUFFS.filter((b): b is FnBuff => isFnBuff(b) && b.fn === fn).map(fnValueOf))];

// ── 레시피 ──

/** 재료 한 칸: 종 id 또는 묶음 */
export type Ingredient = string | { tag: IngTag };
export type Recipe = {
  id: string;
  name: string;
  grade: CookGrade;
  ing: readonly Ingredient[];
  /**
   * 12/1 운영 결정: 재료 칸마다 넣는 수 (ing와 같은 차례). 기본 = 주재료 ×3 + 양념 ×1, 고급 = ×3·×2·×1, 희귀 = 희귀 재료 ×1 + ×3 + ×2.
   * 드문 재료(★3 이상)는 ×1~2로 낮춘다 (REC_QTY). 묶음 재료도 같은 수만큼 (묶음 안 아무거나)
   */
  qty: readonly number[];
  buffs: readonly string[];
  /** 처음부터 레시피 북에 보이는 레시피 — 12/1 운영 결정: 기본 40개 전부 (고급·희귀는 실루엣 + 재료 하나 힌트) */
  open?: true;
  /**
   * 12/3 2차 비밀 레시피 (기획안 「힌트 없음 — 찾으면 서버 최초 알림」): 찾기 전엔 레시피 북에 실루엣·힌트도 없다 (view bookEntries),
   * 서버에서 처음 만든 사람은 마을 소식으로 알린다 (service cook)
   */
  secret?: true;
  /** 12/3 「숯 장인 정식」: 먹은 탄 요리가 이만큼 있어야 맞는 레시피로 본다 (모자라면 정체불명 죽) */
  needBurnt?: number;
  /** 12/10 「선상 요리」: 요트 갑판 「선상 그릴」(CookWhere deck)에서만 만든다 (다른 곳이면 재료를 쓰지 않고 거절 — service cook) */
  deck?: true;
};

/** buff = 버프 하나 또는 여럿 (12/3 2차 — 같은 꾸미기 칸은 겹치지 않게, 기능은 2개까지) */
type Row = readonly [id: string, name: string, ing: readonly Ingredient[], buff: string | readonly string[]];
/** 등급마다 재료 칸 수 기본값 (재료 칸 차례대로) */
export const GRADE_QTY: Record<CookGrade, readonly number[]> = { basic: [3, 1], adv: [3, 2, 1], rare: [1, 3, 2], legend: [1, 2, 2] };
/** 드문 재료(★3 이상)가 ×3·×2 자리에 오는 레시피만 따로 (갑오징어·눈꽃 나비·고추냉이·영지) */
const REC_QTY: Readonly<Record<string, readonly number[]>> = {
  r_inkrice: [1, 2, 1],
  r_smeltfry: [3, 1, 1],
  r_redbreamsashimi: [1, 1, 2],
  r_wispskewer: [1, 3, 1],
  // 12/3 2차: 드문 재료(★3 이상)가 ×2·×3 자리에 오는 것 · 전설은 모두 ★4~5라 ×1 (흔한 재료만 ×2)
  r_octopus: [1, 2, 1],
  r_flintzap: [3, 1, 1],
  r_cardgimbap: [3, 1, 1],
  r_blackbreamsoup: [1, 3, 1],
  r_mandarinstew: [1, 3, 1],
  r_crystalice: [2, 1, 2],
  r_elixirstew: [1, 1, 1],
  r_dragonnoodle: [1, 1, 2],
  r_moonhairset: [1, 1, 1],
  r_yeouijutteok: [1, 1, 2],
  r_mermaidjelly: [1, 2, 1],
  r_kingcourse: [1, 1, 1],
  r_charcoalset: [3, 2, 1],
  r_overtime: [1, 1, 1],
  r_whalegukbap: [1, 2, 2],
  r_foxtteok: [1, 3, 2],
  // 12/9 양식장 요리: 전복(★3)·고추냉이·돌김(★3)이 ×2·×3 자리에 오는 것 · 전설은 모두 ×1
  r_abaloneporridge: [1, 2, 1],
  r_dageumbarisashimi: [1, 1, 2],
  r_yellowtailssam: [1, 1, 2],
  r_goldflounderset: [1, 1, 1],
  // 12/10 먼바다: 한치(★3)·고추냉이(★3)가 ×2·×3 자리에 오는 것 · 전설은 모두 ×1
  r_hanchimulhoe: [1, 2, 1],
  r_bluefinsushi: [1, 3, 1],
  r_goldmarlinset: [1, 1, 1],
  r_giantsquidink: [1, 1, 1],
  r_oarfishset: [1, 1, 1],
};
const rows = (grade: CookGrade, list: readonly Row[], openFirst = 0, extra: Partial<Recipe> = {}): Recipe[] =>
  list.map(([id, name, ing, buff], i) => ({
    id,
    name,
    grade,
    ing,
    qty: REC_QTY[id] ?? GRADE_QTY[grade].slice(0, ing.length),
    buffs: typeof buff === "string" ? [buff] : [...buff],
    ...(i < openFirst ? { open: true as const } : {}),
    ...extra,
  }));

// 기본 40 (재료 2, 100%). 12/1 운영 결정: 전부 처음부터 공개 (앞의 10개만 공개하던 것)
const BASIC: readonly Row[] = [
  ["r_chubfry", "피라미 튀김", ["f_chub", "o_seasalt"], "fn.move"],
  ["r_crucianstew", "월요병 붕어찜", ["f_crucian", "h_dropwort"], "head.zzz"],
  ["r_minnowbraise", "칼퇴 송사리 조림", ["f_minnow", "o_seasalt"], "head.offwork"],
  ["r_mackgrill", "고등어 숯불구이", ["f_mackerel", "o_coal"], "aura.steam"],
  ["r_horsemacksalt", "전갱이 소금구이", ["f_horsemack", "o_seasalt"], "fn.biteWait"],
  ["r_halfbeakparae", "학꽁치 파래무침", ["f_halfbeak", "h_parae"], "color.silver"],
  ["r_mangdungstew", "망둥어 매운탕", ["f_mangdung", "h_chopi"], "color.spicy"],
  // 12/1 수정: 수영 버프 대신 스킬 쿨타임
  ["r_willowsoup", "버들치 맑은탕", ["f_willow", "h_dropwort"], "fn.skillCd"],
  ["r_loachsoup", "미꾸라지 추어탕", ["f_loach", "h_shepherd"], "walk.skate"],
  ["r_ssukcake", "쑥떡", ["h_mugwort", "o_seasalt"], "aura.petal"],
  ["r_naengisoup", "냉이 파래국", ["h_shepherd", "h_parae"], "fn.presence"],
  ["r_dandeliontea", "민들레 꿀차", ["h_dandelion", "b_bee"], "aura.butterfly"],
  ["r_plantainsalad", "질경이 무침", ["h_plantain", "o_seasalt"], "walk.waddle"],
  ["r_shiitakegrill", "표고 숯불구이", ["h_shiitake", "o_coal"], "size.chubby"],
  ["r_oysterfire", "느타리 불볶음", ["h_oyster", "o_flint"], "foot.fire"],
  ["r_woodearsalad", "목이버섯 무침", ["h_woodear", "h_parae"], "color.mono"],
  ["r_enokiskewer", "팽이 꼬치", ["h_enoki", "d_tentpeg"], "aura.bubble"],
  ["r_totrice", "톳 바지락밥", ["h_tot", "d_clam"], "foot.shell"],
  ["r_paraepancake", "파래전", ["h_parae", "d_clam"], "aura.fish"],
  ["r_hamchoball", "함초 주먹밥", ["h_hamcho", "f_chambung"], "fn.auto"],
  ["r_clamnoodle", "바지락 칼국수", ["d_clam", "h_dropwort"], "fn.gatherExtra"],
  ["r_whelksalad", "고둥 무침", ["d_whelk", "h_parae"], "foot.puddle"],
  ["r_crabfry", "칠게 튀김", ["d_mudcrab", "o_seasalt"], "walk.bouncy"],
  ["r_hopperfry", "메뚜기 볶음", ["b_hopper", "o_seasalt"], "fun.jump"],
  // 12/1 운영 결정: 「꿀벌 꿀물」(민들레 꿀차와 재료가 같았다) → 「꿀벌 꿀떡」 꿀벌 + 쑥
  ["r_honeytteok", "꿀벌 꿀떡", ["b_bee", "h_mugwort"], "aura.heart"],
  ["r_fireflyball", "반딧불 주먹밥", ["b_firefly", "f_chambung"], "aura.firefly"],
  ["r_cricketcracker", "귀뚜라미 전병", ["b_cricket", "h_mugwort"], "aura.note"],
  // 12/1 수정: 매미 꼬치 → 매미 소리 빙수 (매미 + 우뭇가사리)
  ["r_cicadabingsu", "매미 소리 빙수", ["b_cicada", "h_agar"], "fun.ppyong"],
  ["r_mothtea", "야근 나방 이끼차", ["b_moth", "h_moss"], "head.bulb"],
  ["r_pebblecandy", "조약돌 사탕", ["o_pebble", "b_bee"], "color.neon"],
  ["r_skipcookie", "물수제비 쿠키", ["o_skipstone", "h_mugwort"], "size.flat"],
  ["r_chadolgrill", "차돌 숯불구이", ["o_chadol", "o_coal"], "fn.huntAtk"],
  ["r_mongdolbread", "몽돌 빵", ["o_mongdol", "h_oyster"], "fn.huntHp"],
  ["r_copperrice", "구리 냄비밥", ["o_copper", "f_chambung"], "color.sepia"],
  ["r_cointteok", "옛날 동전 떡", ["d_coin", "h_mugwort"], "aura.coin"],
  ["r_marblejelly", "유리구슬 젤리", ["d_marble", "h_parae"], "aura.ring"],
  ["r_clipnoodle", "녹슨 클립 국수", ["d_clip", "h_dropwort"], "aura.paper"],
  ["r_mugramen", "머그컵 라면", ["d_mug", "h_woodear"], "head.full"],
  ["r_socksoup", "양말 수프", ["d_sock", "h_plantain"], "color.sick"],
  ["r_shoestew", "출근 구두찜", ["f_shoe", "f_crucian"], "walk.sneak"],
];

// 고급 1차 10개 (재료 3, 80%)
const ADV: readonly Row[] = [
  ["r_bollakgrill", "도라지 볼락구이", ["f_bollak", "h_bellflower", "o_seasalt"], "fn.crit"],
  ["r_deodeokgrill", "더덕 꿀구이", ["h_deodeok", "b_bee", "o_coal"], "fn.huntExp"],
  ["r_omijapunch", "오미자 화채", ["h_omija", "h_darae", "b_bee"], "color.cherry"],
  ["r_pineporridge", "잣 버섯죽", ["h_pinecone", "h_shiitake", "f_chambung"], "walk.float"],
  ["r_kudzujuice", "칡즙", ["h_kudzu", "h_moss", "b_bee"], "fn.potion"],
  ["r_miyeoksoup", "미역 우럭국", ["h_miyeok", "f_rockfish", "o_seasalt"], "color.sea"],
  ["r_inkrice", "갑오징어 먹물밥", ["f_cuttle", "h_tot", "o_seasalt"], "foot.ink"],
  ["r_flounderbowl", "광어 회덮밥", ["f_flounder", "h_dropwort", "f_chambung"], "fn.bigFish"],
  ["r_smeltfry", "빙어 튀김", ["f_smelt", "b_snowwing", "o_seasalt"], "aura.snow"],
  ["r_lunchbibim", "점심시간 떡붕어 비빔밥", ["f_lunchcarp", "h_fern", "h_shepherd"], "head.yum"],
];

// 희귀 1차 5개 (재료 3, 50%, 희귀 재료 1개 이상)
const RARE: readonly Row[] = [
  ["r_songigrill", "송이 소금구이", ["h_songi", "o_seasalt", "o_coal"], "name.gold"],
  ["r_rainbowgrill", "무지개송어 구이", ["f_rainbow", "o_coal", "h_mugwort"], "aura.ring"],
  ["r_redbreamsashimi", "고추냉이 참돔회", ["f_redbream", "h_wasabi", "o_seasalt"], "color.rainbow"],
  ["r_penshellgrill", "키조개 관자구이", ["d_penshell", "o_coal", "h_dropwort"], "aura.coin"],
  ["r_wispskewer", "도깨비불 꼬치", ["b_wisp", "o_coal", "h_reishi"], "aura.wisp"],
];

// ── 12/3 2차 레시피 45개 (고급 20 · 희귀 15 · 전설 6 · 비밀 4) ── 기획안 4장 + 「12/1 운영자 수정」.
// 도감에 없는 재료는 가장 가까운 실제 종으로 (북어 → 누치, 콩나물 → 미나리, 무 → 칡뿌리). 기획안 「발소리 쿵」처럼 사전에 없는 버프는 뺐다.

// 고급 2차 20개 (재료 3, 75%)
const ADV2: readonly Row[] = [
  // 12/1 수정: 탈것 버프 대신 희귀 출현
  ["r_gomchwissam", "곰취 우럭쌈", ["h_gomchwi", "f_rockfish", "o_seasalt"], "fn.rareSpawn"],
  ["r_garliceel", "산마늘 장어구이", ["h_wildgarlic", "f_eel", "o_coal"], "name.fire"],
  ["r_fernsoup", "고사리 육개장", ["h_fern", "f_catfish", "h_chopi"], ["head.sweat", "fun.sitSteam"]],
  ["r_agarjelly", "우뭇가사리 묵", ["h_agar", "h_hamcho", "o_seasalt"], "name.ice"],
  ["r_octopus", "문어 숙회", ["f_octopus", "h_parae", "h_chopi"], "size.bighead"],
  ["r_razorgrill", "맛조개 구이", ["d_razor", "o_coal", "h_dropwort"], "foot.star"],
  ["r_turbanskewer", "소라 꼬치", ["d_turban", "o_flint", "h_wildgarlic"], "aura.foam"],
  ["r_fiddlerjang", "농게 장", ["d_fiddler", "h_chopi", "o_seasalt"], "walk.hop"],
  ["r_mulletsalt", "숭어 소금구이", ["f_mullet", "o_seasalt", "o_coal"], ["fn.snowCd", "fun.bigSnowball"]],
  ["r_sweetfishfry", "은어 튀김", ["f_sweetfish", "h_mugwort", "o_seasalt"], "name.wave"],
  ["r_kkeokjistew", "꺽지 매운탕", ["f_kkeokji", "h_chopi", "h_dropwort"], "color.cold"],
  ["r_swirisoup", "쉬리 맑은국", ["f_swiri", "h_rockmaple", "h_dropwort"], "foot.flower"],
  ["r_catfishstew", "야근 메기찜", ["f_catfish", "h_glowcap", "o_coal"], "fn.towerSec"],
  // 기획안 「북어 대신 누치 · 콩나물 대신 미나리」
  ["r_hangover", "회식 헛개 해장국", ["h_hovenia", "f_nuchi", "h_dropwort"], ["fn.move", "color.sick"]],
  // 12/1 수정: 노린재 쌈 → 물 먹은 보고서 죽
  ["r_reportporridge", "물 먹은 보고서 죽", ["f_report", "h_parae", "o_seasalt"], "aura.rain"],
  ["r_flowerpancake", "호랑나비 화전", ["b_swallowtail", "h_mugwort", "b_bee"], ["aura.butterfly", "fun.bubbleHeart"]],
  // 12/1 수정: 사슴벌레 숯불구이 → 부싯돌 번개 꼬치
  ["r_flintzap", "부싯돌 번개 꼬치", ["o_flint", "f_lamprey", "o_coal"], "aura.zap"],
  ["r_cardgimbap", "명함 김밥", ["d_cards", "h_laver", "f_chambung"], "aura.paper"],
  ["r_usbtteok", "USB 떡볶이", ["d_usb", "h_mugwort", "h_chopi"], "color.neon"],
  ["r_cassettecookie", "카세트 쿠키", ["d_cassette", "h_mugwort", "b_bee"], "foot.note"],
];

// 희귀 2차 15개 (재료 3, 55%, 희귀 재료 1개 이상). 12/3 희귀 사냥 요리 사다리: 노루궁뎅이 = 경험치 +15%, 공룡 화석 = 공격력 +15%, 마감 장어 = 야근 빌딩 +10초
const RARE2: readonly Row[] = [
  ["r_neungistew", "능이 백숙", ["h_neungi", "f_carp", "h_wildgarlic"], ["fn.huntHp", "aura.steam"]],
  ["r_lionmanestew", "노루궁뎅이 스튜", ["h_lionmane", "f_willow", "h_deodeok"], ["fn.huntExp2", "aura.star"]],
  ["r_reishitea", "영지 차", ["h_reishi", "h_omija", "b_bee"], "fn.presence"],
  ["r_blackbreamsoup", "감성돔 지리", ["f_blackbream", "h_dropwort", "h_laver"], ["color.silver", "aura.fish"]],
  ["r_mandarinstew", "쏘가리 매운탕", ["f_mandarin", "h_chopi", "h_wasabi"], ["name.fire", "fun.bubbleFire"]],
  ["r_eelbowl", "마감 장어 덮밥", ["f_eel", "h_wildgarlic", "f_chambung"], ["head.offwork", "fn.towerSec"]],
  ["r_seacuccold", "해삼 냉채", ["d_seacuc", "h_agar", "h_chopi"], "color.ghost"],
  // 기획안 「무 대신 칡뿌리」
  ["r_nakjisoup", "낙지 연포탕", ["d_nakji", "h_kudzu", "h_dropwort"], "walk.skate"],
  ["r_pearlrisotto", "진주 크림 리조또", ["o_pearl", "h_shiitake", "d_clam"], ["color.silver", "name.stardust"]],
  ["r_amethystjelly", "자수정 젤리", ["o_amethyst", "h_agar", "b_bee"], "color.glow"],
  ["r_crystalice", "수정 얼음과자", ["o_quartz", "b_snowwing", "b_bee"], ["name.ice", "foot.snow", "fun.bubbleIce"]],
  ["r_diamondcandy", "사직서 다이아 사탕", ["o_diamond", "b_bee", "o_seasalt"], "head.crown"],
  ["r_opalcake", "성과급 오팔 케이크", ["o_opal", "h_darae", "b_bee"], "color.goldEdge"],
  ["r_goldbeetleset", "월급날 풍뎅이 화과자", ["b_gold", "f_chambung", "h_fern"], "foot.gold"],
  ["r_fossilsoup", "공룡 화석 수프", ["d_fossil", "h_kudzu", "o_coal"], ["size.big", "fn.huntAtk2"]],
];

// 전설 6개 (30%, 60분). 12/1 수정: 잉어왕 코스 + 상점 판매가, 불로초 백숙 + 상점 구매가
const LEGEND: readonly Row[] = [
  ["r_elixirstew", "불로초 백숙", ["h_elixir", "f_dragon", "h_hasuo"], ["color.rainbow", "name.gold", "fn.buyDown"]],
  ["r_dragonnoodle", "용궁 미역 잔치국수", ["h_dragonkelp", "d_goldclam", "o_pearl"], ["color.sea", "aura.foam"]],
  // 기획안 「은빛 + 별 발자국 + 밤 야광」 — 은빛·야광이 같은 몸 색 칸이라 야광만
  ["r_moonhairset", "달빛 은갈치 정식", ["f_moonhair", "o_moonstone", "h_songi"], ["color.glow", "foot.star"]],
  ["r_yeouijutteok", "이무기 여의주 경단", ["o_yeouiju", "f_imugi", "b_bee"], ["walk.float", "aura.ring", "name.rainbow"]],
  ["r_mermaidjelly", "인어의 눈물 젤리", ["o_mermaid", "h_agar", "b_seafirefly"], ["color.ghost", "aura.foam"]],
  // 기획안 「「퇴근!」 네온 + 금화 + 금빛 테」 + 12/1 상점 판매가 +10%
  ["r_kingcourse", "정시퇴근 잉어왕 코스", ["f_king", "h_ginseng", "d_goldkey"], ["head.offwork", "aura.coin", "color.goldEdge", "fn.sellUp"]],
];

// 비밀 4개 (힌트 없음 — 찾으면 서버 최초 알림). 숯 장인·야근 특식은 고급, 고래·여우는 ★5 재료 하나라 희귀 확률
const SECRET_ADV: readonly Row[] = [
  // 「탄 요리를 3번 먹고 만드는」: 먹은 탄 요리 3개 이상일 때만 (needBurnt)
  ["r_charcoalset", "숯 장인 정식", ["o_coal", "o_flint", "d_coppel"], ["head.chef", "foot.fire", "color.mono"]],
  // 회사 잡동사니 3종
  ["r_overtime", "야근 특식", ["f_badge", "d_cards", "d_mug"], ["head.bulb", "aura.paper", "fn.towerSec"]],
];
const SECRET_RARE: readonly Row[] = [
  ["r_whalegukbap", "고래 국밥", ["f_whalescale", "h_miyeok", "h_dropwort"], ["color.sea", "aura.fish", "walk.float"]],
  ["r_foxtteok", "여우 꼬리 떡", ["b_gumiho", "h_mugwort", "b_bee"], ["fun.noShadow", "aura.wisp", "walk.sneak"]],
];
// ── 12/9 달물결 양식장 요리 8개 (운영자 「양식장 새 생선들도 요리랑 섞어야」) ── 양식장 표의 물고기(전복·다금바리·황금 넙치 + 바닷가 어종)로.
// 규칙은 그대로 (등급별 재료 수·성공 확률·판매가 식·버프 사전). 기본은 처음부터 공개, 고급·희귀·전설은 레시피 북 힌트.
const FARM_BASIC: readonly Row[] = [
  // 졸복 = 작은 복어 → 「꼬마」 (사전에 있던 버프 — 처음 쓰임)
  ["r_pufferbroth", "졸복 지리", ["f_puffer", "h_dropwort"], "size.tiny"],
  // 노래미는 혼자 흥얼거린다 (도감 글) → 음표
  ["r_greenlingbraise", "노래미 조림", ["f_greenling", "h_chopi"], "aura.note"],
];
const FARM_ADV: readonly Row[] = [
  // 양식장 단골 둘 → 자동 낚시 확률 (양식장은 자동 낚시만)
  ["r_farmsashimi", "광어 우럭 모둠회", ["f_flounder", "f_rockfish", "h_wasabi"], "fn.auto"],
  ["r_abaloneporridge", "전복죽", ["f_abalone", "f_chambung", "h_pinecone"], "fn.potion"],
];
const FARM_RARE: readonly Row[] = [
  ["r_abalonegrill", "전복 숯불구이", ["f_abalone", "o_coal", "h_wildgarlic"], ["fn.huntHp", "foot.shell"]],
  // 법인카드 생선 → 금화 + 희귀 획득
  ["r_dageumbarisashimi", "다금바리 회", ["f_dageumbari", "h_wasabi", "h_dropwort"], ["fn.rareSpawn", "aura.coin"]],
  // 대방어는 크고 길다 → 대물 + 길쭉 (사전에 있던 버프 — 처음 쓰임)
  ["r_yellowtailssam", "대방어 김쌈", ["f_yellowtail", "h_laver", "o_seasalt"], ["fn.bigFish", "size.tall"]],
];
const FARM_LEGEND: readonly Row[] = [
  // 납작 엎드린 금빛 넙치 → 금빛 테두리 · 납작 · 금가루 발자국 + 상점 판매가 (전설 전용)
  ["r_goldflounderset", "황금 넙치 금빛 정식", ["f_goldflounder", "f_dageumbari", "f_abalone"], ["color.goldEdge", "size.flat", "foot.gold", "fn.sellUp"]],
];
/** 12/9 양식장 요리 id (차례 = 카탈로그 차례) */
export const FARM_RECIPE_IDS: readonly string[] = [...FARM_BASIC, ...FARM_ADV, ...FARM_RARE, ...FARM_LEGEND].map(([id]) => id);

// ── 12/10 요트 2차 먼바다 레시피 20개 (기본 5 · 고급 7 · 희귀 5 · 전설 3) ── 시안 ~/Desktop/목요일작업/요트시안/먼바다물고기 레시피 카드.
// 규칙은 그대로 (등급별 재료 수·성공 확률·판매가 식). 기본은 처음부터 공개, 나머지는 레시피 북 힌트(얻는 곳 「먼바다 낚시」).
// 「선상 요리」 7개(OPEN_DECK)는 요트 갑판 「선상 그릴」에서만. 대표님 고래상어·개복치는 재료로 쓰지 않는다.
// 버프는 사전에서 — 시안에서 이미 여러 번 쓰인 것 넷은 아직 안 쓰인 것으로 바꿨다 (쥐치포 → 고양이 발바닥 · 한치 물회 → 물음표 · 참다랑어 초밥 → 반짝 하트 눈 · 황새치 꼬치 → 노을빛).
// 새 꾸미기 버프 둘: 「갈매기 맴돌기」(aura.gull) · 「게걸음」(walk.crab) — 그림 game/sprites/cookFx*
const OPEN_BASIC: readonly Row[] = [
  // 가을 생선 굽는 냄새
  ["r_saurysalt", "꽁치 소금구이", ["os_saury", "o_seasalt"], "fn.biteWait"],
  // 멸치 떼처럼 물고기가 맴돈다
  ["r_anchovyball", "회식 멸치 주먹밥", ["os_anchovy", "f_chambung"], "aura.fish"],
  // 날치처럼 높이 뛴다
  ["r_flyingroe", "날치알 김밥", ["os_flyingfish", "h_laver"], "fun.jump"],
  // 오징어 집어등 — 밤에 야광 (선상)
  ["r_squidbutter", "밤샘 오징어 버터구이", ["os_squid", "o_coal"], "color.glow"],
  // 쥐포는 고양이 간식 — 고양이 발바닥 (사전에 있던 버프 — 처음 쓰임)
  ["r_filefishjerky", "쥐치포 구이", ["os_filefish", "o_flint"], "foot.cat"],
];
const OPEN_ADV: readonly Row[] = [
  // 겉만 센 불에 그을린 붉은 살 (선상)
  ["r_skipjacktataki", "가다랑어 짚불구이", ["os_skipjack", "o_coal", "h_wildgarlic"], "fn.huntAtk"],
  ["r_spanishhoney", "삼치 꿀간장구이", ["os_spanishmack", "b_bee", "o_coal"], "head.yum"],
  // 겨울 생선 — 추워서 새파래짐
  ["r_pollockstew", "직급 동태찌개", ["os_pollock", "h_chopi", "h_dropwort"], "color.cold"],
  // 해장 국물
  ["r_codsoup", "대구 맑은탕", ["os_cod", "h_dropwort", "o_seasalt"], "fn.potion"],
  // 물 밖에서 색이 바뀌는 생선 — 네온 (선상)
  ["r_mahisteak", "만새기 스테이크", ["os_mahi", "o_coal", "h_pinecone"], "color.neon"],
  // 임금님께 올리던 생선 — 작은 왕관
  ["r_tilefishgrill", "옥돔 구이", ["os_tilefish", "o_seasalt", "o_coal"], "head.crown"],
  // 한 치 앞도 모르는 — 물음표 (사전에 있던 버프 — 처음 쓰임)
  ["r_hanchimulhoe", "한치 물회", ["os_hanchi", "h_parae", "h_chopi"], "head.question"],
];
const OPEN_RARE: readonly Row[] = [
  // 대뱃살 한 점에 하트 눈 (사전에 있던 버프 — 처음 쓰임)
  ["r_bluefinsushi", "연봉협상 참다랑어 뱃살 초밥", ["os_bluefin", "f_chambung", "h_wasabi"], ["fn.rareSpawn", "head.hearteye"]],
  // 대물 + 길쭉 (선상)
  ["r_marlinsteak", "청새치 스테이크", ["os_marlin", "o_coal", "h_wildgarlic"], ["fn.bigFish", "size.tall"]],
  ["r_monkstew", "회식 아귀찜", ["os_monkfish", "h_chopi", "h_dropwort"], ["color.spicy", "head.sweat"]],
  // 게걸음 (새 버프, 선상)
  ["r_snowcrabsteam", "대게 찜", ["os_snowcrab", "o_seasalt", "h_dropwort"], ["fn.gatherExtra", "walk.crab"]],
  // 칼퇴 — 퇴근길 노을빛 (사전에 있던 버프 — 처음 쓰임, 선상)
  ["r_swordskewer", "칼퇴 황새치 꼬치", ["os_swordfish", "o_flint", "h_pinecone"], ["fn.crit", "color.sunset"]],
];
const OPEN_LEGEND: readonly Row[] = [
  // 금빛 테두리 · 갈매기 맴돌기(새 버프) · 금가루 발자국 + 상점 구매가 (선상)
  ["r_goldmarlinset", "황금 청새치 선장 정식", ["os_goldmarlin", "os_bluefin", "o_pearl"], ["color.goldEdge", "aura.gull", "foot.gold", "fn.buyDown"]],
  ["r_giantsquidink", "대왕오징어 먹물 국수", ["os_giantsquid", "f_cuttle", "h_tot"], ["foot.ink", "size.big", "fn.huntExp2"]],
  ["r_oarfishset", "용궁 산갈치 정식", ["os_oarfish", "o_moonstone", "h_dragonkelp"], ["color.sea", "walk.float", "name.wave", "fn.sellUp"]],
];
/** 12/10 선상 요리 (요트 「선상 그릴」에서만) */
const OPEN_DECK: ReadonlySet<string> = new Set(["r_squidbutter", "r_skipjacktataki", "r_mahisteak", "r_marlinsteak", "r_snowcrabsteam", "r_swordskewer", "r_goldmarlinset"]);
const deckMark = (r: Recipe): Recipe => (OPEN_DECK.has(r.id) ? { ...r, deck: true as const } : r);
/** 12/10 먼바다 레시피 id (차례 = 카탈로그 차례) */
export const OPEN_SEA_RECIPE_IDS: readonly string[] = [...OPEN_BASIC, ...OPEN_ADV, ...OPEN_RARE, ...OPEN_LEGEND].map(([id]) => id);

/** 숯 장인 정식을 만들 수 있는 먹은 탄 요리 수 */
export const CHARCOAL_NEED_BURNT = 3;

export const RECIPES: readonly Recipe[] = [
  ...rows("basic", BASIC, BASIC.length),
  ...rows("adv", ADV),
  ...rows("rare", RARE),
  ...rows("adv", ADV2),
  ...rows("rare", RARE2),
  ...rows("legend", LEGEND),
  ...rows("adv", SECRET_ADV, 0, { secret: true }).map((r) => (r.id === "r_charcoalset" ? { ...r, needBurnt: CHARCOAL_NEED_BURNT } : r)),
  ...rows("rare", SECRET_RARE, 0, { secret: true }),
  // 12/9 양식장 요리 (뒤에 이어 붙인다 — 앞 100개 차례·id는 그대로)
  ...rows("basic", FARM_BASIC, FARM_BASIC.length),
  ...rows("adv", FARM_ADV),
  ...rows("rare", FARM_RARE),
  ...rows("legend", FARM_LEGEND),
  // 12/10 먼바다 레시피 (뒤에 이어 붙인다 — 앞 108개 차례·id는 그대로. 오늘의 주문은 차례가 아니라 id로 뽑는다 — lib/cooking/orders)
  ...[...rows("basic", OPEN_BASIC, OPEN_BASIC.length), ...rows("adv", OPEN_ADV), ...rows("rare", OPEN_RARE), ...rows("legend", OPEN_LEGEND)].map(deckMark),
];
/** 1차(12/1) 레시피 수 — 그 뒤는 2차 */
export const PHASE1_RECIPES = 55;
const RECIPE_BY_ID = new Map(RECIPES.map((r) => [r.id, r]));
export const recipeById = (id: string): Recipe | undefined => RECIPE_BY_ID.get(id);

// ── 요리 칸 id ── 요리 = 레시피 id (r_…), 탄 요리 = x_… (레시피마다 하나 — 「탄 ○○」)

export const burntIdOf = (recipeId: string) => `x${recipeId.slice(1)}`;
/** 탄 요리 급 (탄 요리·정체불명 죽 — 1P, 먹으면 꾸미기 하나) */
export const isBurntId = (foodId: string) => foodId.startsWith("x_");
/**
 * 12/1 운영 결정: 맞는 레시피가 없는 재료를 넣으면 재료를 쓰고 「정체불명 죽」 (공짜로 조합을 찔러 보지 못하게).
 * 탄 요리 급 — 1P, 먹으면 「체해서 초록」 30분, 요리 경험치 +1
 */
export const MYSTERY_FOOD = "x_mystery";
export const MYSTERY_NAME = "정체불명 죽";
export const MYSTERY_BUFF = "color.sick";
export const MYSTERY_XP = 1;
/** 요리 칸 id → 레시피 (탄 요리면 그 레시피, 정체불명 죽·코스·탄 코스는 없음) */
export const recipeOfFood = (foodId: string): Recipe | undefined => recipeById(isBurntId(foodId) ? `r${foodId.slice(1)}` : foodId);

// ── 12/3 코스 요리 (만든 요리 2~3개 → 한 상, lib/cooking/courseData) ── 요리 칸 id = 코스 id (c_…), 실패는 모두 「탄 코스」 x_course

export { COURSE_BURNT, COURSE_BURNT_NAME, type Course };
export const COURSES: readonly Course[] = buildCourses(RECIPES);
const COURSE_BY_ID = new Map(COURSES.map((c) => [c.id, c]));
export const courseById = (id: string): Course | undefined => COURSE_BY_ID.get(id);
export const isCourseId = (id: string): boolean => COURSE_BY_ID.has(id);

/** 요리 칸 id 전부: 레시피마다 요리·탄 요리 → 정체불명 죽 → 코스 → 탄 코스 (가방 [요리] 칸 차례도 이것) */
export const FOOD_IDS: readonly string[] = [...RECIPES.flatMap((r) => [r.id, burntIdOf(r.id)]), MYSTERY_FOOD, ...COURSES.map((c) => c.id), COURSE_BURNT];
const FOOD_ID_SET = new Set(FOOD_IDS);
export const isFoodId = (id: unknown): id is string => typeof id === "string" && FOOD_ID_SET.has(id);
export function foodName(foodId: string): string {
  if (foodId === MYSTERY_FOOD) return MYSTERY_NAME;
  if (foodId === COURSE_BURNT) return COURSE_BURNT_NAME;
  const c = courseById(foodId);
  if (c) return c.name;
  const r = recipeOfFood(foodId);
  if (!r) return foodId;
  return isBurntId(foodId) ? `탄 ${r.name}` : r.name;
}

/** 재료 한 칸의 판매가 (묶음이면 그중 가장 싼 것 — 비싼 재료를 넣어도 요리 값이 오르지 않게) */
export function ingredientPrice(ing: Ingredient): number {
  const ids = typeof ing === "string" ? [ing] : ING_TAGS[ing.tag];
  const prices = ids.map((id) => speciesById(id)).filter((s): s is Species => !!s).map((s) => gradedPrice(s, 0));
  return prices.length ? Math.min(...prices) : 0;
}

/** 요리 한 개 판매가 (칭호·버프 전): 재료 판매가 × 넣는 수의 합 × 1.1 ÷ 성공 확률 (반올림). 탄 요리는 그 요리의 절반 */
export function foodBasePrice(foodId: string): number {
  // 12/4 정체불명 죽은 0P라 팔리지 않았다 → 고정값. 탄 코스도 고정값, 탄 요리는 원래 요리 판매가의 절반
  if (foodId === MYSTERY_FOOD) return MYSTERY_PRICE;
  if (foodId === COURSE_BURNT) return COURSE_BURNT_PRICE;
  if (isBurntId(foodId)) {
    const src = recipeOfFood(foodId);
    return src ? Math.max(BURNT_PRICE, Math.round(foodBasePrice(src.id) * BURNT_SHARE)) : BURNT_PRICE;
  }
  // 12/3 코스: 들어간 요리 판매가(칭호·버프 전) 합 × 1.1
  const c = courseById(foodId);
  if (c) return Math.round(c.parts.reduce((n, id) => n + foodBasePrice(id), 0) * COURSE_MARKUP);
  const r = recipeById(foodId);
  if (!r) return 0;
  const sum = r.ing.reduce((n, i, k) => n + ingredientPrice(i) * (r.qty[k] ?? 1), 0);
  return Math.round((sum * FOOD_SELL_MARKUP) / COOK_CHANCE[r.grade]);
}

// ── 요리 칭호 (달았을 때만 효과) ──
// 12/2 운영 결정: 무한 채집으로 경험치가 너무 쉬워 경험치 조건을 4배로 (30·150·500·1,200·3,000 → 120·600·2,000·4,800·12,000). id는 옛 숫자 그대로 (칭호 저장 키)

/** 요리 칭호 능력 (12/1 기획). great·success = 확률 %p, buffTime = 버프 시간 비율 +, keepOne = 재료 하나 남을 확률, sell = 요리 판매가 비율 + */
export type CookPerk = { great: number; success: number; buffTime: number; keepOne: number; sell: number; ladle: boolean };
export const NO_COOK_PERK: CookPerk = { great: 0, success: 0, buffTime: 0, keepOne: 0, sell: 0, ladle: false };

export type CookTitleId = "t_cook30" | "t_cook150" | "t_cook500" | "t_cook1200" | "t_cook3000";
export type CookTitle = {
  id: CookTitleId;
  name: string;
  /** 칭호 등급 (기획안 일반·희귀·영웅·전설·신화 → 동·은·금·전설·신화) */
  grade: "bronze" | "silver" | "gold" | "legend" | "mythic";
  xp: number;
  /** 함께 필요한 것: 만든 희귀·전설 요리 종류 수 */
  rareKinds?: number;
  legendKinds?: number;
  perk: CookPerk;
  how: string;
};
const p = (x: Partial<CookPerk>): CookPerk => ({ ...NO_COOK_PERK, ...x });
export const COOK_TITLES: readonly CookTitle[] = [
  { id: "t_cook30", name: "냄비 들고 온 유령", grade: "bronze", xp: 120, perk: p({ great: 0.02 }), how: "요리 경험치 120" },
  { id: "t_cook150", name: "동네 맛집 사장", grade: "silver", xp: 600, perk: p({ success: 0.03, great: 0.03 }), how: "요리 경험치 600" },
  { id: "t_cook500", name: "마을 셰프", grade: "gold", xp: 2000, perk: p({ buffTime: 0.15 }), how: "요리 경험치 2,000" },
  {
    id: "t_cook1200",
    name: "야근 식당 주방장",
    grade: "legend",
    xp: 4800,
    rareKinds: 10,
    perk: p({ keepOne: 0.15, buffTime: 0.15 }),
    how: "요리 경험치 4,800 + 희귀 요리 10종을 만들면",
  },
  {
    id: "t_cook3000",
    name: "별 셋 주방장",
    grade: "mythic",
    xp: 12000,
    legendKinds: 3,
    perk: p({ sell: 0.1, great: 0.05, ladle: true }),
    how: "요리 경험치 12,000 + 전설 요리 3종을 만들면",
  },
];
export const cookTitleById = (id: string | null | undefined): CookTitle | undefined => COOK_TITLES.find((t) => t.id === id);
/** 단 칭호의 요리 능력 (요리 칭호가 아니면 없음) */
export const cookPerkOf = (titleId: string | null | undefined): CookPerk => cookTitleById(titleId)?.perk ?? NO_COOK_PERK;

/** 요리 칭호 문장 (칭호 창) */
export function cookPerkText(c: CookPerk): string {
  const pct = (x: number) => Math.round(x * 100);
  const parts: string[] = [];
  if (c.success > 0) parts.push(`요리 성공 확률 +${pct(c.success)}%p`);
  if (c.great > 0) parts.push(`대성공 확률 +${pct(c.great)}%p`);
  if (c.buffTime > 0) parts.push(`요리 버프 시간 +${pct(c.buffTime)}%`);
  if (c.keepOne > 0) parts.push(`${pct(c.keepOne)}% 확률로 재료 하나가 남아요`);
  if (c.sell > 0) parts.push(`요리 판매가 +${pct(c.sell)}%`);
  if (c.ladle) parts.push("머리 위 금빛 국자");
  return parts.join(" · ");
}
