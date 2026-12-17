"use client";

import { useEffect, useState } from "react";
import { dyeSpecialOf } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { onHomesChanged, staleHomesV } from "@/game/housing/homesRefresh";
import type { MarinaBoat } from "@/game/sea/marina/SeaMarina";
import { graveChannelFor } from "@/game/world/graveChannel";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { isYachtDesign, yachtDefaultName } from "@/lib/yacht/catalog";
import { yachtApi } from "@/lib/yacht/client";
import type { MarinaResponse } from "@/lib/yacht/types";
import MarinaOffice from "./MarinaOffice";
import { dyeNum } from "./yachtPic";

// 12/9 달물결 마리나 (게임 화면 위 — GameShell): 사무소 창구 E(bridge "marina:office")로 분양 창을 열고,
// 바닷가에 있는 동안 지금 채널 마리나 요트 목록(/api/yacht/berths)을 받아 장면에 넘긴다 (bridge "marina:boats" → SeaMarina가 칸에 정박 그림·이름표).
// 다른 사람이 분양·단계·염색·칸 옮기기를 하면 실시간 서버 homes(zone "marina")가 와서 같은 v로 다시 받는다 (집 바뀜 알림과 같은 길). 그 밖엔 5분마다.

const REFRESH_MS = 5 * 60_000;

/** 서버 목록 → 장면 칸 목록 (mineId = 내 요트 id — 칸 이름표 「(내 요트)」) */
export function marinaBoats(m: MarinaResponse, mineId: string | ReadonlySet<string> | null = null): MarinaBoat[] {
  const mineOf = (id: string) => (mineId === null ? false : typeof mineId === "string" ? id === mineId : mineId.has(id));
  return m.yachts.map((y) => {
    const hull = dyeNum(y.hull);
    const sail = dyeNum(y.accent);
    // 12/14 특수 색 (금빛 광택·반짝이·무지개·야광 — 장면이 바탕 색 위에 연출을 겹친다: game/sea/yacht/yachtDyeFx)
    const hullFx = hull !== undefined ? dyeSpecialOf(y.hull) : null;
    const sailFx = sail !== undefined ? dyeSpecialOf(y.accent) : null;
    return {
      n: y.berth,
      tier: y.tier,
      design: y.design,
      ...(hull !== undefined ? { hull } : {}),
      ...(sail !== undefined ? { sail } : {}),
      ...(hullFx ? { hullFx } : {}),
      ...(sailFx ? { sailFx } : {}),
      name: y.name || undefined,
      ...(isYachtDesign(y.design) ? { defName: yachtDefaultName(y.design, y.tier) } : {}),
      owner: y.ownerName,
      ...(mineOf(y.id) ? { mine: true } : {}),
      ...(y.deck?.length ? { deck: y.deck } : {}),
      ...(y.gear ? { gear: y.gear } : {}),
    };
  });
}

export default function MarinaLayer({ startChannel }: { startChannel: number | "auto" }) {
  const status = useBridgeValue("net:status");
  const map = useBridgeValue("map:changed")?.map ?? "village";
  const channel = graveChannelFor(status, startChannel);
  const [office, setOffice] = useState(false);
  useBridgeEvent("marina:office", () => setOffice(true));
  // 저장한 뒤(창을 닫을 때) 바로 다시 받게
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (map !== "sea") return;
    let alive = true;
    let shownAt = 0;
    // 12/10 내 요트 id (칸 이름표 「(내 요트)」 — 마을 집 문패처럼 바닷가에 올 때·창을 닫을 때 한 번 묻는다. 로그인 전·없으면 null). 채널마다 한 척 — 이 채널의 내 배
    // 12/17 내 쪽배 id도 (쪽배 칸 이름표 「(내 쪽배)」)
    const mineId = new Set<string>();
    let last: MarinaResponse | null = null;
    for (const ask of [yachtApi.mine, yachtApi.myDinghy])
      ask(channel)
        .then((r) => {
          if (!r.yacht?.id) return;
          mineId.add(r.yacht.id);
          if (alive && last) bridge.emit("marina:boats", { boats: marinaBoats(last, mineId) });
        })
        .catch(() => {});
    const load = (o: { t?: number; v?: number } = {}) =>
      yachtApi
        .berths(channel, o)
        .then((m) => {
          if (!alive || m.ch !== channel || m.generatedAt < shownAt) return;
          shownAt = m.generatedAt;
          last = m;
          bridge.emit("marina:boats", { boats: marinaBoats(m, mineId) });
          // 늦게 온 CDN 옛 목록이면 들은 알림 v로 한 번 더
          const v = staleHomesV("marina", m.generatedAt);
          if (v && !o.v) void load({ v });
        })
        .catch(() => {});
    void load(tick ? { t: Date.now() } : {});
    const timer = setInterval(() => void load(), REFRESH_MS);
    const off = onHomesChanged("marina", (v) => void load({ v }), undefined, (v) => shownAt >= v);
    return () => {
      alive = false;
      clearInterval(timer);
      off();
    };
  }, [map, channel, tick]);

  if (!office) return null;
  return (
    <MarinaOffice
      channel={channel}
      onClose={() => {
        setOffice(false);
        setTick((t) => t + 1);
      }}
    />
  );
}
