"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { CORAL_ARROW, CORAL_BOSS, CORAL_GRACE_SEC, CORAL_HOLD_SEC, CORAL_POINT_NAMES, CORAL_POINTS, CORAL_RIDE_PCT } from "@/lib/deep/coralRules";
import { DEEP_ZONES } from "@/lib/deep/rules";
import ui from "@/components/ui/ui.module.css";
import rs from "@/components/rpg/rpg.module.css";
import { MATE_FISH } from "@/lib/deep/mates";
import ds from "../deep.module.css";
import DeepResultFrame from "../DeepResultFrame";
import type { DeepResultEv } from "../types";
import { CORAL_BOSS_AT, CORAL_BOSS_ROOM, CORAL_H, CORAL_PTS, CORAL_W, NX, NY, TILE } from "./coralMap";
import { coralMini } from "./miniStore";
import { CORAL_TO, type CoralHud } from "./types";
import s from "./coral.module.css";

// 12/5 산호 미로 오버레이 조각 (DeepOverlay가 산호 미로 판일 때 끼운다):
//  일반 사냥터 HUD(RunHud — 왼쪽 위 사냥 정보·능력치·키 안내·멈춤·단축 칸·보스 막대)는 그대로 두고, 빈 자리(오른쪽 위)에 같은 칸 모양으로
//  산호 미로 판 (시안 maze.mp4 — 작은 지도 · 거점 n/3 · 방어 남은 초 · 물살 화살표 · 「물살 타면 이동 +15% · 거스르면 −15%」 · 남은 시간 막대)만 덧붙인다.
//  원 밖 경고 띠 · 먹물 표시, 폰은 칩 하나(눌러서 펼치기), 결과 창.

export const coralCaption = s.caption;
export const coralBanner = s.banner;

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const clock = (ms: number) => {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/**
 * 작은 지도 (운영자 「가 본 곳만 밝혀지게」): 가 본 칸만 미로 길이 보이고, 나머지는 어둡다.
 * 거점 A·B·C와 대왕문어 방은 처음부터 표시 (어디로 가야 하는지는 알고, 가는 길은 찾아야 한다). 무너진 통로는 붉게
 */
function MiniMap({ hud, className, w = 120, h = 92 }: { hud: CoralHud; className: string; w?: number; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const m = coralMini.maze;
    const seen = coralMini.seen;
    if (!cv || !m || !seen) return;
    const c = cv.getContext("2d");
    if (!c) return;
    const sx = w / CORAL_W;
    const sy = h / CORAL_H;
    c.fillStyle = "#0a141c";
    c.fillRect(0, 0, w, h);
    for (let ty = 0; ty < NY; ty++)
      for (let tx = 0; tx < NX; tx++) {
        if (!seen[ty * NX + tx]) continue;
        c.fillStyle = m.openAt(tx, ty) ? "#3a8a96" : "#3a2a58";
        c.fillRect(tx * TILE * sx, ty * TILE * sy, Math.ceil(TILE * sx), Math.ceil(TILE * sy));
      }
    if (hud.collapsed >= 0 && hud.collapsed < m.loops.length) {
      const b = m.loopRect(hud.collapsed);
      c.fillStyle = "#e85a4a";
      c.fillRect(b.x0 * sx - 1, b.y0 * sy - 1, TILE * sx + 2, TILE * sy + 2);
    }
    // 대왕문어 방 테두리 (마지막 거점 다음)
    if (hud.phase === "bossGo" || hud.phase === "boss") {
      c.strokeStyle = "#ff5aa8";
      c.lineWidth = 1;
      c.strokeRect(CORAL_BOSS_ROOM.x0 * sx, CORAL_BOSS_ROOM.y0 * sy, (CORAL_BOSS_ROOM.x1 - CORAL_BOSS_ROOM.x0) * sx, (CORAL_BOSS_ROOM.y1 - CORAL_BOSS_ROOM.y0) * sy);
      // 대왕문어 점은 깜빡인다 (어디로 가야 하는지)
      const on = Math.floor(Date.now() / 300) % 2 === 0;
      c.fillStyle = on ? "#ff5aa8" : "#ffd0e8";
      c.beginPath();
      c.arc(CORAL_BOSS_AT.x * sx, CORAL_BOSS_AT.y * sy, on ? 4.5 : 3, 0, Math.PI * 2);
      c.fill();
    }
    CORAL_PTS.forEach((p, i) => {
      const done = i < hud.held;
      const cur = i === hud.point;
      c.fillStyle = done ? "#3ac88a" : cur ? "#ffd84a" : "#e8706a";
      c.beginPath();
      c.arc(p.x * sx, p.y * sy, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#141218";
      c.stroke();
      c.fillStyle = "#141218";
      c.font = "bold 7px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(CORAL_POINT_NAMES[i], p.x * sx, p.y * sy + 0.5);
    });
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(hud.me[0] * w, hud.me[1] * h, 2.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#141218";
    c.lineWidth = 0.8;
    c.stroke();
  });
  return <canvas ref={ref} className={className} width={w} height={h} aria-hidden="true" />;
}

function outText(h: CoralHud): { text: string; hot: boolean } | null {
  if (h.phase !== "hold" || h.outMs <= 0) return null;
  const left = CORAL_GRACE_SEC * 1000 - h.outMs;
  if (left > 0) return { text: `원 밖! ${(left / 1000).toFixed(1)}초 뒤부터 줄어요`, hot: false };
  if (h.prog <= 0) return { text: "원 밖! 원 안으로 들어가야 다시 차요", hot: true };
  return { text: h.monOnly ? "원 안에 몬스터만 있어요 · 초당 −4초" : "원 밖 · 초당 −2초씩 줄어요", hot: true };
}

export function CoralPanel({ phone }: { phone: boolean }) {
  const [hud, setHud] = useState<CoralHud | null>(null);
  const [open, setOpen] = useState(false);
  useBridgeEvent("deep:coral", setHud);
  if (!hud) return null;
  const left = Math.max(0, CORAL_HOLD_SEC - hud.prog);
  const out = outText(hud);
  const name = hud.point >= 0 ? CORAL_POINT_NAMES[hud.point] : "";
  const decay = !!out?.hot;
  const ink = hud.inkMs > 0 ? <p className={s.ink}>먹물: 시야 좁아짐 {(hud.inkMs / 1000).toFixed(1)}초</p> : null;
  const warnEl = out ? <p className={cx(s.out, out.hot && s.hot)}>{out.text}</p> : null;
  if (phone) {
    // 폰은 칩 하나 (맵 위에 따로 뜨는 경고 없이 — 원 밖·먹물도 칩 글자와 테두리 색으로)
    const chip = (() => {
      if (out) return out.text;
      if (hud.inkMs > 0) return `먹물: 시야 좁아짐 ${(hud.inkMs / 1000).toFixed(1)}초`;
      if (hud.warn) return `물살 ${CORAL_ARROW[hud.dir]} · 3초 뒤 ${CORAL_ARROW[hud.next]} ${CORAL_TO[hud.next]}으로`;
      if (hud.phase === "hold") return `거점 ${name} · 남은 ${Math.ceil(left)}초 · 물살 ${CORAL_ARROW[hud.dir]}`;
      if (hud.phase === "go") return `거점 ${name}로 · ${hud.held}/3 · 물살 ${CORAL_ARROW[hud.dir]}`;
      if (hud.phase === "done") return "산호 미로 다 깸!";
      return `대왕문어 · 물살 ${CORAL_ARROW[hud.dir]}`;
    })();
    return (
      <>
        <div className={cx(ds.phWrap, s.phWrap)}>
          <button type="button" className={cx(ds.phChip, s.chip, (hud.warn || (out && !out.hot)) && s.warnChip, decay && s.hotChip)} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {chip} {open ? "▴" : "▾"}
          </button>
          {/* 12/6 운영자: 펼치면 작은 지도만 칩 바로 밑에 작게 (화면 높이 25% 안 — 가운데 캐릭터·거점 원을 가리지 않게). 3차: 칩·지도 모두 멈춤 버튼 바로 밑 오른쪽 */}
          {open && (
            // 대왕문어 판엔 위에 보스 체력 막대(사냥 HUD)가 칩 바로 밑 줄에 있다 → 펼친 지도는 그 막대 밑으로 (겹치지 않게)
            <div className={cx(s.sheet, s.phMapBox, (hud.phase === "boss" || hud.phase === "bossGo") && s.phMapBelowBoss)}>
              <MiniMap hud={hud} className={s.phMini} w={132} h={101} />
            </div>
          )}
        </div>
      </>
    );
  }
  return (
    <>
      <div className={s.panel} role="status" aria-label="산호 미로">
        <p className={s.head}>
          <b>산호 미로</b>
          <span>
            전체 <b>{clock(hud.leftMs)}</b>
          </span>
        </p>
        <div className={s.body}>
          <MiniMap hud={hud} className={s.mini} />
          <dl className={s.rows}>
            <div>
              <dt>거점</dt>
              <dd className={cx(s.big, hud.held >= CORAL_POINTS && s.done)}>
                {hud.held}/3{hud.held >= CORAL_POINTS ? " ✓" : ""}
              </dd>
            </div>
            {hud.phase === "boss" || hud.phase === "bossGo" || hud.phase === "done" ? (
              <div>
                <dt>보스</dt>
                <dd className={s.bossName}>{hud.phase === "done" ? "처치 ✓" : "대왕문어"}</dd>
              </div>
            ) : (
              <div>
                <dt>방어</dt>
                <dd className={s.big}>{hud.phase === "hold" ? `${Math.ceil(left)}초` : "—"}</dd>
              </div>
            )}
            <div>
              <dt>물살</dt>
              {/* 지금 밀리는 쪽 (바뀌기 3초 전엔 「지금 → 곧」 — 판 위 줄기·화살표는 늘 지금 쪽) */}
              <dd className={s.arrow} aria-label={hud.warn ? `물살 ${CORAL_TO[hud.dir]}으로, 곧 ${CORAL_TO[hud.next]}으로` : `물살 ${CORAL_TO[hud.dir]}으로`}>
                {CORAL_ARROW[hud.dir]}
                {hud.warn && <small className={s.warn}> 곧 {CORAL_ARROW[hud.next]}</small>}
              </dd>
            </div>
          </dl>
        </div>
        <p className={s.rule}>물살 타면 이동 +{CORAL_RIDE_PCT}% · 거스르면 −{CORAL_RIDE_PCT}%</p>
        {hud.phase === "hold" && (
          <>
            <div className={cx(s.bar, decay && s.decay)}>
              <i style={{ width: `${(left / CORAL_HOLD_SEC) * 100}%` }} />
            </div>
            <p className={cx(s.status, out && s.hot)}>{out ? out.text : `방어 남은 시간 · 거점 ${name}`}</p>
          </>
        )}
        {hud.phase !== "hold" && <p className={s.status}>{hud.warn ? `3초 뒤 물살이 바뀌어요 · ${CORAL_TO[hud.next]}으로` : hud.goal}</p>}
      </div>
      {warnEl}
      {ink}
    </>
  );
}

const END_TITLE: Record<DeepResultEv["end"], string> = {
  clear: "산호 미로를 다 깼어요! 물살이 잔잔해졌어요",
  died: "산호 사이에서 쓰러졌어요",
  time: "시간이 다 됐어요",
  quit: "그만두고 올라왔어요",
};

/**
 * 산호 미로 결과 창 — 심해 공통 틀(game/deep/DeepResultFrame — 일반 사냥터 결과 창과 같은 배치)에 칸 내용만 넘긴다.
 * 산호 미로에만 있는 것: 심해 진주(보상 칸) · 지킨 거점·대왕문어(판 기록 칸) · 동료 물고기(안내 줄)
 */
export function CoralResult({ r }: { r: DeepResultEv }) {
  const w = r.reward;
  const z = DEEP_ZONES.maze;
  const held = CORAL_POINT_NAMES.slice(0, r.floors).join("·");
  return (
    <DeepResultFrame
      title={`${z.name} 결과`}
      headline={END_TITLE[r.end]}
      meta={`달물결 심해 · ★${z.star}+${r.end === "clear" ? "" : " · 지킨 거점까지 받아요"}`}
      tone={r.end === "died" ? "lose" : r.end === "quit" ? "quit" : "win"}
      error={r.error ?? null}
      cells={w ? [{ value: `+${fmt(w.tExp)}`, label: "초월 EXP" }, { value: `+${fmt(w.points)}`, label: "포인트" }, { value: `+${fmt(w.pearls)}`, label: "심해 진주" }] : null}
      notes={
        w ? (
          <>
            {w.mate && (
              <p className={rs.levelUp} role="status">
                {w.mate.kind === "new" ? `동료 물고기 「${MATE_FISH[w.mate.species].name}」를 만났어요! 꾸미기 [펫] 칸에서 데리고 다닐 수 있어요.` : `동료 물고기 「${MATE_FISH[w.mate.species].name}」 비늘 +1 (가진 비늘 ${fmt(w.mate.scales)}개)`}
              </p>
            )}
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
        ["지킨 거점", held ? `${held}${r.end === "clear" ? " · 대왕문어" : ""}` : "없음"],
        ["처치", `${fmt(r.kills)}마리`],
        ["걸린 시간", clock(r.durationMs)],
      ]}
      drops={w?.drops ?? []}
      dex={w}
      kills={r.killsBy}
      bossIds={[CORAL_BOSS]}
    />
  );
}
