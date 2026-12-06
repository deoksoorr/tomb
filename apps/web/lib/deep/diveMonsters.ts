import type { MonsterDef } from "../rpg/catalog";

// 12/5 달물결 심해 「심해 잠수」 몬스터 (id는 모두 ds_ 로 시작 — 잡은 심해 몬스터 기록 dp.mb·판 끝 처치 검사가 같은 규칙).
// 세기는 쉬움 기준 숫자 × 야근 빌딩 세기 — 0m = 야근 빌딩 110층, 100m마다 +5층 (lib/deep/dive diveEqFloor). 게임이 나올 때 그 깊이 층 세기로 바꾼다.
// 이 파일은 catalog에서 타입만 가져온다 (런타임 순환이 없게). 그림은 game/deep/dive/diveMonsterArt.ts

export const DV_MONSTER_IDS = ["ds_lantern", "ds_toxjelly", "ds_ironfish", "ds_ghostsquid", "ds_ventcrab", "ds_abysseel", "ds_warden", "ds_dv_chest"] as const;
export type DvMonsterId = (typeof DV_MONSTER_IDS)[number];

type DvDef = Omit<MonsterDef, "id"> & { id: DvMonsterId };
const mon = (d: DvDef): DvDef => d;

export const DV_MONSTERS: Record<DvMonsterId, DvDef> = {
  ds_lantern: mon({ id: "ds_lantern", name: "초롱아귀", desc: "머리 위 초롱으로 길을 비추는 척하다 덥석 문다. 야근하는 사람 책상 스탠드를 닮았다.", hp: 110, atk: 12, def: 3, speed: 36, exp: 16, behavior: "chase", size: 18, color: 0x2a2e48, accent: 0xffe070, patterns: ["bite"] }),
  ds_toxjelly: mon({ id: "ds_toxjelly", name: "독 해파리", desc: "해초 숲을 떼 지어 떠다니는 보라 해파리. 초록 촉수에 닿으면 따끔하다.", hp: 80, atk: 11, def: 1, speed: 30, exp: 12, behavior: "wander", size: 15, color: 0x9a6ad8, accent: 0x7ae05a, patterns: ["bite"] }),
  ds_ironfish: mon({ id: "ds_ironfish", name: "철갑 심해어", desc: "주황 비늘 갑옷을 두른 물고기. 잠깐 멈췄다가 몸통으로 들이받는다.", hp: 190, atk: 15, def: 7, speed: 26, exp: 24, behavior: "dash", size: 18, color: 0x3a9a90, accent: 0xe08a3a, patterns: ["charge", "bite"] }),
  ds_ghostsquid: mon({ id: "ds_ghostsquid", name: "유령 오징어", desc: "난파선 틈에 사는 하얀 오징어. 멀리서 먹물을 쏘고 사라진다.", hp: 100, atk: 12, def: 2, speed: 32, exp: 16, behavior: "ranged", size: 16, color: 0xdfe8f4, accent: 0xa070e0, patterns: ["aimed_shot"] }),
  ds_ventcrab: mon({ id: "ds_ventcrab", name: "열수 게", desc: "뜨거운 물이 솟는 굴뚝에 사는 게. 등딱지가 빨갛게 달아 있다.", hp: 170, atk: 16, def: 8, speed: 24, exp: 24, behavior: "chase", size: 16, color: 0xd8502a, accent: 0xffc040, patterns: ["bite", "slam"] }),
  ds_abysseel: mon({ id: "ds_abysseel", name: "심연 뱀장어", desc: "빛이 닿지 않는 곳에서 푸른 점만 반짝인다. 빠르게 휘감아 온다.", hp: 140, atk: 17, def: 4, speed: 44, exp: 22, behavior: "dash", size: 20, color: 0x1e2438, accent: 0x40e0f0, patterns: ["charge", "bite"] }),
  // ── 100m마다 통로를 막는 미니 보스 (기술은 game/deep/dive/DiveRun이 맡는다) ──
  ds_warden: mon({ id: "ds_warden", name: "심해 수문장", desc: "100m마다 통로를 지키는 철갑 톱상어. 가시 돋친 줄을 긋고 돌진한다.", hp: 1400, atk: 17, def: 8, speed: 22, exp: 150, behavior: "chase", size: 34, color: 0x8a96a4, accent: 0xd83a3a, patterns: ["bite"] }),
  // ── 난파선 무덤 위험한 길의 잠긴 보물 상자 (움직이지 않는다 — 부수면 진주 10 + 잠수 장비 6%) ──
  ds_dv_chest: mon({ id: "ds_dv_chest", name: "잠긴 보물 상자", desc: "난파선에서 떨어진 자물쇠 상자. 부수면 진주가 쏟아진다.", hp: 600, atk: 1, def: 4, speed: 0, exp: 10, behavior: "chase", size: 16, color: 0x7a4a2a, accent: 0xe8b830, patterns: ["bite"] }),
};
