import { request } from "../api";
import type { SparkAt, SparkBuyResult, SparkStatus } from "./service";

// 12/17 브라우저 → 반짝 공방 API
export const sparkApi = {
  status: () => request<SparkStatus>("/api/spark", { cache: "no-store" }),
  /** at = 반짝 씨에게 말을 건 맵·자리 (서버가 가까이인지 본다) */
  buy: (id: string, at: SparkAt | null) =>
    request<SparkBuyResult>("/api/spark", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...(at ? { at: at.map, x: Math.round(at.x), y: Math.round(at.y) } : {}) }),
    }),
};
