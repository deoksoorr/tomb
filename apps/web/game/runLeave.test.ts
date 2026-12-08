import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 12/7 판 도중 창 닫힘 대비 (game/runLeave): 페이지가 실제로 사라질 때만 보내고, 탭만 숨기면 판이 이어진다

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

type Fetch = ReturnType<typeof vi.fn>;
let win: EventTarget;
let doc: EventTarget & { visibilityState: string };
let fetchMock: Fetch;
let ss: MemStorage;
let ls: MemStorage;

async function load() {
  vi.resetModules();
  return import("./runLeave");
}
const pageEv = (type: string, persisted: boolean) => Object.assign(new Event(type), { persisted });

beforeEach(() => {
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  ss = new MemStorage();
  ls = new MemStorage();
  fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ note: null }) }));
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("sessionStorage", ss);
  vi.stubGlobal("localStorage", ls);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { reload: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("runLeave", () => {
  it("창을 닫으면(pagehide) 지금까지 결과를 keepalive로 한 번만 보낸다 (beforeunload 뒤 pagehide도 한 번)", async () => {
    const m = await load();
    m.setRunSnap(() => ({ kind: "deep", result: { floors: 1, floorMs: [1000], durationMs: 5000, quit: true } }));
    m.armLeave(() => {
      const s = m.runSnap();
      return s?.kind === "deep" ? { path: "/api/deep/finish", body: { ticket: "T", result: s.result } } : null;
    });
    win.dispatchEvent(new Event("beforeunload"));
    win.dispatchEvent(pageEv("pagehide", false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/deep/finish");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(init.body as string)).toEqual({ ticket: "T", result: { floors: 1, floorMs: [1000], durationMs: 5000, quit: true }, left: true });
    expect(m.leaveSent()).toBe(true);
    // 다음 로드에서 알림을 묻게 표시
    expect(ls.getItem("tomb.runLeftNote")).not.toBeNull();
  });

  it("bfcache로 들어가는 pagehide(persisted)만으로는 보내지 않는다 · 숨길 때 남긴 결과는 다시 보이면 지운다", async () => {
    const m = await load();
    m.setRunSnap(() => ({ kind: "run", result: { game: "hunt", durationMs: 1, kills: {}, wavesCleared: 0, died: false, potionsUsed: {} } as never }));
    m.armLeave(() => {
      const sn = m.runSnap();
      return sn?.kind === "run" ? { path: "/api/rpg/run/finish", body: { ticket: "T", result: sn.result } } : null;
    });
    win.dispatchEvent(pageEv("pagehide", true));
    expect(fetchMock).not.toHaveBeenCalled();
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(JSON.parse(ss.getItem("tomb.runLeave")!).path).toBe("/api/rpg/run/finish");
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(ss.getItem("tomb.runLeave")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("판 결과를 보낸 뒤(disarm)에는 창을 닫아도 보내지 않는다", async () => {
    const m = await load();
    m.armLeave(() => ({ path: "/api/deep/finish", body: { ticket: "T" } }));
    m.disarmLeave();
    win.dispatchEvent(pageEv("pagehide", false));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("보낸 뒤 bfcache로 되살아나면 새로고침", async () => {
    const m = await load();
    m.armLeave(() => ({ path: "/api/deep/finish", body: { ticket: "T" } }));
    win.dispatchEvent(new Event("beforeunload"));
    win.dispatchEvent(pageEv("pageshow", true));
    expect((location as unknown as { reload: Fetch }).reload).toHaveBeenCalledTimes(1);
  });

  it("다음 로드: 숨은 채 사라진 판(남긴 결과)을 보내고 알림 한 줄을 받는다 (여러 번 불러도 한 번)", async () => {
    ss.setItem("tomb.runLeave", JSON.stringify({ path: "/api/deep/finish", body: { ticket: "T", result: { floors: 0 }, left: true }, at: Date.now() }));
    fetchMock.mockImplementation(async (url: string) => (url === "/api/me/left-run" ? { ok: true, json: async () => ({ note: "지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요 · 진주 3" }) } : { ok: false, json: async () => ({}) }));
    const m = await load();
    const [a, b] = await Promise.all([m.resumeLeftRun(), m.resumeLeftRun()]);
    expect(a).toBe("지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요 · 진주 3");
    expect(b).toBe(a);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["/api/deep/finish", "/api/me/left-run"]);
    expect(ss.getItem("tomb.runLeave")).toBeNull();
  });

  it("남긴 것도 표시도 없으면 서버에 묻지 않는다", async () => {
    const m = await load();
    expect(await m.resumeLeftRun()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
