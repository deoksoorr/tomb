import { request } from "../api";
import type { AquaBuyResult, AquaShopStatus, AquaTankView } from "./aquarium";

// 12/5 브라우저 → 심해 수족관 API (app/api/deep/aquarium). 실패하면 서버의 한국어 메시지를 담은 ApiRequestError

const post = <T>(body: unknown) =>
  request<T>("/api/deep/aquarium", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const aquaApi = {
  /** 수족관 문어 판매 창 */
  shop: () => request<AquaShopStatus>("/api/deep/aquarium", { cache: "no-store" }),
  buy: (id: string) => post<AquaBuyResult>({ action: "buy", id }),
  /** 집 안 수조 들여다보기 */
  tank: (house: string, u: string) =>
    request<AquaTankView>(`/api/deep/aquarium?house=${encodeURIComponent(house)}&u=${encodeURIComponent(u)}`, { cache: "no-store" }),
  fill: (house: string, u: string, picks: string[]) => post<AquaTankView>({ action: "fill", house, u, picks }),
};
