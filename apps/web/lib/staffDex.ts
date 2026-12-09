import { titleOfLook } from "@tomb/protocol";
import { peerOf } from "./ban";
import { cookStore } from "./cooking/store";
import { rewardState } from "./forage/dexReward";
import { getForageStore } from "./forage/store";
import type { DexRewardState } from "./forage/types";
import { HttpError } from "./http";
import { isStaff } from "./staff";
import { getAccounts } from "./store";
import { kstDay } from "./store/accounts";
import type { StoryView } from "./story";

// 12/4 운영자가 남의 도감을 볼 때만 더 주는 것 (도감 보상 진행·맵 배지 받은 기록·요리 도감·이야기 진행). 읽기만 — 바꾸는 것은 없다.
// 운영자인지는 언제나 서버가 본다 (lib/staff isStaff — 화면의 me.staff는 탭을 보일지만 정한다)

export type StaffDexTarget = { accountId: string } | { ch: number; sid: number } | { room: string; sid: number };

export type StaffDexView = {
  /** 도감 보상 진행 (분류마다 받은 것·받을 것) */
  reward: DexRewardState;
  /** 받은 기록 (맵 배지 등) */
  claims: Record<string, string>;
  /** 요리 도감 (CookDex가 그리는 것만 — 요리 칸·버프·주문은 안 준다). worn = 지금 단 칭호 (성공 확률 계산용) */
  cook: {
    xp: number;
    crafts: Record<string, number>;
    made: Record<string, number>;
    first: Record<string, string>;
    worn: string | null;
  };
  /** 이야기: 프롤로그 · 1장(본 장면 비트·완료·첫 걸음 비트) · 2·3·4장(진행·본 장면·읽고 받은 장) */
  story: {
    prologueSeen: boolean;
    story1: { seen: number; done: boolean; firstMask: number };
    view: StoryView;
  };
};

/** 운영자 전용: 그 사람의 도감 나머지. 운영자가 아니면 403, 없는 사람이면 404 */
export async function staffDexOf(viewerId: string, target: StaffDexTarget, now = Date.now()): Promise<StaffDexView> {
  if (!(await isStaff(viewerId))) throw new HttpError(403, "FORBIDDEN", "운영자 계정만 볼 수 있어요.");
  let acct: string;
  if ("accountId" in target) acct = target.accountId;
  else {
    const peer = await peerOf("ch" in target ? { ch: target.ch } : { room: target.room }, target.sid);
    if (!peer) throw new HttpError(404, "NOT_FOUND", "그 사람을 찾지 못했어요. 이미 나갔을 수 있어요.");
    acct = peer.visitorId;
  }
  const [d, stat, a] = await Promise.all([getForageStore().dex(acct), cookStore().stat(acct), getAccounts().get(acct, kstDay(now), now)]);
  if (!a.name && !Object.keys(d.dex).length) throw new HttpError(404, "NOT_FOUND", "모르는 사람이에요.");
  return {
    reward: rewardState(d.claims, d.pay),
    claims: d.claims,
    cook: {
      xp: stat.xp,
      crafts: stat.crafts,
      made: stat.made,
      first: stat.first,
      // 12/9 성공 확률은 능력 칭호 기준 (칸이 없는 옛 계정 = 보이는 칭호)
      worn: a.perkTitle !== undefined ? a.perkTitle : titleOfLook(a.equipped.filter((e) => e.until > now).map((e) => e.itemId)),
    },
    story: {
      prologueSeen: a.prologueSeen,
      story1: { seen: a.story1, done: a.retain.fsDone, firstMask: a.retain.fs },
      view: { p: a.story, seen: a.storySeen, claimed: a.storyClaimed },
    },
  };
}
