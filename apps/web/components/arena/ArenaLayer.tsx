"use client";

import { useState } from "react";
import { bridge } from "@/game/bridge";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { showToast } from "@/lib/hooks/useToasts";
import ArenaBoardDialog from "./ArenaBoardDialog";
import ArenaCheckDialog from "./ArenaCheckDialog";
import ArenaHud from "./ArenaHud";
import ArenaResultDialog from "./ArenaResultDialog";
import { cancelText, denyText } from "./arenaText";

// 12/3 눈싸움 배틀존 UI 뿌리 (GameShell이 게임이 뜨면 붙인다). 판정·소식은 game/arena (ArenaClient·ArenaMatch).
//  - 게시판 앞 E·누르기 → arena:open → 게시판 창 (줄 서기·랭킹)
//  - 줄에서 뽑히면 준비 확인 창 (게시판 창은 닫는다 — 창이 겹치지 않게)
//  - 경기 중: 점수판(PC 위 가운데 · 폰 칩 줄 칩 하나) · 가운데 띠 (ArenaHud)
//  - 끝나면 결과 창 (선수만) · 줄 서기 거절·취소는 토스트

export default function ArenaLayer({ coarse }: { coarse: boolean }) {
  const [board, setBoard] = useState(false);
  const check = useBridgeValue("arena:check") ?? null;
  const result = useBridgeValue("arena:result") ?? null;
  useBridgeEvent("arena:open", () => setBoard(true));
  useBridgeEvent("arena:deny", ({ why }) => showToast(denyText(why)));
  useBridgeEvent("arena:cancel", ({ why, name, mine }) => showToast(cancelText(why, name, mine)));
  // 줄에서 뽑혔다 → 게시판 창은 닫고 준비 확인만
  const [checkId, setCheckId] = useState<string | null>(null);
  if ((check?.id ?? null) !== checkId) {
    setCheckId(check?.id ?? null);
    if (check) setBoard(false);
  }
  return (
    <>
      <ArenaHud coarse={coarse} />
      {board && !check && <ArenaBoardDialog onClose={() => setBoard(false)} />}
      {check && <ArenaCheckDialog check={check} />}
      {result && !check && <ArenaResultDialog result={result} onClose={() => bridge.emit("arena:result", null)} />}
    </>
  );
}
