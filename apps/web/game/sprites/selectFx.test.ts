import { describe, expect, it } from "vitest";
import { DIR } from "@tomb/protocol";
import { CosmeticFxSim, type FxCmd, type FxInput } from "./cosmeticFx";

// 11/29 운영자 「파우더 스노우 자국도 캐릭터 앞으로 넘어가네」: 셀렉트숍 발자국·세트 연출의 땅 자국은 땅 층(모든 아바타 아래),
// 튀는 가루눈·또각 반짝은 그 자국 자리 깊이 (자국이 몸 뒤면 몸 뒤로). 맨 위 빛 층에 땅 자국이 올라오지 않는다.

const input = (o: Partial<FxInput> = {}): FxInput => ({
  now: 1000,
  dt: 16,
  x: 100,
  y: 200,
  headY: 200,
  dir: DIR.down,
  moving: false,
  hidden: false,
  artTop: 18,
  shoulder: 7,
  hand: { dx: 5.5, up: 6 },
  reduced: false,
  ...o,
});
const GROUND_MARKS = new Set(["nsHeel", "nsPowderDent", "nsTrack", "nsCarpet", "nsCarpetRoll", "nsRug"]);

/** 아래(dir)로 1.2초 걷고 그 자리에 선 프레임들을 모은다 (밤 = now를 밤 시각으로 두지 않아도 still이면 밤처럼) */
function walk(look: string[], dir: number, dy: number, dx = 0): { cmds: FxCmd[]; at: { x: number; y: number } }[] {
  const sim = new CosmeticFxSim();
  sim.setLook(look);
  const frames: { cmds: FxCmd[]; at: { x: number; y: number } }[] = [];
  let x = 100;
  let y = 200;
  for (let t = 1000; t < 2200; t += 16) {
    x += dx * 0.8;
    y += dy * 0.8;
    const out: FxCmd[] = [];
    sim.step(input({ now: t, x, y, headY: y, dir: dir as FxInput["dir"], moving: true }), out);
    frames.push({ cmds: out, at: { x, y } });
  }
  return frames;
}

describe("11/29 셀렉트숍 발자국·세트 연출 깊이", () => {
  for (const [name, look] of [
    ["하이힐", ["ns_heels"]],
    ["파우더", ["ns_powder"]],
    ["런웨이 한 벌", ["ns_cateye", "ns_fur", "ns_chain", "ns_quilt", "ns_heels"]],
    ["스키 한 벌", ["ns_goggle", "ns_ski", "ns_warmer", "ns_pole", "ns_powder"]],
  ] as const)
    for (const [dname, dir, dx, dy] of [
      ["아래", DIR.down, 0, 1],
      ["위", DIR.up, 0, -1],
      ["오른", DIR.right, 1, 0],
      ["왼", DIR.left, -1, 0],
    ] as const)
      it(`${name} · ${dname}로 걷기: 땅 자국은 땅 층, 튀는 것은 몸 뒤 자국이면 몸 뒤`, () => {
        const frames = walk([...look], dir, dy, dx);
        let marks = 0;
        for (const { cmds, at } of frames)
          for (const c of cmds) {
            if (GROUND_MARKS.has(c.art)) {
              marks++;
              expect(c.layer, c.art).toBe("ground");
            }
            if (c.art === "nsPuff" && c.layer === "body" && c.y < at.y - 6) expect(c.depth, `${c.art} ${c.y} vs ${at.y}`).toBeLessThan(at.y);
            if (c.art === "nsTap") expect(c.layer, c.art).not.toBe("light");
          }
        expect(marks).toBeGreaterThan(0);
      });

  it("멈춤·앉기의 작은 카펫·눈 결정도 맨 위 빛 층에 땅 그림을 올리지 않는다", () => {
    for (const look of [
      ["ns_cateye", "ns_fur", "ns_chain", "ns_quilt", "ns_heels"],
      ["ns_goggle", "ns_ski", "ns_warmer", "ns_pole", "ns_powder"],
    ]) {
      const sim = new CosmeticFxSim();
      sim.setLook(look);
      for (const seated of [false, true]) {
        const out: FxCmd[] = [];
        sim.step(input({ now: 5000, seated, still: true }), out);
        for (const c of out) if (GROUND_MARKS.has(c.art)) expect(c.layer, c.art).toBe("ground");
        // 몸 그림(가운데 ±10) 안쪽 머리 높이에 눈 결정·플래시가 오지 않는다
        for (const c of out) if (c.art === "nsCrystal" || c.art === "nsFlash") expect(Math.abs(c.x - 100), c.art).toBeGreaterThanOrEqual(11);
      }
    }
  });
});
