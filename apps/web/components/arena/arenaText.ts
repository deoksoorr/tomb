import {
  ARENA_LOSE_P,
  ARENA_REWARD_DAILY,
  ARENA_ROUND_MS,
  ARENA_SAME_OPP_DAILY,
  ARENA_STAKE_FEE,
  ARENA_STAKE_MIN_AGE_DAYS,
  ARENA_SUDDEN_MS,
  ARENA_TEAM_NAMES,
  ARENA_TEAM_SIZE,
  ARENA_WIN_P,
  arenaStakePayout,
  type ArenaCancelWhy,
  type ArenaDenyWhy,
  type ArenaEndWhy,
  type ArenaMode,
  type ArenaPay,
  type ArenaQEntry,
  type ArenaRoundWhy,
  type ArenaTeam,
} from "@tomb/protocol";
import type { ArenaMeResponse } from "@/lib/arena/types";

// 12/3 눈싸움 배틀존 문구 (해요체, 표준 게임 용어 — HP·쿨타임·처치·획득). 화면 컴포넌트는 여기 글만 쓴다.

export const modeName = (m: ArenaMode): string => (m === "1v1" ? "1대1" : "2대2");
export const teamName = (t: ArenaTeam): string => ARENA_TEAM_NAMES[t];
export const pts = (n: number): string => `${n.toLocaleString("ko-KR")}P`;

/** 규칙 요약 (게시판 창) */
export const RULES: readonly string[] = [
  "HP 100 · 한 대 맞으면 HP 20이 줄어요",
  `3판 2선승 · 한 판 ${ARENA_ROUND_MS / 1000}초 · 시간이 끝나면 HP가 많은 팀이, 같으면 ${ARENA_SUDDEN_MS / 1000}초 서든데스`,
  "눈덩이는 무제한 · F(폰은 [던지기])로 가는 쪽에 던지고, 달리기도 돼요",
  `하루 ${ARENA_REWARD_DAILY}판까지 보상이 있어요 (승 ${ARENA_WIN_P}P · 패 ${ARENA_LOSE_P}P)`,
  `포인트 걸기는 이긴 사람이 ${Math.round((1 - ARENA_STAKE_FEE) * 100)}%를 받고, ${Math.round(ARENA_STAKE_FEE * 100)}%는 사라져요`,
];

export function denyText(why: ArenaDenyWhy): string {
  switch (why) {
    case "far":
      return "게시판 가까이에서 신청할 수 있어요.";
    case "busy":
      return "준비 확인 중이에요. 준비를 눌러 주세요.";
    case "full":
      return "줄이 꽉 찼어요. 잠시 후 다시 신청해 주세요.";
    case "stake":
      return "포인트 걸기는 1대1만 할 수 있어요.";
    case "state":
      return "이미 줄을 서 있어요.";
    case "map":
      return "마을에 있을 때만 신청할 수 있어요.";
    case "match":
      return "경기 중에는 신청할 수 없어요.";
    case "team":
      return "그 팀은 자리가 꽉 찼어요. 다른 팀을 골라 주세요.";
    default:
      return "지금은 신청할 수 없어요.";
  }
}

/** 2대2 게시판 팀 자리: 팀을 고른 사람 [빨강, 파랑] (팀마다 ARENA_TEAM_SIZE칸) + 아무 팀으로 선 사람 (선 차례대로) */
export function teamSlots(q: readonly ArenaQEntry[]): { teams: [ArenaQEntry[], ArenaQEntry[]]; any: ArenaQEntry[]; size: number } {
  const duo = q.filter((e) => e.mode === "2v2");
  return {
    teams: [duo.filter((e) => e.tm === 0), duo.filter((e) => e.tm === 1)],
    any: duo.filter((e) => e.tm !== 0 && e.tm !== 1),
    size: ARENA_TEAM_SIZE["2v2"],
  };
}

/** 줄 한 사람의 방식 글: 「1대1 · 300P」 「2대2 · 빨강 팀」 「2대2 · 아무 팀」 */
export function queueLabel(e: ArenaQEntry): string {
  if (e.mode === "2v2") return `${modeName(e.mode)} · ${e.tm === 0 || e.tm === 1 ? `${teamName(e.tm)} 팀` : "아무 팀"}`;
  return `${modeName(e.mode)}${e.stake ? ` · ${pts(e.stake)}` : ""}`;
}

/** 준비 확인·시작 취소 (name = 원인이 된 사람, mine = 나 때문) */
export function cancelText(why: ArenaCancelWhy, name?: string, mine?: boolean): string {
  const who = name ? `${name}님이` : "상대가";
  const whose = name ? `${name}님의` : "상대의";
  switch (why) {
    case "decline":
      return mine ? "대결을 거절해서 줄에서 빠졌어요." : `${who} 거절해서 대결이 취소됐어요. 줄은 그대로예요.`;
    case "timeout":
      return mine ? "준비를 누르지 않아 줄에서 빠졌어요." : `${who} 준비하지 않아 대결이 취소됐어요. 줄은 그대로예요.`;
    case "left":
      return mine ? "마을을 떠나서 대결이 취소됐어요." : `${who} 마을을 떠나 대결이 취소됐어요. 줄은 그대로예요.`;
    case "stakeAge":
      return mine ? `포인트 걸기는 가입한 지 ${ARENA_STAKE_MIN_AGE_DAYS}일이 지나야 할 수 있어요.` : `${who} 아직 포인트 걸기를 할 수 없어 취소됐어요.`;
    case "stakeCap":
      return mine ? "오늘 걸 수 있는 포인트를 다 썼어요." : `${who} 오늘 걸 수 있는 포인트를 다 써서 취소됐어요.`;
    case "stakePoints":
      return mine ? "포인트가 모자라 대결이 취소됐어요." : `${whose} 포인트가 모자라 취소됐어요.`;
    case "stakeOff":
      return "지금은 포인트 걸기를 쉬고 있어요.";
    case "web":
      return "서버가 바빠 시작하지 못했어요. 다시 신청해 주세요.";
    default:
      return "대결이 취소됐어요.";
  }
}

/** 판 결과 띠: 큰 글 + 작은 설명 */
export function roundText(win: ArenaTeam | -1, why: ArenaRoundWhy): { big: string; small: string } {
  if (win === -1) return { big: "무승부", small: "서든데스에서도 아무도 못 맞혔어요" };
  const big = `${teamName(win)} 승리`;
  switch (why) {
    case "ko":
      return { big, small: "상대 팀을 모두 쓰러뜨렸어요" };
    case "time":
      return { big, small: "시간 종료 · HP가 더 많아요" };
    case "sudden":
      return { big, small: "서든데스 한 방!" };
    case "dc":
      return { big, small: "상대가 자리를 비웠어요" };
    default:
      return { big, small: "" };
  }
}

/** 경기 끝 띠 (구경꾼 포함) */
export function endText(win: ArenaTeam | -1, why: ArenaEndWhy, sc: [number, number]): { big: string; small: string } {
  if (why === "void") return { big: "무효 경기", small: "건 포인트는 돌려드려요" };
  if (win === -1) return { big: "무승부", small: `빨강 ${sc[0]} : ${sc[1]} 파랑` };
  return { big: `${teamName(win)} 승리!`, small: `빨강 ${sc[0]} : ${sc[1]} 파랑` };
}

/** 결과 창 머리 (내 쪽에서) */
export function outcome(win: ArenaTeam | -1, why: ArenaEndWhy, tm: ArenaTeam): "win" | "lose" | "draw" | "void" {
  if (why === "void") return "void";
  if (win === -1) return "draw";
  return win === tm ? "win" : "lose";
}

export const OUTCOME_TEXT: Record<"win" | "lose" | "draw" | "void", string> = { win: "승리!", lose: "패배", draw: "무승부", void: "무효 경기" };

/** 결과 창 보상 줄 (pay가 아직 없으면 정산 중) */
export function payLines(pay: ArenaPay | null, stake: number, result: "win" | "lose" | "draw" | "void"): string[] {
  if (!pay) return ["보상을 정산하는 중이에요…"];
  const out: string[] = [];
  if (pay.p > 0) out.push(`참가 보상 +${pts(pay.p)} 획득`);
  if (pay.s > 0) out.push(`포인트 걸기 +${pts(pay.s)} 획득`);
  if (pay.back && pay.back > 0) out.push(`건 ${pts(pay.back)}를 돌려받았어요`);
  if (stake > 0 && result === "lose") out.push(`건 ${pts(stake)}를 잃었어요`);
  if (pay.why === "day") out.push(`오늘 보상 ${ARENA_REWARD_DAILY}판을 다 받았어요`);
  else if (pay.why === "opp") out.push(`같은 상대와는 하루 ${ARENA_SAME_OPP_DAILY}판까지만 보상이 있어요`);
  else if (pay.why === "void") out.push("무효 경기라 참가 보상이 없어요");
  if (pay.title) out.push(`새 칭호 「${pay.title}」 획득`);
  if (result === "win" && pay.wins) out.push(`누적 ${pay.wins.toLocaleString("ko-KR")}승`);
  if (!out.length) out.push("이번 경기 보상은 없어요");
  return out;
}

/** 포인트 걸기 금액을 고를 수 없는 까닭 (고를 수 있으면 null) */
export function stakeBlock(me: ArenaMeResponse | null, amount: number): string | null {
  if (!me) return "기록을 불러오는 중이에요";
  if (!me.stake.ok) return `가입한 지 ${ARENA_STAKE_MIN_AGE_DAYS}일이 지나면 걸 수 있어요`;
  if (me.points < amount) return "포인트가 모자라요";
  if (me.stake.usedToday + amount > me.stake.cap) return `오늘은 ${pts(Math.max(0, me.stake.cap - me.stake.usedToday))}까지 더 걸 수 있어요`;
  return null;
}

/** 「이기면 +180P」 */
export function stakeWinText(amount: number): string {
  return `이기면 +${pts(arenaStakePayout(amount))}`;
}
