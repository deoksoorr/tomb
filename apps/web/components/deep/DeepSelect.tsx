"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트 */
import { useEffect, useMemo, useState } from "react";
import { bridge } from "@/game/bridge";
import { deepApi } from "@/game/deep/api";
import { playDeep } from "@/game/deep/deepAudio";
import { errorMessage } from "@/lib/api";
import { deepLockText, type DeepZoneId } from "@/lib/deep/rules";
import type { DeepStatusResponse, DeepZoneView } from "@/lib/deep/service";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import { deepCardArt } from "./deepCardArt";
import s from "./DeepSelect.module.css";

// 12/5 심해 행선지 창 (바닷가 잠수 정류장 발판 위 E → 바닷가 화면 위에 뜬다 — 시안 select).
// 카드 4장: 사냥터 그림 · 입장 ★(12/6 네 곳 모두 초월 ★51) · 판 길이 · 주간 레이스 내 순위 · 대표 보상 (12/6 강점 배지 + 강점 줄 강조).
// 초월 전(★50)이면 잠긴 채 (「초월(★51)부터 들어가요」), 1단계에서 아직 안 연 곳은 「준비 중」. 고르고 [잠수 시작] → 잠수종 타고 내려간다 (deep:enter).
// 창 틀은 게임 표준 창(Dialog), 카드는 사냥터 고르기 카드처럼 그림 위·글 아래.

const PICK_SND = { ship: "st:pick-ship", maze: "st:pick-coral", dive: "st:pick-dive", boss: "st:pick-trench" } as const;
/** 12/6 카드 소개 한 줄 (이야기 + 하는 법) */
const INTRO: Record<DeepZoneId, string> = {
  ship: "워크숍 가다 가라앉은 배. 물이 차기 전에 밸브를 돌려요",
  maze: "앞이 안 보이는 미로에서 거점 세 곳을 지켜요",
  dive: "산소가 떨어지기 전에 어디까지 내려갈까요",
  boss: "5분 동안 버티며 피해를 겨뤄요",
};
const DOT: Record<DeepZoneView["rewards"][number]["kind"], string> = { pearl: s.dPearl, exp: s.dExp, gear: s.dGear, seal: s.dSeal, point: s.dPoint, mat: s.dMat, cos: s.dCos };

function Card({ z, star, picked, onPick }: { z: DeepZoneView; star: number; picked: boolean; onPick: () => void }) {
  const locked = !z.unlocked;
  // 창은 게임이 뜬 뒤에만 열린다 (브라우저) — 그림은 모듈에 담아 두어 한 번만 그린다
  const art = useMemo(() => deepCardArt(z.id, locked), [z.id, locked]);
  const usable = !locked && z.open;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      aria-disabled={!usable}
      aria-label={`${z.name}${locked ? ` (${deepLockText()} — 내 ★${star})` : !z.open ? " (준비 중)" : ""}`}
      className={cx(s.card, picked && s.picked, locked && s.locked, !z.open && !locked && s.soon)}
      onClick={onPick}
      title={locked ? `${deepLockText()} (내 ★${star})` : !z.open ? "다음 차례에 열어요" : undefined}
    >
      <span className={s.art}>
        {art && <img src={art} alt="" width={240} height={110} />}
        {locked && <span className={s.lockTag}>★{z.star}부터</span>}
        {!locked && !z.open && <span className={s.soonTag}>준비 중</span>}
      </span>
      <span className={s.name}>{z.name}</span>
      <span className={s.intro}>{INTRO[z.id]}</span>
      <span className={s.rows}>
        <span>
          입장 <b className={locked ? s.red : s.gold}>★{z.star}+</b>
        </span>
        <span>
          판 길이 <b>{z.len}</b>
        </span>
        <span>
          주간 레이스 <b className={z.race ? s.gold : s.dim}>{z.race ? `「${z.race}」${z.weekRank ? ` ${z.weekRank}위` : ""}` : "없음"}</b>
        </span>
      </span>
      {/* 12/6 강점 배지: 「대표 보상」 제목 줄 오른쪽 (카드 높이를 늘리지 않게) · 강점 줄은 강조색 */}
      <span className={s.rk}>
        <span className={s.rkT}>대표 보상</span>
        <span className={s.edge}>강점 · {z.edge}</span>
      </span>
      <span className={s.rewards}>
        {z.rewards.map((r) => (
          <span key={r.text} className={r.hi ? s.hi : undefined}>
            <i className={DOT[r.kind]} />
            {r.text}
          </span>
        ))}
      </span>
    </button>
  );
}

/**
 * 12/6 운영자 「심해 행선지 창도 사냥터처럼 장비·능력치·스킬을 맞출 수 있게」: 카드 4장 + [잠수 시작] 본문만 따로 —
 * 사냥터 창(components/rpg/HuntLobby mode="deep")의 [출발] 탭 자리에 들어간다. onGo = 잠수를 시작했다 (창을 닫는다)
 */
export function DeepPicker({ onGo }: { onGo: () => void }) {
  const [st, setSt] = useState<DeepStatusResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<DeepZoneId | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    playDeep("st:open");
    let live = true;
    deepApi
      .status()
      .then((r) => {
        if (!live) return;
        setSt(r);
        // 들어갈 수 있는 곳이 하나뿐이면 미리 골라 둔다
        const ok = r.zones.filter((z) => z.unlocked && z.open);
        if (ok.length === 1) setPick(ok[0].id);
      })
      .catch((e) => live && setErr(errorMessage(e)));
    return () => {
      live = false;
    };
  }, []);
  const cur = st?.zones.find((z) => z.id === pick) ?? null;
  const choose = (z: DeepZoneView) => {
    if (!z.unlocked) {
      setNote(`${deepLockText()} (내 ★${st?.star ?? 50})`);
      return;
    }
    if (!z.open) {
      setNote(`${z.name}은 다음 차례에 열어요`);
      return;
    }
    setNote(null);
    setPick(z.id);
    playDeep(PICK_SND[z.id]);
  };
  const go = () => {
    if (!cur) return;
    bridge.emit("deep:enter", { zone: cur.id });
    onGo();
  };
  return (
    <div className={s.wrap}>
      <p className={s.lead}>
        <span>잠수 정류장 · 오늘 갈 곳을 골라요</span>
        {st && (
          <b className={s.me}>
            내 ★{st.star} · 진주 {st.pearls.toLocaleString("ko-KR")}
          </b>
        )}
      </p>
      {err && <p className={s.err}>{err}</p>}
      {!st && !err && <p className={s.loading}>정류장 시간표를 보는 중…</p>}
      {st && (
        <div className={s.cards} role="radiogroup" aria-label="심해 행선지">
          {st.zones.map((z) => (
            <Card key={z.id} z={z} star={st.star} picked={pick === z.id} onPick={() => choose(z)} />
          ))}
        </div>
      )}
      <div className={s.bar}>
        <p className={s.sum} aria-live="polite">
          {note ?? (cur ? `고른 곳: ${cur.name} · ★${cur.star}+ · ${cur.len}` : "카드를 골라 주세요")}
        </p>
        <button type="button" className={s.go} disabled={!cur} onClick={go}>
          잠수 시작
        </button>
      </div>
    </div>
  );
}

/** 12/5 옛 창 (따로 띄울 때 — 지금은 사냥터 창 심해 모드가 쓴다) */
export default function DeepSelect({ onClose }: { onClose: () => void }) {
  return (
    <Dialog className={s.dialog} fitHeight title="심해 행선지" onClose={onClose}>
      <DeepPicker onGo={onClose} />
    </Dialog>
  );
}
