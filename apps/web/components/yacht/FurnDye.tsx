"use client";

import { useCallback, useEffect, useState } from "react";
import { isFixedDyeId, ITEMS } from "@tomb/protocol";
import { dyeColor } from "@/game/sea/yacht/yachtDress";
import { yachtShopFurniture, type YachtShopFurnId, type YfDir } from "@/game/sea/yacht/yachtShopArt";
import { errorMessage } from "@/lib/api";
import { dyeApi } from "@/lib/dye/client";
import type { DyeSessionView, FixedDyeDef } from "@/lib/dye/types";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { YACHT_DYE_RESET_PRICE, yachtFurnDyeTarget, yachtFurnDyeU } from "@/lib/yacht/catalog";
import { yachtShopRow } from "@/lib/yacht/shopCatalog";
import { yachtShopApi } from "@/lib/yacht/shopClient";
import type { YachtShopStatus } from "@/lib/yacht/shopService";
import type { DeckPlaced } from "@/lib/yacht/types";
import DyeDialog, { type DyeTicket } from "../dye/DyeDialog";
import { fixedTicket, ticketOf } from "../dye/StylePanel";
import ui from "../ui/ui.module.css";
import styles from "./yachtShop.module.css";

// 12/9 갑판 가구 천 염색 (갑판 꾸미기에서 천이 있는 가구를 고르면): 가방의 염색권(무작위·색 확정·특수색·고정 색)을 선체 칠하기처럼 그대로 쓴다.
// 대상 "yachtf:{배치 u}" — 서버가 그 배치(DeckPlaced.c)에 색을 남기고 마리나에 알린다. 기본색 되돌리기 150P (선체 되돌리기와 같다).
// 염색 창 미리보기는 캐릭터 대신 그 가구 그림 (그 방향 그대로, 3배).

const DYE_TICKETS = ITEMS.filter((i) => i.kind === "dye" && i.dye);
const NO_AVATAR = { color: "#9fc5a8", body: "hood" };
type Row = { key: string; name: string; count: number; ticket: DyeTicket };

function furnPic(id: string, dir: number, color: string | null): string {
  const c = dyeColor(color);
  const g = yachtShopFurniture(id as YachtShopFurnId, (dir & 3) as YfDir, c !== undefined ? { dye: c } : {}).g;
  return g.toCanvas().toDataURL();
}

/** ch = 그 가구가 놓인 배의 채널 (12/10 채널마다 한 척) */
export default function FurnDye({ placed, ch, onChanged }: { placed: DeckPlaced; ch: number; onChanged: (s?: YachtShopStatus) => void }) {
  const { me } = useMe();
  const row = yachtShopRow(placed.i);
  const [fixed, setFixed] = useState<Record<string, FixedDyeDef>>({});
  const [session, setSession] = useState<DyeSessionView | null>(null);
  const [open, setOpen] = useState<{ ticket: DyeTicket | null; resume: DyeSessionView | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const inv = me?.inventory ?? {};
  const invKey = Object.keys(inv).join(",");
  const sync = useCallback(() => {
    dyeApi
      .state()
      .then((s) => {
        setFixed(s.tickets);
        setSession(s.session);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    sync();
  }, [invKey, sync]);
  useEffect(() => {
    void meStore.refresh();
  }, []);
  if (!row?.dye) return null;

  const rows: Row[] = [
    ...DYE_TICKETS.flatMap((it): Row[] => {
      const t = ticketOf(it);
      const n = inv[it.id] ?? 0;
      return t && n > 0 && (t.mode !== "fixed" || !t.parts?.length) ? [{ key: it.id, name: it.name, count: n, ticket: t }] : [];
    }),
    ...Object.values(fixed).flatMap((f): Row[] => ((inv[f.id] ?? 0) > 0 && isFixedDyeId(f.id) && !f.parts?.length ? [{ key: f.id, name: f.name, count: inv[f.id], ticket: fixedTicket(f) }] : [])),
  ];
  const resumeHere = session && yachtFurnDyeU(session.part) === placed.u;

  async function reset() {
    setBusy(true);
    setMsg(null);
    try {
      onChanged(await yachtShopApi.resetFurnDye(ch, placed.u));
      void meStore.refresh();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.furnDye}>
      <span className={styles.swLabel}>천 염색 · {placed.c ? "칠한 색" : "기본색"}</span>
      {placed.c && <span className={styles.sw} style={{ background: placed.c.slice(0, 7) }} aria-label="지금 색" />}
      {resumeHere && session && (
        <button type="button" className={ui.button} onClick={() => setOpen({ ticket: null, resume: session })}>
          염색 이어서 하기
        </button>
      )}
      {rows.length === 0 ? (
        <span className={styles.deckHint}>가방에 염색권이 없어요. 잡화점 염색·외형에서 사면 캐릭터처럼 가구 천도 칠할 수 있어요.</span>
      ) : (
        rows.map((r) => (
          <button key={r.key} type="button" className={ui.button} disabled={busy || (r.ticket.mode === "random" && !!session)} onClick={() => setOpen({ ticket: r.ticket, resume: null })}>
            {r.name} ×{r.count}로 칠하기
          </button>
        ))
      )}
      {placed.c && (
        <button type="button" className={ui.button} disabled={busy} onClick={reset}>
          기본색으로 · {YACHT_DYE_RESET_PRICE}P
        </button>
      )}
      {msg && <span className={styles.deckWarn}>{msg}</span>}
      {open && (
        <DyeDialog
          ticket={open.ticket}
          resume={open.resume}
          avatar={NO_AVATAR}
          look={[]}
          initialTarget={yachtFurnDyeTarget(placed.u, ch)}
          lockTarget
          stage={{
            now: placed.c ?? null,
            render: (c) => (
              <div style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", minHeight: 120, background: "#2a6a98" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={furnPic(placed.i, placed.r, c)} alt="" style={{ imageRendering: "pixelated", width: "auto", height: 120 }} />
              </div>
            ),
          }}
          onClose={(pending) => {
            setOpen(null);
            void (pending ?? Promise.resolve()).then(() => {
              sync();
              onChanged();
            });
          }}
        />
      )}
    </div>
  );
}
