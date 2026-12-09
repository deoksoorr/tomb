"use client";

import { useEffect, useRef, useState } from "react";
import { CAMP_LOTS, caravanDesignOf, campLotByNo, MAIN_LOTS, SEA_LOTS, WORLD_LOTS, isOpenLot, type CampHomeKind, type CaravanDesign } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import { houseLabel, moveQuote, MOVE_COOLDOWN_MS } from "@/lib/housing/catalog";
import { housingApi } from "@/lib/housing/client";
import type { MyHouseResponse, PublicHouse } from "@/lib/housing/types";
import { josa } from "@/lib/rpg/skillText";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { CampLotPicker } from "./CampLotPicker";
import styles from "./housing.module.css";
import { fmt } from "./parts";

// 12/9 분양 창 「이사하기」 탭: 내 집을 같은 종류의 빈 자리로 옮긴다 (집 단계·가구·바닥·벽지·외관 그대로, 자리만).
// 자리 고르기는 분양 탭과 같다 — 마을·포구는 빈 번지 목록(빈 집터 팻말에서 열면 그 번지), 캠핑장은 같은 종류 터 그림 카드.
// 값 = 이전비(집값 50%) + 더 비싼 자리면 차액 (catalog moveQuote — 서버와 같은 함수). [이사하기] → 확인 칸 → [이사하기 확정]

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** 남은 시간 「6일 3시간」·「7일」·「5시간」 (서버 안내와 같은 모양) */
function waitText(ms: number): string {
  const h = Math.max(1, Math.ceil(ms / HOUR));
  return h >= 24 ? `${Math.floor(h / 24)}일${h % 24 ? ` ${h % 24}시간` : ""}` : `${h}시간`;
}

/** 지금 채널에서 이사 갈 수 있는 빈 자리 (같은 종류만) */
function freeLots(zone: "village" | "sea" | "camp", kind: CampHomeKind | null, used: ReadonlySet<number>): number[] {
  if (zone === "camp") return CAMP_LOTS.filter((l) => l.kind === kind && !used.has(l.lot)).map((l) => l.lot);
  if (zone === "sea") return SEA_LOTS.map((l) => l.n).filter((l) => !used.has(l));
  return Array.from({ length: WORLD_LOTS }, (_, i) => i + 1).filter((l) => isOpenLot(l) && !used.has(l));
}

export function MovePanel({
  my,
  house: h,
  zone,
  channel,
  onMy,
  busy,
  presetLot,
  xmas,
}: {
  my: MyHouseResponse;
  house: PublicHouse;
  zone: "village" | "sea" | "camp";
  channel: number;
  onMy: (r: MyHouseResponse) => void;
  busy: boolean;
  presetLot: number | null;
  xmas: boolean;
}) {
  const kind = zone === "camp" ? (h.camp?.kind ?? campLotByNo(h.lot)?.kind ?? null) : null;
  const [free, setFree] = useState<number[] | null>(null);
  const [owners, setOwners] = useState<ReadonlyMap<number, string>>(new Map());
  const [designs, setDesigns] = useState<ReadonlyMap<number, CaravanDesign>>(new Map());
  const [target, setTarget] = useState<number | null>(presetLot);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /** 창을 연 때 (남은 날 표시만 — 서버가 다시 막는다) */
  const [now, setNow] = useState(Date.now);
  /** 확인 칸 (열면 창 안에서 보이게) */
  const askRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) askRef.current?.scrollIntoView({ block: "nearest" });
  }, [confirm]);

  useEffect(() => {
    let alive = true;
    housingApi
      .village(channel, true, zone)
      .then((v) => {
        if (!alive) return;
        const used = new Set([...v.houses.map((x) => x.lot), ...v.taken]);
        setOwners(new Map(v.houses.map((x) => [x.lot, x.ownerName])));
        setDesigns(new Map(v.houses.flatMap((x) => (campLotByNo(x.lot)?.kind === "caravan" && x.zone === "camp" ? [[x.lot, caravanDesignOf(x.lot, x.camp?.design)] as const] : []))));
        setFree(freeLots(zone, kind, used));
      })
      .catch(() => alive && setFree([]));
    return () => {
      alive = false;
    };
  }, [channel, zone, kind, h.ch, h.lot]);

  const villa = !!h.villa;
  const pick = target !== null && free?.includes(target) ? target : null;
  const q = pick !== null ? moveQuote(h, pick, villa) : null;
  const fee = my.prices?.move?.fee ?? moveQuote(h, h.lot, villa).fee;
  const readyAt = my.prices?.move?.readyAt ?? 0;
  const wait = readyAt > now ? readyAt - now : 0;
  const short = q !== null && my.points < q.total;
  const where = zone === "village" ? "번지" : "터";
  const label = (lot: number) => houseLabel({ ch: channel, lot, zone: zone === "village" ? undefined : zone });

  async function go(lot: number) {
    setPending(true);
    setMsg(null);
    try {
      const r = await housingApi.move(zone, channel, lot, kind ?? undefined);
      setNow(Date.now());
      onMy(r);
      setTarget(null);
      setConfirm(false);
      setMsg(`이사했어요! 이제 ${label(lot)}에 살아요. (${fmt(r.paid)}P)`);
    } catch (e) {
      setConfirm(false);
      setMsg(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <p className={styles.muted}>
          {zone === "camp" ? "앞마당·디자인·가구" : "집 크기·가구·외관"}은 그대로, 자리만 옮겨요. 이전비는 집값의 50%({fmt(fee)}P), 더 비싼 자리면 차액을 더 내요.
        </p>
        <p className={styles.small}>
          지금 자리: {houseLabel(h)} · 이사는 7일에 한 번
        </p>
        {wait > 0 && (
          <p className={styles.error} role="status">
            {waitText(wait)} 뒤에 다시 이사할 수 있어요.
          </p>
        )}
        {free === null ? (
          <p className={styles.muted}>빈 {where}를 살펴보는 중…</p>
        ) : free.length === 0 ? (
          <p className={styles.error}>지금 {channel}채널에는 빈 {where}가 없어요.</p>
        ) : zone === "camp" ? (
          <CampLotPicker
            lots={CAMP_LOTS.filter((l) => l.kind === kind).map((l) => {
              const mine = h.ch === channel && h.lot === l.lot;
              return {
                lot: l,
                price: free.includes(l.lot) ? moveQuote(h, l.lot, villa).total : null,
                owner: owners.get(l.lot) ?? null,
                mine,
                free: free.includes(l.lot),
                ...(l.kind === "caravan" ? { design: mine || free.includes(l.lot) ? caravanDesignOf(h.lot, h.camp?.design) : designs.get(l.lot) } : {}),
              };
            })}
            value={pick}
            onChange={(l) => {
              setTarget(l);
              setConfirm(false);
            }}
            points={my.points}
            disabled={pending || busy || wait > 0}
            xmas={xmas}
          />
        ) : (
          <label className={ui.field}>
            <span className={ui.label}>옮길 {where} ({channel}채널의 빈 자리)</span>
            <select
              className={ui.input}
              value={pick ?? ""}
              disabled={pending || busy || wait > 0}
              onChange={(e) => {
                setTarget(e.target.value ? Number(e.target.value) : null);
                setConfirm(false);
              }}
            >
              <option value="">{where} 고르기</option>
              {free.map((l) => (
                <option key={l} value={l}>
                  {zone === "sea" ? `${l}번 터${SEA_LOTS.find((x) => x.n === l)?.deck ? " (바다 쪽 데크)" : ""}` : `${l}번지${l > MAIN_LOTS ? " (등불 골목)" : ""}`}
                </option>
              ))}
            </select>
          </label>
        )}
        {q && pick !== null && (
          <p className={styles.points}>
            이전비 {fmt(q.fee)}P + 차액 {fmt(q.diff)}P = <strong>{fmt(q.total)}P</strong> · 내 포인트 {fmt(my.points)}P
          </p>
        )}
        {short && q && <p className={styles.error}>{fmt(q.total - my.points)}P 부족해요.</p>}
        {!confirm && (
          <button
            type="button"
            className={cx(ui.button, ui.primary)}
            disabled={pending || busy || pick === null || short || wait > 0}
            onClick={() => setConfirm(true)}
          >
            {pick !== null ? `${josa(label(pick), "으로", "로")} 이사하기` : "이사하기"}
          </button>
        )}
      </div>
      {confirm && q && pick !== null && (
        <div className={styles.card} role="alertdialog" aria-label="이사 확인" ref={askRef}>
          <p className={styles.houseName}>{josa(label(pick), "으로", "로")} 이사할까요?</p>
          <p className={styles.points}>
            이전비 {fmt(q.fee)}P + 차액 {fmt(q.diff)}P = <strong>{fmt(q.total)}P</strong>
          </p>
          <p className={styles.small}>
            {q.diff === 0 && moveQuote({ ...h, lot: pick }, h.lot, villa).diff > 0 ? "싼 자리로 가도 차액은 돌려드리지 않아요. " : ""}다시 이사는 {Math.round(MOVE_COOLDOWN_MS / DAY)}일 뒤에 할 수 있어요.
          </p>
          <div className={styles.row}>
            <button type="button" className={cx(ui.button, ui.primary)} disabled={pending || busy} onClick={() => void go(pick)}>
              {pending ? "이사하는 중…" : "이사하기 확정"}
            </button>
            <button type="button" className={cx(ui.button, ui.quiet)} disabled={pending} onClick={() => setConfirm(false)}>
              취소
            </button>
          </div>
        </div>
      )}
      <p className={styles.notice} role="status">
        {msg}
      </p>
    </div>
  );
}
