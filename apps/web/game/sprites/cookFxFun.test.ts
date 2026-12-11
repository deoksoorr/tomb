import { describe, expect, it } from "vitest";
import { AVATAR_BODIES, isCookFxId, SNOWBALL_INTERVAL_MS, SNOWBALL_PER_MINUTE, SNOWBALL_SERVER_INTERVAL_MS } from "@tomb/protocol";
import { RECIPES } from "@/lib/cooking/catalog";
import { BUFF_DESC_MAX, buffDesc } from "@/lib/cooking/desc";
import { contrast, NAME_OUTLINE, nameColorSpec, nameColorSwatches } from "@/lib/nameStyle";
import { AV_ANIM, AV_H, AV_W, avatarArtTop, buildAvatarSheetGrid } from "./avatar";
import { CK_ART } from "./cookFxArt";
import { ckSheetPad, cookColorSheet, walkPose } from "./cookFxBody";
import {
  BUBBLE_DECO_INNER,
  BUBBLE_DECO_PAD,
  BUBBLE_DECOS,
  BUBBLE_PIECES,
  BUBBLE_TAIL,
  BUBBLE_TEXT_X,
  BUBBLE_TEXT_Y,
  bigSnowballScale,
  bubbleDecoOf,
  bubbleFrame,
  bubblePieceGrid,
  bubblePieces,
  bubblePieceSize,
  isCkFunKey,
  newBubblePieces,
  newSteamPuff,
  SIT_STEAM_MS,
  SIT_STEAM_N,
  sitSteamAt,
  snowCooldownMs,
  STEAM_ART_SIZE,
  stripBakedShadow,
  type BubbleDeco,
} from "./cookFun";

// 12/3 요리 2차 이름 글자·걸음걸이·재미 버프 시험: 레시피가 쓰는 버프는 모두 그리는 길이 있고(이름 글자는 밤 외곽선과 7:1),
// 말풍선 테 장식은 말풍선 상자 안(글자·꼬리 아래 이름표와 겹치지 않게), 앉으면 김은 모든 몸·방향에서 머리 둘레 정해진 칸 안,
// 그림자 없애기는 발밑 그림자 줄만 지운다. 눈싸움 쿨타임 버프 간격은 실시간 서버가 받는 간격 안.

const ids = (slot: string) => [...new Set(RECIPES.flatMap((r) => r.buffs).filter((id) => id.startsWith(`${slot}.`)))];
const keyOf = (id: string) => id.slice(id.indexOf(".") + 1);
const BODIES = AVATAR_BODIES.map((b) => b.id);
const DECOS: BubbleDeco[] = ["heart", "ice", "fire"];

describe("레시피가 쓰는 이름 글자·걸음걸이·재미 버프는 모두 그린다", () => {
  it("2차 20종이 레시피에 다 있고, 모양 검사(실시간 서버)를 통과하고, 한 줄 설명이 있다", () => {
    const all = [...ids("name"), ...ids("walk"), ...ids("fun")];
    expect(ids("name").sort()).toEqual(["name.fire", "name.gold", "name.ice", "name.rainbow", "name.stardust", "name.wave"]);
    // 12/10 먼바다 「게걸음」(walk.crab)이 더해질 수 있다 — 2차 6종은 그대로 있어야 한다
    expect(ids("walk").sort()).toEqual(expect.arrayContaining(["walk.bouncy", "walk.float", "walk.hop", "walk.skate", "walk.sneak", "walk.waddle"]));
    expect(ids("fun").sort()).toEqual(["fun.bigSnowball", "fun.bubbleFire", "fun.bubbleHeart", "fun.bubbleIce", "fun.jump", "fun.noShadow", "fun.ppyong", "fun.sitSteam"]);
    for (const id of all) {
      expect(isCookFxId(id), id).toBe(true);
      const d = buffDesc(id);
      expect(d, id).not.toBe("");
      expect([...d].length, id).toBeLessThanOrEqual(BUFF_DESC_MAX);
    }
  });

  it("이름 글자: 꾸미기 색이 있고 지나가는 모든 색이 밤 외곽선과 7:1 이상", () => {
    for (const id of ids("name")) {
      const ck = `ck:${keyOf(id)}`;
      const spec = nameColorSpec(ck);
      expect(spec, ck).not.toBeNull();
      expect(spec!.kind, ck).toBe("fx");
      for (const c of nameColorSwatches(ck)) expect(contrast(c, NAME_OUTLINE), `${ck} ${c.toString(16)}`).toBeGreaterThanOrEqual(7);
    }
    // 닉네임 꾸미기의 움직이는 이름을 그대로 쓴다
    expect(nameColorSpec("ck:rainbow")).toMatchObject({ fx: "rainbow" });
    expect(nameColorSpec("ck:fire")).toMatchObject({ fx: "flame" });
    expect(nameColorSpec("ck:ice")).toMatchObject({ fx: "frost" });
    expect(nameColorSpec("ck:stardust")).toMatchObject({ fx: "stars" });
    // 물결 = 바다 빛깔이 흐르는 띠 (무지개와 같은 흐름)
    expect(nameColorSpec("ck:wave")).toMatchObject({ fx: "rainbow" });
    expect(nameColorSpec("ck:nope")).toBeNull();
  });

  it("걸음걸이: 버프마다 걸을 때 자세가 바뀐다 (옆·앞뒤, 움직임 줄이기도 — 걷지 않으면 둥실만)", () => {
    for (const id of ids("walk")) {
      const k = keyOf(id);
      for (const side of [-1, 0, 1])
        for (const reduced of [false, true]) {
          let moved = false;
          for (let t = 0; t < 3000 && !moved; t += 10) {
            const p = walkPose(k, t, true, false, side, reduced);
            moved = p.dx !== 0 || p.dy !== 0 || p.angle !== 0 || p.sx !== 1 || p.sy !== 1;
          }
          expect(moved, `${id} side ${side} reduced ${reduced}`).toBe(true);
        }
      const still = walkPose(k, 500, false, false, 0, false);
      if (k !== "float") expect(still, id).toEqual({ dx: 0, dy: 0, angle: 0, sx: 1, sy: 1 });
    }
    // 12/10 게걸음: 걸을 때 낮고 넓게 + 좌우로 종종 (서 있으면 그대로)
    const crab = [0, 20, 40, 60, 80, 100].map((t) => walkPose("crab", t, true, false, 1, false));
    expect(new Set(crab.map((p) => p.dx)).size).toBeGreaterThan(1);
    for (const p of crab) expect(p.sx > 1 && p.sy < 1).toBe(true);
    expect(walkPose("crab", 500, false, false, 0, false)).toEqual({ dx: 0, dy: 0, angle: 0, sx: 1, sy: 1 });
    expect(Math.abs(walkPose("crab", 20, true, false, 0, true).dx)).toBeLessThanOrEqual(1);
    // 깡충: 걸음마다 땅에서 뛰어오른다 (최고 5px)
    let top = 0;
    for (let t = 0; t < 1000; t += 5) top = Math.max(top, walkPose("hop", t, true, false, 0, false).dy);
    expect(top).toBe(5);
  });

  it("재미: 버프마다 다루는 곳이 있다", () => {
    for (const id of ids("fun")) {
      const k = keyOf(id);
      expect(isCkFunKey(k), id).toBe(true);
      if (k.startsWith("bubble")) expect(bubbleDecoOf(k), id).not.toBeNull();
    }
    expect(bubbleDecoOf("bubbleHeart")).toBe("heart");
    expect(bubbleDecoOf("bubbleIce")).toBe("ice");
    expect(bubbleDecoOf("bubbleFire")).toBe("fire");
    expect(bubbleDecoOf("jump")).toBeNull();
    expect(bigSnowballScale("bigSnowball")).toBe(2);
    expect(bigSnowballScale(null)).toBe(1);
    expect(bigSnowballScale("jump")).toBe(1);
  });
});

describe("말풍선 테 장식", () => {
  it("그림 프레임은 정한 칸 크기 그대로 (줄 길이·줄 수), 팔레트 글자만 쓴다", () => {
    for (const kind of DECOS) {
      const spec = BUBBLE_DECOS[kind];
      for (const piece of ["corner", "small"] as const) {
        const a = spec[piece];
        for (const rows of a.frames) {
          expect(rows.length, `${kind} ${piece}`).toBe(a.h);
          for (const r of rows) {
            expect(r.length, `${kind} ${piece} ${r}`).toBe(a.w);
            for (const ch of r) expect(ch === "." || ch in spec.pal, `${kind} ${piece} '${ch}'`).toBe(true);
          }
        }
        const g = bubblePieceGrid(kind, piece);
        expect(g.w).toBe(a.w * a.frames.length);
        let px = 0;
        for (let i = 0; i < g.px.length; i++) if (g.px[i] & 255) px++;
        expect(px, `${kind} ${piece}`).toBeGreaterThan(8 * a.frames.length);
        expect(a.ax).toBeLessThan(a.w);
        expect(a.ay).toBeLessThan(a.h);
      }
    }
  });

  it("모든 크기의 말풍선에서 장식은 상자 안·글자 칸 밖·꼬리 끝(이름표 쪽)보다 위, 서로 겹치지 않는다", () => {
    const out = newBubblePieces();
    expect(out.length).toBe(BUBBLE_PIECES);
    for (const kind of DECOS)
      for (let w = 20; w <= 120; w++)
        for (let h = 22; h <= 60; h++) {
          bubblePieces(kind, w, h, out);
          const rects = out.filter((p) => p.on).map((p) => ({ ...bubblePieceSize(kind, p.piece), x: p.x, y: p.y }));
          expect(rects.length).toBeGreaterThanOrEqual(4);
          for (const r of rects) {
            const tag = `${kind} ${w}×${h} @${r.x},${r.y}`;
            // 상자 = 테 + 양옆·위 여백, 아래는 꼬리 끝까지
            expect(r.x, tag).toBeGreaterThanOrEqual(-BUBBLE_DECO_PAD);
            expect(r.y, tag).toBeGreaterThanOrEqual(-BUBBLE_DECO_PAD);
            expect(r.x + r.w, tag).toBeLessThanOrEqual(w + BUBBLE_DECO_PAD);
            expect(r.y + r.h, tag).toBeLessThanOrEqual(h + BUBBLE_TAIL);
            // 글자 칸 (테 1px + 여백 + 장식 때 더한 여백 안쪽)을 덮지 않는다
            const tx = BUBBLE_TEXT_X + BUBBLE_DECO_INNER;
            const ty = BUBBLE_TEXT_Y + BUBBLE_DECO_INNER;
            const overText = r.x < w - tx && r.x + r.w > tx && r.y < h - ty && r.y + r.h > ty;
            expect(overText, tag).toBe(false);
          }
          for (let i = 0; i < rects.length; i++)
            for (let j = i + 1; j < rects.length; j++) {
              const a = rects[i];
              const b = rects[j];
              const hit = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
              expect(hit, `${kind} ${w}×${h} ${i}·${j}`).toBe(false);
            }
        }
  });

  it("움직임 줄이기면 첫 장에 멈추고, 불꽃은 일렁이고 하트는 한 장", () => {
    const seen = new Set<number>();
    for (let t = 0; t < 2000; t += 50) {
      expect(bubbleFrame("fire", "corner", t, true)).toBe(0);
      seen.add(bubbleFrame("fire", "corner", t, false));
      expect(bubbleFrame("heart", "corner", t, false)).toBe(0);
    }
    expect([...seen].sort()).toEqual([0, 1]);
  });
});

describe("앉으면 김", () => {
  it("김 그림 크기는 1차 김 그림과 같다", () => {
    for (const art of ["ckSteam", "ckPuff"] as const) expect(STEAM_ART_SIZE[art]).toEqual({ w: CK_ART[art].w, h: CK_ART[art].h, frames: CK_ART[art].frames });
  });

  it("모든 몸 × 네 방향 × 땅·의자에 앉기: 김은 머리 둘레 정한 칸 안 (머리 꼭대기 위 10px ~ 아래 14px, 칸 양옆 4px 안)", () => {
    const p = newSteamPuff();
    const views = [0, -1, 1, 0]; // 시트 줄: 아래 · 왼쪽 · 오른쪽 · 위
    for (const body of BODIES) {
      const g = buildAvatarSheetGrid("#9fb8d8", [], body);
      const artTop = avatarArtTop(body, []);
      for (const [st, lift] of [["sitGround", 3], ["sitChair", 1]] as const)
        for (let row = 0; row < 4; row++) {
          const ox = AV_ANIM[st].col * AV_W;
          const oy = row * AV_H;
          // 앉은 그림의 실제 머리 꼭대기 줄
          let real = -1;
          for (let y = 0; y < AV_H && real < 0; y++) for (let x = 0; x < AV_W; x++) if ((g.get(ox + x, oy + y) & 255) >= 128) { real = y; break; }
          expect(real, `${body} ${st} ${row}`).toBeGreaterThanOrEqual(0);
          // AvatarView가 넘기는 머리 꼭대기 (발바닥 줄 − 서 있는 그림 높이 + 앉아 낮아진 만큼)
          const top = AV_H - 1 - artTop + lift;
          expect(Math.abs(top - real), `${body} ${st} ${row} top ${top} real ${real}`).toBeLessThanOrEqual(6);
          const tag = `${body} ${st} ${row}`;
          for (const reduced of [false, true])
            for (let t = 0; t < SIT_STEAM_MS * 2; t += reduced ? SIT_STEAM_MS : 37)
              for (let i = 0; i < SIT_STEAM_N; i++) {
                sitSteamAt(i, t, views[row], reduced, p);
                if (p.a <= 0) continue;
                const sz = STEAM_ART_SIZE[p.art];
                expect(p.frame, tag).toBeLessThan(sz.frames);
                const x0 = AV_W / 2 + p.dx - sz.w / 2;
                const y1 = top + p.dy;
                expect(x0, tag).toBeGreaterThanOrEqual(-4);
                expect(x0 + sz.w, tag).toBeLessThanOrEqual(AV_W + 4);
                expect(y1 - sz.h, `${tag} t${t} i${i}`).toBeGreaterThanOrEqual(real - 10);
                expect(y1, `${tag} t${t} i${i}`).toBeLessThanOrEqual(real + 14);
                // 머리 가운데(얼굴)에 올라앉지 않는다: 김 그림 가운데가 머리 가운데에서 5px 이상 옆
                expect(Math.abs(p.dx), tag).toBeGreaterThanOrEqual(5);
              }
        }
    }
  }, 60_000);

  it("움직임 줄이기면 두 장만 멈춘 채", () => {
    const p = newSteamPuff();
    const on = [0, 1, 2, 3].filter((i) => sitSteamAt(i, 1234, 0, true, p).a > 0);
    expect(on).toEqual([0, 1]);
    const a = { ...sitSteamAt(0, 0, 0, true, p) };
    expect(sitSteamAt(0, 999, 0, true, p)).toEqual(a);
  });
});

describe("그림자 없애기", () => {
  it("구운 발밑 그림자 줄만 지운다 (몸·외곽선·꾸미기 픽셀은 그대로)", () => {
    for (const body of BODIES.slice(0, 6)) {
      const g = buildAvatarSheetGrid("#9fb8d8", [], body);
      const before = g.px.slice();
      const n = stripBakedShadow(g);
      expect(n, body).toBeGreaterThan(0);
      for (let i = 0; i < g.px.length; i++) {
        if (g.px[i] === before[i]) continue;
        const y = Math.floor(i / g.w);
        expect(y % AV_H, body).toBe(AV_H - 1);
        expect(g.px[i]).toBe(0);
        expect(before[i] >>> 8, body).toBe(0);
      }
      // 서 있는 프레임 발밑에 그림자가 남지 않는다
      for (let x = 5; x < 15; x++) expect([0x28, 0x50]).not.toContain(g.get(x, AV_H - 1));
      expect(stripBakedShadow(g)).toBe(0);
    }
  });

  it("12/3 대두·금빛 테두리 변형 시트(넓은 칸)도 칸 맨 아래 발바닥 줄의 그림자만 지운다", () => {
    for (const key of ["goldEdge", "rainbow+bighead"]) {
      const pad = ckSheetPad(key);
      const ch = AV_H + pad.top;
      const g = cookColorSheet("#9fb8d8", [], "hood", key);
      expect(g.h).toBe(ch * 4);
      const before = g.px.slice();
      expect(stripBakedShadow(g, ch), key).toBeGreaterThan(0);
      for (let i = 0; i < g.px.length; i++) if (g.px[i] !== before[i]) expect(Math.floor(i / g.w) % ch, key).toBe(ch - 1);
    }
  });
});

describe("눈싸움 쿨타임 버프", () => {
  const NOW = 1_800_000_000_000;
  it("−30%면 2.1초, 실시간 서버 간격·1분 상한 안", () => {
    expect(snowCooldownMs(null, NOW)).toBe(SNOWBALL_INTERVAL_MS);
    expect(snowCooldownMs([], NOW)).toBe(SNOWBALL_INTERVAL_MS);
    const cd = snowCooldownMs([{ id: "fn.snowCd", at: NOW - 1000, until: NOW + 60_000 }], NOW);
    expect(cd).toBe(Math.round(SNOWBALL_INTERVAL_MS * 0.7));
    expect(cd).toBeGreaterThanOrEqual(SNOWBALL_SERVER_INTERVAL_MS);
    expect(Math.ceil(60_000 / cd)).toBeLessThanOrEqual(SNOWBALL_PER_MINUTE);
    // 끝난 버프·다른 기능 버프는 그대로
    expect(snowCooldownMs([{ id: "fn.snowCd", at: NOW - 2000, until: NOW - 1 }], NOW)).toBe(SNOWBALL_INTERVAL_MS);
    expect(snowCooldownMs([{ id: "fn.move", at: NOW - 1000, until: NOW + 60_000 }], NOW)).toBe(SNOWBALL_INTERVAL_MS);
  });
});
