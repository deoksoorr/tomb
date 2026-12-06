// 12/5 달물결 심해 잠수 장비 「심해 출장 패키지」 염색 (다섯 부위 공통 한 색, 무료 — 시안 gear_dye.png 4색 톤 그대로).
// 잠수 장비는 늘 대리급이라 사냥 장비 표시 id의 직급 자리를 염색 번호로 쓴다: sgw.{a|h|c}.4{0..3} (lib/rpg/huntGear · game/sprites/setGearWear).
// 저장은 캐릭터 dp.gd (lib/deep/state). 천 4톤 = [빛, 바탕, 그늘, 가장 짙은 선]. 반사띠·로고·납 벨트·리벳·유리창은 그대로.

export type DeepDyeTone = readonly [number, number, number, number];
export type DeepGearDye = { name: string; suit: DeepDyeTone; brass: DeepDyeTone };

export const DEEP_GEAR_DYES: readonly DeepGearDye[] = [
  { name: "심해 청록 · 놋쇠", suit: [0x5fb4d2, 0x2f7fa0, 0x22607c, 0x163e54], brass: [0xf8dc84, 0xd6a43c, 0xa2721e, 0x684412] },
  { name: "산호 주홍 · 구리", suit: [0xffb08a, 0xe0603c, 0xb04428, 0x742a1a], brass: [0xf6b08a, 0xc8744a, 0x94502e, 0x5e3018] },
  { name: "야근 남보라 · 은", suit: [0x9a8ae6, 0x5e4cb8, 0x44368c, 0x2a2060], brass: [0xf4f6fa, 0xc4cad6, 0x8e96a6, 0x5a606e] },
  { name: "해초 올리브 · 흑철", suit: [0xb8c878, 0x7a8c3e, 0x5a6a2a, 0x38441a], brass: [0x8a8e9a, 0x5a5e6a, 0x3e424c, 0x24262e] },
];
/** 염색 번호 정리 (0..3, 그 밖은 기본 0) */
export const deepDyeOf = (n: unknown): number => (typeof n === "number" && Number.isInteger(n) && n >= 0 && n < DEEP_GEAR_DYES.length ? n : 0);
/** 화면용 "#rrggbb" (잠수복 바탕 · 잠수모 바탕) */
export const deepDyeHex = (n: number): [string, string] => {
  const d = DEEP_GEAR_DYES[deepDyeOf(n)];
  const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
  return [hex(d.suit[1]), hex(d.brass[1])];
};
