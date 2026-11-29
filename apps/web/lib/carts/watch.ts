import { bungeoApi } from "../bungeo/client";
import { selectShopApi } from "../selectShop/client";
import type { CartSpotView, CartView } from "./view";

// 11/29 비밀 수레 지금 상태 묻기 (화면 전용 — 일정 계산은 화면에 없다. 서버 lib/bungeo/schedule · lib/selectShop/schedule).
//  - 처음 붙을 때 · 맵을 옮길 때(refresh — 15초에 한 번까지) · 서버가 알려 준 nextCheck에 묻는다 (닫힌 동안은 늘 1분 30초쯤마다, 열린 동안은 외침·닫는 시각에 맞춰)
//  - 수레 그림(BungeoCartView · SelectShopView)과 지나가는 사람 외침(BungeoCalls · SelectCalls)이 같은 응답을 나눠 쓴다 (수레마다 요청 하나)
//  - 닫는 시각이 지나면 다음 응답을 기다리지 않고 바로 닫힌 것으로 본다

const MIN_WAIT_MS = 10_000;
const MAX_WAIT_MS = 5 * 60_000;
const ERROR_WAIT_MS = 60_000;
const REFRESH_GAP_MS = 15_000;
/** 닫힌 동안 묻는 때를 화면마다 조금씩 흩는다 (한꺼번에 몰리지 않게) */
const JITTER_MS = 4_000;

type Sub = (v: CartView) => void;

export class CartWatch {
  private view: CartView | null = null;
  /** 서버 시각 - 이 기기 시각 */
  private skew = 0;
  private readonly subs = new Set<Sub>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastAt = 0;
  private busy = false;

  constructor(private readonly load: () => Promise<CartView>) {}

  /** 서버 시각 (마지막 응답 기준) */
  now(): number {
    return Date.now() + this.skew;
  }
  /** 지금 열린 자리 (없으면 null) */
  openSpot(): CartSpotView | null {
    const v = this.view;
    if (!v || !v.open || !v.spot) return null;
    return v.closesAt == null || this.now() < v.closesAt ? v.spot : null;
  }
  /** 닫힌 동안 바퀴 자국 자리 (붕어빵 수레만 — 막 닫힌 회차는 다음 응답 전까지 그 자리) */
  lastSpot(): CartSpotView | null {
    const v = this.view;
    if (!v) return null;
    if (v.open && v.spot && !this.openSpot()) return v.spot;
    return v.open ? null : v.last;
  }

  /** 응답마다 부른다 (붙자마자 받은 것이 있으면 바로 한 번). 떼는 함수를 돌려준다 */
  subscribe(fn: Sub): () => void {
    this.subs.add(fn);
    if (this.subs.size === 1 && !this.busy) void this.fetch();
    else if (this.view) fn(this.view);
    return () => {
      this.subs.delete(fn);
      if (!this.subs.size && this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    };
  }
  /** 맵을 옮겼을 때 (REFRESH_GAP_MS 안에 이미 물었으면 그대로) */
  refresh(): void {
    if (Date.now() - this.lastAt >= REFRESH_GAP_MS) void this.fetch();
  }

  private async fetch(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.lastAt = Date.now();
    let wait = ERROR_WAIT_MS;
    try {
      const v = await this.load();
      this.view = v;
      this.skew = v.now - Date.now();
      wait = v.nextCheck - v.now + (v.open ? 1_000 : Math.random() * JITTER_MS);
      for (const f of this.subs) f(v);
    } catch {
      /* 끊김·한도 — 받은 것 그대로 두고 조금 뒤에 다시 */
    } finally {
      this.busy = false;
    }
    if (this.subs.size) this.timer = setTimeout(() => void this.fetch(), Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, wait)));
  }
}

export const cartWatch = {
  bungeo: new CartWatch(() => bungeoApi.view()),
  selectshop: new CartWatch(() => selectShopApi.view()),
};
