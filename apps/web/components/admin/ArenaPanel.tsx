"use client";

import { ARENA_TEAM_NAMES } from "@tomb/protocol";
import { request } from "@/lib/api";
import type { ArenaAdminResponse } from "@/lib/arena/types";
import ui from "./AdminUi.module.css";
import styles from "./Admin.module.css";
import { fullTime } from "./memberFormat";
import { Empty, LoadState } from "./PanelState";
import { usePanelLoad } from "./usePanelData";

type Props = { toast: (message: string) => void; onAuthLost: () => void };

const load = () => request<ArenaAdminResponse>("/api/admin/arena", { cache: "no-store" });
const fmt = (n: number) => n.toLocaleString("ko-KR");
const WHY_LABEL: Record<string, string> = { win: "승부", draw: "무승부", void: "무효" };

/** 12/3 관리자 「눈싸움」: 같은 두 사람이 자주 포인트 걸기를 한 기록(최근 7일 3판 넘게 — 몰아주기 확인) + 최근 경기 */
export default function ArenaPanel({ toast, onAuthLost }: Props) {
  const state = usePanelLoad(load, [], toast, onAuthLost);
  const d = state.data;
  return (
    <section className={styles.notices} aria-label="눈싸움">
      <p className={ui.hint}>
        같은 두 사람이 최근 7일 동안 포인트 걸기를 3판 넘게 한 기록이에요. 한쪽만 계속 이기면 포인트 몰아주기일 수 있어요. 건 포인트는 한 사람이 건 값을 판마다 더한 거예요.
      </p>
      <LoadState {...state} />
      {d && (
        <>
          <h3 className={styles.cardTitle}>자주 맞붙은 포인트 걸기 상대</h3>
          {d.pairs.length === 0 ? (
            <Empty>최근 7일에 3판 넘게 함께 건 두 사람이 없어요.</Empty>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table} aria-label="자주 맞붙은 포인트 걸기 상대">
                <thead>
                  <tr>
                    <th scope="col">A</th>
                    <th scope="col">B</th>
                    <th scope="col" className={styles.num}>판 수</th>
                    <th scope="col" className={styles.num}>건 포인트</th>
                    <th scope="col" className={styles.num}>A 승</th>
                    <th scope="col" className={styles.num}>B 승·무</th>
                    <th scope="col">마지막</th>
                  </tr>
                </thead>
                <tbody>
                  {d.pairs.map((p) => (
                    <tr key={`${p.a.id}|${p.b.id}`}>
                      <td className={styles.nowrap}>
                        {p.a.name} <code className={styles.meta}>{p.a.id}</code>
                      </td>
                      <td className={styles.nowrap}>
                        {p.b.name} <code className={styles.meta}>{p.b.id}</code>
                      </td>
                      <td className={styles.num}>{fmt(p.matches)}</td>
                      <td className={styles.num}>{fmt(p.staked)}P</td>
                      <td className={styles.num}>{fmt(p.aWins)}</td>
                      <td className={styles.num}>{fmt(p.matches - p.aWins)}</td>
                      <td className={styles.nowrap}>{fullTime(p.last)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3 className={styles.cardTitle}>최근 경기</h3>
          {d.recent.length === 0 ? (
            <Empty>아직 끝난 경기가 없어요.</Empty>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table} aria-label="최근 경기">
                <thead>
                  <tr>
                    <th scope="col">시작</th>
                    <th scope="col">방식</th>
                    <th scope="col">빨강</th>
                    <th scope="col">파랑</th>
                    <th scope="col">결과</th>
                    <th scope="col" className={styles.num}>건 포인트</th>
                    <th scope="col">판 번호</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recent.map((m) => (
                    <tr key={m.id}>
                      <td className={styles.nowrap}>{fullTime(m.at)}</td>
                      <td>{m.mode === "2v2" ? "2대2" : "1대1"}</td>
                      <td>{m.red.join(", ")}</td>
                      <td>{m.blue.join(", ")}</td>
                      <td className={styles.nowrap}>{m.why === "win" ? `${ARENA_TEAM_NAMES[m.win === 1 ? 1 : 0]} 승` : (WHY_LABEL[m.why] ?? m.why)}</td>
                      <td className={styles.num}>{m.stake ? `${fmt(m.stake)}P` : "-"}</td>
                      <td>
                        <code className={styles.meta}>{m.id}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
