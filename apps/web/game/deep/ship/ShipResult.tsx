"use client";

import rs from "@/components/rpg/rpg.module.css";
import ui from "@/components/ui/ui.module.css";
import { DEEP_ZONES, SHIP_BOSSES, SHIP_FLOOR_NAMES } from "@/lib/deep/rules";
import DeepResultFrame from "../DeepResultFrame";
import type { DeepResultEv } from "../types";

// 12/6 침몰한 회사 유람선 결과 창 — 심해 공통 틀(game/deep/DeepResultFrame — 일반 사냥터 결과 창과 같은 배치)에 칸 내용만 넘긴다

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const clock = (ms: number) => {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

const HEAD: Record<DeepResultEv["end"], string> = {
  clear: "회식이 끝났어요! 유람선을 다 깼어요",
  died: "물에 잠겨 쓰러졌어요",
  time: "시간이 다 됐어요",
  quit: "그만두고 올라왔어요",
};

export default function ShipResult({ r }: { r: DeepResultEv }) {
  const w = r.reward;
  const z = DEEP_ZONES[r.zone];
  // 실제 깬 층만 한 줄로 (「1·2층」 · 없으면 「없음」) — 마우스를 올리면 층 이름
  const cleared = r.floors > 0 ? `${Array.from({ length: r.floors }, (_, i) => i + 1).join("·")}층` : "";
  const names = Array.from({ length: r.floors }, (_, i) => SHIP_FLOOR_NAMES[i]).join(" · ");
  const base = w ? w.pearls - (w.vaultPearls ?? 0) : 0;
  return (
    <DeepResultFrame
      title={`${z.name} 결과`}
      headline={HEAD[r.end]}
      meta={`달물결 심해 · ★${z.star}+`}
      tone={r.end === "died" ? "lose" : r.end === "quit" ? "quit" : "win"}
      error={r.error ?? null}
      cells={w ? [{ value: `+${fmt(w.tExp)}`, label: "초월 EXP" }, { value: `+${fmt(w.points)}`, label: "포인트" }, { value: `+${fmt(w.pearls)}`, label: "심해 진주" }] : null}
      notes={
        w ? (
          <>
            {(w.vaultPearls ?? 0) > 0 && <p className={ui.hint}>성과급 보관실 진주 +{fmt(w.vaultPearls!)} (층 진주 +{fmt(base)})</p>}
            {w.points < w.pointsRaw && <p className={ui.hint}>포인트를 더 받을 수 없어서 {w.pointsRaw}P 중 {w.points}P만 받았어요.</p>}
            {w.tLevels > 0 && (
              <p className={rs.levelUp} role="status">
                초월 레벨 업! ★{50 + w.tLevel}
              </p>
            )}
          </>
        ) : null
      }
      stats={[
        ["깬 층", cleared ? <span title={names}>{cleared}</span> : "없음"],
        ["처치", `${fmt(r.kills)}마리`],
        ["걸린 시간", clock(r.durationMs)],
      ]}
      drops={w?.drops ?? []}
      dex={w}
      kills={r.killsBy}
      bossIds={SHIP_BOSSES}
    />
  );
}
