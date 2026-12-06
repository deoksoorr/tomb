import { AVATAR_BODIES, DIR, RACE_AURA_IDS, type DirId } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { AV_COLS, avatarArtTop, avatarFrameGrid, BODY_METRICS, handAnchor } from "./avatarCore";
import { CosmeticFxSim, FX_ART, type FxCmd } from "./cosmeticFx";

// 12/5 레이스 오라 잘림 검사 (메모리 「코디는 모든 몸×4방향 자동 잘림 검사 통과 후에만」):
//  ① 오라는 아바타 시트 칸(20×28)에 그리지 않는다 — 모든 몸 × 앞·옆·뒤 × 시트 28열에서 맨몸과 같다 (칸 둘레에 닿을 일이 없다)
//  ② 따로 그리는 연출: 바닥 빛·고리·후광(오라의 몸통)은 모든 몸 × 4방향 × 움직임 내내 입어 보기 무대(72×64, 발 = 36,44) 안
//     (솟구치는 입자와 2.6초마다 0.5초쯤 크게 퍼지며 흐려지는 섬광 고리·후광은 사라지는 것이라 무대 끝에서 끊겨도 된다 — 예전 1위 오라 미리보기와 같다)

const BODIES = AVATAR_BODIES.map((b) => b.id);
const STAGE = { left: -36, right: 36, top: -44, bottom: 20 };
const SOLID = new Set(["champGlow", "champRingBack", "champRingFront", "champHalo"]);
const DIRS: [DirId, "down" | "left" | "right" | "up"][] = [
  [DIR.down, "down"],
  [DIR.left, "left"],
  [DIR.right, "right"],
  [DIR.up, "up"],
];

describe("레이스 오라 잘림 검사", () => {
  it(`시트 칸에는 그리지 않는다 (${BODIES.length}몸 × 앞·옆·뒤 × ${AV_COLS}열)`, () => {
    expect(BODIES.length).toBeGreaterThanOrEqual(17);
    for (const body of BODIES)
      for (const view of ["down", "side", "up"] as const)
        for (let col = 0; col < AV_COLS; col++) {
          const bare = avatarFrameGrid(body, view, col, "#9fb8d8", []).px;
          for (const id of RACE_AURA_IDS) expect(avatarFrameGrid(body, view, col, "#9fb8d8", [id]).px, `${id} ${body}/${view}/${col}`).toEqual(bare);
        }
  });

  it(`바닥 빛·고리·후광은 모든 몸 × 4방향에서 입어 보기 무대 안 (${RACE_AURA_IDS.length}종)`, () => {
    const bad: string[] = [];
    for (const id of RACE_AURA_IDS)
      for (const body of BODIES)
        for (const [dir, name] of DIRS) {
          const sim = new CosmeticFxSim();
          sim.setLook([id], body);
          for (let i = 0; i < 60; i++) {
            // 섬광 동안(2.6초마다 앞 0.52초 — cosmeticFx CHAMP_FLASH_MS·LEN)은 건너뛴다
            if ((1000 + i * 83) % 2600 < 560) continue;
            const out: FxCmd[] = [];
            sim.step(
              { now: 1000 + i * 83, dt: 83, x: 0, y: 0, headY: 0, dir, moving: i % 2 === 0, hidden: false, artTop: avatarArtTop(body, [id]), shoulder: BODY_METRICS[body].shoulder, hand: handAnchor(body, name), reduced: false, still: false },
              out,
            );
            for (const c of out) {
              if (!SOLID.has(c.art)) continue;
              const a = FX_ART[c.art];
              const w = a.w * Math.abs(c.sx);
              const h = a.h * Math.abs(c.sy);
              const l = c.x - w * c.ox;
              const t = c.y - h * c.oy;
              if (l < STAGE.left || l + w > STAGE.right || t < STAGE.top || t + h > STAGE.bottom) bad.push(`${id} ${body}/${name} ${c.art} ${l.toFixed(1)},${t.toFixed(1)} ${w.toFixed(1)}×${h.toFixed(1)}`);
            }
          }
        }
    expect(bad.slice(0, 10)).toEqual([]);
  });
});
