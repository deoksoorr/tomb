"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toUi } from "@/lib/uiScale";
import { bridge } from "@/game/bridge";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { useMegaphone } from "@/lib/hooks/useMegaphone";
import { GhostStaffControls } from "../sea/GhostLayer";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { MegaPinDialog } from "./MegaPinDialog";
import styles from "./StaffMenu.module.css";

/**
 * 12/01 폰 위쪽 줄 운영자 단추 하나 (운영자 「상단이 지저분하다」): 예전엔 📌 공지 쓰기·유령선 단추가 따로 있었다.
 * 누르면 아래로 작은 칸 — [📌 공지 쓰기] · (바닷가) 유령선 부르기/보내기/시간표대로 · [다람쥐 초기화]. 일반 손님에게는 아무것도 그리지 않는다
 */
export default function StaffMenu({ channel, className }: { channel: number; className?: string }) {
  const iAmStaff = useBridgeValue("me:staff")?.on === true;
  const { pins } = useMegaphone();
  const [open, setOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  // 펼친 칸은 문서 맨 위 층으로 (위쪽 줄 층이 칩 줄보다 아래라 그 안에 두면 칩에 가렸다) — 단추 바로 아래 자리
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const toggle = () => {
    const r = box.current?.getBoundingClientRect();
    if (r) setAt({ top: Math.round(toUi(r.bottom)) + 6, left: Math.round(toUi(r.left)) });
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (e.target instanceof Node && (box.current?.contains(e.target) || popRef.current?.contains(e.target))) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open]);
  if (!iAmStaff) return null;
  return (
    <div ref={box} className={styles.wrap}>
      <button type="button" className={cx(className, styles.toggle)} onClick={toggle} aria-expanded={open} aria-haspopup="true">
        운영자
      </button>
      {open &&
        at &&
        createPortal(
        <div ref={popRef} className={cx(ui.panel, styles.pop)} style={{ top: at.top, left: at.left }} role="group" aria-label="운영자">
          <button
            type="button"
            className={cx(ui.button, styles.item)}
            onClick={() => {
              setOpen(false);
              setWriting(true);
            }}
          >
            <span aria-hidden="true">📌</span> 공지 쓰기
          </button>
          <div className={styles.ghost}>
            <GhostStaffControls />
          </div>
          <button
            type="button"
            className={cx(ui.button, styles.item)}
            onClick={() => {
              bridge.emit("fx:squirrelsReset");
              setOpen(false);
            }}
          >
            다람쥐 초기화
          </button>
        </div>,
          document.body,
        )}
      {writing && <MegaPinDialog channel={channel} pins={pins} onClose={() => setWriting(false)} />}
    </div>
  );
}
