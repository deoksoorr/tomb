import { describe, expect, it } from "vitest";
import type { SelectSchedule, SelectScheduleSlot } from "./service";
import { SELECT_STAFF_SOON_MS, selectStaffKey, selectStaffMark, selectStaffNotices } from "./staffNotice";

// 11/29 운영자 전용 셀렉트숍 알림: 10분 전 한 번 · 열면 한 번 · 회차마다 한 번 · 운영자 일정이 없으면(일반 계정 403) 아무것도 없다

const MIN = 60_000;
// 2026-12-03 21:10 KST = 12:10 UTC
const OPEN = Date.UTC(2026, 11, 3, 12, 10);
const slot: SelectScheduleSlot = {
  day: "20261203",
  opensAt: OPEN,
  closesAt: OPEN + 90 * MIN,
  spot: "백사장 산책로 전구 줄 아래 (모닥불 앞)",
  map: "sea",
  spotId: "sPromenade",
  x: 1405,
  y: 358,
};
const sched = (now: number, open = false): SelectSchedule => ({ now, open, current: open ? slot : null, next: [slot] });

/** 부르는 쪽(StaffSelectWatch)처럼: 띄운 key를 seen에 넣고, 열림을 띄우면 그 회차 10분 전 key도 */
function run(times: number[]): string[] {
  const seen = new Set<string>();
  const shown: string[] = [];
  for (const t of times) {
    const open = t >= slot.opensAt && t < slot.closesAt;
    for (const n of selectStaffNotices(sched(t, open), t, seen)) {
      seen.add(n.key);
      if (n.kind === "open") seen.add(selectStaffKey(slot, "soon"));
      shown.push(n.text);
    }
  }
  return shown;
}

describe("11/29 셀렉트숍 운영자 알림 시각", () => {
  it("10분 전보다 이르면 없다 · 10분 전에 「곧 열려요」 한 번 · 열면 「열렸어요」 한 번 · 닫힌 뒤엔 없다", () => {
    const ticks = [];
    for (let t = OPEN - 30 * MIN; t < OPEN + 120 * MIN; t += 10_000) ticks.push(t);
    expect(run(ticks)).toEqual(["10분 뒤 셀렉트숍이 열려요 · 바닷가 · 백사장 산책로 전구 줄 아래 (모닥불 앞) · 21:10~22:40", "셀렉트숍이 열렸어요 · 바닷가 · 백사장 산책로 전구 줄 아래 (모닥불 앞) · 22:40까지"]);
  });

  it("10분 전 창 바로 앞·끝 경계", () => {
    const none = new Set<string>();
    expect(selectStaffNotices(sched(OPEN - SELECT_STAFF_SOON_MS - 1), OPEN - SELECT_STAFF_SOON_MS - 1, none)).toEqual([]);
    expect(selectStaffNotices(sched(OPEN - SELECT_STAFF_SOON_MS), OPEN - SELECT_STAFF_SOON_MS, none).map((n) => n.kind)).toEqual(["soon"]);
    expect(selectStaffNotices(sched(OPEN - 1), OPEN - 1, none).map((n) => n.kind)).toEqual(["soon"]);
    expect(selectStaffNotices(sched(OPEN, true), OPEN, none).map((n) => n.kind)).toEqual(["open"]);
    expect(selectStaffNotices(sched(slot.closesAt), slot.closesAt, none)).toEqual([]);
  });

  it("열린 뒤에 처음 들어온 운영자는 「열렸어요」만 (10분 전 알림은 건너뛴다), 다시 봐도 또 안 뜬다", () => {
    expect(run([OPEN + 30 * MIN, OPEN + 31 * MIN, OPEN + 60 * MIN])).toEqual(["셀렉트숍이 열렸어요 · 바닷가 · 백사장 산책로 전구 줄 아래 (모닥불 앞) · 22:40까지"]);
  });

  it("회차마다 따로 (다른 날 회차는 다시 알린다)", () => {
    expect(selectStaffKey(slot, "open")).not.toBe(selectStaffKey({ ...slot, day: "20261204", opensAt: OPEN + 86_400_000 }, "open"));
  });

  it("일정이 없으면(운영자 아님 — 403) 알림·표시 없음", () => {
    expect(selectStaffNotices(null, OPEN + MIN, new Set())).toEqual([]);
    expect(selectStaffMark(null, OPEN + MIN)).toBeNull();
  });
});

describe("11/29 운영자 미니맵 셀렉트숍 표시", () => {
  it("열린 동안만 그 자리 (열기 전·닫은 뒤엔 없다)", () => {
    expect(selectStaffMark(sched(OPEN - MIN), OPEN - MIN)).toBeNull();
    expect(selectStaffMark(sched(OPEN + MIN, true), OPEN + MIN)).toEqual({ map: "sea", x: 1405, y: 358, closesAt: slot.closesAt });
    expect(selectStaffMark(sched(slot.closesAt), slot.closesAt)).toBeNull();
  });
  it("개발 강제 열기(current만 있고 next와 날이 같아도) current 자리", () => {
    const forced = { ...slot, spotId: "vNook", map: "village", x: 548, y: 82, opensAt: OPEN - 5 * 3_600_000, closesAt: OPEN - 3 * 3_600_000 };
    const s: SelectSchedule = { now: OPEN - 4 * 3_600_000, open: true, current: forced, next: [slot] };
    expect(selectStaffMark(s, s.now)).toMatchObject({ map: "village", x: 548, y: 82 });
    expect(selectStaffNotices(s, s.now, new Set()).map((n) => n.text)).toEqual(["셀렉트숍이 열렸어요 · 마을 · 백사장 산책로 전구 줄 아래 (모닥불 앞) · 18:10까지"]);
  });
});
