"use client";

import { useEffect, useState } from "react";
import { bridge } from "@/game/bridge";
import { cookGo } from "@/game/world/cookGo";
import type { CookWhere } from "@/lib/cooking/catalog";
import Dialog from "../ui/Dialog";
import CookPanel from "./CookPanel";
import { whereTitle } from "./cookPanelModel";

// 12/1 요리 창 (모닥불·집 부엌 앞 E — game cook:open). 바베큐 그릴은 그릴 창(components/camp/CampBbq)의 [요리하기] 칸에서 같은 본문을 쓴다.
// 12/11 where 없이 오면 「미리 고르기」 (『요리 가능!』 카드 — [만들기]를 누르면 가까운 요리 자리로 걸어간다, game/world/cookGo).
//  recipe가 오면 그 레시피를 고른 채로 연다 (도착하면 장면이 같은 레시피로 다시 연다)

type Open = { where: CookWhere | null; name?: string; recipe?: string; times?: number; n: number };

export default function CookWindow() {
  const [open, setOpen] = useState<Open | null>(null);
  useEffect(
    () =>
      bridge.on(
        "cook:open",
        (e) =>
          e &&
          setOpen((o) => ({
            where: e.where ?? null,
            name: e.name,
            recipe: e.recipe,
            times: e.times,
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
  /** 미리 고르기 [만들기]: 걷기 시작하면 창을 닫는다. 이미 그 자리면 장면이 요리 창을 다시 열었다. 안내만이면 그 글을 창에 */
  const go = (recipe: string, times: number): string | null => {
    const r = cookGo(recipe, times);
    if (r.k === "msg") return r.text;
    if (r.k === "walk") close();
    return null;
  };
  const title = open.where ? (open.name ? `요리 · ${open.name}` : whereTitle(open.where)) : "요리";
  return (
    // 12/1 이름이 오면 그 이름으로 (집 부엌 가구 · 촌캉스 아궁이 — 아궁이는 모닥불 자리로 요리한다)
    <Dialog title={title} onClose={close} kind={compact ? "confirm" : "window"}>
      <CookPanel
        key={open.n}
        where={open.where}
        place={open.name}
        initial={open.recipe ? { recipe: open.recipe, times: open.times } : undefined}
        onGo={go}
        onClose={close}
        onCompact={setCompact}
      />
    </Dialog>
  );
}
