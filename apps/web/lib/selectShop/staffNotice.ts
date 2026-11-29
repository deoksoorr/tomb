import type { SelectSchedule, SelectScheduleSlot } from "./service";

// 11/29 운영자 전용 「셀렉트숍 알림」 순수 규칙 (화면 StaffSelectWatch · 시험 staffNotice.test).
// 데이터는 운영자 전용 GET /api/selectshop/schedule 응답만 쓴다 (일반 계정은 403 → schedule = null → 알림·표시 없음).
//  - 여는 10분 전 한 번: 「10분 뒤 셀렉트숍이 열려요 · 바닷가 · 자리 · 21:10~22:40」
//  - 열면 한 번: 「셀렉트숍이 열렸어요 · 마을 · 자리 · 21:40까지」 (열린 동안 들어와도 한 번은 알려 준다)
//  - 같은 회차(게임 날짜)의 같은 알림은 한 번만 (seen key). 열린 뒤에 처음 보면 10분 전 알림은 건너뛴다

const MIN_MS = 60_000;
/** 여는 시각 이만큼 전부터 「곧 열려요」 */
export const SELECT_STAFF_SOON_MS = 10 * MIN_MS;

const MAP_NAME: Record<string, string> = { village: "마을", sea: "바닷가", camp: "캠핑장" };
export const selectMapName = (map: string) => MAP_NAME[map] ?? map;

/** 「21:40」 (한국 시각) */
export function kstHm(ms: number): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms).map((x) => [x.type, x.value]),
  );
  return `${p.hour}:${p.minute}`;
}

export type SelectStaffNotice = { key: string; kind: "soon" | "open"; text: string };

/** 지금 열렸거나 곧 열 회차 (current 먼저 — 개발 강제 열기 포함), 같은 날 겹치면 current */
function slotsOf(schedule: SelectSchedule): SelectScheduleSlot[] {
  const out: SelectScheduleSlot[] = schedule.current ? [schedule.current] : [];
  for (const s of schedule.next) if (!out.some((o) => o.day === s.day)) out.push(s);
  return out;
}

export function selectStaffText(kind: "soon" | "open", s: SelectScheduleSlot): string {
  return kind === "open"
    ? `셀렉트숍이 열렸어요 · ${selectMapName(s.map)} · ${s.spot} · ${kstHm(s.closesAt)}까지`
    : `10분 뒤 셀렉트숍이 열려요 · ${selectMapName(s.map)} · ${s.spot} · ${kstHm(s.opensAt)}~${kstHm(s.closesAt)}`;
}

/**
 * 지금 띄울 운영자 알림 (seen = 이미 띄운 key — 부르는 쪽이 띄운 뒤 더한다). schedule = null(운영자 아님·못 받음)이면 빈 목록.
 * 열린 회차는 「열렸어요」만 (그 회차 「곧 열려요」 key도 같이 돌려주지 않는다 — 부르는 쪽이 soonKey도 seen에 넣는다)
 */
export function selectStaffNotices(schedule: SelectSchedule | null, now: number, seen: ReadonlySet<string>): SelectStaffNotice[] {
  if (!schedule) return [];
  const out: SelectStaffNotice[] = [];
  for (const s of slotsOf(schedule)) {
    const openKey = selectStaffKey(s, "open");
    const soonKey = selectStaffKey(s, "soon");
    if (now >= s.opensAt && now < s.closesAt) {
      if (!seen.has(openKey)) out.push({ key: openKey, kind: "open", text: selectStaffText("open", s) });
    } else if (now >= s.opensAt - SELECT_STAFF_SOON_MS && now < s.opensAt) {
      if (!seen.has(soonKey)) out.push({ key: soonKey, kind: "soon", text: selectStaffText("soon", s) });
    }
  }
  return out;
}

/** 회차 알림 key (회차 = 게임 날짜 + 여는 시각 — 개발 강제 열기는 연 시각마다 새 회차) */
export function selectStaffKey(s: Pick<SelectScheduleSlot, "day" | "opensAt">, kind: "soon" | "open"): string {
  return `staff-select:${s.day}:${s.opensAt}:${kind}`;
}

export type SelectStaffMark = { map: string; x: number; y: number; closesAt: number };
/** 운영자 미니맵·큰 지도 표시: 지금 열린 회차 자리 (schedule = null이면 없음) */
export function selectStaffMark(schedule: SelectSchedule | null, now: number): SelectStaffMark | null {
  if (!schedule) return null;
  const s = slotsOf(schedule).find((x) => now >= x.opensAt && now < x.closesAt);
  return s ? { map: s.map, x: s.x, y: s.y, closesAt: s.closesAt } : null;
}
