import { STAFF_TP_GONE_MSG, type InternalPerson } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { FRIEND_BIG_MSG } from "./friendRoute";
import { channelCounts, channelPlaceNames, filterPeople, findPerson, groupByChannel, insideLabel, otherMapNames, staffPeopleOf, staffTpBlockedText, staffTpPlan, staffWhereText } from "./staffPeople";

// 11/20 운영자 「접속 중인 사람」·순간이동 계획

const all: InternalPerson[] = [
  { visitorId: "me", ch: 1, sid: 1, name: "달빛관리", x: 0, y: 0 },
  { visitorId: "a", ch: 2, sid: 3, name: "별", x: 10, y: 10, map: "camp" },
  { visitorId: "b", ch: 1, sid: 4, name: "구름", x: 20, y: 20, inside: true, place: "house" },
  { visitorId: "c", ch: 1, sid: 5, name: "바다 소년", x: 30, y: 30, map: "sea" },
  { visitorId: "d", ch: 1, sid: 6, name: "가람", x: 40, y: 40 },
];

describe("staffPeopleOf", () => {
  it("나를 빼고 방문자 id를 지우고 채널·맵·이름 순", () => {
    const out = staffPeopleOf(all, "me");
    expect(out.map((p) => p.name)).toEqual(["가람", "구름", "바다 소년", "별"]);
    expect(out.some((p) => "visitorId" in p)).toBe(false);
  });
});

describe("목록 문구·검색", () => {
  const list = staffPeopleOf(all, "me");
  it("장소 한 줄", () => {
    expect(list.map(staffWhereText)).toEqual(["1채널 마을", "1채널 마을 집 안", "1채널 바닷가", "2채널 캠핑장"]);
  });
  it("이름 검색은 띄어쓰기·대소문자 무시", () => {
    expect(filterPeople(list, "바다소").map((p) => p.name)).toEqual(["바다 소년"]);
    expect(filterPeople(list, "")).toHaveLength(4);
  });
  it("채널 창(운영자): 이 채널 다른 맵·실내 이름을 곳마다 전부", () => {
    expect(otherMapNames(list, 1, "village")).toEqual([
      { label: "기억숲 마을 집 안", names: ["구름"] },
      { label: "달물결 포구", names: ["바다 소년"] },
    ]);
    expect(otherMapNames(list, 2, "camp")).toEqual([]);
  });
  it("11/22 집·잡화점은 어느 맵인지 붙이고, 버스·사냥터는 이름 그대로", () => {
    expect(insideLabel({ place: "house" })).toBe("기억숲 마을 집 안");
    expect(insideLabel({ place: "house", map: "sea" })).toBe("달물결 포구 집 안");
    expect(insideLabel({ place: "shop" })).toBe("기억숲 마을 잡화점");
    expect(insideLabel({ place: "bus", map: "camp" })).toBe("버스 안");
    expect(insideLabel({ place: "hunt" })).toBe("사냥터");
    expect(insideLabel({})).toBe("실내");
  });
});

describe("12/7 모든 채널 묶어 보기", () => {
  const list = staffPeopleOf([...all, { visitorId: "e", ch: 3, sid: 2, name: "사냥꾼", x: 0, y: 0, inside: true, place: "hunt" }], "me");
  it("채널마다 인원 (사람 있는 채널만, 번호 순)", () => {
    expect(channelCounts(list)).toEqual([
      { ch: 1, n: 3 },
      { ch: 2, n: 1 },
      { ch: 3, n: 1 },
    ]);
  });
  it("채널별 묶음은 목록 순서 그대로", () => {
    expect(groupByChannel(list).map((g) => [g.ch, g.people.map((p) => p.name)])).toEqual([
      [1, ["가람", "구름", "바다 소년"]],
      [2, ["별"]],
      [3, ["사냥꾼"]],
    ]);
  });
  it("실내면 줄에 순간이동 못 하는 까닭", () => {
    expect(list.map(staffTpBlockedText)).toEqual([null, "마을 집 안에 있어 순간이동은 못 해요", null, null, "사냥터에 있어 순간이동은 못 해요"]);
  });
  it("채널 창 다른 채널 카드: 그 채널 사람을 곳마다 전부", () => {
    expect(channelPlaceNames(list, 1)).toEqual([
      { label: "기억숲 마을", names: ["가람"] },
      { label: "기억숲 마을 집 안", names: ["구름"] },
      { label: "달물결 포구", names: ["바다 소년"] },
    ]);
    expect(channelPlaceNames(list, 3)).toEqual([{ label: "사냥터", names: ["사냥꾼"] }]);
    expect(channelPlaceNames(list, 4)).toEqual([]);
  });
});

describe("staffTpPlan", () => {
  const list = staffPeopleOf(all, "me");
  const find = (name: string) => list.find((p) => p.name === name);
  it("없으면·실내면 막는다", () => {
    expect(staffTpPlan(undefined, 1, "village", 1)).toEqual({ do: "block", message: STAFF_TP_GONE_MSG });
    expect(staffTpPlan(find("구름"), 1, "village", 1)).toMatchObject({ do: "block", message: "구름님은 지금 들어갈 수 없는 곳에 있어요." });
  });
  it("같은 채널이면 맵이 달라도 바로 (버스 연출 없이), 커져 있으면 다른 맵은 막는다", () => {
    expect(staffTpPlan(find("가람"), 1, "village", 1)).toMatchObject({ do: "go" });
    expect(staffTpPlan(find("바다 소년"), 1, "village", 1)).toMatchObject({ do: "go" });
    expect(staffTpPlan(find("바다 소년"), 1, "village", 1.5)).toEqual({ do: "block", message: FRIEND_BIG_MSG });
    expect(staffTpPlan(find("가람"), 1, "village", 1.5)).toMatchObject({ do: "go" });
  });
  it("다른 채널이면 채널부터", () => {
    expect(staffTpPlan(find("별"), 1, "camp", 1)).toMatchObject({ do: "hop" });
    expect(staffTpPlan(find("별"), 1, "village", 1.5)).toMatchObject({ do: "block" });
  });
  it("다시 받은 명단에서는 채널·sid·이름이 모두 같아야 같은 사람", () => {
    expect(findPerson(list, { ch: 1, sid: 6, name: "가람" })?.name).toBe("가람");
    expect(findPerson(list, { ch: 1, sid: 6, name: "다른 사람" })).toBeUndefined();
  });
});

describe("12/12 요트에 탄 사람 (운영자 순간이동 막기)", () => {
  const boat: InternalPerson = { visitorId: "y", ch: 1, sid: 7, name: "선장", x: 717, y: 988, map: "sea", yacht: true };
  const p = staffPeopleOf([boat], "me")[0];
  it("명단 줄에 yacht가 남고 줄에 바로 까닭이 보인다", () => {
    expect(p).toMatchObject({ yacht: true });
    expect(staffTpBlockedText(p)).toBe("요트에 타 있어 순간이동은 못 해요");
  });
  it("같은 채널·다른 채널 모두 막는다 (먼바다 좌표로 가지 않게)", () => {
    expect(staffTpPlan(p, 1, "sea", 1)).toEqual({ do: "block", message: "선장님은 요트에 타 있어서 갈 수 없어요." });
    expect(staffTpPlan(p, 2, "village", 1)).toMatchObject({ do: "block" });
  });
});
