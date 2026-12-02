"use client";

import { useEffect, useMemo, useState } from "react";
import { BBQ_MENU, bbqStands, DRUNK_MAX, drunkLevel, type BbqItem, type BbqItemId, type BbqStand } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { bbqPlateIconArt } from "@/game/camp/campArt";
import { myFood } from "@/game/camp/foodState";
import { errorMessage, request } from "@/lib/api";
import type { BbqResponse, BbqStatusResponse } from "@/lib/campBbq";
import { meStore, useMe } from "@/lib/hooks/useMe";
import Dialog from "../ui/Dialog";
import { cx } from "../ui/cx";
import CookPanel from "../cook/CookPanel";
import FoodShopGrid from "../cook/FoodShopGrid";
import { bbqChip, bbqDesc, bbqTitle } from "./bbqCardText";
import ui from "../ui/ui.module.css";
import styles from "./CampBbq.module.css";

// 11/15 캠핑장 메뉴 창: 바베큐 그릴 앞 E는 먹거리, 음료 자판기 앞 E는 마실 거리 (camp:bbq:open stand). 하루 한도는 없다.
// 고르면 서버(/api/camp/bbq)가 포인트를 쓰고 증서를 준다 → 게임(camp:bbq:eat)이 먹는·마시는 연출과 효과를 보여 주고,
// 같은 맵 사람들 화면에도 보인다. 효과는 커지기·빨라지기·취기 세 갈래로 따로 겹친다. 재미용이라 능력치는 그대로.

/** 메뉴 그림 (게임과 같은 픽셀 그림을 4배로) */
function useIcons(ids: readonly BbqItemId[]): Record<string, string> {
  const key = ids.join(",");
  return useMemo(() => {
    const out: Record<string, string> = {};
    for (const id of key.split(",")) {
      try {
        out[id] = bbqPlateIconArt(id as BbqItemId).toCanvas().toDataURL();
      } catch {
        out[id] = "";
      }
    }
    return out;
  }, [key]);
}

export default function CampBbq() {
  const [open, setOpen] = useState<{
    stand: BbqStand;
    shop: boolean;
    cook: boolean;
  } | null>(null);
  useEffect(
    () =>
      bridge.on("camp:bbq:open", (e) =>
        setOpen({
          stand: e?.stand ?? "grill",
          shop: !!e?.shop,
          cook: !!e?.cook,
        }),
      ),
    [],
  );
  // 12/1 바베큐 그릴 = 요리하는 곳: 그릴 창에 [사 먹기 | 요리하기] 칸 (매점·자판기는 그대로)
  if (!open) return null;
  return <BbqDialog key={`${open.stand}:${open.shop}:${open.cook}`} stand={open.stand} shop={open.shop} cook={open.cook} onClose={() => setOpen(null)} />;
}

/** shop = 11/27 캠핑장 매점 알바에게 말을 걸어 열었다 (그릴과 같은 먹거리, 제목·소개만 매점) */
function BbqDialog({ stand, shop, cook, onClose }: { stand: BbqStand; shop: boolean; cook: boolean; onClose: () => void }) {
  const { me } = useMe();
  const tab = stand === "grill" || stand === "kiosk" ? "food" : "drink";
  const [pending, setPending] = useState<BbqItemId | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 지금 취기: 이 브라우저 기억, 서버 기록(다른 기기에서 마신 것) 중 큰 쪽
  const [tipsy, setTipsy] = useState(() => drunkLevel(myFood().drunk, Date.now()));
  // 12/1 그릴 앞이면 [사 먹기 | 요리하기] (요리 창 본문은 모닥불·집 부엌과 같다 — components/cook/CookPanel)
  const grill = stand === "grill" && !shop && cook;
  const [pane, setPane] = useState<"buy" | "cook">("buy");
  // 12/1 요리 중·결과는 냄비 그림에 맞춘 작은 카드 (칸 줄도 숨긴다)
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    void meStore.refresh();
    request<BbqStatusResponse>("/api/camp/bbq").then(
      (r) => setTipsy((t) => Math.max(t, r.drunk ?? 0)),
      () => {},
    );
  }, []);

  async function buy(item: BbqItem) {
    setPending(item.id);
    setError(null);
    try {
      const res = await request<BbqResponse>("/api/camp/bbq", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ item: item.id, stand }),
      });
      meStore.set(res.me);
      bridge.emit("camp:bbq:eat", { item: res.item, until: res.until, grant: res.grant, ...(res.lv !== undefined ? { lv: res.lv } : {}), ...(res.at !== undefined ? { at: res.at } : {}), stand });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }

  // 11/16 r12 바닷가: 매점은 먹거리, 바닷가 자판기는 술·음료 (bbqStands)
  const items = BBQ_MENU.filter((m) => bbqStands(m).includes(stand));
  const icons = useIcons(items.map((m) => m.id));
  const title = shop ? "캠핑장 매점" : stand === "kiosk" ? "포구 매점" : stand === "vending" || stand === "seaVend" ? "음료 자판기" : "야외 바베큐";
  const lead = shop
    ? "출출하면 하나 데워 드려요. 먹으면 몸이 커지거나 걸음이 빨라져요."
    : stand === "kiosk"
      ? "바닷바람 맞으며 한 입 해요. 먹으면 몸이 커지거나 걸음이 빨라져요."
      : tab === "drink"
        ? "버튼을 누르면 덜컹 떨어져요. 마실수록 볼이 발그레해져요."
        : "숯불에 막 구웠어요. 먹으면 몸이 커지거나 걸음이 빨라져요.";
  const tabs = grill && (
    <div className={styles.tabs} role="tablist" aria-label="바베큐 그릴">
      {(
        [
          ["buy", "사 먹기"],
          ["cook", "요리하기"],
        ] as const
      ).map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={pane === k} className={styles.tab} onClick={() => setPane(k)}>
          {label}
        </button>
      ))}
    </div>
  );
  if (grill && pane === "cook")
    return (
      <Dialog title="요리 · 바베큐 그릴" onClose={onClose} kind={compact ? "confirm" : "window"}>
        {!compact && tabs}
        <CookPanel where="grill" onClose={onClose} onCompact={setCompact} />
      </Dialog>
    );
  return (
    // 12/1 메뉴는 요리 창과 같은 카드 판 (한 줄에 여러 개) — 그릴은 [요리하기] 칸과 같은 표준 창, 매점·자판기는 내용 높이 (폰은 가운데 카드)
    <Dialog title={title} onClose={onClose} kind="window" fitHeight={!grill} phoneCard={!grill}>
      {tabs}
      <div className={styles.wrap}>
        <div className={styles.wrap}>
          <p className={styles.lead}>{lead}</p>
          <FoodShopGrid
            label="메뉴"
            items={items.map((m) => ({
              id: m.id,
              // 그 자리에서 그린 작은 픽셀 그림(data URL)이라 next/image가 필요 없다
              // eslint-disable-next-line @next/next/no-img-element
              icon: (cls: string) => (icons[m.id] ? <img className={cx(cls, styles.icon)} src={icons[m.id]} alt="" aria-hidden="true" /> : <span className={cx(cls, styles.icon)} aria-hidden="true" />),
              name: m.name,
              tint: m.tint,
              chip: bbqChip(m),
              desc: bbqDesc(m),
              title: bbqTitle(m),
              price: pending === m.id ? (stand === "kiosk" || shop ? "받는 중…" : m.cat === "drink" ? "뽑는 중…" : "굽는 중…") : `${m.price}P`,
              disabled: pending !== null || (me ? me.points < m.price : false),
              onBuy: () => void buy(m),
            }))}
          />
          <p className={styles.foot}>
            {tab === "drink" ? (tipsy >= DRUNK_MAX ? "취기가 끝까지 올랐어요. 더 마시면 깨는 시간만 늘어요." : tipsy > 0 ? `지금 취기는 ${tipsy}단계예요.` : "몇 잔이든 마실 수 있어요.") : "몇 접시든 먹을 수 있어요."}
            {tab === "drink" && tipsy > 0 && " 취기는 10분에 하나씩 깨요."}
            {items.some((m) => m.kind === "speed") && " 이동 속도는 마을·캠핑장·바닷가에서 빨라져요."}
            {me && ` 내 포인트는 ${me.points.toLocaleString("ko-KR")}P예요.`}
          </p>
        </div>
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
