import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TITLE_IDS } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { AUTO_CATCH_CHANCE, AUTO_FISH_EVERY_MS } from "./forage/auto";
import { GATHER_NODES, isShellSpecies, speciesOf } from "./forage/catalog";
import { gatherCount, NODE_DENSITY, NODE_WINDOW_MS } from "./forage/rules";
import { drawPlate, plateBox, plateKey, PLATE_PHASES, plateRoleColor, plateShapeRows, plateTints, pyRound, textClearRect, type PlateGrade } from "./titlePlate";
import {
  earnedTitleIds,
  GROUP_FRAME,
  perkShort,
  progressText,
  titleDef,
  titleDexMark,
  titleFrame,
  titleRare,
  TITLE_FRAMES,
  TITLE_GROUPS,
  TITLE_SUBS,
  titleSub,
  TITLES,
  TITLE_PERK_GROUP,
  type TitleDef,
} from "./titles";
import { isLegacyTitle } from "./titleLook";

// 12/5 칭호 개편 v2 (시안 ~/Desktop/목요일작업/칭호시안/v2): 판 모양·등급 색이 시안 그림 스크립트와 픽셀까지 같은지, 갈래·세부 종류·희귀 휘장, 등급 올림, 새 칭호

const GRADES: readonly PlateGrade[] = ["bronze", "silver", "gold", "legend", "mythic"];

describe("칭호 판 그리기 (lib/titlePlate) — 시안 스크립트 titlesv2.py와 같은 픽셀", () => {
  it("19가지 테 × 글자 폭 3가지 × 책갈피 있고 없고: 시안 그대로 그리기(legacy — 몸통 반 높이 7)의 판 모양·둘레·등급별 테 색이 시안과 같다 (시안에서 뽑은 해시)", () => {
    const fixture = JSON.parse(readFileSync(join(__dirname, "titlePlate.fixture.json"), "utf8")) as Record<string, string>;
    expect(Object.keys(fixture)).toHaveLength(TITLE_FRAMES.length * 3 * 2);
    for (const [k, want] of Object.entries(fixture)) {
      const [frame, ink, dex] = k.split("|");
      const { rows, box } = plateShapeRows(frame as (typeof TITLE_FRAMES)[number], Number(ink), dex === "1", true);
      const cols = GRADES.map((g) => rows.map(([x, y, ch]) => plateRoleColor(ch, x, y, g, 700, [box.x0, box.x1], false)));
      const got = createHash("sha1")
        .update(JSON.stringify([rows, [box.x0, box.y0, box.x1, box.y1], cols]))
        .digest("hex")
        .slice(0, 16);
      expect(got, k).toBe(want);
    }
  });

  it("파이썬 반올림 (0.5는 짝수 쪽)", () => {
    expect([0.5, 1.5, 2.5, -1.5, 2.4, 2.6].map(pyRound)).toEqual([0, 2, 2, -2, 2, 3]);
  });

  it("판 그림: 외곽선이 둘레를 감싸고, 금은 멈춘 반짝, 희귀 휘장은 판 위로 5px, 같은 칭호·등급·폭이면 같은 텍스처 이름", () => {
    const p = drawPlate({ frame: "hunt", grade: "gold", ink: 60, still: true });
    const b = p.canvas.bytes();
    expect(b.length).toBe(p.canvas.w * p.canvas.h * 4);
    // 판 가운데(글자 자리)는 반투명 판 (FA 230)
    const mid = (p.canvas.oy * p.canvas.w + p.canvas.ox) * 4;
    expect(b[mid + 3]).toBe(230);
    const r = drawPlate({ frame: "hunt", grade: "gold", ink: 60, still: true, rare: "rare" });
    expect(r.top).toBe(r.box.y0 - 5);
    expect(plateBox("hunt", 60, false, "only").top).toBe(plateBox("hunt", 60, false, null).y0 - 5);
    expect(plateKey({ frame: "fish", grade: "legend", ink: 61 }, 3)).toBe(plateKey({ frame: "fish", grade: "legend", ink: 61, dex: false, rare: null }, 3));
    expect(plateKey({ frame: "fish", grade: "legend", ink: 61 }, 3)).not.toBe(plateKey({ frame: "fish", grade: "legend", ink: 62 }, 3));
    // 움직이는 판은 전설·신화만 (몇 장 번갈아)
    expect(PLATE_PHASES).toEqual({ bronze: 1, silver: 1, gold: 1, legend: 14, mythic: 12 });
  });

  it("12/5 글자 둘레 빈 줄: 19갈래 × 글자 폭 여럿 × 책갈피 — 글자 잉크(±6줄)와 테·안쪽 장식 사이에 위아래·양옆 1px 넘게 판 바탕만", () => {
    for (const f of TITLE_FRAMES)
      for (const ink of [20, 33, 48, 61, 77, 90, 131])
        for (const dex of [false, true]) {
          const { rows } = plateShapeRows(f, ink, dex);
          const m = new Map(rows.map(([x, y, ch]) => [`${x},${y}`, ch]));
          const r = textClearRect(ink);
          for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) expect(m.get(`${x},${y}`), `${f} ${ink} ${dex} ${x},${y}`).toBe("F");
        }
  });

  it("판 높이: 갈래마다 판 아래 끝이 달라도 이름표 쪽(아래)으로 20px 넘게 내려가지 않고, 위로는 지붕·김·별자리까지", () => {
    for (const f of TITLE_FRAMES) {
      const b = plateBox(f, 60, false, null);
      expect(b.y1, f).toBeGreaterThanOrEqual(9);
      expect(b.y1, f).toBeLessThanOrEqual(20);
      expect(b.y0, f).toBeLessThanOrEqual(-8);
    }
    // 책갈피는 판 아래로 늘어진다
    expect(plateBox("herb", 60, true, null).y1).toBeGreaterThan(plateBox("herb", 60, false, null).y1);
  });

  it("글자 색: 동·은·금은 한 색(위·아래), 전설은 빛줄기가 지나가고, 신화는 무지개가 흐른다", () => {
    expect(plateTints("gold", 3, 0, false)).toEqual(Array(3).fill([0xfff0b0, 0xfff0b0, 0xf0b232, 0xf0b232]));
    const a = plateTints("legend", 6, 600, false);
    const b = plateTints("legend", 6, 1400, false);
    expect(a).not.toEqual(b);
    expect(plateTints("legend", 6, 600, true)).toEqual(plateTints("legend", 6, 1400, true));
    const m = plateTints("mythic", 4, 0, false);
    expect(new Set(m.map((t) => t[0])).size).toBeGreaterThan(1);
  });
});

describe("갈래 = 판 테두리 모양 (lib/titles titleFrame)", () => {
  const frameOf = (id: string) => titleFrame(titleDef(id)!);
  it("칭호마다 테 하나, 19가지 모양을 모두 쓴다", () => {
    const used = new Set(TITLES.filter((t) => !t.manager).map((t) => titleFrame(t)));
    expect([...used].sort()).toEqual([...TITLE_FRAMES].sort());
  });
  it("사냥 칼날 · 야근 빌딩 스카이라인 · 낚시 밧줄 · 채집 바구니 · 의뢰 우표 · 출석 달력 · 이야기 서류 …", () => {
    expect(["t_lv10", "t_kill20k", "t_tlv100", "t_enh15", "t_firstStar100", "t_pioneer"].map(frameOf)).toEqual(Array(6).fill("hunt"));
    expect(["t_floor10", "t_floor200", "t_first100", "t_topFloor", "t_weekFloor"].map(frameOf)).toEqual(Array(5).fill("tower"));
    expect(["t_fishn50", "t_big250", "t_raftLegend", "t_gShell3", "t_farmReg", "t_farmNight", "t_farmLegend"].map(frameOf)).toEqual(Array(7).fill("fish"));
    expect(["t_gath100", "t_gath20k"].map(frameOf)).toEqual(["gath", "gath"]);
    expect(["t_gOre1", "t_gBug2", "t_gHerb3", "t_gDig1"].map(frameOf)).toEqual(["ore", "bug", "herb", "dig"]);
    expect(["t_quest50", "t_qking", "t_urgKing"].map(frameOf)).toEqual(["quest", "quest", "quest"]);
    expect(["t_att7", "t_stay300"].map(frameOf)).toEqual(["cal", "cal"]);
    expect(["t_story1", "t_ref10", "t_grad"].map(frameOf)).toEqual(["story", "town", "town"]);
    expect(["t_cook30", "t_look12k", "t_ssRunway", "t_chairDuo", "t_arenaW1", "t_house2500"].map(frameOf)).toEqual(["cook", "look", "look", "champ", "arena", "house"]);
  });
  it("도감: 그 종류 테 + 빨간 책갈피, 몬스터 도감은 책 표지 테 (책갈피 없음)", () => {
    expect(["t_fish100", "t_bug50", "t_herb100", "t_ore50", "t_dig100", "t_star100"].map(frameOf)).toEqual(["fish", "bug", "herb", "ore", "dig", "star"]);
    expect(frameOf("t_mob100")).toBe("book");
    expect(titleDexMark(titleDef("t_herb100")!)).toBe(true);
    expect(titleDexMark(titleDef("t_mob100")!)).toBe(false);
    expect(titleDexMark(titleDef("t_gHerb3")!)).toBe(false);
  });
  it("칭호 창: 갈래 줄 테 · 세부 종류 (모든 칭호가 그 갈래의 세부 종류 하나에 들어간다)", () => {
    expect(GROUP_FRAME).toMatchObject({ dex: "book", hunt: "hunt", fish: "fish", life: "cal", town: "town" });
    for (const t of TITLES.filter((x) => !x.manager)) {
      const subs = TITLE_SUBS[t.group];
      const sub = titleSub(t);
      if (!subs) expect(sub, t.id).toBeNull();
      else expect(subs.map((s) => s.key), t.id).toContain(sub);
    }
    expect(titleSub(titleDef("t_gShell2")!)).toBe("gath");
    expect(titleSub(titleDef("t_floor100")!)).toBe("tower");
    expect(titleSub(titleDef("t_att30")!)).toBe("attend");
    expect(TITLE_GROUPS.every((g) => GROUP_FRAME[g])).toBe(true);
  });
});

describe("희귀 휘장 (등급과 따로)", () => {
  it("서버에 한 사람 = 다이아(only), 주간 1위·반년 넘는 것·다시 못 얻는 기념 = 날개 별(rare)", () => {
    for (const t of TITLES.filter((x) => x.holder)) expect(titleRare(t), t.id).toBe("only");
    for (const id of ["t_champ_fish", "t_champ3", "t_chairDuo", "t_arenaW1", "t_tlv90", "t_att365", "t_star100", "t_fish100", "t_raftLegend", "t_farmLegend", "t_pioneer", "t_floor200", "t_kill500k", "t_big250"])
      expect(titleRare(titleDef(id)), id).toBe("rare");
  });
  it("포인트로 사는 칭호(셀렉트숍·계절 세트·꾸미기·집)와 켜 두기만 해도 쌓이는 칭호(접속·낚시·채집 누적)는 휘장이 없다", () => {
    const noRare = (t: TitleDef) => titleRare(t) === null;
    expect(TITLES.filter((t) => t.group === "look" || t.group === "house").every(noRare)).toBe(true);
    expect(["t_stay300", "t_fishn20k", "t_gath20k", "t_gOre3", "t_urgKing", "t_floor100", "t_mob100"].map((id) => titleRare(titleDef(id)))).toEqual(Array(7).fill(null));
  });
});

describe("등급 조정 (올리기만) · 새 칭호", () => {
  it("너무 어려운데 낮던 칭호를 올렸다", () => {
    const g = (id: string) => titleDef(id)?.grade;
    expect(["t_fish100", "t_bug100", "t_herb100", "t_ore100", "t_dig100"].map(g)).toEqual(Array(5).fill("legend"));
    expect(["t_tlv90", "t_champ3", "t_quest1k", "t_ref10"].map(g)).toEqual(Array(4).fill("legend"));
    expect(g("t_quest300")).toBe("gold");
    // 내리지 않았다 (쉬운데 높던 것은 그대로)
    expect(["t_floor100", "t_lv50", "t_kill20k", "t_look3000", "t_fishn3k", "t_house900", "t_mob100"].map(g)).toEqual(Array(7).fill("legend"));
    expect(g("t_cook3000")).toBe("mythic");
  });

  it("좌대의 전설: 영구 코디 넷(약 7년) 대신 좌대 300시간으로도 (영구 코디 넷도 그대로)", () => {
    const at = (m: Record<string, number>) => earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics: m }).includes("t_raftLegend");
    expect(at({ raftMin: 17_999 })).toBe(false);
    expect(at({ raftMin: 18_000 })).toBe(true);
    expect(at({ raftSet: 1 })).toBe(true);
    expect(titleDef("t_raftLegend")).toMatchObject({ grade: "legend", metric: "raftMin", need: 18_000 });
  });

  it("12/9 양식장 칭호 셋: 좌대와 같은 단계·조건 (단골 20장 은 · 밤지기 50시간 금 · 전설 300시간 또는 영구 넷) · 좌대 기록과 따로 센다", () => {
    const has = (m: Record<string, number>) => earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics: m });
    expect(titleDef("t_farmReg")).toMatchObject({ name: "양식장 단골", grade: "silver", metric: "farms", need: 20, group: "fish" });
    expect(titleDef("t_farmNight")).toMatchObject({ name: "가두리 밤지기", grade: "gold", metric: "farmMin", need: 3000, group: "fish" });
    expect(titleDef("t_farmLegend")).toMatchObject({ name: "양식장의 전설", grade: "legend", metric: "farmMin", need: 18_000, alt: { metric: "farmSet", need: 1 } });
    expect(has({ farms: 19 })).not.toContain("t_farmReg");
    expect(has({ farms: 20 })).toContain("t_farmReg");
    expect(has({ farmMin: 3000 })).toContain("t_farmNight");
    expect(has({ farmMin: 17_999 })).not.toContain("t_farmLegend");
    expect(has({ farmMin: 18_000 })).toContain("t_farmLegend");
    expect(has({ farmSet: 1 })).toContain("t_farmLegend");
    // 좌대 기록으로는 양식장 칭호가 안 열린다 (반대도)
    expect(has({ rafts: 99, raftMin: 99_999, raftSet: 1 }).filter((id) => id.startsWith("t_farm"))).toEqual([]);
    expect(has({ farms: 99, farmMin: 99_999, farmSet: 1 }).filter((id) => id.startsWith("t_raft"))).toEqual([]);
    expect(progressText(titleDef("t_farmNight")!, 125)).toBe("2시간 / 50시간");
    expect(progressText(titleDef("t_farmReg")!, 3)).toBe("3장 / 20장");
    expect(progressText(titleDef("t_farmLegend")!, 0)).toBe("0시간 / 300시간");
  });

  it("쉬운데 높던 꼭대기 위로 한 단계: 빌딩 200층 · 처치 50만 · 2.5m (전설 + 희귀), 꾸미기 12,000 · 집 2,500 · 낚시 2만 · 채집 2만 (전설)", () => {
    const rows: [string, string, number][] = [
      // 12/11 야근 빌딩 완화 곡선: 200 → 400층
      ["t_floor200", "floor", 400],
      ["t_kill500k", "kills", 500_000],
      ["t_big250", "big", 2500],
      ["t_look12k", "look", 12_000],
      ["t_house2500", "house", 2500],
      ["t_fishn20k", "fishn", 20_000],
      ["t_gath20k", "gath", 20_000],
    ];
    for (const [id, metric, need] of rows) expect(titleDef(id), id).toMatchObject({ grade: "legend", metric, need });
    // 집 2,500점 칭호 이름 (HOUSE_TITLES — id가 그대로 보이지 않게)
    expect(titleDef("t_house2500")?.name).toBe("동네 랜드마크 집주인");
    expect(TITLES.every((t) => t.name !== t.id)).toBe(true);
    expect(TITLES.map((t) => t.name).filter((n) => n.includes("유령") && TITLES.find((t) => t.name === n)!.id.match(/^t_(floor200|kill500k|big250|look12k|house2500|fishn20k|gath20k|g[A-Z])/))).toEqual([]);
    expect(TITLE_IDS.length).toBe(TITLES.length);
  });

  it("12/10 가장 큰 물고기 위로 두 단계: 5m 「바다의 주인」(전설) · 10m 「대표님을 낚은 자」(신화) — 둘 다 희귀 휘장, 낚시 갈래·밧줄 테", () => {
    const has = (big: number) => earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics: { big } }).filter((id) => id.startsWith("t_big"));
    expect(titleDef("t_big500")).toMatchObject({ name: "바다의 주인", grade: "legend", metric: "big", need: 5000, group: "fish" });
    expect(titleDef("t_big1000")).toMatchObject({ name: "대표님을 낚은 자", grade: "mythic", metric: "big", need: 10_000, group: "fish" });
    expect(has(9999)).not.toContain("t_big1000");
    expect(has(4999)).toEqual(["t_big50", "t_big100", "t_big150", "t_big250"]);
    expect(has(5000)).toEqual(["t_big50", "t_big100", "t_big150", "t_big250", "t_big500"]);
    expect(has(11_000)).toEqual(["t_big50", "t_big100", "t_big150", "t_big250", "t_big500", "t_big1000"]);
    for (const id of ["t_big500", "t_big1000"]) {
      expect(titleRare(titleDef(id)), id).toBe("rare");
      expect(titleFrame(titleDef(id)!), id).toBe("fish");
      expect(TITLE_PERK_GROUP[id as "t_big500"], id).toBe("fish");
      expect(isLegacyTitle(id), id).toBe(false);
    }
    expect(progressText(titleDef("t_big1000")!, 5120)).toBe("512.0cm / 1000cm");
  });

  it("채집 종류별 누적 동·은·금 (광석·곤충·약초·발굴·갯벌) — 갈래 능력은 희귀 채집", () => {
    const kinds = [
      ["gOre", [100, 400, 1500]],
      ["gBug", [100, 600, 2500]],
      ["gHerb", [100, 500, 2000]],
      ["gDig", [100, 350, 1200]],
      ["gShell", [50, 200, 700]],
    ] as const;
    for (const [m, needs] of kinds) {
      const list = TITLES.filter((t) => t.metric === m);
      expect(list.map((t) => [t.grade, t.need])).toEqual([
        ["bronze", needs[0]],
        ["silver", needs[1]],
        ["gold", needs[2]],
      ]);
      expect(perkShort(list[2])).toContain("희귀 채집 확률");
    }
    const got = earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics: { gOre: 400, gShell: 49 } });
    expect(got.filter((id) => id.startsWith("t_g") && id !== "t_grad")).toEqual(["t_gOre1", "t_gOre2"]);
  });

  it("채집 속도로 잰 금 칭호 기간: 그 채집을 하루 1시간쯤 하면 1~2달 (손 채집 지점·피는 확률·자동 채집 속도)", () => {
    // 한 시간에 손으로 캘 수 있는 최대 = 마을(가장 많은 맵) 지점 수 × 피는 확률 × 한 시간 창 수 × 한 번에 캐는 평균 수 — 걷는 시간·여러 맵은 빼고 절반쯤 캔다고 본다
    const perHour = (kind: string, map = "village") => {
      const nodes = GATHER_NODES.filter((n) => n.kind === kind && ((n as { map?: string }).map ?? "village") === map).length;
      const avg = 1 + (kind === "dig" ? 0 : 0.18 * (gatherCount("herb", 0) - 1));
      return nodes * NODE_DENSITY[kind as keyof typeof NODE_DENSITY] * (3_600_000 / NODE_WINDOW_MS) * avg;
    };
    const auto = (3_600_000 / AUTO_FISH_EVERY_MS) * AUTO_CATCH_CHANCE; // 자동 채집 일터 (약 42개/시간)
    // 하루 1시간: 손 채집 30분(최대의 절반) + 자동 채집 30분
    const day = (kind: string) => perHour(kind) * 0.5 * 0.5 + auto * 0.5;
    const days = (need: number, perDay: number) => need / perDay;
    // 곤충: 수풀 미니게임(30초) 한 판에 평균 2마리쯤, 자동 없음 · 갯벌: 물이 빠진 동안(3시간에 1시간)만 — 갯벌 구멍 손 채집 + 발굴 현장 자동의 갯벌 몫
    const perDay: Record<string, number> = {
      gOre: day("ore"),
      gHerb: day("herb"),
      gDig: day("dig"),
      gBug: perHour("bug") * 0.5 * 2,
      gShell: perHour("clam", "sea") * 0.5 * (1 / 3) + auto * 0.5 * (1 / 3) * 0.5,
    };
    for (const [m, v] of Object.entries(perDay)) {
      const [b0, s1, g2] = TITLES.filter((t) => t.metric === m).map((t) => days(t.need!, v));
      expect(b0, m).toBeLessThanOrEqual(4);
      expect(s1, m).toBeGreaterThanOrEqual(7);
      expect(s1, m).toBeLessThanOrEqual(16);
      expect(g2, m).toBeGreaterThanOrEqual(30);
      expect(g2, m).toBeLessThanOrEqual(60);
    }
  });

  it("갯벌 것 = 발굴품 칸 중 갯벌에서만 나오는 10종 (발굴 누적에서는 빠진다)", () => {
    expect(speciesOf("dig").filter(isShellSpecies)).toHaveLength(10);
    expect(speciesOf("ore").some(isShellSpecies)).toBe(false);
  });

  it("곤충 도감 절반 칭호 문구: 「절반」 대신 종 수만 (24종)", () => {
    expect(titleDef("t_bug50")?.how).toBe("곤충 도감에 24종을 등록하면");
    expect(titleDef("t_fish50")?.how).toBe("물고기 도감을 절반(42종) 등록하면"); // 12/9 양식장 3종으로 83종 → 42
  });
});
