import type { DeepReward } from "@/lib/deep/service";
import type { DeepZoneId } from "@/lib/deep/rules";

// 12/5 달물결 심해 — 게임 ↔ 오버레이 사이 모양 (game/bridge의 deep:* 이벤트)

/** 판 HUD (초당 약 8번 — 오버레이가 DOM 글자만 바꾼다) */
export type DeepHud = {
  zone: DeepZoneId;
  /** 지금 층 0..2 · 깬 층 수 */
  floor: number;
  cleared: number;
  /** 판 남은 시간 ms (15분) */
  leftMs: number;
  /** 층 물 차오름 0..1 (1 = 가득 — 이동 −50%·산소 피해) · 가득 차기까지 남은 ms */
  water: number;
  floodLeftMs: number;
  /** 지금 할 일 (「몬스터를 정리하세요」 · 「층 보스를 쓰러뜨리세요」 · 「밸브를 돌려 물을 빼요」 · 「열린 문으로」) */
  goal: string;
  /** 처치 수 */
  kills: number;
  /** 밸브 돌리는 중 0..1 (없으면 -1) */
  valve: number;
  /** 취기(방향키 반대) 남은 ms */
  drunkMs: number;
  /** 내 캐릭터 화면 상자 [l,t,r,b] (CSS px) — 위 판이 이 위면 반투명 */
  me?: [number, number, number, number];
};

/** 한 번씩 띄우는 것 */
export type DeepUi =
  /** 처음 보는 패턴 (이름 + 피하는 법) */
  | { kind: "caption"; name: string; how: string }
  /** 가운데 띠 (층 시작·보스 등장·물이 가득 — hot = 붉게) */
  | { kind: "banner"; text: string; sub?: string; hot?: boolean }
  /** 판 시작 카드 (사냥터 이름 · 3층 연속 판 · 15분 · ★51+) */
  | { kind: "intro"; title: string; sub: string }
  | { kind: "status"; state: "starting" | "descending" | "fight" | "sending" | "error"; message?: string };

/** 판 끝 결과 (서버 응답까지) */
export type DeepResultEv = {
  zone: DeepZoneId;
  /** 다 깸 · 쓰러짐 · 시간 끝 · 그만둠 */
  end: "clear" | "died" | "time" | "quit";
  floors: number;
  durationMs: number;
  kills: number;
  /** 12/6 몬스터별 처치 (결과 창 「잡은 몬스터」 칸 — game/deep/DeepResultFrame) */
  killsBy?: Partial<Record<string, number>>;
  reward: DeepReward | null;
  /** 가진 진주 */
  pearls: number | null;
  error?: string;
  /** 12/5 해구의 결재권자: 피해량·상자·주간 레이스 (서버 응답 — lib/deep/trench) */
  trench?: import("@/lib/deep/trench").TrenchOut;
  /** 12/5 심해 잠수: 깊이·가방·장비·주간 레이스 (서버 응답 — lib/deep/dive) + 화면 쪽 끝 모양 (올라옴 · 구조선) */
  dive?: { info: import("@/lib/deep/diveRules").DiveRewardInfo | null; end: "surface" | "rescue"; depth: number; bag: number };
};
