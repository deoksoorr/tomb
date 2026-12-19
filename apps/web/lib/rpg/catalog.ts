// 사냥터(RPG) 카탈로그: 장비·포션·스킬·몬스터·사냥터·난이도. 서버(검증·보상)와 클라이언트(UI·게임)가 같이 쓴다.
import { isNameSlot, isShopListed, itemById, ITEMS, tierPriceOf } from "@tomb/protocol";
import type { BossPhase, PatternId } from "./patterns";
import type { WeaponStyleId } from "./weapons";
// 11/15 세트 장비·재료 (setGear는 이 파일을 타입으로만 본다 — 순환 없음)
import { decodeSg, extGearById, isMatId, isSgCode, itemOfSpec, MAT_INFO, SG_GRADE_NAMES, sgDef } from "./setGear";
// 11/15 야근 빌딩 지하 서버실 (sv_ 몬스터·사냥터) — 타입만 거꾸로 쓰므로 순환 없음
import { SV_LOOPS, SV_MONSTERS, SV_ZONE, type SvMonsterId } from "./serverRoom";
// 11/15 야근 빌딩 끝없는 회의실 (mt_ 몬스터·사냥터) — 이쪽도 타입만 거꾸로
import { MT_LOOPS, MT_MONSTERS, MT_ZONE_DEF, type MtMonsterId } from "./towerThemes/meetingRoom";
// 11/15 야근 빌딩 옥상 정원 폭풍 (rf_)·임원층 (ex_) — 이쪽도 타입만 거꾸로
import { RF_MONSTERS, RF_ZONE_DEF, type RfMonsterId } from "./towerThemes/rooftop";
import { EX_MONSTERS, EX_ZONE_DEF, type ExMonsterId } from "./towerThemes/exec";
// 11/15 야근 빌딩 지하 주차장 (pk_)·구내식당 (cf_) — 이쪽도 타입만 거꾸로
import { PK_MONSTERS, PK_ZONE_DEF, type PkMonsterId } from "./towerThemes/parking";
import { CF_MONSTERS, CF_ZONE_DEF, type CfMonsterId } from "./towerThemes/cafeteria";
// 12/5 달물결 심해 침몰한 회사 유람선 (lib/deep/shipMonsters.ts)
import { DS_MONSTERS, type DsMonsterId } from "../deep/shipMonsters";
import { DC_MONSTERS, type DcMonsterId } from "../deep/coralMonsters";
// 12/5 달물결 심해 해구의 결재권자 (lib/deep/trenchMonsters.ts)
import { DT_MONSTERS, type DtMonsterId } from "../deep/trenchMonsters";
// 12/5 달물결 심해 심해 잠수 (lib/deep/diveMonsters.ts)
import { DV_MONSTERS, type DvMonsterId } from "../deep/diveMonsters";
// 이름은 회사 생활(월요병·야근·결재·회식)과 누구나 한 번쯤 그만둔 다짐에서 따왔다.

export const STAT_KEYS = ["str", "agi", "vit", "int", "dex", "luk"] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export type Stats = Record<StatKey, number>;

export const STAT_LABELS: Record<StatKey, { name: string; desc: string }> = {
  str: { name: "STR", desc: "STR 1당 공격력이 3 올라요. 삽자루 일꾼 스킬 위력도 1당 0.5% 올라요" },
  agi: { name: "AGI", desc: "공격 속도, 회피, 이동 속도가 올라요" },
  vit: { name: "VIT", desc: "최대 HP와 방어가 올라요" },
  int: { name: "INT", desc: "최대 SP와 모닥불, 서리, 넋 스킬 위력이 올라요. 삽자루 일꾼 스킬은 안 받아요" },
  dex: { name: "DEX", desc: "명중과 공격력이 조금 올라요. 별자리 잇기에선 판정이 넓어져요" },
  luk: { name: "LUK", desc: "치명타와 회피가 조금 올라요" },
};

/** 장비·버프가 더해 주는 값 */
export type Bonus = Partial<Stats> & {
  atk?: number;
  def?: number;
  hp?: number;
  sp?: number;
  /** 초당 공격 횟수 */
  aspd?: number;
  /** % */
  crit?: number;
  hit?: number;
  flee?: number;
  /** 이동속도 px/s */
  move?: number;
};

export type GearKind = "weapon" | "armor" | "head" | "acc";
export const GEAR_SLOTS = ["weapon", "armor", "head", "acc1", "acc2"] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];
export const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: "무기",
  armor: "갑옷",
  head: "머리",
  acc1: "장신구 1",
  acc2: "장신구 2",
};
export const KIND_LABELS: Record<GearKind, string> = { weapon: "무기", armor: "갑옷", head: "머리", acc: "장신구" };
export const slotKind = (slot: GearSlot): GearKind => (slot === "acc1" || slot === "acc2" ? "acc" : slot);

/** 아이콘 그림 종류 (game/rpg/icons.ts가 그린다) + 두 색 */
export type IconArt = { shape: string; main: number; accent: number };

export type GearDef = {
  id: string;
  kind: GearKind;
  name: string;
  desc: string;
  reqLevel: number;
  price: number;
  bonus: Bonus;
  art: IconArt;
  /** 무기: 기본 공격 범위 (없으면 공격 방식 style의 기본 범위, lib/rpg/weapons.ts) */
  area?: { range: number; arcDeg: number };
  /** 무기: 공격 방식 (40번 무기 특색 — 휘두르기·내려찍기·찌르기·연타·쏘기·범위 마법·던지기). 없으면 휘두르기 */
  style?: WeaponStyleId;
};

const gear = (
  id: string,
  kind: GearKind,
  name: string,
  desc: string,
  reqLevel: number,
  price: number,
  bonus: Bonus,
  art: IconArt,
  area?: GearDef["area"],
  style?: WeaponStyleId,
): GearDef => ({ id, kind, name, desc, reqLevel, price, bonus, art, ...(area ? { area } : {}), ...(style ? { style } : {}) });

const GEAR_RAW: GearDef[] = [
  // ── 무기 ──
  // 무기마다 공격 방식(style)이 다르다 (40번): 범위를 따로 적지 않으면 방식의 기본 범위
  gear("w_ruler", "weapon", "나무 자", "책상 서랍에서 나온 30cm 자. 생각보다 아프다.", 1, 30, { atk: 6, hit: 2 }, { shape: "ruler", main: 0xc89a5a, accent: 0x5a3e22 }, undefined, "swing"),
  gear("w_keyboard", "weapon", "기계식 키보드", "때릴 때마다 딸깍딸깍. 옆자리가 쳐다본다.", 5, 120, { atk: 15, aspd: 0.1, hit: 3 }, { shape: "keyboard", main: 0x3a3f4a, accent: 0xe8d9b0 }, undefined, "combo"),
  gear("w_rubber_band", "weapon", "고무줄 총", "나무젓가락과 고무줄로 만든 사무실 저격총. 멀리서 딱.", 8, 200, { atk: 18, hit: 6 }, { shape: "slingshot", main: 0xc89a5a, accent: 0xe07a6a }, undefined, "shot"),
  gear("w_duck", "weapon", "삑삑 오리 망치", "때릴 때마다 삑. 사무실 스트레스 해소용.", 10, 260, { atk: 25, crit: 5, hit: 4 }, { shape: "duck", main: 0xf0c83c, accent: 0xe07a2a }, undefined, "smash"),
  gear("w_marker", "weapon", "보드마커 지팡이", "회의실 화이트보드의 주인. 휘두르면 잉크가 터진다.", 12, 330, { atk: 20, int: 18, sp: 25 }, { shape: "marker", main: 0x2a5ac8, accent: 0xf2f2f2 }, undefined, "magic"),
  gear("w_monitor_arm", "weapon", "장우산 창", "비 오는 출근길의 동반자. 길고 단단해서 멀리서 찌른다.", 15, 420, { atk: 35, hit: 10 }, { shape: "spear", main: 0x9aa3ad, accent: 0x2a2e36 }, { range: 44, arcDeg: 22 }, "thrust"),
  gear("w_refactor", "weapon", "효율의 검", "같은 일을 더 적은 손짓으로 벤다.", 22, 700, { atk: 52, aspd: 0.15, hit: 8 }, { shape: "sword", main: 0xbcd8e8, accent: 0x5a7aa8 }, { range: 30, arcDeg: 150 }, "swing"),
  gear("w_legacy_axe", "weapon", "서류 정리 도끼", "무겁고 느리지만, 누구도 건드리지 못하던 서류 더미를 쪼갠다.", 30, 1000, { atk: 74, str: 3, aspd: -0.1, hit: 8 }, { shape: "axe", main: 0x8a6a4a, accent: 0xb0b8c0 }, { range: 28, arcDeg: 170 }, "smash"),
  gear("w_compiler", "weapon", "전설의 법인카드", "한도 없음. 전설로만 전해진다. 던지면 지나가는 모든 것을 긁는다.", 40, 1600, { atk: 98, crit: 8, dex: 3 }, { shape: "chip", main: 0x55704f, accent: 0xffe39a }, undefined, "card"),
  // 11/19 물공·마공 무기: 범위 마법(지팡이·마법서)은 지능·SP를 크게(마공 무기), 나머지는 명중을 조금씩(물공 무기). id·가격은 그대로라 가진 장비도 같은 무기다
  // 11/12 추가분: 공격 방식 7종이 3개씩 고루 (가격은 기존 곡선 — 대략 요구 레벨 × 35~40P, I0d 경제 기준 하루 약 200P)
  gear("w_namecard", "weapon", "명함 한 뭉치", "첫 만남에 건네던 명함. 손목 스냅으로 날리면 종이에 베인다.", 3, 70, { atk: 8, dex: 1 }, { shape: "namecard", main: 0xf2f2f2, accent: 0x3c5a8a }, undefined, "card"),
  gear("w_laser", "weapon", "레이저 포인터", "발표 화면 위 빨간 점. 가리키는 곳이 펑 터진다.", 4, 90, { atk: 8, int: 10, sp: 15 }, { shape: "marker", main: 0xe84040, accent: 0x3a3f4a }, undefined, "magic"),
  gear("w_pen", "weapon", "삼색 볼펜 창", "딸깍 소리와 함께 길게 뻗어 찌른다. 빨강·파랑·검정.", 6, 150, { atk: 16, hit: 4 }, { shape: "pen", main: 0xe8e8ec, accent: 0x2a5ac8 }, { range: 40, arcDeg: 22 }, "thrust"),
  gear("w_mouse", "weapon", "무선 마우스 너클", "더블클릭, 트리플클릭. 손이 쉬지 않는다.", 16, 500, { atk: 36, aspd: 0.15, hit: 6 }, { shape: "mouse", main: 0x2a2e36, accent: 0x6ad0c8 }, undefined, "combo"),
  gear("w_tie", "weapon", "회식 넥타이", "회식 3차에 머리에 묶었던 그 넥타이. 휘두르면 바람 소리가 난다.", 18, 560, { atk: 42, agi: 2, hit: 7 }, { shape: "tie", main: 0xc83c5a, accent: 0x2a2e48 }, { range: 32, arcDeg: 140 }, "swing"),
  gear("w_stapler", "weapon", "스테이플러 연발총", "철컥철컥. 서류 대신 적을 철해 버린다.", 20, 640, { atk: 46, hit: 8 }, { shape: "stapler", main: 0x3a3f4a, accent: 0xc8ccd2 }, undefined, "shot"),
  gear("w_giftcard", "weapon", "명절 상품권", "손을 떠나는 순간 모두가 탐낸다. 날아가며 스친 자리를 긁는다.", 24, 820, { atk: 58, crit: 6, luk: 2 }, { shape: "namecard", main: 0xe8b830, accent: 0xa83c3c }, undefined, "card"),
  gear("w_ppt", "weapon", "파워포인트 마법서", "애니메이션 효과를 넣을 때마다 폭발이 커진다.", 28, 950, { atk: 60, int: 36, sp: 60 }, { shape: "book", main: 0xd0502a, accent: 0xf2ead3 }, undefined, "magic"),
  gear("w_calculator", "weapon", "공학용 계산기", "두드릴수록 숫자가 맞아 간다. 결산 시즌의 무기.", 33, 1150, { atk: 80, aspd: 0.12, dex: 3, hit: 6 }, { shape: "calculator", main: 0x4a4f58, accent: 0xf0a040 }, undefined, "combo"),
  gear("w_selfie", "weapon", "워크숍 셀카봉", "단체 사진을 찍던 그 셀카봉. 끝까지 늘리면 무척 길다.", 36, 1300, { atk: 88, hit: 14, agi: 2 }, { shape: "spear", main: 0xffb0c8, accent: 0x2a2e36 }, { range: 48, arcDeg: 20 }, "thrust"),
  gear("w_tumbler", "weapon", "텀블러 캐논", "샷 추가. 멀리서 뜨겁게 맞힌다.", 42, 1800, { atk: 105, hit: 12, crit: 5 }, { shape: "tumbler", main: 0x40a050, accent: 0xf2f2f2 }, undefined, "shot"),
  gear("w_stamp", "weapon", "최종 결재 도장", "대표님 책상 위의 그 도장. 한 번 찍히면 되돌릴 수 없다.", 45, 2000, { atk: 118, str: 4, crit: 4, aspd: -0.08 }, { shape: "stamp", main: 0xa83c3c, accent: 0xe8b830 }, { range: 30, arcDeg: 170 }, "smash"),
  // 11/21 상점 장비 8종: 마공 무기 2 (보고서·사업계획서), 맞교환 무기 1 (사직서 — 최대 체력을 깎는다)
  gear("w_qreport", "weapon", "분기 보고서 마법서", "석 달 치 숫자를 한 권에 묶었다. 펼치면 그래프가 터져 나온다.", 38, 1450, { atk: 80, int: 44, sp: 75 }, { shape: "book", main: 0x2a6a9a, accent: 0xe8d9b0 }, undefined, "magic"),
  gear("w_resign", "weapon", "사직서 봉투", "가슴에만 품고 다니던 봉투. 던지면 모두 다치고, 나도 조금 다친다.", 40, 1650, { atk: 115, crit: 10, hp: -120 }, { shape: "envelope", main: 0xf8f8f4, accent: 0x2a2e36 }, undefined, "card"),
  gear("w_bizplan", "weapon", "연간 사업계획서", "한 해 목표를 빼곡히 적은 두꺼운 책. 낭독이 끝나면 아무도 서 있지 않다.", 47, 1900, { atk: 100, int: 40, sp: 90 }, { shape: "book", main: 0x2a5a3a, accent: 0xe8b830 }, undefined, "magic"),
  // ── 갑옷 ──
  gear("a_hoodie", "armor", "후드티", "회색. 모든 재택근무자의 기본 방어구.", 1, 30, { def: 3, hp: 20 }, { shape: "hoodie", main: 0x6e7076, accent: 0x4a4c52 }),
  gear("a_flannel", "armor", "체크 셔츠", "사흘째 야근 중인 사람의 갑옷.", 6, 120, { def: 7, hp: 45 }, { shape: "shirt", main: 0xa83c3c, accent: 0x3a2020 }),
  gear("a_laptop_bag", "armor", "방탄 노트북 가방", "충전기와 마우스와 희망이 들어 있다.", 12, 300, { def: 13, hp: 85 }, { shape: "bag", main: 0x2e3440, accent: 0x88c0d0 }),
  gear("a_standing_desk", "armor", "스탠딩 데스크 갑주", "서서 버티는 자세가 몸에 밴다.", 20, 600, { def: 21, hp: 140, vit: 2 }, { shape: "plate", main: 0x8a8f98, accent: 0xd0d4da }),
  gear("a_server_rack", "armor", "철제 캐비닛 아머", "서랍 여닫는 소리가 요란하다. 아무것도 안 뚫린다.", 32, 1100, { def: 31, hp: 230 }, { shape: "rack", main: 0x24282e, accent: 0x6ad07a }),
  gear("a_cardigan", "armor", "사무실 카디건", "에어컨 바람 막이. 의자 등받이에 늘 걸려 있다.", 3, 70, { def: 5, hp: 30, flee: 2 }, { shape: "hoodie", main: 0xd8c8a8, accent: 0x8a7a5a }),
  gear("a_vest", "armor", "등산 조끼", "주머니가 열두 개. 부장님 워크숍 필수품.", 9, 220, { def: 10, hp: 60, agi: 2 }, { shape: "vest", main: 0x5a8a4a, accent: 0xe8d9b0 }),
  gear("a_padding", "armor", "무릎까지 롱패딩", "출근길 영하 10도도 버틴다. 걸음은 조금 느려진다.", 16, 450, { def: 17, hp: 110, move: -4 }, { shape: "padding", main: 0x2a2e36, accent: 0x6a6e78 }),
  gear("a_suit", "armor", "면접 정장", "단추 하나까지 긴장한 옷. 입으면 운이 따른다는 소문.", 26, 850, { def: 26, hp: 180, luk: 3 }, { shape: "suit", main: 0x2a3a5a, accent: 0xf2f2f2 }),
  gear("a_hazmat", "armor", "마감 주간 방호복", "마감 주간에만 꺼내 입는다. 어떤 요청도 스며들지 않는다.", 42, 1700, { def: 40, hp: 320, vit: 3 }, { shape: "plate", main: 0xf0c83c, accent: 0x3a3f4a }),
  gear("a_knit", "armor", "재택 니트 카디건", "화상 회의 화면 밖은 잠옷이다. 따뜻해서 머리가 잘 돈다.", 30, 1050, { def: 22, hp: 150, int: 5, sp: 40 }, { shape: "hoodie", main: 0xc89a4a, accent: 0x6a4a2a }),
  gear("a_courier", "armor", "택배 상하차 조끼", "주말 부업의 흔적. 어떤 상자가 날아와도 받아 낸다.", 36, 1350, { def: 28, hp: 200, str: 4 }, { shape: "vest", main: 0xf07a2a, accent: 0xe8e8a0 }),
  // ── 머리 ──
  gear("h_cap", "head", "야구모자", "머리 안 감은 날의 친구.", 1, 20, { def: 1, flee: 3 }, { shape: "cap", main: 0x3c5a8a, accent: 0xe8d9b0 }),
  gear("h_headset", "head", "노이즈캔슬링 헤드셋", "부장님 호출이 들리지 않는다.", 8, 150, { def: 3, sp: 20, int: 2 }, { shape: "headset", main: 0x2a2a30, accent: 0xc8a050 }),
  gear("h_vr", "head", "VR 고글", "앞이 더 잘 보인다고 주장한다.", 18, 380, { def: 5, hit: 12, dex: 3 }, { shape: "goggles", main: 0xe8e8ec, accent: 0x5a3e8a }),
  gear("h_crown", "head", "정시 퇴근 왕관", "딱 한 번 정시에 퇴근한 자의 증표.", 28, 800, { def: 8, luk: 5, sp: 30 }, { shape: "crown", main: 0xe8b830, accent: 0xc83c5a }),
  gear("h_glasses", "head", "블루라이트 안경", "모니터 열 시간째. 그래도 눈은 지켜 준다.", 4, 80, { def: 2, hit: 4 }, { shape: "glasses", main: 0x2a2e36, accent: 0x7ad0f0 }),
  gear("h_eyemask", "head", "점심시간 수면 안대", "12시 30분부터 1시까지는 아무도 못 깨운다.", 12, 280, { def: 4, hp: 30, flee: 4 }, { shape: "goggles", main: 0x5a3e8a, accent: 0xffb0c8 }),
  gear("h_helmet", "head", "자전거 출근 헬멧", "지옥철 대신 페달을 밟는 자의 투구.", 22, 560, { def: 7, hp: 60, agi: 2 }, { shape: "helmet", main: 0x3a9a8a, accent: 0xf2f2f2 }),
  gear("h_halo", "head", "연차 쓴 날의 후광", "아무 연락도 오지 않는 하루. 머리 위가 환하다.", 38, 1300, { def: 11, int: 4, sp: 50, luk: 3 }, { shape: "halo", main: 0xffe39a, accent: 0xe8b830 }),
  // ── 장신구 ──
  gear("c_earphones", "acc", "유선 이어폰", "꼬여 있지만 끊기지 않는다.", 1, 25, { agi: 1, flee: 2 }, { shape: "earphones", main: 0xf2f2f2, accent: 0x9aa3ad }),
  gear("c_sticker", "acc", "행운의 스티커", "노트북에 붙여 둔 고양이 스티커.", 3, 90, { luk: 4, crit: 2 }, { shape: "sticker", main: 0xffb0c8, accent: 0x5a3e4a }),
  gear("c_smartwatch", "acc", "스마트워치", "일어나라고 재촉한다. 덕분에 빠르다.", 7, 160, { agi: 3, flee: 5 }, { shape: "watch", main: 0x2a2e36, accent: 0x6ad0c8 }),
  gear("c_ide_ring", "acc", "단축키 반지", "복사·붙여넣기가 손끝에서 흐른다.", 14, 280, { dex: 4, hit: 8 }, { shape: "ring", main: 0xc8a050, accent: 0x5a8ac8 }),
  gear("c_mug", "acc", "끝없는 머그컵", "식지도 비지도 않는다.", 20, 420, { int: 3, sp: 40 }, { shape: "mug", main: 0xe8d9b0, accent: 0x6a4a30 }),
  gear("c_grass_badge", "acc", "개근 배지", "1년 내내 지각 한 번 없던 기록.", 26, 600, { str: 3, vit: 3 }, { shape: "badge", main: 0x40a050, accent: 0x205028 }),
  gear("c_lanyard", "acc", "사원증 목걸이", "삑. 출입이 허가되었습니다.", 2, 50, { hp: 15, def: 1 }, { shape: "lanyard", main: 0x3c5a8a, accent: 0xf2f2f2 }),
  gear("c_tumbler", "acc", "보온 텀블러", "아침에 담은 커피가 퇴근까지 따뜻하다.", 11, 250, { sp: 25, vit: 2 }, { shape: "tumbler", main: 0x9aa3ad, accent: 0x2a2e36 }),
  gear("c_pedometer", "acc", "만보기", "점심 산책 만 보. 다리가 가벼워진다.", 17, 380, { agi: 3, move: 6 }, { shape: "watch", main: 0xf0d050, accent: 0x2a2e36 }),
  gear("c_gold_card", "acc", "골드 카드 지갑", "포인트 적립은 생명이다.", 34, 1150, { crit: 6, luk: 4, str: 2 }, { shape: "badge", main: 0xe8b830, accent: 0x5a3e22 }),
  gear("c_bonus", "acc", "성과급 봉투", "1년을 버틴 보상. 생각보다 얇지만 든든하다.", 44, 1700, { str: 4, dex: 4, crit: 4 }, { shape: "envelope", main: 0xf2ead3, accent: 0xc83c5a }),
  gear("c_wrist", "acc", "손목 보호대", "마우스 십 년의 훈장. 손끝이 정확해진다.", 30, 1000, { dex: 5, hit: 10 }, { shape: "watch", main: 0x2a3a6a, accent: 0xc8ccd2 }),
  gear("c_coupon", "acc", "사내 카페 쿠폰북", "열 잔 마시면 한 잔 공짜. 도장이 찰수록 머리가 맑아진다.", 35, 1200, { int: 5, sp: 50 }, { shape: "envelope", main: 0xc8a070, accent: 0x6a4a30 }),
  gear("c_lotto", "acc", "로또 한 장", "월요일 아침까지만 부자다. 그래도 혹시 모른다.", 38, 1400, { luk: 7, crit: 5 }, { shape: "namecard", main: 0xf8d8e0, accent: 0xd03a3a }),
];

const KIND_ORDER: Record<GearKind, number> = { weapon: 0, armor: 1, head: 2, acc: 3 };
/** 종류 → 요구 레벨 순 (상점·가방 목록이 이 순서를 그대로 쓴다) */
export const GEAR: readonly GearDef[] = [...GEAR_RAW].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.reqLevel - b.reqLevel);

const shopGearById = (id: string): GearDef | undefined => GEAR.find((g) => g.id === id);
/** 11/15 세트 장비 코드("s032.…")·강화한 상점 장비("w_stamp+3")도 찾는다 (lib/rpg/setGear) */
export const gearById = (id: string): GearDef | undefined => shopGearById(id) ?? extGearById(id, shopGearById);

// ── 포션 (쌓임, 사냥터에서 단축키로 마심) ──

export type PotionDef = {
  id: string;
  name: string;
  desc: string;
  price: number;
  hp?: number;
  sp?: number;
  /** 쓰러지면 자동으로 먹고 HP 50%로 일어난다 (한 판에 1번) */
  revive?: boolean;
  /** 단축키 (부활 쿠키는 자동) */
  key?: string;
  art: IconArt;
};

export const POTIONS: readonly PotionDef[] = [
  { id: "p_coffee", name: "커피", desc: "HP를 150 채우고 독, 화상, 출혈을 풀어요", price: 8, hp: 150, key: "Q", art: { shape: "cup", main: 0x6a4a30, accent: 0xe8d9b0 } },
  { id: "p_energy", name: "에너지드링크", desc: "SP를 60 채우고 둔화, 빙결, 혼란, 침묵을 풀어요", price: 10, sp: 60, key: "E", art: { shape: "can", main: 0x3c8ac8, accent: 0xf0f0f0 } },
  { id: "p_lunchbox", name: "야근 도시락", desc: "HP 400, SP 120을 채우고 상태 이상을 모두 풀어요", price: 30, hp: 400, sp: 120, key: "R", art: { shape: "box", main: 0xc85a3c, accent: 0xf2ead3 } },
  { id: "p_cookie", name: "부활 쿠키", desc: "쓰러지면 저절로 먹고 HP 50%로 일어나요. 한 판에 한 번이에요", price: 60, revive: true, art: { shape: "cookie", main: 0xc89a5a, accent: 0x5a3e22 } },
];

export const potionById = (id: string): PotionDef | undefined => POTIONS.find((p) => p.id === id);
export const POTION_MAX_STACK = 99;
/** 같은 포션을 다시 마실 수 있을 때까지 (ms) */
export const POTION_COOLDOWN_MS = 1200;

// ── 스킬: 갈래 3개 × 단 5개 트리 (저장 형식 2, lib/rpg/skillTree.ts · 규칙은 skillRules.ts) ──
export {
  BRANCH_INFO,
  BRANCHES,
  isActive,
  SKILL_FX,
  SKILL_IDS,
  skillById,
  skillMods,
  SKILLS,
  TIER_GATES,
  TIERS,
  type BranchId,
  type BranchInfo,
  type SkillDef,
  type SkillId,
  type SkillKind,
  type SkillMods,
} from "./skillTree";
export const HOTBAR_SIZE = 6;

// ── 난이도 ──

export const DIFFICULTIES = ["easy", "normal", "hard", "hell"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export type DifficultyDef = {
  id: Difficulty;
  name: string;
  /** 권장 레벨 */
  recLevel: number;
  /** 몬스터 레벨 (명중·회피 계산) */
  monsterLevel: number;
  hpMul: number;
  atkMul: number;
  defMul: number;
  expMul: number;
  /** 한 판 최대 포인트 (사냥터 / 미니게임) */
  huntPoints: number;
  miniPoints: number;
  /** 미니게임 한 판 최대 EXP */
  miniExp: number;
  /**
   * 드롭 확률 (굴림 1번당). 43번에서 0.15~0.3 → 0.08~0.15, 11/12에 다시 절반쯤(0.04~0.07): 장비·포션이 너무 잘 나왔다
   */
  dropChance: number;
  /** 우두머리를 잡았을 때 장비 확률 (11/12: 예전엔 확정, 0.3~0.2 → 이번에 절반: 0.15~0.1. 11/14: 다 깨지 않아도 잡는 순간 정해진다) */
  bossDropChance: number;
  /** 다 깼을 때 기간제 코디(캐릭터 꾸미기 하루권)가 나올 확률 — 아주 가끔. 서버가 계정 가방에 넣는다 */
  cosmeticChance: number;
  /** 드롭 장비의 요구 레벨 상한 */
  dropMaxLevel: number;
};

// 11/17 지옥 EXP 배율 11 → 4: 지옥 사냥터 한 판이 열리는 레벨에서 약 3레벨씩 올려 줬다(40→50을 3~4판에). 이제 한 판 약 1레벨 —
// 보통·어려움과 흐름을 맞추고, 레벨 30에 어려움(Lv.22 사냥터)을 도는 것보다 조금 낫게. 초월 EXP는 endgame TRANSCEND_EXP_MUL로 그대로 맞춘다
export const DIFFS: Record<Difficulty, DifficultyDef> = {
  easy: { id: "easy", name: "쉬움", recLevel: 1, monsterLevel: 3, hpMul: 1, atkMul: 1, defMul: 1, expMul: 1, huntPoints: 20, miniPoints: 12, miniExp: 40, dropChance: 0.04, bossDropChance: 0.15, cosmeticChance: 0.006, dropMaxLevel: 8 },
  normal: { id: "normal", name: "보통", recLevel: 8, monsterLevel: 12, hpMul: 2.6, atkMul: 2.3, defMul: 2.5, expMul: 2.6, huntPoints: 35, miniPoints: 20, miniExp: 90, dropChance: 0.05, bossDropChance: 0.135, cosmeticChance: 0.009, dropMaxLevel: 18 },
  hard: { id: "hard", name: "어려움", recLevel: 18, monsterLevel: 24, hpMul: 6, atkMul: 4.6, defMul: 5, expMul: 5.5, huntPoints: 55, miniPoints: 30, miniExp: 180, dropChance: 0.06, bossDropChance: 0.12, cosmeticChance: 0.012, dropMaxLevel: 30 },
  hell: { id: "hell", name: "지옥", recLevel: 30, monsterLevel: 38, hpMul: 13, atkMul: 8.5, defMul: 9, expMul: 4, huntPoints: 80, miniPoints: 45, miniExp: 320, dropChance: 0.07, bossDropChance: 0.1, cosmeticChance: 0.015, dropMaxLevel: 50 },
};
/** 11/18 별자리 잇기 판당 포인트 (곤충 채집은 DIFFS.miniPoints 그대로, 별자리만 약 1.5배) */
export const STARS_POINTS: Record<Difficulty, number> = { easy: 18, normal: 30, hard: 45, hell: 65 };


// ── 몬스터 ──

export type MonsterBehavior =
  | "chase" // 쫓아와서 몸통 박치기
  | "dash" // 잠깐 멈췄다가 돌진
  | "wander" // 방향을 자꾸 바꾼다
  | "ranged" // 떨어져서 쏜다
  | "explode" // 붙으면 터진다
  | "split" // 죽으면 둘로 갈라진다
  | "blink" // 사라졌다 나타난다
  | "boss";

export type MonsterId =
  | "scope_creep"
  | "endless_meeting"
  | "tech_debt_slime"
  | "already_exists"
  | "req_change"
  | "merge_conflict"
  | "conflict_shard"
  | "server_bill"
  | "opposing_lead"
  | "legacy_golem"
  | "burnout_wraith"
  | "prod_dragon"
  // 40번 테마 사냥터 (출근길 지하철·헬스장·도서관·장바구니 정글·방학 숙제 사막·12월 31일 밤 축제장·회식 3차 우두머리)
  | "rush_commuter"
  | "phone_zombie"
  | "backpack_turtle"
  | "express_train"
  | "dumbbell_imp"
  | "protein_shaker"
  | "treadmill_ghost"
  | "membership_titan"
  | "flying_book"
  | "night_owl"
  | "eraser_crumb"
  | "eraser_bit"
  | "exam_paper"
  | "sale_tag"
  | "impulse_vine"
  | "runaway_cart"
  | "black_friday"
  | "diary_mummy"
  | "essay_cactus"
  | "sand_worm"
  | "homework_sphinx"
  | "firecracker_kid"
  | "resolution_card"
  | "countdown_clock"
  | "party_popper"
  | "midnight_bell"
  | "endless_toast"
  // 11/15 지옥 40~50대 사냥터 (분기 마감 전날 밤·구조조정 발표 날)
  | "afterglow_monitor"
  | "night_rider"
  | "pending_binder"
  | "pending_sheet"
  | "drowsiness"
  | "quarterly_report"
  | "one_on_one"
  | "desk_box"
  | "standby_shadow"
  | "hr_chair"
  // 11/15 야근 빌딩 지하 서버실 (lib/rpg/serverRoom.ts)
  | SvMonsterId
  // 11/15 야근 빌딩 끝없는 회의실 (lib/rpg/towerThemes/meetingRoom.ts)
  | MtMonsterId
  // 11/15 야근 빌딩 옥상 정원 폭풍·임원층 (lib/rpg/towerThemes/rooftop.ts·exec.ts)
  | RfMonsterId
  | ExMonsterId
  // 11/15 야근 빌딩 지하 주차장·구내식당 (lib/rpg/towerThemes/parking.ts·cafeteria.ts)
  | PkMonsterId
  | CfMonsterId
  // 12/5 달물결 심해 침몰한 회사 유람선 (lib/deep/shipMonsters.ts)
  | DsMonsterId
  // 12/5 달물결 심해 산호 미로 (lib/deep/coralMonsters.ts)
  | DcMonsterId
  // 12/5 달물결 심해 해구의 결재권자 (lib/deep/trenchMonsters.ts)
  | DtMonsterId
  // 12/5 달물결 심해 심해 잠수 (lib/deep/diveMonsters.ts)
  | DvMonsterId;

export type MonsterDef = {
  id: MonsterId;
  name: string;
  desc: string;
  /** 쉬움 기준 */
  hp: number;
  atk: number;
  def: number;
  /** px/s */
  speed: number;
  exp: number;
  behavior: MonsterBehavior;
  /** 몸 크기 (픽셀, 스프라이트 한 변) */
  size: number;
  color: number;
  accent: number;
  /** 쓰러지면 이것 n마리로 갈라진다 (서버 출현 상한도 같이 센다) */
  split?: { id: MonsterId; n: number };
  /** 갈라진 조각처럼 웨이브 마릿수에 들지 않는 졸개 */
  minion?: boolean;
  /** 11/15 살아 있는 동안 자기를 이만큼까지 복사한다 (서버 출현 상한에 더한다 — 엑셀 매크로) */
  clones?: number;
  /** 11/15 쓰러지면 최근에 쓰러진 몬스터를 이만큼까지 되살린다 (서버 출현 상한에 더한다 — 백업 테이프) */
  revive?: number;
  // ── 2번 공격 패턴 (combat feel 담당 구역 — lib/rpg/patterns.ts) ──
  /**
   * 공격 패턴 이름 (PATTERNS: bite·slam·charge·aimed_shot·fan_volley·self_destruct·ambush·nova·rain·cross·breath).
   * 없으면 behavior마다 기본 패턴 (BEHAVIOR_PATTERNS). 예: patterns: ["bite", "charge"]
   */
  patterns?: PatternId[];
  /** 우두머리 단계: HP 문턱마다 붙는 패턴 (없으면 DEFAULT_BOSS_PHASES — 70% 돌진·충격파, 35% 낙하·십자) */
  phases?: BossPhase[];
};

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  scope_creep: { id: "scope_creep", name: "추가 업무", desc: "\"이것만 하나 더\"가 조금씩, 아주 조금씩 불어난다.", hp: 40, atk: 7, def: 0, speed: 34, exp: 6, behavior: "chase", size: 14, color: 0x8ac85a, accent: 0x3a5a28 },
  endless_meeting: { id: "endless_meeting", name: "끝없는 회의", desc: "끝날 듯 끝나지 않는다. 느리지만 질기다.", hp: 90, atk: 6, def: 3, speed: 20, exp: 10, behavior: "chase", size: 16, color: 0x9aa3ad, accent: 0x4a4f58 },
  tech_debt_slime: { id: "tech_debt_slime", name: "미룬 일 슬라임", desc: "\"내일부터\"라고 미뤄 둘수록 끈적해진다.", hp: 70, atk: 8, def: 2, speed: 26, exp: 9, behavior: "chase", size: 14, color: 0x6a8a3c, accent: 0x2e3e1a },
  already_exists: { id: "already_exists", name: "\"그거 해 봤는데\" 유령", desc: "나타났다 사라지며 의욕을 빨아먹는다.", hp: 55, atk: 9, def: 0, speed: 40, exp: 11, behavior: "blink", size: 14, color: 0xd9dccf, accent: 0x6a6e78 },
  req_change: { id: "req_change", name: "오락가락 지시", desc: "아침 지시와 저녁 지시가 다르다. 어디로 갈지 아무도 모른다.", hp: 50, atk: 10, def: 1, speed: 52, exp: 10, behavior: "wander", size: 12, color: 0xe07a2a, accent: 0x6a3010 },
  merge_conflict: { id: "merge_conflict", name: "겹친 약속", desc: "쓰러뜨리면 둘로 갈라진다. 둘 다 가야 한다.", hp: 80, atk: 9, def: 2, speed: 30, exp: 12, behavior: "split", size: 15, color: 0xc83c5a, accent: 0x3c8ac8, split: { id: "conflict_shard", n: 2 } },
  conflict_shard: { id: "conflict_shard", name: "반쪽 약속", desc: "갈라진 약속 조각.", hp: 25, atk: 6, def: 0, speed: 46, exp: 3, behavior: "chase", size: 9, color: 0xc83c5a, accent: 0x3c8ac8, minion: true },
  server_bill: { id: "server_bill", name: "카드값 폭탄", desc: "다가와서 터진다. 청구서는 늘 갑자기 온다.", hp: 35, atk: 22, def: 0, speed: 44, exp: 9, behavior: "explode", size: 13, color: 0x3a3f4a, accent: 0xe84040 },
  opposing_lead: { id: "opposing_lead", name: "잔소리 부장님", desc: "\"그게 돈이 돼?\" 거리를 두고 잔소리를 던진다.", hp: 160, atk: 11, def: 4, speed: 28, exp: 24, behavior: "ranged", size: 16, color: 0x5a6a8a, accent: 0xe8d9b0 },
  legacy_golem: { id: "legacy_golem", name: "서류 더미 골렘", desc: "10년 치 서류가 뭉쳐 일어났다. 단단하고 무겁다.", hp: 260, atk: 15, def: 8, speed: 18, exp: 30, behavior: "dash", size: 20, color: 0x8a7a5a, accent: 0x4a3e2a },
  burnout_wraith: { id: "burnout_wraith", name: "월요병 망령", desc: "닿기만 해도 기운이 빠진다.", hp: 120, atk: 14, def: 2, speed: 38, exp: 22, behavior: "blink", size: 16, color: 0x5a3e8a, accent: 0xc8a0e8 },
  prod_dragon: { id: "prod_dragon", name: "칼퇴 방해 드래곤", desc: "금요일 저녁 6시, 퇴근 5분 전에 깨어난다.", hp: 1400, atk: 20, def: 6, speed: 24, exp: 220, behavior: "boss", size: 32, color: 0xa83c3c, accent: 0xffb040 },

  // ── 출근길 지하철 ──
  rush_commuter: { id: "rush_commuter", name: "밀치는 출근 인파", desc: "\"내릴게요!\" 소리와 함께 어깨부터 들어온다.", hp: 48, atk: 8, def: 1, speed: 38, exp: 7, behavior: "chase", size: 14, color: 0x34405a, accent: 0xd8c8a8 },
  phone_zombie: { id: "phone_zombie", name: "폰만 보는 좀비", desc: "고개를 숙인 채 아무 데로나 걷는다. 앞을 안 본다.", hp: 60, atk: 9, def: 1, speed: 30, exp: 8, behavior: "wander", size: 14, color: 0x7a8a6a, accent: 0x7ad0f0 },
  backpack_turtle: { id: "backpack_turtle", name: "백팩 거북이", desc: "뒤돌 때마다 등에 멘 가방이 휘두르는 망치가 된다.", hp: 85, atk: 12, def: 4, speed: 22, exp: 11, behavior: "dash", size: 16, color: 0x5a8a4a, accent: 0xc87a3a },
  express_train: { id: "express_train", name: "지각 직전 급행열차", desc: "8시 59분, 문이 닫히기 직전에 달려든다. 화날수록 칸이 늘어난다.", hp: 520, atk: 14, def: 4, speed: 22, exp: 64, behavior: "boss", size: 36, color: 0x3a9a8a, accent: 0xf0d050 },

  // ── 새해 다짐 헬스장 ──
  dumbbell_imp: { id: "dumbbell_imp", name: "3일차 아령", desc: "1월 3일에 구석으로 밀려난 아령. 서운해서 쫓아온다.", hp: 55, atk: 9, def: 2, speed: 34, exp: 7, behavior: "chase", size: 13, color: 0x5a5f6a, accent: 0xd04a4a },
  protein_shaker: { id: "protein_shaker", name: "흔들린 프로틴", desc: "너무 흔들어서 뚜껑이 곧 날아간다.", hp: 40, atk: 20, def: 0, speed: 42, exp: 8, behavior: "explode", size: 13, color: 0xe8e0d0, accent: 0x8a5ac8 },
  treadmill_ghost: { id: "treadmill_ghost", name: "안 쓴 회원권 유령", desc: "결제만 하고 한 번도 안 온 회원권. 보였다 안 보였다 한다.", hp: 65, atk: 10, def: 0, speed: 40, exp: 10, behavior: "blink", size: 14, color: 0xc8f0e8, accent: 0x3a8a7a },
  membership_titan: { id: "membership_titan", name: "1년 회원권 거인", desc: "1월 1일에 끊은 1년 회원권의 원한. 아령을 불러 모은다.", hp: 600, atk: 15, def: 5, speed: 20, exp: 72, behavior: "boss", size: 36, color: 0xd8885a, accent: 0x2a2e48 },

  // ── 시험 전날 도서관 ──
  flying_book: { id: "flying_book", name: "펄럭이는 전공책", desc: "한 번도 안 편 전공책이 드디어 펼쳐졌다. 정신없이 날아다닌다.", hp: 45, atk: 10, def: 1, speed: 54, exp: 9, behavior: "wander", size: 13, color: 0x8a3a3a, accent: 0xf2ead3 },
  night_owl: { id: "night_owl", name: "밤샘 올빼미", desc: "\"딱 한 장만 더…\" 멀리서 요점 정리 쪽지를 던진다.", hp: 90, atk: 11, def: 2, speed: 28, exp: 14, behavior: "ranged", size: 15, color: 0x7a5a3a, accent: 0xffd04a },
  eraser_crumb: { id: "eraser_crumb", name: "지우개 똥 뭉치", desc: "밤새 지운 흔적. 때리면 가루로 흩어진다.", hp: 75, atk: 9, def: 2, speed: 30, exp: 11, behavior: "split", size: 15, color: 0xe88a9a, accent: 0x5a8ac8, split: { id: "eraser_bit", n: 2 } },
  eraser_bit: { id: "eraser_bit", name: "지우개 가루", desc: "흩어진 지우개 가루.", hp: 22, atk: 6, def: 0, speed: 48, exp: 3, behavior: "chase", size: 9, color: 0xe88a9a, accent: 0x5a8ac8, minion: true },
  exam_paper: { id: "exam_paper", name: "빨간 줄 시험지", desc: "내일 볼 시험지가 미리 와서 채점부터 한다. 화날수록 빨간 줄이 늘어난다.", hp: 700, atk: 16, def: 5, speed: 22, exp: 110, behavior: "boss", size: 36, color: 0xf2ead3, accent: 0xd03030 },

  // ── 장바구니 정글 ──
  sale_tag: { id: "sale_tag", name: "1+1 스티커", desc: "붙는 순간 필요 없던 물건이 두 개가 된다. 작고 빠르다.", hp: 38, atk: 9, def: 0, speed: 50, exp: 7, behavior: "chase", size: 11, color: 0xf0d040, accent: 0xd03030 },
  impulse_vine: { id: "impulse_vine", name: "충동구매 덩굴", desc: "\"오늘만 이 가격\" 씨앗을 멀리서 쏜다.", hp: 95, atk: 11, def: 3, speed: 20, exp: 13, behavior: "ranged", size: 16, color: 0x3a8a3a, accent: 0xf080b0 },
  runaway_cart: { id: "runaway_cart", name: "폭주 카트", desc: "바퀴 하나가 고장 난 카트. 멈췄다가 갑자기 돌진한다.", hp: 110, atk: 14, def: 5, speed: 24, exp: 14, behavior: "dash", size: 17, color: 0xb0b8c0, accent: 0xd03030 },
  black_friday: { id: "black_friday", name: "블랙 프라이데이 쇼핑백", desc: "\"전 품목 90%\" 문구로 정신을 빼놓는 거대한 쇼핑백.", hp: 760, atk: 17, def: 6, speed: 21, exp: 120, behavior: "boss", size: 38, color: 0x2a2a30, accent: 0xf0c040 },

  // ── 방학 숙제 사막 ──
  diary_mummy: { id: "diary_mummy", name: "밀린 그림일기 미라", desc: "한 달 치 일기를 하루에 쓰다 붕대가 됐다. 질기다.", hp: 140, atk: 12, def: 4, speed: 24, exp: 16, behavior: "chase", size: 16, color: 0xe8dcc0, accent: 0x6a5a3a },
  essay_cactus: { id: "essay_cactus", name: "독후감 선인장", desc: "읽지도 않은 책의 독후감. 가시 돋친 문장을 쏜다.", hp: 110, atk: 13, def: 3, speed: 18, exp: 15, behavior: "ranged", size: 16, color: 0x4a9a4a, accent: 0xf0e0a0 },
  sand_worm: { id: "sand_worm", name: "탐구 보고서 모래벌레", desc: "모래 속으로 숨었다가 발밑에서 튀어나온다.", hp: 100, atk: 14, def: 2, speed: 36, exp: 15, behavior: "blink", size: 16, color: 0xc8a060, accent: 0x8a4a2a },
  homework_sphinx: { id: "homework_sphinx", name: "개학 전날 스핑크스", desc: "\"숙제는 다 했니?\" 대답을 못 하면 지나갈 수 없다.", hp: 1300, atk: 19, def: 7, speed: 22, exp: 200, behavior: "boss", size: 38, color: 0xd8b060, accent: 0x3a5aa8 },

  // ── 12월 31일 밤 축제장 ──
  firecracker_kid: { id: "firecracker_kid", name: "성급한 폭죽", desc: "자정까지 못 참고 먼저 터지러 온다.", hp: 40, atk: 22, def: 0, speed: 46, exp: 9, behavior: "explode", size: 12, color: 0xd03a3a, accent: 0xf0d050 },
  resolution_card: { id: "resolution_card", name: "작심삼일 다짐 카드", desc: "올해도 썼던 그 다짐. 나타났다 사라지길 반복한다.", hp: 110, atk: 13, def: 2, speed: 38, exp: 18, behavior: "blink", size: 15, color: 0xf2ead3, accent: 0x3a6ac8 },
  countdown_clock: { id: "countdown_clock", name: "카운트다운 시계", desc: "10초 남았을 때 가장 빠르다. 째깍째깍 돌진한다.", hp: 180, atk: 16, def: 6, speed: 22, exp: 22, behavior: "dash", size: 18, color: 0xc8a050, accent: 0x2a2e48 },
  party_popper: { id: "party_popper", name: "고깔모자 파티꾼", desc: "멀리서 꽃가루 폭탄을 쏜다. 신났다.", hp: 120, atk: 14, def: 3, speed: 28, exp: 20, behavior: "ranged", size: 15, color: 0x8a4ac8, accent: 0xf0d050 },
  midnight_bell: { id: "midnight_bell", name: "제야의 종 대마왕", desc: "자정에 서른세 번 울린다. 한 번 울릴 때마다 한 해의 후회가 쏟아진다.", hp: 1700, atk: 21, def: 7, speed: 20, exp: 250, behavior: "boss", size: 40, color: 0xb07a3a, accent: 0xf0d050 },

  // ── 회식 3차 우두머리 ──
  endless_toast: { id: "endless_toast", name: "끝나지 않는 건배사", desc: "\"마지막으로 한마디만\"이 한 시간째. 잔을 들 때마다 졸개가 늘어난다.", hp: 1500, atk: 20, def: 6, speed: 22, exp: 230, behavior: "boss", size: 36, color: 0x3a8a4a, accent: 0xf2ead3 },

  // ── 분기 마감 전날 밤 (11/15) ──
  afterglow_monitor: { id: "afterglow_monitor", name: "꺼지지 않는 모니터", desc: "화면 보호기는 퇴근하지 않는다. 불이 켜져 있을 땐 흐릿하지만, 소등되면 이것만 또렷하게 빛난다.", hp: 130, atk: 15, def: 2, speed: 40, exp: 24, behavior: "blink", size: 16, color: 0x2a2e38, accent: 0x7af0ff },
  night_rider: { id: "night_rider", name: "야식 배달 오토바이", desc: "\"문 앞에 두고 갈게요!\" 잠깐 멈칫하더니 헤드라이트를 켜고 달려든다.", hp: 170, atk: 18, def: 5, speed: 30, exp: 26, behavior: "dash", size: 18, color: 0xd8402a, accent: 0xf0d050 },
  pending_binder: { id: "pending_binder", name: "결재 대기 서류철", desc: "부장님 책상 위에서 석 달째 기다린 서류철. 쓰러뜨리면 반려된 서류 세 장이 흩어진다.", hp: 150, atk: 14, def: 4, speed: 26, exp: 22, behavior: "split", size: 17, color: 0x3a5a9a, accent: 0xf2ead3, split: { id: "pending_sheet", n: 3 } },
  pending_sheet: { id: "pending_sheet", name: "반려된 서류", desc: "빨간 줄이 그어진 서류 한 장. 얇지만 베이면 아프다.", hp: 30, atk: 9, def: 0, speed: 52, exp: 4, behavior: "chase", size: 10, color: 0xf2ead3, accent: 0xc83c3c, minion: true },
  drowsiness: { id: "drowsiness", name: "새벽 2시의 졸음", desc: "소리 없이 다가와 어깨에 기댄다. 닿으면 눈꺼풀이 무거워져 발이 느려진다.", hp: 120, atk: 13, def: 2, speed: 36, exp: 20, behavior: "chase", size: 15, color: 0x6a5a9a, accent: 0xc8c0f0 },
  quarterly_report: {
    id: "quarterly_report",
    name: "분기 실적 보고서",
    desc: "숫자가 맞을 때까지 잠들지 않는 보고서. 맞을 때마다 그래프가 꺾이고, 불이 꺼지면 어둠 속에서 하락 그래프를 내리꽂는다.",
    hp: 1800,
    atk: 22,
    def: 8,
    speed: 22,
    exp: 280,
    behavior: "boss",
    size: 38,
    color: 0xf2f2ee,
    accent: 0x3a7ad0,
    patterns: ["bite", "fan_volley", "slam", "cross"],
    phases: [
      { below: 0.75, add: ["charge", "rain"], haste: 0.85, label: "하향 조정에 들어간다!" },
      { below: 0.5, add: ["nova", "ambush"], haste: 0.72, label: "숫자를 다시 맞춘다!" },
      { below: 0.25, add: ["breath"], haste: 0.58, label: "최종_진짜최종_v3!" },
    ],
  },

  // ── 구조조정 발표 날 (11/15) ──
  one_on_one: { id: "one_on_one", name: "개인 면담 호출", desc: "\"잠깐 회의실로 올래요?\" 멀리서 호출 쪽지를 날린다. 쪽지는 서류 폭풍을 타고 휘어 온다.", hp: 140, atk: 16, def: 3, speed: 30, exp: 26, behavior: "ranged", size: 15, color: 0xe8e0c8, accent: 0x3a6ac8 },
  desk_box: { id: "desk_box", name: "빈 책상 박스", desc: "짐을 다 싸고 남은 박스. 굴러와서 터지며 스테이플러·머그컵을 흩뿌린다. 폭풍에 실려 오면 더 빠르다.", hp: 60, atk: 26, def: 0, speed: 46, exp: 14, behavior: "explode", size: 14, color: 0xc89a5a, accent: 0x5a3e22 },
  standby_shadow: { id: "standby_shadow", name: "대기발령 그림자", desc: "자리는 있는데 일이 없다. 보였다 사라졌다 하다가 등 뒤에서 나타난다.", hp: 150, atk: 17, def: 2, speed: 42, exp: 26, behavior: "blink", size: 16, color: 0x2a2a34, accent: 0x9a9ab0 },
  hr_chair: {
    id: "hr_chair",
    name: "인사위원장",
    desc: "\"회사의 결정을 존중해 주세요.\" 서류 폭풍이 불면 바람 아래쪽에 명단을 내리꽂는다. 화날수록 폭풍이 도중에 방향을 바꾼다.",
    hp: 2100,
    atk: 24,
    def: 9,
    speed: 22,
    exp: 320,
    behavior: "boss",
    size: 40,
    color: 0x2a2e3a,
    accent: 0xc83c3c,
    patterns: ["bite", "fan_volley", "slam", "aimed_shot"],
    phases: [
      { below: 0.75, add: ["cross", "charge"], haste: 0.85, label: "인사 평가를 시작한다!" },
      { below: 0.5, add: ["rain", "nova"], haste: 0.72, label: "명단을 펼친다!" },
      { below: 0.25, add: ["breath", "ambush"], haste: 0.56, label: "최종 통보!" },
    ],
  },
  // ── 11/15 야근 빌딩 지하 서버실 (lib/rpg/serverRoom.ts) ──
  ...SV_MONSTERS,
  // ── 11/15 야근 빌딩 끝없는 회의실 (lib/rpg/towerThemes/meetingRoom.ts) ──
  ...MT_MONSTERS,
  // ── 11/15 야근 빌딩 옥상 정원 폭풍·임원층 (lib/rpg/towerThemes/rooftop.ts·exec.ts) ──
  ...RF_MONSTERS,
  ...EX_MONSTERS,
  // ── 11/15 야근 빌딩 지하 주차장·구내식당 (lib/rpg/towerThemes/parking.ts·cafeteria.ts) ──
  ...PK_MONSTERS,
  ...CF_MONSTERS,
  // ── 12/5 달물결 심해 침몰한 회사 유람선 (lib/deep/shipMonsters.ts) ──
  ...DS_MONSTERS,
  // ── 12/5 달물결 심해 산호 미로 (lib/deep/coralMonsters.ts) ──
  ...DC_MONSTERS,
  // ── 12/5 달물결 심해 해구의 결재권자 (lib/deep/trenchMonsters.ts) ──
  ...DT_MONSTERS,
  // ── 12/5 달물결 심해 심해 잠수 (lib/deep/diveMonsters.ts) ──
  ...DV_MONSTERS,
};

export const MONSTER_IDS = Object.keys(MONSTERS) as MonsterId[];

// ── 사냥터 (40번: 난이도마다 두 곳 이상, 캐릭터 레벨로 차례로 열린다) ──

export const ZONE_IDS = [
  "meeting-room",
  "subway",
  "gym",
  "legacy-forest",
  "library",
  "cart-jungle",
  "deadline-swamp",
  "homework-desert",
  "burnout-abyss",
  "new-year-eve",
  "quarter-close",
  "layoff-day",
] as const;
/** 11/15 야근 빌딩 전용 테마 (사냥터 고르기·함께 사냥 방·판 시작 입력에는 없다 — lib/rpg/tower TOWER_THEMES가 층마다 고른다) */
export const TOWER_ZONE_IDS = ["server-room", "mt_meeting", "rf_rooftop", "ex_exec", "pk_parking", "cf_cafeteria"] as const;
export type TowerZoneId = (typeof TOWER_ZONE_IDS)[number];
export const isTowerZoneId = (v: unknown): v is TowerZoneId => typeof v === "string" && (TOWER_ZONE_IDS as readonly string[]).includes(v);
/** 사냥터 id (보통 사냥터 + 야근 빌딩 전용 테마). isZoneId는 보통 사냥터만 */
export type ZoneId = (typeof ZONE_IDS)[number] | TowerZoneId;

export type ZoneDef = {
  /** 사냥터 id = 함께 사냥 방 id에 쓰는 영문 이름 (`hunt:{slug}:{difficulty}`). 처음 네 곳은 예전 이름 그대로 */
  id: ZoneId;
  difficulty: Difficulty;
  slug: ZoneId;
  name: string;
  desc: string;
  /** 이 레벨부터 갈 수 있다 */
  unlockLevel: number;
  /** 같은 난이도 안에서 몬스터 체력·공격력·EXP 배율 (뒤에 열리는 곳이 조금 더 세고 보상도 조금 더) */
  power: number;
  /** 지형 기믹 (로비 카드·입장 안내) */
  gimmick: { name: string; desc: string };
  /** 일반 웨이브에 나오는 몬스터 */
  pool: MonsterId[];
  /** 마지막 웨이브 우두머리 */
  boss: MonsterId;
  /** 11/15 야근 빌딩 테마의 정예 (정예가 굴려지면 웨이브 한 자리가 이것으로 바뀐다) */
  elite?: MonsterId;
  /** 11/15 야근 빌딩 테마의 중간 우두머리 (끝없는 회의실: 블록 3층째 둘째 웨이브 정예 자리 — lib/rpg/towerThemes) */
  mid?: MonsterId;
  /** 11/15 야근 빌딩 테마: 그 판에서 다시 올 때마다 바뀌는 판 이름·설명 (첫 번째·두 번째 … 마지막 것이 계속) */
  visits?: readonly { name: string; desc: string }[];
  /** 우두머리가 화날 때(체력 60%·30%)마다 불러내는 졸개. 서버 출현 상한에 2번 몫이 더해진다 */
  summon: { id: MonsterId; n: number };
  /** 이 사냥터에서 더 잘 나오는 장비 (드롭 장비 굴림에서 가중치 ×3) */
  favor: string[];
  waves: number;
  timeLimitSec: number;
  /** 로비 카드·지도 바탕색: 바닥 두 색, 장식 색 */
  floor: [number, number];
  deco: number;
};

const TIER_WAVES: Record<Difficulty, { waves: number; timeLimitSec: number }> = {
  easy: { waves: 4, timeLimitSec: 150 },
  normal: { waves: 5, timeLimitSec: 180 },
  hard: { waves: 6, timeLimitSec: 210 },
  hell: { waves: 7, timeLimitSec: 240 },
};

const zone = (z: Omit<ZoneDef, "slug" | "waves" | "timeLimitSec">): ZoneDef => ({ ...z, slug: z.id, ...TIER_WAVES[z.difficulty] });

export const HUNT_ZONES: Record<ZoneId, ZoneDef> = {
  "meeting-room": zone({
    id: "meeting-room",
    difficulty: "easy",
    name: "월요일 회의실",
    desc: "새 다짐이 처음으로 반대에 부딪히는 곳.",
    unlockLevel: 1,
    power: 1,
    gimmick: { name: "발표 조명", desc: "천천히 움직이는 프로젝터 조명 안에 서 있으면 HP가 회복돼요." },
    pool: ["scope_creep", "endless_meeting", "req_change"],
    boss: "opposing_lead",
    summon: { id: "scope_creep", n: 2 },
    favor: ["w_ruler", "h_headset"],
    floor: [0x3a3830, 0x34322b],
    deco: 0x8a7a5a,
  }),
  subway: zone({
    id: "subway",
    difficulty: "easy",
    name: "출근길 지하철",
    desc: "8시 40분, 한 칸에 이백 명. 내릴 역은 아직 멀었다.",
    unlockLevel: 3,
    power: 1.15,
    gimmick: { name: "문이 열립니다", desc: "역에 설 때마다 문이 열리고 인파가 밀려 들어와요. 문 앞에 있으면 밀려나요. 문 위 불이 깜빡이면 비켜서요." },
    pool: ["rush_commuter", "phone_zombie", "backpack_turtle", "scope_creep"],
    boss: "express_train",
    summon: { id: "rush_commuter", n: 2 },
    favor: ["c_earphones", "h_cap"],
    floor: [0x8a8f98, 0x7a8088],
    deco: 0x3a9a8a,
  }),
  gym: zone({
    id: "gym",
    difficulty: "easy",
    name: "새해 다짐 헬스장",
    desc: "1월 2일엔 줄을 섰는데, 1월 4일부터 텅 비었다.",
    unlockLevel: 5,
    power: 1.3,
    gimmick: { name: "러닝머신 컨베이어", desc: "러닝머신 위에서는 몸이 한쪽으로 끌려가요. 화살표가 깜빡이면 방향이 바뀌어요." },
    pool: ["dumbbell_imp", "protein_shaker", "treadmill_ghost", "req_change"],
    boss: "membership_titan",
    summon: { id: "dumbbell_imp", n: 2 },
    favor: ["c_smartwatch", "a_hoodie"],
    floor: [0x3a3f48, 0x30353e],
    deco: 0xd8885a,
  }),
  "legacy-forest": zone({
    id: "legacy-forest",
    difficulty: "normal",
    name: "야근 사무실",
    desc: "아무도 손대지 못한 서류가 나무처럼 쌓여 있다. 칸막이 사이로 길을 찾아야 한다.",
    unlockLevel: 8,
    power: 1,
    gimmick: { name: "칸막이 미로·엘리베이터", desc: "책상 칸막이가 미로처럼 길을 막아요. 한쪽 끝 엘리베이터에 타면 반대편 엘리베이터로 순간 이동해요." },
    pool: ["tech_debt_slime", "already_exists", "merge_conflict", "req_change", "scope_creep"],
    boss: "legacy_golem",
    summon: { id: "tech_debt_slime", n: 2 },
    favor: ["w_keyboard", "a_flannel"],
    floor: [0x2c3a2a, 0x283524],
    deco: 0x55704f,
  }),
  library: zone({
    id: "library",
    difficulty: "normal",
    name: "시험 전날 도서관",
    desc: "열람실 불이 하나둘 꺼진다. 아직 1단원도 못 봤다.",
    unlockLevel: 11,
    power: 1.15,
    gimmick: { name: "정전", desc: "가끔 불이 나가서 내 주변만 보여요. 불빛이 깜빡이면 곧 꺼져요." },
    pool: ["flying_book", "night_owl", "eraser_crumb", "already_exists"],
    boss: "exam_paper",
    summon: { id: "flying_book", n: 2 },
    favor: ["h_headset", "c_ide_ring"],
    floor: [0x5a3e2e, 0x4e3628],
    deco: 0xe8c070,
  }),
  "cart-jungle": zone({
    id: "cart-jungle",
    difficulty: "normal",
    name: "장바구니 정글",
    desc: "\"구경만 할게요\"라고 들어왔다가 길을 잃은 쇼핑몰.",
    unlockLevel: 14,
    power: 1.3,
    gimmick: { name: "충동구매 덩굴밭", desc: "덩굴밭에 들어가면 발이 묶여 느려져요. 덩굴은 숨을 쉬듯 커졌다 작아져요." },
    pool: ["sale_tag", "impulse_vine", "runaway_cart", "server_bill"],
    boss: "black_friday",
    summon: { id: "sale_tag", n: 3 },
    favor: ["w_duck", "a_laptop_bag"],
    floor: [0x2e5a34, 0x284e2e],
    deco: 0xf080b0,
  }),
  "deadline-swamp": zone({
    id: "deadline-swamp",
    difficulty: "hard",
    name: "결재 늪",
    desc: "올린 결재는 돌아오지 않고, 발을 디딜수록 일정이 가라앉는다.",
    unlockLevel: 18,
    power: 1,
    gimmick: { name: "끓는 늪", desc: "늪에 들어가면 느려져요. 거품이 크게 일면 곧 끓어올라 안에 있는 모두가 다쳐요." },
    pool: ["merge_conflict", "server_bill", "opposing_lead", "legacy_golem", "tech_debt_slime"],
    boss: "prod_dragon",
    summon: { id: "tech_debt_slime", n: 2 },
    favor: ["w_legacy_axe", "a_standing_desk"],
    floor: [0x26302e, 0x222a28],
    deco: 0x4a6a5a,
  }),
  "homework-desert": zone({
    id: "homework-desert",
    difficulty: "hard",
    name: "방학 숙제 사막",
    desc: "개학까지 사흘. 한 달 치 숙제가 모래처럼 쌓여 있다.",
    unlockLevel: 22,
    power: 1.15,
    gimmick: { name: "모래 폭풍", desc: "모래 폭풍이 불면 앞이 흐려지고 바람 부는 쪽으로 밀려요. 지평선이 흔들리면 곧 불어요." },
    pool: ["diary_mummy", "essay_cactus", "sand_worm", "server_bill"],
    boss: "homework_sphinx",
    summon: { id: "diary_mummy", n: 2 },
    favor: ["c_mug", "w_monitor_arm"],
    floor: [0xd8b878, 0xc8a868],
    deco: 0x8a6a3a,
  }),
  "burnout-abyss": zone({
    id: "burnout-abyss",
    difficulty: "hell",
    name: "회식 3차",
    desc: "모든 다짐이 마지막으로 무너지는 곳. 아무도 먼저 못 일어난다.",
    unlockLevel: 30,
    power: 1,
    gimmick: { name: "미끄러운 바닥", desc: "엎질러진 술 웅덩이에서는 미끄러져서 멈추기 어려워요." },
    pool: ["burnout_wraith", "server_bill", "legacy_golem", "already_exists", "opposing_lead", "merge_conflict"],
    boss: "endless_toast",
    summon: { id: "burnout_wraith", n: 2 },
    favor: ["w_compiler"],
    floor: [0x241e2c, 0x201a28],
    deco: 0x5a3e8a,
  }),
  "new-year-eve": zone({
    id: "new-year-eve",
    difficulty: "hell",
    name: "12월 31일 밤 축제장",
    desc: "올해의 다짐이 전부 몰려나오는 마지막 밤. 자정까지 버텨라.",
    unlockLevel: 36,
    power: 1.15,
    gimmick: { name: "불꽃놀이", desc: "하늘에서 폭죽이 떨어져요. 바닥에 빨간 원이 보이면 피하세요. 몬스터도 맞아요." },
    pool: ["firecracker_kid", "resolution_card", "countdown_clock", "party_popper", "burnout_wraith"],
    boss: "midnight_bell",
    summon: { id: "firecracker_kid", n: 3 },
    favor: ["a_server_rack", "w_compiler"],
    floor: [0x2a2a44, 0x24243c],
    deco: 0xf0d050,
  }),
  // 11/15: 지옥 41~50 구간 (사냥 최고 레벨 50). 기믹은 확실히 어렵게 — 숫자는 game/rpg/arena/Arena.ts
  "quarter-close": zone({
    id: "quarter-close",
    difficulty: "hell",
    name: "분기 마감 전날 밤",
    desc: "새벽 2시, 텅 빈 사무실 층. 모두 퇴근했는데 실적 보고서만 깨어 있다.",
    unlockLevel: 42,
    power: 1.3,
    gimmick: {
      name: "자동 소등",
      desc: "18초마다 층 전체 불이 7초 동안 꺼져요. 그동안은 내 발밑 작은 원 밖이 안 보이고, 바닥 경고도 안 보여요. 형광등이 깜빡이면 곧 꺼져요. 우두머리는 어둠 속에서 하락 그래프를 내리꽂아요.",
    },
    pool: ["afterglow_monitor", "night_rider", "pending_binder", "drowsiness", "burnout_wraith", "server_bill"],
    boss: "quarterly_report",
    summon: { id: "drowsiness", n: 3 },
    favor: ["w_tumbler", "a_hazmat"],
    floor: [0x1e2432, 0x1a202c],
    deco: 0x3ad07a,
  }),
  "layoff-day": zone({
    id: "layoff-day",
    difficulty: "hell",
    name: "구조조정 발표 날",
    desc: "인사팀 복도에 빈 박스가 쌓여 간다. 오늘만은 이름이 불리지 않기를.",
    unlockLevel: 48,
    power: 1.45,
    gimmick: {
      name: "서류 폭풍",
      desc: "회의실 문이 열릴 때마다 서류 폭풍이 한쪽으로 몰아쳐요. 나도 몬스터도 날아오는 탄도 함께 밀려요. 양쪽 벽 파쇄기에 밀려 들어가면 크게 다쳐요. 책상이나 박스 바로 뒤에 붙으면 덜 밀려요. 우두머리가 화날수록 폭풍이 도중에 방향을 바꿔요.",
    },
    pool: ["one_on_one", "desk_box", "standby_shadow", "opposing_lead", "legacy_golem", "burnout_wraith"],
    boss: "hr_chair",
    summon: { id: "desk_box", n: 3 },
    favor: ["w_stamp", "c_bonus"],
    floor: [0x3a3e4a, 0x343844],
    deco: 0xe8e0c8,
  }),
  // ── 11/15 야근 빌딩 전용 테마 ──
  "server-room": { ...SV_ZONE, visits: SV_LOOPS },
  mt_meeting: { ...MT_ZONE_DEF, visits: MT_LOOPS.map((l) => ({ name: l.name, desc: l.trait ? `특성 「${l.trait}」 ${l.desc}` : l.desc })) },
  rf_rooftop: RF_ZONE_DEF,
  ex_exec: EX_ZONE_DEF,
  pk_parking: PK_ZONE_DEF,
  cf_cafeteria: CF_ZONE_DEF,
};

/** 난이도마다 처음 열리는 사냥터 (예전 API·저장된 선택이 사냥터 없이 난이도만 보낼 때) */
export const ZONES: Record<Difficulty, ZoneDef> = {
  easy: HUNT_ZONES["meeting-room"],
  normal: HUNT_ZONES["legacy-forest"],
  hard: HUNT_ZONES["deadline-swamp"],
  hell: HUNT_ZONES["burnout-abyss"],
};

export const isZoneId = (v: unknown): v is ZoneId => typeof v === "string" && (ZONE_IDS as readonly string[]).includes(v);

/** 난이도 + (있으면) 사냥터 id → 사냥터. 난이도가 다른 id면 그 난이도의 기본 사냥터 */
export function zoneFor(d: Difficulty, id?: string | null): ZoneDef {
  const z = isZoneId(id) ? HUNT_ZONES[id] : undefined;
  return z && z.difficulty === d ? z : ZONES[d];
}

/** 난이도별 사냥터 (열리는 레벨 순) */
export const zonesOf = (d: Difficulty): ZoneDef[] => ZONE_IDS.map((id) => HUNT_ZONES[id]).filter((z) => z.difficulty === d);

// ── 미니게임 ──

export const GAME_KINDS = ["hunt", "bugs", "stars"] as const;
export type GameKind = (typeof GAME_KINDS)[number];

/** how = 키보드·마우스 조작 안내, howTouch = 화면 버튼을 쓰는 터치 기기 조작 안내 */
export const GAMES: Record<GameKind, { name: string; desc: string; how: string; howTouch: string; statNote: string }> = {
  hunt: {
    name: "사냥터",
    desc: "웨이브마다 몰려오는 몬스터를 물리쳐요. 장비, 스킬, 포션을 모두 써요.",
    how: "WASD나 방향키로 걷고, Space나 J로 공격해요. 누르고 있으면 계속 때려요. 1~5는 스킬, Q/E/R은 포션, Esc는 멈춤이에요.",
    howTouch: "화면 왼쪽을 누른 채 끌면 걷고, [공격]을 누르면 때려요. 누르고 있으면 계속 때려요. 스킬 칸을 누르면 스킬을 써요.",
    statNote: "모든 능력치와 장비가 그대로 쓰여요",
  },
  bugs: {
    name: "벌레 잡기",
    desc: "아홉 개의 창에서 튀어나오는 벌레를 잡아요. 초록 체크와 줄 그어진 회색 벌레는 이미 잡은 거라 건드리면 안 돼요. 콤보가 쌓일수록 점수가 더 많이 올라요.",
    how: "칸 누르기 (클릭, 탭, Q W E / A S D / Z X C)",
    howTouch: "벌레가 나온 칸을 눌러요.",
    statNote: "DEX가 높으면 벌레가 조금 더 오래 보이고, LUK가 높으면 황금 벌레가 자주 나와요",
  },
  stars: {
    name: "별자리 잇기",
    desc: "밤하늘에 별이 하나씩 떠올라요. 빛의 고리가 별에 닿을 때 누르면 별이 이어져요. 한 별자리를 하나도 놓치지 않고 이으면 도감에 올라가요.",
    how: "고리가 별에 겹칠 때 Space나 J를 눌러요. 클릭하거나 탭해도 돼요. 마구 누르면 놓쳐요.",
    howTouch: "고리가 별에 겹칠 때 화면을 탭해요. 마구 누르면 놓쳐요.",
    statNote: "DEX가 높을수록 판정이 넉넉해져요",
  },
};

/** 미니게임 시간 (초) */
export const MINI_TIME_SEC: Record<Exclude<GameKind, "hunt">, number> = { bugs: 60, stars: 75 };

export const timeLimitSec = (game: GameKind, d: Difficulty, zone?: string | null) => (game === "hunt" ? zoneFor(d, zone).timeLimitSec : MINI_TIME_SEC[game]);

// ── 드롭 표시 (11/12: 기간제 코디 드롭) ──

/**
 * 사냥터를 다 깼을 때 아주 가끔 나오는 기간제 코디 = 상점에서 파는 캐릭터 꾸미기(펫 제외) 중 200P 이하.
 * 서버가 계정 가방에 넣는다 (이미 가방·착용·벗어 둔 꾸미기에 있으면 다음 후보, 상점 중복 구매 금지 규칙과 같다)
 */
// 닉네임 꾸미기(이름 글자·이름표)는 드롭에서 뺀다 (기존 드롭 후보·확률 그대로 — 상점에서만 산다)
export const COSMETIC_DROPS: readonly string[] = ITEMS.filter((i) => i.kind === "cosmetic" && isShopListed(i) && !isNameSlot(i.slot) && tierPriceOf(i) <= 200).map((i) => i.id);

/** 코디 드롭 아이콘 (선물 상자) */
export const COSMETIC_DROP_ART: IconArt = { shape: "gift", main: 0xffb0c8, accent: 0xe8b830 };

/** 11/15 set = 세트 장비 (id = 세트·부위·직급·옵션 lib/rpg/setGear sgSpec), mat = 강화 재료 (m_doc·m_seal·m_prot, 쌓인다) */
export type DropKind = "gear" | "potion" | "cosmetic" | "set" | "mat";
export type DropInfo = { name: string; art: IconArt; kind: DropKind; note?: string };

/** 판 결과 드롭 한 줄 → 이름·아이콘 (UI가 결과 화면에 그대로 쓴다). 모르는 id면 null */
export function dropInfo(d: { kind: DropKind; id: string }): DropInfo | null {
  if (d.kind === "gear") {
    const g = gearById(d.id);
    return g ? { name: g.name, art: g.art, kind: "gear" } : null;
  }
  if (d.kind === "potion") {
    const p = potionById(d.id);
    return p ? { name: p.name, art: p.art, kind: "potion" } : null;
  }
  // 11/15 세트 장비 (번호 없이 세트·부위·직급·옵션) · 강화 재료
  if (d.kind === "set") {
    const it = isSgCode(d.id) ? (decodeSg(d.id) ?? itemOfSpec(d.id, 0)) : null;
    if (!it) return null;
    const g = sgDef(it);
    return { name: g.name, art: g.art, kind: "set", note: SG_GRADE_NAMES[it.g] };
  }
  if (d.kind === "mat") return isMatId(d.id) ? { name: MAT_INFO[d.id].name, art: MAT_INFO[d.id].art, kind: "mat" } : null;
  const it = itemById(d.id);
  return it ? { name: it.name, art: COSMETIC_DROP_ART, kind: "cosmetic" } : null;
}
