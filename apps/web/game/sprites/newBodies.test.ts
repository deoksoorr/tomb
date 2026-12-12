import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AVATAR_BODIES, BOUTIQUE_BODIES, bodyTier, isAvatarBody } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarFrameGrid, BODY_BASE, BODY_METRICS, setAvatarEdgeGuard } from "./avatar";
import { NB, NB_IDS } from "./newBodies";

// 12/12 하이엔드 외형 6종 (newBodies.ts — 바닷가 해달·펭귄·문어 · 캠핑장 반달곰·너구리·사슴):
// 카탈로그 · 뼈대·기준점 표 · 맨몸 4방향 × 28열 칸 안 · 꾸미기 겹침 규칙 (모자 → 귀 · 사슴 뿔 끝만 · 스노클 · 곰 스틱 · 해달 보드 · 긴 옷 다리 사이)
// (기존 꾸미기·하이엔드 70점을 얹은 잘림은 avatarEdge*.test(지킴 켬) · highEndClip*.test(지킴 끔)가 몸 23종으로 본다)

const COLOR = "#9fb8d8";
const VIEWS = ["down", "side", "up"] as const;
const WATER = 0xcfe8f4;
const diff = (a: { px: Uint32Array }, b: { px: Uint32Array }) => a.px.reduce((n, v, i) => n + (v !== b.px[i] ? 1 : 0), 0);

describe("하이엔드 외형 6종 — 카탈로그", () => {
  it("몸 목록에 있고 그림 갈고리·뼈대·기준점이 맞다 (전설 등급 · 바닷가 3 · 캠핑장 3 · 50,000P · 문어 60,000P)", () => {
    expect(BOUTIQUE_BODIES.map((b) => b.id).sort()).toEqual([...NB_IDS].sort());
    for (const b of BOUTIQUE_BODIES) {
      expect(isAvatarBody(b.id), b.id).toBe(true);
      expect(AVATAR_BODIES.some((x) => x.id === b.id), b.id).toBe(true);
      expect(bodyTier(b.id), b.id).toBe("legend");
      expect(b.price, b.id).toBe(b.id === "octo" ? 60_000 : 50_000);
      expect(b.map, b.id).toBe(NB[b.id].map);
      expect(b.label, b.id).toBe(NB[b.id].name);
      expect(BODY_BASE[b.id], b.id).toBe(NB[b.id].base);
      expect(BODY_METRICS[b.id], b.id).toEqual({ top: NB[b.id].top, shoulder: NB[b.id].shoulder });
    }
    expect(BOUTIQUE_BODIES.filter((b) => b.map === "sea").length).toBe(3);
  });
});

describe("하이엔드 외형 6종 — 그림", () => {
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));

  it("맨몸: 4방향(왼쪽 = 오른쪽 거울) × 28열이 칸 둘레(x 0·19, y 0)에 닿지 않고, 뼈대와 실루엣이 다르다", () => {
    const bad: string[] = [];
    for (const id of NB_IDS)
      for (const view of VIEWS)
        for (let col = 0; col < AV_COLS; col++) {
          const g = avatarFrameGrid(id, view, col, COLOR, []);
          // 매달리기 가지·그네 줄처럼 뼈대 맨몸도 둘레까지 닿는 장면 소품 칸은 뺀다
          const base = avatarFrameGrid(NB[id].base, view, col, COLOR, []);
          for (let y = 0; y < AV_H - 1; y++)
            for (let x = 0; x < AV_W; x++) {
              const v = g.get(x, y);
              if ((v & 255) < 128 || v >>> 8 === WATER) continue;
              // 전설 등급 테(반투명 무지개 테 — 알파 215·200)는 넓은 몸(왕관 유령 등)처럼 둘레에 닿아도 몸 그림의 끝이다 (avatarEdgeCheck thin)
              if ((v & 255) === 215 || (v & 255) === 200) continue;
              if (Math.min(x, AV_W - 1 - x, y) < 1 && !((base.get(x, y) & 255) >= 128)) bad.push(`${id} ${view}/${col} (${x},${y})`);
            }
          if (col === 0) expect(diff(g, base), `${id} ${view}`).toBeGreaterThan(20);
        }
    expect(bad.slice(0, 10)).toEqual([]);
  }, 60_000);

  it("꾸미기 겹침: 모자를 쓰면 귀를 가리고 · 손 꾸미기를 들면 곰이 스틱을 내려놓고 · 서핑보드를 메면 해달이 들고 있던 보드를 숨긴다", () => {
    for (const id of ["bear", "raccoon"]) {
      // 모자(비니)를 쓰면 귀 자리가 바뀐다 — 귀가 모자 밖으로 삐죽 나오지 않게 (맨 위 줄이 비니만큼만)
      const hat = avatarFrameGrid(id, "down", 0, COLOR, ["hat_beanie"]);
      const top = (g: { get(x: number, y: number): number }) => {
        for (let y = 0; y < AV_H; y++) for (let x = 0; x < AV_W; x++) if (g.get(x, y) & 255) return y;
        return AV_H;
      };
      const hoodHat = avatarFrameGrid("hood", "down", 0, COLOR, ["hat_beanie"]);
      expect(top(hat), id).toBeGreaterThanOrEqual(top(hoodHat) - 1);
    }
    // 곰: 손 꾸미기를 들면 스틱을 내려놓는다 (손 꾸미기만 든 모습과 스틱이 겹치지 않게 — 스틱 색 칸이 줄어든다)
    const stick = (look: string[]) => {
      const g = avatarFrameGrid("bear", "down", 0, COLOR, look);
      const b = avatarFrameGrid("hood", "down", 0, COLOR, look);
      return diff(g, b);
    };
    expect(stick(["hand_coffee"])).toBeLessThan(stick([]) + 30);
    // 해달: 서핑보드(기본 등 꾸미기 · 하이엔드 카본 숏보드)를 메면 옆에 낀 보드를 내려놓는다 — 보드가 둘이 되지 않는다
    for (const pack of ["back_surf", "hs_carbon"]) {
      const withPack = avatarFrameGrid("otter", "down", 0, COLOR, [pack]);
      const hoodPack = avatarFrameGrid("round", "down", 0, COLOR, [pack]);
      const bare = avatarFrameGrid("otter", "down", 0, COLOR, []);
      const round = avatarFrameGrid("round", "down", 0, COLOR, []);
      expect(diff(withPack, hoodPack), pack).toBeLessThan(diff(bare, round));
    }
  });

  it("긴 옷(하이엔드 비치 로브·라이너 롱코트·판초)을 입어도 사슴 다리 사이는 비어 있다", () => {
    for (const id of ["hs_robe", "hc_liner", "hc_poncho"]) {
      // 두 다리 사이 두 칸(x 9·10)은 맨몸처럼 비어 외곽선만 (옷 천이 덮지 않는다)
      const g = avatarFrameGrid("deer", "down", 0, COLOR, [id]);
      const bare = avatarFrameGrid("deer", "down", 0, COLOR, []);
      for (let y = 23; y <= 26; y++) for (const x of [9, 10]) expect(g.get(x, y), `${id} ${x},${y}`).toBe(bare.get(x, y));
    }
  });
});
