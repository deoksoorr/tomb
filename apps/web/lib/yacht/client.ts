import { request } from "../api";
import type { YachtDesignId, YachtDyePart } from "./catalog";
import type { MarinaResponse, MyYachtResponse } from "./types";

// 12/9 브라우저 → /api/yacht/* (서버의 한국어 오류 메시지를 그대로 보여 준다: lib/api.ts errorMessage).
// 염색권으로 칠하기는 lib/dye/client dyeApi에 part yachtDyeTarget(part, ch) ("yacht:hull:3"·"yacht:accent:3" — 12/10 채널마다 한 척)

const send = (data: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });

export const yachtApi = {
  /** 12/10 지금 채널 ch의 내 배 기준 (fleet = 내 배 전부) */
  mine: (ch: number) => request<MyYachtResponse>(`/api/yacht/me?ch=${ch}`, { cache: "no-store" }),
  /** 12/16 내 쪽배 (12/17 채널마다 한 척 — ch 채널의 내 쪽배) */
  myDinghy: (ch: number) => request<MyYachtResponse>(`/api/yacht/me?ch=${ch}&kind=dinghy`, { cache: "no-store" }),
  /** 한 채널 마리나. t = 저장 직후(서버 캐시 건너뛰기), v = 마리나 바뀜 알림의 v (CDN이 v마다 한 번만 서버에 묻는다) */
  berths: (ch: number, o: { t?: number; v?: number } = {}) =>
    request<MarinaResponse>(`/api/yacht/berths?ch=${ch}${o.v ? `&v=${o.v}` : o.t ? `&t=${o.t}` : ""}`, o.t || o.v ? { cache: "no-store" } : {}),
  buy: (ch: number, berth: number, design: YachtDesignId, name?: string, dinghy = false) =>
    request<MyYachtResponse>("/api/yacht/buy", send({ ch, berth, design, ...(name ? { name } : {}), ...(dinghy ? { kind: "dinghy" } : {}) })),
  upgrade: (ch: number, to: 2 | 3) => request<MyYachtResponse>("/api/yacht/upgrade", send({ ch, to })),
  design: (ch: number, design: YachtDesignId, dinghy = false) => request<MyYachtResponse>("/api/yacht/design", send({ ch, design, ...(dinghy ? { kind: "dinghy" } : {}) })),
  name: (ch: number, name: string, dinghy = false) => request<MyYachtResponse>("/api/yacht/name", send({ ch, name, ...(dinghy ? { kind: "dinghy" } : {}) })),
  /** from = 옮길 배가 있는 채널 (지금 채널) → ch 채널 berth 칸. 12/16 dinghy = 내 쪽배 (쪽배 칸끼리) */
  move: (from: number, ch: number, berth: number, dinghy = false) => request<MyYachtResponse & { paid: number }>("/api/yacht/move", send({ from, ch, berth, ...(dinghy ? { kind: "dinghy" } : {}) })),
  resetDye: (ch: number, part: YachtDyePart, dinghy = false) => request<MyYachtResponse>("/api/yacht/dye", send({ ch, part, reset: true, ...(dinghy ? { kind: "dinghy" } : {}) })),
};
