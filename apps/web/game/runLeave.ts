import type { RunResult } from "@/lib/rpg/types";

// 12/7 판 도중 창 닫기·새로고침·뒤로 가기·다른 사이트로 이동 대비 (실서버: 심해 잠수 도중 창을 닫아 깊이·진주·포인트가 통째로 사라졌다).
// 판 결과는 끝날 때 한 번에 보내는 구조라, 페이지가 사라질 때 지금까지 상태를 「그만둔 판」으로 보낸다 — 판 안 [그만두기]와 같은 결과·같은 서버 검증.
//  - 판을 연 쪽(사냥 창 HuntLobby · 심해 DeepHostScene · 회장님 독대 ChairmanHostScene)이 armLeave(보낼 요청 만들기)로 건다. 판 결과를 보내면 disarmLeave
//  - 판 씬(game/rpg/base · HuntScene)은 setRunSnap으로 「지금 그만두면 보낼 결과」를 부작용 없이 만든다
//  - 실제로 페이지가 사라질 때(beforeunload · pagehide persisted=false)만 keepalive로 보낸다. 탭만 숨기면(폰 홈 버튼) 판은 이어진다
//  - 숨길 때마다 그 결과를 이 탭 sessionStorage에 남긴다 → 숨은 채 브라우저가 탭을 버렸다가 다시 열면(폰) 다음 로드에서 보낸다. 다시 보이면 지운다
//  - 보낸 뒤 bfcache로 되살아나면(판 티켓은 이미 씀) 새로고침
//  - 서버는 body.left가 있으면 「지난 판은 창이 닫혀…」 한 줄을 남기고, 다음 로드에서 한 번 알린다 (takeLeftNote)
// 같은 판을 두 번 보내도 서버가 한 번만 받는다 (티켓 한 번만 쓰기 — 409·410)

export type LeaveReq = { path: string; body: Record<string, unknown> };

/** 판 씬이 만드는 「지금 그만두면」 결과 */
export type RunSnap =
  | { kind: "run"; result: RunResult }
  | { kind: "deep"; result: Record<string, unknown> & { floors: number; floorMs: number[]; durationMs: number } }
  | { kind: "chair"; started: boolean; damage: number; durationMs: number; god?: boolean };

const PENDING_KEY = "tomb.runLeave";
const NOTE_KEY = "tomb.runLeftNote";
/** 남긴 결과를 다음 로드에서 보낼 수 있는 시간 (그보다 오래되면 서버도 티켓 시간이 지났다고 거절한다) */
const PENDING_MAX_MS = 2 * 3_600_000;
/** 알림 묻기 간격 (첫 번째는 바로) */
const NOTE_RETRY_MS = [0, 1_500, 4_000];

let snapFn: (() => RunSnap | null) | null = null;
let build: (() => LeaveReq | null) | null = null;
let sent = false;
let hooked = false;

/** 판 씬: 지금 그만두면 보낼 결과 (null = 판이 없거나 이미 결과를 보냄) */
export function setRunSnap(fn: (() => RunSnap | null) | null): void {
  snapFn = fn;
}
export function clearRunSnap(fn: () => RunSnap | null): void {
  if (snapFn === fn) snapFn = null;
}
export function runSnap(): RunSnap | null {
  try {
    return snapFn?.() ?? null;
  } catch {
    return null;
  }
}

/** 판 시작: 페이지가 사라지면 보낼 요청 만들기를 건다 */
export function armLeave(fn: () => LeaveReq | null): void {
  build = fn;
  sent = false;
  hook();
}

/** 판 결과를 보냈다(또는 판이 닫혔다) → 풀고 남긴 결과도 지운다 */
export function disarmLeave(): void {
  build = null;
  dropPending();
}

/** 페이지가 사라지며 이미 보냈다 (같은 판을 다시 보내지 않게) */
export const leaveSent = (): boolean => sent;

function current(): LeaveReq | null {
  if (!build) return null;
  try {
    const r = build();
    return r ? { path: r.path, body: { ...r.body, left: true } } : null;
  } catch {
    return null;
  }
}

function savePending(r: LeaveReq): void {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...r, at: Date.now() }));
  } catch {
    // 저장소를 못 쓰면 페이지가 사라질 때 보내기만
  }
}
function dropPending(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // 무시
  }
}
function markNote(): void {
  try {
    localStorage.setItem(NOTE_KEY, String(Date.now()));
  } catch {
    // 무시 (알림만 못 본다)
  }
}

/** 페이지가 사라진다: 지금까지 상태로 그만둔 판을 보낸다 (한 번) */
function onLeave(): void {
  if (sent) return;
  const r = current();
  if (!r) return;
  sent = true;
  savePending(r);
  markNote();
  try {
    void fetch(r.path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r.body), credentials: "same-origin", keepalive: true }).catch(() => undefined);
  } catch {
    // 떠나는 중이라 무시 (남긴 결과는 다음 로드에서)
  }
}

function hook(): void {
  if (hooked || typeof window === "undefined") return;
  hooked = true;
  window.addEventListener("beforeunload", onLeave);
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) onLeave();
  });
  // 보낸 뒤 bfcache로 되살아남: 판 티켓은 이미 썼다 → 새로 불러 알림으로
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && sent) location.reload();
  });
  document.addEventListener("visibilitychange", () => {
    if (sent) return;
    if (document.visibilityState === "hidden") {
      const r = current();
      if (r) savePending(r);
    } else dropPending();
  });
}

/**
 * 게임이 뜰 때 한 번: 지난번에 숨은 채 사라진 판이 남아 있으면 보내고, 창이 닫혀 끝난 판 알림을 받는다.
 * 알림 한 줄(없으면 null) — 화면은 기존 알림(showToast)으로
 */
let resumed: Promise<string | null> | null = null;
export function resumeLeftRun(): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  // 페이지마다 한 번 (개발 모드 이펙트 두 번 부름에도 알림이 한 번 뜨게 — 기다리는 쪽은 같은 결과를 받는다)
  return (resumed ??= resumeOnce());
}
async function resumeOnce(): Promise<string | null> {
  let pending: (LeaveReq & { at?: number }) | null = null;
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    pending = raw ? (JSON.parse(raw) as LeaveReq & { at?: number }) : null;
  } catch {
    pending = null;
  }
  dropPending();
  let flagged = false;
  try {
    flagged = localStorage.getItem(NOTE_KEY) !== null;
  } catch {
    // 무시
  }
  if (pending && typeof pending.path === "string" && /^\/api\//.test(pending.path) && pending.body && Date.now() - (pending.at ?? 0) < PENDING_MAX_MS) {
    flagged = true;
    // 이미 받은 판이면 서버가 409 — 그대로 넘어간다
    await fetch(pending.path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...pending.body, left: true }), credentials: "same-origin" }).catch(() => undefined);
  }
  if (!flagged) return null;
  try {
    localStorage.removeItem(NOTE_KEY);
  } catch {
    // 무시
  }
  // 새로고침이면 나갈 때 보낸 요청이 아직 서버에서 도는 중일 수 있다 → 알림이 없으면 조금 뒤 두 번 더 묻는다
  for (const wait of NOTE_RETRY_MS) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch("/api/me/left-run", { method: "POST", credentials: "same-origin", cache: "no-store" });
      if (!res.ok) return null;
      const j = (await res.json()) as { note?: unknown };
      if (typeof j.note === "string" && j.note) return j.note;
    } catch {
      return null;
    }
  }
  return null;
}
