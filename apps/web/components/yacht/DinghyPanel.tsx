"use client";

import { useEffect, useId, useState } from "react";
import { DINGHY_SAIL_LIMIT_MS, isDinghyBeachBerth } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import { meStore } from "@/lib/hooks/useMe";
import { RECLAIM_DAYS } from "@/lib/housing/catalog";
import { DINGHY_BERTH_NS, DINGHY_DESIGNS, YACHT_DYE_PART_NAME, DINGHY_DYE_PARTS, dinghyBerthLabel, dinghySlotNo, YACHT_DESIGN_INFO, YACHT_NAME_MAX, YACHT_MOVE_COOLDOWN_MS, type YachtDesignId } from "@/lib/yacht/catalog";
import { yachtApi } from "@/lib/yacht/client";
import type { MarinaYacht, MyYachtResponse, PublicYacht } from "@/lib/yacht/types";
import { LotCards, type LotCard } from "../housing/CampLotPicker";
import { fmt, PicCards, SaleForm, type PicCard } from "../housing/parts";
import styles from "../housing/housing.module.css";
import d from "../housing/caravanDesign.module.css";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { yachtPic } from "./yachtPic";
import YachtPicView from "./YachtPicView";
import YachtPaint from "./YachtPaint";
import { colorLabel, swatchStyle } from "@/lib/dye/look";

// 12/16 운영자 1인 쪽배 (기획 ~/Desktop/목요일작업/조각배_1216): 마리나 사무소 창의 지금 탭 안에 쪽배 카드로 (새 탭 없음 — 폰 탭 줄이 넘치지 않게).
//  [내 요트] 탭 아래 「쪽배」 카드: 쪽배가 없으면 분양 (쪽배 칸 1~4 고르기 → 디자인 3안 → 이름 + 분양받기), 있으면 이름·디자인 바꾸기·칸 옮기기.
//  칸 카드·디자인 고르기·이름·값 단추는 요트 분양 창과 같은 공용 조각 (LotCards · PicCards · SaleForm). 값은 서버 값표 그대로.
//  [둘러보기] 탭 아래 「쪽배 칸」 카드: DinghyBrowse.

const HOURS = Math.round(DINGHY_SAIL_LIMIT_MS / 3_600_000);
const shipName = (y: Pick<PublicYacht, "name" | "design">) => y.name || YACHT_DESIGN_INFO[y.design].name;

function Pic({ design, hull = null, accent = null }: { design: YachtDesignId; hull?: string | null; accent?: string | null }) {
  return (
    <span className={d.modelPic} aria-hidden="true">
      <YachtPicView design={design} tier={1} hull={hull} accent={accent} />
    </span>
  );
}

const designCards = (extra?: (id: YachtDesignId) => string): PicCard<YachtDesignId>[] =>
  DINGHY_DESIGNS.map((id) => ({ key: id, pic: <Pic design={id} />, name: YACHT_DESIGN_INFO[id].name, lines: ["혼자 타는 배 · 낚시 자리 1", ...(extra ? [extra(id)] : [])] }));

/** 쪽배 칸 카드 4장 (빈 칸은 값, 찬 칸은 주인) */
function slotCards(list: readonly MarinaYacht[], mineId: string | null, price: number | null, freePic: LotCard["pic"]): LotCard[] {
  const by = new Map(list.map((y) => [y.berth, y]));
  return DINGHY_BERTH_NS.map((n) => {
    const y = by.get(n);
    return {
      key: n,
      pic: y ? yachtPic(y.design, 1, y.hull, y.accent) : freePic,
      ...(y ? { node: <YachtPicView design={y.design} tier={1} hull={y.hull} accent={y.accent} /> } : {}),
      name: `쪽배 ${dinghySlotNo(n)}번 칸`,
      tag: isDinghyBeachBerth(n) ? "해변 쪽배 계류장" : "마리나 뒤 부잔교 동쪽 맨 아래",
      price: y ? null : price,
      status: y && y.id === mineId ? "내 쪽배" : y ? `${y.ownerName}의 배` : null,
      free: !y,
    };
  });
}

/** [내 요트] 탭 아래 쪽배 카드. smalls = 지금 채널 쪽배 칸의 배들 (marina 응답의 칸 11~14), onChanged = 분양·옮기기 뒤 마리나 다시 읽기 */
export function DinghyPanel({
  channel,
  smalls,
  hasYacht,
  onChanged,
  onHasDinghy,
}: {
  channel: number;
  smalls: readonly MarinaYacht[] | null;
  hasYacht: boolean;
  onChanged: () => void;
  /** 12/17 이 채널에 내 쪽배가 있는지 (요트 분양 막기용) */
  onHasDinghy?: (has: boolean) => void;
}) {
  const [my, setMy] = useState<MyYachtResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [design, setDesign] = useState<YachtDesignId>("skiff");
  const [slot, setSlot] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"design" | "name" | "move" | "paint" | null>(null);
  const fid = useId();
  const hasHere = my?.yacht?.ch === channel || (my?.fleet ?? []).some((f) => f.ch === channel);
  useEffect(() => onHasDinghy?.(hasHere), [hasHere, onHasDinghy]);

  useEffect(() => {
    let alive = true;
    yachtApi
      .myDinghy(channel)
      .then((r) => alive && setMy(r))
      .catch((e) => alive && setErr(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [channel]);

  async function act(run: () => Promise<MyYachtResponse>, ok: (r: MyYachtResponse) => string): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const r = await run();
      setMy(r);
      setMsg(ok(r));
      setMode(null);
      void meStore.refresh();
      onChanged();
      return true;
    } catch (e) {
      setMsg(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const y = my?.yacht ?? null;
  const list = smalls ?? [];
  const free = DINGHY_BERTH_NS.filter((n) => !list.some((x) => x.berth === n));
  const head = (
    <>
      <p className={styles.houseName}>쪽배</p>
      <p className={styles.muted}>
        혼자 타는 작은 배예요. 칸에서 [출항]을 누르면 바로 먼바다로 나가 노를 저어 어군을 찾고, 멈추면 그 자리에서 낚시해요. {HOURS}시간마다 마리나로 돌아오고, 돌아오기 5분 전에 [좀 더 머물기]로 {HOURS}시간 더 있을 수 있어요.
      </p>
      <p className={styles.tag}>쪽배는 채널마다 한 척씩 가질 수 있고, 다른 채널에 쪽배가 있으면 두 번째 배부터 분양가가 10배예요. 이 채널에 요트가 있으면 쪽배는 살 수 없어요. 친구는 태울 수 없고, 선장 보너스는 없어요.</p>
    </>
  );
  const status = (
    <p className={styles.notice} role="status">
      {msg}
    </p>
  );
  if (!my)
    return (
      <div className={styles.card}>
        {head}
        <p className={styles.muted}>{err ?? "쪽배 장부를 펴는 중…"}</p>
      </div>
    );

  // ── 분양 ── (12/17 운영자: 이 채널에 요트가 있으면 쪽배를 못 산다 — 서버도 같은 기준으로 거절)
  if (!y && hasYacht)
    return (
      <div className={styles.card}>
        {head}
        <p className={styles.error} role="note">
          이 채널에 요트가 있으면 쪽배는 살 수 없어요.
        </p>
      </div>
    );
  if (!y) {
    const price = my.prices.buy;
    const pick = slot !== null && free.includes(slot) ? slot : (free[0] ?? null);
    const short = my.points < price;
    return (
      <div className={styles.stack}>
        <div className={styles.card}>
          {head}
          {smalls === null ? (
            <p className={styles.muted}>칸을 살펴보는 중…</p>
          ) : (
            <LotCards label="쪽배 칸" cards={slotCards(list, null, price, yachtPic(design, 1, null, null))} value={pick} onChange={setSlot} points={my.points} disabled={busy} />
          )}
          <PicCards label="쪽배 디자인" value={design} onChange={setDesign} disabled={busy} cards={designCards()} />
          {pick !== null && (
            <p className={styles.points}>
              쪽배 {dinghySlotNo(pick)}번 칸 분양가 <strong>{fmt(price)}P</strong>
              {my.prices.buyExtra ? " (두 번째 배 10배)" : ""} · 내 포인트 <strong>{fmt(my.points)}P</strong>
            </p>
          )}
          {short && pick !== null && <p className={styles.error}>{fmt(price - my.points)}P 부족해요.</p>}
          {smalls !== null && pick === null && <p className={styles.error}>{channel}채널 쪽배 칸은 다 찼어요. 다른 채널에서 분양받아요.</p>}
        </div>
        {pick !== null && !short && (
          <SaleForm
            submit={`${channel}채널 쪽배 ${dinghySlotNo(pick)}번 칸 분양받기 (${fmt(price)}P)`}
            disabled={busy}
            warn={`${RECLAIM_DAYS}일 동안 접속하지 않으면 쪽배가 칸에서 빠져요. 쪽배 값은 100% 돌려드려요.`}
            onSubmit={() =>
              void act(
                () => yachtApi.buy(channel, pick, design, name.trim() || undefined, true),
                (r) => `분양을 축하해요! ${dinghyBerthLabel(r.yacht!.ch, r.yacht!.berth)}에 쪽배가 들어왔어요.`,
              )
            }
          >
            <label className={ui.field} htmlFor={`${fid}-name`}>
              <span className={ui.label}>
                배 이름 <span className={ui.counter}>{[...name].length}/{YACHT_NAME_MAX}</span>
              </span>
              <input id={`${fid}-name`} className={ui.input} value={name} maxLength={YACHT_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={`비우면 「${YACHT_DESIGN_INFO[design].name}」`} />
            </label>
          </SaleForm>
        )}
        {status}
      </div>
    );
  }

  // ── 내 쪽배 ──
  const fee = my.prices.design;
  const move = my.prices.move;
  const here = y.ch === channel;
  const target = slot !== null && free.includes(slot) ? slot : null;
  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        {head}
        <div className={styles.row}>
          <Pic design={y.design} hull={y.hull} accent={y.accent} />
          <div>
            <p className={styles.houseName}>{shipName(y)}</p>
            <p className={styles.small}>
              {dinghyBerthLabel(y.ch, y.berth)} · {YACHT_DESIGN_INFO[y.design].name} · 낸 값 {fmt(my.paid)}P
            </p>
          </div>
        </div>
        <div className={styles.row}>
          <button
            type="button"
            className={ui.button}
            onClick={() => {
              setDesign(y.design);
              setMode(mode === "design" ? null : "design");
            }}
            disabled={busy}
            aria-expanded={mode === "design"}
          >
            디자인 바꾸기
          </button>
          <button
            type="button"
            className={cx(ui.button, ui.quiet)}
            onClick={() => {
              setName(y.name);
              setMode(mode === "name" ? null : "name");
            }}
            aria-expanded={mode === "name"}
          >
            이름 바꾸기
          </button>
          {here && (
            <button type="button" className={cx(ui.button, ui.quiet)} onClick={() => setMode(mode === "move" ? null : "move")} disabled={busy} aria-expanded={mode === "move"}>
              칸 옮기기
            </button>
          )}
          <button type="button" className={cx(ui.button, ui.quiet)} onClick={() => setMode(mode === "paint" ? null : "paint")} disabled={busy} aria-expanded={mode === "paint"}>
            염색
          </button>
        </div>
        {!here && <p className={styles.small}>내 쪽배는 {y.ch}채널 마리나에 있어요. 그 채널에서 타고, 칸 옮기기도 그 채널에서 해요.</p>}
      </div>
      {mode === "design" && (
        <div className={styles.card}>
          <p className={styles.muted}>디자인을 바꾸면 쪽배 값의 10%({fmt(fee)}P)를 내요. 이름은 그대로예요.</p>
          <PicCards label="쪽배 디자인" value={design} onChange={setDesign} disabled={busy} cards={designCards((id) => (id === y.design ? "지금" : `${fmt(fee)}P`))} />
          <button
            type="button"
            className={cx(ui.button, ui.primary)}
            disabled={busy || design === y.design || my.points < fee}
            onClick={() => void act(() => yachtApi.design(y.ch, design, true), (r) => `${YACHT_DESIGN_INFO[r.yacht!.design].name}(으)로 바꿨어요.`)}
          >
            이 디자인으로 바꾸기 ({fmt(fee)}P){my.points < fee ? ` · ${fmt(fee - my.points)}P 부족해요` : ""}
          </button>
        </div>
      )}
      {mode === "name" && (
        <SaleForm submit="저장" disabled={busy || name.trim() === y.name} onSubmit={() => void act(() => yachtApi.name(y.ch, name.trim(), true), (r) => `배 이름을 「${shipName(r.yacht!)}」(으)로 바꿨어요.`)}>
          <label className={ui.field} htmlFor={`${fid}-rename`}>
            <span className={ui.label}>
              배 이름 <span className={ui.counter}>{[...name].length}/{YACHT_NAME_MAX}</span>
            </span>
            <input id={`${fid}-rename`} className={ui.input} value={name} maxLength={YACHT_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={`비우면 「${YACHT_DESIGN_INFO[y.design].name}」`} />
          </label>
        </SaleForm>
      )}
      {/* 12/16 운영자 「쪽배 염색 허용」: 요트와 같은 염색권 (대상 dinghy:hull·dinghy:accent) · 기본색 되돌리기 150P */}
      {mode === "paint" && (
        <div className={styles.card}>
          <ul className={styles.list} aria-label="쪽배 색">
            {DINGHY_DYE_PARTS.map((p) => (
              <li key={p} className={styles.row} style={{ alignItems: "center" }}>
                <span className={d.chip} style={y[p] ? swatchStyle(y[p]!) : { background: "linear-gradient(135deg, #c99a62 50%, #3aa8a8 50%)" }} aria-hidden="true" />
                <span className={styles.small} style={{ flex: 1 }}>
                  {YACHT_DYE_PART_NAME[p]} · {y[p] ? colorLabel(y[p]!) : "디자인 기본색"}
                </span>
                {y[p] && (
                  <button type="button" className={ui.button} disabled={busy} onClick={() => void act(() => yachtApi.resetDye(y.ch, p, true), () => `${YACHT_DYE_PART_NAME[p]}를 기본색으로 되돌렸어요.`)}>
                    기본색 ({fmt(my.prices.dyeReset)}P)
                  </button>
                )}
              </li>
            ))}
          </ul>
          <YachtPaint yacht={y} dinghy onPainted={() => void yachtApi.myDinghy(channel).then(setMy)} />
        </div>
      )}
      {mode === "move" && move && (
        <div className={styles.card}>
          <p className={styles.muted}>
            같은 채널의 빈 쪽배 칸으로만 옮겨요. 이전비 {fmt(move.fee)}P · {Math.round(YACHT_MOVE_COOLDOWN_MS / 86_400_000)}일에 한 번.
          </p>
          {move.readyAt > 0 ? (
            <p className={styles.error}>{new Date(move.readyAt).toLocaleString("ko-KR")} 뒤에 다시 옮길 수 있어요.</p>
          ) : (
            <>
              <LotCards label="옮길 쪽배 칸" cards={slotCards(list, y.id, move.fee, yachtPic(y.design, 1, null, null))} value={target} onChange={setSlot} points={my.points} disabled={busy} />
              <button
                type="button"
                className={cx(ui.button, ui.primary)}
                disabled={busy || target === null || my.points < move.fee}
                onClick={() => target !== null && void act(() => yachtApi.move(y.ch, y.ch, target, true), (r) => `옮겼어요! 이제 ${dinghyBerthLabel(r.yacht!.ch, r.yacht!.berth)}에 정박해 있어요. (${fmt(move.fee)}P)`)}
              >
                {target === null ? "빈 쪽배 칸을 골라 주세요" : `쪽배 ${dinghySlotNo(target)}번 칸으로 옮기기 (${fmt(move.fee)}P)`}
              </button>
            </>
          )}
        </div>
      )}
      {status}
    </div>
  );
}

/** [둘러보기] 탭 아래: 지금 채널 쪽배 칸 (마리나 4 · 해변 계류장 4) */
export function DinghyBrowse({ channel, smalls }: { channel: number; smalls: readonly MarinaYacht[] | null }) {
  if (!smalls) return null;
  return smalls.length === 0 ? (
    <p className={styles.muted}>{channel}채널 쪽배 칸은 아직 비어 있어요.</p>
  ) : (
    <PicCards
      label={`${channel}채널 마리나의 쪽배`}
      value={null}
      cards={smalls.map((x) => ({ key: x.id, pic: <Pic design={x.design} hull={x.hull} accent={x.accent} />, name: shipName(x), lines: [`쪽배 ${dinghySlotNo(x.berth)}번 칸 · ${x.ownerName}`, YACHT_DESIGN_INFO[x.design].name] }))}
    />
  );
}
