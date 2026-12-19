"use client";

import { useState } from "react";
import { ApiRequestError, errorMessage, request } from "@/lib/api";
import { hourLabel, SIGN_MAP_NAME } from "@/lib/signboard/rules";
import type { AdminSignResponse } from "@/lib/signboard/service";
import type { SignLogAct } from "@/lib/signboard/store";
import { cx } from "../ui/cx";
import ui from "./AdminUi.module.css";
import styles from "./Admin.module.css";
import { usePanelData } from "./usePanelData";

type Props = { toast: (message: string) => void; onAuthLost: () => void };

const api = {
  list: () => request<AdminSignResponse>("/api/admin/signboard", { cache: "no-store" }),
  post: (body: { op: "remove"; map: string; start: number } | { op: "refund"; id: string }) =>
    request<AdminSignResponse>("/api/admin/signboard", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
};

const KST = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const fmt = (n: number) => n.toLocaleString("ko-KR");
const ACT: Readonly<Record<SignLogAct, string>> = { book: "예약", cancel: "취소(90%)", remove: "운영자 내림", refund: "운영자 환불" };

/**
 * 12/17 맵 전광판 탭: 맵마다 지금·예약 목록 [내리기] (환불 없이 칸을 비운다) · 내린 예약(14일) [환불] (낸 값 전부, 한 번만) · 처리 기록.
 * 규칙·판정은 lib/signboard (전 채널 공통 — 내리면 모든 채널 전광판에서 1분 안에 빠진다)
 */
export default function SignboardPanel({ toast, onAuthLost }: Props) {
  const loaded = usePanelData(() => api.list(), [], toast, onAuthLost);
  const [saved, setSaved] = useState<AdminSignResponse | null>(null);
  const [pending, setPending] = useState(false);
  const view = saved ?? loaded;

  const run = async (body: Parameters<typeof api.post>[0], done: string) => {
    setPending(true);
    try {
      setSaved(await api.post(body));
      toast(done);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) onAuthLost();
      else toast(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <section className={styles.notices} aria-label="전광판">
      {view === null ? (
        <p className={ui.hint}>불러오는 중…</p>
      ) : (
        <>
          {view.maps.map((m) => (
            <div key={m.map} className={styles.notice}>
              <p className={styles.noticeTitle}>
                <strong>{SIGN_MAP_NAME[m.map]} 전광판</strong> <span className={ui.hint}>{m.rows.length ? `${m.rows.length}칸` : "비어 있음"}</span>
              </p>
              {m.rows.length > 0 && (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>시간</th>
                        <th>산 사람</th>
                        <th>문구</th>
                        <th>값</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {m.rows.map((r) => (
                        <tr key={r.id}>
                          <td>
                            {KST.format(r.start)}
                            {r.showing && <strong> · 지금</strong>}
                          </td>
                          <td>
                            {r.name} <span className={ui.hint}>{r.acctTail}</span>
                          </td>
                          <td>{r.text}</td>
                          <td>{fmt(r.paid)}P</td>
                          <td>
                            <button
                              type="button"
                              className={cx(ui.button, ui.danger)}
                              disabled={pending}
                              onClick={() => {
                                if (!window.confirm(`「${r.text}」을 내릴까요? 환불은 하지 않아요 (내린 목록에서 [환불]을 따로 누를 수 있어요).`)) return;
                                void run({ op: "remove", map: m.map, start: r.start }, `${hourLabel(r.start)} 문구를 내렸어요.`);
                              }}
                            >
                              내리기
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          <div className={styles.notice}>
            <p className={styles.noticeTitle}>
              <strong>내린 예약</strong> <span className={ui.hint}>최근 14일 · 기본은 환불 없음</span>
            </p>
            {view.removed.length === 0 ? (
              <p className={ui.hint}>없어요.</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>맵 · 시간</th>
                      <th>산 사람</th>
                      <th>문구</th>
                      <th>내림</th>
                      <th>환불</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.removed.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {SIGN_MAP_NAME[r.map]} {KST.format(r.start)}
                        </td>
                        <td>
                          {r.name} <span className={ui.hint}>{r.acctTail}</span>
                        </td>
                        <td>{r.text}</td>
                        <td>
                          {KST.format(r.removedAt)} <span className={ui.hint}>{r.by}</span>
                        </td>
                        <td>
                          {r.refunded ? (
                            <span>
                              {fmt(r.refunded)}P 돌려줌 <span className={ui.hint}>{r.refundBy}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={ui.button}
                              disabled={pending}
                              onClick={() => {
                                if (!window.confirm(`${r.name} 님에게 ${fmt(r.paid)}P를 돌려줄까요?`)) return;
                                void run({ op: "refund", id: r.id }, `${fmt(r.paid)}P를 돌려줬어요.`);
                              }}
                            >
                              환불 ({fmt(r.paid)}P)
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className={styles.notice}>
            <p className={styles.noticeTitle}>
              <strong>처리 기록</strong> <span className={ui.hint}>최근 100줄</span>
            </p>
            {view.logs.length === 0 ? (
              <p className={ui.hint}>아직 없어요.</p>
            ) : (
              <ul className={ui.hint}>
                {view.logs.map((l, i) => (
                  <li key={`${l.at}-${i}`}>
                    {KST.format(l.at)} · {ACT[l.act]} · {SIGN_MAP_NAME[l.map]} {KST.format(l.start)} · {l.name} 「{l.text}」{l.amount ? ` · ${fmt(l.amount)}P` : ""}
                    {l.by ? ` · ${l.by}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
