import { errorMessage, request } from "@/lib/api";
import type { ArenaMeResponse, ArenaRankResponse } from "@/lib/arena/types";

// 12/3 눈싸움 배틀존 웹 기록 (내 기록·오늘 남은 보상·포인트 걸기 가능 여부 / 주간 랭킹). 실패해도 게시판은 열린다 — 글만 바꾼다

export type Loaded<T> = { data: T; error: null } | { data: null; error: string };

async function load<T>(path: string): Promise<Loaded<T>> {
  try {
    return { data: await request<T>(path, { cache: "no-store" }), error: null };
  } catch (e) {
    return { data: null, error: errorMessage(e) };
  }
}

export const arenaApi = {
  me: () => load<ArenaMeResponse>("/api/arena/me"),
  rank: () => load<ArenaRankResponse>("/api/arena/rank"),
};
