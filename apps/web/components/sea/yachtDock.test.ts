import { describe, expect, it } from "vitest";
import type { YachtActs, YachtChipState } from "@/game/bridge";
import { PC_ROW_MAX, pcYachtDock } from "./yachtDock";

const base: YachtChipState = { id: "y1", own: true, b: 2, nm: "달물결호", owner: "물결선장", n: 1, max: 4, guests: [], atSea: false };
const ids = (r: ReturnType<typeof pcYachtDock>) => r.btns.map((b) => b.id);

describe("PC 아래 가운데 요트 버튼 (pcYachtDock)", () => {
  it("배에 안 타 있으면 게임 버튼만", () => {
    expect(pcYachtDock(null, null).btns).toEqual([]);
    const acts: YachtActs = { acts: [{ id: "off", label: "내리기", key: "E" }] };
    expect(ids(pcYachtDock(null, acts))).toEqual(["off"]);
  });

  it("선장 정박 (갑판 아무 데나): 연안 출항·먼바다 출항·친구 초대·꾸미기, 내리기는 없음", () => {
    expect(ids(pcYachtDock(base, null))).toEqual(["sailCoast", "sailOpen", "invite", "deck"]);
  });

  it("선장 정박 키 앞: 게임 버튼(E·Q 단축키)을 쓰고 겹치지 않는다", () => {
    const acts: YachtActs = { acts: [{ id: "sailCoast", label: "연안 출항", key: "E" }, { id: "sailOpen", label: "먼바다 출항", key: "Q" }] };
    const r = pcYachtDock(base, acts);
    expect(ids(r)).toEqual(["sailCoast", "sailOpen", "invite", "deck"]);
    expect(r.btns[0].key).toBe("E");
    expect(r.btns[1].key).toBe("Q");
  });

  it("선장 정박 트랩 앞: [내리기 E]가 맨 앞, 다섯 개라 한 줄", () => {
    const r = pcYachtDock(base, { acts: [{ id: "off", label: "내리기", key: "E" }] });
    expect(ids(r)).toEqual(["off", "sailCoast", "sailOpen", "invite", "deck"]);
    expect(r.btns.length).toBeLessThanOrEqual(PC_ROW_MAX);
  });

  it("선장 항해 (갑판): 귀항·먼바다로·친구 초대(흐림), 꾸미기 없음", () => {
    const r = pcYachtDock({ ...base, ph: "sail", mode: "coast", atSea: true }, null);
    expect(ids(r)).toEqual(["home", "toOpen", "invite"]);
    expect(r.btns.find((b) => b.id === "invite")?.dim).toBe(true);
  });

  it("선장 먼바다 키 잡음: 낚시하기 E → 귀항 Q → 키 놓기 Space → 연안으로 → 친구 초대", () => {
    const acts: YachtActs = {
      acts: [
        { id: "fish", label: "낚시하기", key: "E", dim: true },
        { id: "home", label: "귀항", key: "Q" },
        { id: "toCoast", label: "연안으로" },
        { id: "release", label: "키 놓기", key: "Space" },
      ],
    };
    const r = pcYachtDock({ ...base, ph: "sail", mode: "open", atSea: true }, acts);
    expect(ids(r)).toEqual(["fish", "home", "release", "toCoast", "invite"]);
  });

  it("5분 전: [좀 더 머물기]가 맨 앞, 안내 줄 · 여섯 개면 더보기로 넘친다", () => {
    const acts: YachtActs = {
      acts: [
        { id: "fish", label: "낚시하기", key: "E" },
        { id: "home", label: "귀항", key: "Q" },
        { id: "toOpen", label: "먼바다로" },
        { id: "release", label: "키 놓기", key: "Space" },
      ],
      note: "멈췄어요 · 낚시할 수 있어요",
    };
    const r = pcYachtDock({ ...base, ph: "sail", mode: "coast", atSea: true, soon: true }, acts);
    expect(ids(r)[0]).toBe("stay");
    expect(r.btns.length).toBeGreaterThan(PC_ROW_MAX);
    expect(r.note).toBe("5분 뒤 마리나로 돌아가요 · 멈췄어요 · 낚시할 수 있어요");
  });

  it("손님: 정박이면 트랩 앞 [내리기]만, 항해 중엔 [내려 달라고 하기]", () => {
    const g = { ...base, own: false };
    expect(ids(pcYachtDock(g, null))).toEqual([]);
    expect(ids(pcYachtDock(g, { acts: [{ id: "off", label: "내리기", key: "E" }] }))).toEqual(["off"]);
    expect(ids(pcYachtDock({ ...g, ph: "sail", atSea: true }, null))).toEqual(["askOff"]);
    expect(pcYachtDock({ ...g, ph: "sail", atSea: true, soon: true }, null).note).toBe("5분 뒤 귀항해요");
  });
});

describe("초대 인원 글씨 (yachtInviteLabel — 손님 수 기준)", () => {
  it("선장만 탄 1단계는 0/2, 손님 1명 탄 2단계는 1/4, 3단계 꽉 차면 6/6", async () => {
    const { yachtInviteLabel } = await import("./yachtDock");
    expect(yachtInviteLabel({ n: 1, max: 3 })).toBe("친구 초대 0/2");
    expect(yachtInviteLabel({ n: 2, max: 5 })).toBe("친구 초대 1/4");
    expect(yachtInviteLabel({ n: 7, max: 7 })).toBe("친구 초대 6/6");
    expect(pcYachtDock(base, null).btns.find((b) => b.id === "invite")?.label).toBe("친구 초대 0/3");
  });
});
