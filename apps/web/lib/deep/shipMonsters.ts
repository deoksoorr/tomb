import type { MonsterDef } from "../rpg/catalog";

// 12/5 달물결 심해 「침몰한 회사 유람선」 몬스터 (몬스터 id는 모두 ds_ 로 시작한다).
// 세기는 쉬움 기준 숫자 × 지옥 배율 × 야근 빌딩 세기(TOWER_POWER) × 층 배율 — 1층은 야근 빌딩 80층, 3층은 100층으로 친다 (lib/deep/rules SHIP_EQ_FLOOR).
// 이 파일은 catalog에서 타입만 가져온다 (런타임 순환이 없게). 그림은 game/deep/ship/shipMonsterArt.ts

export const DS_MONSTER_IDS = [
  "ds_paper_ghost",
  "ds_jelly_intern",
  "ds_cooler_golem",
  "ds_vest_ghost",
  "ds_barnacle_lead",
  "ds_idcard_ghost",
  "ds_lifeguard",
  "ds_janitor",
  "ds_bujang",
] as const;
export type DsMonsterId = (typeof DS_MONSTER_IDS)[number];

type DsDef = Omit<MonsterDef, "id"> & { id: DsMonsterId };
const mon = (d: DsDef): DsDef => d;

export const DS_MONSTERS: Record<DsMonsterId, DsDef> = {
  ds_paper_ghost: mon({ id: "ds_paper_ghost", name: "물 먹은 서류 유령", desc: "워크숍 발표 자료였던 서류 뭉치. 물을 먹어 잉크가 번진 채 둥둥 떠다니며 따라온다.", hp: 90, atk: 11, def: 2, speed: 34, exp: 14, behavior: "chase", size: 14, color: 0xd8dccf, accent: 0x3a6ab0, patterns: ["bite"] }),
  ds_jelly_intern: mon({ id: "ds_jelly_intern", name: "해파리 인턴", desc: "사원증을 목에 건 채 흐느적거리는 해파리. 어디로 갈지 몰라 이리저리 떠다니다 쏜다.", hp: 70, atk: 10, def: 1, speed: 40, exp: 12, behavior: "wander", size: 13, color: 0xf0a0c8, accent: 0x8a4aa0, patterns: ["bite"] }),
  ds_cooler_golem: mon({ id: "ds_cooler_golem", name: "녹슨 정수기 골렘", desc: "탕비실 정수기가 녹슨 채 일어났다. 멈췄다가 물통을 앞세워 돌진한다.", hp: 230, atk: 16, def: 6, speed: 22, exp: 26, behavior: "dash", size: 18, color: 0x8aa8b8, accent: 0x3a8ad8, patterns: ["charge", "slam"] }),
  ds_vest_ghost: mon({ id: "ds_vest_ghost", name: "구멍 난 구명조끼 유령", desc: "바람이 다 빠진 구명조끼. 멀리서 호루라기를 불며 부표를 던진다.", hp: 110, atk: 12, def: 2, speed: 30, exp: 16, behavior: "ranged", size: 15, color: 0xf07a3a, accent: 0xe8e0d0, patterns: ["aimed_shot"] }),
  // 층마다 첫 떼에 하나 — 쓰러뜨리면 사원증 열쇠 (세기·경험치는 서류 유령과 같다 — 처치 기록만 따로, 보관실 검증)
  ds_idcard_ghost: mon({ id: "ds_idcard_ghost", name: "사원증 유령", desc: "목에 사원증을 건 서류 유령. 쓰러뜨리면 「성과급 보관실」 사원증 열쇠를 떨군다.", hp: 90, atk: 11, def: 2, speed: 34, exp: 14, behavior: "chase", size: 14, color: 0xd8dccf, accent: 0x3a6ab0, patterns: ["bite"] }),
  ds_barnacle_lead: mon({ id: "ds_barnacle_lead", name: "따개비 영업팀장", desc: "따개비가 온몸에 붙은 영업팀장. 실적표를 쥔 채 끝까지 따라와 들이받는다. 늘 금테 정예로 나온다.", hp: 170, atk: 14, def: 6, speed: 26, exp: 24, behavior: "chase", size: 16, color: 0x9a9488, accent: 0x3a5ab0, patterns: ["bite", "slam"] }),
  // ── 층 보스 (기술은 game/deep/ship/ShipRun이 맡는다 — 사냥 기본 패턴은 가까이 붙으면 물기만) ──
  ds_lifeguard: mon({ id: "ds_lifeguard", name: "안전요원 유령", desc: "1층 갑판 보스. 「구명조끼 착용!」 호루라기를 불고 구명튜브 세 개를 던진다.", hp: 1600, atk: 16, def: 5, speed: 20, exp: 160, behavior: "chase", size: 30, color: 0xeef2f4, accent: 0xd83a3a, patterns: ["bite"] }),
  ds_janitor: mon({ id: "ds_janitor", name: "청소 반장", desc: "2층 객실 보스. 「물기 있는 데 밟지 말랬지!」 젖은 밀걸레로 반원을 두 번 휩쓴다.", hp: 1800, atk: 17, def: 6, speed: 20, exp: 180, behavior: "chase", size: 32, color: 0x3a6ab0, accent: 0x4a9a4a, patterns: ["bite"] }),
  ds_bujang: mon({ id: "ds_bujang", name: "선상 회식 부장", desc: "3층 기관실 보스. 「자, 다들 잔 채워!」 건배 제의·2차 가자·노래방 마이크, 체력이 줄면 끝까지 마시자고 한다.", hp: 2600, atk: 18, def: 7, speed: 18, exp: 260, behavior: "chase", size: 36, color: 0x2a2e48, accent: 0xd83a3a, patterns: ["bite"] }),
};
