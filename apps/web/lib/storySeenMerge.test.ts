import { describe, expect, it } from "vitest";
import { EMPTY_STORY, pendingStory, storyBit, type StoryView } from "./story";
import { STORY1_BIT } from "./story1";
import { clearPendingSeen, markPendingSeen, mergeStorySeen, readPendingSeen } from "./storySeenMerge";
import type { Me } from "./types";

// 12/3 QA: 2장 조개 할매 첫 만남(4쪽)이 낚시 직후 새로고침하면 한 번 더 떴다 — 늦게 온 /api/me 사본이 「본 장면」 비트를 덮어쓰거나,
// 표시 POST가 새로고침으로 끊겼다. 본 장면 비트는 늘기만 하니 OR로 합치고, 서버가 받을 때까지 이 기기에 적어 둔다.

const view = (seen2: number, p: Partial<StoryView["p"]> = {}): StoryView => ({ p: { ...EMPTY_STORY, s2o: 1, s2f: 1, ...p }, seen: [seen2, 0, 0], claimed: 0 });
const me = (acct: string, seen2: number, s1 = 0): Me => ({ accountId: acct, prologueSeen: true, story1: { seen: s1, done: false }, story: view(seen2) }) as unknown as Me;
const meet = storyBit(2, "meet");
const start = storyBit(2, "start");
const beats = (m: Me) => pendingStory(m.story!, { map: "sea", talked: new Set(["clamgran"] as const) }).map((b) => `${b.ch}:${b.beat}`);

describe("story seen merge (장면 두 번 안 뜨게)", () => {
  it("늦게 온 옛 사본이 본 장면을 지우지 않는다 (같은 계정)", () => {
    const shown = me("a", start | meet);
    const late = me("a", start);
    expect(beats(late)).toContain("2:meet");
    const merged = mergeStorySeen(shown, late);
    expect(merged.story!.seen[0]).toBe(start | meet);
    expect(beats(merged)).not.toContain("2:meet");
  });

  it("다른 계정 사본은 합치지 않는다", () => {
    const merged = mergeStorySeen(me("a", start | meet, STORY1_BIT.start), me("b", 0));
    expect(merged.story!.seen).toEqual([0, 0, 0]);
    expect(merged.story1!.seen).toBe(0);
  });

  it("새로고침: 표시 POST가 끊겨 서버엔 없어도 이 기기에 적어 둔 장면은 다시 안 뜬다 · 서버가 받으면 지운다", () => {
    markPendingSeen("r", 2, meet);
    markPendingSeen("r", 1, STORY1_BIT.start);
    const fromServer = me("r", start);
    const merged = mergeStorySeen(null, fromServer, readPendingSeen("r"));
    expect(beats(merged)).not.toContain("2:meet");
    expect(merged.story1!.seen & STORY1_BIT.start).toBeTruthy();
    clearPendingSeen("r", 2, meet);
    clearPendingSeen("r", 1, STORY1_BIT.start);
    expect(readPendingSeen("r")).toEqual({ s1: 0, s: [0, 0, 0] });
  });

  it("바뀐 게 없으면 같은 객체", () => {
    const m = me("a", start);
    expect(mergeStorySeen(me("a", start), m)).toBe(m);
  });
});
