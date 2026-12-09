"use client";

import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { bridge } from "@/game/bridge";
import { statueEntryOf, statuePreview } from "@/game/world/statueArt";
import { errorMessage } from "@/lib/api";
import { useMe } from "@/lib/hooks/useMe";
import { showToast } from "@/lib/hooks/useToasts";
import { statueStore, useStatue, useStatueFeed } from "@/lib/statue/client";
import { BLESS_BUFFS, coolText, STATUE_UNIT, type BlessId, type StatueSlot } from "@/lib/statue/rules";
import { BURN_TITLES, burnNeedText, burnProgressText, burnTierAt, perkShort, type BurnTier } from "@/lib/titles";
import BurnPlate from "../account/BurnPlate";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import PixelIcon from "../ui/PixelIcon";
import ui from "../ui/ui.module.css";
import hc from "./HudChips.module.css";
import styles from "./KingBless.module.css";
import { TopLeftItem } from "./TopLeftCluster";

// 12/7 포인트 소각 동상의 화면 쪽 (서버 판정 — lib/statue/service, 받아 두기 — lib/statue/client).
//  - StatueRaceDialog: 동상 관리인 광택씨에게 말 걸면 (portal:statue) 「포인트 소각 레이스」 창 — 1·2·3위 · 내 순위 · 불태우기 · 1위면 [축복 내리기]
//  - KingBlessDialog: 축복 5종 고르기 (2시간 · 쿨타임 4시간 서버 전체 하나)
//  - KingBlessDock(PC 바로 가기 줄) · KingBlessChip(폰 칩 줄, 쓸 수 있을 때만) — 지금 1위에게만
//  - StatueFeed: 게임이 준비된 동안 판·내 순위를 받아 둔다 (내게 걸린 축복 → 냄비 칸 왕관 줄)
//  - BurnGuide: 12/7 소각 레이스 창 오른쪽 평생 소각 칭호 안내 (PC는 오른쪽 좁은 칸, 폰은 창 아래 접힌 줄 「소각 칭호 보기 ▾」)

const RANK_COLOR = ["#f2c94c", "#d6dee8", "#e0a070"] as const;

function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** 지금 1위인지 + 쿨타임 남은 ms (0이면 쓸 수 있음) */
function useKing(): { king: boolean; cool: number } {
  const now = useNow();
  const { me } = useStatue();
  return { king: !!me?.king, cool: me ? Math.max(0, me.coolUntil - now) : 0 };
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

function Podium({ slot, rank }: { slot: StatueSlot | undefined; rank: 1 | 2 | 3 }) {
  const i = rank - 1;
  // 미리보기는 창 크기에 맞춰 1배 도트로 따로 굽고 정수 2배로 보인다
  const v = slot ? statuePreview(statueEntryOf(slot), rank, rank === 1 ? 34 : rank === 2 ? 28 : 24) : null;
  return (
    <li className={cx(styles.card, rank === 1 && styles.first, !slot && styles.empty)} style={{ "--rank": RANK_COLOR[i] } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 캔버스로 만든 동상 그림 */}
      {v ? <img className={styles.statue} src={v.url} alt="" width={v.w * 2} height={v.h * 2} /> : <span className={styles.statueEmpty} aria-hidden="true" />}
      <span className={styles.rank}>{rank}위</span>
      <span className={styles.name}>{slot ? slot.name : "빈 자리"}</span>
      <span className={styles.score}>{slot ? `${fmt(slot.score)}P` : "—"}</span>
    </li>
  );
}

export function StatueRaceDialog({ onClose, onBless }: { onClose: () => void; onBless: () => void }) {
  const { board, me: mine } = useStatue();
  const { me } = useMe();
  const { king, cool } = useKing();
  const [amount, setAmount] = useState(1000);
  const [busy, setBusy] = useState(false);
  const points = me?.points ?? 0;
  useEffect(() => {
    void statueStore.loadBoard();
    void statueStore.loadMe();
  }, []);
  const cap = Math.max(STATUE_UNIT, Math.floor(points / STATUE_UNIT) * STATUE_UNIT);
  const add = (n: number) => setAmount((a) => Math.min(cap, a + n));
  const donate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await statueStore.donate(amount);
      showToast(r.crowned && r.me.king ? `${fmt(r.amount)}P 소각 · 새 1위가 됐어요!` : `${fmt(r.amount)}P 태웠어요`);
      // 12/7 평생 소각 칭호 단계를 넘었으면 칭호 알림이 곧바로 확인한다 (얻었는지는 서버가 — TitleNotice)
      if (r.burnTitles?.length) bridge.emit("titles:check");
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const top = board?.top ?? [];
  const staff = !!mine?.staff;
  return (
    <Dialog title="포인트 소각 레이스" onClose={onClose} fitHeight phoneCard className={styles.window}>
      <div className={styles.layout}>
        <div className={styles.wrap}>
          <ol className={styles.podium} aria-label="지금 순위">
            {([2, 1, 3] as const).map((r) => (
              <Podium key={r} rank={r} slot={top.find((t) => t.rank === r)} />
            ))}
          </ol>
          <div className={styles.mine}>
            <span>{staff ? "운영자 계정은 참여할 수 없어요" : mine?.rank ? <>내 순위 <b>{mine.rank}위</b> · {fmt(mine.score)}P</> : "아직 소각 기록이 없어요"}</span>
            {king && (
              <button type="button" className={cx(ui.button, styles.bless)} onClick={onBless} aria-disabled={cool > 0 || undefined}>
                <PixelIcon name="crown" />
                {cool > 0 ? `${coolText(cool)} 뒤 사용 가능` : "축복 내리기"}
              </button>
            )}
          </div>
          {!staff && (
            <div className={styles.give}>
              <div className={styles.inputRow}>
                <label className={styles.inputWrap}>
                  <span className="visually-hidden">태울 포인트</span>
                  <input
                    className={cx(ui.input, styles.input)}
                    type="number"
                    inputMode="numeric"
                    min={STATUE_UNIT}
                    step={STATUE_UNIT}
                    value={amount}
                    onChange={(ev) => setAmount(Math.max(STATUE_UNIT, Math.round(Number(ev.target.value || 0) / STATUE_UNIT) * STATUE_UNIT))}
                  />
                  <span className={styles.unit}>P</span>
                </label>
                <button type="button" className={cx(ui.button, ui.primary, styles.go)} onClick={donate} disabled={busy || amount > points} title="태운 포인트는 돌려받을 수 없어요">
                  불태우기
                </button>
              </div>
              <div className={styles.quick}>
                {(
                  [
                    [1_000, "+1천"],
                    [10_000, "+1만"],
                    [100_000, "+10만"],
                  ] as const
                ).map(([n, t]) => (
                  <button key={t} type="button" className={ui.button} onClick={() => add(n)}>
                    {t}
                  </button>
                ))}
                <span className={styles.note}>
                  내 포인트 <b>{fmt(points)}P</b>
                </span>
              </div>
            </div>
          )}
          <p className={cx(styles.note, styles.rule)}>
            <span>점수는 매일 새벽 5시에 10%씩 줄어요.</span> <span>태운 포인트는 못 돌려받아요.</span>
          </p>
        </div>
        <BurnGuide total={mine?.burn ?? 0} staff={staff} loading={!mine} />
      </div>
    </Dialog>
  );
}

/** 평생 소각 칭호 한 줄 요약 (자세한 %는 마우스를 올리거나 누르면) — 단계마다 새로 붙는 효과만 */
const BURN_SUMMARY: Readonly<Record<BurnTier, string>> = {
  1: "이동·채집 강화",
  2: "강화 + 공격력·입질 시간",
  3: "강화 + 초월 경험치 획득",
  4: "강화 + 머무르기 보너스",
  5: "강화 + 상점 할인",
};

/** 12/7 소각 레이스 창 오른쪽: 평생 소각 칭호 5단계 · 내 평생 소각량 · 다음 칭호까지 (폰은 접힌 줄) */
function BurnGuide({ total, staff, loading }: { total: number; staff: boolean; loading: boolean }) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState<BurnTier | null>(null);
  const tier = burnTierAt(total);
  const next = BURN_TITLES[tier] ?? null;
  const from = tier ? BURN_TITLES[tier - 1].need : 0;
  const ratio = next ? Math.max(0, Math.min(1, (total - from) / (next.need - from))) : 1;
  return (
    <section className={styles.guide} data-open={open || undefined} aria-label="소각 칭호">
      <button type="button" className={styles.fold} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>소각 칭호 보기</span>
        {!staff && <span className={styles.foldTier}>{tier}/5</span>}
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      <div className={styles.guideBody}>
        <h3 className={styles.guideHead}>소각 칭호</h3>
        {staff ? (
          <p className={styles.life}>운영자 계정은 소각 칭호를 받을 수 없어요</p>
        ) : (
          <div className={styles.life}>
            {/* 「포인트 소각 레이스에서 / 23,000P를 태웠어요 (다음 5만P)」 — 좁은 칸이라 「에서」 뒤에서 줄을 나눈다 */}
            <p className={styles.lifeText}>
              {loading
                ? "불러오는 중…"
                : burnProgressText(total)
                    .split(/(?<=에서) /)
                    .map((x, i) => <span key={i}>{x}</span>)}
            </p>
            <span className={styles.lifeBar} aria-hidden="true">
              <span style={{ width: `${Math.round(ratio * 100)}%` }} />
            </span>
            <p className={styles.lifeNext}>{next ? <>「{next.name}」까지 <b>{fmt(next.need - total)}P</b></> : "소각 칭호를 모두 얻었어요"}</p>
          </div>
        )}
        <ul className={styles.tiers}>
          {BURN_TITLES.map((b) => {
            const full = perkShort(b);
            const on = tip === b.tier;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  className={styles.tier}
                  data-tier={b.tier}
                  data-got={(!staff && total >= b.need) || undefined}
                  aria-expanded={on}
                  aria-label={`${b.name}, 평생 ${burnNeedText(b.need)}, ${full}`}
                  title={full}
                  onClick={() => setTip((t) => (t === b.tier ? null : b.tier))}
                >
                  <span className={styles.tierTop}>
                    <BurnPlate tier={b.tier} name={b.name} maxH={26} className={styles.tierPlate} />
                    <span className={styles.tierNeed}>{burnNeedText(b.need)}</span>
                  </span>
                  <span className={styles.tierSum}>
                    {on
                      ? full.split(" · ").map((x, i, all) => (
                          <Fragment key={i}>
                            {i > 0 && " "}
                            <span className={styles.fx}>
                              {x}
                              {i < all.length - 1 && " ·"}
                            </span>
                          </Fragment>
                        ))
                      : BURN_SUMMARY[b.tier]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function KingBlessDialog({ onClose }: { onClose: () => void }) {
  const { king, cool } = useKing();
  const [busy, setBusy] = useState(false);
  const pick = async (id: BlessId) => {
    if (cool > 0 || busy) return;
    setBusy(true);
    try {
      await statueStore.bless(id);
      onClose();
    } catch (e) {
      showToast(errorMessage(e));
      void statueStore.loadMe();
    } finally {
      setBusy(false);
    }
  };
  const off = !king || cool > 0 || busy;
  return (
    <Dialog title="축복 내리기" onClose={onClose} fitHeight phoneCard>
      <div className={styles.wrap}>
        <p className={styles.lead}>{!king ? "지금 1위만 축복을 내릴 수 있어요." : cool > 0 ? `${coolText(cool)} 뒤 사용 가능 (4시간에 한 번)` : "지금 접속한 모두에게 2시간 · 4시간에 한 번"}</p>
        <ul className={styles.buffs}>
          {BLESS_BUFFS.map((b) => (
            <li key={b.id}>
              <button type="button" className={cx(ui.button, styles.buff)} onClick={() => pick(b.id)} disabled={off}>
                <span className={styles.buffName}>{b.name}</span>
                <span className={styles.buffFx}>{b.fx}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

/** PC 바로 가기 줄: 지금 1위에게만 (쿨타임이면 남은 시간) */
export function KingBlessDock({ onOpen, className }: { onOpen: () => void; className?: string }) {
  const { king, cool } = useKing();
  if (!king) return null;
  return (
    <button type="button" className={cx(className, styles.dock, cool > 0 && styles.dockCool)} onClick={onOpen} title="축복 내리기 (1위 전용)">
      <PixelIcon name="crown" />
      {cool > 0 ? <span className={styles.dockTime}>축복 · {coolText(cool)} 뒤 사용 가능</span> : "축복 내리기"}
    </button>
  );
}

/** 폰 칩 줄: 지금 1위이고 쓸 수 있을 때만 */
export function KingBlessChip({ onOpen }: { onOpen: () => void }) {
  const { king, cool } = useKing();
  if (!king || cool > 0) return null;
  return (
    <TopLeftItem kind="bless" overlay>
      <button type="button" className={hc.chip} style={{ "--chip-accent": "#f2c94c" } as CSSProperties} onClick={onOpen} aria-label="축복 내리기 (1위 전용)">
        <PixelIcon name="crown" size={14} />
        <b className={hc.count}>축복</b>
      </button>
    </TopLeftItem>
  );
}

/** 폰 메뉴 시트 [축복 내리기] 줄 (지금 1위에게만 — null이면 줄을 넣지 않는다) */
export function useKingMenu(): { desc: string; ready: boolean } | null {
  const { king, cool } = useKing();
  if (!king) return null;
  return { desc: cool > 0 ? `${coolText(cool)} 뒤 사용 가능` : "1위 전용 · 접속한 모두에게 2시간", ready: cool <= 0 };
}

/** 게임이 준비된 동안 동상 판·내 순위를 받아 둔다 */
export function StatueFeed({ ready }: { ready: boolean }) {
  useStatueFeed(ready);
  return null;
}
