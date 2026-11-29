"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/api";
import { selectShopApi } from "@/lib/selectShop/client";
import type { SelectSchedule } from "@/lib/selectShop/service";
import styles from "../bungeo/StaffBungeoSchedule.module.css";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";

// 11/29 운영자 전용: 「밤의 셀렉트숍」 다음 출현 일정 「날짜 시각 - 자리」 (게임 안 「유저」 창 — 붕어빵 수레 일정 카드 아래, 같은 카드 모양).
// 서버도 운영자 계정이 아니면 403 (GET /api/selectshop/schedule). 일반 계정 화면·응답에는 일정이 실리지 않는다

/** 「12/03 (목) 21:10」 */
const kst = (ms: number) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(ms)
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}/${p.day} (${p.weekday}) ${p.hour}:${p.minute}`;
};
const kstTime = (ms: number) => kst(ms).split(" ").pop();
const MAP_NAME: Record<string, string> = {
  village: "마을",
  sea: "바닷가",
  camp: "캠핑장",
};

export default function StaffSelectSchedule() {
  const [data, setData] = useState<SelectSchedule | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    selectShopApi
      .schedule()
      .then((d) => live && setData(d))
      .catch((e: unknown) => live && setError(errorMessage(e)));
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className={styles.card} aria-label="셀렉트숍 일정 (운영자 전용)">
      <p className={styles.head}>
        밤의 셀렉트숍
        {data && <span className={cx(styles.state, data.open && styles.open)}>{data.open ? "지금 열려 있어요" : "지금은 닫혀 있어요"}</span>}
        <span className={styles.state}>· 운영자만 보여요</span>
      </p>
      {error && <p className={ui.error}>{error}</p>}
      {data && (
        <ul className={styles.slots}>
          {data.next.length === 0 && <li>남은 일정이 없어요.</li>}
          {data.next.map((s) => {
            const now = data.now >= s.opensAt && data.now < s.closesAt;
            return (
              <li key={s.day} className={cx(now && styles.now)}>
                {kst(s.opensAt)} ~ {kstTime(s.closesAt)} - [{MAP_NAME[s.map] ?? s.map}] {s.spot}
                {now ? " (지금)" : ""}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
