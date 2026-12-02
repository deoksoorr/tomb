"use client";

/* eslint-disable @next/next/no-img-element -- 그 자리에서 그린 작은 픽셀 그림 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { bridge } from "@/game/bridge";
import { snackBagIcon } from "@/game/sea/gullArt";
import { errorMessage } from "@/lib/api";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { SNACK, SNACK_KINDS, SNACK_NO_LIMIT, type GullSnacks, type SnackKind } from "@/lib/sea/gull";
import { gullApi, publishSnacks, setSnackHand } from "@/lib/sea/gullClient";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import s from "./GullSnacks.module.css";
import FoodShopGrid from "../cook/FoodShopGrid";
import { OddsLink } from "../odds/OddsLayer";
import hc from "../overlay/HudChips.module.css";
import { TopLeftItem } from "../overlay/TopLeftCluster";

// 11/17 r2 포구 갈매기 과자 UI (사용자 피드백):
//  - 과자 자판기 창: 선착장 길목 「과자 자판기」 앞 E (게임 sea:snack:vend). 매점 창에서 옮겼어요 — 값·하루 10개는 그대로 (서버 lib/sea/gullService)
//  - 과자 칸: 바닷가에 있는 동안 물때 줄 아래에 가진 과자 개수 (손에 든 과자 강조 · 눌러서 바꿔 들어요) +
//    던질 수 있는 곳이면 [과자 던지기] (보고 있는 방향으로 — 게임 sea:snack:throw). 다 써도 개수 칸(0)만

/** 과자 봉지 그림 (16×16, 한 번만 그려요) */
function useSnackIcons(): Record<SnackKind, string> {
  return useMemo(() => {
    try {
      return { plain: snackBagIcon(false).toCanvas().toDataURL(), spicy: snackBagIcon(true).toCanvas().toDataURL() };
    } catch {
      return { plain: "", spicy: "" };
    }
  }, []);
}

/** 던질 과자 (손에 든 것, 다 떨어졌으면 다른 것) */
function thrownKind(v: { plain: number; spicy: number; hand: SnackKind }): SnackKind {
  const other: SnackKind = v.hand === "plain" ? "spicy" : "plain";
  return v[v.hand] > 0 || v[other] <= 0 ? v.hand : other;
}

/** 과자 칸 (Hud 물때 줄 아래). compact = 터치 화면 (오른쪽 아래 행동 버튼 묶음 위에 쌓여요 — 자리는 GullSnacks.module.css) */
export function SnackBar({ compact = false }: { compact?: boolean }) {
  const map = useBridgeValue("map:changed")?.map;
  const snacks = useBridgeValue("sea:gull:snacks");
  const can = useBridgeValue("sea:snack:can");
  const icons = useSnackIcons();
  if (map !== "sea" || !snacks) return null;
  const held = thrownKind(snacks);
  // 12/01 폰: 갈매기 곁에서 던질 수 있을 때만 오른쪽 아래 칸을 펼치고, 아니면 칩 줄에 [과자 7·2] 칩 하나 (누르면 손에 든 과자를 바꿔요)
  if (compact && !(can && snacks[can.kind] > 0)) {
    const other: SnackKind = held === "plain" ? "spicy" : "plain";
    return (
      <TopLeftItem kind="snack">
        <button
          type="button"
          className={hc.chip}
          style={{ "--chip-accent": "#8ad0ec" } as CSSProperties}
          onClick={() => setSnackHand(other)}
          aria-label={`가진 갈매기 과자 ${SNACK.plain.name} ${snacks.plain}개, ${SNACK.spicy.name} ${snacks.spicy}개. 손에 든 것 ${SNACK[held].name} (누르면 ${SNACK[other].name}로 바꿔요)`}
        >
          {SNACK_KINDS.map((k) => (
            <span key={k} className={hc.row} style={{ gap: 2, opacity: held === k ? 1 : 0.55 }}>
              {icons[k] ? <img className={hc.icon} src={icons[k]} alt="" aria-hidden="true" /> : null}
              <b className={held === k ? hc.count : hc.muted}>{snacks[k]}</b>
            </span>
          ))}
        </button>
      </TopLeftItem>
    );
  }
  return (
    <div className={s.bar} data-compact={compact || undefined} data-snack-bar="" role="group" aria-label="가진 갈매기 과자">
      {/* 11/17 다 써도 개수 칸(0)만 그대로 보여요 — 「자판기에서 사요」 안내는 뺐어요 (사용자: 계속 떠서 거슬려요) */}
      <>
          <span className={s.chips}>
            {SNACK_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                className={s.chip}
                aria-pressed={held === k}
                aria-label={`${SNACK[k].name} ${snacks[k]}개${held === k ? ", 손에 들었어요" : ", 눌러서 손에 들기"}`}
                title={SNACK[k].name}
                onClick={() => setSnackHand(k)}
              >
                {icons[k] ? <img className={s.chipIcon} src={icons[k]} alt="" aria-hidden="true" /> : null}
                <b className={s.count}>{snacks[k]}</b>
              </button>
            ))}
          </span>
          {can && snacks[can.kind] > 0 && (
            <button type="button" className={s.throw} onClick={() => bridge.emit("sea:snack:throw")} aria-label={`${SNACK[can.kind].name} 던지기, ${snacks[can.kind]}개 남았어요`}>
              {!compact && <kbd className={s.key}>F</kbd>}
              {/* 폰 세로 화면의 좁은 칸은 「던지기」만 (개수는 위 과자 칸에 있어요 — GullSnacks.module.css) */}
              <span className={s.throwWord}>과자 </span>던지기
              {icons[can.kind] ? <img className={s.throwIcon} src={icons[can.kind]} alt="" aria-hidden="true" /> : null}
              <b className={cx(s.count, s.throwCount)}>{snacks[can.kind]}</b>
            </button>
          )}
      </>
    </div>
  );
}

/** 과자 자판기 창 (선착장 길목 자판기 앞 E) */
export function SnackVendLayer() {
  const [open, setOpen] = useState(false);
  useBridgeEvent("sea:snack:vend", () => setOpen(true));
  return open ? <SnackVend onClose={() => setOpen(false)} /> : null;
}

function SnackVend({ onClose }: { onClose: () => void }) {
  const { me } = useMe();
  const [st, setSt] = useState<GullSnacks | null>(null);
  const live = useBridgeValue("sea:gull:snacks");
  const hand: SnackKind = live?.hand ?? "plain";
  const [pending, setPending] = useState<SnackKind | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const icons = useSnackIcons();
  useEffect(() => {
    void meStore.refresh();
    gullApi.get().then((r) => {
      setSt(r);
      publishSnacks(r);
    }, () => {});
  }, []);
  async function buy(kind: SnackKind) {
    setPending(kind);
    setMsg(null);
    try {
      const r = await gullApi.buy(kind);
      meStore.set(r.me);
      setSt(r);
      setSnackHand(kind);
      publishSnacks(r);
      setMsg(`${SNACK[kind].name}를 손에 들었어요.`);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setPending(null);
    }
  }
  // 가진 개수는 게임이 알려 준 값이 먼저 (던지면 바로 줄어요)
  const have = { plain: live?.plain ?? st?.plain ?? 0, spicy: live?.spicy ?? st?.spicy ?? 0 };
  const left = st ? Math.max(0, st.limit - st.bought) : null;
  return (
    <Dialog title="과자 자판기" onClose={onClose} fitHeight phoneCard>
      <div className={s.vend}>
        <p className={s.lead}>포구 갈매기가 좋아하는 과자예요. 백사장이나 선착장, 방파제에서 던져 줘요.</p>
        <div className={s.status} role="status">
          <span className={s.have} aria-label={`가진 과자, ${SNACK.plain.name} ${have.plain}개, ${SNACK.spicy.name} ${have.spicy}개`}>
            가진 과자
            {SNACK_KINDS.map((k) => (
              <span key={k} className={s.haveItem} data-hand={hand === k || undefined}>
                {icons[k] ? <img className={s.chipIcon} src={icons[k]} alt="" aria-hidden="true" /> : null}
                <b>{have[k]}</b>
              </span>
            ))}
          </span>
          <span className={s.left}>{left === null ? "불러오는 중…" : st && st.limit >= SNACK_NO_LIMIT ? `하나에 ${SNACK.plain.price}P, 매운 건 ${SNACK.spicy.price}P예요` : left > 0 ? `오늘 ${left}개 더 살 수 있어요` : "오늘은 다 샀어요. 내일 새벽 5시에 다시 팔아요."}</span>
        </div>
        {/* 12/1 요리 창·그릴 [사 먹기]와 같은 카드 판 (components/cook/FoodShopGrid) */}
        <FoodShopGrid
          label="과자"
          items={SNACK_KINDS.map((k) => ({
            id: k,
            icon: (cls: string) => (icons[k] ? <img className={cx(cls, s.icon)} src={icons[k]} alt="" aria-hidden="true" /> : <span className={cx(cls, s.icon)} aria-hidden="true" />),
            name: SNACK[k].name,
            chip: k === "spicy" ? "갈매기 빨개짐 · 30초" : "갈매기 모으기",
            desc: k === "spicy" ? "가끔 붉은 깃털을 줘요" : "가끔 고맙다며 깃털을 줘요",
            title: k === "spicy" ? "받아먹은 갈매기가 30초 동안 빨개져요. 가끔 붉은 깃털을 줘요." : "던지면 갈매기들이 몰려와요. 가끔 고맙다며 깃털을 줘요.",
            price: pending === k ? "받는 중…" : `${SNACK[k].price}P`,
            disabled: pending !== null || !st || (left ?? 0) <= 0 || (me ? me.points < SNACK[k].price : false),
            onBuy: () => void buy(k),
            side: { label: hand === k ? "들었어요" : "손에 들기", pressed: hand === k, onClick: () => setSnackHand(k) },
          }))}
        />
        <p className={s.foot} role="status">
          {msg ?? "던질 때마다 하나씩 줄어요."}
          {me && ` 내 포인트는 ${me.points.toLocaleString("ko-KR")}P예요.`}{" "}
          <OddsLink section="gull" label="깃털 확률 보기" />
        </p>
      </div>
    </Dialog>
  );
}
