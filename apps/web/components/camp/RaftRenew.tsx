"use client";

import { useEffect, useState } from "react";
import { raftHm } from "@tomb/protocol";
import { bridge, type RaftPrompt } from "@/game/bridge";
import { gaugeClock } from "@/game/camp/foodState";
import { errorMessage, request } from "@/lib/api";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { meStore } from "@/lib/hooks/useMe";
import type { RaftDealResponse } from "@/lib/raft/types";
import { useLaneItem } from "../overlay/screenLanes";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import s from "./RaftRenew.module.css";

// 11/27 좌대 연장 칸: 끝나기 10분 전(11/29 1분 → 10분)부터 내 좌대 위에 있을 때만 (game/camp/CampRafts가 camp:raft:prompt). 잠수 방지 —
// 놓치면 끝날 때 좌대에서 내려오고 다시 사야 올라가요. 누르면 오늘 남은 좌대 시간만큼(2시간까지) 늘어요. 남은 시간은 「9:42」(분:초)

export default function RaftRenew() {
  const [p, setP] = useState<RaftPrompt | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  // 12/11 아래 가운데 안내 (좁은 PC에서 펼친 이야기·첫 걸음 목록과 겹치면 목록을 접는다 — RetainHud)
  useLaneItem(!!p);
  // 12/9 바닷가 양식장 좌대 연장도 같은 칸 (kind "farm" — 앉는 건 한 곳이라 둘이 함께 뜨지 않는다)
  const onPrompt = (x: RaftPrompt | null, farm: boolean) => {
    setP((cur) => (x ? x : cur && !!cur.kind === farm ? null : cur));
    setClock(Date.now());
    if (!x) setError(null);
  };
  useBridgeEvent("camp:raft:prompt", (x) => onPrompt(x, false));
  useBridgeEvent("sea:farm:prompt", (x) => onPrompt(x, true));
  useEffect(() => {
    if (!p) return;
    const t = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(t);
  }, [p]);
  if (!p) return null;
  const leftMs = Math.max(0, p.at - clock);
  const farm = p.kind === "farm";

  async function renew() {
    setPending(true);
    setError(null);
    try {
      const r = await request<RaftDealResponse>(farm ? "/api/sea/farm" : "/api/camp/raft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "renew" }) });
      meStore.set(r.me);
      bridge.emit(farm ? "sea:farm:grant" : "camp:raft:grant", { grant: r.grant, status: r.status });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={s.box} data-lane-item="" role="alertdialog" aria-live="polite" aria-label={`${p.n}번 ${farm ? "양식장 좌대" : "좌대"} 연장`}>
      <p className={s.head}>
        {p.n}번 {farm ? "양식장 좌대" : "좌대"} 시간이 <b className={s.sec}>{gaugeClock(leftMs)}</b> 남았어요
      </p>
      <p className={s.sub}>
        오늘 남은 {farm ? "양식장" : "좌대"} 시간 {raftHm(p.dayLeftMin)} · 남은 연장 {p.renewLeft}번
      </p>
      <button type="button" className={cx(ui.button, ui.primary, s.btn)} disabled={pending || leftMs <= 0} onClick={() => void renew()}>
        {pending ? "연장하는 중…" : `연장하기 (${p.price}P · ${raftHm(p.min)})`}
      </button>
      {error && (
        <p className={ui.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
