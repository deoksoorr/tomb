import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { gameDay } from "@/lib/gameDay";
import { FIRST_ALL, FIRST_STEPS } from "@/lib/retain";
import { getAccounts } from "@/lib/store";
import { loadMe } from "@/lib/store/accounts";
import { pendingBeats, STORY1_BIT, STORY1_PAGES, type Story1State } from "@/lib/story1";
import { titleDef } from "@/lib/titles";
import { titleStatus } from "@/lib/titlesServer";
import type { Me } from "@/lib/types";
import * as retain from "./me/retain/route";
import * as story from "./me/story/route";
import * as session from "./session/route";

// 12/2 이야기 1장 「신규 입주 교육」: 장면 한 번만(계정 기록) · 1장 완료 칭호(첫 걸음 큰 선물 — 옛 계정도 자동)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"])
    vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => {
  vi.restoreAllMocks();
});

const T0 = Date.UTC(2026, 11, 2, 11, 0);
const DAY0 = gameDay(T0);
let ipSeq = 1;

async function newAccount(): Promise<{ id: string; cookie: string }> {
  vi.spyOn(Date, "now").mockReturnValue(T0);
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "x-forwarded-for": `10.78.0.${ipSeq++ % 250}` } }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const { visitorId } = (await res.json()) as { visitorId: string };
  await getAccounts().enter(visitorId, { name: null, color: "#9fc5a8", body: "hood" }, T0);
  return { id: visitorId, cookie };
}

async function call(mod: { POST: (req: NextRequest) => Promise<Response> }, path: string, cookie: string, body: unknown) {
  vi.spyOn(Date, "now").mockReturnValue(T0);
  const res = await mod.POST(
    new NextRequest(`http://localhost${path}`, { method: "POST", headers: { cookie, "content-type": "application/json", "x-forwarded-for": "10.78.1.1" }, body: JSON.stringify(body) }),
  );
  return { status: res.status, json: (await res.json()) as { me?: Me; error?: { code: string } } };
}

const base: Story1State = { fresh: true, tutorialDone: true, seen: 0, done: false, mask: 0, nearGrave: false };

describe("이야기 1장 장면 고르기 (순수)", () => {
  it("새 계정만, 안내를 끝낸 뒤부터, 안 본 것만 이야기 순서대로", () => {
    expect(pendingBeats({ ...base, fresh: false })).toEqual([]);
    expect(pendingBeats({ ...base, tutorialDone: false })).toEqual([]);
    expect(pendingBeats(base)).toEqual(["start"]);
    expect(pendingBeats({ ...base, seen: STORY1_BIT.start })).toEqual([]);
    expect(pendingBeats({ ...base, seen: STORY1_BIT.start, nearGrave: true })).toEqual(["grave"]);
    // 낚시(128)·앉기(8) + 7칸 → 앉기 · 낚시 · 절반
    expect(pendingBeats({ ...base, seen: STORY1_BIT.start, mask: 1 | 2 | 4 | 8 | 16 | 32 | 128 })).toEqual(["sit", "fish", "half"]);
  });

  it("1장을 끝내면 중간 장면은 건너뛰고 끝 장면만 (끝 장면에 칭호 쪽이 있다)", () => {
    expect(pendingBeats({ ...base, seen: STORY1_BIT.start, done: true, mask: FIRST_ALL, nearGrave: true })).toEqual(["done"]);
    expect(pendingBeats({ ...base, seen: STORY1_BIT.start | STORY1_BIT.done, done: true })).toEqual([]);
    expect(STORY1_PAGES.done.some((p) => p.title)).toBe(true);
    // 쪽마다 두 줄까지, 줄마다 한글 17자 너비 안 (폰 390px에서 줄이 안 꺾이게 — 빈칸·문장부호·숫자는 반 글자쯤)
    const em = (l: string) => [...l].reduce((w, c) => w + (/[가-힣]/.test(c) ? 1 : 0.55), 0);
    for (const pages of Object.values(STORY1_PAGES))
      for (const p of pages) {
        expect(p.lines.length).toBeLessThanOrEqual(2);
        for (const l of p.lines) expect(em(l), l).toBeLessThanOrEqual(17);
      }
  });
});

describe("이야기 1장 계정 기록 · 칭호", () => {
  it("장면은 계정에 한 번 표시되고, 두 번 보내도 같다. 모르는 장면은 400", async () => {
    const { id, cookie } = await newAccount();
    expect((await loadMe(getAccounts(), id, T0)).story1).toEqual({ seen: 0, done: false });
    const a = await call(story, "/api/me/story", cookie, { beat: "grave" });
    expect(a.status).toBe(200);
    expect(a.json.me?.story1?.seen).toBe(STORY1_BIT.grave);
    const b = await call(story, "/api/me/story", cookie, { beat: "grave" });
    expect(b.json.me?.story1?.seen).toBe(STORY1_BIT.grave);
    await call(story, "/api/me/story", cookie, { beat: "start" });
    expect((await loadMe(getAccounts(), id, T0)).story1?.seen).toBe(STORY1_BIT.grave | STORY1_BIT.start);
    expect((await call(story, "/api/me/story", cookie, { beat: "nope" })).status).toBe(400);
  });

  it("새 계정(프롤로그)이 첫 걸음을 다 하고 큰 선물을 받으면 1장 완료 + 칭호 「출근 첫날부터 퇴근함」", async () => {
    const { id, cookie } = await newAccount();
    await getAccounts().setPrologueSeen(id);
    expect((await titleStatus(id, T0)).earned).not.toContain("t_story1");
    for (const s of FIRST_STEPS) await call(retain, "/api/me/retain", cookie, { do: "step", step: s.id });
    expect((await titleStatus(id, T0)).earned).not.toContain("t_story1");
    const got = await call(retain, "/api/me/retain", cookie, { do: "first" });
    expect(got.status).toBe(200);
    expect(got.json.me?.story1?.done).toBe(true);
    expect((await titleStatus(id, T0)).earned).toContain("t_story1");
    expect(titleDef("t_story1")?.name).toBe("출근 첫날부터 퇴근함");
  });

  it("12/3 이 기능 전에 첫 걸음을 끝낸 옛 계정(프롤로그·장면 기록 없음)은 칭호를 자동으로 받지 않는다 (도감에서 읽고 받기 — story.test)", async () => {
    const { id } = await newAccount();
    // 옛 계정: 저장소에 바로 첫 걸음 큰 선물 기록만 (장면·프롤로그 표시 없이)
    const accounts = getAccounts();
    for (const s of FIRST_STEPS) await accounts.markFirstStep(id, s.bit);
    expect(await accounts.claimFirstSteps(id, DAY0, FIRST_ALL, { itemId: "hat_cat", count: 1 }, T0)).toBe(1);
    const me = await loadMe(accounts, id, T0);
    expect(me.prologueSeen).toBeFalsy();
    expect(me.story1).toEqual({ seen: 0, done: true });
    const t1 = await titleStatus(id, T0);
    expect(t1.earned).not.toContain("t_story1");
    // 장면은 프롤로그를 본 새 계정만
    expect(pendingBeats({ fresh: !!me.prologueSeen, tutorialDone: true, seen: 0, done: true, mask: 0, nearGrave: true })).toEqual([]);
  });
});
