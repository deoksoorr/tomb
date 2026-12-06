import type { DiveZoneIdx } from "@/lib/deep/diveRules";

// 12/5 심해 잠수 — 게임(DiveRun) ↔ 오버레이(DiveOverlay) 사이 모양 (bridge "deep:dive", 초당 약 8번)

export type DiveHud = {
  /** 지금 깊이 (m — 내려간 끝) · 이번 판 최대 깊이 */
  depth: number;
  maxDepth: number;
  zone: DiveZoneIdx;
  /** 산소 0..100 · 초당 줄어드는 양 (수압 포함) */
  o2: number;
  /** 산소 최대 (100 + 잠수 장비·동료 물고기) */
  o2Max: number;
  o2Rate: number;
  /** 수압 배율 (1 · 1.5 · 2) */
  pressure: number;
  /** 잠수 가방 (올라가야 정산) */
  bag: number;
  /** 12/6 잠수 가방 포인트 (10m당 3P + 수문장 10P — 구조선이면 절반) */
  bagPoints: number;
  kills: number;
  /** 막고 있는 통로 (없으면 null) */
  gate: { m: number; warden: boolean; left: number; total: number; blocked: boolean; lane: "short" | "risky" | null } | null;
  /** 갈림길 고르는 중 (왼쪽 짧은 길 / 오른쪽 위험한 길) */
  branch: boolean;
  /** 올라가는 중 남은 ms (아니면 null) */
  ascendMs: number | null;
  /** 심연 손전등 배터리 0..1 (심연 밖이면 null) */
  battery: number | null;
  /** 심연의 그림자가 오는 중 */
  shadow: boolean;
  /** 산소 거품 기둥 안 · 공기 주머니 방금 */
  refill: boolean;
  /** 12/6 수문장 싸움 중 (산소 감소 절반 — o2Rate에 이미 들어 있다) */
  wardenFight?: boolean;
  /** 판이 끝나 올라가기를 누를 수 없다 */
  done: boolean;
  /** 내 캐릭터 화면 상자 [l,t,r,b] (CSS px) — 위 판이 이 위면 반투명 */
  me?: [number, number, number, number];
};
