import { campRaftOfSpot, RAFT_AUTO_EVERY_MS, seaFarmCanonSpot, seaFarmOfSpot, RAFT_GEAR_TIER_NAME, tideOpen, workZoneById, type FishWater, type RaftGearTier, type WorkKind, type WorkZoneId } from "@tomb/protocol";
import { GATHER_NODES, GRADE_LABEL, GRADE_U, NODE_CAT, nodeOnMap, nodeWheres, WATER_WHERES, type Species, type Where } from "./catalog";
import { BITE_MAX_MS, BITE_MIN_MS, candidates, conditionsAt, gradeMin10, hash01, rareBoostMul, reelMinMs, rollSize10, sizeText, weightOf, type Cond } from "./rules";
import { FN_VALUE } from "../cooking/catalog";
import { autoFishCapOn, FISH_RANK_OPEN_TEXT, fishRankOpen } from "./fishRankRule";

// 자동 낚시 규칙 (순수 함수 — 서버가 쓰고 테스트한다).
// 클라이언트 프레임이 아니라 서버 시각으로 센다: 켤 때 세션(시작 시각·자리·채널·물 종류·시드)을 저장하고,
// "살아 있다"는 신호(정산 요청·머무르기 기록 /api/me/presence)가 올 때마다 직전 신호와의 간격을 접속 구간으로 쌓는다.
//  - 간격이 AUTO_BEAT_GAP_MS 이하면 그동안 접속해 있던 것으로 본다 (숨은 탭은 머무르기 기록이 30분마다 온다)
//  - 그보다 길면 끊겼던 것으로 보고 그 구간은 세지 않는다
// 접속 구간을 이어 붙인 시간 AUTO_FISH_EVERY_MS마다 찌를 한 번 올리고, 그때 AUTO_CATCH_CHANCE 확률로 한 마리가 걸린다.
// k번째 시도는 그 시간이 채워진 "그 시각"의 시간대·날씨·계절로 세션 시드 + 번호로 결정적으로 굴린다
// (걸렸는지도 시드 + 번호로) → 같은 정산을 다시 계산해도 결과가 같다.
// 11/19 「편하게 노는 게임」 개편: 하루 75마리 한도를 없앴다. 대신 시도마다 25%만 걸려 직접 낚시보다 확실히 느리다.

/** 직접 낚을 때 한 마리 평균 (입질 평균 + 보통 손맛(2)의 최소 감기 시간) */
export const DIRECT_FISH_AVG_MS = (BITE_MIN_MS + BITE_MAX_MS) / 2 + reelMinMs(2);
/** 자동 낚시는 직접 낚을 때 평균의 2.5배마다 찌를 한 번 올린다 (30초) */
export const AUTO_FISH_EVERY_MS = Math.round(DIRECT_FISH_AVG_MS * 2.5);
/**
 * 11/19 자동 낚시 한 번에 걸릴 확률. 직접 낚시는 입질이 늘 오고 손으로 감으면 거의 다 낚는다.
 * 자동은 30초마다 25% → 평균 2분에 한 마리 (한 시간 약 30마리, 직접 낚시 평균 12초의 약 1/10).
 * 12/1 운영자: 25% → 35% (한 시간 약 42마리 · 좌대 약 84마리). 자동 채집도 같은 값을 쓴다
 */
export const AUTO_CATCH_CHANCE = 0.35;
/** 12/1 요리 버프 「자동 낚시 확률 +10%p」 (lib/cooking FN_VALUE.auto) — 그 시도 시각에 버프가 걸려 있었으면 0.35 → 0.45. 자동 채집·좌대도 같다 */
export const AUTO_FOOD_BONUS = FN_VALUE.auto;
/** 세션에 적어 두는 버프 시간 구간 수 상한 (오래된 것부터 버린다) */
export const AUTO_FOOD_WINDOWS_MAX = 8;
/**
 * 11/22 운영자: 한 세션 6시간 제한(예전 AUTO_FISH_MAX_MS)을 없앴다. 끝나는 것은 끄기(움직임·일어남·탭 닫기 — AUTO_BEAT_GAP_MS)와
 * 바닷가 갯바위 물때(tide)뿐이고, 가방이 가득 차면 팔 때까지 쉰다. 저장 값 end는 그대로 두되(JSON에 Infinity를 못 넣는다) 물때가 아니면 이 값 —
 * 사실상 끝이 없다 (Date가 나타낼 수 있는 가장 먼 시각)
 */
export const AUTO_NO_END = 8.64e15;
/**
 * 신호 사이가 이보다 길면 끊긴 것으로 본다 (숨은 탭의 머무르기 기록 30분 간격 + 타이머 지연 여유.
 * 머무르기 몰아서 정산 창 PRESENCE_CATCHUP_WINDOW_MS와 같다. 탭을 닫으면 자동 낚시는 꺼진다)
 */
export const AUTO_BEAT_GAP_MS = 40 * 60_000;
/** 접속 구간 기록 개수 상한 (끊겼다 붙었다를 아주 많이 해도 세션 값이 커지지 않게) */
export const AUTO_SEGS_MAX = 64;
/** 보이는 동안 정산 주기 (클라이언트. 서버가 접속 시간으로 세므로 늦게 물어도 몫은 같다 — Redis 명령을 아끼려고 90초 → 3분) */
export const AUTO_SYNC_MS = 3 * 60_000;
/**
 * 11/27 운영자 「자동 낚시로 잡으면 일어나야 갱신되는 게 아니라 실시간으로」: 서버가 다음에 걸리는 찌까지 남은 시간(hitInMs)을 알려 주고,
 * 화면은 그 순간 바로 뒤에만 정산을 부른다 → 걸린 수만큼만 요청 (보통 자리 평균 2분, 내 좌대 평균 1분에 한 번). 그사이엔 AUTO_SYNC_MS 그대로
 */
export const AUTO_HIT_SLACK_MS = 1_500;
/** 다음 걸리는 찌를 이 횟수까지만 찾는다 (없으면 null — AUTO_SYNC_MS로) */
export const AUTO_HIT_LOOK = 40;

export type AutoSession = {
  v: 1;
  /** 결정적 난수 시드 */
  seed: number;
  spot: string;
  water: FishWater;
  /** 켤 때 있던 채널 (모르면 null) */
  ch: number | null;
  start: number;
  /** 이 시각 뒤로는 세지 않는다. 11/22부터 바닷가 물때(tide)일 때만 실제 시각, 아니면 AUTO_NO_END (예전 세션의 start + 6시간은 읽을 때 지운다) */
  end: number;
  /** 마지막 신호 시각 */
  beat: number;
  /** 접속해 있던 구간 [시작, 끝] (시각 오름차순) */
  segs: [number, number][];
  /** 정산까지 마친 시도 번호 (1부터, 놓친 것 포함) */
  done: number;
  /** 11/16 바닷가 갯바위: end가 물이 빠지는 때 (끝나면 ended "tide") */
  tide?: true;
  /** 11/27 찌 올리는 간격 (ms). 없으면 AUTO_FISH_EVERY_MS. 한 세션은 처음부터 끝까지 같은 간격 (번호·시각 계산이 안 꼬이게) */
  every?: number;
  /** 11/27 내 좌대(입장권) 세션: end가 입장권 끝 (끝나면 ended "raft", 연장하면 end를 늘린다) */
  raft?: { ch: number; n: number };
  /** 12/9 바닷가 양식장 좌대(입장권) 세션: 좌대 세션과 같은 규칙 (end = 입장권 끝, 15초마다, 좌대 코디). 물고기는 양식장 표 (lib/forage/farmFish) */
  farm?: { ch: number; n: number };
  /**
   * 11/30 자동 채집 세션 (일터 자리 — protocol workZones). 있으면 물고기 대신 그 일터 갈래 채집물을 굴린다 (water는 쓰지 않는 자리 값).
   * 접속 구간·신호·30초마다·25%·정산은 자동 낚시와 똑같다. 가방이 가득 차면 쉬지 않고 끝난다 (ended "full" — 화면이 일터 밖으로 내보낸다)
   */
  g?: WorkKind;
  /**
   * 12/1 요리 버프 「자동 확률 +10%p」가 걸려 있던 시간 [시작, 끝] (켤 때 걸려 있던 것 + 켜 둔 동안 먹은 것 — lib/forage/autoFood).
   * 시도마다 그 시각이 이 안이면 AUTO_FOOD_BONUS를 더한다 (버프가 끝난 뒤에 정산해도 그때 걸려 있었는지로 — 결정적)
   */
  fa?: [number, number][];
  /**
   * 12/8 운영자 「자동 속도도 빠르게 해 줘, 그냥 다」: 입질 시간 −%(소각 칭호·손맛 축복·요리·각인) · 채집 추가 획득 +%(소각 칭호·풍년 축복·요리·각인) 일정.
   * t = 일정을 적은 시각(켤 때·정산 때), k = 그때까지 쌓인 시도 진행(번호, 소수), r = t 뒤로 [이 시각까지, 효과 합] (시각 오름차순, 마지막 뒤는 0).
   * 낚시 세션: 시도 간격 × max(AUTO_BITE_FLOOR, 1 − 합) (직접 낚시 입질 대기와 같은 하한) — t 앞의 진행은 k로 굳힌다(정산할 때마다 다시 적어 번호가 안 꼬인다).
   * 채집 세션(g): 간격은 그대로, 캔 것마다 합의 확률로 1개 더 (손 채집 gatherCount와 같은 규칙 — 발굴은 없다)
   */
  fx?: AutoFx;
  /**
   * 12/10 요트 2차 먼바다 자동 낚시 (lib/forage/openSea): 있으면 바다 후보 대신 먼바다 표로 굴린다 (간격은 좌대급 every).
   * big = 큰 어군(금빛 물결) 위에 있던 시간 [시작, 끝] — 그 시각의 시도는 큰 어군 표로
   */
  os?: { big?: [number, number][] };
  /**
   * 12/10 요트 선장 (그 배 주인이 자기 배 갑판·키 자리에서 켬 — lib/yacht/captain): 희귀 +(정박·연안 5% · 먼바다 10%)를 굴릴 때 쓰고,
   * 입질 속도 +는 정산 때마다 효과 일정(fx)에 함께 낚시와 곱해 적는다. 켤 때 정해 그 세션 동안 그대로 (배를 떠나면 세션이 끝난다)
   */
  cap?: true;
  /** 12/17 창 닫힘 후보 표시 시각 (pagehide). 재접속 유예 안에 다시 붙으면(새로고침) 지우고, 유예가 지나 돌아오면 마지막 신호까지만 치고 끈다 */
  cl?: number;
};

/** 12/8 자동 낚시·채집 효과 일정 (AutoSession.fx) */
export type AutoFx = { t: number; k: number; r: [number, number][] };
/** 입질 시간 −% 를 모두 더해도 원래 간격의 30% 밑으로는 줄이지 않는다 (직접 낚시 castLine과 같은 하한) */
export const AUTO_BITE_FLOOR = 0.3;
const FX_EPS = 1e-9;

/** 그 세션의 찌 올리는 간격 */
export const everyOf = (s: Pick<AutoSession, "every">): number => (typeof s.every === "number" && s.every >= 5_000 ? s.every : AUTO_FISH_EVERY_MS);

export function newAutoSession(seed: number, spot: string, water: FishWater, ch: number | null, now: number): AutoSession {
  return { v: 1, seed, spot, water, ch, start: now, end: AUTO_NO_END, beat: now, segs: [], done: 0 };
}

/** 저장 문자열 → 세션 (형식이 이상하면 null) */
export function parseAutoSession(raw: string | null): AutoSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as AutoSession;
    if (s?.v !== 1 || !Number.isFinite(s.start) || !Number.isFinite(s.beat) || !Array.isArray(s.segs)) return null;
    // 11/22 시간 제한 없음: 물때로 끝나는 세션만 end를 지킨다 (6시간 제한 때 저장된 세션도 시간 때문에 끝나지 않게)
    // 11/27 좌대 입장권 세션도 end(입장권 끝)를 지킨다
    // 12/9 양식장 입장권 세션도
    if ((!s.tide && !s.raft && !s.farm) || !Number.isFinite(s.end)) s.end = AUTO_NO_END;
    // 12/9 양식장 이사 전 자리 id(좌표)로 켠 세션은 새 자리 id로 (입장권·정산은 칸 번호라 그대로 이어진다 — 화면 낚시 창이 같은 자리로 알아본다)
    if (typeof s.spot === "string") s.spot = seaFarmCanonSpot(s.spot);
    return s;
  } catch {
    return null;
  }
}

/** 신호: 직전 신호부터 now(세션 끝에서 자름)까지가 간격 이하면 접속 구간으로 붙인다. 새 세션을 돌려준다 */
export function beatAuto(s: AutoSession, now: number): AutoSession {
  const t = Math.min(now, s.end);
  if (t <= s.beat) return s;
  const gap = t - s.beat;
  const segs = s.segs.map((x) => [x[0], x[1]] as [number, number]);
  if (gap <= AUTO_BEAT_GAP_MS) {
    const last = segs[segs.length - 1];
    if (last && last[1] === s.beat) last[1] = t;
    else segs.push([s.beat, t]);
    // 너무 많아지면 가장 앞 두 구간을 하나로 (앞 구간은 이미 정산된 번호라 시각이 조금 틀어져도 상관없다 — 길이 합은 그대로)
    while (segs.length > AUTO_SEGS_MAX) {
      const [a, b] = segs.splice(0, 2);
      segs.unshift([b[0] - (a[1] - a[0]), b[1]]);
    }
  }
  return { ...s, segs, beat: t };
}

/** 12/17 운영자: 연결이 끊겼다(drop·최소화·화면 보호기) 다시 붙으면 자동 낚시는 이어 가고, 끊긴 동안은 이만큼까지만 쳐 준다 (악용 방지) */
export const AUTO_DROP_CREDIT_MS = 10 * 60_000;

/** 12/17 끊겼다 다시 붙음: 마지막 신호부터 최대 AUTO_DROP_CREDIT_MS까지만 접속 구간으로 붙이고, 나머지는 치지 않고 신호만 now로 (세션은 그대로) */
export function resumeAfterDrop(s: AutoSession, now: number): AutoSession {
  const t = Math.min(now, s.end);
  if (t <= s.beat) return s;
  const credited = beatAuto(s, s.beat + Math.min(t - s.beat, AUTO_DROP_CREDIT_MS));
  return credited.beat >= t ? credited : { ...credited, beat: t };
}

/** 접속해 있던 시간 합 (ms) */
export const autoAliveMs = (s: AutoSession) => s.segs.reduce((n, [a, b]) => n + (b - a), 0);

// ── 12/8 효과 일정 (입질 시간 −% → 자동 낚시 간격, 채집 추가 획득 +% → 자동 채집 1개 더) ──

/** 시각 x의 효과 합 (일정 밖이면 0) */
export function autoFxAt(s: Pick<AutoSession, "fx">, x: number): number {
  for (const [u, v] of s.fx?.r ?? []) if (u > x) return v;
  return 0;
}
/** 간격이 효과로 바뀌는 세션인지 (낚시 세션 + 일정이 있을 때만) */
const speedFx = (s: AutoSession): s is AutoSession & { fx: AutoFx } => !!s.fx && !s.g;
/** 시각 x의 간격 배율 (낚시 세션만 — 채집은 1) */
export const autoEveryMulAt = (s: AutoSession, x: number): number => (s.g ? 1 : Math.max(AUTO_BITE_FLOOR, 1 - autoFxAt(s, x)));

/** 일정 시각 t 뒤 접속 구간을 배율이 같은 조각 [시작, 끝, 배율]로 */
function fxPieces(s: AutoSession & { fx: AutoFx }): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [a, b] of s.segs) {
    let x = Math.max(a, s.fx.t);
    while (x < b) {
      const e = s.fx.r.find(([u]) => u > x);
      const y = Math.min(b, e ? e[0] : b);
      out.push([x, y, e ? Math.max(AUTO_BITE_FLOOR, 1 - e[1]) : 1]);
      x = y;
    }
  }
  return out;
}

/** 지금까지 쌓인 시도 진행 (번호 단위, 소수 — 효과 일정이 없으면 접속 시간 ÷ 간격) */
export function autoProgress(s: AutoSession): number {
  if (!speedFx(s)) return autoAliveMs(s) / everyOf(s);
  const every = everyOf(s);
  return fxPieces(s).reduce((n, [x, y, m]) => n + (y - x) / (every * m), s.fx.k);
}

/** 마지막 신호부터 쭉 접속해 있다고 볼 때 진행이 need만큼 더 쌓이는 데 걸리는 시간 (ms) */
function msToProgress(s: AutoSession & { fx: AutoFx }, need: number): number {
  const every = everyOf(s);
  let x = Math.max(s.beat, s.fx.t);
  let cum = 0;
  let ms = 0;
  for (const [u, v] of s.fx.r) {
    if (u <= x) continue;
    const per = every * Math.max(AUTO_BITE_FLOOR, 1 - v);
    const cap = (u - x) / per;
    if (cum + cap >= need) return Math.ceil(ms + (need - cum) * per);
    cum += cap;
    ms += u - x;
    x = u;
  }
  return Math.ceil(ms + (need - cum) * every);
}

/**
 * 효과 일정 다시 적기 (켤 때·정산 때 — s는 이미 신호를 친 세션): 지금까지의 진행을 k로 굳히고 now 뒤 일정을 r로 바꾼다.
 * 일정이 비었고 원래 없었으면 그대로 (효과 없는 사람은 세션 모양이 예전과 같다)
 */
export function withAutoFx(s: AutoSession, now: number, r: [number, number][]): AutoSession {
  if (!r.length && !s.fx) return s;
  return { ...s, fx: { t: now, k: s.g ? 0 : autoProgress(s), r } };
}

/**
 * 효과 [값, 끝 시각] 목록 → 일정 [이 시각까지, 합] (now 뒤로, 값이 0인 것·끝난 것은 뺀다. 끝이 없는 것(칭호·각인)은 AUTO_NO_END).
 * 값은 소수 넷째 자리까지 (더하기 오차로 일정이 매번 달라 보이지 않게)
 */
export function autoFxSchedule(effects: readonly { v: number; until: number }[], now: number): [number, number][] {
  const live = effects.filter((e) => e.v > 0 && e.until > now).map((e) => ({ v: e.v, until: Math.min(e.until, AUTO_NO_END) }));
  const ends = [...new Set(live.map((e) => e.until))].sort((a, b) => a - b);
  return ends.map((u) => [u, Math.round(live.reduce((n, e) => n + (e.until >= u ? e.v : 0), 0) * 1e4) / 1e4] as [number, number]);
}

/** 지금까지 찌를 올린 수 (정산 여부와 상관없이, 접속 시간 기준 — 놓친 것 포함) */
export const autoTriesTotal = (s: AutoSession) => (speedFx(s) ? Math.floor(autoProgress(s) + FX_EPS) : Math.floor(autoAliveMs(s) / everyOf(s)));

/** 다음 찌 올리기까지 남은 접속 시간 (ms) */
export const autoNextInMs = (s: AutoSession) => {
  if (!speedFx(s)) return everyOf(s) - (autoAliveMs(s) % everyOf(s));
  const p = autoProgress(s);
  return msToProgress(s, Math.floor(p + FX_EPS) + 1 - p);
};

/** k번째(1부터) 시도에 걸렸는지 (시드 + 번호로 결정적 — 다시 정산해도 같다). chance = 그 시도 시각의 확률 (autoChanceAt) */
export const autoHit = (seed: number, k: number, chance = AUTO_CATCH_CHANCE) => hash01(`auto|${seed}|${k}|hit`) < chance;

/** 12/1 시각 t의 자동 확률 (요리 버프 구간 안이면 +AUTO_FOOD_BONUS) */
export const autoChanceAt = (s: Pick<AutoSession, "fa">, t: number): number =>
  AUTO_CATCH_CHANCE + (s.fa?.some(([a, b]) => t >= a && t < b) ? AUTO_FOOD_BONUS : 0);

/** 12/1 요리 버프 구간 더하기 (겹치거나 맞닿으면 합친다, 많아지면 오래된 것부터 버린다). 바뀌지 않으면 같은 세션 */
export function addFoodWindow(s: AutoSession, from: number, until: number): AutoSession {
  if (!(until > from)) return s;
  const list = [...(s.fa ?? []).map((w) => [w[0], w[1]] as [number, number]), [from, until] as [number, number]].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const w of list) {
    const last = out[out.length - 1];
    if (last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
    else out.push(w);
  }
  const fa = out.slice(-AUTO_FOOD_WINDOWS_MAX);
  if (JSON.stringify(fa) === JSON.stringify(s.fa ?? [])) return s;
  return { ...s, fa };
}

/** 11/27 다음에 걸리는 찌까지 남은 접속 시간 (ms). AUTO_HIT_LOOK번 안에 없으면 null (무엇이 걸리는지는 정산 때 굴린다) */
export function autoHitInMs(s: AutoSession): number | null {
  if (speedFx(s)) {
    const p = autoProgress(s);
    const total = Math.floor(p + FX_EPS);
    for (let k = total + 1; k <= total + AUTO_HIT_LOOK; k++) {
      const ms = msToProgress(s, k - p);
      if (autoHit(s.seed, k, autoChanceAt(s, s.beat + ms))) return ms;
    }
    return null;
  }
  const every = everyOf(s);
  const alive = autoAliveMs(s);
  const total = Math.floor(alive / every);
  // 12/1 앞으로의 시도 시각은 마지막 신호부터 쭉 접속해 있다고 보고 (요리 버프 구간을 본다 — 정산은 실제 시각으로 다시 굴린다)
  for (let k = total + 1; k <= total + AUTO_HIT_LOOK; k++) if (autoHit(s.seed, k, autoChanceAt(s, s.beat + (k * every - alive)))) return k * every - alive;
  return null;
}

/** k번째(1부터) 시도 시각: 접속 구간을 이어 붙여 k × AUTO_FISH_EVERY_MS가 채워지는 순간 */
export function autoCatchTimes(s: AutoSession, from: number, to: number): number[] {
  const out: number[] = [];
  const every = everyOf(s);
  // 12/8 효과 일정이 있는 낚시 세션: 일정 시각 뒤 조각마다 간격 × 배율로 (k 이하 번호는 이미 지난 것 — 일정 시각으로)
  if (speedFx(s)) {
    let cum = s.fx.k;
    let k = from;
    while (k <= to && k <= cum + FX_EPS) {
      out.push(s.fx.t);
      k++;
    }
    for (const [x, y, m] of fxPieces(s)) {
      if (k > to) break;
      const per = every * m;
      const end = cum + (y - x) / per;
      while (k <= to && k <= end + FX_EPS) {
        out.push(Math.min(y, Math.round(x + (k - cum) * per)));
        k++;
      }
      cum = end;
    }
    return out;
  }
  let cum = 0;
  let k = from;
  for (const [a, b] of s.segs) {
    const len = b - a;
    while (k <= to && k * every <= cum + len) {
      out.push(a + (k * every - cum));
      k++;
    }
    cum += len;
    if (k > to) break;
  }
  return out;
}

/** 자동 낚시의 희귀(★3 이상) 무게 배율: 희귀·전설이 나올 확률이 직접 낚을 때의 정확히 절반이 되게 */
export function autoRareFactor(list: readonly Species[]): number {
  let common = 0;
  let rare = 0;
  for (const s of list) {
    if (s.rarity >= 3) rare += weightOf(s);
    else common += weightOf(s);
  }
  // 흔한 것이 하나도 없으면 줄일 수 없다 (희귀만 사는 곳이면 그대로)
  if (rare <= 0 || common <= 0) return 1;
  // f·R / (C + f·R) = R / (2(C + R))  →  f = C / (2C + R)
  return common / (2 * common + rare);
}

/** 자동 낚시용 무게 뽑기 (rand: [0,1)). capRare = 12/10 요트 선장 희귀 + (lib/yacht/captain — ★3 이상 ×(1+값), 늘어난 몫은 ★1~2에서) */
export function pickAuto(list: readonly Species[], rand: number, capRare = 0): Species | null {
  if (!list.length) return null;
  const f = autoRareFactor(list);
  const w0 = (s: Species) => weightOf(s) * (s.rarity >= 3 ? f : 1);
  const cap = rareBoostMul(list, w0, capRare);
  const w = (s: Species) => w0(s) * cap(s);
  const total = list.reduce((n, s) => n + w(s), 0);
  let x = rand * total;
  for (const s of list) if ((x -= w(s)) < 0) return s;
  return list[list.length - 1];
}

/**
 * k번째 시도에 걸린 물고기: 그 시각의 조건으로, 시드 + 번호로 결정적으로 (같은 입력 → 같은 결과). 걸렸는지는 autoHit.
 * 크기는 직접 낚을 때와 같은 분포(rollSize10) — 12/14 주부터는 대물 선 아래에서만 (autoSize10 — 12/12 요트 갑판은 빼고). 내 도감 최대 기록과 12/14 주부터 최대어 순위에 들어간다
 */
/** 11/26 자동 낚시로 낚일 수 있는 것 (그 물·조건에서 — 캠핑장 희귀 이상 새 물고기 directOnly는 빼요) */
export const autoCandidates = (water: FishWater, cond: Cond): Species[] => candidates("fish", WATER_WHERES[water], cond, (s) => !s.directOnly);

/** free = 12/12 요트 갑판 자동 낚시 (대물 크기 제한 없음 — fishRankRule autoBigFree) */
export function rollAutoCatch(seed: number, k: number, water: FishWater, at: number, cond: Cond = conditionsAt(at), capRare = 0, free = false) {
  const s = pickAuto(autoCandidates(water, cond), hash01(`auto|${seed}|${k}|sp`), capRare);
  if (!s) return null;
  return { id: s.id, size: autoSize10(s, hash01(`auto|${seed}|${k}|sz`), at, free), at };
}

/**
 * 12/10 운영자 「A+B로 가자」 B: 자동 낚시 크기 (cm×10). 12/14 주부터 걸린 것(fishRankRule autoFishCapOn)은 대물 선 아래에서만 —
 * 크기 분포에서 아래 GRADE_U[1](80%) 안에서 굴린다 (범위의 약 67% 지점까지). 반올림으로 대물 선에 닿지 않게 그 아래 정수로 자른다.
 * 그 전 시각은 예전처럼 rollSize10 그대로 (같은 난수 → 같은 크기). 양식장(lib/forage/farmFish rollFarmCatch)은 쓰지 않는다.
 * free = 12/12 운영자 「양식장 + 요트에서 대물 제한 풀어」: 요트 갑판 자동 낚시(정박·연안·먼바다, 선장·손님)는 직접 낚시와 같은 분포 (rollSize10 그대로)
 */
export function autoSize10(s: Species, rand: number, at: number, free = false): number {
  if (free || !autoFishCapOn(at) || !s.size) return rollSize10(s, rand);
  const v = rollSize10(s, rand * GRADE_U[1]);
  return Math.max(Math.round(s.size[0] * 10), Math.min(v, Math.ceil(gradeMin10(s, 1)) - 1));
}

// ── 11/30 자동 채집 (일터 자리) ──

/**
 * 발굴 현장 갯벌 규칙 (운영자 기본값): 발굴 현장은 만조 물가 위라 물때와 상관없이 늘 캔다.
 * 모래 발굴품은 늘, 갯벌(where "flat") 조개·게는 물이 빠져 갯벌 구멍이 열린 동안(protocol tideOpen — 갯벌 구멍과 같은 계산)만 섞인다.
 * false로 바꾸면 갯벌 것도 늘 섞인다
 */
export const DIG_SITE_FLAT_ONLY_AT_LOW_TIDE = true;

const workWheresCache = new Map<WorkZoneId, readonly Where[]>();
/** 그 일터가 뽑는 곳 = 그 맵 같은 갈래 손 채집 지점들의 곳 합 (발굴 현장 = 바닷가 모래 파기 지점, 채석장 = 바닷가 광석 지점, 텃밭 = 캠핑장 약초 지점). 곤충·갯벌 구멍·갈매기 깃털은 없다 */
export function workWheres(zone: WorkZoneId): readonly Where[] {
  const hit = workWheresCache.get(zone);
  if (hit) return hit;
  const z = workZoneById(zone);
  if (!z) return [];
  const set = new Set<Where>();
  for (const n of GATHER_NODES) if (nodeOnMap(n, z.map) && n.kind === z.kind) for (const w of nodeWheres(n)) set.add(w);
  const out = [...set];
  workWheresCache.set(zone, out);
  return out;
}

/** at 시각에 그 일터가 뽑는 곳 (발굴 현장은 물이 빠진 동안 갯벌도 — DIG_SITE_FLAT_ONLY_AT_LOW_TIDE) */
export function workPoolWheres(zone: WorkZoneId, at: number): readonly Where[] {
  const base = workWheres(zone);
  if (zone !== "dig") return base;
  return !DIG_SITE_FLAT_ONLY_AT_LOW_TIDE || tideOpen(at) ? [...base, "flat"] : base;
}

/** 그 일터 갈래 (발굴품·광석·약초) */
export const workCatOf = (kind: WorkKind) => NODE_CAT[kind];

/** at 시각·조건에 그 일터에서 나올 수 있는 것 */
export const autoGatherCandidates = (zone: WorkZoneId, at: number, cond: Cond): Species[] => {
  const z = workZoneById(zone);
  return z ? candidates(workCatOf(z.kind), workPoolWheres(zone, at), cond) : [];
};

/** k번째 시도에 캔 것 (그 시각 조건으로, 시드 + 번호로 결정적 — 물고기와 다른 해시 키). 크기는 없다 */
export function rollAutoGather(seed: number, k: number, zone: WorkZoneId, at: number, cond: Cond = conditionsAt(at)) {
  const s = pickAuto(autoGatherCandidates(zone, at, cond), hash01(`autog|${seed}|${k}|sp`));
  return s ? { id: s.id, size: 0, at } : null;
}

/** 12/8 자동 채집 k번째로 캔 것에 1개 더 붙는지: 그 시각 채집 추가 획득 합(세션 일정)의 확률로, 시드 + 번호로 결정적. 발굴은 손 채집처럼 없다 (rules gatherCount) */
export const autoGatherExtra = (s: AutoSession, k: number, kind: WorkKind, at: number): boolean =>
  kind !== "dig" && hash01(`autog|${s.seed}|${k}|x`) < autoFxAt(s, at);

/** 자동 채집 창 한 줄: 「자동 채집 중 · 3개」 (이번 세션에서 캔 수) */
export const autoGatherChipText = (got: number): { head: string; count: string } => ({ head: "자동 채집 중", count: `${got}개` });
/**
 * 11/30 이번 세션에서 낚은·캔 수 (창의 「자동 … 중 N」과 끝 알림 「… N개 캤어요」): 켜는 응답이면 0부터 —
 * 켜는 응답의 items에는 앞 세션(다른 자리·맵에서 켜 둔 것)을 정산한 것이 딸려 오므로 세지 않는다. 그 뒤 정산·끄기 응답마다 더한다.
 * (서버 today는 그날 합계라 자리를 옮겨도 이어진다 — 창에 쓰지 않는다)
 */
export function autoSessionGot(prev: number, r: { items: readonly unknown[]; gear?: readonly unknown[] }, start = false): number {
  return start ? 0 : prev + r.items.length + (r.gear?.length ?? 0);
}
/** 자동 채집이 끝날 때 한 줄 */
export const autoGatherEndText = (got: number): string => (got > 0 ? `자동 채집 끝. ${got}개 캤어요.` : "자동 채집 끝");
/** 자동 채집 알림 한 줄: 하나면 「몽돌」, 여럿이면 「3개 · 몽돌 외 2」, 새 도감이면 「 · 새 도감 +3P」 */
export function autoGatherLine(items: readonly { id: string; isNew: boolean }[], nameOf: (id: string) => string, dex?: { earned: number; pending: number }): string {
  if (!items.length) return "";
  const first = [...items].sort((a, b) => Number(b.isNew) - Number(a.isNew))[0];
  const head = items.length === 1 ? nameOf(first.id) : `${items.length}개 · ${nameOf(first.id)} 외 ${items.length - 1}`;
  if (!items.some((i) => i.isNew)) return head;
  const earned = dex?.earned ?? 0;
  return `${head} · 새 도감${earned > 0 ? ` +${earned}P` : dex?.pending ? " (보상은 도감 창에서)" : ""}`;
}

/**
 * 11/22 터치 화면 위쪽 자동 낚시 칩 글귀 (낚시 창을 접어 둔 동안): 「자동 낚시 중 · 3마리」.
 * 가방이 가득 차면 쉰다고. 11/28 운영자 「설명이 1분으로 돼 있다」: 다음 찌까지 남은 시간(30초 주기)을 분으로 반올림해 「다음 약 1분」으로 보였다 → 빼고 낚은 수만
 */
export function autoChipText(today: number, nextMs: number | null, full: boolean, raftEvery?: number): { head: string; count: string; next: string } {
  if (full) return { head: raftEvery ? "좌대 자동 낚시" : "자동 낚시", count: "가방 가득", next: `쉬는 중 · ${today}마리` };
  // 11/27 내 좌대: 보통 자리보다 빠르다는 걸 보여 준다 (운영자 「좌대에서 속도 개편된 거 맞아?」).
  // 11/28 운영자 「15초마다 찌를 올려요 어색함」 → 표준 용어 「속도 2배」 (간격 숫자는 protocol RAFT_AUTO_EVERY_MS — 화면엔 안 쓴다). 좁은 화면에서도 낚은 수가 보이게 head에 붙인다
  if (raftEvery) return { head: `좌대 자동 낚시 중 · ${RAFT_SPEED_TEXT}`, count: `${today}마리`, next: "" };
  void nextMs;
  return { head: "자동 낚시 중", count: `${today}마리`, next: "" };
}

/**
 * 자동 낚시 안내. 11/28 운영자 「구구절절 계속 나온다」: 알림에서는 빼고 낚시 창 [자동 낚시 켜기] 도움말(autoTip) 한 곳에만.
 * 12/10 자동으로 낚은 것도 12/14 주부터 최대어 순위에 (lib/forage/fishRankRule) — 그 전엔 언제부터인지, 그 뒤엔 「올라가요」
 */
export const autoRankNote = (now = Date.now()): string =>
  fishRankOpen(now) ? "자동으로 낚은 물고기도 최대어 순위에 올라가요." : `자동으로 낚은 물고기는 ${FISH_RANK_OPEN_TEXT}부터 최대어 순위에 올라가요.`;
/**
 * 12/10 운영자 「A+B로 가자」: 자동 낚시는 대물 크기가 안 나오고, 먼바다 전설·만타가오리는 아주 드물게 (fishRankRule autoFishCapOn · yacht/openSeaFish OPEN_SEA_AUTO_P).
 * 바다 자리(바닷가·요트 갑판 — 요트 갑판에서 먼바다로 나간다)에서만 먼바다 쪽을 붙인다. 바뀌기 전엔 그날부터라고
 */
export function autoLimitNote(water: FishWater, now = Date.now(), sameDay = false, yacht = false): string {
  // 12/12 운영자 「양식장 + 요트에서 대물 제한 풀어」: 요트 갑판은 대물 크기도 나온다 (먼바다 전설·만타 안내만), 그 밖은 「요트·양식장 빼고」
  const rule = yacht
    ? autoFishCapOn(now)
      ? "요트에서는 자동 낚시도 대물 크기가 나오고, 먼바다 전설과 만타가오리는 아주 드물게 잡혀요."
      : "먼바다 전설과 만타가오리가 자동으로도 아주 드물게 잡혀요."
    : `자동 낚시는 대물 크기가 나오지 않${water === "sea" ? "고(요트·양식장 빼고), 먼바다 전설과 만타가오리는 아주 드물게 잡혀요." : "아요(요트·양식장 빼고)."}`;
  // sameDay = 앞 문장이 이미 날짜를 말했으면 「그날부터」
  return autoFishCapOn(now) ? rule : `${sameDay ? "그날" : FISH_RANK_OPEN_TEXT}부터 ${rule}`;
}
/** 11/26 캠핑장 물인지 (자동 낚시 안내) */
export const isCampWater = (w: FishWater): boolean => w === "valley" || w === "pool" || w === "reservoir" || w === "rowboat";
/** 11/28 좌대 자동 낚시 빠르기 (표준 용어 — 실제 간격은 protocol RAFT_AUTO_EVERY_MS 15초 = 보통 AUTO_FISH_EVERY_MS 30초의 절반) */
export const RAFT_SPEED_TEXT = `속도 ${Math.round(AUTO_FISH_EVERY_MS / RAFT_AUTO_EVERY_MS)}배`;
/** 11/28 운영자: 자동 낚시가 끝날 때(일어남·끄기·물때·입장권 끝) 한 줄 — 「자동 낚시 끝. 12마리 낚았어요.」, 못 낚았으면 「자동 낚시 끝」 */
export const autoEndText = (caught: number): string => (caught > 0 ? `자동 낚시 끝. ${caught}마리 낚았어요.` : "자동 낚시 끝");

/**
 * 11/28 [자동 낚시 켜기] 도움말 (운영자: 짧게, 초 숫자 없이). 캠핑장 물이면 희귀 물고기 안내를 최대어 안내와 한 문장으로 묶는다
 * (11/26 캠핑장 희귀 이상 새 물고기는 직접 낚시로만 — catalog directOnly)
 */
export function autoTip(water: FishWater, raft: boolean, now = Date.now(), yacht = false): string {
  const head = `자리를 비워도 접속해 있는 동안 자동으로 낚아요.${raft ? ` 좌대에서는 ${RAFT_SPEED_TEXT}예요.` : ""}`;
  // 12/10 자동 낚시 크기·먼바다 전설 안내 한 줄을 끝에 (autoLimitNote). 바다 물 좌대 = 양식장 — 크기 상한이 없어 빼요. 12/12 요트 갑판(yacht)은 요트 문구로
  const limit = water === "sea" && raft ? "" : ` ${autoLimitNote(water, now, !isCampWater(water), yacht)}`;
  if (!isCampWater(water)) return `${head} ${autoRankNote(now)}${limit}`;
  const where = raft ? "좌대 밖에서 " : "";
  // 12/14 주부터 최대어 순위는 자동도 들어가 캠핑장 희귀 물고기 안내만 남는다
  return fishRankOpen(now) ? `${head} 캠핑장 희귀 물고기는 ${where}직접 낚아야 해요.${limit}` : `${head} 최대어 순위와 캠핑장 희귀 물고기는 ${where}직접 낚아야 해요.${limit}`;
}
/** 11/28 좌대 낚시 자리는 자동 낚시만 (운영자 「좌대에서는 자동낚시만 가능하게」) — 서버 castLine·reelIn이 막고, 낚시 창은 찌 던지기를 뺀다 */
export const RAFT_AUTO_ONLY_MSG = "좌대에서는 자동 낚시만 할 수 있어요.";
/** 좌대 낚시 창 안내 한 줄 (자동 낚시를 켜기 전 — 11/28 운영자 문구 그대로) */
export const RAFT_AUTO_ONLY_LINE = "좌대에서는 자동 낚시만 할 수 있고, 속도는 일반 자리의 2배예요.";
/** 그 낚시 자리가 좌대 자리인지 (직접 낚시 막기 — 입장권 판매가 꺼진 서버에서도 좌대는 자동 낚시만) */
export const isRaftAutoOnly = (spotId: string): boolean => campRaftOfSpot(spotId) !== null || seaFarmOfSpot(spotId) !== null;
/** 11/28 낚시 창 모양 (FishingPanel): 좌대 자리면 [찌 던지기]·던지는 조작 안내를 빼고 「자동 낚시만」 한 줄. 보통 자리면 그대로 */
export const fishPanelOf = (spotId: string): { cast: boolean; note: string | null } =>
  isRaftAutoOnly(spotId) ? { cast: false, note: RAFT_AUTO_ONLY_LINE } : { cast: true, note: null };

/**
 * 11/28 자동 낚시 알림 한 줄 (운영자 「안내문이 너무 길다」): 한 마리면 「블루길 9.7cm」, 여러 마리면 「3마리 · 블루길 외 2」,
 * 새로 도감에 올랐으면 「 · 새 도감 +3P」. 대물·월척은 붙어 있을 때만 (자동 낚시엔 없다). 없으면 빈 문자열 (알림 없음).
 * 앞에 세울 한 마리 = 새 도감 → 새 기록 → 큰 것 순. dex = 이번 정산의 도감 처음 등록 보상 (받은 P · 지갑이 꽉 차 못 받은 P)
 */
export function autoCatchLine(
  items: readonly { id: string; isNew: boolean; size?: number; record?: boolean; grade?: 0 | 1 | 2 }[],
  nameOf: (id: string) => string,
  dex?: { earned: number; pending: number },
): string {
  if (!items.length) return "";
  const first = [...items].sort((a, b) => Number(b.isNew) - Number(a.isNew) || Number(!!b.record) - Number(!!a.record) || (b.size ?? 0) - (a.size ?? 0))[0];
  const head =
    items.length === 1
      ? [nameOf(first.id), sizeText(first.size ?? 0), first.grade ? GRADE_LABEL[first.grade] : ""].filter(Boolean).join(" ")
      : `${items.length}마리 · ${nameOf(first.id)} 외 ${items.length - 1}`;
  if (!items.some((i) => i.isNew)) return head;
  const earned = dex?.earned ?? 0;
  return `${head} · 새 도감${earned > 0 ? ` +${earned}P` : dex?.pending ? " (보상은 도감 창에서)" : ""}`;
}

/** 11/28 좌대 코디 알림 (따로 띄운다): 「좌대 코디 「붕어 털모자」 7일 획득」 */
export const raftGearText = (g: { name: string; tier: RaftGearTier; farm?: boolean }): string => `${g.farm ? "양식장" : "좌대"} 코디 「${g.name}」 ${RAFT_GEAR_TIER_NAME[g.tier]} 획득`;

/** 11/28 이 응답으로 꾸미기를 새로 받았는지 (물에 빠진 꾸미기 kept · 좌대 코디) → 내 정보를 새로 받아 가방 [꾸미기]·[지금 모습]에 바로 보이게 */
export function gotCosmetic(r: { gear?: readonly { kept: boolean }[] | { kept: boolean } | null; raftGear?: readonly unknown[] | null }): boolean {
  const gear = r.gear ? (Array.isArray(r.gear) ? r.gear : [r.gear]) : [];
  return gear.some((g: { kept: boolean }) => g.kept) || (r.raftGear?.length ?? 0) > 0;
}

/**
 * 종류별 마릿수 요약: "월요병 붕어 5(최대 42.3cm), 야근 메기 1(새 도감·61.0cm) 외 2종".
 * 새로 등록한 것·도감 최대 기록을 새로 세운 것을 앞에, 그다음 많이 낚은 순. 크기가 있으면 그 종류에서 가장 큰 것을 붙인다
 */
export function autoSummary(
  items: readonly { id: string; isNew: boolean; size?: number; record?: boolean }[],
  nameOf: (id: string) => string,
  maxKinds = 5,
): string {
  const by = new Map<string, { n: number; isNew: boolean; max: number; record: boolean }>();
  for (const it of items) {
    const e = by.get(it.id) ?? { n: 0, isNew: false, max: 0, record: false };
    e.n++;
    e.isNew ||= it.isNew;
    e.record ||= !!it.record;
    e.max = Math.max(e.max, it.size ?? 0);
    by.set(it.id, e);
  }
  const rows = [...by].sort((a, b) => Number(b[1].isNew) - Number(a[1].isNew) || Number(b[1].record) - Number(a[1].record) || b[1].n - a[1].n);
  const head = rows.slice(0, maxKinds).map(([id, e]) => {
    const tags = [e.isNew && "새 도감", e.max > 0 && `${e.n > 1 ? "최대 " : ""}${sizeText(e.max)}`, e.record && "새 기록"].filter(Boolean);
    return `${nameOf(id)} ${e.n}${tags.length ? `(${tags.join("·")})` : ""}`;
  });
  const rest = rows.length - maxKinds;
  return head.join(", ") + (rest > 0 ? ` 외 ${rest}종` : "");
}
