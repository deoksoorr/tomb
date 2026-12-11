"use client";

import { useEffect, useState } from "react";
import { YACHT_BOARD_NOTICE, yachtFront } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { friendChannelFullMsg } from "@/game/net/switchPolicy";
import { setYachtJoin } from "@/game/sea/yacht/yachtIntent";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { yachtTravelBlock } from "@/lib/ridePolicy";
import { showFriendNotice } from "../overlay/FriendNotice";
import { hopChannel } from "../housing/channelHop";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import { cx } from "../ui/cx";
import styles from "./YachtInvite.module.css";

// 12/9 요트 1차 초대 알림 (어느 맵·채널에 있든 — 실시간 서버 yInvite → bridge yacht:invite).
// 「○○ 님이 요트에 초대했어요 [타기]」 → 수락 창(안내 문구) → [탈게요]: 채널을 옮기고(다르면) 버스를 거쳐 그 칸 앞 부잔교로 → 장면이 닿으면 탄다 (game/sea/yacht/yachtIntent).
// 초대는 실시간 서버가 YACHT_INVITE_MS 동안만 받아 준다 (알림도 그때 사라진다).

type Invite = { y: string; ch: number; b: number; from: string; nm: string; exp: number };

let hopOff: (() => void) | null = null;

/** [탈게요]: 가는 중인 초대를 적고 그 칸 앞 부잔교로 (다른 채널이면 옮긴 뒤) */
function goBoard(inv: Invite): void {
  // 12/10 운영자: 다른 요트에 타 있으면(정박 중이어도) 초대 수락 이동도 막는다 — 내린 뒤에
  const aboard = yachtTravelBlock(bridge.last("yacht:state"));
  if (aboard) return void showFriendNotice(aboard);
  const f = yachtFront(inv.b);
  if (!f) return;
  setYachtJoin({ y: inv.y, ch: inv.ch, b: inv.b, from: inv.from, nm: inv.nm });
  const st = bridge.last("net:status");
  const myCh = st?.mode === "online" ? st.channel : null;
  const go = () => bridge.emit("friend:goto", { sid: -1, name: inv.from, x: f.x, y: f.y, map: "sea" });
  hopOff?.();
  hopOff = null;
  if (myCh === null || myCh === inv.ch) return go();
  hopOff = hopChannel(inv.ch, myCh, go, (full) => !full && showFriendNotice(`${inv.ch}채널로 옮기지 못했어요. 잠시 뒤 다시 해 주세요.`), {
    fullMsg: friendChannelFullMsg(inv.from),
  });
}

export default function YachtInvite() {
  const [inv, setInv] = useState<Invite | null>(null);
  const [ask, setAsk] = useState(false);
  useBridgeEvent("yacht:invite", (e) => {
    // 이미 그 배에 타 있으면 알림을 띄우지 않는다
    if (bridge.last("yacht:state")?.id === e.y) return;
    setInv(e);
    setAsk(false);
  });
  // 초대가 끝나면 알림도 닫는다
  useEffect(() => {
    if (!inv) return;
    const t = setTimeout(
      () => {
        setInv(null);
        setAsk(false);
      },
      Math.max(0, inv.exp - Date.now()),
    );
    return () => clearTimeout(t);
  }, [inv]);
  // 12/10 다른 길로(다시 접속·직접 부잔교에서) 그 배에 탔으면 알림을 닫는다
  useBridgeEvent("yacht:state", (st) => {
    if (st && inv && st.id === inv.y) {
      setInv(null);
      setAsk(false);
    }
  });
  if (!inv) return null;
  const where = `${inv.ch}채널 마리나 ${inv.b}번 칸${inv.nm ? ` · ${inv.nm}` : ""}`;
  return (
    <>
      {!ask && (
        <div className={styles.wrap} role="status" aria-live="polite">
          <div className={styles.card}>
            <p className={styles.text}>
              <b>{inv.from}</b> 님이 요트에 초대했어요
            </p>
            <p className={styles.sub}>{where}</p>
            <div className={styles.row}>
              <button
                type="button"
                className={cx(ui.button, ui.primary)}
                onClick={() => {
                  const no = yachtTravelBlock(bridge.last("yacht:state"));
                  if (no) return void showFriendNotice(no);
                  setAsk(true);
                }}
              >
                타기
              </button>
              <button type="button" className={ui.button} onClick={() => setInv(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {ask && (
        <Dialog kind="confirm" title="요트 타기" onClose={() => setAsk(false)}>
          <p className={styles.dlgText}>
            <b>{inv.from}</b> 님 요트({where})에 타요. 선착장을 거쳐 갑판에 내려요.
          </p>
          <p className={styles.notice}>{YACHT_BOARD_NOTICE}</p>
          <div className={styles.row}>
            <button
              type="button"
              className={cx(ui.button, ui.primary)}
              onClick={() => {
                goBoard(inv);
                setInv(null);
                setAsk(false);
              }}
            >
              탈게요
            </button>
            <button type="button" className={ui.button} onClick={() => setAsk(false)}>
              취소
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
