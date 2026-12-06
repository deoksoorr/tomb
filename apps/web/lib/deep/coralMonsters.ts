import type { MonsterDef } from "../rpg/catalog";

// 12/5 달물결 심해 「산호 미로」 몬스터 (몬스터 id는 모두 ds_ 로 시작한다 — 판 끝 검사·잡은 몬스터 기록이 ds_만 받는다).
// 세기는 판 안에서 야근 빌딩 층 세기로 바꿔 낀다 (거점 A 100층 → B 110층 → C 120층 → 대왕문어 130층 — lib/deep/coralRules CORAL_EQ_FLOOR).
// 이 파일은 catalog에서 타입만 가져온다 (런타임 순환이 없게). 그림은 game/deep/coral/coralMonsterArt.ts

export const DC_MONSTER_IDS = ["ds_coral_sprite", "ds_puffer_lead", "ds_seahorse_audit", "ds_moray_hr", "ds_shark_intern", "ds_octo_king"] as const;
export type DcMonsterId = (typeof DC_MONSTER_IDS)[number];

type DcDef = Omit<MonsterDef, "id"> & { id: DcMonsterId };
const mon = (d: DcDef): DcDef => d;

export const DC_MONSTERS: Record<DcMonsterId, DcDef> = {
  ds_coral_sprite: mon({ id: "ds_coral_sprite", name: "산호 정령", desc: "가지 끝마다 꽃이 핀 분홍 산호가 걸어 다닌다. 느리지만 단단하고, 미로 길목을 끝까지 지킨다.", hp: 120, atk: 12, def: 4, speed: 26, exp: 16, behavior: "chase", size: 15, color: 0xf0709a, accent: 0xffe0ea, patterns: ["bite", "slam"] }),
  ds_puffer_lead: mon({ id: "ds_puffer_lead", name: "가시복어 팀장", desc: "회의 때마다 부풀어 오르는 가시복어. 쓰러지면 독이 퍼진 장판을 남긴다. 금테 정예로도 나온다.", hp: 150, atk: 14, def: 5, speed: 28, exp: 22, behavior: "chase", size: 15, color: 0x9ad048, accent: 0x3a6a20, patterns: ["bite", "slam"] }),
  ds_seahorse_audit: mon({ id: "ds_seahorse_audit", name: "해마 감사관", desc: "돋보기를 든 해마. 멀리서 지적 사항을 쏘아 보낸다.", hp: 90, atk: 13, def: 2, speed: 32, exp: 15, behavior: "ranged", size: 15, color: 0xf2b43a, accent: 0x8a4a1a, patterns: ["aimed_shot"] }),
  ds_moray_hr: mon({ id: "ds_moray_hr", name: "곰치 인사팀", desc: "산호 틈에 숨어 있다가 인사 평가표를 물고 쏜살같이 튀어나온다.", hp: 140, atk: 15, def: 4, speed: 24, exp: 20, behavior: "dash", size: 18, color: 0x6a8a3a, accent: 0xe8d060, patterns: ["charge", "bite"] }),
  ds_shark_intern: mon({ id: "ds_shark_intern", name: "백상아리 인턴", desc: "아직 이빨이 덜 자란 백상아리 인턴들. 늘 떼로 몰려다니며 빠르게 들이받는다.", hp: 80, atk: 12, def: 2, speed: 46, exp: 12, behavior: "chase", size: 17, color: 0x9aa8ba, accent: 0xf2f4f8, patterns: ["bite"] }),
  // ── 마지막 보스 (기술은 game/deep/coral/CoralRun이 맡는다 — 사냥 기본 패턴은 가까이 붙으면 물기만, 움직이지 않는다) ──
  ds_octo_king: mon({ id: "ds_octo_king", name: "해류의 주인 대왕문어", desc: "산호 미로의 물살을 쥐고 흔드는 왕관 쓴 문어. 먹물로 시야를 가리고, 물살을 따라 촉수를 휩쓸고, 촉수 여덟 개를 내려찍는다.", hp: 4200, atk: 20, def: 8, speed: 0, exp: 420, behavior: "chase", size: 64, color: 0xc8387a, accent: 0xffd24a, patterns: ["bite"] }),
};
