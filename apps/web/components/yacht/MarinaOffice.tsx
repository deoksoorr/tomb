"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MARINA_BERTHS, isDinghyBerth, marinaBerth, marinaBerthOpen } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import { meStore } from "@/lib/hooks/useMe";
import { RECLAIM_DAYS } from "@/lib/housing/catalog";
import {
  berthLabel,
  DINGHY_BERTH_NS,
  MARINA_BERTH_COUNT,
  YACHT_DESIGN_IDS,
  YACHT_DESIGN_INFO,
  YACHT_DYE_PART_NAME,
  YACHT_DYE_PARTS,
  YACHT_NAME_MAX,
  YACHT_TIER_IDS,
  YACHT_TIERS,
  yachtDefaultName,
  yachtFurnitureCap,
  type YachtDesignId,
  type YachtTierId,
} from "@/lib/yacht/catalog";
import { yachtApi } from "@/lib/yacht/client";
import type { MarinaResponse, MarinaYacht, MyYachtResponse, PublicYacht } from "@/lib/yacht/types";
import { colorLabel, swatchStyle } from "@/lib/dye/look";
import { LotCards, type LotCard } from "../housing/CampLotPicker";
import { BuySteps, fmt, OfficeTabs, PicCards, SaleForm, SaleWarn, StagePreview, SwatchRow, type PicCard } from "../housing/parts";
import styles from "../housing/housing.module.css";
import d from "../housing/caravanDesign.module.css";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import YachtPaint from "./YachtPaint";
import { yachtPic } from "./yachtPic";
import YachtPicView from "./YachtPicView";
import { DinghyBrowse, DinghyPanel } from "./DinghyPanel";

// 12/9 달물결 마리나 사무소 창 (사무소 창구 E → bridge "marina:office" → MarinaLayer가 연다).
// 12/10 운영자 「기존 분양 창 구성과 똑같이」: 분양 사무소·포구 부동산·캠핑장 분양 창(OfficeDialog)과 같은 공용 조각(housing/parts · CampLotPicker)을 그대로 쓴다.
//  탭 = [내 요트](요트가 없으면 분양 — 카라반처럼 1 칸 고르기 → 2 디자인·색 고르기 → 이름 + 분양받기) · [칸 옮기기](주인만 — 이사하기 모양, 확인 카드) · [둘러보기].
//  큰 바다 미리보기 무대는 없다 — 디자인 5종·단계 1~3은 카드 안 작은 그림 + 글 (포구 오두막 겉모습·터 크기 카드와 같은 칸).
// 값은 모두 서버 값표(prices) 그대로 보여 준다.
// 12/10 운영자 「집처럼 채널마다 한 척씩인데, 두 번째 배부터 값은 10배로」: 창은 「지금 채널의 내 배」 기준 (my.ch). 다른 채널에 내 배가 있으면 분양가 10배 줄(buyExtra),
//  칸 옮기기는 같은 채널 안 빈 칸으로만 (12/10 운영자), [둘러보기]는 지금 채널 마리나만.

type Tab = "mine" | "move" | "browse";
const BUY_STEPS = ["칸 고르기", "디자인·색 고르기"] as const;
const HOUR = 3_600_000;
const waitText = (ms: number) => {
  const h = Math.max(1, Math.ceil(ms / HOUR));
  return h >= 24 ? `${Math.floor(h / 24)}일${h % 24 ? ` ${h % 24}시간` : ""}` : `${h}시간`;
};
/** 한 쪽에 칸이 여럿일 때 위에서부터 (둘 · 셋 · 넷) */
const ROW_WORDS: Record<number, readonly string[]> = { 2: ["위", "아래"], 3: ["위", "가운데", "아래"], 4: ["맨 위", "위에서 둘째", "위에서 셋째", "맨 아래"] };
/**
 * 칸 위치 한 줄 (손가락 A·B · 서쪽·동쪽 — 12/10 6칸: 뒤 부잔교 동쪽은 셋이라 위·가운데·아래).
 * 12/13 8칸: 뒤 부잔교 서쪽도 셋(3·7·8번)이라 위·가운데·아래 — 요트 칸끼리 위에서부터 센다
 */
const berthWhere = (n: number) => {
  const b = marinaBerth(n);
  if (!b) return "";
  const same = MARINA_BERTHS.filter((o) => o.finger === b.finger && o.side === b.side && marinaBerthOpen(o.n)).sort((p, q) => p.row - q.row);
  const word = same.length > 1 ? ROW_WORDS[same.length]?.[same.findIndex((o) => o.n === n)] : undefined;
  return `${b.finger === 0 ? "앞" : "뒤"} 부잔교 ${b.side === "W" ? "서쪽" : "동쪽"}${word ? ` ${word}` : ""}`;
};

/** 12/10 운영자 「채널당 6척 한정을 눈에 띄게, 빈 칸은 남은 칸 N/6」 (12/13 8척 — MARINA_BERTH_COUNT) — 칸 고르기 위 금색 작은 띠 (집 분양 창 주의 꼬리표·분양 단추 위 한 줄 모양) */
function LimitBand({ marina }: { marina: MarinaResponse | null }) {
  const left = marina ? Math.max(0, MARINA_BERTH_COUNT - marina.yachts.length) : null;
  return (
    <p className={styles.warnLine} role="note">
      <span className={styles.warnTag}>한정</span>
      채널당 {MARINA_BERTH_COUNT}척 한정
      {left !== null ? ` · 이 채널 남은 칸 ${left}/${MARINA_BERTH_COUNT}` : ""}
    </p>
  );
}

const shipName = (y: Pick<PublicYacht, "name" | "design" | "tier">) => y.name || yachtDefaultName(y.design, y.tier);

/** 카드 그림 칸 (카라반 모델 카드와 같은 .modelPic) */
function ModelPic({ y }: { y: Pick<PublicYacht, "design" | "tier" | "hull" | "accent"> }) {
  // 12/14 특수 색이면 연출을 돌리는 캔버스 (YachtPicView — 아니면 예전 그림 한 장)
  return (
    <span className={d.modelPic} aria-hidden="true">
      <YachtPicView design={y.design} tier={y.tier} hull={y.hull} accent={y.accent} />
    </span>
  );
}

/**
 * 2단계 위 미리보기 = 카라반 분양 2단계 미리보기와 같은 공용 칸(StagePreview): 고른 디자인 1·2·3단계를 같은 배율로 나란히, 그림 아래 단계 이름.
 * 바닥 띠만 물빛 (카라반은 풀밭)
 */
function BuyPreview({ design, hull, accent, label }: { design: YachtDesignId; hull: string | null; accent: string | null; label: string }) {
  return (
    <>
      <StagePreview
        label={`고른 디자인: ${label} — 1·2·3단계 모습`}
        items={YACHT_TIER_IDS.map((t) => ({ ...yachtPic(design, t, hull, accent), caption: t === 1 ? "1단계(분양 때)" : `${t}단계`, sub: `낚시 ${YACHT_TIERS[t].seats} · 가구 ${yachtFurnitureCap(design, t)}` }))}
        style={{ background: "linear-gradient(180deg, var(--bg-deep) 0 72%, color-mix(in srgb, var(--bg-deep) 62%, #2c5a86) 72% 100%)" }}
      />
      <p className={d.name}>{label}</p>
    </>
  );
}

/** 정박 칸 카드 8장 (12/13 6 → 8 · 캠핑장 터 카드 LotCards — 빈 칸은 값, 찬 칸은 주인 · 그 배 그림). freePic = 빈 칸에 그릴 배 (고르는 중인 디자인) */
function berthCards(marina: MarinaResponse, mineId: string | null, price: number | null, freePic: LotCard["pic"]): LotCard[] {
  const by = new Map(marina.yachts.map((y) => [y.berth, y]));
  return Array.from({ length: MARINA_BERTH_COUNT }, (_, i) => i + 1).map((n) => {
    const y = by.get(n);
    const mine = !!y && y.id === mineId;
    return {
      key: n,
      pic: y ? yachtPic(y.design, y.tier, y.hull, y.accent) : freePic,
      // 12/14 특수 색 배는 연출까지 (YachtPicView — 보통 색이면 같은 그림 한 장)
      ...(y ? { node: <YachtPicView design={y.design} tier={y.tier} hull={y.hull} accent={y.accent} /> } : {}),
      name: `${n}번 칸`,
      tag: berthWhere(n),
      price: y ? null : price,
      status: mine ? "내 요트" : y ? `${y.ownerName}의 배` : null,
      free: !y,
    };
  });
}

/** 디자인 카드 5장 (카라반 모델 카드와 같은 그림 카드 — 그림 · 이름 · 낚시 자리·갑판 가구 1→2→3단계 한 줄). 그림은 tier 단계 */
/** 1→2→3단계 값 한 줄 (예: 3→5→7) */
const steps = (v: (t: YachtTierId) => number) => YACHT_TIER_IDS.map(v).join("→");

function designCards(tier: YachtTierId, color: (id: YachtDesignId) => Pick<PublicYacht, "hull" | "accent">, extra?: (id: YachtDesignId) => string): PicCard<YachtDesignId>[] {
  return YACHT_DESIGN_IDS.map((id) => ({
    key: id,
    pic: <ModelPic y={{ design: id, tier, ...color(id) }} />,
    name: YACHT_DESIGN_INFO[id].name,
    // 12/10 운영자 「설명은 빼고, 갑판 가구 개수랑 낚시 자리 개수만」 + 「단계마다 늘어나는 걸」 — 1→2→3단계 값 (낚시 자리는 단계만 따라가고, 갑판 가구는 디자인마다 다르다)
    lines: [`낚시 자리 ${steps((t) => YACHT_TIERS[t].seats)} · 갑판 가구 ${steps((t) => yachtFurnitureCap(id, t))}`, ...(extra ? [extra(id)] : [])],
  }));
}

/** 단계 카드 3장 (터 크기별 모습 TierCompare처럼 보기만 — 그림 · 단계 이름 · 탑승·낚시·가구 · 값). cur = 지금 단계 (분양 전이면 0), buy = 12/10 이 사람 분양가 (두 번째 배면 10배) */
function tierCards(y: Pick<PublicYacht, "design" | "hull" | "accent">, cur: YachtTierId | 0, buy?: number): PicCard<YachtTierId>[] {
  return YACHT_TIER_IDS.map((t) => {
    const T = YACHT_TIERS[t];
    return {
      key: t,
      pic: <ModelPic y={{ ...y, tier: t }} />,
      name: `${t}단계`,
      lines: [
        YACHT_DESIGN_INFO[y.design].tierNames[t - 1],
        // 12/11 「(선장 포함)」이 붙어 폰 카드에서 「개」만 한 줄로 떨어졌다 → 탑승은 따로 한 줄
        `탑승 ${T.riders}명(선장 포함)`,
        `낚시 자리 ${T.seats} · 가구 ${yachtFurnitureCap(y.design, t)}개`,
        t === cur ? "지금" : t < cur ? "지난 단계" : t === 1 ? `분양 ${fmt(buy ?? T.price)}P` : `단계 올리기 +${fmt(T.price)}P`,
      ],
      ariaLabel: `${t}단계 요트 모습`,
    };
  });
}

/** 염색 미리보기 색 (분양 — 분양 뒤 가방 염색권으로 칠한다) */
const TRY_HULL: readonly [string, string | null][] = [
  ["기본", null],
  ["밤바다 남색", "#2e4a86"],
  ["산호 빨강", "#d8504a"],
  ["민트", "#8ad8c4"],
  ["모래 베이지", "#e8d4a8"],
  ["흑진주", "#2a2a34"],
];
const TRY_ACCENT: readonly [string, string | null][] = [
  ["기본", null],
  ["금빛", "#e8c060"],
  ["산호 빨강", "#d8504a"],
  ["청록", "#2e6a74"],
  ["벚꽃", "#f4c0d0"],
];
const DEFAULT_CHIP = "linear-gradient(135deg, #f6f7f8 50%, #2c3442 50%)";
const swatchList = (list: readonly [string, string | null][]) => list.map(([name, c]) => ({ name, bg: c ?? DEFAULT_CHIP }));

export default function MarinaOffice({ channel, onClose }: { channel: number; onClose: () => void }) {
  const id = useId();
  const [my, setMy] = useState<MyYachtResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [picked, setTab] = useState<Tab>("mine");
  /** 채널 → 그 채널 마리나 (12/10 운영자 「칸 옮기기는 그 채널 안에서만」 — 분양·칸 옮기기·둘러보기 모두 지금 채널만) */
  const [marinas, setMarinas] = useState<Readonly<Record<number, MarinaResponse>>>({});
  /** 12/16 채널 → 그 채널 쪽배 칸(11~14)의 쪽배 (마리나 응답에서 따로 — 요트 칸 수·남은 칸 셈에 안 섞이게) */
  const [smalls, setSmalls] = useState<Readonly<Record<number, MarinaYacht[]>>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /** 12/17 이 채널에 내 쪽배가 있으면 요트 분양을 막는다 (쪽배 칸 판이 알려 준다) */
  const [hasDinghy, setHasDinghy] = useState(false);

  useEffect(() => {
    let alive = true;
    yachtApi
      .mine(channel)
      .then((r) => alive && setMy(r))
      .catch((e) => alive && setLoadError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [channel]);

  const loadMarina = useCallback((ch: number) => {
    // 12/13 운영자 어업지도단속선(10번 칸)은 분양 칸이 아니라 분양 창·둘러보기에서 뺀다 · 12/16 쪽배 칸(11~14)은 쪽배 카드로 따로
    const put = (m: MarinaResponse) => {
      setMarinas((o) => ({ ...o, [ch]: { ...m, yachts: m.yachts.filter((y) => marinaBerthOpen(y.berth)) } }));
      setSmalls((o) => ({ ...o, [ch]: m.yachts.filter((y) => isDinghyBerth(y.berth)) }));
    };
    return yachtApi
      .berths(ch, { t: Date.now() })
      .then(put)
      .catch(() =>
        put({
          ch,
          berths: MARINA_BERTH_COUNT,
          yachts: [],
          generatedAt: Date.now(),
        }),
      );
  }, []);
  useEffect(() => {
    void loadMarina(channel);
  }, [channel, loadMarina]);
  const marina = marinas[channel] ?? null;

  /** 서버에 보내고 결과로 바꾼다 (포인트가 바뀌면 내 정보도 다시). 성공하면 true */
  async function act(run: () => Promise<MyYachtResponse>, ok: (r: MyYachtResponse) => string): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const r = await run();
      setMy(r);
      setMsg(ok(r));
      void meStore.refresh();
      void loadMarina(channel);
      return true;
    } catch (e) {
      setMsg(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const y = my?.yacht ?? null;
  // 칸 옮기기는 요트 주인만 (집 분양 창의 「이사하기」처럼)
  const tab: Tab = picked === "move" && !y ? "mine" : picked;
  const tabs: readonly (readonly [Tab, string])[] = [["mine", "내 요트"], ...(y ? ([["move", "칸 옮기기"]] as const) : []), ["browse", "둘러보기"]];
  return (
    <Dialog title="달물결 마리나" onClose={onClose} coverBelow>
      <div className={styles.stack}>
        <div className={styles.spread}>
          <p className={styles.small}>
            달물결 마리나에 요트 칸이 채널마다 {MARINA_BERTH_COUNT}칸, 혼자 타는 쪽배 칸이 {DINGHY_BERTH_NS.length}칸(마리나 4 · 해변 계류장 4) 있어요. 요트는 채널마다 한 척씩, 지금 {channel}채널의 빈 칸을 골라 분양받고 3단계까지 키워요.
          </p>
        </div>
        {tab !== "move" && (
          <SaleWarn title={`${RECLAIM_DAYS}일 동안 접속하지 않으면 요트도 칸에서 빠져요`}>
            요트 값은 100% 선물함으로 돌려드리고, 갑판 가구는 그대로 저장돼요. 빠진 칸은 다른 사람이 분양받을 수 있어요.
          </SaleWarn>
        )}
        <OfficeTabs id={id} label="마리나 사무소" value={tab} onChange={setTab} tabs={tabs} />
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`}>
          {!my ? (
            <p className={styles.muted}>{loadError ?? "마리나 장부를 펴는 중…"}</p>
          ) : tab === "mine" ? (
            <div className={styles.stack}>
              {y ? <MineTab my={my} yacht={y} channel={channel} busy={busy} onAct={act} onMy={setMy} /> : <BuyPanel my={my} channel={channel} marina={marina} busy={busy} onAct={act} hasDinghy={hasDinghy} />}
              {/* 12/16 쪽배 (요트와 따로 — 12/17 채널마다 한 척) */}
              <DinghyPanel channel={channel} smalls={smalls[channel] ?? null} hasYacht={!!y || (my.fleet ?? []).some((f) => f.ch === channel)} onChanged={() => void loadMarina(channel)} onHasDinghy={setHasDinghy} />
            </div>
          ) : tab === "move" && y ? (
            <MoveTab my={my} yacht={y} marina={marina} busy={busy} onAct={act} />
          ) : (
            <div className={styles.stack}>
              <BrowseTab channel={channel} marina={marina} mineId={y?.id ?? null} />
              <DinghyBrowse channel={channel} smalls={smalls[channel] ?? null} />
            </div>
          )}
          <p className={styles.notice} role="status">
            {msg}
          </p>
        </div>
      </div>
    </Dialog>
  );
}

type Act = (run: () => Promise<MyYachtResponse>, ok: (r: MyYachtResponse) => string) => Promise<boolean>;

/**
 * 분양 (집 분양 창 「내 집」 탭의 집이 없을 때와 같은 카드 — 캠핑장 카라반처럼 두 단계):
 * 1 칸 고르기 (터 카드) → 2 디자인 5종 · 선체·띠 색 미리보기 · 단계 1~3 모습 → 이름 + 분양받기.
 * 칸을 바꿔도·되돌아가도 고른 디자인·색은 그대로.
 */
function BuyPanel({ my, channel, marina, busy, onAct, hasDinghy }: { my: MyYachtResponse; channel: number; marina: MarinaResponse | null; busy: boolean; onAct: Act; hasDinghy: boolean }) {
  const [design, setDesign] = useState<YachtDesignId>("modern");
  const [hull, setHull] = useState(0);
  const [accent, setAccent] = useState(0);
  const [berth, setBerth] = useState<number | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const fid = useId();
  /** 단계를 바꾸면 순서 표시가 창 위에 오게 (카라반 분양과 같게) */
  const stepsRef = useRef<HTMLDivElement>(null);
  const price = my.prices.buy;
  const free = marina ? MARINA_BERTH_COUNT - marina.yachts.length : null;
  const soldOut = free === 0;
  // 고른 칸 (안 골랐거나 찼으면 가장 앞의 빈 칸 — 캠핑장 터 고르기와 같게)
  const firstFree = marina ? (Array.from({ length: MARINA_BERTH_COUNT }, (_, i) => i + 1).find((n) => !marina.yachts.some((x) => x.berth === n)) ?? null) : null;
  const pick = berth !== null && marina && !marina.yachts.some((x) => x.berth === berth) ? berth : firstFree;
  const cur = step === 2 && pick !== null ? 2 : 1;
  const short = my.points < price;
  const color = { hull: TRY_HULL[hull][1], accent: TRY_ACCENT[accent][1] };
  // 12/10 다른 채널의 내 요트 (두 번째 배 10배 값 줄 — 집 분양 창 다주택자 가격 줄과 같은 자리)
  const elsewhere = (my.fleet ?? []).filter((f) => f.ch !== channel);
  const extra = my.prices.buyExtra ?? elsewhere.length > 0;
  const toStep = (s: 1 | 2) => {
    setStep(s);
    requestAnimationFrame(() => stepsRef.current?.scrollIntoView({ block: "start" }));
  };
  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <p className={styles.houseName}>요트를 분양받아 보세요</p>
        <p className={styles.muted}>
          마리나의 빈 칸에 내 요트를 정박해 드려요. 디자인 다섯 가지 중 하나로 1단계부터 시작해 3단계까지 키워요. 키 앞에서 연안·먼바다로 출항하고, 갑판에 가구를 놓고, 친구를 태워 같이 낚시해요.
        </p>
        <p className={styles.tag}>
          {extra
            ? `다른 채널${elsewhere.length ? `(${elsewhere.map((f) => `${f.ch}채널`).join("·")})` : ""}에 요트가 있어서 두 번째 배부터 분양가가 10배예요. 단계 올리기·디자인·칸 옮기기 값은 그대로예요.`
            : "처음 분양받는 요트라 기본 가격이에요. 요트는 채널마다 한 척씩 가질 수 있고, 다른 채널에 요트가 있으면 두 번째 배부터 분양가가 10배예요."}{" "}
          디자인은 분양가와 상관없어요.
        </p>
        {hasDinghy && (
          <p className={styles.error} role="status">
            이 채널에 쪽배가 있으면 요트는 살 수 없어요.
          </p>
        )}
        {!soldOut && marina && !hasDinghy && (
          <div ref={stepsRef}>
            <BuySteps steps={BUY_STEPS} step={cur} />
          </div>
        )}
        {hasDinghy ? null : !marina ? (
          <p className={styles.muted}>칸을 살펴보는 중…</p>
        ) : cur === 2 && pick !== null ? (
          <div className={styles.stack}>
            <div className={styles.spread}>
              <p className={styles.tag}>
                고른 칸: <strong>{pick}번 칸</strong> · {berthWhere(pick)} · {fmt(price)}P
              </p>
              <button type="button" className={ui.button} style={{ whiteSpace: "nowrap" }} onClick={() => toStep(1)} disabled={busy}>
                ← 칸 바꾸기
              </button>
            </div>
            <div className={d.box}>
              <BuyPreview design={design} {...color} label={`${YACHT_DESIGN_INFO[design].name} · 선체 ${TRY_HULL[hull][0]} · 띠 ${TRY_ACCENT[accent][0]}`} />
              <p className={d.label}>디자인</p>
              <PicCards label="요트 디자인" value={design} onChange={setDesign} disabled={busy} cards={designCards(1, (id) => (id === design ? color : { hull: null, accent: null }))} />
              <SwatchRow label="선체 색 미리보기" swatches={swatchList(TRY_HULL)} value={hull} onPick={setHull} disabled={busy} />
              <SwatchRow label="포인트 띠 색 미리보기" swatches={swatchList(TRY_ACCENT)} value={accent} onPick={setAccent} disabled={busy} />
              <p className={styles.small}>색은 분양받은 뒤 가방의 염색권으로 칠해요. 나중에 디자인만 바꾸면 요트 값의 10%를 내요.</p>
            </div>
          </div>
        ) : (
          <>
            <LimitBand marina={marina} />
            <LotCards
              label="정박 칸"
              cards={berthCards(marina, null, price, yachtPic(design, 1, color.hull, color.accent))}
              value={pick}
              onChange={setBerth}
              points={my.points}
              disabled={busy}
            />
          </>
        )}
        {/* 1단계 끝: 다음 단계로 (카라반 「다음: ○○ 디자인 고르기」와 같게) */}
        {cur === 1 && pick !== null && !hasDinghy && (
          <button type="button" className={cx(ui.button, ui.primary)} onClick={() => toStep(2)} disabled={busy}>
            다음: {pick}번 칸 디자인 고르기
          </button>
        )}
        {pick !== null && (
          <p className={styles.points}>
            {pick}번 칸 분양가 <strong>{fmt(price)}P</strong>
            {extra ? " (두 번째 배 10배)" : ""} · 내 포인트 <strong>{fmt(my.points)}P</strong>
          </p>
        )}
        {short && pick !== null && <p className={styles.error}>{pick}번 칸 분양까지 {fmt(price - my.points)}P 부족해요. 출석이나 헌화로 더 모아 주세요.</p>}
        {soldOut && (
          <p className={styles.error} role="status">
            {channel}채널 마리나는 다 찼어요. 다른 채널에서 분양받아요.
          </p>
        )}
      </div>
      {cur === 2 && pick !== null && !short && !hasDinghy && (
        <SaleForm
          submit={`${channel}채널 ${pick}번 칸 분양받기 (${fmt(price)}P)`}
          disabled={busy}
          warn={`${RECLAIM_DAYS}일 동안 접속하지 않으면 요트가 칸에서 빠져요. 요트 값은 100% 돌려드리고 갑판 가구는 그대로 저장돼요.`}
          onSubmit={() =>
            void onAct(
              () => yachtApi.buy(channel, pick, design, name.trim() || undefined),
              (r) => `분양을 축하해요! ${berthLabel(r.yacht!.ch, r.yacht!.berth)}에 요트가 들어왔어요.`,
            )
          }
        >
          <label className={ui.field} htmlFor={`${fid}-name`}>
            <span className={ui.label}>
              배 이름 <span className={ui.counter}>{[...name].length}/{YACHT_NAME_MAX}</span>
            </span>
            <input
              id={`${fid}-name`}
              className={ui.input}
              value={name}
              maxLength={YACHT_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder={`비우면 「${yachtDefaultName(design, 1)}」`}
            />
          </label>
        </SaleForm>
      )}
    </div>
  );
}

/** 내 요트 (집 분양 창 「내 집」 탭의 집이 있을 때와 같은 카드: 이름·정보·단추 → 바꾸기 카드 → 넓히기 자리에 단계 올리기) */
function MineTab({ my, yacht: y, channel, busy, onAct, onMy }: { my: MyYachtResponse; yacht: PublicYacht; channel: number; busy: boolean; onAct: Act; onMy: (r: MyYachtResponse) => void }) {
  const [name, setName] = useState(y.name);
  const [editing, setEditing] = useState(false);
  const [redesign, setRedesign] = useState<YachtDesignId | null>(null);
  const fid = useId();
  const up = my.prices.upgrade;
  const T = YACHT_TIERS[y.tier];
  const designFee = my.prices.design;
  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <p className={styles.houseName}>{shipName(y)}</p>
        <p className={styles.small}>
          {berthLabel(y.ch, y.berth)} · {YACHT_DESIGN_INFO[y.design].name} {y.tier}단계 · 탑승 {T.riders}명(선장 포함) · 낚시 자리 {T.seats} · 갑판 가구 {y.deck.length}/{yachtFurnitureCap(y.design, y.tier)}개 · 낸 값 {fmt(my.paid)}P
        </p>
        <div className={styles.row}>
          <button type="button" className={ui.button} onClick={() => setRedesign((v) => (v ? null : y.design))} disabled={busy} aria-expanded={!!redesign}>
            디자인 바꾸기
          </button>
          <button
            type="button"
            className={cx(ui.button, ui.quiet)}
            onClick={() => {
              setName(y.name);
              setEditing((v) => !v);
            }}
            aria-expanded={editing}
          >
            이름 바꾸기
          </button>
        </div>
      </div>
      {redesign && (
        <div className={styles.card}>
          <p className={styles.muted}>
            디자인을 바꾸면 요트 값의 10%({fmt(designFee)}P)를 내요. 단계·염색·이름은 그대로, 갑판 가구는 보관함으로 돌아가요. 지금은 {YACHT_DESIGN_INFO[y.design].name}이에요.
          </p>
          <PicCards label="요트 디자인" value={redesign} onChange={setRedesign} disabled={busy} cards={designCards(y.tier, () => ({ hull: y.hull, accent: y.accent }), (id) => (id === y.design ? "지금" : `${fmt(designFee)}P`))} />
          <div className={styles.row}>
            <button
              type="button"
              className={cx(ui.button, ui.primary)}
              disabled={busy || redesign === y.design || my.points < designFee}
              onClick={() => {
                const next = redesign;
                void onAct(
                  () => yachtApi.design(y.ch, next),
                  (r) => `${YACHT_DESIGN_INFO[r.yacht!.design].name}(으)로 바꿨어요.`,
                ).then((ok) => ok && setRedesign(null));
              }}
            >
              이 디자인으로 바꾸기 ({fmt(designFee)}P){my.points < designFee ? ` · ${fmt(designFee - my.points)}P 부족해요` : ""}
            </button>
            <button type="button" className={cx(ui.button, ui.quiet)} onClick={() => setRedesign(null)} disabled={busy}>
              그만두기
            </button>
          </div>
        </div>
      )}
      {editing && (
        <SaleForm
          submit="저장"
          disabled={busy || name.trim() === y.name}
          onSubmit={() =>
            void onAct(
              () => yachtApi.name(y.ch, name.trim()),
              (r) => `배 이름을 「${shipName(r.yacht!)}」(으)로 바꿨어요.`,
            ).then((ok) => ok && setEditing(false))
          }
        >
          <label className={ui.field} htmlFor={`${fid}-name`}>
            <span className={ui.label}>
              배 이름 <span className={ui.counter}>{[...name].length}/{YACHT_NAME_MAX}</span>
            </span>
            <input
              id={`${fid}-name`}
              className={ui.input}
              value={name}
              maxLength={YACHT_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder={`비우면 「${yachtDefaultName(y.design, y.tier)}」`}
            />
          </label>
        </SaleForm>
      )}
      {/* 집 넓히기 카드 자리: 단계 올리기 (내 포인트 · 안내 · 단계별 모습 · 단추) */}
      <div className={styles.card}>
        <p className={styles.points}>
          내 포인트 <strong>{fmt(my.points)}P</strong>
        </p>
        {up ? (
          <p className={styles.muted}>
            요트는 채널마다 한 척이에요. 이 배를 {up.to}단계 「{yachtDefaultName(y.design, up.to)}」(탑승 {YACHT_TIERS[up.to].riders}명(선장 포함), 낚시 자리 {YACHT_TIERS[up.to].seats}, 갑판 가구 {yachtFurnitureCap(y.design, up.to)}개, 속도 +
            {Math.round((YACHT_TIERS[up.to].speed - 1) * 100)}%)로 키울 수 있어요. 놓아 둔 가구는 그대로예요. 마리나의 요트도 더 크게 바뀌어요.
          </p>
        ) : (
          <p className={styles.muted}>다 키운 요트예요 (3단계).</p>
        )}
        {up && (
          <p className={styles.tag}>
            다음 단계: 낚시 자리 +{YACHT_TIERS[up.to].seats - T.seats} · 갑판 가구 +{yachtFurnitureCap(y.design, up.to) - yachtFurnitureCap(y.design, y.tier)}
          </p>
        )}
        <PicCards label="단계별 요트 모습" value={y.tier} cards={tierCards(y, y.tier)} />
        {up && (
          <button
            type="button"
            className={ui.button}
            disabled={busy || my.points < up.price}
            onClick={() =>
              void onAct(
                () => yachtApi.upgrade(y.ch, up.to as 2 | 3),
                (r) => `${r.yacht!.tier}단계로 키웠어요!`,
              )
            }
          >
            {fmt(up.price)}P로 {up.to}단계 만들기{my.points < up.price ? ` · ${fmt(up.price - my.points)}P 부족해요` : ""}
          </button>
        )}
      </div>
      <div className={styles.card}>
        <p className={styles.houseName}>염색</p>
        <ul className={styles.list} aria-label="요트 색">
          {YACHT_DYE_PARTS.map((p) => (
            <li key={p} className={styles.row} style={{ alignItems: "center" }}>
              <span className={d.chip} style={y[p] ? swatchStyle(y[p]!) : { background: DEFAULT_CHIP }} aria-hidden="true" />
              <span className={styles.small} style={{ flex: 1 }}>
                {YACHT_DYE_PART_NAME[p]} · {y[p] ? colorLabel(y[p]!) : "디자인 기본색"}
              </span>
              {y[p] && (
                <button
                  type="button"
                  className={ui.button}
                  disabled={busy}
                  onClick={() =>
                    void onAct(
                      () => yachtApi.resetDye(y.ch, p),
                      () => `${YACHT_DYE_PART_NAME[p]}를 기본색으로 되돌렸어요.`,
                    )
                  }
                >
                  기본색 ({fmt(my.prices.dyeReset)}P)
                </button>
              )}
            </li>
          ))}
        </ul>
        <YachtPaint yacht={y} onPainted={() => void yachtApi.mine(channel).then(onMy)} />
      </div>
    </div>
  );
}

/** 칸 옮기기 (집 「이사하기」 MovePanel과 같은 모양: 안내 · 칸 카드 · 값 줄 · 단추 → 확인 카드) */
function MoveTab({ my, yacht: y, marina, busy, onAct }: { my: MyYachtResponse; yacht: PublicYacht; marina: MarinaResponse | null; busy: boolean; onAct: Act }) {
  const [target, setTarget] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  // 12/10 QA: 옮긴 뒤 다시 잰다 (탭을 연 때 시각 그대로면 「7일 1시간 뒤」로 보였다 — 집 이사 MovePanel과 같게)
  const [now, setNow] = useState(Date.now);
  /** 확인 칸 (열면 창 안에서 보이게 — 이사하기와 같게) */
  const askRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) askRef.current?.scrollIntoView({ block: "nearest" });
  }, [confirm]);
  const fee = my.prices.move?.fee ?? 0;
  const readyAt = my.prices.move?.readyAt ?? 0;
  const wait = readyAt > now ? readyAt - now : 0;
  // 12/10 운영자 「칸 옮기는 건 그 채널 안에서만」: 내 요트가 있는 이 채널 마리나의 빈 칸만 (집 이사하기 = 같은 맵 안 빈 터)
  const here = marina && marina.ch === y.ch ? marina : null;
  const free = here ? Array.from({ length: MARINA_BERTH_COUNT }, (_, i) => i + 1).filter((n) => !here.yachts.some((x) => x.berth === n)) : null;
  const pick = target !== null && free?.includes(target) ? target : null;
  const short = my.points < fee;
  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <p className={styles.muted}>단계·디자인·염색·이름·갑판 가구는 그대로, 같은 채널 안 빈 칸으로 자리만 옮겨요. 이전비는 요트 값의 50%({fmt(fee)}P)예요.</p>
        <p className={styles.small}>지금 칸: {berthLabel(y.ch, y.berth)} · 칸 옮기기는 7일에 한 번</p>
        {wait > 0 && (
          <p className={styles.error} role="status">
            {waitText(wait)} 뒤에 다시 옮길 수 있어요.
          </p>
        )}
        {!here || !free ? (
          <p className={styles.muted}>빈 칸을 살펴보는 중…</p>
        ) : free.length === 0 ? (
          <p className={styles.error}>지금 {y.ch}채널 마리나에는 빈 칸이 없어요.</p>
        ) : (
          <LotCards
            label="옮길 칸"
            cards={berthCards(here, y.id, fee, yachtPic(y.design, y.tier, y.hull, y.accent))}
            value={pick}
            onChange={(n) => {
              setTarget(n);
              setConfirm(false);
            }}
            points={my.points}
            disabled={busy || wait > 0}
          />
        )}
        {pick !== null && (
          <p className={styles.points}>
            이전비 <strong>{fmt(fee)}P</strong> · 내 포인트 {fmt(my.points)}P
          </p>
        )}
        {short && <p className={styles.error}>{fmt(fee - my.points)}P 부족해요.</p>}
        {!confirm && (
          <button type="button" className={cx(ui.button, ui.primary)} disabled={busy || pick === null || short || wait > 0} onClick={() => setConfirm(true)}>
            {pick !== null ? `${pick}번 칸으로 옮기기` : "칸 옮기기"}
          </button>
        )}
      </div>
      {confirm && pick !== null && (
        <div className={styles.card} role="alertdialog" aria-label="칸 옮기기 확인" ref={askRef}>
          <p className={styles.houseName}>{berthLabel(y.ch, pick)}(으)로 옮길까요?</p>
          <p className={styles.points}>
            이전비 <strong>{fmt(fee)}P</strong>
          </p>
          <p className={styles.small}>다시 옮기기는 7일 뒤에 할 수 있어요.</p>
          <div className={styles.row}>
            <button
              type="button"
              className={cx(ui.button, ui.primary)}
              disabled={busy}
              onClick={() =>
                void onAct(
                  () => yachtApi.move(y.ch, y.ch, pick),
                  () => `옮겼어요! 이제 ${berthLabel(y.ch, pick)}에 정박해 있어요. (${fmt(fee)}P)`,
                ).then(() => {
                  setNow(Date.now());
                  setConfirm(false);
                  setTarget(null);
                })
              }
            >
              {busy ? "옮기는 중…" : "옮기기 확정"}
            </button>
            <button type="button" className={cx(ui.button, ui.quiet)} disabled={busy} onClick={() => setConfirm(false)}>
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 둘러보기 (지금 채널 마리나의 배들 — 그림 카드 보기만. 12/10 채널 고르기·채널별 내 요트 목록은 뺐다 — 집 둘러보기에 없는 것) */
function BrowseTab({ channel, marina, mineId }: { channel: number; marina: MarinaResponse | null; mineId: string | null }) {
  const list: MarinaYacht[] = marina && marina.ch === channel ? marina.yachts : [];
  return (
    <div className={styles.stack}>
      {!marina ? (
        <p className={styles.muted}>살펴보는 중…</p>
      ) : list.length === 0 ? (
        <p className={styles.muted}>{channel}채널 마리나는 아직 비어 있어요.</p>
      ) : (
        <PicCards
          label={`${channel}채널 마리나의 요트`}
          value={mineId}
          cards={list.map((x) => ({
            key: x.id,
            pic: <ModelPic y={x} />,
            name: shipName(x),
            lines: [`${x.berth}번 칸 · ${x.ownerName}${x.id === mineId ? " (내 요트)" : ""}`, `${YACHT_DESIGN_INFO[x.design].name} ${x.tier}단계`],
          }))}
        />
      )}
      <p className={styles.small}>배 안에는 주인만 들어가요. 친구 배에 타려면 주인에게 초대를 받아요.</p>
    </div>
  );
}
