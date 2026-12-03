import { readItem, removeItem, writeItem } from "./storage";
import type { Me } from "./types";

// 12/3 이야기 「본 장면」 비트는 늘기만 한다 (서버 setStoryBeat·setStory1Beat는 OR).
// 그래서 내 정보 사본을 바꿀 때 늦게 도착한 옛 응답(장면 표시 POST보다 먼저 읽힌 /api/me 등)이 비트를 지우지 않게 OR로 합친다.
// 또 장면을 띄운 순간 이 기기에도 적어 두고(서버가 받았다고 답하면 지운다), 새로고침·다시 접속 때도 합친다
// → 표시 POST가 새로고침으로 끊겨도 같은 장면이 다시 뜨지 않고, 화면이 그 장면을 서버에 다시 보낸다 (StoryTalk).

/** 아직 서버가 받았다고 답하지 않은 본 장면 (s1 = 1장 비트, s = 2·3·4장 비트) */
export type PendingSeen = { s1: number; s: [number, number, number] };

const EMPTY: PendingSeen = { s1: 0, s: [0, 0, 0] };
const key = (acct: string) => `tomb.ui.storySeen.${acct}`;
const cache = new Map<string, PendingSeen>();

const bits = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);

export function readPendingSeen(acct: string): PendingSeen {
  const hit = cache.get(acct);
  if (hit) return hit;
  let v = EMPTY;
  try {
    const raw = JSON.parse(readItem(key(acct)) ?? "null") as { s1?: unknown; s?: unknown } | null;
    if (raw && typeof raw === "object") {
      const s = Array.isArray(raw.s) ? raw.s : [];
      v = { s1: bits(raw.s1), s: [bits(s[0]), bits(s[1]), bits(s[2])] };
    }
  } catch {
    v = EMPTY;
  }
  cache.set(acct, v);
  return v;
}

function save(acct: string, v: PendingSeen): void {
  cache.set(acct, v);
  if (!v.s1 && !v.s[0] && !v.s[1] && !v.s[2]) removeItem(key(acct));
  else writeItem(key(acct), JSON.stringify(v));
}

/** 장면을 띄웠다 (ch 1 = 1장) — 서버가 받을 때까지 이 기기에 적어 둔다 */
export function markPendingSeen(acct: string, ch: 1 | 2 | 3 | 4, bit: number): void {
  const cur = readPendingSeen(acct);
  if (ch === 1) save(acct, { ...cur, s1: cur.s1 | bit });
  else {
    const s = [...cur.s] as [number, number, number];
    s[ch - 2] |= bit;
    save(acct, { ...cur, s });
  }
}

/** 서버가 받았다 (표시 POST 성공) */
export function clearPendingSeen(acct: string, ch: 1 | 2 | 3 | 4, bit: number): void {
  const cur = readPendingSeen(acct);
  if (ch === 1) save(acct, { ...cur, s1: cur.s1 & ~bit });
  else {
    const s = [...cur.s] as [number, number, number];
    s[ch - 2] &= ~bit;
    save(acct, { ...cur, s });
  }
}

/**
 * 새 사본(next)의 본 장면 = next ∪ 같은 계정의 이전 사본(prev) ∪ 이 기기에 적어 둔 것(pending).
 * 다른 계정이면 prev는 보지 않는다. 바뀐 게 없으면 next 그대로 (같은 객체)
 */
export function mergeStorySeen(prev: Me | null, next: Me, pending: PendingSeen = EMPTY): Me {
  const same = !!prev && prev.accountId === next.accountId;
  let out = next;
  if (next.story1) {
    const s1 = next.story1.seen | (same ? (prev!.story1?.seen ?? 0) : 0) | pending.s1;
    if (s1 !== next.story1.seen) out = { ...out, story1: { ...next.story1, seen: s1 } };
  }
  if (next.story) {
    const ps = same ? prev!.story?.seen : undefined;
    const seen = next.story.seen.map((v, i) => v | (ps?.[i] ?? 0) | pending.s[i]) as [number, number, number];
    if (seen.some((v, i) => v !== next.story!.seen[i])) out = { ...out, story: { ...next.story, seen } };
  }
  return out;
}
