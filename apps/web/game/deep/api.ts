import { request } from "@/lib/api";
import type { DeepZoneId, ShipResult } from "@/lib/deep/rules";
import type { DeepFinishResponse, DeepStartResponse, DeepStatusResponse } from "@/lib/deep/service";

// 12/5 달물결 심해 서버 호출 (app/api/deep/*) — 화면에서 서버를 부르는 곳은 여기 하나

const post = (data: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });

export const deepApi = {
  status: () => request<DeepStatusResponse>("/api/deep/status", { cache: "no-store" }),
  start: (zone: DeepZoneId) => request<DeepStartResponse>("/api/deep/start", post({ zone })),
  finish: (ticket: string, result: ShipResult & { damage?: number; killed?: boolean }) => request<DeepFinishResponse>("/api/deep/finish", post({ ticket, result })),
};
