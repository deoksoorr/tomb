"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { useEffect, useState } from "react";
import { foodIconUrl } from "@/game/sprites/foodArt";
import { huntBuffNote, huntBuffRows, type HuntBuffRow } from "@/lib/cooking/hudView";
import { clock } from "@/lib/cooking/view";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import type { RunFood } from "@/lib/rpg/foodRun";
import { cx } from "../ui/cx";
import ph from "@/game/chairman/chairman.module.css";
import s from "./HuntFoodBuffs.module.css";

// 12/1 사냥터·야근 빌딩 요리 버프 (시안 2e v2).
//  - PC: HP·SP 판 안 한 줄 — 작은 음식 그림(16×12) + 남은 시간. 이 판에 효과가 있는 버프는 밝게, 나머지는 흐리게 (마우스를 올리면 이름)
//  - 폰: 남은 시간 왼쪽 칩 하나(그림 + 수) → 누르면 목록 + 「이 판에는 …만 효과가 있어요」 (바깥을 누르면 닫힌다)
// 걸린 버프는 sticky "me:cookBuffs", 이 판에 실린 버프는 판 시작 응답 food (RpgHud.food — 판이 끝날 때까지 그대로).

function useRows(food: RunFood | null | undefined): HuntBuffRow[] {
  const live = useBridgeValue("me:cookBuffs")?.buffs;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return huntBuffRows(live, food, now);
}

/** 그림 아래 4줄을 자른 16×12 (김·연기는 빼고 그릇만) */
function Dish({ id, scale }: { id: string; scale: number }) {
  return (
    <span className={s.dish} style={{ width: 16 * scale, height: 12 * scale }}>
      <img src={foodIconUrl(id, scale)} width={16 * scale} height={16 * scale} alt="" aria-hidden="true" />
    </span>
  );
}

const timeText = (r: HuntBuffRow) => (r.leftMs === null ? "이번 판" : clock(r.leftMs));
const title = (r: HuntBuffRow) => `${r.line} · ${r.leftMs === null ? "이번 판 끝까지" : `${clock(r.leftMs)} 남음`}${r.on ? " · 이 판에 효과가 있어요" : ""}`;

/** PC: HP·SP 판 안 한 줄 */
export function HuntFoodRow({ food }: { food?: RunFood | null }) {
  const rows = useRows(food);
  if (!rows.length) return null;
  return (
    <ul className={s.row} aria-label="요리 버프">
      {rows.map((r) => (
        <li key={r.id} className={s.cell} data-on={r.on || undefined} title={title(r)} aria-label={title(r)}>
          <Dish id={r.icon} scale={1} />
          <span className={s.time}>{timeText(r)}</span>
        </li>
      ))}
    </ul>
  );
}

/** 폰: 남은 시간 옆 칩 하나 + 누르면 목록 */
export function HuntFoodChip({ food }: { food?: RunFood | null }) {
  const rows = useRows(food);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("[data-food-chip]")) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", close, true);
    return () => window.removeEventListener("pointerdown", close, true);
  }, [open]);
  if (!rows.length) return null;
  const head = rows[0];
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <>
      <button
        type="button"
        data-food-chip=""
        className={cx(s.chip, head.on && s.chipOn)}
        onPointerDown={stop}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`요리 버프 ${rows.length}개. 누르면 목록을 봐요`}
      >
        <Dish id={head.icon} scale={2} />
        {rows.length > 1 && <b className={s.count}>{rows.length}</b>}
      </button>
      {open && (
        <section data-food-chip="" className={cx(ph.phSheet, s.sheet)} aria-label="요리 버프" onPointerDown={stop}>
          <ul className={s.list}>
            {rows.map((r) => (
              <li key={r.id} data-on={r.on || undefined}>
                <Dish id={r.icon} scale={1} />
                <span className={s.name}>{r.name}</span>
                <span className={s.time}>{timeText(r)}</span>
              </li>
            ))}
          </ul>
          <p className={s.note}>{huntBuffNote(food)}</p>
        </section>
      )}
    </>
  );
}
