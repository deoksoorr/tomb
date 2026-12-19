import { ITEMS, XMAS_BOX_ID, type CosmeticSlot, type ItemDef } from "@tomb/protocol";
import { FOOD_IDS, foodBasePrice, foodName, isBurntId, MYSTERY_FOOD, recipeOfFood } from "@/lib/cooking/catalog";
import { BAG_LEVEL_MAX, CAT_LABEL, LIFE_CATS, SPECIES } from "@/lib/forage/catalog";
import { STAMP_CAP } from "@/lib/forage/quests/catalog";
import {
  GIFT_BAGLV,
  GIFT_BODIES,
  GIFT_BODY,
  GIFT_FOOD,
  GIFT_HOUSE,
  GIFT_MAT,
  GIFT_PEARL,
  GIFT_PEARL_MAX,
  GIFT_RPG,
  GIFT_SCALE,
  GIFT_SEAL,
  GIFT_SNACK,
  GIFT_STAMP,
  GIFT_TICKET,
  GIFT_TICKET_HOLD_MAX,
  GIFT_TITLE,
  GIFT_YACHT,
  giftTermRule,
  isGiftHouseItem,
  isGiftTitle,
  isGiftYachtItem,
} from "@/lib/giftKinds";
import { CATEGORY_LABELS, FURNITURE, MAX_OWN_PER_ITEM, type FurnitureCategory } from "@/lib/housing/catalog";
import { GEAR, POTIONS } from "@/lib/rpg/catalog";
import { MAT_IDS, MAT_INFO, SG_GRADE_NAMES, SG_PIECES, SG_SET_INFO, SG_SETS } from "@/lib/rpg/setGear";
import { SNACK, SNACK_HOLD_MAX } from "@/lib/sea/gull";
import { TITLE_GRADE_NAMES, TITLE_GROUP_NAMES, TITLE_GROUPS, TITLES } from "@/lib/titles";
import { YACHT_SHOP, YACHT_SHOP_GRADE_NAMES, YACHT_SHOP_SOURCE_NAMES, YACHT_SHOP_TABS } from "@/lib/yacht/shopCatalog";
import { effectLabel, KIND_LABELS } from "../account/items";
import { SLOT_NAMES } from "../account/wardrobe";

// 12/12 관리자 선물 「모든 아이템」 고르기 목록: 갈래(위 탭) → 묶음(아래 탭) → 카드. 검색은 갈래를 건너 전부에서.
// 관리자 화면 전용이라 비밀 판매처 이름(셀렉트숍·붕어빵 수레)도 그대로 적는다 (손님 화면에는 나오지 않는다)

/** 고를 수 있는 것 한 장: id = 선물 아이템 id (lib/giftKinds 앞머리 포함) */
export type GiftPick = { id: string; name: string; desc: string; sub: string; cat: string; group: string; tag?: string };
export type GiftCat = { key: string; label: string; groups: { key: string; label: string }[] };

const P = (n: number) => `${n.toLocaleString("ko-KR")}P`;

/** 꾸미기 얻는 곳 (관리자 눈에 바로 보이게 카드 꼬리표로) */
function sourceOf(i: ItemDef): string {
  if (i.select) return "셀렉트숍";
  if (i.alley) return "붕어빵 수레";
  if (i.boutique) return i.boutique === "sea" ? "달물결 서프숍" : "산들 아웃도어";
  if (i.spark) return "반짝 공방";
  if (i.ghost) return "유령선";
  if (i.event) return "12월 이벤트";
  if (i.invite) return "친구 초대";
  if (i.story) return "이야기";
  if (i.stargaze) return "별자리";
  if (i.quest) return "의뢰 교환소";
  if (i.raft) return "좌대 코디";
  if (i.farm) return "양식장 코디";
  if (i.seasonSet) return "계절 보따리상";
  if (i.urgent) return "긴급 의뢰 대여";
  if (i.chair) return "회장님 독대 1위 대여";
  if (i.deepRace) return "심해 레이스 1위 대여";
  if (i.champ || i.slot === "raceAura") return "1위 대여";
  if (i.petShop) return "멍냥 분양소";
  if (i.slot === "mate") return "심해 동료";
  if (i.slot === "pet") return "동물원";
  return "상점";
}
const termHint = (id: string) => {
  const r = giftTermRule(id);
  if (!r) return "";
  return r.ticket ? "" : r.perm && !r.days ? " · 영구만" : !r.perm ? " · 기간만" : " · 기간·영구";
};

const LOOK_SLOTS: readonly CosmeticSlot[] = ["head", "neck", "back", "pack", "hand"];
const FX_SLOTS: readonly CosmeticSlot[] = ["aura", "raceAura", "feet", "nameColor", "namePlate", "bubble"];
const PET_SLOTS: readonly CosmeticSlot[] = ["pet", "mate"];

const catalogItems = ITEMS.filter((i) => !i.staff).sort((a, b) => Number(b.id === XMAS_BOX_ID) - Number(a.id === XMAS_BOX_ID));

function itemPick(i: ItemDef): GiftPick {
  const slot = i.kind === "cosmetic" ? i.slot : undefined;
  const cat = slot && LOOK_SLOTS.includes(slot) ? "look" : slot && FX_SLOTS.includes(slot) ? "fx" : slot && PET_SLOTS.includes(slot) ? "pet" : "use";
  const group = slot ? `${cat}:${slot}` : `use:${i.kind}`;
  const tag = slot ? sourceOf(i) : undefined;
  const sub = slot ? `${tag}${i.price ? ` · ${P(i.price)}` : ""}${termHint(i.id)}` : `${P(i.price)} · ${effectLabel(i)}`;
  return { id: i.id, name: i.name, desc: i.desc, sub, cat, group, tag };
}

const SG_SET_LABEL = (s: number) => SG_SET_INFO[SG_SETS[s]].name;

export const GIFT_PICKS: GiftPick[] = [
  ...catalogItems.map(itemPick),
  // 외형
  ...GIFT_BODIES.map((b) => ({ id: `${GIFT_BODY}${b.id}`, name: b.label, desc: b.desc, sub: "외형 · 영구 소장", cat: "body", group: "body" })),
  // 칭호
  ...TITLES.filter((t) => isGiftTitle(t.id)).map((t) => ({
    id: `${GIFT_TITLE}${t.id}`,
    name: t.name,
    desc: t.how,
    sub: `${TITLE_GROUP_NAMES[t.group]} · ${TITLE_GRADE_NAMES[t.grade]}`,
    cat: "title",
    group: `title:${t.group}`,
  })),
  // 집
  ...FURNITURE.filter((f) => isGiftHouseItem(f.id)).map((f) => ({
    id: `${GIFT_HOUSE}${f.id}`,
    name: f.name,
    desc: f.desc,
    sub: `${f.pearl ? `진주 ${f.pearl.toLocaleString("ko-KR")}개` : P(f.price)} · ${f.ext ? "마을 집 외관" : f.campOnly ? "캠핑장 전용" : f.skin ? "바닥·벽" : "가구"}`,
    cat: "house",
    group: `house:${f.category}`,
  })),
  // 요트
  ...YACHT_SHOP.filter((r) => isGiftYachtItem(r.id)).map((r) => ({
    id: `${GIFT_YACHT}${r.id}`,
    name: r.name,
    desc: r.desc,
    sub: `${r.price ? P(r.price) : YACHT_SHOP_SOURCE_NAMES[r.source]} · ${YACHT_SHOP_GRADE_NAMES[r.grade]}${r.source === "season" ? " · 계절 한정" : ""}`,
    cat: "yacht",
    group: `yacht:${YACHT_SHOP_TABS.find((t) => t.kinds.includes(r.kind))?.key ?? r.kind}`,
  })),
  // 이용권·재화 (상점 카탈로그 밖)
  { id: GIFT_BAGLV, name: "채집 가방 넓히기", desc: "채집 가방 한도를 한 단계 넓혀요 (상점 가방 넓히기와 같아요).", sub: `${BAG_LEVEL_MAX}단계까지`, cat: "use", group: "use:pass" },
  { id: `${GIFT_TICKET}raft`, name: "캠핑장 좌대 무료 입장권", desc: "좌대 매표소에서 살 때 포인트 대신 먼저 써요 (2시간 · 하루 시간 한도는 같아요).", sub: `${GIFT_TICKET_HOLD_MAX}장까지`, cat: "use", group: "use:pass" },
  { id: `${GIFT_TICKET}farm`, name: "바닷가 양식장 무료 입장권", desc: "양식장 매표소에서 살 때 포인트 대신 먼저 써요 (2시간 · 하루 시간 한도는 같아요).", sub: `${GIFT_TICKET_HOLD_MAX}장까지`, cat: "use", group: "use:pass" },
  ...Object.entries(SNACK).map(([k, v]) => ({ id: `${GIFT_SNACK}${k}`, name: v.name, desc: "포구 갈매기에게 던지는 과자예요.", sub: `${P(v.price)} · ${SNACK_HOLD_MAX}개까지`, cat: "use", group: "use:pass" })),
  { id: GIFT_STAMP, name: "의뢰 도장", desc: "수집 의뢰 도장 교환소에서 쓰는 도장이에요.", sub: `${STAMP_CAP.toLocaleString("ko-KR")}개까지`, cat: "use", group: "use:pass" },
  // 채집 재료·요리
  ...SPECIES.map((sp) => ({ id: `${GIFT_MAT}${sp.id}`, name: sp.name, desc: sp.desc, sub: `${CAT_LABEL[sp.cat]} · ${"★".repeat(sp.rarity)} · ${sp.price}P`, cat: "mat", group: `mat:${sp.cat}` })),
  ...FOOD_IDS.map((id) => {
    const r = recipeOfFood(id);
    const tag = id === MYSTERY_FOOD ? "정체불명" : isBurntId(id) ? "탄 요리" : "요리";
    return { id: `${GIFT_FOOD}${id}`, name: foodName(id), desc: r?.name ?? "", sub: `${tag} · ${foodBasePrice(id)}P`, cat: "food", group: isBurntId(id) ? "food:burnt" : "food:main" };
  }),
  // 사냥
  ...GEAR.map((g) => ({ id: `${GIFT_RPG}g:${g.id}`, name: g.name, desc: g.desc, sub: `Lv.${g.reqLevel} · ${P(g.price)}`, cat: "rpg", group: "rpg:gear" })),
  ...POTIONS.map((p) => ({ id: `${GIFT_RPG}p:${p.id}`, name: p.name, desc: p.desc, sub: `${P(p.price)} · 99개까지`, cat: "rpg", group: "rpg:potion" })),
  ...MAT_IDS.map((m) => ({ id: `${GIFT_RPG}m:${m}`, name: MAT_INFO[m].name, desc: MAT_INFO[m].desc, sub: "강화 재료", cat: "rpg", group: "rpg:mat" })),
  ...SG_SETS.flatMap((set, s) =>
    SG_PIECES.flatMap((piece, p) =>
      (set === "deep" ? [1] : [0, 1, 2, 3]).map((g) => ({
        id: `${GIFT_RPG}sg:${s}${p}${g}`,
        name: SG_SET_INFO[set].pieces[piece],
        desc: `${SG_SET_LABEL(s)} · 옵션은 받을 때 드롭처럼 굴려요`,
        sub: `${SG_SET_LABEL(s)} · ${SG_GRADE_NAMES[g]}`,
        cat: set === "deep" ? "deep" : "rpg",
        group: set === "deep" ? "deep:gear" : `rpg:sg:${s}`,
      })),
    ),
  ),
  // 심해
  { id: GIFT_PEARL, name: "심해 진주", desc: "받으면 심해 진주가 그 개수만큼 들어가요.", sub: `1~${GIFT_PEARL_MAX.toLocaleString("ko-KR")}개`, cat: "deep", group: "deep:cur" },
  { id: GIFT_SEAL, name: "결재권자의 인장", desc: "심해에서 모으는 인장이에요.", sub: "9,999개까지", cat: "deep", group: "deep:cur" },
  { id: GIFT_SCALE, name: "동료 물고기 비늘", desc: "동료 물고기 색을 바꿀 때 쓰는 비늘이에요.", sub: "9,999개까지", cat: "deep", group: "deep:cur" },
];

const usedGroups = new Set(GIFT_PICKS.map((p) => p.group));
const only = (list: { key: string; label: string }[]) => list.filter((g) => usedGroups.has(g.key));
const HOUSE_CATS = Object.keys(CATEGORY_LABELS) as FurnitureCategory[];

export const GIFT_CATS: GiftCat[] = [
  { key: "look", label: "꾸미기", groups: only(LOOK_SLOTS.map((s) => ({ key: `look:${s}`, label: SLOT_NAMES[s] }))) },
  { key: "fx", label: "효과 칸", groups: only(FX_SLOTS.map((s) => ({ key: `fx:${s}`, label: SLOT_NAMES[s] }))) },
  { key: "pet", label: "펫·탈것", groups: only(PET_SLOTS.map((s) => ({ key: `pet:${s}`, label: SLOT_NAMES[s] }))) },
  { key: "body", label: "외형", groups: [{ key: "body", label: "외형" }] },
  { key: "title", label: "칭호", groups: only(TITLE_GROUPS.map((g) => ({ key: `title:${g}`, label: TITLE_GROUP_NAMES[g] }))) },
  { key: "house", label: "집", groups: only(HOUSE_CATS.map((c) => ({ key: `house:${c}`, label: CATEGORY_LABELS[c] }))) },
  { key: "yacht", label: "요트", groups: only(YACHT_SHOP_TABS.map((t) => ({ key: `yacht:${t.key}`, label: t.label }))) },
  {
    key: "use",
    label: "이용권·소모품",
    groups: only([
      { key: "use:pass", label: "이용권·도장" },
      ...(["box", "dye", "firework", "decor", "graveStyle", "unlock", "megaphone"] as const).map((k) => ({ key: `use:${k}`, label: KIND_LABELS[k] })),
    ]),
  },
  { key: "mat", label: "채집 재료", groups: only(LIFE_CATS.map((c) => ({ key: `mat:${c}`, label: CAT_LABEL[c] }))) },
  { key: "food", label: "요리", groups: only([{ key: "food:main", label: "요리" }, { key: "food:burnt", label: "탄 요리" }]) },
  {
    key: "rpg",
    label: "사냥",
    groups: only([
      { key: "rpg:gear", label: "장비" },
      { key: "rpg:potion", label: "물약" },
      { key: "rpg:mat", label: "강화 재료" },
      ...SG_SETS.map((_, s) => ({ key: `rpg:sg:${s}`, label: SG_SET_LABEL(s) })),
    ]),
  },
  { key: "deep", label: "심해", groups: only([{ key: "deep:cur", label: "진주·인장·비늘" }, { key: "deep:gear", label: SG_SET_LABEL(4) }]) },
].filter((c) => c.groups.length);

/** 집 물건 한 종류 상한 (담은 줄 설명) */
export const HOUSE_MAX = MAX_OWN_PER_ITEM;
