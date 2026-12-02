import { TAB_ID_RE, type ChannelInfo, type ConnLogExtra, type LobbyInfo } from "@tomb/protocol";
import type { JoinInfo } from "./channel";
import type { Config } from "./config";

// 로비 판정 (순수 함수). LobbyDO는 채널 인원을 받아 이 상태를 고치고 저장만 한다. 테스트: lobbyState.test.ts

/** 주기적 재확인 간격. 이 안에 push 보고가 온 채널은 재확인하지 않는다 */
export const LOBBY_REFRESH_MS = 5 * 60_000;

export type ChannelRec = {
  count: number;
  /** 채널 DO가 붙인 단조 증가 번호. 늦게 도착한 재확인 결과가 더 최신 push를 덮지 않게 한다 */
  seq: number;
  /** 마지막 push 보고(report·admit) 시각 */
  pushedAt: number;
  /** 마지막으로 사람이 있던 시각. 최근에 쓰인 채널만 재확인 대상으로 삼는다 */
  lastNonEmptyAt: number;
  /** 11/20 운영자 수 (count·정원 밖). 확성기·공지·친구 위치를 보낼 「사람이 있는 채널」에만 더한다 — 닫힌 채널을 열어 두지 않는다 */
  staff?: number;
};

/** 채널 id → 기록. storage에 그대로 스냅샷한다 */
export type LobbyState = { channels: Record<number, ChannelRec> };

export type LobbyConfig = Pick<Config, "capacity" | "maxChannels" | "threshold"> & Partial<Pick<Config, "baseChannels">>;

export const emptyLobby = (): LobbyState => ({ channels: {} });

/**
 * 채널 인원을 반영한다. push = 채널 DO가 알려 온 것(report·admit), 아니면 로비의 재확인(getCount) 결과.
 * seq가 이미 반영한 것보다 오래됐으면 버린다. 인원이 바뀌었으면 true (저장 필요).
 * staff = 11/20 운영자 수 (없으면 지난 값 그대로 — admit의 +1 같은 보고)
 */
export function applyReport(s: LobbyState, id: number, count: number, seq: number, now: number, push: boolean, staff?: number): boolean {
  const prev = s.channels[id];
  if (prev && seq < prev.seq) return false;
  const prevCount = prev?.count ?? 0;
  const prevStaff = prev?.staff ?? 0;
  const st = staff === undefined ? prevStaff : staff;
  s.channels[id] = {
    count,
    seq,
    pushedAt: push ? now : (prev?.pushedAt ?? 0),
    lastNonEmptyAt: count > 0 || prevCount > 0 ? now : (prev?.lastNonEmptyAt ?? 0),
    ...(st > 0 ? { staff: st } : {}),
  };
  return count !== prevCount || st !== prevStaff;
}

/**
 * 11/20 사람이 있는 채널 (확성기·공지·친구 위치를 보낼 곳): 인원(대기열이 잡아 둔 자리 포함) > 0 이거나 운영자만 있어도.
 * 운영자는 인원·정원에서 빠지지만 혼자 있어도 공지는 받아야 한다
 */
export function liveChannels(s: LobbyState, cfg: LobbyConfig, held: (id: number) => number = () => 0): number[] {
  const ids: number[] = [];
  for (let id = 1; id <= cfg.maxChannels; id++) if (countOf(s, id) + held(id) > 0 || (s.channels[id]?.staff ?? 0) > 0) ids.push(id);
  return ids;
}

/** 12/1 사람(운영자 포함)이 있는 채널인지 — liveChannels에 드는지 (대기열 자리 제외) */
const isLive = (s: LobbyState, id: number) => countOf(s, id) > 0 || (s.channels[id]?.staff ?? 0) > 0;

/**
 * 12/1 push 보고(report·admit·재확인)를 반영하고 저장 시점을 정한다: "none" 바뀐 것 없음, "later" 30초 묶음 스냅샷, "now" 바로 저장.
 * 사람이 있던 채널이 비었거나 빈 채널에 사람(운영자만이라도)이 생겼으면 바로 저장한다 — 30초 안에 로비 DO가 내려가면(로컬은 약 10초 유휴)
 * 메모리의 보고를 잃고 옛 스냅샷으로 떠서, 운영자만 있는 채널이 liveChannels(위치·공지·사람 목록)에서 빠진 채로 남았다
 * (운영자만 있으면 인원 0이라 재확인·시작 대상에도 안 들었다)
 */
export function applyReportSave(s: LobbyState, id: number, count: number, seq: number, now: number, push: boolean, staff?: number): "none" | "later" | "now" {
  const was = isLive(s, id);
  if (!applyReport(s, id, count, seq, now, push, staff)) return "none";
  return isLive(s, id) !== was ? "now" : "later";
}

export const countOf = (s: LobbyState, id: number) => s.channels[id]?.count ?? 0;

/**
 * 재확인할 채널: 사람이 있거나 최근(LOBBY_REFRESH_MS 안)에 있었던 채널 중, 그동안 push가 없던 것.
 * 보고가 유실돼 로비가 틀린 인원을 들고 있을 수 있는 채널만 깨운다(오래 빈 채널은 다음 입장 때 보고가 온다).
 */
export function refreshTargets(s: LobbyState, cfg: LobbyConfig, now: number): number[] {
  const ids: number[] = [];
  for (let id = 1; id <= cfg.maxChannels; id++) {
    const r = s.channels[id];
    // 12/1 운영자만 있는 채널도 (인원 0이라 빠졌다 → 보고를 잃으면 다시 맞출 길이 없었다)
    if (!r || (r.count === 0 && (r.staff ?? 0) === 0 && now - r.lastNonEmptyAt >= LOBBY_REFRESH_MS)) continue;
    if (now - r.pushedAt >= LOBBY_REFRESH_MS) ids.push(id);
  }
  return ids;
}

/**
 * 11/17 로비 DO가 새로 떴을 때 다시 물을 채널: 스냅샷에 사람이 있거나 최근(LOBBY_REFRESH_MS 안)에 있었던 채널만.
 * 예전에는 10채널 모두를 물어, 사람이 없는 시간에도 로비가 깨어날 때마다 빈 채널 DO 10개를 깨웠다.
 * 오래 비어 있던 채널은 사람이 들어오면 채널 DO가 바로 보고하고, 보고가 유실됐어도 연결이 있는 동안 5분마다(유령 정리 알람) 다시 보고한다.
 */
export function startupTargets(s: LobbyState, cfg: LobbyConfig, now: number): number[] {
  const ids: number[] = [];
  for (let id = 1; id <= cfg.maxChannels; id++) {
    const r = s.channels[id];
    if (r && (r.count > 0 || (r.staff ?? 0) > 0 || now - r.lastNonEmptyAt < LOBBY_REFRESH_MS)) ids.push(id);
  }
  return ids;
}

/** 재확인할 거리가 있는지 (알람을 걸지 정할 때) */
export const hasRecentChannels = (s: LobbyState, cfg: LobbyConfig, now: number) =>
  Object.entries(s.channels).some(
    ([id, r]) => Number(id) <= cfg.maxChannels && (r.count > 0 || (r.staff ?? 0) > 0 || now - r.lastNonEmptyAt < LOBBY_REFRESH_MS),
  );

/**
 * GET /lobby 응답. 목록에 보이는 채널(open):
 *  - 1..baseChannels는 늘 열려 있다
 *  - 그 위 채널은 사람이 있거나(대기열이 잡아 둔 자리 포함) 최근(LOBBY_REFRESH_MS 안)에 있었던 동안 (금방 닫혔다 열렸다 하지 않게)
 *  - 열린 채널이 모두 혼잡(threshold 이상)하면 닫힌 채널 중 가장 낮은 번호 하나를 더 연다 (자동 배정 pickChannel과 같은 규칙)
 * 닫힌 채널도 번호가 maxChannels 안이면 직접 들어갈 수 있다 (채널별 주거 구역의 집 주인이 자기 채널로 가는 길).
 * 인원에는 대기열이 잡아 둔 자리(held)를 더한다: 그 자리는 새 입장자가 쓸 수 없으므로 자동 배정(pickChannel)이 피하게.
 */
export function computeLobby(s: LobbyState, cfg: LobbyConfig, held: (id: number) => number = () => 0, now = Date.now()): LobbyInfo {
  const channels: ChannelInfo[] = [];
  const base = Math.min(cfg.maxChannels, cfg.baseChannels ?? cfg.maxChannels);
  let total = 0;
  // 12/1 운영자: 채널 목록에 보이는 인원은 운영자도 센다 (shown). 새 채널 열기·정원 판단은 그대로 운영자 밖(real)
  const real = new Map<number, number>();
  for (let id = 1; id <= cfg.maxChannels; id++) {
    const count = Math.min(cfg.capacity, countOf(s, id) + held(id));
    const r = s.channels[id];
    const recent = !!r && now - r.lastNonEmptyAt < LOBBY_REFRESH_MS;
    const shown = Math.min(cfg.capacity, count + (r?.staff ?? 0));
    real.set(id, count);
    channels.push({ id, count: shown, cap: cfg.capacity, open: id <= base || count > 0 || recent });
    total += shown;
  }
  const open = channels.filter((c) => c.open);
  if (open.every((c) => (real.get(c.id) ?? 0) >= c.cap * cfg.threshold)) {
    const next = channels.find((c) => !c.open);
    if (next) next.open = true;
  }
  return { channels, total, totalCap: cfg.capacity * cfg.maxChannels, maxChannels: cfg.maxChannels, threshold: cfg.threshold };
}

/**
 * 채널 간 중복 방문자 레지스트리 (visitorId → 채널). 메모리에만 두는 최선 노력 장치다(로비가 다시 뜨면 비어서 시작).
 * 한 방문자는 한 채널에만 자리를 가진다: 다른 채널에서 claim이 오면 이전 채널을 돌려줘서 로비가 그쪽을 내보내게 한다.
 */
export class VisitorRegistry {
  private readonly where = new Map<string, number>();

  /** 보고가 유실돼 남은 항목이 끝없이 쌓이지 않게 하는 상한 (전체 정원의 몇 배) */
  constructor(private readonly max: number) {}

  /** 방문자가 channel에 자리를 잡았다. 다른 채널에 등록돼 있었으면 그 채널(내보내야 함), 아니면 null */
  claim(visitorId: string, channel: number): number | null {
    const prev = this.where.get(visitorId);
    this.where.delete(visitorId); // 삽입 순서 = 오래된 순서
    this.where.set(visitorId, channel);
    if (this.where.size > this.max) this.where.delete(this.where.keys().next().value!);
    return prev !== undefined && prev !== channel ? prev : null;
  }

  /**
   * 방문자가 channel에서 최종 퇴장했다. 등록된 채널이 같을 때만 지운다:
   * 채널 이동 중 새 채널의 claim이 옛 채널의 release보다 먼저 와도 새 등록이 지워지지 않는다.
   */
  release(visitorId: string, channel: number): void {
    if (this.where.get(visitorId) === channel) this.where.delete(visitorId);
  }

  channelOf(visitorId: string): number | undefined {
    return this.where.get(visitorId);
  }

  /** 11/17 등록된 방문자 id 전부 (관리자 선물 「지금 접속 중인 사람 모두」 — 채널 명단과 합친다) */
  ids(): string[] {
    return [...this.where.keys()];
  }
}

/**
 * 11/17 지금 접속 중인 방문자 id (한 번씩): 사람이 있는 채널들의 명단(방·캠핑장·바닷가에 있어도 월드 채널 자리가 남는다) +
 * 로비 등록. 명단 순서대로, 등록에만 있는 것은 뒤에
 */
export function mergeOnline(rosters: readonly (readonly { visitorId: string }[])[], registry: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const r of rosters) for (const { visitorId } of r) seen.add(visitorId);
  for (const v of registry) seen.add(v);
  return [...seen];
}

/**
 * 11/27 다시 접속 기록 한 줄 (없으면 null): 이전 연결이 살아 있어 끊었다 · 다른 채널에 있던 다른 탭 · 같은 채널 다른 탭의 복귀 · 화면이 다른 맵을 보냄.
 * 같은 탭의 새로고침·잠깐 끊김 복귀·채널 옮기기는 남기지 않는다
 */
export function tabRow(info: JoinInfo, lobbyTab: string | undefined, prevCh: number | undefined): ConnLogExtra | null {
  const tab = info.tab && TAB_ID_RE.test(info.tab) ? info.tab : undefined;
  // 같은 채널은 채널이 기억한 이전 탭이 정답 (로비 기억은 로비가 다시 뜨면 사라진다)
  const prevTab = info.ptab && TAB_ID_RE.test(info.ptab) ? info.ptab : lobbyTab;
  const otherTab = !!(tab && prevTab && prevTab !== tab);
  const cross = prevCh !== undefined && otherTab;
  if (!info.live && !info.ask && !(otherTab && (info.take || cross))) return null;
  return {
    m: info.map,
    ...(info.ask ? { a: info.ask } : {}),
    ...(tab ? { tab } : {}),
    ...(otherTab ? { pt: prevTab } : {}),
    ...(cross ? { pc: prevCh } : {}),
    ...(info.live ? { live: 1 as const } : {}),
  };
}
