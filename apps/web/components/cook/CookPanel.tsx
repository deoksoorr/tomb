"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { useEffect, useMemo, useRef, useState } from "react";
import { bridge } from "@/game/bridge";
import { COOK_DECK_ONLY_MSG, COOK_PREVIEW_LEAD } from "@/game/world/cookGo";
import { foodSilhouetteUrl, foodTint, POT_FRAMES, potUrl } from "@/game/sprites/foodArt";
import { errorMessage } from "@/lib/api";
import {
  COOK_CHANCE,
  COOK_XP_DAILY_PER_RECIPE,
  COOK_GRADE_LABEL,
  cookPerkOf,
  DECK_ONLY_MSG,
  FOOD_TOTAL_MAX,
  GREAT_CHANCE,
  GREAT_SERVINGS,
  NO_COOK_PERK,
  recipeById,
  type CookWhere,
  type Course,
  type Recipe,
} from "@/lib/cooking/catalog";
import { courseChance } from "@/lib/cooking/rules";
import type { CookResponse } from "@/lib/cooking/types";
import { bookEntries, foundCount, ingredientSource, josa, pct } from "@/lib/cooking/view";
import { cookSoundOf, playCookSound, startCookingLoop, unlockCookAudio } from "@/lib/cookChime";
import { buffChip, descOf, eatCopy, resultCopy, type ResultCopy } from "@/lib/cooking/copy";
import { bagSpecies, speciesById } from "@/lib/forage/catalog";
import { useMe } from "@/lib/hooks/useMe";
import { showToast } from "@/lib/hooks/useToasts";
import { mePerkTitle } from "@/lib/titles";
import { useForage, forageStore } from "../forage/forageStore";
import ItemIcon from "../ui/ItemIcon";
import { watchMoreBelow } from "../ui/moreBelow";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import FoodIcon from "./FoodIcon";
import IngLines from "./IngLines";
import { cookStore, useCook } from "./cookStore";
import CoursePanel from "./CoursePanel";
import {
  BOOK_FILTERS,
  bookRows,
  type BookFilter,
  COOK_SHOW_MS,
  cookingCaption,
  fillRecipe,
  filled,
  filterRows,
  foodRoomFor,
  ingChips,
  COOK_LEAD,
  leftAfter,
  ownedOf,
  recipeBlurb,
  shownRecipe,
  slotQty,
  startCookRun,
  TIMES_CHOICES,
  timesMax,
} from "./cookPanelModel";
import styles from "./CookPanel.module.css";
import fc from "./FoodCard.module.css";

// 12/1 요리 창 본문 (모닥불·집 부엌은 CookWindow 창 안에, 바베큐 그릴은 그릴 창 [요리하기] 칸에 — 같은 본문).
// 왼쪽: 재료 칸 2~3개(가방에서) · 고른 레시피 · 성공/대성공 확률 · [요리하기], 오른쪽: 레시피 북(거르기 칩 + 카드 판 — 효과 칩·한 줄 설명·재료, 모르는 것은 실루엣·재료 힌트).
// [요리하기] → 3초 냄비 연출(가운데 진행 막대, 초 글자 없음, 「뚝딱뚝딱」 소리) → 같은 자리에 결과(성공·대성공·탄·정체불명).
// 12/1 서버(/api/cook/make)에는 연출이 끝나야 보낸다 → 연출 중 [취소]·×·Esc·바깥 누르기는 아무것도 안 보낸 채 멈춘다 (재료 그대로, 고른 칸도 그대로).
// 확률·결과는 서버가 정한다 (여기서는 같은 식으로 보여만 준다).

/** 연출 시작 시각 (클릭 때만 부른다 — 렌더 중이 아니다) */
const nowMs = () => performance.now();
const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const SLOTS = 3;

type Phase = { k: "pick" } | { k: "cooking"; at: number; name: string; chance: number | null; sending: boolean } | { k: "result"; view: ResultCopy; res: CookResponse };

/**
 * onCompact = 12/1 요리 중·결과 동안은 창을 냄비 그림에 맞춘 작은 카드로 (부르는 창이 Dialog kind를 바꾼다 — true면 작은 카드, false면 다시 표준 창)
 */
export default function CookPanel({
  where,
  initial,
  onGo,
  onClose,
  onCompact,
}: {
  /** null = 12/11 「미리 고르기」 (요리하는 곳이 아님 — [만들기]를 누르면 onGo로 가까운 요리 자리까지 걷는다) */
  where: CookWhere | null;
  /** 아궁이 등 자리 이름 (12/3 안내글 줄임 뒤로 첫 줄엔 안 씀) */
  place?: string;
  /** 12/11 처음부터 고른 레시피 (『요리 가능!』 카드 · 걸어가서 도착) */
  initial?: { recipe: string; times?: number };
  /** 12/11 미리 고르기 [만들기] → 안내 글(못 감) 또는 null */
  onGo?: (recipe: string, times: number) => string | null;
  onClose: () => void;
  onCompact?: (on: boolean) => void;
}) {
  const preview = where === null;
  const { state: cook, error: cookErr } = useCook();
  const { state: forage } = useForage();
  const { me } = useMe();
  const [slots, setSlots] = useState<(string | null)[]>(() => Array(SLOTS).fill(null));
  const [picked, setPicked] = useState<string | null>(null);
  const [picker, setPicker] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>({ k: "pick" });
  const [error, setError] = useState<string | null>(null);
  const [eating, setEating] = useState(false);
  // 12/1 같은 요리 여러 번 (×1·×5·×10·최대)
  const [times, setTimes] = useState<number | "max">(1);
  // 12/1 레시피 북 거르기 (전체 · 바로 가능 · 기본 · 고급 · 희귀)
  const [filter, setFilter] = useState<BookFilter>("all");
  // 12/3 [요리] · [코스] (코스 = 요리 칸의 만든 요리 2~3개 → 한 상) — 고른 코스는 결과 뒤 [다시 만들기]에도 남는다
  const [mode, setMode] = useState<"cook" | "course">("cook");
  const [course, setCourse] = useState<string | null>(null);
  // 지금 요리 한 번 (연출 중·보내는 중) + 「뚝딱뚝딱」 끄기
  const run = useRef<ReturnType<typeof startCookRun> | null>(null);
  const stopLoop = useRef<(() => void) | null>(null);

  useEffect(() => {
    void cookStore.refresh();
    void forageStore.refresh();
    // 창이 닫히면(×·Esc·바깥 누르기 포함) 연출 중인 요리는 보내지 않고, 소리도 바로 멈춘다
    return () => {
      run.current?.dispose();
      run.current = null;
      stopLoop.current?.();
      stopLoop.current = null;
    };
  }, []);
  // 냄비 연출·결과는 작은 카드, 고르는 동안은 표준 창
  const compact = phase.k !== "pick";
  useEffect(() => onCompact?.(compact), [compact, onCompact]);

  const perk = useMemo(() => cookPerkOf(mePerkTitle(me)) ?? NO_COOK_PERK, [me]);
  const owned = useMemo(() => ownedOf(forage?.bag), [forage?.bag]);
  // 12/11 처음 고른 레시피: 요리 상태·가방이 오면 한 번 담는다 (렌더 중 한 번 — 앞 렌더 값으로 상태를 맞추는 React 방식)
  const [pendingInit, setPendingInit] = useState(initial ?? null);
  if (pendingInit && cook && forage) {
    setPendingInit(null);
    const r = recipeById(pendingInit.recipe);
    if (r) {
      const f = fillRecipe(r, owned);
      setSlots([...f.slots, ...Array(SLOTS - f.slots.length).fill(null)]);
      setPicked(r.id);
      setError(f.missing.length ? `재료가 모자라요. (${f.missing.join(", ")})` : null);
      if (pendingInit.times && pendingInit.times > 1) setTimes(pendingInit.times);
    }
  }
  const entries = useMemo(() => (cook ? bookEntries(cook, perk) : []), [cook, perk]);
  const rows = useMemo(() => bookRows(entries, owned), [entries, owned]);
  const shown = useMemo(() => filterRows(rows, filter), [rows, filter]);
  const known = (id: string) => entries.some((e) => e.recipe.id === id && e.known);
  const items = filled(slots);
  const recipe = shownRecipe(items, picked, known);
  const entry = recipe ? entries.find((e) => e.recipe.id === recipe.id) : undefined;
  const chance = entry?.chance ?? null;
  // 대성공은 10% + 칭호 (12/2 숙련도 없음)
  const great = entry?.great ?? Math.min(1, GREAT_CHANCE + perk.great);
  const total = cook ? Object.values(cook.food).reduce((n, k) => n + k, 0) : 0;
  const room = cook ? foodRoomFor(cook.food, recipe?.id ?? null, total, FOOD_TOTAL_MAX) : null;
  const qty = slotQty(slots, recipe);
  const left = leftAfter(owned, slots, qty);
  // 여러 번: 재료·요리 칸(최악 — 모두 대성공)으로 만들 수 있는 최대. 모르는 조합은 한 번만
  const maxTimes = cook ? timesMax(recipe, items, owned, cook.food) : 0;
  const n = Math.max(1, Math.min(times === "max" ? maxTimes : times, maxTimes));
  // 보일 칸 수: 고른 레시피 재료 수, 아니면 셋 (셋째 칸은 비워 둬도 된다)
  const shownSlots = recipe ? recipe.ing.length : SLOTS;
  // 12/10 선상 요리는 요트 「선상 그릴」에서만 (다른 곳이면 요리하기를 막는다 — 서버도 재료를 쓰지 않고 거절)
  const deckBlock = !!recipe?.deck && where !== "deck";

  /** 12/11 미리 고르기 [만들기]: 가까운 모닥불·바베큐 그릴로 걸어간다 (못 가면 그 까닭을 창에) */
  function goCook() {
    if (!recipe || !onGo) return;
    setError(onGo(recipe.id, n));
  }
  function take(r: Recipe) {
    const f = fillRecipe(r, owned);
    setSlots([...f.slots, ...Array(SLOTS - f.slots.length).fill(null)]);
    setPicked(r.id);
    setError(f.missing.length ? `재료가 모자라요. (${f.missing.join(", ")})` : null);
  }

  function clearSlot(i: number) {
    setSlots((s) => s.map((x, k) => (k === i ? null : x)));
    setPicked(null);
  }

  function put(i: number, id: string) {
    setSlots((s) => s.map((x, k) => (k === i ? id : x)));
    setPicked(null);
    setPicker(null);
  }

  function quietLoop() {
    stopLoop.current?.();
    stopLoop.current = null;
  }

  function doCook() {
    // 두 번 눌러도 한 번만
    if (!where || items.length < 2 || run.current || phase.k !== "pick") return;
    setError(null);
    const name = recipe ? `${recipe.name}${n > 1 ? ` ×${n}` : ""}` : "처음 보는 조합";
    const body = [items, where, picked && recipe?.id === picked ? picked : undefined, recipe ? n : 1] as const;
    // 클릭 안에서 소리를 깨워야 (아이폰·크롬 자동 재생 막기) 연출 소리·결과음이 난다
    unlockCookAudio();
    stopLoop.current = startCookingLoop();
    setPhase({ k: "cooking", at: nowMs(), name, chance, sending: false });
    run.current = startCookRun({
      ms: COOK_SHOW_MS,
      send: () => cookStore.cook(...body),
      onSend: () => setPhase((p) => (p.k === "cooking" ? { ...p, sending: true } : p)),
      onDone: (res) => {
        run.current = null;
        quietLoop();
        setPhase({ k: "result", view: resultCopy(res), res });
        // 결과 카드가 뜰 때 한 번 (여러 번 요리는 가장 좋은 결과의 소리)
        playCookSound(cookSoundOf(res));
      },
      onFail: (e) => {
        run.current = null;
        quietLoop();
        setPhase({ k: "pick" });
        setError(errorMessage(e));
      },
    });
  }

  /** 12/3 코스 만들기: 요리하기와 같은 냄비 연출·결과 카드 (요리 칸에서 요리가 빠진다) */
  function makeCourse(c: Course) {
    if (!where || run.current || phase.k !== "pick") return;
    setError(null);
    unlockCookAudio();
    stopLoop.current = startCookingLoop();
    setPhase({ k: "cooking", at: nowMs(), name: c.name, chance: courseChance(perk, c), sending: false });
    run.current = startCookRun({
      ms: COOK_SHOW_MS,
      send: () => cookStore.course([...c.parts], where),
      onSend: () => setPhase((p) => (p.k === "cooking" ? { ...p, sending: true } : p)),
      onDone: (res) => {
        run.current = null;
        quietLoop();
        setPhase({ k: "result", view: resultCopy(res), res });
        playCookSound(cookSoundOf(res));
      },
      onFail: (e) => {
        run.current = null;
        quietLoop();
        setPhase({ k: "pick" });
        setError(errorMessage(e));
      },
    });
  }

  /** 연출 중 [취소]: 보낸 것이 없으니 재료 그대로, 고른 칸·횟수 그대로 고르기 화면으로 */
  function cancelCook() {
    if (!run.current?.cancel()) return;
    run.current = null;
    quietLoop();
    setPhase({ k: "pick" });
  }

  function again() {
    // 12/3 코스 결과면 [코스] 칸으로 (고른 코스 그대로)
    if (phase.k === "result" && "course" in phase.res) {
      setPhase({ k: "pick" });
      setMode("course");
      return;
    }
    // 한 번 더: 같은 레시피를 다시 담는다 (재료가 없으면 비운 채)
    const r = phase.k === "result" && phase.res.recipe ? recipeById(phase.res.recipe) : null;
    setPhase({ k: "pick" });
    if (r) take(r);
    else {
      setSlots(Array(SLOTS).fill(null));
      setPicked(null);
    }
  }

  async function eatNow(food: string) {
    setEating(true);
    try {
      const r = await cookStore.eat(food);
      showToast(eatCopy(food, r.added, r.until - Date.now()), 4_000);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setEating(false);
    }
  }

  if (!cook || !forage) return <p className={cookErr ? ui.error : ui.hint}>{cookErr ?? "부엌을 정리하는 중…"}</p>;

  if (phase.k === "cooking") return <Cooking at={phase.at} name={phase.name} chance={phase.chance} sending={phase.sending} onCancel={cancelCook} />;
  if (phase.k === "result") {
    const v = phase.view;
    return (
      <div className={styles.stage}>
        <div className={styles.result} data-tone={v.tone}>
          <div className={styles.resultIcon}>
            <FoodIcon foodId={v.food} size={64} />
            {v.count > 1 && <span className={styles.times}>×{v.count}</span>}
          </div>
          <b className={styles.resultTitle} data-tone={v.tone}>
            {v.title}
          </b>
          {v.lines.map((l) => (
            <p key={l} className={styles.resultLine} title={l}>
              {l}
            </p>
          ))}
          {v.chip && (
            <span className={styles.buffChip} title="먹으면 걸리는 버프">
              {v.chip}
            </span>
          )}
          {v.desc && (
            <p className={styles.buffDesc} title={v.desc}>
              {v.desc}
            </p>
          )}
          {v.meta.map((l) => (
            <p key={l} className={styles.resultMeta} title={l}>
              {l}
            </p>
          ))}
          <div className={styles.resultActions}>
            {v.tone === "ok" || v.tone === "great" ? (
              <>
                <button type="button" className={cx(ui.button, ui.primary)} disabled={eating} onClick={() => void eatNow(v.food)}>
                  {eating ? "먹는 중…" : "바로 먹기"}
                </button>
                <button type="button" className={ui.button} onClick={again}>
                  한 번 더 만들기
                </button>
              </>
            ) : (
              <>
                <button type="button" className={cx(ui.button, ui.primary)} onClick={again}>
                  {v.tone === "mystery" ? "다시 고르기" : "다시 만들기"}
                </button>
                <button
                  type="button"
                  className={ui.button}
                  onClick={() => {
                    onClose();
                    bridge.emit("bag:open", { tab: "cook" });
                  }}
                >
                  요리 칸 보기
                </button>
              </>
            )}
          </div>
          {error && (
            <p className={ui.error} role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }

  // 12/3 [요리] · [코스] 바꾸기 (요리대 맨 위 작은 두 칸)
  const modeToggle = (
    <div className={fc.filters} role="group" aria-label="요리 · 코스">
      {(
        [
          ["cook", "요리"],
          ["course", "코스"],
        ] as const
      ).map(([k, label]) => (
        <button
          key={k}
          type="button"
          className={cx(ui.button, fc.filter)}
          aria-pressed={mode === k}
          onClick={() => {
            setMode(k);
            setError(null);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
  if (mode === "course" && !preview) return <CoursePanel cook={cook} perk={perk} picked={course} onPick={setCourse} onMake={makeCourse} head={modeToggle} error={error} />;

  const found = foundCount(cook.first);
  return (
    <div className={styles.panel}>
      <section className={cx(styles.bench, "more-fade")} aria-label="요리대" ref={watchMoreBelow}>
        {!preview && modeToggle}
        <p className={styles.lead}>{preview ? COOK_PREVIEW_LEAD : COOK_LEAD}</p>
        <div className={styles.slots} data-n={shownSlots}>
          {slots.slice(0, shownSlots).map((id, i) => (
            <button
              key={i}
              type="button"
              className={styles.slot}
              data-empty={!id || undefined}
              aria-label={id ? `${speciesById(id)?.name ?? id} 빼기` : `${i + 1}번 재료 칸 — 가방에서 고르기`}
              onClick={() => (id ? clearSlot(i) : setPicker(i))}
            >
              {id ? (
                <>
                  <b className={styles.have} data-short={(owned[id] ?? 0) < qty[i] * n || undefined} title="가진 수">
                    {owned[id] ?? 0}
                  </b>
                  <ItemIcon itemId={id} size={32} />
                  <span className={styles.slotName}>{speciesById(id)?.name ?? id}</span>
                  <span className={styles.slotNote}>×{qty[i] * n} 넣음</span>
                </>
              ) : (
                <>
                  <span className={styles.plus} aria-hidden="true">
                    +
                  </span>
                  <span className={styles.slotNote}>{i === 2 && !recipe ? "비워도 돼요" : "재료 고르기"}</span>
                </>
              )}
            </button>
          ))}
        </div>

        {recipe ? (
          <div className={styles.card}>
            <FoodIcon foodId={recipe.id} size={48} />
            <div className={styles.cardText}>
              <b>
                <span className={styles.dot} style={{ background: css(foodTint(recipe.id)) }} aria-hidden="true" /> {recipe.name}
              </b>
              <span className={cx(styles.buffChip, styles.cardChip)}>{buffChip(recipe.id)}</span>
              <span>{recipeBlurb(recipe)}</span>
              {/* 12/2 같은 요리는 하루 COOK_XP_DAILY_PER_RECIPE번까지만 경험치 */}
              <small className={styles.xpToday}>
                오늘 경험치 {Math.min(COOK_XP_DAILY_PER_RECIPE, cook?.xpToday?.[recipe.id] ?? 0)}/{COOK_XP_DAILY_PER_RECIPE}
              </small>
            </div>
          </div>
        ) : (
          <div className={cx(styles.card, styles.cardUnknown)}>
            <span className={styles.qmark} aria-hidden="true">
              ?
            </span>
            <div className={styles.cardText}>
              <b>{items.length < 2 ? "재료를 2개 이상 넣어 주세요" : "처음 보는 조합이에요"}</b>
              <span>
                {items.length < 2
                  ? "빈 칸을 눌러 직접 골라도 돼요."
                  : "틀린 조합이면 「정체불명 죽」이 나와요."}
              </span>
            </div>
          </div>
        )}

        <div className={styles.stats}>
          <div className={styles.stat}>
            <span>성공 확률</span>
            <strong className={styles.gold}>{chance === null ? "?" : pct(chance)}</strong>
            <small>
              {recipe && entry
                ? `${COOK_GRADE_LABEL[recipe.grade]} ${pct(COOK_CHANCE[recipe.grade])}${perk.success > 0 ? ` + 칭호 ${Math.round(perk.success * 100)}%p` : ""}`
                : "고르면 보여요"}
            </small>
          </div>
          <div className={styles.stat}>
            <span>대성공</span>
            <strong>{pct(great)}</strong>
            <small>{perk.great > 0 ? `${GREAT_SERVINGS}인분 · 칭호 +${Math.round(perk.great * 100)}%p` : `${GREAT_SERVINGS}인분이 나와요`}</small>
          </div>
        </div>

        {recipe && maxTimes > 0 && (
          <div className={styles.timesRow} role="group" aria-label="같은 요리 몇 번 만들까요">
            {TIMES_CHOICES.map((k) => (
              <button key={k} type="button" className={cx(ui.button, styles.timeBtn)} aria-pressed={times === k} disabled={k > maxTimes} onClick={() => setTimes(k)}>
                ×{k}
              </button>
            ))}
            <button type="button" className={cx(ui.button, styles.timeBtn)} aria-pressed={times === "max"} onClick={() => setTimes("max")}>
              최대 {maxTimes}
            </button>
          </div>
        )}
        {preview ? (
          <button type="button" className={cx(ui.button, ui.primary, styles.cookBtn)} disabled={!recipe || !!room || maxTimes < 1 || deckBlock} onClick={goCook}>
            {recipe && n > 1 ? `만들기 ×${n}` : "만들기"}
          </button>
        ) : (
          <button
            type="button"
            className={cx(ui.button, ui.primary, styles.cookBtn)}
            disabled={items.length < 2 || !!room || (!!recipe && maxTimes < 1) || deckBlock}
            onClick={doCook}
          >
            {recipe && n > 1 ? `요리하기 ×${n}` : "요리하기"}
          </button>
        )}
        {deckBlock && <p className={ui.error}>{preview ? COOK_DECK_ONLY_MSG : DECK_ONLY_MSG}</p>}
        {preview && !recipe && <p className={ui.hint}>레시피 북에서 만들 요리를 골라 주세요.</p>}
        {recipe && maxTimes < 1 && !room && !deckBlock && <p className={ui.error}>재료가 모자라요.</p>}
        {room && <p className={ui.error}>{room}</p>}
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        <p className={styles.foot}>
          {recipe
            ? `실패하면 「탄 ${recipe.name}」${josa(recipe.name, "이", "가")} 나와요.`
            : "넣은 재료는 성공해도 실패해도 사라져요."}
        </p>
      </section>

      <section className={styles.book} aria-label="레시피 북">
        <header className={styles.bookHead}>
          <b>레시피 북</b>
          <span>
            만들어 본 요리 {found}/{entries.length}
          </span>
        </header>
        {/* 12/1 거르기 칩 (전체 · 바로 가능 · 기본 · 고급 · 희귀) */}
        <div className={fc.filters} role="group" aria-label="레시피 거르기">
          {BOOK_FILTERS.map((f) => (
            <button key={f.k} type="button" className={cx(ui.button, fc.filter)} aria-pressed={filter === f.k} onClick={() => setFilter(f.k)}>
              {f.label}
              <small>{filterRows(rows, f.k).length}</small>
            </button>
          ))}
        </div>
        {/* 12/1 카드 판: 먹으면 걸리는 효과(칩 + 한 줄 설명)를 고르기 전에 보인다. 카드를 누르면 가방에서 재료를 담는다 */}
        <ul className={cx(fc.grid, styles.list, "more-fade")} data-book="" ref={watchMoreBelow}>
          {shown.map((r) =>
            r.status === "unknown" ? (
              <li key={r.recipe.id}>
                <div className={fc.card} data-unknown="">
                  <img src={foodSilhouetteUrl(r.recipe.id, 3)} width={48} height={48} alt="" aria-hidden="true" className={fc.icon} />
                  {/* 12/4 모르는 레시피도 이름·효과는 보이고, 재료는 등급마다 보이는 칸만 + 나오는 맵 (lib/cooking/view hintLines) */}
                  <b className={fc.name}>{r.recipe.name}</b>
                  <span className={fc.chip}>{buffChip(r.recipe.id)}</span>
                  <p className={fc.desc}>{descOf(r.recipe.id)}</p>
                  {r.hint && <IngLines lines={r.hint} className={fc.hints} />}
                  <span className={fc.foot}>
                    <span className={fc.ing}>재료 {r.recipe.ing.length}개</span>
                  </span>
                  <span className={fc.meta}>
                    {COOK_GRADE_LABEL[r.recipe.grade]}
                    {r.recipe.deck ? " · 선상" : ""}
                  </span>
                </div>
              </li>
            ) : (
              <li key={r.recipe.id}>
                <button
                  type="button"
                  className={fc.card}
                  data-short={r.status === "missing" || undefined}
                  aria-pressed={picked === r.recipe.id}
                  title={`${r.recipe.name} — ${descOf(r.recipe.id)}`}
                  onClick={() => take(r.recipe)}
                >
                  <FoodIcon foodId={r.recipe.id} size={48} className={fc.icon} />
                  <b className={fc.name}>
                    <span className={fc.dot} style={{ background: css(foodTint(r.recipe.id)) }} aria-hidden="true" />
                    {r.recipe.name}
                  </b>
                  <span className={fc.chip}>{buffChip(r.recipe.id)}</span>
                  <p className={fc.desc}>{descOf(r.recipe.id)}</p>
                  <span className={fc.foot}>
                    {ingChips(r.recipe, owned).map((g, i) => (
                      <span key={i} className={fc.ing} data-miss={g.missing || undefined} title={`${g.name} · ${ingredientSource(r.recipe.ing[i])}`}>
                        <ItemIcon itemId={g.icon} size={16} />
                        {g.missing ? `${g.have}/${g.need}` : `×${g.need}`}
                      </span>
                    ))}
                  </span>
                  <span className={fc.meta}>
                    {COOK_GRADE_LABEL[r.recipe.grade]} {pct(r.chance)}
                    {r.recipe.deck ? " · 선상" : ""}
                  </span>
                </button>
              </li>
            ),
          )}
          {shown.length === 0 && <li className={styles.empty}>{filter === "ready" ? "바로 만들 수 있는 요리가 없어요." : "레시피가 없어요."}</li>}
        </ul>
        <p className={styles.foot}>고급·희귀·전설은 처음 만들면 레시피가 다 열려요.</p>
      </section>

      {picker !== null && <Picker left={left} onPick={(id) => put(picker, id)} onClose={() => setPicker(null)} />}
    </div>
  );
}

/** 3초 냄비 연출: 가운데 냄비 + 바로 아래 진행 막대 (초 글자 없음) + [취소] (서버로 보낸 뒤엔 못 누른다) */
function Cooking({ at, name, chance, sending, onCancel }: { at: number; name: string; chance: number | null; sending: boolean; onCancel: () => void }) {
  const [t, setT] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    const step = () => {
      setT(performance.now() - at);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [at]);
  const frame = Math.floor(t / 240) % POT_FRAMES;
  const ratio = Math.min(1, t / COOK_SHOW_MS);
  return (
    <div className={styles.stage} role="status" aria-live="polite">
      <div className={styles.cooking}>
        <b className={styles.caption}>{cookingCaption(t)}</b>
        <div className={styles.potBox}>
          <img src={potUrl(frame, 3)} width={96} height={90} alt="" aria-hidden="true" className={styles.pot} />
        </div>
        <div className={styles.gauge} role="progressbar" aria-label="요리 진행" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
        <small className={styles.gaugeNote}>
          {name}
          {chance !== null && ` · 성공 확률 ${pct(chance)}`}
        </small>
        <button type="button" className={cx(ui.button, styles.cancelBtn)} disabled={sending} onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  );
}

/** 빈 재료 칸 → 가방에서 고르기 (남은 수가 있는 것만) */
function Picker({ left, onPick, onClose }: { left: Readonly<Record<string, number>>; onPick: (id: string) => void; onClose: () => void }) {
  const list = Object.entries(left)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ id, n, sp: speciesById(id) ?? bagSpecies(id) }))
    .filter((x) => !!x.sp)
    .sort((a, b) => a.sp!.cat.localeCompare(b.sp!.cat) || a.sp!.name.localeCompare(b.sp!.name, "ko"));
  return (
    <div className={styles.picker} role="dialog" aria-label="재료 고르기">
      <header className={styles.bookHead}>
        <b>가방에서 재료 고르기</b>
        <button type="button" className={ui.button} onClick={onClose}>
          닫기
        </button>
      </header>
      {list.length === 0 ? (
        <p className={ui.hint}>가방에 재료가 없어요.</p>
      ) : (
        <div className={styles.pickGrid}>
          {list.map(({ id, n, sp }) => (
            <button key={id} type="button" className={styles.pickItem} onClick={() => onPick(id)}>
              <b>{n}</b>
              <ItemIcon itemId={id} size={32} />
              <span>{sp!.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
