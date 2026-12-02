"use client";

import { useEffect, useState } from "react";
import { bridge } from "@/game/bridge";
import Dialog from "../ui/Dialog";
import CookPanel from "./CookPanel";
import { whereTitle } from "./cookPanelModel";

// 12/1 요리 창 (모닥불·집 부엌 앞 E — game cook:open). 바베큐 그릴은 그릴 창(components/camp/CampBbq)의 [요리하기] 칸에서 같은 본문을 쓴다.

export default function CookWindow() {
  const [open, setOpen] = useState<{
    where: "bonfire" | "grill" | "kitchen";
    name?: string;
    n: number;
  } | null>(null);
  useEffect(
    () =>
      bridge.on(
        "cook:open",
        (e) =>
          e &&
          setOpen((o) => ({
            where: e.where,
            name: e.name,
            n: (o?.n ?? 0) + 1,
          })),
      ),
    [],
  );
  // 12/1 요리 중·결과는 냄비 그림에 맞춘 작은 카드 (확인창 크기 — PC·폰 모두 가운데)
  const [compact, setCompact] = useState(false);
  if (!open) return null;
  // 닫을 때 작은 카드 상태도 지운다 (다음에 열 때 잠깐 작은 카드로 떴다 커지지 않게)
  const close = () => {
    setOpen(null);
    setCompact(false);
  };
  return (
    // 12/1 이름이 오면 그 이름으로 (집 부엌 가구 · 촌캉스 아궁이 — 아궁이는 모닥불 자리로 요리한다)
    <Dialog title={open.name ? `요리 · ${open.name}` : whereTitle(open.where)} onClose={close} kind={compact ? "confirm" : "window"}>
      <CookPanel key={open.n} where={open.where} place={open.name} onClose={close} onCompact={setCompact} />
    </Dialog>
  );
}
