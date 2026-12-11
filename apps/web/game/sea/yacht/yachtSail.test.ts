import { YACHT_AT_SEA_BLOCKED, YACHT_DEPART_T, YACHT_HOP_T, YACHT_RETURN_T } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { rideBlockReason, rideStatusOf, rideStopNotice } from "@/lib/ridePolicy";
import { moveLine } from "@/lib/logText";
import { parseMoveWire } from "@/lib/moveLog";
import { Bounce, shipBounceOpts, YACHT_BOUNCE_IMMUNE_MS } from "../../logic/bounce";
import { DEPART_CUES, DEPART_SHORT_CUES, HOP_CUES, HOP_SHORT_CUES, RETURN_CUES, RETURN_SHORT_CUES } from "./departArt";

// 12/10 요트 2차: 연출 시간표(departArt)와 서버 상태 기계(protocol yachtSail)가 같은 숫자 · 내리기 막기 문구 · 요트 충돌 튕김·잠깐 무적

describe("12/10 출항·귀항 시간표", () => {
  it("물보라가 다 덮이는 때·끝이 서버 시간표와 같다 (12/11 앞 대기 뺌: 첫 번 6.4초·5.6초, 두 번째부터 3.4초)", () => {
    expect(YACHT_DEPART_T.full).toMatchObject({ move: DEPART_CUES.move, cover: DEPART_CUES.spray[1], end: DEPART_CUES.end });
    expect(YACHT_DEPART_T.short).toMatchObject({ move: DEPART_SHORT_CUES.move, cover: DEPART_SHORT_CUES.spray[1], end: DEPART_SHORT_CUES.end });
    expect(YACHT_RETURN_T.full).toMatchObject({ cover: RETURN_CUES.spray[1], dock: RETURN_CUES.dock, end: RETURN_CUES.end });
    expect(YACHT_RETURN_T.short).toMatchObject({ cover: RETURN_SHORT_CUES.spray[1], dock: RETURN_SHORT_CUES.dock, end: RETURN_SHORT_CUES.end });
    expect(YACHT_HOP_T.full).toMatchObject({ cover: HOP_CUES.spray[1], end: HOP_CUES.end });
    expect(YACHT_HOP_T.short).toMatchObject({ cover: HOP_SHORT_CUES.spray[1], end: HOP_SHORT_CUES.end });
    expect(DEPART_CUES.end).toBe(6.4);
    expect(RETURN_CUES.end).toBe(5.6);
    expect(DEPART_SHORT_CUES.end).toBeLessThan(3.5);
  });
  it("12/11 누르는 즉시: 칸 출항은 0초에 밧줄·시동·움직임, 바다 옮기기는 0.1초 안 뱃고동(첫 번)·1초 안 물보라, 귀항 물보라는 0.3초 안", () => {
    for (const T of [DEPART_CUES, DEPART_SHORT_CUES]) {
      expect(T.ropeOff).toBe(0);
      expect(T.move).toBe(0);
      expect(T.engine).toBeLessThanOrEqual(0.1);
    }
    expect(HOP_CUES.horn).toBeLessThanOrEqual(0.1);
    expect(HOP_CUES.spray[0]).toBeLessThan(1);
    expect(HOP_SHORT_CUES.spray[0]).toBeLessThan(0.5);
    expect(RETURN_CUES.spray[0]).toBeLessThanOrEqual(0.3);
    expect(RETURN_SHORT_CUES.spray[0]).toBeLessThanOrEqual(0.2);
  });
});

describe("12/10 항해 중 내리기 막기", () => {
  it("요트(항해 중)면 어디로 가든 「항해 중이에요…」 · 가운데 알림도 같은 말", () => {
    const st = rideStatusOf({ state: "walk", inBoat: false, inCar: false, pet: false, seaRide: "yacht" });
    expect(st.ride).toBe("yacht");
    expect(rideBlockReason(st, false, "사냥터에 갈")).toBe(YACHT_AT_SEA_BLOCKED);
    expect(rideStopNotice("yacht", "집에 갈", true)).toMatchObject({ title: "항해 중이에요", text: YACHT_AT_SEA_BLOCKED, dismount: false });
    expect(YACHT_AT_SEA_BLOCKED).toBe("항해 중이에요. 선장님이 내려 주거나 선착장에 돌아와야 내릴 수 있어요.");
  });
});

describe("12/10 요트에 부딪히면", () => {
  it("큰 배보다 멀리 튕기고, 잠깐 무적이라 바로 또 튕기지 않는다", () => {
    const c = { nx: -1, ny: 0 };
    const big = new Bounce().hit(0, c, "swim", 10, 0, shipBounceOpts("big"));
    const b = new Bounce();
    const y = b.hit(0, c, "swim", 10, 0, shipBounceOpts("yacht"));
    expect(y).toBeGreaterThan(big);
    expect(b.hit(YACHT_BOUNCE_IMMUNE_MS, c, "swim", 10, 0, shipBounceOpts("yacht"))).toBe(0);
    expect(b.hit(YACHT_BOUNCE_IMMUNE_MS + 400, c, "swim", 10, 0, shipBounceOpts("yacht"))).toBeGreaterThan(0);
  });
});

describe("12/10 관리자 접속 기록: 요트 조작 버튼까지", () => {
  it("출항·닻·귀항·내려 주기·내려 달라고 하기가 버튼 이름과 함께 남는다", () => {
    const rows = parseMoveWire(
      [
        { m: "yachtAct", at: 1, via: "yachtDepartCoast", tgt: "2채널 마리나 4번 칸 · 달물결호" },
        { m: "yachtAct", at: 2, via: "yachtAnchorUp", tgt: "2채널 마리나 4번 칸" },
        { m: "yachtAct", at: 3, via: "yachtAskOff", tgt: "2채널 마리나 4번 칸" },
      ],
      "acc",
      10,
    );
    expect(rows).toHaveLength(3);
    expect(moveLine(rows[0]).text).toContain("[출항] → [연안 항해]");
    expect(moveLine(rows[1]).text).toContain("[닻 올리기]");
    expect(moveLine(rows[2]).text).toContain("[내려 달라고 하기]");
  });
});
