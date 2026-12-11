import { describe, expect, it } from "vitest";
import { AVATAR_BODIES, DIR } from "@tomb/protocol";
import { RECIPES, buffById, isFnBuff, MYSTERY_BUFF, SOOT_BUFF } from "@/lib/cooking/catalog";
import { AV_ANIM, AV_COLS, AV_H, AV_W, avatarArtTop, avatarColorSpec, buildAvatarSheetGrid } from "./avatar";
import { CK_ART, CK_ART_IDS, CK_HEAD_ART, ckArtFrame, headIconOf } from "./cookFxArt";
import { ckColorDrawn, ckColorPainted, ckGrowOf, ckSheetArtTop, ckSheetKey, ckSheetPad, ckSizeOf, clothMask, cookColorSheet, recolorSheet, walkPose, withChefHat } from "./cookFxBody";
import { CK_RAIN_LIFT, CookFxSim, type CkCmd, type CkInput } from "./cookFxSim";
import { Grid } from "./pixel";

// 12/1 요리 꾸미기 버프 그림 시험: 레시피가 쓰는 버프는 모두 그림이 있고 (12/3 2차 100개까지), 몸 색은 모양을 바꾸지 않고(잘림 없음) 염색한 몸도 명암이 남고,
// 머리 위 아이콘은 모든 몸·방향·자세에서 몸·모자와 1px 이상 떨어지고, 둘레·발자국 그림은 프레임 칸 안에 있다.

const BODIES = AVATAR_BODIES.map((b) => b.id);
/** 모든 레시피 + 탄 요리·정체불명 죽이 쓰는 꾸미기 버프 */
const ALL = [...new Set([...RECIPES.flatMap((r) => r.buffs), SOOT_BUFF, MYSTERY_BUFF])].filter((id) => !isFnBuff(buffById(id)!));
const keyOf = (id: string) => id.slice(id.indexOf(".") + 1);
const slotOf = (id: string) => id.slice(0, id.indexOf("."));

describe("요리 꾸미기 버프 — 그림이 다 있다", () => {
  it("레시피 버프는 칸마다 그리는 길이 있다", () => {
    const AURA = new Set(["firefly", "steam", "coin", "petal", "butterfly", "bubble", "fish", "heart", "note", "ring", "paper", "snow", "wisp", "foam", "rain", "zap", "star", "gull"]);
    const FOOT = new Set(["fire", "shell", "puddle", "ink", "star", "flower", "snow", "gold", "note", "cat"]);
    for (const id of ALL) {
      const k = keyOf(id);
      switch (slotOf(id)) {
        case "color":
          // 금빛 테두리 = 시트 바깥 테, 유령 = 몸 투명도 (다시 칠하지 않는다)
          expect(ckColorPainted(k) || ckColorDrawn(k), id).toBe(true);
          break;
        case "size":
          // 커짐 = 바베큐 배율, 대두 = 변형 시트, 나머지 = 그림 배율
          if (k === "big") expect(ckGrowOf(k), id).toBeGreaterThan(1);
          else if (k === "bighead") expect(ckSheetKey(null, k, null), id).toBe("bighead");
          else expect(ckSizeOf(k), id).not.toEqual({ sx: 1, sy: 1 });
          break;
        case "aura":
          expect(AURA.has(k), id).toBe(true);
          break;
        case "foot":
          expect(FOOT.has(k), id).toBe(true);
          break;
        case "head":
          expect(CK_HEAD_ART[id], id).toBeDefined();
          break;
        case "name":
        case "walk":
        case "fun":
          // 이름 글자·걸음걸이·재미는 cookFxFun.test가 본다
          continue;
        default:
          throw new Error(id);
      }
    }
  });

  it("둘레·발자국·머리 위 그림은 프레임 칸 안 (테가 칸 밖으로 잘리지 않는다)", () => {
    for (const id of CK_ART_IDS) {
      const a = CK_ART[id];
      for (let f = 0; f < a.frames; f++) {
        // 테 두르기 전 그림이 칸 가장자리에 닿으면 테가 잘린다
        const content = (a.draw as { content?: (g: Grid, f: number) => void }).content;
        if (content) {
          const t = new Grid(a.w, a.h);
          content(t, f);
          for (let x = 0; x < a.w; x++) for (const y of [0, a.h - 1]) expect(t.filled(x, y), `${id}#${f} (${x},${y})`).toBe(false);
          for (let y = 0; y < a.h; y++) for (const x of [0, a.w - 1]) expect(t.filled(x, y), `${id}#${f} (${x},${y})`).toBe(false);
        }
        // 더 큰 칸에 그려도 칸 밖에 칠한 것이 없다
        const big = new Grid(a.w + 6, a.h + 6);
        a.draw(big, f);
        for (let y = 0; y < big.h; y++) for (let x = 0; x < big.w; x++) if (x >= a.w || y >= a.h) expect(big.filled(x, y), `${id}#${f} 칸 밖 (${x},${y})`).toBe(false);
        expect(ckArtFrame(id, f).px.some((v) => (v & 255) > 0), `${id}#${f} 빈 그림`).toBe(true);
      }
    }
  });
});

describe("몸 색 — 천만 다시 칠한다 (잘림 없음 · 염색한 몸도 명암)", () => {
  const COLORS = { base: "#9fb8d8", black: avatarColorSpec("#2a2630", { body: "#1a1820", head: "#2a2630" }), white: avatarColorSpec("#f4f2ee", { body: "#ffffff" }), red: avatarColorSpec("#d83a3a", { body: "#a01e2a" }) };
  // 다시 칠하는 것만 (금빛 테두리·유령은 칠하지 않는다 — 아래 따로)
  const KEYS = ALL.filter((id) => slotOf(id) === "color").map(keyOf).filter(ckColorPainted);
  const LOOKS: string[][] = [[], ["hat_crown"], ["hat_halo"]];

  it("모든 몸 × 색 × 모자 × 4방향 × 28열: 알파(모양)가 원본과 같다 → 20×28 칸·여백 그대로", () => {
    for (const body of BODIES)
      for (const look of LOOKS)
        for (const [cn, spec] of Object.entries(COLORS)) {
          if (look.length && cn !== "base") continue;
          const base = buildAvatarSheetGrid(spec, look, body);
          const mask = clothMask(spec, look, body);
          expect(mask.some((m) => m === 1), `${body} 천 없음`).toBe(true);
          for (const key of KEYS) {
            const g = new Grid(base.w, base.h);
            g.px.set(base.px);
            recolorSheet(g, mask, body, key);
            for (let i = 0; i < g.px.length; i++) if ((g.px[i] & 255) !== (base.px[i] & 255)) throw new Error(`${body}/${cn}/${look}/${key} 모양이 바뀜 @${i}`);
          }
        }
  }, 120_000);

  it("검정·흰색·빨강으로 염색한 몸도 천 명암이 3단 이상 남는다 (서 있기·앉기, 앞·옆)", () => {
    const lum = (v: number) => Math.round(((0.299 * (v >>> 24) + 0.587 * ((v >>> 16) & 255) + 0.114 * ((v >>> 8) & 255)) / 255) * 20);
    for (const body of BODIES)
      for (const [cn, spec] of Object.entries(COLORS)) {
        const mask = clothMask(spec, [], body);
        for (const key of KEYS) {
          if (key === "soot") continue; // 그을음은 얼굴만 — 원래 명암 그대로
          const g = cookColorSheet(spec, [], body, key);
          for (const [row, col] of [[0, 0], [2, 0], [0, AV_ANIM.sitGround.col]] as const) {
            const tones = new Set<number>();
            for (let y = 0; y < AV_H; y++)
              for (let x = 0; x < AV_W; x++) {
                const i = (row * AV_H + y) * g.w + col * AV_W + x;
                if (mask[i] && (g.px[i] & 255) > 100) tones.add(lum(g.px[i]));
              }
            expect(tones.size, `${body}/${cn}/${key} r${row}c${col}`).toBeGreaterThanOrEqual(3);
          }
        }
      }
  }, 120_000);

  it("그을음은 얼굴 둘레 천만 어둡게 (몸 아래쪽은 그대로)", () => {
    const spec = "#9fb8d8";
    const base = buildAvatarSheetGrid(spec, [], "hood");
    const g = cookColorSheet(spec, [], "hood", "soot");
    let changed = 0;
    for (let y = 0; y < AV_H; y++)
      for (let x = 0; x < AV_W; x++) {
        const i = y * g.w + x;
        if (g.px[i] !== base.px[i]) {
          changed++;
          expect(y, "발 근처는 그대로").toBeLessThan(22);
        }
      }
    expect(changed).toBeGreaterThan(5);
  });
});

describe("대두·금빛 테두리·요리사 모자 — 넓힌 칸 안에서 잘리지 않는다", () => {
  const SPECS = ["#9fb8d8", avatarColorSpec("#2a2630", { body: "#1a1820", head: "#2a2630" })];
  const LOOKS: string[][] = [[], ["hat_crown"], ["hat_halo"], ["hat_wizard"]];
  const KEYS = ["bighead", "goldEdge", "goldEdge+bighead", "rainbow+bighead+chef", "cold+chef"];
  /** 4방향 이웃으로 이어진 덩어리 수 (알파 100 이상, min픽셀 이상만 — 고양이 탈 수염·수영 팔 끝 같은 한두 픽셀 조각은 뺀다) */
  const parts = (px: Uint32Array, w: number, ox: number, oy: number, cw: number, ch: number, min = 4): number => {
    const seen = new Uint8Array(cw * ch);
    let n = 0;
    const stack: number[] = [];
    for (let i = 0; i < cw * ch; i++) {
      if (seen[i] || (px[(oy + Math.floor(i / cw)) * w + ox + (i % cw)] & 255) < 100) continue;
      let size = 0;
      stack.push(i);
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        size++;
        const x = j % cw;
        const y = Math.floor(j / cw);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue;
          const k = Y * cw + X;
          if (seen[k] || (px[(oy + Y) * w + ox + X] & 255) < 100) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
      if (size >= min) n++;
    }
    return n;
  };

  it("모든 몸 × 색 × 모자 × 4방향 × 28열: 칸 둘레 1px은 비고, 발바닥 줄은 칸 맨 아래, 머리는 몸에 붙어 있다", () => {
    for (const body of BODIES)
      for (const [si, spec] of SPECS.entries())
        for (const look of LOOKS) {
          if (si && look.length) continue;
          const orig = buildAvatarSheetGrid(spec, look, body);
          for (const key of KEYS) {
            const g = cookColorSheet(spec, look, body, key);
            const pad = ckSheetPad(key);
            const cw = AV_W + pad.x * 2;
            const ch = AV_H + pad.top;
            expect(g.w, key).toBe(cw * AV_COLS);
            expect(g.h, key).toBe(ch * 4);
            if (!pad.x) continue;
            const chef = key.includes("chef");
            const big = key.includes("bighead");
            for (let row = 0; row < 4; row++)
              for (let col = 0; col < AV_COLS; col++) {
                const ox = col * cw;
                const oy = row * ch;
                const at = (x: number, y: number) => g.px[(oy + y) * g.w + ox + x];
                const tag = `${body}/${spec.slice(0, 7)}/${look}/${key} r${row}c${col}`;
                for (let x = 0; x < cw; x++) if ((at(x, 0) & 255) > 0) throw new Error(`${tag} 위 둘레 (${x},0)`);
                for (let y = 0; y < ch; y++) for (const x of [0, cw - 1]) if ((at(x, y) & 255) > 0) throw new Error(`${tag} 옆 둘레 (${x},${y})`);
                if (chef) continue;
                // 발바닥 쪽(원래 칸 아래 4줄)은 원래 그림 그대로 (테는 빈 곳에만 두른다)
                for (let y = AV_H - 4; y < AV_H; y++)
                  for (let x = 0; x < AV_W; x++) {
                    const o = orig.px[(row * AV_H + y) * orig.w + col * AV_W + x];
                    if ((o & 255) > 0 && at(x + pad.x, y + pad.top) !== o && !key.startsWith("rainbow") && !key.startsWith("cold")) throw new Error(`${tag} 발 쪽이 바뀜 (${x},${y})`);
                  }
                if (key === "bighead") {
                  // 덩어리가 늘지 않는다 = 키운 머리가 몸에서 떨어지지 않았다
                  const before = parts(orig.px, orig.w, col * AV_W, row * AV_H, AV_W, AV_H);
                  const after = parts(g.px, g.w, ox, oy, cw, ch, 9); // 키운 뒤라 작은 조각(2~3px 팔 끝)은 4px을 넘는다
                  if (after > before) throw new Error(`${tag} 머리가 떨어짐 ${before}→${after}`);
                } else if (!big) {
                  // 금빛 테두리만: 원래 칠한 픽셀은 그대로 (모양 안 바뀜), 바깥에만 더한다
                  for (let y = 0; y < AV_H; y++)
                    for (let x = 0; x < AV_W; x++) {
                      const o = orig.px[(row * AV_H + y) * orig.w + col * AV_W + x];
                      if ((o & 255) > 0 && at(x + pad.x, y + pad.top) !== o) throw new Error(`${tag} 원래 그림이 바뀜 (${x},${y})`);
                    }
                }
              }
          }
        }
  }, 240_000);

  it("대두는 머리가 실제로 커진다 (서 있는 앞모습의 목 위 너비·높이)", () => {
    for (const body of BODIES) {
      const spec = "#9fb8d8";
      const base = avatarArtTop(body, []);
      expect(ckSheetArtTop(spec, [], body, "bighead", base), body).toBeGreaterThanOrEqual(base + 3);
    }
  });

  it("검정·흰색으로 염색해도 금빛 테가 보인다 (테 픽셀이 생긴다)", () => {
    for (const body of BODIES) {
      const g = cookColorSheet(avatarColorSpec("#2a2630", { body: "#1a1820" }), [], body, "goldEdge");
      let gold = 0;
      for (let y = 0; y < 40; y++) for (let x = 0; x < 32; x++) if (g.px[y * g.w + x] >>> 8 === 0xffd84a || g.px[y * g.w + x] >>> 8 === 0xc8861a) gold++;
      expect(gold, body).toBeGreaterThan(20);
    }
  });
});

describe("머리 위 아이콘 — 몸·모자와 1px 이상 떨어진다 (모든 몸 × 4방향 × 자세)", () => {
  // AvatarView.sync와 같은 셈 (배율 1): 이름표 자리 = 발 − (그림 꼭대기 + 2) + 앉은 낮춤(땅 3·의자 1) (물 잠김은 몸도 같이 내려간다),
  // 아이콘 아래 = 이름표 자리 − (땅에 앉았으면 낮춘 3을 되돌림). 의자는 그림을 3px 올려 그리고 이름표 자리도 같이 올라간다 (headY 기준)
  const SIT = { sitGround: 3, sitChair: 1 } as const;
  const stateOfCol = (col: number): keyof typeof AV_ANIM | "act" => {
    for (const [st, a] of Object.entries(AV_ANIM)) if (col >= a.col && col < a.col + a.frames && !["boat", "seesaw", "trampoline", "carousel", "lie", "read", "bath", "ferris", "balloon", "bumper"].includes(st)) return st as keyof typeof AV_ANIM;
    return "act";
  };
  const LOOKS: string[][] = [[], ["hat_crown"], ["hat_halo"], ["hat_witch"], ["hat_beanie"]];

  // 12/3 대두·요리사 모자는 변형 시트의 머리가 높아진다 → AvatarView가 ckSheetArtTop만큼 이름표(아이콘·비구름 자리)를 올린다
  const SHEETS = [null, "bighead", "chef", "bighead+chef", "goldEdge+bighead"] as const;
  it("가장 큰 아이콘 높이까지 겹치지 않는다 (대두·요리사 모자·금빛 테두리 변형 시트 포함)", () => {
    const bad = new Set<string>();
    for (const sheet of SHEETS)
      for (const body of BODIES)
      for (const look of LOOKS) {
        const spec = "#9fb8d8";
        const g = sheet ? cookColorSheet(spec, look, body, sheet) : buildAvatarSheetGrid(spec, look, body);
        const base = avatarArtTop(body, look);
        const artTop = sheet ? ckSheetArtTop(spec, look, body, sheet, base) : base;
        const pad = ckSheetPad(sheet);
        const cw = AV_W + pad.x * 2;
        const ch = AV_H + pad.top;
        for (let row = 0; row < 4; row++)
          for (let col = 0; col < AV_COLS; col++) {
            const st = stateOfCol(col);
            // 잠수·해먹·매달리기는 아이콘을 숨긴다 (AvatarView ckHeadOn)
            // 손 흔들기·환호(act)는 두 팔이 머리 위로 올라가 그 1.2초 동안 아이콘을 숨긴다 (AvatarView gestureUntil)
            if (st === "dive" || st === "hammock" || st === "hang" || st === "swing" || st === "act") continue;
            let top = ch;
            for (let y = 0; y < ch && top === ch; y++) for (let x = 0; x < cw; x++) if ((g.px[(row * ch + y) * g.w + col * cw + x] & 255) >= 128) top = y;
            if (top === ch) continue;
            const sitLift = st === "sitGround" || st === "sitChair" ? SIT[st] : 0;
            const drop = st === "sitGround" ? sitLift : 0;
            // 발바닥(원점 y=27) 기준 위로 (음수 = 위)
            const iconBottom = -(artTop + 2) + sitLift - drop;
            const artTopRel = top - (ch - 1);
            // 아이콘은 [iconBottom − h, iconBottom − 1]에 그린다 → 몸 꼭대기와 사이 1px 이상
            if (artTopRel - (iconBottom - 1) < 2) bad.add(`${sheet}/${body}/${look}/${st}:${artTopRel - (iconBottom - 1)}`);
          }
      }
    expect([...bad]).toEqual([]);
  }, 120_000);

  it("아이콘 그림 높이는 13px 이하 (이름표가 너무 높이 뜨지 않게) · 비구름은 9px 이하", () => {
    for (const id of Object.keys(CK_HEAD_ART)) expect(CK_ART[headIconOf(id)!].h, id).toBeLessThanOrEqual(13);
    expect(CK_RAIN_LIFT).toBeLessThanOrEqual(9);
  });

  it("요리사 모자는 머리 칸 꾸미기만 바꿔 쓴다", () => {
    expect(withChefHat(["hat_crown", "hat_halo"])).toEqual(["hat_chef"]);
    expect(withChefHat([])).toEqual(["hat_chef"]);
  });
});

describe("둘레·발자국 움직임", () => {
  const input = (o: Partial<CkInput> = {}): CkInput => ({ now: 1000, x: 100, feet: 200, ground: 200, top: 182, depth: 200, dir: DIR.down, moving: false, hidden: false, reduced: false, night: false, k: 1, ...o });
  const AURAS = ALL.filter((id) => slotOf(id) === "aura").map(keyOf);

  it("둘레 효과는 몸 둘레 상자 안에, 숨긴 자세·화면 밖이면 그리지 않는다", () => {
    for (const a of AURAS) {
      const sim = new CookFxSim();
      sim.set(a, null, null);
      let n = 0;
      for (let t = 0; t < 6000; t += 97) {
        const out: CkCmd[] = [];
        sim.step(input({ now: t }), out);
        for (const c of out) {
          n++;
          expect(Math.abs(c.x - 100), a).toBeLessThanOrEqual(26);
          expect(c.y, a).toBeGreaterThanOrEqual(182 - 22);
          expect(c.y, a).toBeLessThanOrEqual(206);
          expect(Number.isFinite(c.alpha) && c.alpha >= 0 && c.alpha <= 1.0001, a).toBe(true);
          if (c.art !== "glow") expect(c.frame, a).toBeLessThan(CK_ART[c.art].frames);
        }
        const hidden: CkCmd[] = [];
        sim.step(input({ now: t, hidden: true }), hidden);
        sim.step(input({ now: t, offscreen: true }), hidden);
        expect(hidden, a).toEqual([]);
      }
      expect(n, a).toBeGreaterThan(0);
    }
  });

  it("12/10 갈매기 맴돌기: 머리 위를 돌며 앞뒤로 지나가고 날갯짓 세 장을 다 쓴다 (움직임 줄이기도 상자 안)", () => {
    for (const reduced of [false, true]) {
      const sim = new CookFxSim();
      sim.set("gull", null, null);
      const frames = new Set<number>();
      const depths = new Set<boolean>();
      const flips = new Set<boolean>();
      for (let t = 0; t < 30000; t += 53) {
        const out: CkCmd[] = [];
        sim.step(input({ now: t, reduced }), out);
        const c = out.find((x) => x.art === "ckGull")!;
        expect(c).toBeDefined();
        expect(Math.abs(c.x - 100)).toBeLessThanOrEqual(26);
        expect(c.y).toBeLessThan(182);
        expect(c.y).toBeGreaterThanOrEqual(182 - 22);
        frames.add(c.frame);
        depths.add(c.depth > 200);
        flips.add(c.flip);
      }
      expect([...frames].sort()).toEqual([0, 1, 2]);
      expect(depths.size).toBe(2);
      expect(flips.size).toBe(2);
    }
  });

  it("발자국은 바닥 층, 지나온 자리에 — 빛나는 불꽃 발자국이 몸과 겹치면 몸 뒤로", () => {
    for (const f of ["fire", "shell", "puddle", "ink", "star", "flower", "snow", "gold", "note", "cat"]) {
      const sim = new CookFxSim();
      sim.set(null, f, null);
      let out: CkCmd[] = [];
      for (let i = 0; i < 30; i++) {
        out = [];
        sim.step(input({ now: 1000 + i * 33, ground: 200 + i * 2, feet: 200 + i * 2, top: 182 + i * 2, depth: 200 + i * 2, moving: true, night: true }), out);
      }
      const prints = out.filter((c) => c.art !== "glow");
      expect(prints.length, f).toBeGreaterThan(0);
      for (const c of prints) {
        expect(c.y, f).toBeLessThan(200 + 29 * 2 - 1);
        if (f !== "fire" && f !== "star" && f !== "gold") expect(c.layer, f).toBe("ground");
        else if (c.layer === "body") expect(c.depth).toBeLessThan(200 + 29 * 2);
      }
    }
  });

  it("몸 색 덧그림(추위 입김·야광·금빛 반짝)도 몸 둘레 상자 안, 야광은 밤에만", () => {
    for (const key of ["cold", "glow", "goldEdge"]) {
      const sim = new CookFxSim();
      sim.set(null, null, key);
      let n = 0;
      for (let t = 0; t < 6000; t += 97)
        for (const night of [false, true]) {
          const out: CkCmd[] = [];
          sim.step(input({ now: t, night }), out);
          if (key === "glow" && !night) expect(out, key).toEqual([]);
          for (const c of out) {
            n++;
            expect(Math.abs(c.x - 100), key).toBeLessThanOrEqual(26);
            expect(c.y, key).toBeGreaterThanOrEqual(182 - 22);
            expect(c.y, key).toBeLessThanOrEqual(206);
            if (c.art !== "glow") expect(c.frame, key).toBeLessThan(CK_ART[c.art].frames);
          }
        }
      expect(n, key).toBeGreaterThan(0);
    }
  });

  it("비구름은 머리 위 자리를 받았을 때만 (이름표를 올려 둔 동안), 아래쪽은 머리 꼭대기 2px 위", () => {
    const sim = new CookFxSim();
    sim.set("rain", null, null);
    const off: CkCmd[] = [];
    sim.step(input({ cap: false }), off);
    expect(off).toEqual([]);
    const on: CkCmd[] = [];
    sim.step(input({ cap: true }), on);
    const cloud = on.find((c) => c.art === "ckCloud")!;
    expect(cloud.y).toBe(182 - 2);
    expect(cloud.oy).toBe(1);
  });

  it("둘레·발자국 그림 개수는 정해져 있다 (폰 — 버프마다 명령 수 상한)", () => {
    for (const a of [...AURAS, "rain"]) {
      const sim = new CookFxSim();
      sim.set(a, "gold", "glow");
      let max = 0;
      for (let i = 0; i < 400; i++) {
        const out: CkCmd[] = [];
        sim.step(input({ now: i * 33, x: 100 + i * 2, ground: 200, moving: true, night: true }), out);
        max = Math.max(max, out.length);
      }
      expect(max, a).toBeLessThanOrEqual(48);
    }
  });

  it("걸음걸이: 멈추면 그대로(둥실만 떠 있다), 움직임 줄이기면 작게", () => {
    for (const w of ["skate", "waddle", "bouncy", "sneak"]) expect(walkPose(w, 500, false, false, 0, false)).toEqual({ dx: 0, dy: 0, angle: 0, sx: 1, sy: 1 });
    expect(walkPose("float", 500, false, false, 0, false).dy).toBeGreaterThan(0);
    const full = Math.max(...[0, 70, 140, 210].map((t) => Math.abs(walkPose("waddle", t, true, false, 0, false).angle)));
    const calm = Math.max(...[0, 70, 140, 210].map((t) => Math.abs(walkPose("waddle", t, true, false, 0, true).angle)));
    expect(calm).toBeLessThan(full);
  });

  it("몸 크기는 발바닥 기준 배율 — 작아지거나 납작해도 너무 작지 않다", () => {
    for (const k of ["chubby", "flat"]) {
      const s = ckSizeOf(k);
      expect(s.sy).toBeLessThan(1);
      expect(s.sy * AV_H).toBeGreaterThanOrEqual(16);
      expect(s.sx * AV_W).toBeLessThanOrEqual(AV_W * 1.25);
    }
  });
});

describe("버프 목록 → 칸", () => {
  it("내 요리 버프에서 꾸미기만 칸별로, 끝난 것은 빠진다", async () => {
    const { cookFxOfBuffs, slotsOf } = await import("./cookFxSim");
    const now = 1_000_000;
    const ck = cookFxOfBuffs(
      [
        { id: "fn.auto", until: now + 9_000 },
        { id: "aura.firefly", until: now + 5_000 },
        { id: "head.zzz", until: now - 1 },
        { id: "color.rainbow", until: now + 60_000 },
      ],
      now,
    );
    expect(ck.map((b) => b.i)).toEqual(["aura.firefly", "color.rainbow"]);
    expect(slotsOf(ck, now)).toMatchObject({ aura: "firefly", color: "rainbow", head: null });
    expect(slotsOf(ck, now + 6_000)).toMatchObject({ aura: null, color: "rainbow" });
  });
});
