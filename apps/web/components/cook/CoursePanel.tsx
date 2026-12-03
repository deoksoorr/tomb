"use client";

import type { ReactNode } from "react";
import { COOK_XP_DAILY_PER_RECIPE, COURSES, type Course, type CookPerk } from "@/lib/cooking/catalog";
import { buffChip, buffLabel, descsOf } from "@/lib/cooking/copy";
import { buffDurationMs, buffsOfFood, courseBaseChance, courseChance } from "@/lib/cooking/rules";
import type { CookState } from "@/lib/cooking/types";
import { josa, pct } from "@/lib/cooking/view";
import { watchMoreBelow } from "../ui/moreBelow";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import FoodIcon from "./FoodIcon";
import { courseMinutesText, courseRoomMsg, courseRows, missingText } from "./courseModel";
import styles from "./CookPanel.module.css";
import fc from "./FoodCard.module.css";

// 12/3 요리 창 [코스] 칸: 요리 칸에 있는 만든 요리 2~3개 → 한 상 (요리 창 [요리] 칸과 같은 판 — 왼쪽 요리대, 오른쪽 목록 카드).
// 왼쪽: 고른 코스에 들어갈 요리(가진 수) · 합친 버프 · 성공 확률 · 지속 시간 · [만들기], 오른쪽: 코스 10개 (만들 수 있는 것 먼저).
// [만들기]를 누르면 요리 창이 같은 냄비 연출 → 같은 결과 카드를 쓴다 (CookPanel onMake).

export default function CoursePanel({
  cook,
  perk,
  picked,
  onPick,
  onMake,
  head,
  error,
}: {
  cook: CookState;
  perk: Pick<CookPerk, "success" | "buffTime">;
  picked: string | null;
  onPick: (id: string) => void;
  onMake: (c: Course) => void;
  /** [요리]·[코스] 바꾸기 단추 (요리 창이 넘긴다) */
  head: ReactNode;
  error: string | null;
}) {
  const rows = courseRows(cook.food);
  const row = rows.find((r) => r.course.id === picked) ?? null;
  const c = row?.course ?? null;
  const chance = courseChance(perk, c);
  const room = c ? courseRoomMsg(cook.food, c) : null;
  const made = COURSES.filter((x) => !!cook.first[x.id]).length;
  const descs = c ? descsOf(c.id) : [];
  return (
    <div className={styles.panel}>
      <section className={cx(styles.bench, "more-fade")} aria-label="코스 요리대" ref={watchMoreBelow}>
        {head}
        <p className={styles.lead}>만든 요리를 한 상으로 차려요. 버프를 모두 합치고 지속 시간은 1.5배예요.</p>
        {row && (
          <div className={styles.slots} data-n={row.parts.length}>
            {row.parts.map((p) => (
              <div key={p.id} className={styles.slot} data-empty={p.missing || undefined}>
                <b className={styles.have} data-short={p.missing || undefined} title="가진 수">
                  {p.have}
                </b>
                <FoodIcon foodId={p.id} size={32} />
                <span className={styles.slotName}>{p.name}</span>
                <span className={styles.slotNote}>×1 넣음</span>
              </div>
            ))}
          </div>
        )}
        {c ? (
          <div className={styles.card}>
            <FoodIcon foodId={c.id} size={48} />
            <div className={styles.cardText}>
              <b>{c.name}</b>
              <span className={cx(styles.buffChip, styles.cardChip, styles.chipWrap)}>{buffChip(c.id)}</span>
              {descs.map((d) => (
                <span key={d}>{d}</span>
              ))}
              <small className={styles.xpToday}>
                오늘 경험치 {Math.min(COOK_XP_DAILY_PER_RECIPE, cook.xpToday?.[c.id] ?? 0)}/{COOK_XP_DAILY_PER_RECIPE}
              </small>
            </div>
          </div>
        ) : (
          <div className={cx(styles.card, styles.cardUnknown)}>
            <span className={styles.qmark} aria-hidden="true">
              ?
            </span>
            <div className={styles.cardText}>
              <b>코스를 골라 주세요</b>
              <span>목록에서 코스를 누르면 들어갈 요리와 버프가 보여요.</span>
            </div>
          </div>
        )}

        <div className={styles.stats}>
          <div className={styles.stat}>
            <span>성공 확률</span>
            <strong className={styles.gold}>{pct(chance)}</strong>
            <small>{perk.success > 0 ? `코스 ${pct(courseBaseChance(c))} + 칭호 ${Math.round(perk.success * 100)}%p` : "대성공은 없어요"}</small>
          </div>
          <div className={styles.stat}>
            <span>지속 시간</span>
            <strong>{c ? courseMinutesText(c, perk.buffTime) : "?"}</strong>
            <small>가장 긴 요리 × 1.5</small>
          </div>
        </div>

        <button type="button" className={cx(ui.button, ui.primary, styles.cookBtn)} disabled={!row || !row.ready || !!room} onClick={() => c && onMake(c)}>
          {c ? `${c.name} 만들기` : "만들기"}
        </button>
        {row && !row.ready && (
          <p className={ui.error}>
            요리 칸에 {missingText(row.parts)}{josa(missingText(row.parts), "이", "가")} 없어요. 먼저 만들어 와요.
          </p>
        )}
        {room && <p className={ui.error}>{room}</p>}
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        <p className={styles.foot}>
          실패하면 들어간 요리는 사라지고 「탄 코스」가 나와요. 같은 코스는 하루 {COOK_XP_DAILY_PER_RECIPE}번까지 경험치를 받아요.
        </p>
      </section>

      <section className={styles.book} aria-label="코스 목록">
        <header className={styles.bookHead}>
          <b>코스 요리</b>
          <span>
            만들어 본 코스 {made}/{COURSES.length}
          </span>
        </header>
        <p className={styles.foot}>요리 칸에 있는 요리를 하나씩 넣어요. 만들 수 있는 코스가 먼저 보여요.</p>
        <ul className={cx(fc.grid, styles.list, "more-fade")} data-book="" ref={watchMoreBelow}>
          {rows.map((r) => (
            <li key={r.course.id}>
              <button
                type="button"
                className={fc.card}
                data-short={!r.ready || undefined}
                aria-pressed={picked === r.course.id}
                title={`${r.course.name} (${buffChip(r.course.id)}) — ${descsOf(r.course.id).join(" ")}`}
                onClick={() => onPick(r.course.id)}
              >
                <FoodIcon foodId={r.course.id} size={48} className={fc.icon} />
                <b className={fc.name}>{r.course.name}</b>
                <CourseChip id={r.course.id} />
                <p className={fc.desc}>{descsOf(r.course.id).join(" ")}</p>
                <span className={fc.foot}>
                  {r.parts.map((p) => (
                    <span key={p.id} className={fc.ing} data-miss={p.missing || undefined} title={p.name}>
                      <FoodIcon foodId={p.id} size={16} />
                      {p.missing ? "0/1" : `${p.have}`}
                    </span>
                  ))}
                </span>
                <span className={fc.meta}>
                  {r.course.legend ? "전설 코스" : "코스"} {pct(courseChance(perk, r.course))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** 12/3 목록 카드 칩: 버프가 여럿이면 「눈송이 외 2개 · 68분」 (이름이 길면 이름만 …, 시간은 늘 보임 — 전체 이름은 고르면 요리대 칩·카드 title에) */
function CourseChip({ id }: { id: string }) {
  const names = buffsOfFood(id).map(buffLabel);
  if (!names.length) return null;
  const min = Math.round(buffDurationMs(id, { buffTime: 0 }) / 60_000);
  return (
    <span className={cx(fc.chip, styles.courseChip)}>
      <span>{names[0]}</span>
      <span>{`${names.length > 1 ? ` 외 ${names.length - 1}개` : ""} · ${min}분`.replace(/^ /, "\u00a0")}</span>
    </span>
  );
}
