import { beforeAll, describe, expect, it, vi } from "vitest";
import { getAccounts } from "@/lib/store";
import { adjacentMine, hourLabel, cancelRefund, hourStart, nowShowing, SIGN_SLOT_MS, SIGN_IDLE_TEXT, SIGN_MAX_PRICE, signPrice, slotStarts } from "./rules";
import { adminRefundSign, adminRemoveSign, bookSign, cancelSign, checkSignText, signBoard, signBoardMe } from "./service";
import { MemorySignStore } from "./store";

// 12/17 맵 전광판: 값 계산 · 2칸 한도 · 겹침 예약 거절 · 취소 90% · 문구 필터 · 전 채널 같은 문구 · 운영자 내리기·환불

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});

const H = SIGN_SLOT_MS;
/** KST 낮 12시 10분 (지금 칸 12~2시가 1시간 50분 남음) */
const T0 = Date.UTC(2026, 11, 17, 3) + 10 * 60_000;
const H0 = hourStart(T0);
const realNow = Date.now.bind(Date);

let seq = 0;
async function acct(name: string, points: number): Promise<string> {
  const id = `sb-${name}-${++seq}`;
  const a = getAccounts();
  await a.enter(id, { name: `${name}${seq}`, color: "#e8d9b0", body: "hood" }, realNow());
  if (points > 0) await a.refund(id, points, "admin:시험", realNow());
  return id;
}
const pointsOf = async (id: string) => (await getAccounts().get(id, "20261217", realNow())).points;
const fresh = () => ({ store: new MemorySignStore() });

describe("규칙", () => {
  it("값: 3,000P + 앞에 잡힌 칸 × 300P, 최대 9,000P", () => {
    expect(signPrice(H0 + 3 * H, [], T0)).toBe(3000);
    expect(signPrice(H0 + 3 * H, [H0, H0 + H], T0)).toBe(3600);
    // 뒤에 잡힌 칸은 세지 않는다
    expect(signPrice(H0 + 3 * H, [H0 + 5 * H], T0)).toBe(3000);
    const many = Array.from({ length: 23 }, (_, i) => H0 + i * H);
    expect(signPrice(H0 + 23 * H, many, T0)).toBe(SIGN_MAX_PRICE);
    expect(SIGN_MAX_PRICE).toBe(9000);
  });
  it("칸: 2시간 · KST 짝수 시 시작 · 지금 칸이 30분 넘게 남았으면 지금 칸부터 12칸, 아니면 다음 칸부터", () => {
    expect(H0).toBe(Date.UTC(2026, 11, 17, 3));
    expect(new Date(hourStart(Date.UTC(2026, 11, 17, 15, 59)) + 9 * 3_600_000).getUTCHours()).toBe(0);
    expect(slotStarts(T0)[0]).toBe(H0);
    expect(slotStarts(T0)).toHaveLength(12);
    expect(slotStarts(H0 + 89 * 60_000)[0]).toBe(H0);
    expect(slotStarts(H0 + 91 * 60_000)[0]).toBe(H0 + H);
    expect(hourLabel(H0)).toBe("오후 12~2시");
    expect(hourLabel(H0 - H)).toBe("오전 10~12시");
  });
  it("취소 환불은 90% 내림", () => {
    expect(cancelRefund(1000)).toBe(900);
    expect(cancelRefund(3000)).toBe(2700);
    expect(cancelRefund(1300)).toBe(1170);
    expect(cancelRefund(2999)).toBe(2699);
  });
  it("빈 시간엔 기본 문구", () => {
    expect(nowShowing({ slots: [] }, T0).text).toBe(SIGN_IDLE_TEXT);
    expect(nowShowing({ slots: [{ start: H0, text: "안녕", name: "가" }] }, T0)).toMatchObject({ text: "안녕", name: "가", idle: false });
  });
});

describe("문구 필터", () => {
  it("30자 넘으면 거절 · 30자는 된다", () => {
    expect(checkSignText("가".repeat(31)).ok).toBe(false);
    expect(checkSignText("가나".repeat(15)).ok).toBe(true);
  });
  it("링크·금칙어·운영 낱말·반복 도배·빈 글 거절", () => {
    expect(checkSignText("놀러와 www.example.com")).toMatchObject({
      ok: false,
      reason: "링크는 걸 수 없어요.",
    });
    expect(checkSignText("가".repeat(31))).toMatchObject({
      ok: false,
      reason: "30자까지예요.",
    });
    expect(checkSignText("운영자 공지입니다")).toMatchObject({
      ok: false,
      reason: "쓸 수 없는 말이 들어 있어요.",
    });
    expect(checkSignText("ㅋㅋㅋㅋ").ok).toBe(true);
    expect(checkSignText("운영자 공지입니다").ok).toBe(false);
    expect(checkSignText("ㅋㅋㅋㅋㅋㅋㅋㅋㅋ").ok).toBe(false);
    expect(checkSignText("   ")).toMatchObject({
      ok: false,
      reason: "전광판 문구를 적어 주세요.",
    });
  });
  it("예약도 같은 검사로 막는다 (포인트는 그대로)", async () => {
    const o = fresh();
    const a = await acct("링크", 5000);
    await expect(bookSign(a, { map: "village", start: H0 + H, text: "https://bad.kr" }, T0, o)).rejects.toMatchObject({ status: 400, code: "BAD_TEXT" });
    expect(await pointsOf(a)).toBe(5000);
  });
});

describe("예약", () => {
  it("값을 내고 칸을 잡는다 · 앞에 잡힌 칸만큼 값이 오른다", async () => {
    const o = fresh();
    const a = await acct("가", 10_000);
    const b = await acct("나", 10_000);
    const r1 = await bookSign(a, { map: "village", start: H0 + 2 * H, text: "생일 축하해요" }, T0, o);
    expect(r1.price).toBe(3000);
    expect(r1.points).toBe(7000);
    // 나는 그 뒤 칸 → 앞에 1칸
    const r2 = await bookSign(b, { map: "village", start: H0 + 5 * H, text: "모닥불 앞 7시" }, T0, o);
    expect(r2.price).toBe(3300);
    expect(await pointsOf(b)).toBe(6700);
    expect(r2.board.slots.find((s) => s.start === H0 + 5 * H)).toMatchObject({
      mine: true,
      paid: 3300,
      cancelable: true,
    });
    expect(r2.board.slots.find((s) => s.start === H0 + 2 * H)?.mine).toBeUndefined();
  });

  it("한 사람 맵마다 2칸까지 (다른 맵은 따로)", async () => {
    const o = fresh();
    const a = await acct("한도", 40_000);
    await bookSign(a, { map: "sea", start: H0 + H, text: "하나" }, T0, o);
    await bookSign(a, { map: "sea", start: H0 + 3 * H, text: "둘" }, T0, o);
    await expect(bookSign(a, { map: "sea", start: H0 + 5 * H, text: "셋" }, T0, o)).rejects.toMatchObject({ status: 409, code: "LIMIT" });
    await bookSign(a, { map: "camp", start: H0 + 5 * H, text: "캠핑장은 따로" }, T0, o);
    // 칸이 끝나면 한도가 풀린다
    await bookSign(a, { map: "sea", start: H0 + 5 * H, text: "넷" }, H0 + 2 * H + 1, o);
  });

  it("같은 칸은 하나만 · 동시에 눌러도 하나만 잡히고 늦은 쪽은 포인트 그대로", async () => {
    const o = fresh();
    const a = await acct("먼저", 10_000);
    const b = await acct("나중", 10_000);
    const c = await acct("겹침", 10_000);
    await bookSign(a, { map: "village", start: H0 + H, text: "먼저 잡음" }, T0, o);
    await expect(bookSign(b, { map: "village", start: H0 + H, text: "겹침" }, T0, o)).rejects.toMatchObject({ status: 409, code: "TAKEN" });
    expect(await pointsOf(b)).toBe(10_000);
    const rs = await Promise.allSettled([
      bookSign(b, { map: "village", start: H0 + 3 * H, text: "동시 하나" }, T0, o),
      bookSign(c, { map: "village", start: H0 + 3 * H, text: "동시 둘" }, T0, o),
    ]);
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const left = (await pointsOf(b)) + (await pointsOf(c));
    expect(left).toBe(20_000 - 3300);
    expect((await signBoard("village", T0, o)).slots.filter((s) => s.start === H0 + 3 * H)).toHaveLength(1);
  });

  it("한 사람이 동시에 여러 칸을 눌러도 2칸을 넘지 않는다", async () => {
    const o = fresh();
    const a = await acct("연타", 40_000);
    const rs = await Promise.allSettled([1, 2, 3, 4].map((i) => bookSign(a, { map: "camp", start: H0 + i * H, text: `연타${i}` }, T0, o)));
    expect(rs.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(2);
    expect((await signBoard("camp", T0, o)).slots.length).toBeLessThanOrEqual(2);
  });

  it("같은 사람은 연속 두 칸을 못 잡는다 (앞·뒤 모두) · 한 칸 띄우면 된다 · 다른 사람은 붙여 잡는다", async () => {
    const o = fresh();
    const a = await acct("연속", 40_000);
    const b = await acct("이웃", 40_000);
    await bookSign(a, { map: "village", start: H0 + 3 * H, text: "하나" }, T0, o);
    const pts = await pointsOf(a);
    await expect(bookSign(a, { map: "village", start: H0 + 4 * H, text: "뒤" }, T0, o)).rejects.toMatchObject({
      status: 409,
      code: "ADJACENT",
      message: "같은 사람이 연속으로는 걸 수 없어요.",
    });
    await expect(bookSign(a, { map: "village", start: H0 + 2 * H, text: "앞" }, T0, o)).rejects.toMatchObject({ code: "ADJACENT" });
    expect(await pointsOf(a)).toBe(pts);
    await bookSign(b, { map: "village", start: H0 + 4 * H, text: "이웃은 됨" }, T0, o);
    await bookSign(a, { map: "camp", start: H0 + 4 * H, text: "다른 맵은 따로" }, T0, o);
    await bookSign(a, { map: "village", start: H0 + 5 * H, text: "띄우면 됨" }, T0, o);
    expect(adjacentMine(H0 + 2 * H, [H0 + 3 * H])).toBe(true);
    expect(adjacentMine(H0 + H, [H0 + 3 * H])).toBe(false);
  });

  it("연속 두 칸을 동시에 눌러도 하나만 잡힌다", async () => {
    const o = fresh();
    const a = await acct("동시연속", 40_000);
    const rs = await Promise.allSettled([1, 2].map((i) => bookSign(a, { map: "sea", start: H0 + i * H, text: `동시${i}` }, T0, o)));
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await signBoard("sea", T0, o)).slots).toHaveLength(1);
  });

  it("포인트가 모자라면 못 산다 · 24칸 밖·지난 칸은 못 산다", async () => {
    const o = fresh();
    const a = await acct("가난", 2500);
    await expect(bookSign(a, { map: "village", start: H0 + H, text: "모자람" }, T0, o)).rejects.toMatchObject({ code: "NOT_ENOUGH_POINTS" });
    const b = await acct("밖", 5000);
    await expect(bookSign(b, { map: "village", start: H0 + 24 * H, text: "너무 먼 칸" }, T0, o)).rejects.toMatchObject({ code: "BAD_SLOT" });
    await expect(bookSign(b, { map: "village", start: H0 - H, text: "지난 칸" }, T0, o)).rejects.toMatchObject({ code: "BAD_SLOT" });
    await expect(bookSign(b, { map: "village", start: H0 + 1234, text: "정시 아님" }, T0, o)).rejects.toMatchObject({ code: "BAD_SLOT" });
  });
});

describe("전 채널 공통", () => {
  it("한 맵 전광판 문구는 어느 채널에서 읽어도 같다 (맵마다 저장소 하나, 채널 구분 없음) · 다른 맵과는 따로", async () => {
    const o = fresh();
    const a = await acct("공통", 5000);
    await bookSign(a, { map: "sea", start: H0, text: "노을 사진 찍어요" }, T0, o);
    const [x, y] = await Promise.all([signBoard("sea", T0 + 1000, o), signBoard("sea", T0 + 2000, o)]);
    expect(nowShowing(x, T0 + 1000)).toMatchObject({
      text: "노을 사진 찍어요",
      idle: false,
    });
    expect(nowShowing(y, T0 + 2000).text).toBe(nowShowing(x, T0 + 1000).text);
    expect(nowShowing(await signBoard("village", T0, o), T0).idle).toBe(true);
    // 공개 판에는 계정 id가 없다
    expect(JSON.stringify(x)).not.toContain(a);
  });
});

describe("취소", () => {
  it("시작 1시간 전까지 취소하면 90% 돌려받고 칸이 빈다", async () => {
    const o = fresh();
    const a = await acct("취소", 5000);
    await bookSign(a, { map: "village", start: H0 + 3 * H, text: "취소할 문구" }, T0, o);
    const r = await cancelSign(a, "village", H0 + 3 * H, T0 + 60_000, o);
    expect(r.refund).toBe(2700);
    expect(await pointsOf(a)).toBe(4700);
    expect(r.board.slots).toHaveLength(0);
    // 두 번 취소해도 한 번만
    await expect(cancelSign(a, "village", H0 + 3 * H, T0 + 60_000, o)).rejects.toMatchObject({ status: 404 });
    expect(await pointsOf(a)).toBe(4700);
  });
  it("1시간 안으로 들어오면 취소 못 한다 · 남의 칸은 못 지운다", async () => {
    const o = fresh();
    const a = await acct("늦음", 5000);
    const b = await acct("남", 5000);
    await bookSign(a, { map: "village", start: H0 + H, text: "곧 시작" }, T0, o);
    await expect(cancelSign(a, "village", H0 + H, H0 + H - 30 * 60_000, o)).rejects.toMatchObject({ code: "TOO_LATE" });
    await expect(cancelSign(b, "village", H0 + H, H0 - 2 * H, o)).rejects.toMatchObject({ status: 404 });
  });
});

describe("운영자", () => {
  it("내리면 환불 없이 칸이 비고, [환불]은 낸 값 전부를 한 번만", async () => {
    const o = fresh();
    const a = await acct("내림", 5000);
    await bookSign(a, { map: "camp", start: H0, text: "규칙 어긴 문구" }, T0, o);
    const removed = await adminRemoveSign("camp", H0, "관리자", T0 + 1000, o);
    expect(await pointsOf(a)).toBe(2000);
    expect((await signBoard("camp", T0 + 1000, o)).slots).toHaveLength(0);
    // 빈 칸은 다시 팔 수 있다
    const b = await acct("다시", 5000);
    await bookSign(b, { map: "camp", start: H0, text: "새 문구" }, T0 + 2000, o);
    await adminRefundSign(removed.id, "관리자", T0 + 3000, o);
    expect(await pointsOf(a)).toBe(5000);
    await expect(adminRefundSign(removed.id, "관리자", T0 + 4000, o)).rejects.toMatchObject({ code: "DONE" });
    expect(await pointsOf(a)).toBe(5000);
    const logs = await o.store.logs(10);
    expect(logs.map((l) => l.act)).toEqual(["refund", "book", "remove", "book"]);
  });
  it("창 판에 내 포인트가 같이 온다", async () => {
    const o = fresh();
    const a = await acct("창", 3000);
    expect((await signBoardMe(a, "village", T0, o)).points).toBe(3000);
  });
});
