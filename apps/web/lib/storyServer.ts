// 12/3 이야기 2·3·4장 서버 쪽 (lib/story): 행동 훅에서 진행을 올리고, 장을 끝낸 그 한 번에 보상을 준다.
//  - 2장 끝 → 선물함에 「조개껍데기 목걸이」 영구 (조개 할매가 보냄) · 3·4장 끝 → 칭호 (lib/titlesServer 지표 story3·story4 — 칭호 기억을 지워 바로 보이게)
//  - 훅 실패가 낚시·요리·사냥 정산을 막지 않는다 (로그만)
import { sendGift } from "./gifts";
import { getAccounts } from "./store";
import { STORY2_REWARD_ID, STORY2_REWARD_NAME, STORY_DOC_P1, STORY_DOC_P2, STORY_TOWER_LV, type StoryCh, type StoryOp, type StoryReadCh } from "./story";
import { forgetTitles } from "./titlesServer";

export const STORY2_GIFT_FROM = "조개 할매";
export const STORY2_GIFT_NOTE = `물때 기다려 줘서 고마워. 「${STORY2_REWARD_NAME}」, 목에 걸고 다녀.`;

function sendNecklace(acct: string, now: number) {
  return sendGift({ target: acct, targetName: null, from: STORY2_GIFT_FROM, note: STORY2_GIFT_NOTE, points: 0, items: [{ itemId: STORY2_REWARD_ID, count: 1, term: "perm" }] }, now);
}

/** 장 보상 (2장 = 목걸이 선물, 1·3·4장 = 칭호 — 칭호 기억을 지워 바로 보이게) */
async function rewardChapter(acct: string, ch: StoryReadCh, now: number): Promise<void> {
  if (ch === 2) await sendNecklace(acct, now);
  else forgetTitles(acct);
}

/** 12/3 옛 계정: 도감에서 그 장을 끝까지 읽음 → 보상 한 번 (읽기 시작 뒤 STORY_READ_MIN_MS — 저장소가 판정). 받았으면 true */
export async function storyClaimRead(acct: string, ch: StoryReadCh, now = Date.now()): Promise<boolean> {
  const ok = await getAccounts().storyClaim(acct, ch, now);
  if (ok) await rewardChapter(acct, ch, now);
  return ok;
}

/** 진행 한 번 + 끝낸 장 보상 (한 번만 — 저장소가 끝낸 순간에만 done을 준다) */
export async function storyTick(acct: string, op: StoryOp, n = 1, now = Date.now()): Promise<0 | StoryCh> {
  try {
    const r = await getAccounts().storyOp(acct, op, n);
    if (r.done) await rewardChapter(acct, r.done, now);
    return r.done;
  } catch (e) {
    console.error("[story] 진행 기록 실패", op, acct, e);
    return 0;
  }
}

/** 4장 퇴근 결재서: 야근 빌딩 판 하나에서 나온 장 수 (서버 굴림 — 1층 이상 깬 판만, 5층 이상이면 한 장 더 나올 수 있다) */
export function rollStoryDocs(floors: number, rand: () => number = Math.random): number {
  if (floors < 1) return 0;
  return (rand() < STORY_DOC_P1 ? 1 : 0) + (floors >= 5 && rand() < STORY_DOC_P2 ? 1 : 0);
}

/** 야근 빌딩 판 끝: 결재서를 굴려 4장 중이면 센다 (4장이 아니면 저장소가 무시 — 굴려서 0장이면 명령도 안 쓴다) */
export async function storyTowerRun(acct: string, floors: number, now = Date.now()): Promise<void> {
  const n = rollStoryDocs(floors);
  if (n > 0) await storyTick(acct, "docs", n, now);
}

const g = globalThis as typeof globalThis & { __tombStory4Open?: Set<string> };
/**
 * 4장 시작: 사냥터 Lv.50이면 (사냥터 입장 GET /api/rpg · 판 끝). 이 서버 안에서 한 번 연 계정은 다시 명령을 쓰지 않는다
 * (이미 Lv.50인 옛 계정은 다음 사냥터 입장 때 시작)
 */
export async function storyHuntLevel(acct: string, level: number, now = Date.now()): Promise<void> {
  if (level < STORY_TOWER_LV) return;
  const seen = (g.__tombStory4Open ??= new Set());
  if (seen.has(acct)) return;
  await storyTick(acct, "open", 4, now);
  if (seen.size > 50_000) seen.clear();
  seen.add(acct);
}
