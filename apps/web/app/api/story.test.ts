import { verifyJoinToken, ITEMS, isShopListed, itemById, TITLE_IDS } from "@tomb/protocol";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAIR_MIN_FLOOR } from "@/lib/chairman/rules";
import { TOWER_MIN_LEVEL } from "@/lib/rpg/tower";
import { setStaff } from "@/lib/staff";
import { getAccounts, getGifts } from "@/lib/store";
import { loadMe } from "@/lib/store/accounts";
import {
  applyStory,
  EMPTY_STORY,
  pendingStory,
  STORY_BEATS,
  STORY_CHAIR_FLOOR,
  STORY_CHS,
  STORY_DOC_NAME,
  STORY_DOCS,
  STORY_ORDER,
  STORY_PAGES,
  STORY_READ_MIN_MS,
  STORY_TOWER_LV,
  STORY2_REWARD_ID,
  storyBit,
  storyChain,
  storyGuide,
  storyMustWait,
  storyOrder,
  storySteps,
  storyTodo,
  type StoryNpc,
  type StoryRec,
  type StoryView,
} from "@/lib/story";
import { rollStoryDocs, storyTick, STORY2_GIFT_FROM } from "@/lib/storyServer";
import { titleDef } from "@/lib/titles";
import { forgetTitles, titleStatus } from "@/lib/titlesServer";
import type { JoinResponse, Me } from "@/lib/types";
import * as join from "./join/route";
import * as prologue from "./me/prologue/route";
import * as story from "./me/story/route";
import * as session from "./session/route";

// 12/3 이야기 2·3·4장 (lib/story): 새 계정만 장을 하고(바닷가·캠핑장 첫 입장·Lv.50에 시작), 캠핑장은 2장 뒤에 열린다.
// 옛 계정은 장면·잠금 없이 도감에서 끝까지 읽으면 그 장 보상을 한 번.

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"])
    vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
  vi.stubEnv("CAMP_ENABLED", "1");
});
beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no realtime"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await setStaff(null);
  forgetTitles();
});

const SECRET = "dev-join-secret-change-me";
let ipSeq = 0;
type V = { id: string; cookie: string; ip: string };

async function newAccount(fresh: boolean): Promise<V> {
  const ip = `10.79.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "x-forwarded-for": ip } }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const { visitorId } = (await res.json()) as { visitorId: string };
  await getAccounts().enter(visitorId, { name: `이야기${ipSeq}`, color: "#9fc5a8", body: "hood" }, Date.now());
  // 옛 계정 = 프롤로그 없이 첫 방문 안내를 끝낸 계정, 새 계정 = 프롤로그를 본 계정
  if (fresh) await getAccounts().setPrologueSeen(visitorId);
  else await getAccounts().setTutorialDone(visitorId);
  return { id: visitorId, cookie, ip };
}

async function post(v: V, body: unknown) {
  const res = await story.POST(
    new NextRequest("http://localhost/api/me/story", { method: "POST", headers: { cookie: v.cookie, "content-type": "application/json", "x-forwarded-for": v.ip }, body: JSON.stringify(body) }),
  );
  return { status: res.status, json: (await res.json()) as { me?: Me; error?: { code: string } } };
}

const meOf = (v: V) => loadMe(getAccounts(), v.id);
const necklaces = async (v: V) => (await getGifts().inbox(v.id, 0, Date.now())).filter((g) => g.from === STORY2_GIFT_FROM && g.items.some((i) => i.itemId === STORY2_REWARD_ID)).length;

async function joinCamp(v: V): Promise<boolean> {
  const res = await join.POST(
    new NextRequest("http://localhost/api/join", {
      method: "POST",
      headers: { cookie: v.cookie, "x-forwarded-for": v.ip, "content-type": "application/json", "user-agent": "Mozilla/5.0 Chrome/130.0.0.0" },
      body: JSON.stringify({ channel: 1, name: "검수", color: "#9fc5a8" }),
    }),
  );
  const r = (await res.json()) as JoinResponse;
  if (r.mode !== "channel") throw new Error("채널 입장이 아님");
  return (await verifyJoinToken(SECRET, r.token))?.camp === true;
}

const rec = (p: Partial<StoryRec>): StoryRec => ({ ...EMPTY_STORY, ...p });

describe("이야기 2·3·4장 진행 규칙 (순수)", () => {
  it("장 시작은 새 계정만, 장마다 따로 (순서 없음)", () => {
    expect(applyStory(false, EMPTY_STORY, "open", 2).changed).toBe(false);
    expect(applyStory(true, EMPTY_STORY, "open", 3).rec).toMatchObject({ s3o: 1, s2o: 0 });
    expect(applyStory(true, EMPTY_STORY, "open", 4).rec).toMatchObject({ s4o: 1 });
    // 시작 안 한 장은 세지 않는다
    expect(applyStory(true, EMPTY_STORY, "fish").changed).toBe(false);
    expect(applyStory(true, EMPTY_STORY, "docs", 2).changed).toBe(false);
  });

  it("12/9 2장: 바닷가 낚시 1마리로 바로 끝 (한 번만) · clams는 옛 진행(낚시 뒤 바지락 대기) 마무리만", () => {
    const open = rec({ s2o: 1 });
    expect(applyStory(true, open, "clams").changed).toBe(false);
    const done = applyStory(true, open, "fish");
    expect(done.done).toBe(2);
    expect(done.rec).toMatchObject({ s2f: 1, s2d: 1 });
    expect(applyStory(true, done.rec, "fish")).toMatchObject({ changed: false, done: 0 });
    // 옛 진행: 낚시는 했고 바지락을 기다리던 계정 → clams(또는 다음 낚시) 한 번으로 끝
    const legacy = rec({ s2o: 1, s2f: 1 });
    expect(applyStory(true, legacy, "clams")).toMatchObject({ done: 2, rec: { s2d: 1 } });
    expect(applyStory(true, legacy, "fish")).toMatchObject({ done: 2, rec: { s2d: 1 } });
  });

  it("3장: 요리·바베큐·별자리는 아무 순서, 도시락은 셋 다 한 뒤에만", () => {
    let r = rec({ s3o: 1 });
    expect(applyStory(true, r, "lunch").done).toBe(0);
    for (const op of ["star", "bbq", "cook"] as const) r = applyStory(true, r, op).rec;
    expect(applyStory(true, r, "lunch").done).toBe(3);
  });

  it("4장: 퇴근 도장은 4장 중에만, 5개까지만 · 독대는 5개 뒤에만", () => {
    let r = rec({ s4o: 1 });
    expect(applyStory(true, r, "boss").done).toBe(0);
    for (let i = 0; i < 4; i++) r = applyStory(true, r, "docs", 2).rec;
    expect(r.s4n).toBe(STORY_DOCS);
    expect(applyStory(true, r, "docs", 1).changed).toBe(false);
    const d = applyStory(true, r, "boss");
    expect(d.done).toBe(4);
    expect(applyStory(true, d.rec, "docs", 1).changed).toBe(false);
  });

  it("12/3 4장 모으는 것 이름은 「퇴근 도장」 (일일 미션 보상 「결재 서류」와 헷갈리지 않게 — 대사·할 일에 「결재서」가 없다)", () => {
    expect(STORY_DOC_NAME).toBe("퇴근 도장");
    const text = JSON.stringify(STORY_PAGES);
    expect(text).not.toMatch(/결재서|결재 서류/);
    expect(text).toContain(`퇴근 도장 ${STORY_DOCS}개`);
    expect(text).toContain("퇴근 도장? 5개나?");
  });

  it("퇴근 도장 굴림: 0층 판은 0개, 판당 0~2개, 낮은 확률", () => {
    expect(rollStoryDocs(0, () => 0)).toBe(0);
    expect(rollStoryDocs(3, () => 0)).toBe(1);
    expect(rollStoryDocs(6, () => 0)).toBe(2);
    expect(rollStoryDocs(6, () => 0.99)).toBe(0);
  });

  it("12/9 장면: 시작 안 한 장은 없고, 2장은 할매 만남(말 걸었을 때만) → 낚으면 고기·끝 장면이 한 번에 (바지락 없음)", () => {
    const sea = (talked: StoryNpc[] = []) => ({ map: "sea", talked: new Set<StoryNpc>(talked) });
    expect(pendingStory({ p: EMPTY_STORY, seen: [0, 0, 0], claimed: 0 }, sea())).toEqual([]);
    const opened: StoryView = { p: rec({ s2o: 1 }), seen: [0, 0, 0], claimed: 0 };
    expect(pendingStory(opened, sea()).map((x) => x.beat)).toEqual(["start"]);
    expect(pendingStory({ ...opened, seen: [1, 0, 0] }, sea(["clamgran"])).map((x) => x.beat)).toEqual(["meet"]);
    // 낚는 순간 장이 끝난다: 고기 → 끝 장면을 한 연출로 (말 안 걸고 낚았으면 만남은 건너뛴다)
    const fished: StoryView = { p: rec({ s2o: 1, s2f: 1, s2d: 1 }), seen: [1 | 2, 0, 0], claimed: 0 };
    expect(pendingStory(fished, sea()).map((x) => x.beat)).toEqual(["fish", "end"]);
    expect(storyChain(fished, 2, "fish", sea())).toEqual(["fish", "end"]);
    expect(pendingStory({ ...fished, seen: [1, 0, 0] }, sea()).map((x) => x.beat)).toEqual(["fish", "end"]);
    // 이야기 순서·다시 읽기에 바지락(dig)이 없다
    expect(storyOrder(2)).toEqual(["start", "meet", "fish", "end"]);
    expect(JSON.stringify(STORY_PAGES[2])).not.toMatch(/바지락|한 시간 뒤|이따 와/);
  });

  it("12/9 할 일: 2장 ① 할매 말 걸기(어디서) → ② 바닷가 낚시 0/1, 3장 셋(어디서) → 순이 할머니, 4장 도장 n/5 → 독대", () => {
    const v2: StoryView = { p: rec({ s2o: 1 }), seen: [1, 0, 0], claimed: 0 };
    expect(storySteps(v2, 2)?.steps.map((x) => x.done)).toEqual([false, false]);
    expect(storyTodo(v2, 2)[0]).toMatch(/^조개 할매에게 말 걸기 — 달물결 포구 /);
    const met: StoryView = { ...v2, seen: [1 | 2, 0, 0] };
    expect(storyTodo(met, 2, "sea")[0]).toMatch(/^바닷가에서 물고기 1마리 낚기 \(0\/1\)/);
    const v3: StoryView = { p: rec({ s3o: 1, s3b: 1 }), seen: [0, 1, 0], claimed: 0 };
    expect(storyTodo(v3, 3).map((x) => x.split(" — ")[0])).toEqual(["모닥불에서 요리 1번", "별자리 하나 잇기"]);
    expect(storyTodo({ ...v3, p: rec({ s3o: 1, s3c: 1, s3b: 1, s3s: 1 }) }, 3)[0]).toMatch(/^순이 할머니에게 말 걸기/);
    expect(storySteps(v3, 3)?.steps.every((x) => !!x.where)).toBe(true);
    const v4: StoryView = { p: rec({ s4o: 1, s4n: 2 }), seen: [0, 0, 1], claimed: 0 };
    expect(storyTodo(v4, 4)[0]).toMatch(/^퇴근 도장 5개 모으기 \(2\/5\) — 야근 빌딩/);
    expect(storyTodo({ ...v4, p: rec({ s4o: 1, s4n: 5 }) }, 4)[0]).toMatch(/^회장님 독대 한 판/);
    expect(storyTodo({ ...v4, p: rec({ s4o: 1, s4d: 1 }) }, 4)).toEqual([]);
  });

  it("12/9 맵 안내: 2장 동안 할매는 제자리·「!」, 화살표는 만나기 전엔 할매·그 뒤엔 낚시 자리 · 3장은 남은 할 일 장소 → 다 하면 순이 할머니", () => {
    const places = { fish: [{ x: 1, y: 1 }], fire: [{ x: 2, y: 2 }], grill: [{ x: 3, y: 3 }], scope: [{ x: 4, y: 4 }] };
    const v2: StoryView = { p: rec({ s2o: 1 }), seen: [1, 0, 0], claimed: 0 };
    expect(storyGuide(v2, "sea", places)).toMatchObject({ stay: ["clamgran"], bang: ["clamgran"], npc: "clamgran", places: [] });
    expect(storyGuide({ ...v2, seen: [3, 0, 0] }, "sea", places)).toMatchObject({ npc: null, places: [{ x: 1, y: 1, label: "낚시" }] });
    expect(storyGuide(v2, "village", places)).toBeNull();
    expect(storyGuide({ ...v2, p: rec({ s2o: 1, s2f: 1, s2d: 1 }) }, "sea", places)).toBeNull();
    const v3: StoryView = { p: rec({ s3o: 1, s3c: 1 }), seen: [0, 1, 0], claimed: 0 };
    expect(storyGuide(v3, "camp", places)?.places.map((x) => x.label)).toEqual(["바베큐 그릴", "망원경"]);
    expect(storyGuide({ ...v3, p: rec({ s3o: 1, s3c: 1, s3b: 1, s3s: 1 }) }, "camp", places)).toMatchObject({ npc: "suni", bang: ["suni"] });
    // 3장 시작 장면을 보기 전엔 안내 없음
    expect(storyGuide({ ...v3, seen: [0, 0, 0] }, "camp", places)).toBeNull();
  });

  it("12/3 4장 「도장 다섯 개」: 새 계정이 퇴근 도장 5개를 처음 채우면 한 번 (4개까진 없음 · 본 뒤·장 끝낸 뒤·옛 계정은 없음)", () => {
    const env = { map: "village", talked: new Set<never>() };
    const v = (p: Partial<StoryRec>, s4 = 0): StoryView => ({ p: rec({ s4o: 1, ...p }), seen: [0, 0, s4], claimed: 0 });
    const seenSD = storyBit(4, "start") | storyBit(4, "doc");
    const beats = (x: StoryView) => pendingStory(x, env).map((y) => y.beat);
    expect(beats(v({ s4n: STORY_DOCS - 1 }, seenSD))).toEqual([]);
    expect(beats(v({ s4n: STORY_DOCS }, seenSD))).toEqual(["ready"]);
    // 도장 장면을 못 보고 다 모았으면 넋 → 도장 다섯 개 순서
    expect(beats(v({ s4n: STORY_DOCS }, storyBit(4, "start")))).toEqual(["doc", "ready"]);
    expect(beats(v({ s4n: STORY_DOCS }, seenSD | storyBit(4, "ready")))).toEqual([]);
    // 독대까지 끝냈으면 건너뛰고 회장님 장면만
    expect(beats(v({ s4n: STORY_DOCS, s4d: 1 }, seenSD))).toEqual(["done"]);
    // 옛 계정: 4장이 안 열리니(진행 훅 무시) 장면도 없다
    let old = EMPTY_STORY;
    for (const op of [["open", 4], ["docs", STORY_DOCS]] as const) old = applyStory(false, old, op[0], op[1]).rec;
    expect(pendingStory({ p: old, seen: [0, 0, 0], claimed: 0 }, env)).toEqual([]);
    // 비트는 뒤에 붙여서 옛 장면 비트가 그대로 · 읽는 순서는 독대 앞
    expect([storyBit(4, "start"), storyBit(4, "doc"), storyBit(4, "done"), storyBit(4, "ready")]).toEqual([1, 2, 4, 8]);
    expect(STORY_ORDER[4]).toEqual(["start", "doc", "ready", "done"]);
    expect([...STORY_ORDER[4]].sort()).toEqual([...STORY_BEATS[4]].sort());
    expect(STORY_PAGES[4].ready.map((p) => p.who)).toEqual(["manager", "manager", "manager"]);
    expect(JSON.stringify(STORY_PAGES[4].ready)).toContain(`${STORY_CHAIR_FLOOR}층`);
  });

  it("12/3 장면은 다른 창·캠핑장 말 상자·눈싸움 경기 중·준비 확인 중엔 기다린다", () => {
    const none = { dialogOpen: false, campTalk: false, fighter: false, arenaCheck: false };
    expect(storyMustWait(none)).toBe(false);
    for (const k of Object.keys(none) as (keyof typeof none)[]) expect(storyMustWait({ ...none, [k]: true }), k).toBe(true);
  });

  it("쪽마다 두 줄까지, 줄마다 한글 17자 너비 안 · 숫자는 실제 입장 조건과 같다", () => {
    const em = (l: string) => [...l].reduce((w, c) => w + (/[가-힣]/.test(c) ? 1 : 0.55), 0);
    for (const ch of STORY_CHS)
      for (const b of STORY_BEATS[ch])
        for (const p of (STORY_PAGES[ch] as Record<string, readonly { lines: readonly string[] }[]>)[b]) {
          expect(p.lines.length).toBeLessThanOrEqual(2);
          for (const l of p.lines) expect(em(l), l).toBeLessThanOrEqual(17);
        }
    expect(STORY_TOWER_LV).toBe(TOWER_MIN_LEVEL);
    expect(STORY_CHAIR_FLOOR).toBe(CHAIR_MIN_FLOOR);
  });

  it("보상 목걸이는 목 칸 · 상점에 없고 못 판다 · 칭호 id는 protocol에", () => {
    const it0 = itemById(STORY2_REWARD_ID)!;
    expect(it0).toMatchObject({ slot: "neck", story: true, name: "조개껍데기 목걸이" });
    expect(isShopListed(it0)).toBe(false);
    expect(ITEMS.filter((i) => i.story).map((i) => i.id)).toEqual([STORY2_REWARD_ID]);
    expect(TITLE_IDS).toEqual(expect.arrayContaining(["t_story1", "t_story3", "t_story4"]));
    expect(titleDef("t_story3")?.name).toBe("연차 소진 완료");
    expect(titleDef("t_story4")?.name).toBe("사직서 수리 완료");
  });
});

describe("새 계정: 장 시작 · 캠핑장 잠금 · 보상 한 번", () => {
  it("12/9 2장: 바닷가 입장으로 시작 → 낚시 1마리로 바로 목걸이 한 번 · 그 전엔 캠핑장 허락이 없다", async () => {
    const v = await newAccount(true);
    expect(await joinCamp(v)).toBe(false);
    // 캠핑장 시작은 잠금과 별개로 서버가 받아 주지만(입장 토큰이 막는다), 2장부터
    expect((await post(v, { open: 2 })).json.me?.story?.p.s2o).toBe(1);
    // 낚시 전 마무리(clams)는 거절
    expect((await post(v, { do: "clams" })).status).toBe(409);
    expect(await storyTick(v.id, "fish")).toBe(2);
    expect((await meOf(v)).story?.p).toMatchObject({ s2f: 1, s2d: 1 });
    expect(await necklaces(v)).toBe(1);
    // 또 낚아도·마무리를 보내도 선물은 그대로 하나
    expect(await storyTick(v.id, "fish")).toBe(0);
    expect((await post(v, { do: "clams" })).status).toBe(409);
    expect(await necklaces(v)).toBe(1);
    expect(await joinCamp(v)).toBe(true);
  });

  it("막 가입해 프롤로그·안내 전인 계정도 잠금 (입장 토큰을 프롤로그보다 먼저 받는다)", async () => {
    const ip = `10.79.200.${++ipSeq % 250}`;
    const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "x-forwarded-for": ip } }));
    const v = { id: ((await res.json()) as { visitorId: string }).visitorId, cookie: res.headers.get("set-cookie")!.split(";")[0], ip };
    await getAccounts().enter(v.id, { name: `갓가입${ipSeq}`, color: "#9fc5a8", body: "hood" }, Date.now());
    expect(await joinCamp(v)).toBe(false);
  });

  it("운영자는 잠금 없이 캠핑장 허락", async () => {
    const v = await newAccount(true);
    await setStaff(v.id);
    expect(await joinCamp(v)).toBe(true);
  });

  it("3장 도시락 → 칭호 「연차 소진 완료」, 4장 퇴근 도장 5개 + 독대 → 「사직서 수리 완료」 (한 번만)", async () => {
    const v = await newAccount(true);
    await post(v, { open: 3 });
    expect((await post(v, { do: "lunch" })).status).toBe(409);
    for (const op of ["cook", "bbq", "star"] as const) await storyTick(v.id, op);
    expect((await post(v, { do: "lunch" })).status).toBe(200);
    expect((await titleStatus(v.id)).earned).toContain("t_story3");
    expect((await post(v, { do: "lunch" })).status).toBe(409);
    await storyTick(v.id, "open", 4);
    await storyTick(v.id, "boss");
    expect((await meOf(v)).story?.p.s4d).toBe(0);
    const env = { map: "village", talked: new Set<never>() };
    for (let i = 0; i < STORY_DOCS - 1; i++) await storyTick(v.id, "docs", 1);
    expect(pendingStory((await meOf(v)).story!, env).map((x) => x.beat)).not.toContain("ready");
    for (let i = 0; i < 3; i++) await storyTick(v.id, "docs", 1);
    expect((await meOf(v)).story?.p.s4n).toBe(STORY_DOCS);
    // 도장 다섯 개 장면: 한 번 보면(서버 표시) 다시 안 뜬다
    expect(pendingStory((await meOf(v)).story!, env).map((x) => x.beat)).toContain("ready");
    expect((await post(v, { ch: 4, beat: "ready" })).status).toBe(200);
    expect(pendingStory((await meOf(v)).story!, env).map((x) => x.beat)).not.toContain("ready");
    expect(await storyTick(v.id, "boss")).toBe(4);
    expect(await storyTick(v.id, "boss")).toBe(0);
    forgetTitles();
    expect((await titleStatus(v.id)).earned).toContain("t_story4");
  });
});

describe("옛 계정 (프롤로그 없음): 장면·잠금 없음, 도감에서 읽고 받기 한 번", () => {
  it("장이 시작되지 않고 캠핑장도 열려 있다 · 진행 훅도 무시", async () => {
    const v = await newAccount(false);
    expect(await joinCamp(v)).toBe(true);
    await post(v, { open: 2 });
    await storyTick(v.id, "open", 4);
    await storyTick(v.id, "fish");
    const me = await meOf(v);
    expect(me.story?.p).toEqual(EMPTY_STORY);
    expect(pendingStory(me.story!, { map: "sea", talked: new Set() })).toEqual([]);
  });

  it("1장 칭호는 자동으로 안 주고(첫 걸음을 끝냈어도), 읽기 시작 뒤 끝까지 읽으면 한 번", async () => {
    const v = await newAccount(false);
    const t0 = Date.now();
    // 첫 걸음 큰 선물을 받은 옛 계정이어도 칭호는 읽어야
    const accounts = getAccounts();
    const { FIRST_ALL, FIRST_STEPS } = await import("@/lib/retain");
    const { gameDay } = await import("@/lib/gameDay");
    for (const s of FIRST_STEPS) await accounts.markFirstStep(v.id, s.bit);
    await accounts.claimFirstSteps(v.id, gameDay(t0), FIRST_ALL, { itemId: "hat_cat", count: 1 }, t0);
    expect((await titleStatus(v.id)).earned).not.toContain("t_story1");
    // 읽기 시작 없이 받기 → 거절
    expect((await post(v, { claim: 1 })).status).toBe(409);
    expect((await post(v, { read: 1 })).status).toBe(200);
    // 너무 빨리 → 거절
    expect((await post(v, { claim: 1 })).status).toBe(409);
    vi.spyOn(Date, "now").mockReturnValue(t0 + STORY_READ_MIN_MS + 2_000);
    const ok = await post(v, { claim: 1 });
    expect(ok.status).toBe(200);
    expect(ok.json.me?.story?.claimed).toBe(2);
    forgetTitles();
    expect((await titleStatus(v.id)).earned).toContain("t_story1");
    // 두 번째는 거절
    await post(v, { read: 1 });
    vi.spyOn(Date, "now").mockReturnValue(t0 + 2 * STORY_READ_MIN_MS + 9_000);
    expect((await post(v, { claim: 1 })).status).toBe(409);
  });

  it("2장 읽고 받기 = 목걸이 한 번, 3·4장 = 칭호", async () => {
    const v = await newAccount(false);
    const t0 = Date.now();
    for (const ch of [2, 3, 4]) await post(v, { read: ch });
    vi.spyOn(Date, "now").mockReturnValue(t0 + STORY_READ_MIN_MS + 1_000);
    for (const ch of [2, 3, 4]) expect((await post(v, { claim: ch })).status).toBe(200);
    expect((await post(v, { claim: 2 })).status).toBe(409);
    expect(await necklaces(v)).toBe(1);
    forgetTitles();
    const earned = (await titleStatus(v.id)).earned;
    expect(earned).toEqual(expect.arrayContaining(["t_story3", "t_story4"]));
  });

  it("12/3 보안: 옛 계정이 프롤로그 끝 요청을 보내도 새 계정으로 바뀌지 않는다 (목걸이 두 번·캠핑장 잠금 없음)", async () => {
    const postPrologue = async (v: V) =>
      (await prologue.POST(new NextRequest("http://localhost/api/me/prologue", { method: "POST", headers: { cookie: v.cookie, "x-forwarded-for": v.ip } }))).status;
    const old = await newAccount(false);
    const t0 = Date.now();
    await post(old, { read: 2 });
    vi.spyOn(Date, "now").mockReturnValue(t0 + STORY_READ_MIN_MS + 1_000);
    expect((await post(old, { claim: 2 })).status).toBe(200);
    expect(await postPrologue(old)).toBe(200);
    expect((await meOf(old)).prologueSeen).toBeFalsy();
    await post(old, { open: 2 });
    await storyTick(old.id, "fish");
    expect((await post(old, { do: "clams" })).status).toBe(409);
    expect(await necklaces(old)).toBe(1);
    expect(await joinCamp(old)).toBe(true);
    // 안내 전 새 계정은 그대로 새 계정이 된다
    const ip = `10.79.200.${++ipSeq % 250}`;
    const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "x-forwarded-for": ip } }));
    const fresh: V = { id: ((await res.json()) as { visitorId: string }).visitorId, cookie: res.headers.get("set-cookie")!.split(";")[0], ip };
    await getAccounts().enter(fresh.id, { name: `프롤로그${ipSeq}`, color: "#9fc5a8", body: "hood" }, Date.now());
    expect(await postPrologue(fresh)).toBe(200);
    expect((await meOf(fresh)).prologueSeen).toBe(true);
  });

  it("새 계정은 읽고 받기가 없다 (직접 해야)", async () => {
    const v = await newAccount(true);
    const t0 = Date.now();
    await post(v, { read: 3 });
    vi.spyOn(Date, "now").mockReturnValue(t0 + STORY_READ_MIN_MS + 1_000);
    expect((await post(v, { claim: 3 })).status).toBe(409);
  });
});
