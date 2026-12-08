"use client";

import rs from "@/components/rpg/rpg.module.css";
import ui from "@/components/ui/ui.module.css";
import { DEEP_ZONES } from "@/lib/deep/rules";
import { isMateSpecies, MATE_FISH } from "@/lib/deep/mates";
import { DIVE_CHEST, DIVE_WARDEN, DIVE_WARDEN_O2 } from "@/lib/deep/diveRules";
import DeepResultFrame from "../DeepResultFrame";
import type { DeepResultEv } from "../types";

// 12/6 심해 잠수 결과 창 — 심해 공통 틀(game/deep/DeepResultFrame — 일반 사냥터 결과 창과 같은 배치)에 칸 내용만 넘긴다.
// 수면 도착 = 「잠수 정산」 (가방 전부) · 산소 0·쓰러짐·그만두기 = 「구조선이 끌어올렸어요」 (진주 절반 · 장비 절반 확률로 잃음 · 레이스에는 도달한 깊이 그대로)

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const clock = (ms: number) => {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

export default function DiveResult({ r }: { r: DeepResultEv }) {
  const w = r.reward;
  const z = DEEP_ZONES.dive;
  const d = r.dive!;
  const info = d.info;
  const surfaced = d.end === "surface";
  const bag = info?.bag;
  const lost = info ? info.gearGot.filter((g) => !info.gearKept.includes(g)).length : 0;
  const race =
    info?.raced && info.weekRank !== null
      ? `${info.weekRank}위${info.weekBest !== null && info.weekBest > d.depth ? ` (최고 ${fmt(info.weekBest)}m)` : ""}`
      : "기록 없음";
  return (
    <DeepResultFrame
      title={`${z.name} 결과`}
      headline={surfaced ? `수면 도착 · ${fmt(d.depth)}m 잠수 정산` : "구조선이 끌어올렸어요"}
      meta={`달물결 심해 · ★${z.star}+`}
      tone={surfaced ? "win" : "lose"}
      error={r.error ?? null}
      cells={w ? [{ value: `+${fmt(w.tExp)}`, label: "초월 EXP" }, { value: `+${fmt(w.points)}`, label: "포인트" }, { value: `+${fmt(w.pearls)}`, label: "심해 진주" }] : null}
      notes={
        <>
          {!surfaced && (
            <p className={rs.warn}>
              가방 진주·포인트 절반만 · 진주 {fmt(bag?.total ?? d.bag)} → {fmt(w?.pearls ?? 0)}{bag ? ` · 포인트 ${fmt(bag.points)} → ${fmt(w?.pointsRaw ?? 0)}` : ""}
              {lost > 0 ? ` · 잠수 장비 ${lost}개를 잃었어요` : ""} · 깊이 {fmt(d.depth)}m는 레이스에 그대로 올라가요
            </p>
          )}
          {surfaced && bag && (
            <p className={ui.hint}>
              내려간 깊이로 진주 {fmt(bag.depthPearls)} · 통로 {fmt(bag.gatePearls)}곳 진주 {fmt(bag.gatePearls)}
              {bag.chestPearls > 0 ? ` · 잠긴 보물 상자 진주 ${fmt(bag.chestPearls)}` : ""} · 포인트 {fmt(bag.points)}
            </p>
          )}
          {/* 12/6 수문장 처치마다 산소 +25 (서버가 깊이로 검사한 처치 수) */}
          {(info?.wardens ?? 0) > 0 && (
            <p className={ui.hint}>
              심해 수문장 {fmt(info!.wardens!)}마리 처치 · 산소 +{fmt(info!.wardens! * DIVE_WARDEN_O2)} (처치마다 +{DIVE_WARDEN_O2})
            </p>
          )}
          {w?.mate && isMateSpecies(w.mate.species) && (
            <p className={rs.levelUp} role="status">
              동료 물고기 「{MATE_FISH[w.mate.species].name}」 {w.mate.kind === "new" ? "새로 만났어요! (꾸미기 [펫] 칸)" : `· 이미 있어 비늘 +1 (비늘 ${fmt(w.mate.scales)})`}
            </p>
          )}
          {!surfaced && <p className={ui.hint}>산소가 0이 되기 전에 [↑ 올라가기]로 수면까지 올라와야 가방을 다 받아요.</p>}
          {w && w.tLevels > 0 && (
            <p className={rs.levelUp} role="status">
              초월 레벨 업! ★{50 + w.tLevel}
            </p>
          )}
        </>
      }
      stats={[
        ["최고 깊이", `${fmt(d.depth)}m`],
        ["처치", `${fmt(r.kills)}마리`],
        ["걸린 시간", clock(r.durationMs)],
        ["주간 레이스 심해 깊이", race],
      ]}
      drops={w?.drops ?? []}
      dex={w}
      kills={Object.fromEntries(Object.entries(r.killsBy ?? {}).filter(([id]) => id !== DIVE_CHEST))}
      bossIds={[DIVE_WARDEN]}
    />
  );
}
