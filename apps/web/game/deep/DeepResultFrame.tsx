"use client";

import { useEffect, useState, type ReactNode } from "react";
import { TranscendBar } from "@/components/rpg/Endgame";
import RpgIcon from "@/components/rpg/RpgIcon";
import { SetDropChip } from "@/components/rpg/SetGearBag";
import { gearGrade } from "@/components/rpg/gear";
import rs from "@/components/rpg/rpg.module.css";
import { cx } from "@/components/ui/cx";
import Dialog from "@/components/ui/Dialog";
import ItemIcon from "@/components/ui/ItemIcon";
import ui from "@/components/ui/ui.module.css";
import { gearById, MONSTERS, potionById, type MonsterId } from "@/lib/rpg/catalog";
import { rpgApi } from "@/lib/rpg/client";
import type { Drop, RpgView } from "@/lib/rpg/types";
import { itemById } from "@tomb/protocol";
import { bridge } from "../bridge";
import { DEEP_SET_INDEX } from "@/lib/deep/diveGear";
import { itemOfSpec, sgName } from "@/lib/rpg/setGear";
import { deepCosText, type DeepCosDrop } from "@/lib/deep/cosRules";
import { dexGainText } from "@/components/forage/autoToast";
import type { DexGain } from "@/lib/forage/types";

// 12/6 달물결 심해 결과 창 공통 틀 — 운영자 「모든 사냥터 UI는 기존이랑 같아야」: 일반 사냥터 결과 창(components/rpg/HuntLobby ResultView)과 같은 배치.
//   제목 큰 글 · 보상 세 칸 · (안내 줄) · 판 기록 칸 · [주운 것 | 잡은 몬스터] 두 칸 · 초월 EXP 막대 · 아래 버튼 셋 [한 판 더]·[행선지로]·[바닷가로 나가기]
// 유람선·산호 미로·심해 잠수·결재권자는 칸 내용만 넘긴다 (cells · stats · notes · drops · kills · bossIds). 버튼은 deep:retry · 행선지 창 · deep:exit

export type DeepResultCell = { value: string; label: string };
export type DeepResultFrameProps = {
  /** 창 제목 (「침몰한 회사 유람선 결과」) */
  title: string;
  /** 큰 글 (「회식이 끝났어요!」) · 그 아래 작은 글 */
  headline: string;
  meta: string;
  tone: "win" | "lose" | "quit";
  /** 서버에 못 보냈다 (보상 칸 대신 빨간 글) */
  error?: string | null;
  /** 보상 세 칸 (일반 사냥터: EXP · 포인트 · 처치 점수 자리) */
  cells?: readonly DeepResultCell[] | null;
  /** 보상 칸 아래 안내·경고 줄 */
  notes?: ReactNode;
  /** 판 기록 칸 [이름, 값] (일반 사냥터: 웨이브 · 처치 · 걸린 시간 · 먹은 포션 자리) */
  stats: readonly (readonly [string, ReactNode])[];
  drops: readonly Drop[];
  /** 몬스터별 처치 (「잡은 몬스터」 칸) · 우두머리 표시할 몬스터 */
  kills?: Partial<Record<string, number>>;
  bossIds?: readonly string[];
  /** 12/7 몬스터 도감 「달물결 심해」에 처음 올린 몬스터 · 처음 등록 보상 (판 보상 그대로 넘긴다 — 일반 사냥 결과 창의 한 줄과 같다) */
  dex?: { newMobs?: string[]; dexReward?: DexGain } | null;
  /** [한 판 더] 글 (남은 보상 판이 없으면 「한 판 더 (초월 경험치 절반)」 등) */
  retryLabel?: string;
};

function DropChip({ d }: { d: Drop }) {
  if (d.kind === "set" || d.kind === "mat") return <SetDropChip d={d} />;
  if (d.kind === "cosmetic")
    return (
      <span className={rs.drop}>
        <ItemIcon itemId={d.id} size={32} />
        <span>
          {itemById(d.id)?.name ?? d.id}
          {d.days ? ` · ${d.days}일` : ""}
        </span>
      </span>
    );
  const gear = d.kind === "gear" ? gearById(d.id) : undefined;
  const def = gear ?? potionById(d.id);
  return (
    <span className={rs.drop} style={gear ? { borderColor: gearGrade(gear).color } : undefined}>
      {def ? <RpgIcon art={def.art} size={32} /> : <span className={rs.slotEmpty} aria-hidden="true" />}
      <span>
        {def?.name ?? d.id}
        {d.qty > 1 && ` ×${d.qty}`}
      </span>
    </span>
  );
}

/** 행선지 창으로 돌아가기: 판을 닫고 바닷가 정류장에서 행선지 창을 다시 연다 */
const toPicker = () => {
  bridge.emit("deep:exit");
  setTimeout(() => bridge.emit("deep:open"), 350);
};

export default function DeepResultFrame(p: DeepResultFrameProps) {
  // 12/6 잡화점 코디 (기간제): 칩 + 글 한 줄 · 영구로 가져 진주가 된 것은 글만 (lib/deep/cosRules)
  const cosLines = (p.drops as readonly DeepCosDrop[]).filter((d) => d.kind === "cosmetic" && (!!d.days || !!d.alt));
  const chips = [...(p.drops as readonly DeepCosDrop[])].filter((d) => !(d.kind === "cosmetic" && d.alt)).sort((a, b) => Number(b.kind === "cosmetic") - Number(a.kind === "cosmetic"));
  // 초월 EXP 막대 (일반 사냥터 결과 창 아래와 같은 TranscendBar — 판 끝 뒤 캐릭터 한 번 읽기)
  const [view, setView] = useState<RpgView | null>(null);
  useEffect(() => {
    let live = true;
    rpgApi
      .view()
      .then((v) => live && setView(v))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const kills = (Object.entries(p.kills ?? {}) as [string, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const c = view?.character;
  return (
    <Dialog className={rs.huntResult} fitHeight title={p.title} onClose={() => bridge.emit("deep:exit")}>
      <div className={rs.resultFill}>
        <div className={rs.resultMain}>
          <header className={rs.resultHead} data-tone={p.tone}>
            <p className={rs.resultBig}>{p.headline}</p>
            <p className={rs.meta}>{p.meta}</p>
          </header>
          {p.error ? (
            <p className={ui.error} role="alert">
              기록을 보내지 못했어요: {p.error}
            </p>
          ) : p.cells?.length ? (
            <div className={rs.rewards}>
              {p.cells.map((x) => (
                <div key={x.label}>
                  <strong>{x.value}</strong>
                  {x.label}
                </div>
              ))}
            </div>
          ) : null}
          {p.notes}
          {/* 12/7 몬스터 도감에 처음 등록한 심해 몬스터 (components/rpg/HuntLobby 결과 창과 같은 줄) */}
          {p.dex?.newMobs && p.dex.newMobs.length > 0 && (
            <p className={ui.hint} role="status">
              새 몬스터 {p.dex.newMobs.length}종을 도감에 올렸어요 ({p.dex.newMobs.map((id) => MONSTERS[id as MonsterId]?.name ?? id).join(", ")}).{" "}
              {dexGainText(p.dex.dexReward)}
            </p>
          )}
          <dl className={rs.runStats}>
            {p.stats.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className={rs.resultCols}>
            <section className={rs.resultBox} aria-label="주운 것">
              <h3 className={rs.resultBoxTitle}>주운 것</h3>
              {/* 12/6 잠수 장비 「심해 출장 패키지」가 나왔으면 따로 한 줄 (심해 네 곳 모두 — lib/deep/diveGear) */}
              {deepGearNames(p.drops).length > 0 && (
                <p className={rs.meta} style={{ color: "#5fd0e0", fontWeight: 700 }}>
                  잠수 장비 획득 · {deepGearNames(p.drops).join(", ")}
                </p>
              )}
              {cosLines.map((d, i) => (
                <p key={`cos${i}`} className={rs.meta} style={{ color: "#ffd27a", fontWeight: 700 }}>
                  {deepCosText(d)}
                </p>
              ))}
              {chips.length ? (
                <div className={rs.drops}>
                  {chips.map((d, i) => (
                    <DropChip key={i} d={d} />
                  ))}
                </div>
              ) : cosLines.length ? null : (
                <p className={rs.meta}>주운 것이 없어요</p>
              )}
            </section>
            {kills.length > 0 && (
              <section className={rs.resultBox} aria-label="잡은 몬스터">
                <h3 className={rs.resultBoxTitle}>잡은 몬스터</h3>
                <ul className={rs.killList}>
                  {kills.map(([id, n]) => (
                    <li key={id}>
                      <span>
                        {MONSTERS[id as MonsterId]?.name ?? id}
                        {p.bossIds?.includes(id) && <b className={rs.bossTag}>우두머리</b>}
                      </span>
                      <span>×{n}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          {view && c && view.endgame && (
            <div className={rs.resultProgress}>
              <TranscendBar tLevel={c.tLevel} tExp={c.tExp} eg={view.endgame} />
            </div>
          )}
        </div>
        <div className={cx(rs.buttons, rs.resultDock)}>
          <button type="button" className={cx(ui.button, ui.primary, rs.start)} onClick={() => bridge.emit("deep:retry")}>
            {p.retryLabel ?? "한 판 더"}
          </button>
          <button type="button" className={ui.button} onClick={toPicker}>
            행선지로
          </button>
          <button type="button" className={cx(ui.button, ui.quiet)} onClick={() => bridge.emit("deep:exit")}>
            바닷가로 나가기
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** 12/6 결과 드롭 중 잠수 장비 이름 (세트 순번 DEEP_SET_INDEX) */
function deepGearNames(drops: readonly Drop[]): string[] {
  return drops.flatMap((d) => {
    if (d.kind !== "set") return [];
    const it = itemOfSpec(d.id, 0);
    return it && it.s === DEEP_SET_INDEX ? [sgName(it)] : [];
  });
}
