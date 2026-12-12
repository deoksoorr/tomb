import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AVATAR_BODIES,
  isDyeableCosmetic,
  isShopListed,
  itemById,
  lookWithPetFallback,
  seasonSetsOfLook,
  SELECT_SETS,
  SELECT_VIP_TITLES,
  SELECT_WAVE2_IDS,
  selectPrice,
} from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarColorSpec, avatarFrameGrid, setAvatarEdgeGuard } from "./avatar";
import { earnedTitleIds, TITLE_STYLE, titleDef, titlePerk, VIP_NAMEPLATE_TITLE } from "@/lib/titles";
import { COSMETIC_FX, CosmeticFxSim, fxIconGrid, type FxCmd, type FxInput } from "./cosmeticFx";
import { GEAR_DYE_REGIONS } from "./gearDye";
import type { Grid } from "./pixel";
import { SEASON_SHEET_IDS, seasonGearIcon } from "./seasonSetGear";
import { CLIP, SELECT_DYE, SELECT_ITEMS } from "./selectGear";
import { LOUNGE_LABEL_UP } from "./selectFx";
import { selectPetIconGrid } from "./selectPets";
import { DIR } from "@tomb/protocol";

// 11/29 비밀 수레 「밤의 셀렉트숍」 2차 (세트 ② 호텔 라운지 · ④ 요트 클럽 · 진주 목걸이 페르시안) — 시안 셀렉트숍시안/2차/검사스크립트/check.mts를 옮겼다.
// 잘림 검사는 avatarCore 칸 둘레 지킴(guardItemEdge)을 끈 채로 한다: 그 지킴 없이도 그림이 칸 안에 들어와야 한다 (운영자 11/29).
// 모든 몸(AVATAR_BODIES 17) × 앞·왼·오른·뒤 × 시트 28열을 그려
//  ① 붓이 칸 밖·가장자리라 버린 칠이 하나라도 있으면 실패 ② 2차 코디 때문에 바뀐 불투명 픽셀이 칸 가장자리 1px에 닿으면 실패.
// 조합은 「그 조합에서 2차 코디만 뺀 같은 프레임」과 비교한다. 뺀 것: 수면 띠 · 손 칸을 들면 몸이 바뀌는 외형(아이스 아메리카노 기준) ·
// 머리 칸을 쓰면 몸이 바뀌는 외형(우산 유령이 앉을 때 바닥 한 칸 — 워싱 볼캡 기준) · 원래 꾸미기가 이미 칸 끝까지 칠한 칸의 색만 바뀐 것 · 반투명 그림자

const COLOR = "#9fb8d8";
const WATER = 0xcfe8f4;
const VIEWS = [
  ["down", "down", false],
  ["left", "side", true],
  ["right", "side", false],
  ["up", "up", false],
] as const;
// 12/12 하이엔드 외형 6종(BOUTIQUE_BODIES)까지 모든 몸 (운영자 규칙: 코디는 모든 몸 × 방향 × 프레임 잘림 0)
const BODIES = AVATAR_BODIES.map((b) => b.id);
const W2 = new Set(SELECT_WAVE2_IDS);
const SHEET2 = Object.keys(SELECT_ITEMS).filter((id) => W2.has(id));
const L2 = ["ns_fedora", "ns_vsuit", "ns_silk", "ns_flute"];
const Y4 = ["ns_ycap", "ns_blazer", "ns_knit", "ns_scope"];

type Hit = { body: string; dir: string; col: number; drops: number; edge: number };

function clipHits(look: readonly string[]): { hits: Hit[]; frames: number } {
  const baseLook = look.filter((id) => !W2.has(id));
  const hand = look.some((id) => W2.has(id) && itemById(id)?.slot === "hand");
  const head = look.some((id) => W2.has(id) && itemById(id)?.slot === "head");
  const hits: Hit[] = [];
  let frames = 0;
  const fl = (g: Grid | null, flip: boolean) => (g && flip ? g.mirrored() : g);
  for (const body of BODIES)
    for (const [dir, view, flip] of VIEWS)
      for (let col = 0; col < AV_COLS; col++) {
        frames++;
        const b = fl(avatarFrameGrid(body, view, col, COLOR, baseLook), flip)!;
        CLIP.drops.length = 0;
        const a = fl(avatarFrameGrid(body, view, col, COLOR, look), flip)!;
        const drops = CLIP.drops.length;
        const ref = hand ? fl(avatarFrameGrid(body, view, col, COLOR, [...baseLook, "hand_coffee"]), flip) : null;
        const href = head ? fl(avatarFrameGrid(body, view, col, COLOR, [...baseLook.filter((id) => itemById(id)?.slot !== "head"), "kc_cap"]), flip) : null;
        let wl = -1;
        for (let y = 0; y < AV_H && wl < 0; y++)
          for (let x = 0; x < AV_W; x++)
            if (a.get(x, y) & 255 && a.get(x, y) >>> 8 === WATER) {
              wl = y;
              break;
            }
        let edge = 0;
        for (let y = 0; y < AV_H; y++)
          for (let x = 0; x < AV_W; x++) {
            const v = a.get(x, y);
            if ((v & 255) < 128 || v === b.get(x, y)) continue;
            if (v >>> 8 === WATER || (wl >= 0 && (y === wl || y === wl + 1))) continue;
            if (Math.min(x, AV_W - 1 - x, y, AV_H - 1 - y) >= 1) continue;
            if (ref && ref.get(x, y) === v) continue;
            if (href && href.get(x, y) === v) continue;
            if (baseLook.length && b.get(x, y) & 255) continue;
            edge++;
          }
        if (drops || edge) hits.push({ body, dir, col, drops, edge });
      }
  return { hits, frames };
}

describe("11/29 셀렉트숍 2차 코디 (호텔 라운지 · 요트 클럽 · 페르시안)", () => {
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));

  it("열한 점 카탈로그: 셀렉트숍 한정(상점·선물 밖) · 영구 값 · 두 벌 다섯 점씩 · 모두 아이콘", () => {
    expect(SELECT_WAVE2_IDS).toHaveLength(11);
    for (const id of SELECT_WAVE2_IDS) {
      const it = itemById(id)!;
      expect(it.select, id).toBe(true);
      expect(isShopListed(it), id).toBe(false);
      expect(selectPrice(id), id).toBe(it.price * 4);
      const icon = seasonGearIcon(id) ?? fxIconGrid(id) ?? selectPetIconGrid(id);
      expect(icon, id).not.toBeNull();
      expect([...icon!.px].some((v) => v & 255), id).toBe(true);
    }
    // 영구 값 (운영자 11/28 표): 머리 15,000 · 옷 32,000 · 목 14,000 · 손 22,000 · 오라 25,000 · 페르시안 28,000
    expect(Object.fromEntries(SELECT_WAVE2_IDS.map((id) => [id, selectPrice(id)]))).toEqual({
      ns_fedora: 15000, ns_vsuit: 32000, ns_silk: 14000, ns_flute: 22000, ns_chand: 25000,
      ns_ycap: 15000, ns_blazer: 32000, ns_knit: 14000, ns_scope: 22000, ns_spray: 25000,
      ns_persian: 28000,
    });
    const sets = SELECT_SETS.filter((s) => s.items.every((id) => W2.has(id)));
    expect(sets.map((s) => [s.id, s.title])).toEqual([
      ["hotel-lounge", "t_ssLounge"],
      ["yacht-club", "t_ssYacht"],
    ]);
    expect(SHEET2.sort()).toEqual([...L2, ...Y4].sort());
    for (const id of SHEET2) expect(SEASON_SHEET_IDS, id).toContain(id);
    // 오라 둘은 시트 밖 연출, 페르시안은 네 방향 펫
    expect(COSMETIC_FX.ns_chand?.kind).toBe("aura");
    expect(COSMETIC_FX.ns_spray?.kind).toBe("aura");
    expect(COSMETIC_FX.ns_persian?.kind).toBe("pet");
    expect(lookWithPetFallback(["ns_persian"])).toEqual(["ns_persian", "pet_cat"]);
    // 한 벌을 다 입으면 세트로 잡힌다
    expect(seasonSetsOfLook([...L2, "ns_chand"]).map((s) => s.id)).toEqual(["hotel-lounge"]);
    expect(seasonSetsOfLook([...Y4, "ns_spray"]).map((s) => s.id)).toEqual(["yacht-club"]);
  });

  it("염색: 머리·목·옷 여섯 점은 천 4톤만 (gearDye와 같다) · 손·오라는 염색 없음 · 흰 바지·공단 깃·금은 그대로", () => {
    const ids = Object.keys(SELECT_DYE).filter((id) => W2.has(id));
    expect(ids.sort()).toEqual(["ns_blazer", "ns_fedora", "ns_knit", "ns_silk", "ns_vsuit", "ns_ycap"]);
    for (const id of ids) {
      expect(isDyeableCosmetic(id), id).toBe(true);
      expect(GEAR_DYE_REGIONS[id], id).toEqual(SELECT_DYE[id]);
      for (const c of [0xf6c83c, 0xfff2a8, 0xb88418, 0xffffff]) expect(SELECT_DYE[id].colors, id).not.toContain(c);
    }
    for (const id of ["ns_flute", "ns_scope", "ns_chand", "ns_spray", "ns_persian"]) expect(isDyeableCosmetic(id), id).toBe(false);
    const colors = (g: Grid) => new Set([...g.px].filter((v) => v & 255).map((v) => v >>> 8));
    for (const [id, keep] of [
      ["ns_blazer", 0xf0eee4], // 흰 바지
      ["ns_vsuit", 0x584a5a], // 공단 깃 (밝은 쪽)
      ["ns_fedora", 0xf6c83c], // 금 띠
      ["ns_silk", 0xfffaf4], // 진주 핀
    ] as const) {
      const plain = colors(avatarFrameGrid("tall", "down", 0, COLOR, [id]));
      const dyed = colors(avatarFrameGrid("tall", "down", 0, avatarColorSpec(COLOR, { items: { [id]: "#d83a3a" } }), [id]));
      expect(plain.has(SELECT_DYE[id].main), id).toBe(true);
      expect(dyed.has(SELECT_DYE[id].main), id).toBe(false);
      expect(plain.has(keep) && dyed.has(keep), `${id} ${keep.toString(16)}`).toBe(true);
    }
  });

  it("두 모자는 고양이·토끼 귀까지 덮는다 (1차와 같은 hidesEars)", () => {
    const has = (g: Grid, c: number) => [...g.px].some((v) => v & 255 && v >>> 8 === c);
    for (const [body, pink] of [["cat", 0xe6a3b0], ["bun", 0xeaa6b4]] as const) {
      expect(has(avatarFrameGrid(body, "down", 0, COLOR, []), pink), body).toBe(true);
      for (const id of ["ns_fedora", "ns_ycap"])
        for (const view of ["down", "side", "up"] as const)
          for (const col of [0, 2, 12, 13, 25]) expect(has(avatarFrameGrid(body, view, col, COLOR, [id]), pink), `${body} ${id} ${view} ${col}`).toBe(false);
    }
  });

  it("칭호: VIP 라운지(의뢰 도장 +22%) · 요트 클럽 회원(큰 물고기 +15%) · 셀렉트숍 VIP(가구 할인 12%) — 신화, 한 사람 칭호 아님 · 모양 · 금 도금 이름표", () => {
    for (const id of ["t_ssLounge", "t_ssYacht", "t_ssVip"]) {
      const t = titleDef(id)!;
      expect(t.grade, id).toBe("mythic");
      expect(t.holder, id).toBeUndefined();
      expect(t.transient, id).toBeUndefined();
      expect(titlePerk(id).speed, id).toBe(1.06);
    }
    expect(titlePerk("t_ssLounge").questStamp).toBe(0.22);
    expect(titlePerk("t_ssYacht").bigFish).toBe(0.15);
    expect(titlePerk("t_ssVip").houseDiscount).toBe(0.12);
    expect([TITLE_STYLE.t_ssLounge, TITLE_STYLE.t_ssYacht, TITLE_STYLE.t_ssVip]).toEqual(["lounge", "yacht", "vip"]);
    expect(VIP_NAMEPLATE_TITLE).toBe("t_ssVip");
    expect(SELECT_VIP_TITLES).toEqual(["t_ssRunway", "t_ssPowder", "t_ssLounge", "t_ssYacht"]);
    // 칭호 진행 수치: 한 벌 칭호는 지금 입은 것으로, VIP는 서버가 네 칭호를 모두 얻었는지로 (lib/titlesServer)
    const base = { dexTitleNames: [], champBoards: [], metrics: {} };
    expect(earnedTitleIds({ ...base, metrics: { ssLounge: 1, ssYacht: 1 } })).toEqual(expect.arrayContaining(["t_ssLounge", "t_ssYacht"]));
    expect(earnedTitleIds({ ...base, metrics: { ssLounge: 1, ssYacht: 1 } })).not.toContain("t_ssVip");
    expect(earnedTitleIds({ ...base, metrics: { ssVip: 1 } })).toContain("t_ssVip");
  });

  it("한 벌 연출: 라운지 = 머리 위 샹들리에 + 이름표를 올린다 · 요트 = 걸으면 물마루, 멈추면 바다 한 조각 (벤치·자동 낚시에도)", () => {
    const run = (look: string[], moving: boolean, seated: boolean, frames = 40) => {
      const sim = new CosmeticFxSim();
      sim.setLook(look);
      const arts = new Set<string>();
      for (let i = 0; i < frames; i++) {
        const out: FxCmd[] = [];
        const f: FxInput = {
          now: 1000 + i * 100,
          dt: 100,
          x: 200 + (moving ? i * 4 : 0),
          y: 300,
          headY: 300,
          dir: DIR.right,
          moving,
          hidden: false,
          artTop: 24,
          shoulder: 12,
          hand: { dx: 5, up: 9 },
          reduced: false,
          seated,
        };
        sim.step(f, out);
        for (const c of out) arts.add(c.art);
      }
      return { arts, sim };
    };
    const lounge = [...L2, "ns_chand"];
    const yacht = [...Y4, "ns_spray"];
    for (const seated of [false, true]) {
      const a = run(lounge, false, seated).arts;
      for (const k of ["nsChand", "nsPool", "nsMote", "nsPrism"]) expect(a.has(k), `라운지 ${seated} ${k}`).toBe(true);
      const b = run(yacht, false, seated).arts;
      for (const k of ["nsSea", "nsWave", "nsFoam"]) expect(b.has(k), `요트 ${seated} ${k}`).toBe(true);
    }
    expect(run(lounge, true, false).arts.has("nsChand")).toBe(true);
    expect(run(yacht, true, false).arts.has("nsCrest")).toBe(true);
    // 이름표: 라운지 한 벌일 때만 샹들리에 위로
    const { sim } = run(lounge, false, false, 1);
    expect(sim.labelTop(24, 12)).toBe(24 + LOUNGE_LABEL_UP);
    expect(run(L2, false, false, 1).sim.labelTop(24, 12)).toBe(0);
    expect(run(yacht, false, false, 1).sim.labelTop(24, 12)).toBe(0);
  });

  for (const id of SHEET2)
    it(`잘림 없음 (칸 둘레 지킴 끔): ${id} — 17몸 × 4방향 × 28열, 1px 여백`, () => {
      const { hits, frames } = clipHits([id]);
      expect(frames).toBe(BODIES.length * 4 * AV_COLS);
      expect(hits.slice(0, 8)).toEqual([]);
    }, 120_000);

  for (const [name, look] of [
    ["② 한 벌", L2],
    ["④ 한 벌", Y4],
    ["② + 캐리어", [...L2, "ns_carrier"]],
    ["② + 케이프", [...L2, "ns_velvet"]],
    ["④ + 캐리어", [...Y4, "ns_carrier"]],
    ["④ + 케이프", [...Y4, "ns_velvet"]],
    ["② + 털 달린 빨간 망토", [...L2, "xm_cape"]],
    ["④ + 털 달린 빨간 망토", [...Y4, "xm_cape"]],
    ["② 머리→산타 모자", ["hat_santa", ...L2.slice(1)]],
    ["④ 머리→산타 모자", ["hat_santa", ...Y4.slice(1)]],
    ["1차 섞기: 페도라 + 퍼 코트·체인·퀼팅 백", ["ns_fedora", "ns_fur", "ns_chain", "ns_quilt"]],
    ["1차 섞기: 요트 캡 + 스키 수트·넥워머·폴", ["ns_ycap", "ns_ski", "ns_warmer", "ns_pole"]],
    ["1차 섞기: 캣아이 + 와인 수트·실크·샴페인", ["ns_cateye", "ns_vsuit", "ns_silk", "ns_flute"]],
    ["1차 섞기: 고글 + 블레이저·니트 숄·망원경", ["ns_goggle", "ns_blazer", "ns_knit", "ns_scope"]],
    ["페도라 + 출근 배낭", ["ns_fedora", "back_backpack"]],
    ["요트 캡 + 무릎까지 롱패딩", ["ns_ycap", "sc_padding"]],
    ["실크 스카프 + 캐멀 롱코트", ["ns_silk", "kd_coat"]],
    ["망원경 + 황금 월척 망토", ["ns_scope", "jw_cape"]],
  ] as const)
    it(`잘림 없음 (칸 둘레 지킴 끔): ${name}`, () => {
      const { hits, frames } = clipHits(look);
      expect(frames).toBe(BODIES.length * 4 * AV_COLS);
      expect(hits.slice(0, 8)).toEqual([]);
    }, 120_000);
});
