"use client";

import { Fragment, isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import {
  MANAGER_TITLE_ID,
  STAFF_TITLE_ID,
  TITLE_IDS,
  titleOfLook,
} from "@tomb/protocol";
import { api, errorMessage } from "@/lib/api";
import {
  burnNeedText,
  burnOf,
  GROUP_FRAME,
  mePerkTitle,
  perkShort,
  perkText,
  pioneerText,
  progressText,
  TITLE_GRADE_NAMES,
  TITLE_GROUP_NAMES,
  TITLE_GROUPS,
  TITLE_STYLE,
  TITLE_SUBS,
  TITLES,
  titleDef,
  titleDexMark,
  titleFrame,
  titleRare,
  titleSub,
  type TitleDef,
  type TitleGroup,
  type TitleSub,
} from "@/lib/titles";
import type { PlateGrade } from "@/lib/titlePlate";
import { titleLook } from "@/lib/titleLook";
import type { Me } from "@/lib/types";
import { titleNews } from "@/lib/hooks/useTitleNews";
import { ensureDepthTitleName } from "../deep/deepRaceData";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { wearTitle } from "./actions";
import TitlePlate, { type PlateSpec } from "./TitlePlate";
import BurnPlate from "./BurnPlate";
import burnStyles from "./BurnPlate.module.css";
import styles from "./TitlesPane.module.css";

// 가방 [칭호] 칸 (12/5 칭호 개편 v2 — 시안 ~/Desktop/목요일작업/칭호시안/v2/title_window_fold_*):
//  - 갈래별로 접고 펼친다. 갈래 줄 = 그 갈래 테 모양에 갈래 이름 · 가진 수/전체 · 진행 막대 · ★가진 희귀 수 · 화살표.
//    처음 열 때는 낀 칭호의 갈래·세부 종류만 펼친다. 낚시·채집·도감·사냥·출석·이웃은 세부 종류를 한 번 더 접는다.
//  - 맨 위 「가진 것만」(못 얻은 칭호 숨기기) · 「전부 펼치기 / 전부 접기」
//  - 칭호 카드 = 머리 위와 같은 칭호 판 그림(components/account/TitlePlate) + 등급 딱지 + 한 줄(얻었으면 능력, 아니면 얻는 법) + 희귀 칭호는 「희귀 · n명」
//  - 카드를 누르면 고르기만 하고 맨 위 자세히 칸(스크롤해도 위에 붙어 있다)에서 달고 뺀다 (11/16 그대로)
//  - 12/9 칭호 두 칸: [능력으로 끼기](효과만) · [머리 위에 달기](남에게 보이는 칭호). 같은 칭호를 두 칸에 같이 껴도 된다.
//    카드 아랫줄에 작은 딱지 「능력」·「보임」 (카드 높이는 그대로)
// 12/5 운영자 전용 칭호 「서버비 내는 사람」은 없앴다 (운영자도 아무 칭호나 낀다 — 모든 칭호를 얻은 것으로 본다). 11/16 매니저만: 매니저 전용 칭호 카드 (예전 모양 그대로).
// 12/7 셀렉트숍 한 벌 칭호 5개(lib/titles TITLE_STYLE)도 판 그림 대신 예전 특별 카드 그대로 (머리 위 TitleView와 같은 모양 — 레드카펫 마키·눈 덮인 얼음판 …).
// 12/7 「소각」 갈래 (평생 소각 칭호 5개): 불타는 판(BurnPlate) + 「소각」 딱지 · 카드 줄은 얻었든 아니든 능력(짧게), 필요량은 아랫줄 오른쪽 · 자세히 칸은 얻는 법 · 진행 · 능력 전부.
//  운영자 계정은 소각이 막혀 있어 소각 칭호만은 얻은 것으로 보지 않는다 (lib/titlesServer).

/** 매니저 전용 칭호 정의와 그 밖의 모든 칭호 */
const MGR_DEF = titleDef(MANAGER_TITLE_ID);
/** 12/5 운영자 전용 「서버비 내는 사람」 (운영자에게만 따로 보인다 — 골라 끼는 칭호) */
const STAFF_DEF = titleDef(STAFF_TITLE_ID);
const LISTED = TITLES.filter((t) => !t.manager && !t.staffOnly);
/** 11/16 화면에 늘어놓는 차례 (갈래 차례대로) — 처음 고를 칭호(얻은 것 중 맨 앞)를 찾을 때 */
const ORDERED = TITLE_GROUPS.flatMap((g) =>
  LISTED.filter((t) => t.group === g),
);

type Act = (task: () => Promise<void>, done: string) => Promise<void>;

/** 마지막으로 받은 칭호 상태 (계정마다, 이 화면 메모리) — 다시 열 때 먼저 보여 줘 회색 → 흰색 깜빡임이 없게 */
const lastSeen = new Map<
  string,
  {
    earned: string[];
    progress: Record<string, number>;
    holders: Record<string, number>;
    favs: string[];
  }
>();
/** 12/17 즐겨찾기 칭호 최대 수 (운영자 5 → 3 — 서버 lib/store/titleMarks TITLE_FAV_MAX와 같다) */
const FAV_MAX = 3;
/** 12/5 펼친 갈래 (계정마다, 이 화면 메모리 — 가방을 닫았다 열어도 그대로) */
const openMemo = new Map<string, { open: string[]; own: boolean }>();

const isPlateGrade = (g: TitleDef["grade"]): g is PlateGrade => g !== "manager";
/** 칭호 → 판 그림 (null = 판 없는 예전 모양: 매니저 · 셀렉트숍 한 벌 칭호 · 소각 칭호는 따로 BurnPlate) */
const specOf = (t: TitleDef): PlateSpec | null => {
  if (!isPlateGrade(t.grade) || TITLE_STYLE[t.id] || burnOf(t.id)) return null;
  const rare = titleRare(t);
  // 12/6 칭호 모습 (lib/titleLook — 머리 위와 같은 판·글자 색·날개, 칭호 창은 멈춘 그림)
  const look = titleLook(t);
  return {
    name: t.name,
    frame: titleFrame(t),
    grade: t.grade,
    dex: titleDexMark(t),
    rare,
    tone: look.plate,
    text: look.text,
    crestTint: look.crestTint,
    wings: look.wings,
  };
};
const subId = (g: TitleGroup, k: string) => `${g}|${k}`;

/** 「전부 펼치기」로 펼칠 것: 갈래 전부 + 칭호가 있는 세부 종류 전부 */
const ALL_FOLD_IDS: readonly string[] = TITLE_GROUPS.flatMap((g) => [
  g,
  ...(TITLE_SUBS[g] ?? [])
    .filter((s) => LISTED.some((t) => t.group === g && titleSub(t) === s.key))
    .map((s) => subId(g, s.key)),
]);

/** 처음 펼칠 것: 낀 칭호(보이는 칭호, 없으면 능력 칭호)의 갈래와 세부 종류 */
function initialOpen(worn: string | null): string[] {
  const t = titleDef(worn);
  if (!t || t.manager) return [];
  const sub = titleSub(t);
  return sub ? [t.group, subId(t.group, sub)] : [t.group];
}

export default function TitlesPane({
  me,
  pending,
  act,
}: {
  me: Me;
  pending: boolean;
  act: Act;
}) {
  // 처음 그림: 운영자는 내 정보의 staff로 처음부터 모두 얻은 것으로, 아니면 마지막으로 받은 값, 그것도 없으면 "불러오는 중"(null)
  const [earned, setEarned] = useState<Set<string> | null>(() =>
    me.staff
      ? new Set(TITLE_IDS.filter((id) => (id !== MANAGER_TITLE_ID || me.manager) && !burnOf(id)))
      : lastSeen.has(me.accountId)
        ? new Set(lastSeen.get(me.accountId)!.earned)
        : null,
  );
  /** 이번에 열었을 때 처음 본 새 칭호 ("NEW" — 닫았다 다시 열면 사라진다) */
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  /** 진행 수치 (처치 1,234/5,000 등)와 운영자 계정 표시 */
  const [progress, setProgress] = useState<Record<string, number>>(
    () => lastSeen.get(me.accountId)?.progress ?? {},
  );
  /** 12/5 희귀 칭호 가진 사람 수 */
  const [holders, setHolders] = useState<Record<string, number>>(
    () => lastSeen.get(me.accountId)?.holders ?? {},
  );
  const [staff, setStaff] = useState(me.staff === true);
  /** 12/17 즐겨찾기 칭호 (누른 순서) */
  const [favs, setFavs] = useState<string[]>(() => lastSeen.get(me.accountId)?.favs ?? []);
  const [error, setError] = useState<string | null>(null);
  // 지금 낀 칭호는 내 정보에서 — 끼우고 빼면 바로 바뀐다. 12/9 보이는 칭호 = 착용 목록, 능력 칭호 = me.perkTitle
  const equipped = titleOfLook(me.equipped.map((e) => e.itemId));
  const perkWorn = mePerkTitle(me);
  /** 11/16 고른 칭호 (null = 아직 안 고름 → 낀 칭호, 없으면 얻은 것 중 맨 앞) */
  const [sel, setSel] = useState<string | null>(null);
  /** 12/5 펼친 갈래·세부 종류 id · 가진 것만 */
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(openMemo.get(me.accountId)?.open ?? initialOpen(equipped ?? perkWorn)),
  );
  const [ownOnly, setOwnOnly] = useState<boolean>(
    () => openMemo.get(me.accountId)?.own ?? false,
  );
  /** 한 번이라도 펼친 칸 (그 안 카드는 그때 처음 그린다 — 처음 열 때 칭호 판을 한꺼번에 그리지 않게) */
  const [mounted, setMounted] = useState<Set<string>>(
    () => new Set(openMemo.get(me.accountId)?.open ?? initialOpen(equipped ?? perkWorn)),
  );
  const raf = useRef(0);

  useEffect(() => {
    let alive = true;
    // 12/5 「지난주 심해 ○○m」 칭호 이름의 기록도 같이 (세션에 한 번)
    Promise.all([api.titles(), ensureDepthTitleName()])
      .then(([r]) => {
        if (!alive) return;
        setEarned(new Set(r.earned));
        setFresh(new Set(r.unseen));
        setProgress(r.progress ?? {});
        setHolders(r.holders ?? {});
        setStaff(r.staff === true);
        setFavs(r.favs ?? []);
        lastSeen.set(me.accountId, {
          earned: r.earned,
          progress: r.progress ?? {},
          holders: r.holders ?? {},
          favs: r.favs ?? [],
        });
        // 칸을 열었으니 본 것으로 (가방 단추 점이 꺼진다)
        if (r.unseen.length)
          void api.titleMarks({ seen: r.unseen }).catch(() => undefined);
        titleNews.set([]);
      })
      .catch((e: unknown) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
      cancelAnimationFrame(raf.current);
    };
    // 계정은 열려 있는 동안 바뀌지 않는다 (처음 한 번만)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    openMemo.set(me.accountId, { open: [...open], own: ownOnly });
  }, [open, ownOnly, me.accountId]);

  /** 12/9 능력 칭호 칸 끼기·빼기 (효과만 — 머리 위는 그대로) */
  function togglePerk(t: TitleDef) {
    // 11/16 빼고 나도 고른 카드가 다른 칭호로 넘어가지 않게 지금 것으로 붙잡아 둔다
    setSel(t.id);
    if (perkWorn === t.id)
      void act(() => wearTitle(null, "perk"), `능력 칭호 「${t.name}」을(를) 뺐어요.`);
    else
      void act(
        () => wearTitle(t.id, "perk"),
        `「${t.name}」을(를) 능력 칭호로 꼈어요. 효과만 적용돼요.`,
      );
  }

  /** 12/9 보이는 칭호 칸 달기·빼기 (머리 위·이름 옆 — 능력은 그대로) */
  function toggleLook(t: TitleDef) {
    setSel(t.id);
    if (equipped === t.id)
      void act(() => wearTitle(null, "look"), `머리 위 칭호 「${t.name}」을(를) 뺐어요.`);
    else
      void act(
        () => wearTitle(t.id, "look"),
        `칭호 「${t.name}」을(를) 머리 위에 달았어요.`,
      );
  }

  /** 12/17 즐겨찾기 켜기·끄기 (5개가 차 있으면 안내만) */
  function toggleFav(t: TitleDef) {
    const on = !favs.includes(t.id);
    if (on && favs.length >= FAV_MAX) {
      void act(async () => undefined, `즐겨찾기는 ${FAV_MAX}개까지예요`);
      return;
    }
    void act(async () => {
      const r = await api.titleFav(t.id, on);
      setFavs(r.favs);
      const last = lastSeen.get(me.accountId);
      if (last) last.favs = r.favs;
    }, on ? `「${t.name}」을(를) 즐겨찾기에 넣었어요.` : `「${t.name}」을(를) 즐겨찾기에서 뺐어요.`);
  }

  /** 칭호 카드 한 칸 (얻은 칭호는 오른쪽 위에 즐겨찾기 별 — 카드 단추 밖 형제로) */
  function cell(t: TitleDef, only?: string) {
    const got = !!earned?.has(t.id);
    const fav = favs.includes(t.id);
    return (
      <li key={t.id} className={styles.cell}>
        {card(t, only)}
        {got && (
          <button
            type="button"
            className={styles.fav}
            data-on={fav || undefined}
            aria-pressed={fav}
            aria-label={fav ? `${t.name} 즐겨찾기 빼기` : `${t.name} 즐겨찾기`}
            disabled={pending}
            onClick={() => toggleFav(t)}
          >
            {fav ? "★" : "☆"}
          </button>
        )}
      </li>
    );
  }

  /** 갈래·세부 종류 접기·펼치기 (처음 펼치는 칸은 그려 놓고 다음 프레임에 펼쳐 미끄러지게) */
  function toggleOpen(id: string) {
    if (open.has(id)) {
      setOpen((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      return;
    }
    const add = () =>
      setOpen((s) => {
        const n = new Set(s);
        n.add(id);
        return n;
      });
    if (mounted.has(id)) add();
    else {
      setMounted((s) => new Set(s).add(id));
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(
        () => (raf.current = requestAnimationFrame(add)),
      );
    }
  }

  // 12/6 「전부 펼치기」는 세부 종류(낚시·사냥 등)까지 다 펼친다
  const allOpen = ALL_FOLD_IDS.every((id) => open.has(id));
  function foldAll() {
    if (allOpen) {
      setOpen(new Set());
      return;
    }
    setMounted((s) => new Set([...s, ...ALL_FOLD_IDS]));
    setOpen((s) => new Set([...s, ...ALL_FOLD_IDS]));
  }
  /** 12/6 「가진 것만」: 하나도 없는 갈래·세부 종류 줄(0/n)은 숨긴다 */
  const hideEmpty = (list: readonly TitleDef[]) =>
    ownOnly && !!earned && !list.some((t) => earned.has(t.id));

  const total = earned ? LISTED.filter((t) => earned.has(t.id)).length : 0;
  // 매니저 전용 칭호는 매니저에게만 (내 정보의 manager, 또는 서버가 얻은 칭호로 알려 준 것)
  const mgr = !!MGR_DEF && (me.manager === true || !!earned?.has(MGR_DEF.id));
  const firstOwned =
    (mgr && MGR_DEF && earned?.has(MGR_DEF.id)
      ? MGR_DEF
      : ORDERED.find((t) => earned?.has(t.id))
    )?.id ?? null;
  const pick = titleDef(sel ?? equipped ?? perkWorn ?? firstOwned);
  const pickGot = !!pick && !!earned?.has(pick.id);
  const pickOn = !!pick && equipped === pick.id;
  const pickPerk = !!pick && perkWorn === pick.id;
  const pickSpec = pick ? specOf(pick) : null;
  const pickBurn = burnOf(pick?.id);

  /** 진행도 한 줄 (못 얻은 칭호는 막대 + 숫자, 개척자는 번호·달성 날짜, 운영자는 "운영자") — 자세히 칸 */
  function progressOf(t: TitleDef, got: boolean) {
    if (staff) return <span className={styles.progress}>운영자</span>;
    // 12/7 소각 칭호: 얻었어도 평생 소각량 한 줄 (「포인트 소각 레이스에서 23,000P를 태웠어요 (다음 5만P)」)
    if (got && burnOf(t.id) && progress.burn !== undefined) return <span className={styles.progress}>{progressText(t, progress.burn)}</span>;
    if (!got && t.metric && progress[t.metric] !== undefined)
      return (
        <span className={styles.progress}>
          <span className={styles.bar} aria-hidden="true">
            <span
              style={{
                width: `${Math.round(Math.min(1, (progress[t.metric] ?? 0) / (t.need ?? 1)) * 100)}%`,
              }}
            />
          </span>
          {progressText(t, progress[t.metric] ?? 0)}
        </span>
      );
    // 11/15 개척자: 번호·달성 날짜
    if (got && t.metric === "pioneer" && progress.pioneer)
      return (
        <span className={styles.progress}>
          {pioneerText(progress.pioneer, progress.pioneerAt)}
        </span>
      );
    return null;
  }

  /** 희귀 띠 글 (「희귀 · 3명」 · 서버에 한 사람은 「서버 한 명」) */
  function rareText(t: TitleDef): string | null {
    const r = titleRare(t);
    if (!r) return null;
    const n = holders[t.id];
    return `${r === "only" ? "서버 한 명" : "희귀"}${n !== undefined && r !== "only" ? ` · ${n.toLocaleString("ko-KR")}명` : ""}`;
  }

  /** 칭호 카드 하나 (누르면 고르기만 — 끼고 빼기는 위 자세히 칸 단추) */
  function card(t: TitleDef, only?: string) {
    const loading = earned === null;
    const got = !!earned?.has(t.id);
    const on = equipped === t.id;
    const perkOn = perkWorn === t.id;
    const short = perkShort(t);
    const spec = specOf(t);
    const rare = rareText(t);
    const burn = burnOf(t.id);
    // 12/7 소각 칭호는 얻기 전에도 능력을 보인다 (얻는 법 = 필요량은 아랫줄 오른쪽)
    const line = loading ? "불러오는 중…" : got || burn ? short || t.how : t.how;
    return (
      <button
        type="button"
        className={cx(styles.title, burn && burnStyles.card)}
        data-grade={t.grade}
        data-tier={burn?.tier}
        data-style={TITLE_STYLE[t.id]}
        data-earned={got || undefined}
        data-worn={on || perkOn || undefined}
        data-loading={loading || undefined}
        data-rare={rare ? "" : undefined}
        aria-busy={loading || undefined}
        aria-pressed={pick?.id === t.id}
        aria-label={`${t.name}${only ? `, ${only}` : ""}, ${TITLE_GRADE_NAMES[t.grade]}, ${loading ? "불러오는 중" : got ? (on || perkOn ? [perkOn && "능력 칭호", on && "머리 위 칭호"].filter(Boolean).join("·") : "얻은 칭호") : "아직 못 얻은 칭호"}${rare ? `, ${rare}` : ""}${short ? `, ${short}` : ""}`}
        onClick={() => setSel(t.id)}
      >
        <span className={styles.top}>
          {burn ? (
            <BurnPlate tier={burn.tier} name={burn.name} maxH={36} className={styles.plate} />
          ) : spec ? (
            <TitlePlate spec={spec} className={styles.plate} />
          ) : (
            <span className={styles.name}>「{t.name}」</span>
          )}
          <span className={cx(styles.grade, burn && burnStyles.chip)}>{burn ? "소각" : TITLE_GRADE_NAMES[t.grade]}</span>
        </span>
        <span className={styles.how}>
          {/* 12/7 소각 칭호 능력은 여럿이라 효과 하나가 두 줄로 갈리지 않게 (「입질 −7%」) — 넘치면 둘째 줄 끝 말줄임 */}
          {burn && !loading && short
            ? short.split(" · ").map((x, i, all) => (
                <Fragment key={i}>
                  {i > 0 && " "}
                  <span className={burnStyles.fx}>
                    {x}
                    {i < all.length - 1 && " ·"}
                  </span>
                </Fragment>
              ))
            : line}
        </span>
        {/* 12/6 맨 아랫줄은 늘 자리를 잡아 둔다 (착용·NEW 왼쪽 · 희귀 띠 오른쪽) — 배지가 있든 없든 카드 높이가 같게 */}
        <span className={styles.foot}>
          {/* 12/9 낀 칸 딱지: 능력(효과) · 보임(머리 위) — 한 줄에 나란히 */}
          {(perkOn || on) && (
            <span className={styles.slots}>
              {perkOn && <span className={styles.worn} data-slot="perk">능력</span>}
              {on && <span className={styles.worn}>보임</span>}
            </span>
          )}
          {fresh.has(t.id) && <span className={styles.new}>NEW</span>}
          {burn && <span className={burnStyles.needTag}>평생 {burnNeedText(burn.need)}</span>}
          {rare && (
            <span
              className={styles.rare}
              data-only={titleRare(t) === "only" || undefined}
            >
              {rare}
            </span>
          )}
        </span>
      </button>
    );
  }

  /** 갈래 줄·세부 종류 줄 (그 테 모양 이름 · 가진 수/전체 · 진행 막대 · ★가진 희귀 수 · 화살표) */
  function header(
    id: string,
    plate: PlateSpec | ReactNode,
    list: readonly TitleDef[],
    sub: boolean,
    label: string,
  ) {
    const got = earned ? list.filter((t) => earned.has(t.id)).length : 0;
    const rr = earned
      ? list.filter((t) => earned.has(t.id) && titleRare(t)).length
      : 0;
    const isOpen = open.has(id);
    return (
      <button
        type="button"
        className={styles.gh}
        aria-expanded={isOpen}
        aria-label={`${label} 칭호 ${earned ? `${got}/${list.length}` : ""}, ${isOpen ? "접기" : "펼치기"}`}
        onClick={() => toggleOpen(id)}
      >
        {isValidElement(plate) ? plate : <TitlePlate spec={plate as PlateSpec} className={styles.gp} />}
        <span className={styles.gc}>
          <b>{earned ? got : "–"}</b>/{list.length}
        </span>
        <span
          className={cx(styles.gbar, sub && styles.subBar)}
          aria-hidden="true"
        >
          <span
            style={{
              width: `${Math.round((got / Math.max(1, list.length)) * 100)}%`,
            }}
          />
        </span>
        <span className={styles.sp} />
        {rr > 0 && <span className={styles.rr}>★{rr}</span>}
        <span className={styles.arr} aria-hidden="true">
          ▶
        </span>
      </button>
    );
  }

  const shownOf = (list: readonly TitleDef[]) =>
    ownOnly && earned ? list.filter((t) => earned.has(t.id)) : list;

  function subBlock(g: TitleGroup, s: TitleSub, list: readonly TitleDef[]) {
    const id = subId(g, s.key);
    const isOpen = open.has(id);
    return (
      <div
        key={id}
        className={cx(styles.grp, styles.sub)}
        data-open={isOpen || undefined}
      >
        {header(
          id,
          { name: s.label, frame: s.frame, grade: "bronze", dex: s.dex },
          list,
          true,
          s.label,
        )}
        <div className={styles.gb}>
          <div>
            {mounted.has(id) && (
              <ul className={styles.list}>
                {shownOf(list).map((t) => (
                  cell(t)
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.pane}>
      <div className={styles.bar2}>
        <span>
          얻은 칭호 {earned ? total : "–"}/{LISTED.length}
          {staff && " · 운영자는 모든 칭호를 쓸 수 있어요"}
        </span>
        <span className={styles.sp} />
        <button
          type="button"
          className={styles.chip}
          data-on={ownOnly || undefined}
          aria-pressed={ownOnly}
          onClick={() => setOwnOnly((v) => !v)}
        >
          <i aria-hidden="true" />
          가진 것만
        </button>
        <button type="button" className={styles.chip} onClick={foldAll}>
          {allOpen ? "전부 접기" : "전부 펼치기"}
        </button>
      </div>
      {/* 12/9 지금 낀 두 칸 — 능력(효과) · 머리 위(보임), 누르면 그 칭호 자세히 */}
      <div className={styles.slotBar} aria-label="지금 낀 칭호">
        {([["perk", "능력", perkWorn], ["look", "머리 위", equipped]] as const).map(([k, label, id]) => (
          <button
            key={k}
            type="button"
            className={styles.slotBtn}
            disabled={!id}
            aria-pressed={!!id && pick?.id === id}
            onClick={() => id && setSel(id)}
          >
            <span className={styles.worn} data-slot={k === "perk" ? "perk" : undefined}>{label}</span>
            <b>{(id && titleDef(id)?.name) || "없음"}</b>
          </button>
        ))}
      </div>
      {/* 11/16 고른 칭호 자세히 (스크롤해도 맨 위에 붙어 있다) */}
      <section
        className={styles.detail}
        data-burn={pickBurn ? "" : undefined}
        aria-label="고른 칭호"
        aria-live="polite"
      >
        {pick ? (
          <>
            <div className={styles.detailTop}>
              <span
                className={styles.detailHead}
                data-grade={pick.grade}
                data-style={TITLE_STYLE[pick.id]}
                data-earned={pickGot || undefined}
              >
                {pickBurn ? (
                  <BurnPlate tier={pickBurn.tier} name={pickBurn.name} maxH={36} className={styles.plate} />
                ) : pickSpec ? (
                  <TitlePlate spec={pickSpec} className={styles.plate} />
                ) : (
                  <b
                    className={styles.detailName}
                    data-grade={pick.grade}
                    data-style={TITLE_STYLE[pick.id]}
                    data-earned={pickGot || undefined}
                  >
                    「{pick.name}」
                  </b>
                )}
                <span className={cx(styles.grade, pickBurn && burnStyles.chip)} data-tier={pickBurn?.tier}>
                  {pickBurn ? "소각" : TITLE_GRADE_NAMES[pick.grade]}
                </span>
                {(pickPerk || pickOn) && (
                  <span className={styles.slots}>
                    {pickPerk && <span className={styles.worn} data-slot="perk">능력</span>}
                    {pickOn && <span className={styles.worn}>보임</span>}
                  </span>
                )}
              </span>
              {/* 12/9 두 칸 단추: 능력으로 끼기(효과만) · 머리 위에 달기(남에게 보이는 칭호). 낀 칸은 [빼기] */}
              {earned === null || !pickGot ? (
                <button type="button" className={cx(ui.button, styles.wear)} disabled>
                  {earned === null ? "불러오는 중…" : "아직 못 얻었어요"}
                </button>
              ) : (
                <span className={styles.wears}>
                  <button
                    type="button"
                    className={cx(ui.button, !pickPerk && ui.primary, styles.wearBtn)}
                    disabled={pending}
                    aria-label={pickPerk ? "능력 칭호에서 빼기" : "능력 칭호로 끼기"}
                    onClick={() => togglePerk(pick)}
                  >
                    {pickPerk ? "능력 빼기" : "능력으로 끼기"}
                  </button>
                  <button
                    type="button"
                    className={cx(ui.button, !pickOn && ui.primary, styles.wearBtn)}
                    disabled={pending}
                    aria-label={pickOn ? "머리 위 칭호에서 빼기" : "머리 위에 달기"}
                    onClick={() => toggleLook(pick)}
                  >
                    {pickOn ? "머리 위 빼기" : "머리 위에 달기"}
                  </button>
                </span>
              )}
            </div>
            <p className={styles.detailHow}>{pick.how}</p>
            {earned !== null && !staff && progressOf(pick, pickGot)}
            <p
              className={styles.detailPerk}
              data-none={!perkText(pick) || undefined}
            >
              {perkText(pick) || "칭호 능력은 없어요."}
            </p>
          </>
        ) : (
          <p className={styles.detailHow}>
            {earned === null
              ? "불러오는 중…"
              : "아직 얻은 칭호가 없어요. 카드를 누르면 얻는 법을 볼 수 있어요."}
          </p>
        )}
      </section>
      {error && <p className={ui.error}>{error}</p>}
      {/* 12/17 즐겨찾기 줄 (PC 한 줄 다섯 칸 · 폰은 원래 칸 수대로). 원래 갈래 목록에도 그대로 있다 */}
      {earned && favs.some((id) => earned.has(id)) && (
        <section className={styles.group} aria-label="즐겨찾기 칭호">
          <h3 className={styles.heading}>
            즐겨찾기<span className={styles.count}> {favs.filter((id) => earned.has(id)).length}/{FAV_MAX}</span>
          </h3>
          <ul className={cx(styles.list, styles.favList)}>
            {favs.flatMap((id) => {
              const t = titleDef(id);
              return t && earned.has(id) ? [cell(t)] : [];
            })}
          </ul>
        </section>
      )}
      {staff && STAFF_DEF && (
        <section className={styles.group} aria-label="운영자 전용 칭호">
          <h3 className={styles.heading}>
            운영자 전용<span className={styles.count}> 1/1</span>
          </h3>
          <ul className={styles.list}>
            {cell(STAFF_DEF, "운영자 전용 칭호")}
          </ul>
        </section>
      )}
      {mgr && MGR_DEF && (
        <section className={styles.group} aria-label="매니저 전용 칭호">
          <h3 className={styles.heading}>
            매니저 전용<span className={styles.count}> 1/1</span>
          </h3>
          <ul className={styles.list}>
            {cell(MGR_DEF, "매니저 전용 칭호")}
          </ul>
        </section>
      )}
      {TITLE_GROUPS.map((g) => {
        const list = LISTED.filter((t) => t.group === g);
        const subs = TITLE_SUBS[g];
        const isOpen = open.has(g);
        if (hideEmpty(list)) return null;
        return (
          <section
            key={g}
            className={styles.grp}
            data-open={isOpen || undefined}
            aria-label={`${TITLE_GROUP_NAMES[g]} 칭호`}
          >
            {header(
              g,
              g === "burn" ? (
                // 12/7 소각 갈래 줄: 갈래 이름을 불타는 판에 (판 모양 테가 아니다)
                <BurnPlate tier={2} name={TITLE_GROUP_NAMES[g]} maxH={30} className={styles.gp} />
              ) : (
                {
                  name: TITLE_GROUP_NAMES[g],
                  frame: GROUP_FRAME[g],
                  grade: "silver",
                }
              ),
              list,
              false,
              TITLE_GROUP_NAMES[g],
            )}
            <div className={styles.gb}>
              <div>
                {mounted.has(g) && (
                  <div className={styles.gin}>
                    {subs ? (
                      subs.map((s) => {
                        const sl = list.filter((t) => titleSub(t) === s.key);
                        return sl.length && !hideEmpty(sl)
                          ? subBlock(g, s, sl)
                          : null;
                      })
                    ) : (
                      <ul className={styles.list}>
                        {shownOf(list).map((t) => (
                          cell(t)
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
