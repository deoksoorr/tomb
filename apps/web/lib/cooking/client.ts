import { request } from "../api";
import { bridge } from "@/game/bridge";
import type { CookWhere } from "./catalog";
import type { CookResponse, CookState, EatResponse, FoodSellResponse } from "./types";

// 브라우저 → 요리 API. 응답마다 걸린 버프를 게임에 알린다 (sticky "me:cookBuffs" — 이동 속도 버프는 Player가 읽는다).
// 실패하면 서버의 한국어 메시지를 담은 ApiRequestError를 던진다 (lib/api의 request).

const post = (data: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });

function publish<T extends { state: CookState } | CookState>(r: T): T {
  const st: CookState = "state" in r ? r.state : (r as CookState);
  bridge.emit("me:cookBuffs", { buffs: st.buffs });
  return r;
}

export const cookApi = {
  state: () => request<CookState>("/api/cook", { cache: "no-store" }).then(publish),
  cook: (items: string[], where: CookWhere, recipe?: string, n = 1) => request<CookResponse>("/api/cook/make", post({ items, where, ...(recipe ? { recipe } : {}), ...(n > 1 ? { n } : {}) })).then(publish),
  // 12/1 먹은 뒤 걸린 꾸미기 버프 증서 → 실시간 서버 (같은 맵 사람 화면에도 — WorldScene·RoomPresence가 보낸다)
  eat: (food: string) =>
    request<EatResponse>("/api/cook/eat", post({ food }))
      .then(publish)
      .then((r) => {
        if (r.grant) bridge.emit("cook:grant", { grant: r.grant });
        return r;
      }),
  sell: (items: Record<string, number>) => request<FoodSellResponse>("/api/cook/sell", post({ items })).then(publish),
};
