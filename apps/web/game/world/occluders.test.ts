import { describe, expect, it } from "vitest";
import { DEPTH } from "../config";
import { CHAR_PROP } from "./charTint";
import { OccluderIndex, glowDepth, isOccluder } from "./occluders";

// 12/13 오라 빛 층이 건물·나무 앞으로 나오던 것: 그 사람보다 앞(depth 큼)에 있는 맵 물체와 겹치면 몸 바로 앞 깊이로 내린다
const img = (o: Partial<Record<string, unknown>>) => ({ depth: 300, x: 100, y: 300, visible: true, active: true, alpha: 1, blendMode: 0, scrollFactorX: 1, displayWidth: 60, displayHeight: 80, originX: 0.5, originY: 1, frame: {}, ...o });

describe("occluders", () => {
  const house = img({});
  const idx = new OccluderIndex();
  idx.refresh([house], 0);
  const r = (x: number, y: number) => ({ x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 });

  it("건물 뒤(위쪽)에 선 사람의 빛은 몸 바로 앞으로 — 건물이 가린다", () => {
    expect(glowDepth(idx, 260, r(100, 250), DEPTH.lights + 3)).toBe(260.3);
  });
  it("건물 앞(아래쪽)이면 예전처럼 밤 어둠 위", () => {
    expect(glowDepth(idx, 320, r(100, 310), DEPTH.lights + 3)).toBe(DEPTH.lights + 3);
  });
  it("건물 옆(상자 밖)이면 그대로", () => {
    expect(glowDepth(idx, 260, r(200, 250), DEPTH.lights + 3)).toBe(DEPTH.lights + 3);
  });
  it("숨은·옮겨진 물체는 안 친다", () => {
    house.visible = false;
    expect(idx.covers(260.3, r(100, 250))).toBe(false);
    house.visible = true;
    house.x = 140;
    expect(idx.covers(260.3, r(100, 250))).toBe(false);
    house.x = 100;
    expect(idx.covers(260.3, r(100, 250))).toBe(true);
  });
  it("캐릭터 그림·가산 빛·바닥 장식·화면 판은 가리개가 아니다", () => {
    expect(isOccluder(img({ [CHAR_PROP]: true }))).toBe(false);
    expect(isOccluder(img({ blendMode: 1 }))).toBe(false);
    expect(isOccluder(img({ depth: DEPTH.decal }))).toBe(false);
    expect(isOccluder(img({ depth: DEPTH.lights }))).toBe(false);
    expect(isOccluder(img({ displayHeight: 6 }))).toBe(false);
    expect(isOccluder(img({ scrollFactorX: 0 }))).toBe(false);
    expect(isOccluder(img({ frame: null }))).toBe(false);
    // 텍스처가 지워진 그림: displayWidth를 읽으면 던진다 → 읽기 전에 뺀다
    const broken = { ...img({ frame: null }), get displayWidth(): number { throw new TypeError("realWidth of null"); } };
    expect(isOccluder(broken)).toBe(false);
    expect(isOccluder(img({}))).toBe(true);
  });
});
