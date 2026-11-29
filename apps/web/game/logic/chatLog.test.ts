import { describe, expect, it } from "vitest";
import {
  addChatLine,
  CHAT_LOG_FADE_MS,
  CHAT_LOG_HISTORY_MS,
  CHAT_LOG_KEEP,
  CHAT_LOG_MOBILE_LINES,
  CHAT_LOG_TTL_MS,
  chatLineOpacity,
  chatAtBottom,
  chatChannelOf,
  chatLineAgo,
  chatLineDim,
  chatLineTone,
  chatPlaceTag,
  chatScrollAction,
  liveChatLines,
  mergeChatLines,
  readChatLog,
  recentChatLines,
  visibleChatLines,
  type ChatLine,
  type IncomingChatLine,
} from "./chatLog";

const line = (id: number, at: number, mine = false): ChatLine => ({ id, name: mine ? "나" : `유령${id}`, text: `글${id}`, mine, at });

describe("채팅 기록창", () => {
  it("각 줄은 하루 동안 기록으로 남고 지나면 사라진다", () => {
    const lines = [line(1, 0), line(2, 30_000)];
    expect(liveChatLines(lines, CHAT_LOG_TTL_MS).map((l) => l.id)).toEqual([1, 2]);
    expect(liveChatLines(lines, CHAT_LOG_HISTORY_MS - 1).map((l) => l.id)).toEqual([1, 2]);
    expect(liveChatLines(lines, CHAT_LOG_HISTORY_MS).map((l) => l.id)).toEqual([2]);
    expect(liveChatLines(lines, 30_000 + CHAT_LOG_HISTORY_MS)).toEqual([]);
  });

  it("새 줄을 붙일 때 하루 지난 줄은 빠진다 (5분 지난 줄은 남는다)", () => {
    expect(addChatLine([line(1, 0)], line(2, CHAT_LOG_TTL_MS + 5)).map((l) => l.id)).toEqual([1, 2]);
    expect(addChatLine([line(1, 0)], line(2, CHAT_LOG_HISTORY_MS + 5)).map((l) => l.id)).toEqual([2]);
  });

  it("폰 화면 글씨는 5분 안의 최근 줄만, 기록창은 지난 줄을 흐리게 + N분 전", () => {
    const lines = [line(1, 0), line(2, 200_000), line(3, 250_000)];
    expect(recentChatLines(lines, CHAT_LOG_TTL_MS + 1, 5).map((l) => l.id)).toEqual([2, 3]);
    expect(recentChatLines(lines, 260_000, 2).map((l) => l.id)).toEqual([2, 3]);
    expect(chatLineDim(lines[0], CHAT_LOG_TTL_MS - 1)).toBe(1);
    expect(chatLineDim(lines[0], CHAT_LOG_TTL_MS)).toBeLessThan(1);
    expect(chatLineAgo(lines[0], CHAT_LOG_TTL_MS - 1)).toBeNull();
    expect(chatLineAgo(lines[0], CHAT_LOG_TTL_MS)).toBe("5분 전");
    expect(chatLineAgo(lines[0], 59 * 60_000 + 59_000)).toBe("59분 전");
    expect(chatLineAgo(lines[0], 3 * 3_600_000 + 1)).toBe("3시간 전");
  });

  it("마지막 몇 초 동안 서서히 흐려진다", () => {
    const l = line(1, 0);
    expect(chatLineOpacity(l, 0)).toBe(1);
    expect(chatLineOpacity(l, CHAT_LOG_TTL_MS - CHAT_LOG_FADE_MS)).toBe(1);
    expect(chatLineOpacity(l, CHAT_LOG_TTL_MS - CHAT_LOG_FADE_MS / 2)).toBeCloseTo(0.5);
    expect(chatLineOpacity(l, CHAT_LOG_TTL_MS)).toBe(0);
  });

  it("안전 상한을 넘으면 오래된 것부터 버린다", () => {
    let lines: ChatLine[] = [];
    for (let i = 0; i < CHAT_LOG_KEEP + 7; i++) lines = addChatLine(lines, line(i, i));
    expect(lines).toHaveLength(CHAT_LOG_KEEP);
    expect(lines[0].id).toBe(7);
    expect(lines.at(-1)?.id).toBe(CHAT_LOG_KEEP + 6);
  });

  it("최근 max줄만 / 기록 전부", () => {
    let lines: ChatLine[] = [];
    for (let i = 0; i < 9; i++) lines = addChatLine(lines, line(i, i));
    expect(visibleChatLines(lines, 10, CHAT_LOG_MOBILE_LINES).map((l) => l.id)).toEqual([4, 5, 6, 7, 8]);
    expect(visibleChatLines(lines, 10)).toHaveLength(9);
  });

  it("내가 쓴 줄은 바로 붙고 색으로 구분된다", () => {
    const lines = addChatLine([line(1, 0)], line(2, 100, true));
    expect(lines.at(-1)).toMatchObject({ mine: true, text: "글2" });
    expect(lines.map(chatLineTone)).toEqual(["other", "mine"]);
  });

  it("11/16 귓속말 줄은 보냄·받음·못 보냄 모두 분홍색, 서버 기록을 합칠 때 내 채팅 줄로 오인하지 않는다", () => {
    const whispers: ChatLine[] = [
      { ...line(1, 0, true), w: "out", key: "w1" },
      { ...line(2, 10), w: "in", key: "w2" },
      { ...line(3, 20, true), w: "fail" },
    ];
    expect(whispers.map(chatLineTone)).toEqual(["whisper", "whisper", "whisper"]);
    // 11/19 마을 소식 줄 (황금 고블린을 누가 잡았다)은 금빛 notice
    expect(chatLineTone({ ...line(4, 30), name: "", sys: "goblin", key: "goblin:g1" })).toBe("notice");
    const merged = mergeChatLines(whispers, [{ key: "s.0", name: "나", text: "글3", mine: true, at: 25 }], 100, () => 9);
    expect(merged.find((l) => l.id === 3)?.key).toBeUndefined();
    expect(merged.map((l) => l.id)).toEqual([1, 2, 3, 9]);
  });
});

describe("채팅 기록창: 서버 최근 기록(chatLog) 합치기", () => {
  const inc = (key: string, at: number, text = `글${key}`, mine = false): IncomingChatLine => ({ key, name: mine ? "나" : "유령", text, mine, at });
  const counter = () => {
    let n = 100;
    return () => ++n;
  };

  it("서버 now 기준으로 지난 시간만큼 앞당겨 이 기기 시계로 옮긴다 (기기 시계가 달라도 남은 시간이 맞다). 이상한 줄은 버린다", () => {
    const got = readChatLog(
      1_000_000,
      [
        { id: "a.1", at: 990_000, name: "유령", text: "안녕" },
        { id: "a.2", at: 1_000_500, name: "나", text: "미래", mine: true },
        { id: 3, at: 0, name: "x", text: "y" },
        { id: "a.4", at: 0, name: "x", text: "" },
        null,
      ],
      5_000_000,
    );
    expect(got).toEqual([
      { key: "a.1", name: "유령", text: "안녕", mine: false, at: 4_990_000 },
      { key: "a.2", name: "나", text: "미래", mine: true, at: 5_000_000 },
    ]);
    expect(readChatLog("x", [], 0)).toEqual([]);
    expect(readChatLog(1, "x", 0)).toEqual([]);
  });

  it("같은 key는 한 번만: 실시간으로 받은 줄과 chatLog가 겹쳐도, chatLog를 두 번 받아도", () => {
    let lines: ChatLine[] = addChatLine([], { ...line(1, 1_000), key: "s.1" });
    lines = mergeChatLines(lines, [inc("s.1", 900), inc("s.0", 500)], 2_000, counter());
    expect(lines.map((l) => l.key)).toEqual(["s.0", "s.1"]); // 시각 순
    expect(lines.find((l) => l.key === "s.1")?.id).toBe(1); // 원래 줄 유지
    lines = mergeChatLines(lines, [inc("s.0", 500), inc("s.1", 900)], 3_000, counter());
    expect(lines).toHaveLength(2);
    // 실시간 줄이 나중에 와도 중복 없음
    expect(addChatLine(lines, { ...line(9, 3_500), key: "s.0" })).toHaveLength(2);
  });

  it("내가 보낸 줄(key 없음)은 서버가 돌려준 내 줄과 글·시각으로 맞춰 key만 붙인다", () => {
    const mine = { ...line(1, 10_000, true), text: "안녕" };
    let lines = mergeChatLines([mine], [inc("s.1", 10_300, "안녕", true)], 11_000, counter());
    expect(lines).toEqual([{ ...mine, key: "s.1" }]);
    // 글이 다르거나 너무 멀면 다른 줄
    lines = mergeChatLines([mine], [inc("s.2", 10_300, "다른 글", true), inc("s.3", 40_000, "안녕", true)], 41_000, counter());
    expect(lines.map((l) => l.key)).toEqual([undefined, "s.2", "s.3"]);
    // 남의 줄은 같은 글이어도 따로
    expect(mergeChatLines([mine], [inc("s.4", 10_000, "안녕")], 11_000, counter())).toHaveLength(2);
  });

  it("늦게 받은 줄은 하루 안의 것만 (5분 지난 줄도 넣는다), 상한을 넘으면 오래된 것부터", () => {
    expect(mergeChatLines([], [inc("a", 0), inc("b", 30_000)], CHAT_LOG_TTL_MS + 1, counter()).map((l) => l.key)).toEqual(["a", "b"]);
    const lines = mergeChatLines([], [inc("a", 0), inc("b", 30_000)], CHAT_LOG_HISTORY_MS + 1, counter());
    expect(lines.map((l) => l.key)).toEqual(["b"]);
    expect(visibleChatLines(lines, 30_000 + CHAT_LOG_HISTORY_MS)).toEqual([]);
    const many = Array.from({ length: CHAT_LOG_KEEP + 3 }, (_, i) => inc(`k${i}`, i));
    const capped = mergeChatLines([], many, 100, counter());
    expect(capped).toHaveLength(CHAT_LOG_KEEP);
    expect(capped[0].key).toBe("k3");
  });
});

describe("채팅 기록 스크롤·비우는 단위", () => {
  it("방 문자열의 채널 부분: 마을·집은 같고 캠핑장은 따로", () => {
    expect(chatChannelOf("world:3")).toBe("3");
    expect(chatChannelOf("house:3")).toBe(chatChannelOf("world:3"));
    expect(chatChannelOf("world:4")).not.toBe(chatChannelOf("world:3"));
    expect(chatChannelOf("world:4")).not.toBe(chatChannelOf("world:3"));
    expect(chatChannelOf("lobby")).toBe("lobby");
  });

  it("맨 아래 판정은 몇 px 여유를 둔다", () => {
    expect(chatAtBottom(500, 300, 200)).toBe(true);
    expect(chatAtBottom(500, 297, 200)).toBe(true);
    expect(chatAtBottom(500, 290, 200)).toBe(false);
    expect(chatAtBottom(500, 0, 200)).toBe(false);
  });

  it("맨 아래면 따라 내려가고, 위를 읽는 중 새 줄이면 [새 메시지]만", () => {
    expect(chatScrollAction({ overflow: false, stick: false, added: true })).toBe("reset");
    expect(chatScrollAction({ overflow: true, stick: true, added: true })).toBe("follow");
    expect(chatScrollAction({ overflow: true, stick: true, added: false })).toBe("follow");
    expect(chatScrollAction({ overflow: true, stick: false, added: true })).toBe("unread");
    expect(chatScrollAction({ overflow: true, stick: false, added: false })).toBe("none");
  });
});

describe("11/16 다른 맵 채팅 표시 [캠핑장]·[마을]", () => {
  it("보는 맵과 쓴 맵이 다를 때만, 맵이 아닌 곳(집 안 등)에서는 붙이지 않는다", () => {
    expect(chatPlaceTag({ m: "camp" }, "village")).toBe("[캠핑장]");
    expect(chatPlaceTag({}, "camp")).toBe("[마을]");
    expect(chatPlaceTag({ m: "camp" }, "camp")).toBeNull();
    expect(chatPlaceTag({}, "village")).toBeNull();
    expect(chatPlaceTag({ m: "camp" }, null)).toBeNull();
  });

  it("서버 기록의 맵 표시를 읽는다 (캠핑장만, 이상한 값은 마을)", () => {
    const got = readChatLog(10_000, [
      { id: "a.1", at: 9_000, name: "캠퍼", text: "모닥불", m: "camp" },
      { id: "a.2", at: 9_500, name: "주민", text: "광장" },
      { id: "a.3", at: 9_600, name: "누구", text: "이상한 맵", m: "moon" },
    ], 50_000);
    expect(got.map((l) => l.m ?? "village")).toEqual(["camp", "village", "village"]);
  });

  it("11/17 사냥 중에 쓴 줄은 [사냥터], 사냥터에서 보면 마을·캠핑장 줄에 그 맵 표시", () => {
    expect(chatPlaceTag({ m: "hunt" }, "village")).toBe("[사냥터]");
    expect(chatPlaceTag({ m: "hunt" }, "camp")).toBe("[사냥터]");
    expect(chatPlaceTag({ m: "hunt" }, "hunt")).toBeNull();
    expect(chatPlaceTag({}, "hunt")).toBe("[마을]");
    // 11/29 지나가는 사람 외침(붕세권주민 등)은 어디서 봐도 장소 딱지가 없다
    expect(chatPlaceTag({ npc: true }, "camp")).toBeNull();
    expect(chatPlaceTag({ npc: true }, "hunt")).toBeNull();
    expect(chatPlaceTag({ m: "sea" }, "hunt")).toBe("[바닷가]");
    expect(chatPlaceTag({ m: "hunt" }, null)).toBeNull();
    const got = readChatLog(10_000, [{ id: "h.1", at: 9_000, name: "사냥꾼", text: "보스", m: "hunt" }], 50_000);
    expect(got[0].m).toBe("hunt");
  });
});

describe("readChatLog 닉네임 꾸미기 (11/20)", () => {
  it("서버가 실은 꾸미기 id를 그대로 읽고, 이상한 값은 버린다", () => {
    const got = readChatLog(
      1000,
      [
        { id: "a", at: 1000, name: "가", text: "안녕", ns: ["nc_rainbow"] },
        { id: "b", at: 1000, name: "나", text: "안녕", ns: "nc_rainbow" },
        { id: "c", at: 1000, name: "다", text: "안녕", ns: ["x", "y", "z"] },
      ],
      5000,
    );
    expect(got.map((l) => l.ns)).toEqual([["nc_rainbow"], undefined, undefined]);
  });
});
