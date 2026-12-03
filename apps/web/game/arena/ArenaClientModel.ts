import {
  ARENA_FENCE,
  ARENA_FIELD,
  ARENA_GATE,
  ARENA_PILE_REACH,
  ARENA_PILES,
  ARENA_THROW_CD_MS,
  ARENA_YARD,
  inArenaFence,
  type ArenaFighterView,
  type ArenaMode,
  type ArenaPay,
  type ArenaStateView,
  type ArenaTeam,
  type Sid,
} from "@tomb/protocol";

// 12/3 눈싸움 배틀존 화면 쪽 순수 계산 (서버가 보낸 arState를 읽기만 — 판정은 모두 서버).
// 장면(ArenaMatch)·UI(components/arena)가 같이 쓰고 Phaser 없이 테스트한다.

/** 경기가 열려 있는 단계 (3·2·1 · 경기 · 서든데스 · 쉬는 시간). end는 결과만 잠깐 보여 주는 단계라 선수 제한을 푼다 */
export function arenaActive(s: ArenaStateView | null | undefined): s is ArenaStateView {
  return !!s && (s.ph === "count" || s.ph === "live" || s.ph === "sudden" || s.ph === "break");
}

/** 던지기가 되는 단계 */
export function arenaThrowing(s: ArenaStateView | null | undefined): boolean {
  return !!s && (s.ph === "live" || s.ph === "sudden");
}

export function fighterOf(s: ArenaStateView | null | undefined, sid: Sid | null | undefined): ArenaFighterView | null {
  if (!s || sid === null || sid === undefined) return null;
  for (const p of s.p) if (p.sid === sid) return p;
  return null;
}

/** 이번 경기에서 내 팀 (선수가 아니면 null) */
export function teamOf(s: ArenaStateView | null | undefined, sid: Sid | null | undefined): ArenaTeam | null {
  return fighterOf(s, sid)?.tm ?? null;
}

/** 이 단계가 끝날 때까지 남은 ms (서버 시각 now 기준, 0 아래로는 안 간다) */
export function phaseLeft(s: ArenaStateView, serverNow: number): number {
  return Math.max(0, s.end - serverNow);
}

/** 「1:05」 */
export function clockText(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** 살아 있는(이번 판 HP가 남은) 상대 */
export function aliveEnemies(s: ArenaStateView | null | undefined, my: ArenaTeam): ArenaFighterView[] {
  return s ? s.p.filter((p) => p.tm !== my && !p.out && p.hp > 0) : [];
}

/** (x,y)에서 퍼 담을 수 있는 눈 더미 번호 (없으면 -1) — 서버와 같은 거리 */
export function pileNear(x: number, y: number, reach = ARENA_PILE_REACH): number {
  let best = -1;
  let bd = reach;
  ARENA_PILES.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** 경기장 둘레 (그림 구역을 pad만큼 넓힌 곳) 안인가 — 구경꾼에게 작은 점수판을 보여 준다 */
export function nearArena(x: number, y: number, pad = 80): boolean {
  const Y = ARENA_YARD;
  return x >= Y.x - pad && x <= Y.x + Y.w + pad && y >= Y.y - pad && y <= Y.y + Y.h + pad;
}

/** 선수 발 위치를 경기장 안으로 (서버 clampToArenaField와 같다). 바뀌었으면 새 자리, 아니면 null */
export function clampFighter(x: number, y: number): { x: number; y: number } | null {
  const nx = Math.max(ARENA_FIELD.x0, Math.min(ARENA_FIELD.x1, x));
  const ny = Math.max(ARENA_FIELD.y0, Math.min(ARENA_FIELD.y1, y));
  return nx === x && ny === y ? null : { x: nx, y: ny };
}

/** 12/3 울타리 안에 있어도 되는가: 지금 경기(끝 화면 포함)의 선수만 — 경기가 없으면 아무도 (서버 ArenaHall.mayEnter와 같다) */
export function mayEnterArena(s: ArenaStateView | null | undefined, sid: Sid | null | undefined): boolean {
  return !!fighterOf(s, sid);
}

/** 울타리에 막혔을 때 안내 (경기 중이면 선수만, 아니면 게시판으로) */
export function keepOutHint(s: ArenaStateView | null | undefined): string {
  return s ? "경기 중인 선수만 들어갈 수 있어요." : "게시판에서 대결을 신청하세요.";
}

/**
 * 선수가 아닌 사람(경기가 없을 때는 모두)이 울타리 안에 들어섰다 → 들어오기 전 자리(밖이면)나 입구 바로 바깥으로 되돌린다.
 * 안 들어섰으면 null. (서버도 들어온 사람을 arPos로 내보낸다 — 화면은 먼저 막는다)
 */
export function keepOut(x: number, y: number, prevX: number, prevY: number): { x: number; y: number } | null {
  if (!inArenaFence(x, y)) return null;
  if (!inArenaFence(prevX, prevY)) return { x: prevX, y: prevY };
  return { x: Math.max(ARENA_GATE.x0, Math.min(ARENA_GATE.x1, x)), y: ARENA_FENCE.y0 - 4 };
}

export type ThrowCheck = "ok" | "cool" | "empty" | "wait";

/** 지금 던질 수 있는가: wait = 경기 단계가 아니다, cool = 쿨타임, empty = 눈덩이 없음 */
export function canThrow(s: ArenaStateView | null | undefined, me: ArenaFighterView | null, lastAt: number, now: number): ThrowCheck {
  if (!me || !arenaThrowing(s) || me.out || me.hp <= 0) return "wait";
  if (now - lastAt < ARENA_THROW_CD_MS) return "cool";
  if (me.am <= 0) return "empty";
  return "ok";
}

/** 준비 확인 (arCheck + 준비한 사람). until = 이 화면 시계 (ms) */
export type ArenaCheckView = {
  id: string;
  mode: ArenaMode;
  stake: number;
  until: number;
  who: { sid: Sid; name: string; tm: ArenaTeam }[];
  ok: Sid[];
  me: Sid | null;
  /** 내가 답했다 (준비) */
  answered: boolean;
};

/** arCheckOk 반영 (같은 판일 때만, 같은 사람은 한 번) */
export function checkOk(c: ArenaCheckView | null, id: string, sid: Sid): ArenaCheckView | null {
  if (!c || c.id !== id || c.ok.includes(sid)) return c;
  return { ...c, ok: [...c.ok, sid], answered: c.answered || sid === c.me };
}

/** 경기가 끝난 뒤 결과 창 (선수에게만). pay는 웹 정산(arPaid)이 오면 채운다 */
export type ArenaResultView = {
  id: string;
  mode: ArenaMode;
  stake: number;
  win: ArenaTeam | -1;
  sc: [number, number];
  why: "win" | "draw" | "void";
  tm: ArenaTeam;
  pay: ArenaPay | null;
};
