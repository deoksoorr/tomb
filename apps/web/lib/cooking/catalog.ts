import { gradedPrice, speciesById, SPECIES, type Species } from "../forage/catalog";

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
/** 판매가 = 재료 판매가 합 × 1.1 ÷ 성공 확률. 탄 요리는 1P */
export const FOOD_SELL_MARKUP = 1.1;
export const BURNT_PRICE = 1;

// ── 요리하는 곳 ──

export type CookWhere = "bonfire" | "grill" | "kitchen";
export const COOK_WHERES: readonly CookWhere[] = ["bonfire", "grill", "kitchen"];
export const COOK_WHERE_LABEL: Record<CookWhere, string> = { bonfire: "모닥불", grill: "바베큐 그릴", kitchen: "집 부엌" };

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

const EEL_IDS = ["f_eel", "f_lamprey", "f_moonhair"] as const;
const MOLLUSK_IDS = ["f_cuttle", "f_octopus", "d_nakji", "d_mudcrab", "d_fiddler"] as const;
const isSea = (s: Species) => s.where.includes("sea");
const edibleFish = (s: Species) => s.cat === "fish" && !s.junk && !(EEL_IDS as readonly string[]).includes(s.id) && !(MOLLUSK_IDS as readonly string[]).includes(s.id);

/**
 * 태그 → 종 id. 기획안 표의 예시 그대로 (민물고기·바다고기는 「…」라 물고기 표에서 규칙으로: 잡동사니·장어·연체 빼고 바다냐 아니냐).
 * 기획안의 「드렁허리 계열」은 도감에 없는 종이라 뺐다 (장어 묶음은 마감 장어·칠성장어·달빛 은갈치)
 */
export const ING_TAGS: Readonly<Record<IngTag, readonly string[]>> = {
  freshFish: SPECIES.filter((s) => edibleFish(s) && !isSea(s)).map((s) => s.id),
  seaFish: SPECIES.filter((s) => edibleFish(s) && isSea(s)).map((s) => s.id),
  eel: EEL_IDS,
  mollusk: MOLLUSK_IDS,
  clam: ["d_clam", "d_razor", "d_turban", "d_whelk", "d_penshell", "d_goldclam"],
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
  gatherExtra: "손 채집 1개 더 획득 확률 +15%p",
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
export type FnBuff = { id: string; name: string; fn: FnKind };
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

export const BUFFS: readonly BuffDef[] = [
  ...COS_ROWS.map(([slot, key, name]): CosBuff => ({ id: `${slot}.${key}`, name, slot })),
  ...FN_KINDS.map((fn): FnBuff => ({ id: `fn.${fn}`, name: FN_TEXT[fn], fn })),
];
const BUFF_BY_ID = new Map(BUFFS.map((b) => [b.id, b]));
export const buffById = (id: string): BuffDef | undefined => BUFF_BY_ID.get(id);
export const fnBuffId = (fn: FnKind) => `fn.${fn}`;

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
};

type Row = readonly [id: string, name: string, ing: readonly Ingredient[], buff: string];
/** 등급마다 재료 칸 수 기본값 (재료 칸 차례대로) */
export const GRADE_QTY: Record<CookGrade, readonly number[]> = { basic: [3, 1], adv: [3, 2, 1], rare: [1, 3, 2], legend: [1, 2, 2] };
/** 드문 재료(★3 이상)가 ×3·×2 자리에 오는 레시피만 따로 (갑오징어·눈꽃 나비·고추냉이·영지) */
const REC_QTY: Readonly<Record<string, readonly number[]>> = {
  r_inkrice: [1, 2, 1],
  r_smeltfry: [3, 1, 1],
  r_redbreamsashimi: [1, 1, 2],
  r_wispskewer: [1, 3, 1],
};
const rows = (grade: CookGrade, list: readonly Row[], openFirst = 0): Recipe[] =>
  list.map(([id, name, ing, buff], i) => ({ id, name, grade, ing, qty: REC_QTY[id] ?? GRADE_QTY[grade].slice(0, ing.length), buffs: [buff], ...(i < openFirst ? { open: true as const } : {}) }));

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

export const RECIPES: readonly Recipe[] = [...rows("basic", BASIC, BASIC.length), ...rows("adv", ADV), ...rows("rare", RARE)];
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
/** 요리 칸 id → 레시피 (탄 요리면 그 레시피, 정체불명 죽은 없음) */
export const recipeOfFood = (foodId: string): Recipe | undefined => recipeById(isBurntId(foodId) ? `r${foodId.slice(1)}` : foodId);
export const FOOD_IDS: readonly string[] = [...RECIPES.flatMap((r) => [r.id, burntIdOf(r.id)]), MYSTERY_FOOD];
export const isFoodId = (id: unknown): id is string => typeof id === "string" && FOOD_IDS.includes(id);
export function foodName(foodId: string): string {
  if (foodId === MYSTERY_FOOD) return MYSTERY_NAME;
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

/** 요리 한 개 판매가 (칭호·버프 전): 재료 판매가 × 넣는 수의 합 × 1.1 ÷ 성공 확률 (반올림). 탄 요리 1P */
export function foodBasePrice(foodId: string): number {
  if (isBurntId(foodId)) return BURNT_PRICE;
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
