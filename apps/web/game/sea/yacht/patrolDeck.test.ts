import { describe, expect, it } from "vitest";
import { PATROL_BERTH_N, onYachtDeck, yachtDock, yachtFlipY, yachtGeom, yachtToWorld, type YachtGeom } from "@tomb/protocol";
import { WetGate } from "../../logic/wetGate";
import { yachtArt, type YachtArt } from "./yachtArt";
import { SeaYachtDeck } from "./SeaYachtDeck";

// 12/13 운영자 「배 안에서 수영하는 모드가 켜진다 · 도트 점검 다시」 (어업지도단속선 — 스크린샷: 밤 · 정박 · 뱃머리 서쪽, 캐릭터가 조타실 지붕 속에 낀 모습)
//  원인 1) 정박 칸(10번)은 늘 서쪽(배를 180° 돌린 모습)인데 조타실이 북쪽 뱃전에 붙어 있어, 유일한 통로(남쪽)와 낚시 자리 둘이 돌린 화면에선 조타실 뒤(지붕 밑) →
//          조타실을 남쪽 뱃전에 붙이고 통로·낚시 자리를 북쪽으로 (정박 화면에선 앞쪽 뱃전 — 발이 보인다)
//  원인 2) 벽으로 걸으면 물리 걸음이 걷는 칸 밖으로 한 프레임 나간 자리를 헤엄 판정(Player.update)이 갑판 되돌림(SeaYachtDeck.update)보다 먼저 봤다 → 탄 동안은 젖지 않는다

const g = yachtGeom("patrol", 1)!;

/** 걷는 칸 전부 (동쪽 그림 좌표) */
function cells(geom: YachtGeom): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  geom.iv.forEach((p, i) => {
    for (let k = 0; k < p.length; k += 2) for (let y = p[k]; y <= p[k + 1]; y++) out.push({ x: geom.x0 + i, y });
  });
  return out;
}

/**
 * 이 그림 자리 (x, y)를 덮는 가림 조각 중 그 발 자리보다 앞(깊이 > footY)인 구조물 칸이 있는지 — 있으면 그 자리에 선 사람이 가린다.
 * 앞 뱃전에 꽂힌 가는 막대(낚시 깃발 기둥·고물 깃대 — rig 층)는 앞에 있는 게 맞으니 뺀다
 */
function coveredBy(a: YachtArt, x: number, y: number, footY: number): boolean {
  const oc = a.occl;
  if (!oc || (a.rig.get(x, y) & 255) >= 200) return false;
  for (const st of oc.strips) {
    if (st.d <= footY || x < st.x || x >= st.x + st.w || y < st.y || y >= st.y + st.h) continue;
    if ((oc.g.px[(st.sy + y - st.y) * oc.g.w + (x - st.x)] & 255) > 0) return true;
  }
  return false;
}

describe("12/13 어업지도단속선 갑판 점검", () => {
  const W = yachtArt(1, { design: "patrol", west: true });
  const E = yachtArt(1, { design: "patrol" });

  it("정박 화면(서쪽 — 10번 칸): 걷는 칸 모두 발과 정강이(발 위 4px)가 조타실·지붕에 가리지 않는다", () => {
    const hid: string[] = [];
    for (const c of cells(g)) {
      const fy = yachtFlipY(g, c.x, c.y);
      for (let dy = 0; dy <= 4; dy++) if (coveredBy(W, c.x, fy - dy, fy)) hid.push(`${c.x},${c.y}(+${dy})`);
    }
    expect(hid).toEqual([]);
  });

  it("정박 화면: 낚시 자리 셋 · 키 · 트랩이 보이는 갑판 위 (가림 0) · 낚시 자리 둘은 앞쪽 뱃전 통로", () => {
    const pts = [...g.seats, g.helm, g.board];
    for (const p of pts) {
      const fy = yachtFlipY(g, p.x, p.y);
      expect(coveredBy(W, p.x, fy, fy), `${p.x},${p.y}`).toBe(false);
    }
    // 뱃머리 하나 + 통로 둘 (북쪽 뱃전 = 돌린 화면의 앞쪽)
    expect(g.seats.map((s) => s.facing)).toEqual(["right", "up", "up"]);
    for (const s of g.seats.slice(1)) expect(yachtFlipY(g, s.x, s.y), `${s.x}`).toBeGreaterThan(g.hb.y + 20);
  });

  it("동쪽 그림(동쪽으로 항해): 조타실 뒤 통로에 선 사람은 조타실에 가린다 (지붕 위에 그려지지 않게 가림 조각이 있다)", () => {
    expect(E.occl?.strips.length ?? 0).toBeGreaterThan(0);
    const cab = cells(g).filter((c) => c.x >= 50 && c.x <= 85);
    expect(cab.length).toBeGreaterThan(0);
    // 낚시 깃발 기둥(rig — 앞 뱃전 막대) 줄은 빼고
    for (const c of cab) if (!((E.rig.get(c.x, c.y) & 255) >= 200)) expect(coveredBy(E, c.x, c.y, c.y), `${c.x},${c.y}`).toBe(true);
  });

  it("걷는 칸은 난간 줄·선체 옆구리 밖에 없다 (갑판 안쪽 — 그림 walkSpans 안)", () => {
    for (const c of cells(g)) {
      const sp = E.walkSpans(c.x);
      expect(
        sp.some(([n, s]) => c.y >= n && c.y <= s),
        `${c.x},${c.y}`,
      ).toBe(true);
    }
  });

  it("탄 동안은 젖지 않는다: 벽으로 걸어 한 프레임 걷는 칸 밖(조타실 안)에 나간 자리도 헤엄이 켜지지 않는다", () => {
    const noop = () => undefined;
    const deck = new SeaYachtDeck({ scene: {} as never, player: noop as never, net: noop as never, toast: noop, nameOf: () => null, spotsChanged: noop, recenter: noop, locked: () => false, sail: () => null });
    const dock = yachtDock(PATROL_BERTH_N, "patrol", 1)!;
    // 조타실 한가운데 (걷는 칸 밖 — 갑판 되돌림 전 한 프레임 자리)
    const inCabin = yachtToWorld(dock, 70, 78);
    const onDeck = yachtToWorld(dock, 70, 63);
    expect(deck.on).toBe(false);
    (deck as unknown as { aboard: unknown }).aboard = { id: "patrolch0001", b: PATROL_BERTH_N, own: true, dock };
    // 장면 player.water와 같은 식 (바다 위 — SeaScene: seaWet && … && !yacht.on). 예전 식(발 자리가 걷는 칸인지)이면 조타실 안 프레임에서 바로 헤엄이 켜졌다
    const water = () => !deck.on;
    const old = (x: number, y: number) => !onYachtDeck(dock, x, y);
    const gate0 = new WetGate();
    let wet0 = 0;
    for (let f = 0; f < 120; f++) {
      const p = f % 2 ? inCabin : onDeck;
      if (gate0.step(old, p.x, p.y, f * 16)) wet0++;
    }
    expect(wet0).toBeGreaterThan(0);
    const gate = new WetGate();
    let wet = 0;
    for (let f = 0; f < 120; f++) {
      const p = f % 2 ? inCabin : onDeck;
      if (gate.step(water, p.x, p.y, f * 16)) wet++;
    }
    expect(wet).toBe(0);
    deck.destroy();
  });
});
