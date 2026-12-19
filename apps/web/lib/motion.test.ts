import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DEVICE_SETTINGS, deviceSettings, parseDeviceSettings, reducedMotion, resolveReducedMotion } from "./deviceSettings";
import { applyMotionAttr, installMotionAttr, MOTION_ATTR, MOTION_BOOT_SCRIPT } from "./motion";
import { prefersReducedMotion } from "@/game/config";

// jsdom 없이: window·matchMedia·localStorage·html 속성만 흉내
const attrs = new Map<string, string>();
const store = new Map<string, string>();
const html = { setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k), hasAttribute: (k: string) => attrs.has(k) };
const document = { documentElement: html };
const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), clear: () => store.clear() };
let osReduce = false;
const changeFns = new Set<() => void>();
function stubOs(v: boolean) {
  osReduce = v;
}
const matchMedia = (q: string) => ({
  matches: q.includes("reduced-motion") ? osReduce : false,
  addEventListener: (_: string, f: () => void) => changeFns.add(f),
  removeEventListener: (_: string, f: () => void) => changeFns.delete(f),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMedia);
  vi.stubGlobal("window", { matchMedia });
  vi.stubGlobal("document", document);
  vi.stubGlobal("localStorage", localStorage);
});

afterEach(() => {
  deviceSettings.set({ motion: "auto" });
  vi.unstubAllGlobals();
  attrs.clear();
  store.clear();
  osReduce = false;
});

describe("움직임 줄이기 설정 (12/17)", () => {
  it("기본은 끔(full), 저장된 auto는 그대로", () => {
    expect(DEFAULT_DEVICE_SETTINGS.motion).toBe("full");
    expect(parseDeviceSettings(null).motion).toBe("full");
    expect(parseDeviceSettings("{}").motion).toBe("full");
    expect(parseDeviceSettings('{"motion":"auto"}').motion).toBe("auto");
    expect(parseDeviceSettings('{"motion":"reduce"}').motion).toBe("reduce");
    expect(parseDeviceSettings('{"motion":"full"}').motion).toBe("full");
    expect(parseDeviceSettings('{"motion":"weird"}').motion).toBe("full");
  });

  it("판정: 켬=항상 줄임, 끔=항상 움직임, 기기 설정=OS를 따름", () => {
    expect(resolveReducedMotion("reduce", false)).toBe(true);
    expect(resolveReducedMotion("full", true)).toBe(false);
    expect(resolveReducedMotion("auto", true)).toBe(true);
    expect(resolveReducedMotion("auto", false)).toBe(false);
  });

  it("OS 동작 줄이기가 켜져 있어도 「끔」이면 게임·화면 모두 움직인다", () => {
    stubOs(true);
    deviceSettings.set({ motion: "auto" });
    expect(reducedMotion()).toBe(true);
    expect(prefersReducedMotion()).toBe(true);
    deviceSettings.set({ motion: "full" });
    expect(reducedMotion()).toBe(false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it("html[data-reduce-motion]이 설정을 따라 바로 바뀐다", () => {
    stubOs(false);
    const off = installMotionAttr();
    expect(document.documentElement.hasAttribute(MOTION_ATTR)).toBe(false);
    deviceSettings.set({ motion: "reduce" });
    expect(document.documentElement.hasAttribute(MOTION_ATTR)).toBe(true);
    deviceSettings.set({ motion: "auto" });
    expect(document.documentElement.hasAttribute(MOTION_ATTR)).toBe(false);
    osReduce = true;
    changeFns.forEach((f) => f());
    expect(document.documentElement.hasAttribute(MOTION_ATTR)).toBe(true);
    off();
  });

  it("첫 그림 스크립트도 같은 판정", () => {
    for (const [motion, os, want] of [["reduce", false, true], ["full", true, false], ["auto", true, true], ["auto", false, false], [undefined, true, false]] as const) {
      stubOs(os);
      document.documentElement.removeAttribute(MOTION_ATTR);
      localStorage.setItem("tomb.ui.deviceSettings", JSON.stringify({ motion }));
      new Function(MOTION_BOOT_SCRIPT)();
      expect(document.documentElement.hasAttribute(MOTION_ATTR), `${motion}/${os}`).toBe(want);
    }
    stubOs(false);
    localStorage.clear();
    applyMotionAttr();
    expect(document.documentElement.hasAttribute(MOTION_ATTR)).toBe(false);
  });
});
