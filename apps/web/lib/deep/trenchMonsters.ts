import type { MonsterDef } from "../rpg/catalog";

// 12/5 달물결 심해 「해구의 결재권자」 몬스터 (id는 ds_ 로 시작 — 잡은 심해 몬스터 기록 dp.mb·수족관 미니어처에 그대로 들어간다).
// 사냥 몬스터 표에는 「물기」 한 가지를 적어 두지만, 판에서는 game/deep/trench가 패턴을 비우고(공격력 0·제자리) 기술은 따로 쓴다.
// 일반 사냥터 몬스터 목록·도감에는 들어가지 않는다 (ds_ — lib/forage/mobDex가 뺀다, 사냥터 표에 없다).
// 세기는 야근 빌딩 TRENCH_EQ_FLOOR층(lib/deep/trenchRules)으로 친다 — 게임이 소환한 뒤 towerMonsterStats로 덮는다.
// 이 파일은 catalog에서 타입만 가져온다 (런타임 순환이 없게). 그림은 game/deep/trench/trenchMonsterArt.ts (보스 몸은 TrenchArena가 크게 그린다)

export const DT_MONSTER_IDS = ["ds_kyul", "ds_wait_ghost", "ds_ot_paper"] as const;
export type DtMonsterId = (typeof DT_MONSTER_IDS)[number];

type DtDef = Omit<MonsterDef, "id"> & { id: DtMonsterId };
const mon = (d: DtDef): DtDef => d;

export const DT_MONSTERS: Record<DtMonsterId, DtDef> = {
  // 보스 자리 (맞는 판정·피해 숫자·자동 스킬 조준만 — 그림·움직임·기술은 game/deep/trench가 맡는다. 쓰러지지 않고 체력은 판이 센다)
  ds_kyul: mon({ id: "ds_kyul", name: "해구의 결재권자", desc: "해구 바닥 결재 책상에 앉은 거대 아귀 임원. 이마 초롱으로 결재 라인을 비추고, 올라온 서류는 일단 전부 반려한다.", hp: 4000, atk: 20, def: 8, speed: 0, exp: 0, behavior: "chase", size: 64, color: 0x5a4a8a, accent: 0xd83a3a, patterns: ["bite"] }),
  // 부하 (주기적으로 책상 옆 서류 더미에서 떼로 나온다)
  ds_wait_ghost: mon({ id: "ds_wait_ghost", name: "결재 대기 서류 유령", desc: "결재권자 책상 위에서 석 달째 기다리다 유령이 된 서류. 「결재 대기」 딱지를 붙인 채 떼로 몰려온다.", hp: 120, atk: 12, def: 3, speed: 38, exp: 14, behavior: "chase", size: 14, color: 0xf2ead3, accent: 0xd83a3a, patterns: ["bite"] }),
  // 「오늘 야근 연장이요」 결재서 (때려 부수는 물건 — 움직이지도 때리지도 않는다)
  ds_ot_paper: mon({ id: "ds_ot_paper", name: "야근 연장 결재서", desc: "「오늘까지 끝내고 가요~」 결재권자가 띄운 야근 연장 결재서. 빨리 부수지 못하면 결재권자가 야근 모드에 들어간다.", hp: 600, atk: 0, def: 0, speed: 0, exp: 0, behavior: "wander", size: 20, color: 0xf2ead3, accent: 0xd83a3a, patterns: ["bite"] }),
};
