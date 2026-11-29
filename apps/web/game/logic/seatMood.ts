import type { StateName } from "@tomb/protocol";

// 24번 벤치 상태: 언제 고를 수 있고(서버가 받는 때와 맞춘다), 어느 자세에서 무엇을 그리는지.
// 서버(realtime channel onMood)는 어떤 자리든 잡았거나 수영·잠수 중이면 받는다 — 화면도 같은 때 고르게 한다.

/** 내 캐릭터가 지금 벤치 상태를 고를 수 있는지 판단하는 데 쓰는 값 */
export type MoodPose = {
  state: StateName;
  /** 의자·벤치 자리 (Player.seat) */
  seat: boolean;
  /** 나무·그네·해먹 같은 매달리는 자리 (Player.anchored) */
  anchored: boolean;
  /** 조각배 자리 (Player.inBoat) — 배 위 낚시 포함 */
  inBoat: boolean;
  /** 11/29 물가 낚시 자리에 앉아 낚시 중 (Foraging.atSpot — 바닥 앉기라 seat가 없다. 자동 낚시·좌대 포함) */
  fishing: boolean;
};

/** 벤치 상태를 고를 수 있는 때: 의자·그네·나무·해먹·배·놀이기구 같은 자리, 11/29 낚시 자리, 수영·잠수 */
export function moodPickable(p: MoodPose): boolean {
  if (p.seat || p.anchored || p.inBoat) return true;
  if (p.state === "swim" || p.state === "dive") return true;
  // 낚시 자리는 바닥 앉기 자세 — 맨바닥 앉기(자리 없음)는 서버가 받지 않으니 낚시 중일 때만
  return p.fishing && p.state === "sitGround";
}

/**
 * 머리 위 아이콘을 띄우는 자세: 의자·벤치 + 11/29 낚시(물가 낚시 자리 = 바닥 앉기, 배 위 낚시 = 조각배).
 * 손 소품은 의자 자세(sitChair)에서만 — 앉은 자세 기준점(seatedAnchors)이 의자 자세 것이라 바닥에선 헤드폰이 머리 위에 뜨고,
 * 무릎 소품(책·머그잔)은 낚싯대 손잡이와 겹친다. 바닥 앉기는 서버가 낚시 자리(어떤 자리든 잡은 사람)일 때만 상태를 받으니,
 * 맨바닥에 앉은 사람에게는 상태가 없다
 */
export function moodShownIn(state: StateName): { icon: boolean; prop: boolean } {
  const icon = state === "sitChair" || state === "sitGround" || state === "boat";
  return { icon, prop: state === "sitChair" };
}
