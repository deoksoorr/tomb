import { request } from "../api";
import type { BoutiqueMap } from "./catalog";
import type { BoutiqueAt, BoutiqueBuyResult, BoutiqueStatus } from "./service";

// 12/12 브라우저 → 하이엔드 코디 부티크 API (맵마다)
export const boutiqueApi = (map: BoutiqueMap) => ({
  status: () => request<BoutiqueStatus>(`/api/boutique?map=${map}`, { cache: "no-store" }),
  /** at = 상인에게 말을 건 맵·자리 (서버가 그 맵 상인 가까이인지 본다) */
  buy: (id: string, at: BoutiqueAt | null) =>
    request<BoutiqueBuyResult>("/api/boutique", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ map, id, ...(at ? { at: at.map, x: Math.round(at.x), y: Math.round(at.y) } : {}) }),
    }),
});
