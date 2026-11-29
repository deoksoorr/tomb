import { request } from "../api";
import type { CartView } from "../carts/view";
import type { SelectAt, SelectBuyResult, SelectSchedule, SelectStatus } from "./service";

// 11/29 브라우저 → 비밀 수레 「밤의 셀렉트숍」 API

export const selectShopApi = {
  status: () => request<SelectStatus>("/api/selectshop"),
  /** 수레를 세울 지금 상태만 (열린 동안만 자리 — 일정은 없다. lib/carts/watch가 가끔 부른다) */
  view: () => request<CartView>("/api/selectshop?view=1", { cache: "no-store" }),
  /** at = 수레에 말을 건 맵·자리 (서버가 그 회차 수레 가까이인지 본다) */
  buy: (id: string, at: SelectAt | null) =>
    request<SelectBuyResult>("/api/selectshop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id,
        ...(at ? { map: at.map, x: Math.round(at.x), y: Math.round(at.y) } : {}),
      }),
    }),
  /** 운영자 전용 (아니면 403) */
  schedule: () => request<SelectSchedule>("/api/selectshop/schedule", { cache: "no-store" }),
};
