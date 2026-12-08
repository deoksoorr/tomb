// 12/7 포인트 기부 동상 광장 자리 (그림은 StatuePlaza.ts, 순위·기부는 lib/statue). 관람차·회전목마(타는 사람이 없음)를 숨기고 그 자리에 둔다.
// 놀이기구 코드는 그대로 남아 있다 — STATUE_PLAZA_ON을 false로 바꾸면 관람차·회전목마가 돌아오고 광장이 빠진다.
// 모닥불 광장 아래쪽(예전 회전목마·관람차 자리)에 1·2·3위 동상. 동상 크기는 정수 배율(도트가 뭉개지지 않게): 1위 ×4 · 2위 ×3 · 3위 ×2.
// 1위 전체 높이(받침+몸+왕관) ≈ 관람차 높이(≈100px). 깊이 = 받침 맨 아래 y → 동상 뒤(위쪽)로 걸어가면 동상에 가려진다.
// 충돌 = 받침 바닥 띠 + 화로·화분 굽만 (12/7 운영자: 받침은 못 뚫고 동상 뒤로는 지나가 가려지게 — statueColliders).

export type PedestalSpec = {
  rank: 1 | 2 | 3;
  /** 받침 맨 아래 가운데 (월드) */
  x: number;
  y: number;
  /** 동상 키 (발바닥 ~ 머리 꼭대기 px, 1배 도트로 다시 그린다 — 왕관 빼고) */
  fig: number;
  /** 받침 앞면 너비 */
  w: number;
  /** 받침 앞면 높이 (계단 포함) */
  h: number;
  /** 받침 윗면 깊이 (위에서 비스듬히 본 두께) */
  top: number;
  /** 계단 수 (앞으로 내민 단) */
  steps: number;
  /** 모양: 네모 블록(A) / 둥근 단(B) */
  round: boolean;
};

export type StatuePlazaPlan = {
  mode: "B";
  pedestals: PedestalSpec[];
  /** 동상 관리인 NPC (발) */
  npc: { x: number; y: number };
  /** 화로 (바닥 가운데) */
  braziers: { x: number; y: number }[];
  /** 화분·작은 트리 */
  pots: { x: number; y: number; kind: "tree" | "poinsettia" }[];
  /** 바닥 장식 */
  floor: { x: number; y: number; w: number; h: number; round: boolean };
};

export const STATUE_NPC_NAME = "동상 관리인 광택씨";
export const STATUE_NPC_LABEL = "동상 관리인에게 말 걸기";

// 12/7 운영자: B안(반원 광장)으로. 1위 전체 ≈ 83px(캐릭터의 4배쯤) · 2위 ≈ 73% · 3위 ≈ 64%. 받침 셋은 같은 높이,
// 2위·3위는 1위 가운데에서 같은 거리(좌우 대칭, 받침끼리 겹치지 않는 가장 가까운 거리), 판은 동상 바로 아래 가운데. 동상은 1배 도트로 다시 그린다 (statueArt)
const GAP = 58;
const B: StatuePlazaPlan = {
  mode: "B",
  pedestals: [
    { rank: 2, x: 720 - GAP, y: 612, fig: 40, w: 46, h: 21, top: 6, steps: 0, round: true },
    { rank: 1, x: 720, y: 632, fig: 54, w: 60, h: 21, top: 6, steps: 0, round: true },
    { rank: 3, x: 720 + GAP, y: 612, fig: 32, w: 42, h: 21, top: 6, steps: 0, round: true },
  ],
  npc: { x: 790, y: 678 },
  braziers: [
    { x: 720 - 46, y: 642 },
    { x: 720 + 46, y: 642 },
  ],
  pots: [
    { x: 720 - 100, y: 602, kind: "tree" },
    { x: 720 + 100, y: 602, kind: "tree" },
    { x: 720 - 112, y: 644, kind: "poinsettia" },
    { x: 720 + 112, y: 644, kind: "poinsettia" },
  ],
  floor: { x: 720, y: 622, w: 176, h: 62, round: true },
};

/** 동상 광장 스위치 (false = 예전처럼 관람차·회전목마) */
export const STATUE_PLAZA_ON: boolean = true;

/** 켜져 있으면 광장 배치 */
export function statuePlan(): StatuePlazaPlan | null {
  return STATUE_PLAZA_ON ? B : null;
}

/** 관람차·회전목마를 숨기는 중 */
export const ridesHidden = (): boolean => statuePlan() !== null;

/** 둥근 단의 윗면 타원 반높이 */
export const roundRy = (w: number): number => Math.max(3, Math.round(w * 0.13));

/** 동상 발 y (받침 윗면 가운데) */
export function pedestalFoot(p: PedestalSpec): number {
  if (p.round) return p.y - p.h - roundRy(p.w + 4);
  return p.y - p.h - Math.round(p.top / 2);
}

/** 광장 바닥에 덮여 숨기는 계절 소품 (호박·낙엽 — StatuePlaza.hideProps가 그림을 숨기고, layout.propCollider는 충돌을 뺀다: 이름판 앞을 보이지 않는 호박이 막지 않게) */
export function statueHidesProp(p: { kind: string; x: number; y: number }): boolean {
  const plan = statuePlan();
  if (!plan || (p.kind !== "pumpkin" && p.kind !== "leaves")) return false;
  const f = plan.floor;
  return p.x > f.x - f.w / 2 - 10 && p.x < f.x + f.w / 2 + 10 && p.y > 540 && p.y < 660;
}

/**
 * 12/7 운영자 「받침·횃불 기둥은 못 뚫고, 동상은 뒤로 지나갈 수 있게」: 충돌은 바닥 발자국만 (마을 소품과 같은 방식).
 *  - 받침: 아래 굽 타원이 덮는 바닥 띠 (좌우는 그림 끝까지 — 셋이 맞닿아 받침 사이로는 못 지나간다)
 *  - 횃불 기둥·트리 화분·포인세티아 화분: 바닥 굽만 / 관리인 몸
 * 동상 몸·왕관은 충돌이 없다 — 받침 바닥선(깊이 = 받침 맨 아래 y)보다 위로 걸어가면 동상 그림 뒤로 가려진다
 */
export function statueColliders(): { x: number; y: number; w: number; h: number }[] {
  const p = statuePlan();
  if (!p) return [];
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (const s of p.pedestals) {
    const W = s.w + 4; // 받침 그림 너비
    const depth = s.round ? roundRy(W - 2) * 2 + 2 : s.top + s.steps * 2;
    out.push({ x: s.x - W / 2, y: s.y - 1 - depth, w: W, h: depth });
  }
  out.push({ x: p.npc.x - 5, y: p.npc.y - 5, w: 10, h: 5 });
  for (const b of p.braziers) out.push({ x: b.x - 4, y: b.y - 4, w: 8, h: 4 });
  for (const t of p.pots) out.push(t.kind === "tree" ? { x: t.x - 4, y: t.y - 5, w: 8, h: 5 } : { x: t.x - 4, y: t.y - 4, w: 8, h: 4 });
  return out;
}

/** E: 관리인 앞 */
export function statueInteractables(): { id: string; kind: "portal"; portal: "statue"; x: number; y: number; r: number; ax: number; ay: number; label: string }[] {
  const p = statuePlan();
  if (!p) return [];
  const x = p.npc.x;
  const y = p.npc.y + 10;
  return [{ id: "portal:statue", kind: "portal", portal: "statue", x, y, r: 22, ax: x, ay: y, label: STATUE_NPC_LABEL }];
}
