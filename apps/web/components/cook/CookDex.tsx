"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { useEffect, useMemo, useRef, useState } from "react";
import { foodSilhouetteUrl } from "@/game/sprites/foodArt";
import { COOK_GRADE_LABEL, COOK_GRADES, COOK_TITLES, COOK_XP_DAILY_PER_RECIPE, cookPerkOf, cookPerkText, type CookGrade, type CookTitle } from "@/lib/cooking/catalog";
import { madeKinds } from "@/lib/cooking/rules";
import { buffNamesText, descOf } from "@/lib/cooking/copy";
import { bookEntries, foundCount, knownIngLines, pct, titleProgress } from "@/lib/cooking/view";
import { useMe } from "@/lib/hooks/useMe";
import { mePerkTitle } from "@/lib/titles";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import s from "../forage/forage.module.css";
import DexGrid from "../forage/DexGrid";
import FoodIcon from "./FoodIcon";
import IngLines from "./IngLines";
import { cookStore, useCook } from "./cookStore";
import c from "./CookDex.module.css";

// 12/1 도감 [요리] 칸 (시안 2d): 요리 경험치·다음 칭호 막대, 요리 칭호 5단계(달았을 때만 효과), 등급별 레시피 칸(모르는 것은 실루엣).
// 레시피별 성공 확률(등급 고정 + 칭호)·대성공·만든 수는 칸을 누르면 그 줄 바로 아래 자세히에.
// 12/4 view를 주면 운영자가 보는 남의 요리 도감 (그 사람 기록·단 칭호 — 읽기만)

const TITLE_GRADE: Record<CookTitle["grade"], string> = {
  bronze: "일반",
  silver: "희귀",
  gold: "영웅",
  legend: "전설",
  mythic: "신화",
};
const ymd = (d: string) => (d.length === 8 ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : d);
const n = (x: number) => x.toLocaleString("ko-KR");

/** 12/4 운영자가 남의 도감을 볼 때: 그 사람 요리 기록 (lib/staffDex) */
export type CookDexView = { xp: number; crafts: Record<string, number>; made: Record<string, number>; first: Record<string, string>; worn: string | null };

export default function CookDex({ view, initialSel }: { view?: CookDexView; /** 12/7 요리 재료 알림에서 열 때 고른 레시피 */ initialSel?: string }) {
  const cook = useCook();
  const { me } = useMe();
  const [sel, setSel] = useState<string | null>(initialSel ?? null);
  // 12/7 알림에서 열었으면 자세히(12/9부터 그 칸 줄 바로 아래)가 보이게 한 번 내린다
  const detailRef = useRef<HTMLDivElement | null>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (!initialSel || scrolled.current || !detailRef.current) return;
    // 창이 열리며 첫 칸에 초점을 주면 맨 위로 돌아가니 조금 뒤에
    const t = setTimeout(() => {
      scrolled.current = true;
      detailRef.current?.scrollIntoView({ block: "end" });
    }, 200);
    return () => clearTimeout(t);
  });
  useEffect(() => {
    if (!view) void cookStore.refresh();
  }, [view]);
  const state = view ?? cook.state;
  const error = view ? null : cook.error;
  const worn = view ? view.worn : mePerkTitle(me);
  const perk = cookPerkOf(worn);
  const entries = useMemo(() => (state ? bookEntries(state, perk) : []), [state, perk]);
  if (!state) return <p className={error ? ui.error : ui.hint}>{error ?? "레시피 북을 펼치는 중…"}</p>;

  const prog = titleProgress(state.xp, state.first);
  const next = prog.next;
  const found = foundCount(state.first);
  const pick = entries.find((e) => e.recipe.id === sel) ?? null;
  const grades = COOK_GRADES.filter((g) => entries.some((e) => e.recipe.grade === g));
  const reached = (t: CookTitle) =>
    state.xp >= t.xp &&
    (t.rareKinds === undefined || madeKinds(state.first, "rare") >= t.rareKinds) &&
    (t.legendKinds === undefined || madeKinds(state.first, "legend") >= t.legendKinds);

  // 12/9 고른 레시피 자세히는 그 칸이 있는 줄 바로 아래 (forage/DexGrid — 전에는 맨 아래)
  const pickBox = pick ? (
    <div ref={detailRef} className={cx(s.detail, !pick.known && s.unknown)} role="status">
      {pick.known ? (
        <FoodIcon foodId={pick.recipe.id} size={48} />
      ) : (
        <img src={foodSilhouetteUrl(pick.recipe.id, 3)} width={48} height={48} alt="" aria-hidden="true" style={{ imageRendering: "pixelated" }} />
      )}
      <div>
        <h4>{pick.recipe.name}</h4>
        {/* 12/4 모르는 레시피도 이름·버프·효과는 보이고, 재료는 등급마다 보이는 칸만 (나머지는 묶음 이름) + 나오는 맵 */}
        <dl>
          <dt>등급</dt>
          <dd>
            {COOK_GRADE_LABEL[pick.recipe.grade]} 요리 (재료 {pick.recipe.ing.length}개)
          </dd>
          {/* 12/10 선상 요리 (요트 「선상 그릴」에서만) */}
          {pick.recipe.deck && (
            <>
              <dt>만드는 곳</dt>
              <dd>요트 갑판 「선상 그릴」에서만</dd>
            </>
          )}
          <dt>버프</dt>
          <dd>{buffNamesText(pick.recipe.id)}</dd>
          <dt>효과</dt>
          <dd className={c.desc}>{descOf(pick.recipe.id)}</dd>
          <dt>{pick.known ? "재료" : "재료 힌트"}</dt>
          <dd className={c.ings}>
            <IngLines lines={pick.hint ?? knownIngLines(pick.recipe)} />
          </dd>
          {pick.known && (
            <>
              <dt>성공 확률</dt>
              <dd>{pct(pick.chance)}</dd>
              <dt>대성공</dt>
              <dd>{pct(pick.great)}</dd>
              <dt>만든 수</dt>
              <dd>
                {pick.crafts}번 · 성공 {pick.made}번
              </dd>
              {state.first[pick.recipe.id] && (
                <>
                  <dt>처음</dt>
                  <dd>{ymd(state.first[pick.recipe.id])}</dd>
                </>
              )}
            </>
          )}
        </dl>
      </div>
    </div>
  ) : null;

  return (
    <div className={c.dex}>
      {/* 12/1 다른 도감 칸 머리(이름 n/총 · %, 막대, 아래 작은 한 줄)와 같은 모양 */}
      <div className={s.dexHead}>
        <div>
          <span>
            요리 경험치 {n(state.xp)}
            {next ? ` / ${n(next.xp)}` : ""}
          </span>
          <strong>{pct(prog.ratio)}</strong>
        </div>
        <div className={s.track} role="meter" aria-label="다음 요리 칭호까지" aria-valuenow={Math.round(prog.ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${prog.ratio * 100}%` }} />
        </div>
        <div className={s.dexReward}>
          <p>
            만들어 본 요리 <b>{found}/{entries.length}</b> · {next ? <>다음 칭호 <b>「{next.name}」</b></> : "요리 칭호를 모두 받았어요"}
          </p>
        </div>
      </div>
      <p className={ui.hint}>
        실패해도 경험치를 받아요. 같은 요리는 하루 {COOK_XP_DAILY_PER_RECIPE}번까지예요.
      </p>

      <h4 className={c.h}>
        요리 칭호 <span>달았을 때만 효과가 있어요</span>
      </h4>
      <div className={c.titles}>
        {COOK_TITLES.map((t) => {
          const ok = reached(t);
          const on = !!worn && worn === t.id;
          const ratio = Math.min(1, state.xp / t.xp);
          const extra = [
            t.rareKinds !== undefined ? `희귀 요리 ${madeKinds(state.first, "rare")}/${t.rareKinds}종` : "",
            t.legendKinds !== undefined ? `전설 요리 ${madeKinds(state.first, "legend")}/${t.legendKinds}종` : "",
          ].filter(Boolean);
          return (
            <div key={t.id} className={c.title} data-state={on ? "on" : ok ? "got" : undefined}>
              <div className={c.titleTop}>
                <b>{TITLE_GRADE[t.grade]}</b>
                <span>{on ? "달고 있음" : ok ? "받음" : pct(ratio)}</span>
              </div>
              <b className={c.titleName}>「{t.name}」</b>
              <span className={c.perk}>{cookPerkText(t.perk)}</span>
              <span className={c.need}>
                {ok ? `경험치 ${n(t.xp)}` : `경험치 ${n(state.xp)} / ${n(t.xp)}`}
                {!ok && extra.map((x) => <span key={x}>{x}</span>)}
              </span>
              <span className={c.bar} aria-hidden="true">
                <span style={{ width: `${(ok ? 1 : ratio) * 100}%` }} />
              </span>
            </div>
          );
        })}
      </div>

      {grades.map((g: CookGrade) => {
        const list = entries.filter((e) => e.recipe.grade === g);
        return (
          <div key={g}>
            <p className={s.dexGroup}>
              {COOK_GRADE_LABEL[g]} 요리
              <span>
                {list.filter((e) => !!state.first[e.recipe.id]).length}/{list.length}
              </span>
            </p>
            <DexGrid sel={pick ? list.indexOf(pick) : -1} detail={pickBox}>
              {list.map((e) => {
                const i = entries.indexOf(e);
                const has = !!state.first[e.recipe.id];
                return (
                  <button
                    key={e.recipe.id}
                    type="button"
                    className={s.cell}
                    data-known={has}
                    aria-pressed={sel === e.recipe.id}
                    aria-label={e.known ? e.recipe.name : `${e.recipe.name} · 아직 못 만듦`}
                    onClick={() => setSel(sel === e.recipe.id ? null : e.recipe.id)}
                  >
                    <span className={s.num}>{i + 1}</span>
                    {/* 아직 못 만든 것은 공개 레시피도 실루엣 (김은 빼고) — 만든 것만 그림 */}
                    {has ? (
                      <FoodIcon foodId={e.recipe.id} size={32} />
                    ) : (
                      <img src={foodSilhouetteUrl(e.recipe.id, 2)} width={32} height={32} alt="" aria-hidden="true" style={{ imageRendering: "pixelated" }} />
                    )}
                  </button>
                );
              })}
            </DexGrid>
          </div>
        );
      })}

    </div>
  );
}
