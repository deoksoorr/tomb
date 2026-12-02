import type { MapConcept } from "./mapConcept";

// 12/2 프롤로그 (운영자 확인 시안: ~/Desktop/목요일작업/프롤로그/스크립트/page.js).
// 4장면 약 34초: ① 야근 사무실(0~14초, DOM 캔버스) → 흰 빛 → ② 묘역 언덕에서 떠오르기(13.4~23) →
// ③ 마을 관리인이 걸어온다 → ④ 카메라가 마을로 내려가(23~30.3) 진짜 게임 화면 + 관리인 대화 창.
// 시계는 화면(components/overlay/Prologue)이 갖고, 월드(game/world/PrologueWorld)는 그 시각을 받아 그린다.
// 여기는 둘이 같이 쓰는 순수 규칙만 (시각표·자막·테마·건너뛰기·한 번만 보기).

/** 장면 경계 (초) */
export const PRO_T = {
  /** 월드 준비 (흰 빛이 가장 밝을 때) */
  worldIn: 13.4,
  /** 사무실 캔버스가 사라지는 때 */
  officeOut: 14,
  /** 언덕에서 떠오르기 시작 */
  rise: 15.6,
  /** 장면 4: 카메라가 마을로 내려가기 시작 */
  descend: 23,
  /** 진짜 게임 화면 (검정에서 밝아짐) */
  end: 30.3,
  /** 대화 창이 뜨는 때 */
  talk: 31,
} as const;

/** 타자기 속도 (글자/초) */
export const PRO_CPS = 15;

export type ProSub = { t0: number; t1: number; pc: readonly string[]; ph: readonly string[]; who?: string };

/** 자막 (줄바꿈은 화면마다 정해 둔다). who가 있으면 이름표를 붙인다 */
export const PRO_SUBS: readonly ProSub[] = [
  { t0: 1.0, t1: 7.6, pc: ["「보고서 마지막 장만 고치고 퇴근해야지…」"], ph: ["「보고서 마지막 장만", "고치고 퇴근해야지…」"] },
  { t0: 8.6, t1: 13.4, pc: ["그날 밤, 당신은", "끝내 퇴근하지 못했어요."], ph: ["그날 밤, 당신은", "끝내 퇴근하지 못했어요."] },
  {
    t0: 19.6,
    t1: 23.6,
    pc: ["「신규 입주 유령 확인했습니다.", "여기선 야근 금지입니다.」"],
    ph: ["「신규 입주 유령 확인했습니다.", "여기선 야근 금지입니다.」"],
    who: "마을 관리인",
  },
  { t0: 24.4, t1: 30.0, pc: ["이제 쉬는 법을 배울 차례예요.", "천천히 내려가 볼까요?"], ph: ["이제 쉬는 법을 배울 차례예요.", "천천히 내려가 볼까요?"] },
];

/** 끝 대화 창 한 줄 (처음 볼 때는 첫 걸음으로, 도감에서 다시 볼 때는 인사만) */
export const PRO_TALK = { first: "첫 걸음부터 해 볼까요?", replay: "오늘도 천천히 쉬다 가요." } as const;
export const PRO_MANAGER = "마을 관리인";

/** 덧그림 테마 (게임 맵 컨셉은 default·winter·christmas 셋 — 시안의 spring·summer·autumn은 게임에 없다) */
export type ProTheme = "snow" | "clear";
export function prologueTheme(concept: MapConcept | null | undefined): ProTheme {
  return concept === "winter" || concept === "christmas" ? "snow" : "clear";
}

/** 테마별 색 (창밖 날리는 것 · 떠오를 때 튀는 것 · 맵 위 떠다니는 것) */
export const PRO_THEME_COLORS: Record<ProTheme, { fall: readonly [string, string]; puff: readonly [number, number]; amb: readonly [number, number] }> = {
  snow: { fall: ["#eef3ff", "#9fb0d0"], puff: [0xeef3ff, 0xdfe7f6], amb: [0xeef3ff, 0xc8d2e6] },
  clear: { fall: ["#d8dcf0", "#8890b0"], puff: [0x9a94a0, 0x6a6458], amb: [0xb8b4c8, 0x8a86a0] },
};

/** 새 계정에 한 번: 첫 방문 안내를 아직 안 끝냈고 프롤로그도 안 봤을 때 (옛 계정은 안내를 끝냈으니 안 뜬다) */
export function shouldPlayPrologue(me: { tutorialDone: boolean; prologueSeen?: boolean } | null | undefined): boolean {
  return !!me && !me.tutorialDone && !me.prologueSeen;
}

/** 지금 자막 (없으면 null) */
export function subAt(t: number): ProSub | null {
  return PRO_SUBS.find((s) => t >= s.t0 && t < s.t1) ?? null;
}

const chars = (lines: readonly string[]) => lines.reduce((n, l) => n + [...l].length, 0);

/** 타자기: n글자까지 (줄바꿈 유지) */
export function typed(lines: readonly string[], n: number): string {
  const out: string[] = [];
  let left = n;
  for (const l of lines) {
    const c = [...l];
    out.push(c.slice(0, Math.max(0, left)).join(""));
    left -= c.length;
    if (left <= 0) break;
  }
  return out.join("\n");
}

/** 자막이 다 찍히는 시각 */
export function typedDoneAt(s: ProSub, phone: boolean): number {
  return s.t0 + chars(phone ? s.ph : s.pc) / PRO_CPS;
}

/** 누를 때 넘어가는 자리 (자막 시작·떠오름·끝) */
const STOPS = [...PRO_SUBS.map((s) => s.t0), PRO_T.rise, PRO_T.end].sort((a, b) => a - b);

/**
 * 화면을 눌렀을 때 새 시각: 자막이 찍히는 중이면 다 찍힌 때로(글자 먼저 채우기), 아니면 다음 자리로.
 * 끝(PRO_T.end) 뒤로는 넘기지 않는다 (대화 창은 [다음]으로 닫는다)
 */
export function tapAdvance(t: number, phone: boolean): number {
  if (t >= PRO_T.end) return t;
  const s = subAt(t);
  if (s) {
    const done = typedDoneAt(s, phone);
    if (t < done) return Math.min(done, s.t1 - 0.05);
  }
  return STOPS.find((x) => x > t + 0.01) ?? PRO_T.end;
}

/** [건너뛰기]: 진짜 게임 화면 + 대화 창으로 바로 */
export const skipTo = (): number => PRO_T.end;

/** 맵 위 떠다니는 것 개수 (폰은 줄이고, 움직임 줄이기면 없음) */
export function ambientCount(theme: ProTheme, phone: boolean, reduced: boolean): number {
  if (reduced) return 0;
  const n = theme === "snow" ? 70 : 24;
  return phone ? Math.ceil(n * 0.45) : n;
}
