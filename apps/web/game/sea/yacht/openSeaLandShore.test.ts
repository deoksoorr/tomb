import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPEN_SEA_LANDS, OPEN_SEA_LAND_SHORE, shoreLiftChar } from "@tomb/protocol";
import { landShoreProfile } from "./openSeaLandArt";

// 2026-12-10 3차 QA: 큰 땅 해안선 점마다 솟은 높이·물가 갈래를 그림에서 뽑아 protocol openSeaLandShore와 맞춰 본다.
// 그림·해안선을 바꿨으면: WRITE_SHORE=1 npx vitest run game/sea/yacht/openSeaLandShore.test.ts (protocol 파일을 다시 쓴다)

const enc = () =>
  Object.fromEntries(
    OPEN_SEA_LANDS.map((l) => {
      const pr = landShoreProfile(l.id);
      return [l.id, { lift: pr.map((q) => shoreLiftChar(q.lift)).join(""), kind: pr.map((q) => (q.kind === "cliff" ? "c" : "s")).join("") }];
    }),
  ) as Record<string, { lift: string; kind: string }>;

describe("먼바다 큰 땅 물가 높이 (그림 ↔ 막는 판정)", () => {
  it("protocol 물가 표가 그림에서 뽑은 값과 같다 (배가 그림 속 땅 위에 올라가지 않고 · 보이지 않는 벽도 없게)", () => {
    const want = enc();
    if (process.env.WRITE_SHORE) {
      const body = Object.entries(want)
        .map(([id, v]) => `  ${id}: {\n    lift: "${v.lift}",\n    kind: "${v.kind}",\n  },`)
        .join("\n");
      const head = `// 2026-12-10 3차 QA: 먼바다 큰 땅 해안선 점마다 솟은 높이·물가 갈래 (openSeaLand가 읽는다 — 서버·화면 같은 막는 판정).
// 만든 곳: web game/sea/yacht/openSeaLandShore.test.ts (그림 openSeaLandArt 높이에서 뽑는다 — 그림·해안선을 바꾸면 WRITE_SHORE=1로 다시 만들기).
// lift = 점마다 한 글자 (2px 단위 — openSeaLand SHORE_LIFT_ABC) · kind = c 절벽 / s 얕은 물가. 점 수가 해안선과 다르면 openSeaLand가 예전처럼 전부 lift·절벽으로.
import type { OpenSeaLandId } from "./openSeaLand";

export const OPEN_SEA_LAND_SHORE: Partial<Record<OpenSeaLandId, { lift: string; kind: string }>> = {
${body}
};
`;
      writeFileSync(new URL("../../../../../packages/protocol/src/openSeaLandShore.ts", import.meta.url), head);
      return;
    }
    for (const l of OPEN_SEA_LANDS) expect(OPEN_SEA_LAND_SHORE[l.id], l.id).toEqual(want[l.id]);
  });

  it("점마다 막는 높이가 그림이 솟은 높이 이상 (배가 땅 그림 위에 올라가 보이지 않는다)", () => {
    for (const l of OPEN_SEA_LANDS) {
      const pr = landShoreProfile(l.id);
      for (const [i, q] of pr.entries()) expect(l.lifts[i], `${l.id} ${i}`).toBeGreaterThanOrEqual(Math.min(l.lift, q.raw));
    }
  });

  it("모래곶 섬 북쪽 물가는 낮고 얕은 물가, 동녘·북녘 벼랑 남쪽 물가는 절벽", () => {
    const south = OPEN_SEA_LANDS.find((l) => l.id === "south")!;
    const north = south.pts.filter(([, y], i) => y < south.box.y + south.lift + 120 && south.kinds[i]);
    const idx = south.pts.map((p, i) => i).filter((i) => south.pts[i][1] < south.box.y + south.lift + 120);
    expect(north.length).toBeGreaterThan(5);
    expect(Math.max(...idx.map((i) => south.lifts[i]))).toBeLessThan(south.lift - 10);
    expect(idx.every((i) => south.kinds[i] === "shore")).toBe(true);
    for (const id of ["north", "east"] as const) {
      const l = OPEN_SEA_LANDS.find((q) => q.id === id)!;
      expect(l.kinds.filter((k) => k === "cliff").length, id).toBeGreaterThan(l.pts.length * 0.15);
    }
  });
});
