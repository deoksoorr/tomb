"use client";

import { useCallback, useEffect, useState } from "react";
import { isFixedDyeId, ITEMS } from "@tomb/protocol";
import { dyeApi } from "@/lib/dye/client";
import { dyeTargetName } from "@/lib/dye/rules";
import type { DyeSessionView, FixedDyeDef } from "@/lib/dye/types";
import { useMe } from "@/lib/hooks/useMe";
import { dinghyDyeChOf, dinghyDyePartOf, dinghyDyeTarget, DINGHY_DYE_PARTS, YACHT_DYE_PART_NAME, YACHT_DYE_PARTS, yachtDyeChOf, yachtDyePartOf, yachtDyeTarget, type YachtDyePart } from "@/lib/yacht/catalog";
import type { PublicYacht } from "@/lib/yacht/types";
import styles from "../housing/housing.module.css";
import DyeDialog, { type DyeTicket } from "../dye/DyeDialog";
import { fixedTicket, ticketOf } from "../dye/StylePanel";
import ui from "../ui/ui.module.css";
import { seaBg } from "./yachtPic";
import YachtPicView from "./YachtPicView";

// 12/9 요트 선체·포인트 띠 칠하기: 가방의 염색권(무작위·색 확정·특수색·고정 색)을 캐릭터 염색 창 그대로 쓴다 (대상 "yacht:hull"·"yacht:accent").
// 미리보기만 캐릭터 대신 내 요트 그림 (DyeDialog stage). 칠하면 서버가 요트 기록에도 남기고 마리나에 알린다 (lib/dye/service changed).

const DYE_TICKETS = ITEMS.filter((i) => i.kind === "dye" && i.dye);
/** 미리보기에 쓰는 캐릭터 (요트 대상이면 캐릭터는 그리지 않는다) */
const NO_AVATAR = { color: "#9fc5a8", body: "hood" };

type Row = { key: string; name: string; count: number; ticket: DyeTicket };

/** 12/16 dinghy = 내 쪽배 (대상 "dinghy:hull"·"dinghy:accent" — 요트 대상과 따로) */
export default function YachtPaint({ yacht: y, onPainted, dinghy = false }: { yacht: PublicYacht; onPainted: () => void; dinghy?: boolean }) {
  const { me } = useMe();
  const [fixed, setFixed] = useState<Record<string, FixedDyeDef>>({});
  const [session, setSession] = useState<DyeSessionView | null>(null);
  const [open, setOpen] = useState<{ part: YachtDyePart; ticket: DyeTicket | null; resume: DyeSessionView | null } | null>(null);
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

  const rows: Row[] = [
    ...DYE_TICKETS.flatMap((it): Row[] => {
      const t = ticketOf(it);
      const n = inv[it.id] ?? 0;
      return t && n > 0 && (t.mode !== "fixed" || !t.parts?.length) ? [{ key: it.id, name: it.name, count: n, ticket: t }] : [];
    }),
    ...Object.values(fixed).flatMap((f): Row[] => ((inv[f.id] ?? 0) > 0 && isFixedDyeId(f.id) && !f.parts?.length ? [{ key: f.id, name: f.name, count: inv[f.id], ticket: fixedTicket(f) }] : [])),
  ];
  // 12/10 채널마다 한 척: 다른 채널 배를 칠하던 판이면 여기서 이어 하지 않는다 (그 판은 그 배를 칠한다)
  const sessCh = session ? yachtDyeChOf(session.part) : null;
  const resumePart = !session ? null : dinghy ? (dinghyDyeChOf(session.part) ?? y.ch) === y.ch ? dinghyDyePartOf(session.part) : null : sessCh === null || sessCh === y.ch ? yachtDyePartOf(session.part) : null;

  return (
    <div className={styles.stack}>
      {session && (
        <p className={styles.small} role="status">
          {dyeTargetName(session.part)} 염색이 진행 중이에요.{" "}
          {resumePart && (
            <button type="button" className={ui.button} onClick={() => setOpen({ part: resumePart, ticket: null, resume: session })}>
              이어서 하기
            </button>
          )}
        </p>
      )}
      {rows.length === 0 ? (
        <p className={styles.small}>가방에 염색권이 없어요. 잡화점 염색·외형에서 사면 캐릭터처럼 선체·포인트 띠도 칠할 수 있어요.</p>
      ) : (
        <ul className={styles.list} aria-label="가진 염색권">
          {rows.map((r) => (
            <li key={r.key} className={styles.row} style={{ alignItems: "center", flexWrap: "wrap" }}>
              <span className={styles.small} style={{ flex: 1, minWidth: 120 }}>
                {r.name} ×{r.count}
              </span>
              {(dinghy ? DINGHY_DYE_PARTS : YACHT_DYE_PARTS).map((p) => (
                <button key={p} type="button" className={ui.button} disabled={r.ticket.mode === "random" && !!session} onClick={() => setOpen({ part: p, ticket: r.ticket, resume: null })}>
                  {YACHT_DYE_PART_NAME[p]}에 쓰기
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <DyeDialog
          ticket={open.ticket}
          resume={open.resume}
          avatar={NO_AVATAR}
          look={[]}
          initialTarget={dinghy ? dinghyDyeTarget(open.part, y.ch) : yachtDyeTarget(open.part, y.ch)}
          lockTarget
          stage={{
            now: y[open.part],
            render: (c) => {
              // 12/14 특수 색(무지개·반짝이 등)은 연출까지 (YachtPicView)
              return (
                <div style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", minHeight: 120, background: `url(${seaBg()}) 0 0 / 256px 256px` }}>
                  <YachtPicView
                    design={y.design}
                    tier={y.tier}
                    hull={open.part === "hull" ? c : y.hull}
                    accent={open.part === "accent" ? c : y.accent}
                    scale={2}
                    style={{ imageRendering: "pixelated", maxWidth: "100%", height: "auto" }}
                  />
                </div>
              );
            },
          }}
          onClose={(pending) => {
            setOpen(null);
            void (pending ?? Promise.resolve()).then(() => {
              sync();
              onPainted();
            });
          }}
        />
      )}
    </div>
  );
}
