"use client";

import { graveChannelFor } from "@/game/world/graveChannel";
import { useBridgeValue } from "@/lib/hooks/useBridge";

/** 12/10 채널마다 한 척: 선박용품점·갑판 꾸미기·염색 창이 「지금 채널의 내 배」를 고를 채널 (연결 전이면 1) */
export function useYachtChannel(): number {
  return graveChannelFor(useBridgeValue("net:status"), "auto");
}
