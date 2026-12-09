import { describe, expect, it } from "vitest";
import { EMPTY_STORY, STORY_CHS, STORY_PAGES, storyOrder, type StoryBeat, type StoryCh } from "./story";
import { buildCine, cineBlack, cineSkip, cineTap, CINE_LAST, CINE_PLAN, segAt, stageShot, TITLE_DUR, typedAt } from "./storyCine";

// 12/4 이야기 2·3·4장 장면(영상) 시각표
describe("이야기 장면 시각표", () => {
  it("장마다 모든 장면에 그림 계획이 있다", () => {
    for (const ch of STORY_CHS) for (const b of storyOrder(ch)) expect(CINE_PLAN[ch][b], `${ch}:${b}`).toBeTruthy();
  });

  it("대사 쪽은 하나도 빠지지 않는다 (예고·끝인사는 카드로)", () => {
    for (const ch of STORY_CHS) {
      const beats = [...storyOrder(ch)] as StoryBeat[];
      const plan = buildCine(ch, beats, null);
      const all = beats.flatMap((b) => (STORY_PAGES[ch] as Record<string, readonly { caption?: string; teaser?: number; outro?: true }[]>)[b]);
      const talk = plan.segs.filter((s) => s.page).length;
      const caps = plan.segs.filter((s) => s.shot === "caption").length;
      const outro = plan.card?.outro.length ?? 0;
      expect(talk + caps + outro, `${ch}장`).toBe(all.length);
      expect(plan.talkTotal).toBe(talk);
    }
  });

  it("start 장면은 제목 카드로 시작하고, 장 끝 장면은 완료 카드로 끝난다", () => {
    for (const ch of STORY_CHS) {
      const p = buildCine(ch, ["start"] as StoryBeat[], { rec: EMPTY_STORY });
      expect(p.segs[0].shot).toBe("title");
      expect(p.segs[0].t1).toBe(TITLE_DUR);
      expect(p.card).toBeNull();
      const e = buildCine(ch, [CINE_LAST[ch]], { rec: EMPTY_STORY });
      expect(e.card?.ch).toBe(ch);
      expect(e.segs[e.segs.length - 1].shot).toBe("card");
    }
  });

  it("처음 볼 때 다음 장을 이미 시작했으면 예고는 뺀다", () => {
    const open3 = { ...EMPTY_STORY, s3o: 1 };
    expect(buildCine(2, ["end"], { rec: open3 }).card?.outro).toHaveLength(0);
    expect(buildCine(2, ["end"], { rec: EMPTY_STORY }).card?.outro).toHaveLength(1);
    // 4장 끝인사는 늘
    expect(buildCine(4, ["done"], { rec: EMPTY_STORY }).card?.outro).toHaveLength(2);
  });

  it("12/9 2장 고기 → 끝 장면은 한 연출로 이어진다 (자막·갯벌 없이, 끝 카드로)", () => {
    const p = buildCine(2, ["fish", "end"], { rec: EMPTY_STORY });
    expect(p.segs.some((s) => s.shot === "caption" || s.shot === "flat")).toBe(false);
    expect(p.segs.map((s) => s.shot).filter((x, i, a) => a.indexOf(x) === i)).toEqual(["fish", "neck", "card"]);
    expect(p.card).not.toBeNull();
    // 고기 장면 대사가 끝나고 바로 목걸이 장면 (사이에 긴 빈 그림 없음)
    const lastFish = [...p.segs].reverse().find((s) => s.shot === "fish" && s.page)!;
    const firstNeck = p.segs.find((s) => s.shot === "neck" && s.page)!;
    expect(firstNeck.t0 - lastFish.t1).toBeLessThanOrEqual(0.5);
  });

  it("누르기: 글자 먼저 채우고 → 다음 쪽, 카드에서 누르면 닫기", () => {
    const p = buildCine(3, ["lunch"], { rec: EMPTY_STORY });
    const first = p.segs.find((s) => s.page)!;
    const mid = first.t0 + 0.3;
    expect(cineTap(p, mid)).toBeCloseTo(typedAt(first), 5);
    expect(cineTap(p, typedAt(first) + 0.01)).toBe(first.t1);
    expect(cineTap(p, p.end + 1)).toBeNull();
  });

  it("건너뛰기는 카드(없으면 끝)로, 카드 없는 장면은 끝에서 어두워진다", () => {
    const a = buildCine(2, ["fish"], { rec: EMPTY_STORY });
    expect(cineSkip(a)).toBe(a.end);
    expect(cineBlack(a, a.end - 0.01)).toBeGreaterThan(0.9);
    const b = buildCine(4, ["done"], { rec: EMPTY_STORY });
    expect(segAt(b, cineSkip(b)).shot).toBe("card");
  });

  it("카드·제목 뒤에도 그림 장면이 있다 (제목 = 첫 장면, 카드 = 마지막 장면)", () => {
    const p = buildCine(4, [...storyOrder(4)] as StoryBeat[], null);
    expect(stageShot(p, 0.5)?.shot).toBe("tower");
    expect(stageShot(p, p.end + 3)?.shot).toBe("out");
  });

  it("4장 회장실은 회장님 대사 8쪽, 그 뒤 빌딩 밖", () => {
    const p = buildCine(4, ["done"], { rec: EMPTY_STORY });
    const chair = p.segs.filter((s) => s.shot === "chair" && s.page);
    expect(chair).toHaveLength(8);
    expect(chair.every((s) => s.page?.who === "chairman")).toBe(true);
    expect(p.segs.filter((s) => s.shot === "out" && s.page).every((s) => s.page?.who === "manager")).toBe(true);
  });

  it("장면 길이가 너무 짧거나 길지 않다", () => {
    for (const ch of STORY_CHS as readonly StoryCh[]) {
      const p = buildCine(ch, [...storyOrder(ch)] as StoryBeat[], null);
      expect(p.end).toBeGreaterThan(20);
      expect(p.end).toBeLessThan(160);
    }
  });
});
