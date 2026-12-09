"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { RAFT_RENEW_WINDOW_MS, RAFT_TICKET_MS } from "@tomb/protocol";
import { foodGauge, gaugeClock, myFood, onMyFood } from "@/game/camp/foodState";
import { buffById } from "@/lib/cooking/catalog";
import { buffLabel } from "@/lib/cooking/copy";
import { buffDesc } from "@/lib/cooking/desc";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { potItems } from "@/lib/hud/potItems";
import { cx } from "../ui/cx";
import hc from "./HudChips.module.css";
import { TopLeftItem, TopLeftPop, useTopPop } from "./TopLeftCluster";

/**
 * 12/01 폰 칩 줄 [냄비 n · 3:12] (운영자 「상단이 지저분하다」): 오른쪽 세로 게이지(좌대 입장권·캠핑장 먹거리)와 요리 버프를 칩 하나로.
 * 칩에는 개수와 가장 먼저 끝나는 것의 남은 시간, 누르면 칩 줄 아래 칸에 하나씩 (이름·효과·남은 막대·시간).
 * 좌대 입장권만 있으면 「6번 95분」 칩. 끝나기 10분 전(연장 칸이 뜨는 때)부터 주황, 마지막 1분은 빨강.
 * 읽는 곳: camp:raft:ticket · foodState(캠핑장 먹거리) · me:cookBuffs(요리 — lib/cooking/client) · lib/hud/potItems(그 밖에 새로 생기는 효과)
 */

type Line = { key: string; name: string; fx?: string; desc?: string; left: number; frac: number; warn?: "soon" | "end"; raft?: number; farm?: true; icon?: "crown" };

/** 좌대 마지막 빨강 구간 */
const RAFT_LAST_MS = 60_000;

/** 칩·목록 시간: 1시간 넘으면 「1:42:05」, 아래면 「42:05」 */
function clock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  if (sec < 3600) return gaugeClock(ms);
  const m = Math.floor(sec / 60) % 60;
  return `${Math.floor(sec / 3600)}:${String(m).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

/** 작은 픽셀 냄비 */
function PotGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#c9c2b0" d="M2 1h1v1H2zM4 0h1v2H4zM6 1h1v1H6z" opacity="0.7" />
      <path fill="#2a2420" d="M0 3h8v1H7v3H1V4H0z" />
      <path fill="#8a8f98" d="M1 4h6v2H1z" />
      <path fill="#b8bec8" d="M1 4h6v1H1z" />
      <path fill="#5a5f68" d="M2 6h4v1H2z" />
    </svg>
  );
}

/** 12/7 작은 픽셀 왕관 (동상 1위 축복 줄) */
function CrownGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#f2c94c" d="M0 1h1v1h1v1h1V1h1v2h1V2h1V1h1v5H0z" />
      <path fill="#fff0a8" d="M0 1h1v1H0zM3 1h1v1H3zM6 1h1v1H6z" />
      <path fill="#e2324a" d="M1 4h1v1H1zM5 4h1v1H5z" />
      <path fill="#3a7ee0" d="M3 4h1v1H3z" />
    </svg>
  );
}

export default function PotChip() {
  const scene = useBridgeValue("scene:changed")?.scene;
  const raft = useBridgeValue("camp:raft:ticket") ?? null;
  // 12/9 바닷가 양식장 입장권 (game/sea/farm/SeaFarm)
  const farm = useBridgeValue("sea:farm:ticket") ?? null;
  const cook = useBridgeValue("me:cookBuffs")?.buffs ?? null;
  const extras = useSyncExternalStore(potItems.subscribe, potItems.getSnapshot, potItems.getSnapshot);
  const [open, setOpen] = useTopPop("food");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const off = onMyFood(() => setNow(Date.now()));
    return () => {
      clearInterval(t);
      off();
    };
  }, []);
  if (scene !== undefined && scene !== "world") return null;

  const lines: Line[] = [];
  if (raft && raft.until > now) {
    const left = raft.until - now;
    lines.push({ key: "raft", name: `${raft.n}번 좌대 입장권`, left, frac: Math.min(1, left / RAFT_TICKET_MS), warn: left <= RAFT_LAST_MS ? "end" : left <= RAFT_RENEW_WINDOW_MS ? "soon" : undefined, raft: raft.n });
  }
  if (farm && farm.until > now) {
    const left = farm.until - now;
    lines.push({ key: "farm", name: `${farm.n}번 양식장 입장권`, left, frac: Math.min(1, left / RAFT_TICKET_MS), warn: left <= RAFT_LAST_MS ? "end" : left <= RAFT_RENEW_WINDOW_MS ? "soon" : undefined, raft: farm.n, farm: true });
  }
  for (const r of foodGauge(myFood(), now)) {
    if (r.kind === "drunk") lines.push({ key: "drunk", name: `취기 ${r.level}단계 ${r.name}`, fx: "한 단계 깨기까지", left: r.next, frac: r.frac });
    else lines.push({ key: r.kind, name: r.name, fx: `${r.text}${r.trail ? " · 잔상" : ""}`, left: r.left, frac: r.frac });
  }
  for (const b of cook ?? []) {
    const def = buffById(b.id);
    if (!def || b.until <= now) continue;
    const span = Math.max(1, b.until - b.at);
    // 요리 버프: 짧은 이름 + 아래 한 줄 설명 (「김 모락」 / 「몸에서 김이 모락모락 나요」 — 기능 버프 수치는 설명 쪽에)
    lines.push({ key: `cook:${b.id}`, name: buffLabel(b.id), desc: buffDesc(b.id) || undefined, left: b.until - now, frac: Math.min(1, (b.until - now) / span) });
  }
  for (const x of extras) {
    if (x.until <= now) continue;
    const span = x.at ? Math.max(1, x.until - x.at) : 0;
    lines.push({ key: `x:${x.id}`, name: x.name, fx: x.fx, left: x.until - now, frac: span ? Math.min(1, (x.until - now) / span) : 1, icon: x.icon });
  }
  if (!lines.length) return null;
  const soonest = lines.reduce((a, l) => (l.left < a.left ? l : a));
  const onlyRaft = lines.length === 1 && soonest.raft !== undefined;
  const label = onlyRaft
    ? `${soonest.raft}번 ${soonest.farm ? "양식장" : "좌대"} 입장권, 남은 시간 ${clock(soonest.left)}`
    : `걸린 효과 ${lines.length}개, 가장 먼저 끝나는 ${soonest.name} ${clock(soonest.left)}`;

  return (
    <>
      <TopLeftItem kind="food" overlay>
        <button type="button" className={hc.chip} style={{ "--chip-accent": soonest.warn === "end" ? "#e25a4a" : soonest.warn === "soon" ? "#ff9a4a" : "#9fe07a" } as CSSProperties} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={label}>
          {lines.some((l) => l.icon === "crown") && lines.length === 1 ? null : <PotGlyph />}
          {lines.some((l) => l.icon === "crown") && <CrownGlyph />}
          {onlyRaft ? (
            <>
              {soonest.raft}번 <span className={hc.muted}>{Math.ceil(soonest.left / 60_000)}분</span>
            </>
          ) : (
            <>
              <b className={hc.count}>{lines.length}</b>
              <span className={hc.muted}>{clock(soonest.left)}</span>
            </>
          )}
        </button>
      </TopLeftItem>
      {open && (
        <TopLeftPop kind="food">
          <ul className={hc.pop} aria-label="걸린 효과">
            {lines.map((l) => (
              <li key={l.key} className={cx(hc.row, l.desc && hc.rowWrap)}>
                <span className={hc.name}>
                  {l.icon === "crown" && (
                    <span className={hc.icon}>
                      <CrownGlyph />
                    </span>
                  )}
                  {l.name}
                  {l.fx && <span className={hc.fx}> · {l.fx}</span>}
                </span>
                <span className={hc.bar} aria-hidden="true">
                  <span className={hc.fill} data-warn={l.warn} style={{ width: `${Math.max(0, l.frac) * 100}%` }} />
                </span>
                <span className={cx(hc.time)}>{clock(l.left)}</span>
                {l.desc && <span className={hc.rowDesc}>{l.desc}</span>}
              </li>
            ))}
          </ul>
        </TopLeftPop>
      )}
    </>
  );
}
