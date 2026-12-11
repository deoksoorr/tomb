import type { FishWater } from "@tomb/protocol";
import { DEX_MAP_LABEL, DEX_MAPS, dexMapOf, GATHER_NODES, isOpenSeaSpecies, NODE_CAT, nodeWheres, SPECIES, speciesById, watersOf, type DexMap, type LifeCat, type NodeKind, type Rarity, type Species, type Where } from "../forage/catalog";
import {
  buffById,
  COOK_GRADE_LABEL,
  courseById,
  COOK_TITLES,
  COS_SLOT_LABEL,
  COSMETIC_MAX,
  FUNCTIONAL_MAX,
  foodName,
  isBurntId,
  isFnBuff,
  MYSTERY_BUFF,
  MYSTERY_FOOD,
  RECIPES,
  recipeOfFood,
  SOOT_BUFF,
  ING_TAG_LABEL,
  ING_TAGS,
  tagsOf,
  type CookPerk,
  type CookTitle,
  type FnKind,
  type Ingredient,
  type IngTag,
  type Recipe,
} from "./catalog";
import { applyEat, buffDurationMs, buffsOfFood, greatChance, liveBuffs, madeKinds, successChance, type ActiveBuff } from "./rules";

// 12/1 요리 화면 글·계산 (순수 — 요리 창·가방 [요리] 칸·버프 게이지·사냥 HUD가 같이 쓴다). 확률·값은 서버가 정하고 여기서는 같은 식으로 보여만 준다.

/** 버프 이름만 (꾸미기는 「」 없이: 반딧불 · 배불러, 기능은 효과 글 그대로) */
export function buffShort(id: string): string {
  const d = buffById(id);
  if (!d) return id;
  if (isFnBuff(d)) return d.name;
  return d.name.replace(/^「(.*)」(.*)$/, "$1$2");
}

/** 버프 한 줄 (꾸미기: 「둘레 효과 「반딧불」」, 기능: 「사냥 공격력 +10%」) */
export function buffLine(id: string): string {
  const d = buffById(id);
  if (!d) return id;
  if (isFnBuff(d)) return d.name;
  if (id === SOOT_BUFF) return "얼굴 그을음";
  return `${COS_SLOT_LABEL[d.slot]} 「${buffShort(id)}」`;
}

export const isFnBuffId = (id: string): boolean => id.startsWith("fn.");
export const fnKindOf = (id: string): FnKind | null => {
  const d = isFnBuffId(id) ? buffById(id) : undefined;
  return d && isFnBuff(d) ? d.fn : null;
};

/** 남은 시간 글: 1시간 아래 「12:40」, 넘으면 「1:02:05」 */
export function clock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const s = String(sec % 60).padStart(2, "0");
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}:${s}`;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${s}`;
}

/** 버프 지속(분) 글 */
export const minutesText = (ms: number): string => `${Math.round(ms / 60_000)}분`;

/** 그 요리를 먹으면 붙는 버프 글 (여러 개면 「·」로) */
export const foodBuffsText = (foodId: string): string => buffsOfFood(foodId).map(buffLine).join(" · ");

/** 버프를 그릴 음식 그림 (그 버프를 주는 첫 레시피 · 그을음은 탄 요리 · 체해서 초록은 정체불명 죽) */
export function buffIconFood(buffId: string): string {
  if (buffId === SOOT_BUFF) return "x_mackgrill";
  const r = RECIPES.find((x) => x.buffs.includes(buffId));
  if (r) return r.id;
  return buffId === MYSTERY_BUFF ? MYSTERY_FOOD : "r_mackgrill";
}

/** 받침이 있으면 a, 없으면 b (끝 글자가 한글이 아니면 b) — 「X」가·「Y」이 */
export function josa(word: string, withBatchim: string, without: string): string {
  const c = word.replace(/[」』)\]\s]+$/, "").charCodeAt(word.replace(/[」』)\]\s]+$/, "").length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? withBatchim : without;
}

/**
 * 12/1 [먹기] 앞 안내 (가방 PC·폰이 같은 함수 — 서버와 같은 규칙 rules applyEat). 바뀌는 것이 없으면 null.
 *  - 이미 걸린 같은 버프: 「이미 걸린 「X」 버프가 30분으로 다시 시작돼요.」
 *  - 같은 칸 다른 꾸미기: 「같은 칸의 「Y」(12:40 남음) 대신 「X」가 걸려요.」
 *  - 꾸미기 4개가 넘치면: 「꾸미기 버프는 4개까지라 가장 오래된 「Z」(05:10 남음)가 빠져요.」
 *  - 기능 버프 셋째 종류: 「기능 버프는 서로 다른 것 2개까지라 가장 오래된 「W」(05:10 남음)가 빠져요.」
 */
export function eatNotice(active: readonly ActiveBuff[], foodId: string, now: number, perk?: Pick<CookPerk, "buffTime">): string | null {
  const ids = buffsOfFood(foodId);
  const live = liveBuffs(active, now);
  const dur = buffDurationMs(foodId, perk ?? { buffTime: 0 });
  const { removed } = applyEat(live, ids, now, dur);
  const left = (id: string) => {
    const b = live.find((x) => x.id === id);
    return b ? `(${clock(b.until - now)} 남음)` : "";
  };
  const q = (id: string) => `「${buffShort(id)}」`;
  const lines: string[] = [];
  // 같은 버프가 이미 걸려 있으면 시간만 처음부터
  const same = ids.filter((id) => live.some((b) => b.id === id));
  if (same.length) lines.push(`이미 걸린 ${same.map(q).join("·")} 버프가 ${minutesText(dur)}으로 다시 시작돼요.`);
  const out = removed.filter((id) => !ids.includes(id));
  const newCos = ids.filter((id) => {
    const d = buffById(id);
    return !!d && !isFnBuff(d);
  });
  for (const id of out) {
    const d = buffById(id);
    if (!d) continue;
    if (isFnBuff(d)) {
      lines.push(`기능 버프는 서로 다른 것 ${FUNCTIONAL_MAX}개까지라 가장 오래된 ${q(id)}${left(id)}${josa(q(id), "이", "가")} 빠져요.`);
      continue;
    }
    const by = newCos.find((n) => {
      const nd = buffById(n);
      return !!nd && !isFnBuff(nd) && nd.slot === d.slot;
    });
    if (by) lines.push(`같은 칸의 ${q(id)}${left(id)} 대신 ${q(by)}${josa(q(by), "이", "가")} 걸려요.`);
    else lines.push(`꾸미기 버프는 ${COSMETIC_MAX}개까지라 가장 오래된 ${q(id)}${left(id)}${josa(q(id), "이", "가")} 빠져요.`);
  }
  return lines.length ? lines.join(" ") : null;
}

// ── 레시피 도감 ──

/** 재료 한 칸 이름 (묶음이면 「아무 버섯」) */
export function ingredientName(ing: Ingredient): string {
  if (typeof ing !== "string") return `아무 ${ING_TAG_LABEL[ing.tag]}`;
  return speciesById(ing)?.name ?? ing;
}
/** 재료 줄 「고등어 ×3 + 석탄 ×1」 */
export const recipeIngText = (r: Pick<Recipe, "ing" | "qty">): string => r.ing.map((i, k) => `${ingredientName(i)} ×${r.qty[k] ?? 1}`).join(" + ");

// ── 12/4 재료가 나오는 맵 (마을·바닷가·캠핑장) ── 낚시는 물(호수·강 = 마을, 바다 = 바닷가, 캠핑장 물은 이어진 물의 종도 — WATER_WHERES),
// 채집은 같은 갈래 채집 지점이 그 곳을 뽑는 맵 (캠핑장·바닷가 지점은 마을 곳도 같이 — nodeWheres). 자동 채집 일터도 그 맵 지점과 같은 종이다.

const WATER_MAP: Record<FishWater, DexMap> = { lake: "village", river: "village", sea: "sea", valley: "camp", pool: "camp", reservoir: "camp", rowboat: "camp" };
const mapCache = new Map<string, readonly DexMap[]>();

/** 이 종이 나오는 맵 (마을 → 바닷가 → 캠핑장 차례) */
export function speciesMaps(sp: Species): readonly DexMap[] {
  const hit = mapCache.get(sp.id);
  if (hit) return hit;
  const set = new Set<DexMap>();
  if (sp.cat === "fish") for (const w of watersOf(sp)) set.add(WATER_MAP[w]);
  else for (const n of GATHER_NODES) if (NODE_CAT[n.kind] === sp.cat && nodeWheres(n).some((w) => sp.where.includes(w))) set.add(n.map ?? "village");
  if (!set.size) set.add(dexMapOf(sp));
  const out = DEX_MAPS.filter((m) => set.has(m));
  mapCache.set(sp.id, out);
  return out;
}

/** 여러 종 중 아무거나 나오는 맵 (묶음 힌트) */
function mapsOfIds(ids: readonly string[]): DexMap[] {
  const set = new Set<DexMap>();
  for (const id of ids) {
    const sp = speciesById(id);
    if (sp) for (const m of speciesMaps(sp)) set.add(m);
  }
  return DEX_MAPS.filter((m) => set.has(m));
}

/** 「마을·캠핑장」 */
export const mapsText = (maps: readonly DexMap[]): string => maps.map((m) => DEX_MAP_LABEL[m]).join("·");

/** 재료 한 칸이 나오는 맵 (묶음 재료는 묶음 안 아무 종) */
export const ingredientMaps = (ing: Ingredient): DexMap[] => mapsOfIds(typeof ing === "string" ? [ing] : ING_TAGS[ing.tag]);

// ── 12/4 v2 얻는 곳 글 (운영자 「맵 이름만으론 쓸모없다 — 어디서 어떻게」) ── 서버가 종을 뽑는 규칙 그대로:
// 낚시 = 그 종이 잡히는 물 (watersOf — 강 물고기는 캠핑장 옛길 계곡에서도), 채집 = 같은 갈래 채집 지점이 뽑는 곳 (nodeWheres).

type Verb = "fish" | NodeKind;
const VERB_LABEL: Record<Verb, string> = { fish: "낚시", herb: "채집", bug: "곤충 잡기", ore: "광석 캐기", dig: "땅 파기", clam: "갯벌 캐기" };
/** 얻는 곳 이름 (맵마다 같은 갈래 자리를 같이 부르는 짧은 이름 — 「북서쪽 언덕」은 마을 이름이라 「언덕」) */
const PLACE_LABEL: Record<Where, string> = {
  lake: "호수",
  river: "강",
  sea: "바다",
  forest: "숲",
  meadow: "풀밭",
  hill: "언덕",
  cave: "사냥터 입구",
  lakeside: "물가",
  flat: "갯벌",
  valley: "옛길 계곡",
  pool: "달그늘 소",
  reservoir: "윤슬",
  rowboat: "나룻배",
  campwood: "캠핑장 숲",
  camprock: "캠핑장 바위",
  dune: "모래 언덕",
  searock: "갯바위",
  tidepool: "바위 웅덩이",
  beach: "백사장",
  campbank: "계곡 물가",
  farm: "양식장",
  opensea: "먼바다",
};
/** 얻는 곳 하나 (어떻게 + 어디서). weight = 그 곳 채집 지점 수 (낚시는 1), maps = 그 곳이 있는 맵 */
type Src = { verb: Verb; place: Where; weight: number; maps: Set<DexMap> };
const srcCache = new Map<string, readonly Src[]>();
/** 같으면 곳 차례 (호수 → 강 → 바다 → 숲 …) */
const PLACE_ORDER = Object.keys(PLACE_LABEL) as Where[];
const placeRank = (x: Src): number => PLACE_ORDER.indexOf(x.place);

/** 이 종을 얻는 곳들 (많은 곳 먼저) */
function speciesSources(sp: Species): readonly Src[] {
  const hit = srcCache.get(sp.id);
  if (hit) return hit;
  const by = new Map<string, Src>();
  const add = (verb: Verb, place: Where, map: DexMap) => {
    const k = `${verb}:${place}`;
    const x = by.get(k) ?? { verb, place, weight: 0, maps: new Set<DexMap>() };
    x.weight += 1;
    x.maps.add(map);
    by.set(k, x);
  };
  if (sp.cat === "fish") {
    const ws = watersOf(sp);
    // 나룻배 위는 윤슬 낚시터와 같은 물이라 한 번만
    for (const w of ws) if (!(w === "rowboat" && ws.includes("reservoir"))) add("fish", w, WATER_MAP[w]);
    // 12/9 달물결 양식장 물고기 (낚시 물이 아니라 양식장 자동 낚시로만)
    if (sp.where.includes("farm")) add("fish", "farm", "sea");
    // 12/10 먼바다 물고기 (요트로 나가 닻 내린 어장에서 — 마리나가 바닷가에 있다)
    if (sp.where.includes("opensea")) add("fish", "opensea", "sea");
  } else {
    for (const n of GATHER_NODES) {
      if (NODE_CAT[n.kind] !== sp.cat) continue;
      for (const w of nodeWheres(n)) if (sp.where.includes(w)) add(n.kind, w, n.map ?? "village");
    }
  }
  const out = [...by.values()].sort((x, y) => y.weight - x.weight || placeRank(x) - placeRank(y));
  srcCache.set(sp.id, out);
  return out;
}

/** 여러 종의 얻는 곳 (그 곳에서 나오는 종이 많은 것 먼저 — 같으면 지점 많은 곳) */
function groupSources(ids: readonly string[]): Src[] {
  const by = new Map<string, Src & { n: number }>();
  for (const id of ids) {
    const sp = speciesById(id);
    if (!sp) continue;
    for (const x of speciesSources(sp)) {
      const k = `${x.verb}:${x.place}`;
      const y = by.get(k) ?? { verb: x.verb, place: x.place, weight: 0, maps: new Set<DexMap>(), n: 0 };
      y.n += 1;
      y.weight = Math.max(y.weight, x.weight);
      for (const m of x.maps) y.maps.add(m);
      by.set(k, y);
    }
  }
  return [...by.values()].sort((x, y) => y.n - x.n || y.weight - x.weight || placeRank(x) - placeRank(y));
}

/** 얻는 곳 글에 넣는 곳 수 (넘치면 「… 등」) */
const SRC_MAX = 3;

/**
 * 얻는 곳 글: 같은 방법끼리 묶어 「숲·풀밭 채집」, 방법이 여럿이면 「, 」로. 갯벌은 「갯벌 캐기」.
 * 그 방법의 곳이 한 맵에만 있으면 맵 이름을 붙인다 (「갯벌 캐기(바닷가)」 — 곳 이름에 맵 이름이 있거나 바다 낚시면 뺀다)
 */
export function sourceText(srcs: readonly Src[]): string {
  if (!srcs.length) return "";
  const top = srcs.slice(0, SRC_MAX);
  const verbs: Verb[] = [];
  for (const x of top) if (!verbs.includes(x.verb)) verbs.push(x.verb);
  const parts = verbs.map((v) => {
    const xs = top.filter((x) => x.verb === v);
    const names = xs.map((x) => PLACE_LABEL[x.place]);
    // 맵은 잘려 나간 곳까지 (그 방법의 모든 곳) — 「강 낚시(마을)」인데 캠핑장 계곡에도 있는 일이 없게
    const maps = new Set<DexMap>();
    for (const x of srcs) if (x.verb === v) for (const m of x.maps) maps.add(m);
    const only = maps.size === 1 ? DEX_MAP_LABEL[[...maps][0]] : null;
    const suffix = only && !names.some((n) => n.includes(only)) && !xs.some((x) => x.place === "sea" || x.place === "opensea") ? `(${only})` : "";
    return `${v === "clam" ? "" : `${names.join("·")} `}${VERB_LABEL[v]}${suffix}`;
  });
  return parts.join(", ") + (srcs.length > SRC_MAX ? " 등" : "");
}

/** 재료 한 칸을 얻는 곳 글 (묶음 재료는 묶음 안 종들) */
export const ingredientSource = (ing: Ingredient): string => sourceText(groupSources(typeof ing === "string" ? [ing] : ING_TAGS[ing.tag]));

/** 12/7 요리 재료 알림 한 줄의 동사 (「언덕에서 캐요」) */
const VERB_SAY: Record<Verb, string> = { fish: "낚아요", herb: "채집해요", bug: "잡아요", ore: "캐요", dig: "파요", clam: "캐요" };
/** 알림 한 줄에 넣는 곳 수 */
const WHERE_SHORT_MAX = 2;

/**
 * 12/7 요리 재료 알림: 재료 한 칸을 얻는 곳 짧은 글 「언덕·사냥터 입구에서 캐요」 (가장 많이 나오는 방법 하나 · 곳 둘까지).
 * 한 맵(마을 밖)에만 있는 곳은 맵 이름을 앞에 (「바닷가 바위 웅덩이」 — 곳 이름에 맵 이름이 있거나 바다면 그대로). 모르면 빈 글
 */
export function ingredientWhereShort(ing: Ingredient): string {
  const srcs = groupSources(typeof ing === "string" ? [ing] : ING_TAGS[ing.tag]);
  if (!srcs.length) return "";
  const verb = srcs[0].verb;
  const places = srcs
    .filter((x) => x.verb === verb)
    .slice(0, WHERE_SHORT_MAX)
    .map((x) => {
      const name = PLACE_LABEL[x.place];
      const only = x.maps.size === 1 ? [...x.maps][0] : null;
      const map = only && only !== "village" ? DEX_MAP_LABEL[only] : null;
      return map && x.place !== "sea" && x.place !== "opensea" && !name.includes(map) ? `${map} ${name}` : name;
    });
  return `${places.join("·")}에서 ${VERB_SAY[verb]}`;
}

/** 희귀도 꾸밈말 (전설 힌트 「어떤 전설 버섯」) */
const RARITY_ADJ: Record<Rarity, string> = { 1: "", 2: "", 3: "희귀", 4: "아주 희귀", 5: "전설" };

/** 힌트 묶음 이름 (짧게 — 「장어·긴 물고기」 → 「장어」) */
const HINT_TAG_LABEL: Record<IngTag, string> = {
  freshFish: "민물고기",
  seaFish: "바다고기",
  eel: "장어",
  mollusk: "연체·갑각",
  clam: "조개",
  greens: "나물",
  mushroom: "버섯",
  seaweed: "해초",
  root: "뿌리",
  fruit: "열매",
  seasoning: "양념",
  gem: "보석",
  glowBug: "빛나는 곤충",
  wingBug: "날개 곤충",
  officeJunk: "회사 잡동사니",
};
const CAT_HINT: Record<LifeCat, string> = {
  fish: "물고기",
  bug: "곤충",
  herb: "약초·버섯",
  ore: "광석",
  dig: "발굴품",
};

/** 재료 한 칸의 묶음 (이름 · 그 묶음 종들) — 묶음 재료는 그 묶음, 종은 양념이 아닌 첫 묶음 → 양념 → 채집물 갈래 */
function groupOf(ing: Ingredient): { label: string; ids: readonly string[] } {
  if (typeof ing !== "string") return { label: HINT_TAG_LABEL[ing.tag], ids: ING_TAGS[ing.tag] };
  const sp = speciesById(ing);
  // 12/10 먼바다 물고기와 그 밖의 종은 힌트 묶음을 섞지 않는다 (예전 레시피 힌트에 「먼바다」가 끼지 않게 · 먼바다 레시피 힌트는 「먼바다 낚시」만)
  const open = !!sp && isOpenSeaSpecies(sp);
  const same = (ids: readonly string[]) => ids.filter((id) => isOpenSeaSpecies(speciesById(id) ?? { where: [] }) === open);
  const tags = tagsOf(ing);
  const tag = tags.find((t) => t !== "seasoning") ?? tags[0];
  if (tag) return { label: HINT_TAG_LABEL[tag], ids: same(ING_TAGS[tag]) };
  if (!sp) return { label: ingredientName(ing), ids: [ing] };
  return { label: CAT_HINT[sp.cat], ids: same(SPECIES.filter((x) => x.cat === sp.cat && !x.junk).map((x) => x.id)) };
}

/** 12/4 v2 전설 힌트: 묶음 안에서 그 재료와 희귀도가 같은 종만 (「어떤 전설 약초·버섯」 · 그 종들을 얻는 곳) */
function rareGroupOf(ing: Ingredient): { label: string; ids: readonly string[] } {
  const g = groupOf(ing);
  const sp = typeof ing === "string" ? speciesById(ing) : undefined;
  if (!sp) return g;
  const ids = g.ids.filter((id) => speciesById(id)?.rarity === sp.rarity);
  // 흔함·보통은 꾸밈말 없이 (「어떤 보통 해초」가 어색하다 — 운영자)
  return { label: sp.rarity >= 3 ? `${RARITY_ADJ[sp.rarity]} ${g.label}` : g.label, ids: ids.length ? ids : [sp.id] };
}

/** 재료 한 칸 글: exact = 재료 이름이 보이는 칸, 아니면 묶음 이름만 (「어떤 뿌리」). src = 얻는 곳 (「바다 낚시」) */
export type IngLine = { exact: boolean; label: string; qty: number | null; src: string };

/** 한 줄 글 「볼락 · 바다 낚시」 · 「어떤 뿌리 · 숲 채집」 · 「고등어 ×3 · 바다 낚시」 */
export const ingLineText = (l: IngLine): string => `${l.label}${l.qty ? ` ×${l.qty}` : ""} · ${l.src}`;

/** 아는 레시피의 재료 줄 (재료 이름 ×수 · 얻는 곳) */
export const knownIngLines = (r: Pick<Recipe, "ing" | "qty">): IngLine[] =>
  r.ing.map((ing, k) => ({ exact: true, label: ingredientName(ing), qty: r.qty[k] ?? 1, src: ingredientSource(ing) }));

/** 희귀 요리의 열쇠 재료 칸 (가장 드문 재료 — 같으면 앞의 것) */
function keySlot(r: Recipe): number {
  let best = 0;
  let bestR = -1;
  r.ing.forEach((ing, k) => {
    const rar = typeof ing === "string" ? (speciesById(ing)?.rarity ?? 0) : 0;
    if (rar > bestR) {
      best = k;
      bestR = rar;
    }
  });
  return best;
}

/** 12/4 모르는 레시피에서 재료 이름이 보이는 칸: 기본 = 전부, 고급 = 앞의 둘, 희귀 = 열쇠 재료 하나, 전설 = 없음 */
export function exactSlots(r: Recipe): number[] {
  if (r.grade === "basic") return r.ing.map((_, k) => k);
  if (r.grade === "adv") return [0, 1].filter((k) => k < r.ing.length);
  if (r.grade === "rare") return [keySlot(r)];
  return [];
}

/**
 * 12/4 숨은 레시피 힌트 (운영자 「중간안」): 칸마다 재료 이름 또는 묶음 이름(전설은 희귀도까지) + 얻는 곳. 넣는 수는 만들면 보인다. 레시피마다 고정.
 * 비밀 레시피는 찾기 전엔 레시피 북에 없다 (bookRecipes).
 */
export function hintLines(r: Recipe): IngLine[] {
  const exact = new Set(exactSlots(r));
  return r.ing.map((ing, k) => {
    if (exact.has(k)) return { exact: true, label: ingredientName(ing), qty: null, src: ingredientSource(ing) };
    const g = r.grade === "legend" ? rareGroupOf(ing) : groupOf(ing);
    return { exact: false, label: `어떤 ${g.label}`, qty: null, src: sourceText(groupSources(g.ids)) };
  });
}

/** 예전 한 줄 힌트 (첫 재료의 묶음 이름) — 테스트·옛 호출용 */
export const hintOf = (r: Recipe): string => groupOf(r.ing[0]).label;

export type BookEntry = {
  recipe: Recipe;
  /** 만든 적 있음 (도감에 오름) 또는 처음부터 공개 */
  known: boolean;
  /** 성공한 수 */
  made: number;
  /** 만든 수 (실패 포함) */
  crafts: number;
  /** 성공 확률 (등급 고정 + 칭호) */
  chance: number;
  /** 대성공 확률 (10% + 칭호) */
  great: number;
  /** 12/4 모르는 레시피의 재료 칸 힌트 (등급마다 보이는 칸 수가 다르다 — hintLines) */
  hint: IngLine[] | null;
};

export type BookFacts = {
  crafts: Readonly<Record<string, number>>;
  made: Readonly<Record<string, number>>;
  first: Readonly<Record<string, string>>;
};

/** 12/3 레시피 북에 보이는 레시피: 비밀 레시피는 찾은(처음 성공한) 뒤에만 — 찾기 전엔 칸·실루엣·힌트 모두 없다 */
export const bookRecipes = (first: Readonly<Record<string, string>>): Recipe[] => RECIPES.filter((r) => !r.secret || !!first[r.id]);

export function bookEntries(f: BookFacts, perk: Pick<CookPerk, "success"> & Partial<Pick<CookPerk, "great">>): BookEntry[] {
  return bookRecipes(f.first).map((recipe) => {
    const crafts = f.crafts[recipe.id] ?? 0;
    const known = !!recipe.open || !!f.first[recipe.id];
    return {
      recipe,
      known,
      made: f.made[recipe.id] ?? 0,
      crafts,
      chance: successChance(recipe, perk),
      great: greatChance({ great: perk.great ?? 0 }),
      hint: known ? null : hintLines(recipe),
    };
  });
}

/** 찾은 레시피 수 (처음 성공한 것) */
export const foundCount = (first: Readonly<Record<string, string>>): number => RECIPES.filter((r) => !!first[r.id]).length;

export const pct = (x: number): string => `${Math.round(x * 100)}%`;

/** 요리 칭호 진행: 지금 닿은 마지막 칭호 · 다음 칭호 · 다음까지 비율 (경험치 기준, 함께 필요한 희귀·전설 종류는 따로) */
export type TitleProgress = {
  reached: CookTitle | null;
  next: CookTitle | null;
  ratio: number;
  need: string | null;
};
export function titleProgress(xp: number, first: Readonly<Record<string, string>>): TitleProgress {
  const ok = (t: CookTitle) =>
    xp >= t.xp &&
    (t.rareKinds === undefined || madeKinds(first, "rare") >= t.rareKinds) &&
    (t.legendKinds === undefined || madeKinds(first, "legend") >= t.legendKinds);
  let reached: CookTitle | null = null;
  for (const t of COOK_TITLES) if (ok(t)) reached = t;
  const next = COOK_TITLES.find((t) => !ok(t)) ?? null;
  if (!next) return { reached, next: null, ratio: 1, need: null };
  const prevXp = reached?.xp ?? 0;
  const ratio = Math.max(0, Math.min(1, (xp - prevXp) / Math.max(1, next.xp - prevXp)));
  const extra: string[] = [];
  if (next.rareKinds !== undefined) extra.push(`희귀 요리 ${madeKinds(first, "rare")}/${next.rareKinds}종`);
  if (next.legendKinds !== undefined) extra.push(`전설 요리 ${madeKinds(first, "legend")}/${next.legendKinds}종`);
  return {
    reached,
    next,
    ratio,
    need: extra.length ? extra.join(" · ") : null,
  };
}

/** 요리 칸 줄 (가방 [요리]): 요리 이름·등급 글 */
export function foodGradeText(foodId: string): string {
  if (foodId === MYSTERY_FOOD) return "정체불명 요리";
  if (isBurntId(foodId)) return "탄 요리";
  // 12/3 코스 요리
  const c = courseById(foodId);
  if (c) return c.legend ? "전설 코스 요리" : "코스 요리";
  const r = recipeOfFood(foodId);
  return r ? `${COOK_GRADE_LABEL[r.grade]} 요리` : "요리";
}

export { foodName };
