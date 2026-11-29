"use client";

import { useEffect } from "react";
import { bridge } from "@/game/bridge";
import { ApiRequestError } from "@/lib/api";
import { showToast } from "@/lib/hooks/useToasts";
import { selectShopApi } from "@/lib/selectShop/client";
import type { SelectSchedule } from "@/lib/selectShop/service";
import { selectStaffKey, selectStaffMark, selectStaffNotices } from "@/lib/selectShop/staffNotice";
import { chatStore } from "../overlay/chatLines";

// 11/29 운영자 전용 「셀렉트숍 알림」 (GameShell이 운영자 계정일 때만 붙인다 — me:staff).
//  - 데이터는 운영자 전용 GET /api/selectshop/schedule 하나뿐 (일반 계정은 403 → 아무것도 안 한다). 들어오고 5초 뒤 + 3분마다 다시 받는다
//  - 10초마다 lib/selectShop/staffNotice로 「10분 뒤 열려요」·「열렸어요」를 고른다 → 알림(토스트) + 채팅 줄 「[운영자] …」 (이 화면에만)
//  - 같은 회차 같은 알림은 한 번만 (이 브라우저에 key를 기억 — 새로 고쳐도 다시 안 뜬다)
//  - 열린 동안 bridge staff:selectMark로 자리를 알려 미니맵·큰 지도에 금빛 「셀렉트숍」 표시

const POLL_MS = 3 * 60_000;
const TICK_MS = 10_000;
const FIRST_DELAY_MS = 5_000;
const TOAST_MS = 10_000;
const SEEN_KEY = "tomb:staff:selectSeen";
const SEEN_MAX = 40;

function loadSeen(): Set<string> {
  try {
    const v = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
function saveSeen(seen: Set<string>) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-SEEN_MAX)));
  } catch {
    /* 기억 못 해도 이번 화면에서는 한 번만 */
  }
}

export default function StaffSelectWatch() {
  useEffect(() => {
    let live = true;
    let data: SelectSchedule | null = null;
    /** 서버 시각 - 이 기기 시각 (개발 시계 앞당김도 따라간다) */
    let skew = 0;
    let lastMark = "";
    const seen = loadSeen();

    const tick = () => {
      const now = Date.now() + skew;
      const due = selectStaffNotices(data, now, seen);
      for (const n of due) {
        seen.add(n.key);
        // 열린 뒤에 본 회차는 「곧 열려요」도 지난 것으로
        if (n.kind === "open") {
          const s = data?.current ?? data?.next.find((x) => n.key === selectStaffKey(x, "open"));
          if (s) seen.add(selectStaffKey(s, "soon"));
        }
        showToast(`[운영자] ${n.text}`, TOAST_MS);
        chatStore.notice(n.text, "staff", n.key);
      }
      if (due.length) saveSeen(seen);
      const m = selectStaffMark(data, now);
      const sig = m ? `${m.map}:${m.x}:${m.y}` : "";
      if (sig !== lastMark) {
        lastMark = sig;
        bridge.emit("staff:selectMark", { mark: m ? { map: m.map, x: m.x, y: m.y } : null });
      }
    };
    const load = () =>
      selectShopApi
        .schedule()
        .then((d) => {
          if (!live) return;
          data = d;
          skew = d.now - Date.now();
          tick();
        })
        .catch((e: unknown) => {
          // 403(운영자가 아님) → 받은 일정도 버린다 (표시 지움). 끊김 등은 받은 것 그대로
          if (!live || !(e instanceof ApiRequestError && e.status === 403)) return;
          data = null;
          tick();
        });

    // 들어온 직후엔 조작 안내 알림 3개가 한꺼번에 떠서(최대 3개) 먼저 띄운 운영자 알림을 밀어낸다 → 안내가 뜬 뒤에 처음 받는다
    const first = setTimeout(load, FIRST_DELAY_MS);
    const poll = setInterval(load, POLL_MS);
    const t = setInterval(tick, TICK_MS);
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(t);
      bridge.emit("staff:selectMark", { mark: null });
    };
  }, []);
  return null;
}
