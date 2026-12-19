import { readItem, writeItem } from "./storage";

// 11/26 설정 창 (components/overlay/SettingsDialog): 이 기기에만 저장하는 화면 설정.
//  - weather: 날씨 효과 (설정 창에서는 「날씨 효과 끄기」 스위치 — 켜짐 = false. 끄면 비·눈·안개·흐림 막·낙엽·천둥을 그리지 않는다 — 시간대 색은 그대로, 화면 위 날씨 글자에 가로줄)
//  - cookAlert: 12/7 요리 재료 알림 (재료가 다 모이거나 1개만 모자라게 되면 PC 왼쪽 위 카드 · 폰 [소식] 칩 — components/cook/cookAlertStore, 기본 켜짐)
//  - powerSave: 절전 모드 (가만히 있을 때 초당 20번, 비·눈은 먼 겹만, 반딧불·낙엽 줄이기, 밤 불빛 일렁임 끄기 — game/frameGovernor·Atmosphere)
//  - motion: 12/17 움직임 줄이기 — "auto" 기기 설정(prefers-reduced-motion) 따름 / "full" 항상 움직임(12/18 기본) / "reduce" 항상 줄임.
//    판정은 reducedMotion() 하나로 모은다 (게임 prefersReducedMotion·화면 useReducedMotion·CSS html[data-reduce-motion] — lib/motion)
// 게임(Phaser)과 화면(React)이 같은 값을 읽는다: 게임은 get()을 프레임마다(가볍다), 화면은 useSyncExternalStore로.
// 저장소를 못 쓰면(사생활 보호 모드 등) 기본값으로 동작하고 기억만 못 한다.

export type DeviceSettings = {
  weather: boolean;
  powerSave: boolean;
  cookAlert: boolean;
  motion: MotionPref;
};

export type MotionPref = "auto" | "full" | "reduce";
const MOTION_PREFS: readonly MotionPref[] = ["auto", "full", "reduce"];

export const DEVICE_SETTINGS_KEY = "tomb.ui.deviceSettings";
/** 버벅임 안내(「절전 모드를 켜 보세요」)를 이미 보여 줬는지 — 기기마다 한 번만 */
export const STUTTER_TIP_KEY = "tomb.ui.stutterTip";

export const DEFAULT_DEVICE_SETTINGS: DeviceSettings = { weather: true, powerSave: false, cookAlert: true, motion: "full" };

/** 저장값 → 설정 (깨졌거나 없으면 기본값, 모르는 칸은 버린다) */
export function parseDeviceSettings(raw: string | null): DeviceSettings {
  if (!raw) return { ...DEFAULT_DEVICE_SETTINGS };
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object") return { ...DEFAULT_DEVICE_SETTINGS };
    return {
      weather: typeof o.weather === "boolean" ? o.weather : DEFAULT_DEVICE_SETTINGS.weather,
      powerSave: typeof o.powerSave === "boolean" ? o.powerSave : DEFAULT_DEVICE_SETTINGS.powerSave,
      cookAlert: typeof o.cookAlert === "boolean" ? o.cookAlert : DEFAULT_DEVICE_SETTINGS.cookAlert,
      motion: MOTION_PREFS.includes(o.motion as MotionPref) ? (o.motion as MotionPref) : DEFAULT_DEVICE_SETTINGS.motion,
    };
  } catch {
    return { ...DEFAULT_DEVICE_SETTINGS };
  }
}

class DeviceSettingsStore {
  private cur: DeviceSettings | null = null;
  private ver = 0;
  private readonly listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = (): DeviceSettings => {
    this.cur ??= parseDeviceSettings(typeof window === "undefined" ? null : readItem(DEVICE_SETTINGS_KEY));
    return this.cur;
  };

  getServerSnapshot = (): DeviceSettings => DEFAULT_DEVICE_SETTINGS;

  /** 바뀔 때마다 1씩 (게임이 프레임마다 견주어 바뀐 순간만 다시 계산한다) */
  version = (): number => this.ver;

  set(patch: Partial<DeviceSettings>): void {
    const next = { ...this.getSnapshot(), ...patch };
    this.cur = next;
    this.ver++;
    writeItem(DEVICE_SETTINGS_KEY, JSON.stringify(next));
    this.listeners.forEach((fn) => fn());
  }
}

export const deviceSettings = new DeviceSettingsStore();

/** 날씨 효과를 그리는지 */
export const weatherFxOn = (): boolean => deviceSettings.getSnapshot().weather;
/** 절전 모드인지 */
export const powerSaveOn = (): boolean => deviceSettings.getSnapshot().powerSave;

/** 움직임 줄이기 판정 (순수): 설정이 auto면 기기 설정을 따른다 */
export function resolveReducedMotion(pref: MotionPref, osReduce: boolean): boolean {
  return pref === "reduce" ? true : pref === "full" ? false : osReduce;
}

export const OS_REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

/** 기기의 「동작 줄이기」가 켜져 있는지 */
export function osReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(OS_REDUCE_QUERY).matches : false;
}

/** 지금 움직임을 줄이는지 — 게임·화면·CSS가 모두 이 판정을 쓴다 (절전 모드 멈춤은 powerSaveOn으로 따로) */
export function reducedMotion(): boolean {
  return resolveReducedMotion(deviceSettings.getSnapshot().motion, osReducedMotion());
}
