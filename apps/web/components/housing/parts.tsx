"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { facadePreview, furnitureIcon, furniturePreview } from "@/game/housing/art";
import { cottagePreviewUrl } from "@/game/sea/seaCottageArt";
import {
  COTTAGE_STYLES,
  defaultExterior,
  furnitureById,
  HOUSE_TITLES,
  houseTitle,
  nextTitle,
  PLOT_TIERS,
  plotCost,
  TIER_SCORE_BONUS,
  type CottageStyleId,
  type HouseExteriorMap,
  type PlotTierId,
} from "@/lib/housing/catalog";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import d from "./caravanDesign.module.css";
import styles from "./housing.module.css";

const noop = () => () => undefined;

/** 하우징 물건 픽셀 아이콘. 게임 안 그림과 같은 캔버스 그림을 정수 배율로 키운다 (서버 렌더에서는 빈 칸) */
export function FurnitureIcon({ itemId, size = 48 }: { itemId: string; size?: number }) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  if (!client) return <span style={{ width: size, height: size, display: "inline-block" }} aria-hidden="true" />;
  const base = furnitureIcon(itemId, 1);
  const big = Math.max(base.w, base.h);
  const scale = Math.max(1, Math.round(size / big));
  const icon = furnitureIcon(itemId, scale);
  // 원본이 size보다 크면(외관 미리보기 128px) 비율대로 줄여 보여 준다
  const k = big > size * 1.5 ? size / big : 1;
  return <img src={icon.url} width={Math.round(icon.w * k)} height={Math.round(icon.h * k)} alt="" aria-hidden="true" style={{ imageRendering: "pixelated", flex: "none" }} />;
}

/** 3번 상점 "놓아 본 모습": 기본 벽·바닥 위에 놓은 그림 (스킨이면 그 벽지·바닥을 입힌 방 귀퉁이) */
export function FurniturePreview({ itemId, height = 72 }: { itemId: string; height?: number }) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  if (!client) return <span style={{ width: height, height, display: "inline-block" }} aria-hidden="true" />;
  const base = furniturePreview(itemId, 1);
  const scale = Math.max(1, Math.round(height / base.h));
  const img = furniturePreview(itemId, scale);
  // 정수 배율로 키운 뒤 칸에 맞게 줄인다 (픽셀이 뭉개지지 않게)
  const k = img.h > height ? height / img.h : 1;
  return <img src={img.url} width={Math.round(img.w * k)} height={Math.round(img.h * k)} alt="" aria-hidden="true" style={{ imageRendering: "pixelated", flex: "none", borderRadius: 4 }} />;
}

/**
 * 가구 상점 썸네일: 모든 상품을 같은 고정 칸(w×h) 가운데에 담는다. 칸보다 작으면 정수 배율로 키우고(픽셀 그대로),
 * 크면 비율대로 줄인다. 칸 크기는 렌더 전·이미지 로드 전후 모두 같다 (상품마다 썸네일 크기가 달라 보이던 문제)
 */
export function FurnitureThumb({ itemId, ext, w = 120, h = 96 }: { itemId: string; ext?: boolean; w?: number; h?: number }) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  const box = { width: w, height: h, flex: "none", display: "grid", placeItems: "center", overflow: "hidden" } as const;
  if (!client) return <span style={box} aria-hidden="true" />;
  const draw = ext ? furnitureIcon : furniturePreview;
  const base = draw(itemId, 1);
  const fit = Math.min(w / base.w, h / base.h);
  const n = fit >= 1 ? Math.floor(fit) : 1;
  const img = n > 1 ? draw(itemId, n) : base;
  const k = fit >= 1 ? 1 : fit;
  const iw = Math.max(1, Math.round(img.w * k));
  const ih = Math.max(1, Math.round(img.h * k));
  return (
    <span style={box} aria-hidden="true">
      <img src={img.url} width={iw} height={ih} alt="" style={{ width: iw, height: ih, maxWidth: "none", imageRendering: "pixelated", borderRadius: ext ? 0 : 4 }} />
    </span>
  );
}

/**
 * 가구 상점 큰 미리보기: 집 안에 놓였을 때와 같은 그림을 고정 칸(w×h)에 정수 배율로 크게 보여 준다.
 * r = 돌린 방향, night = 집 안 밤 조명, frame = 잔물결 장면(연못). 외관은 마을에서 보이는 집 모습(밤이면 밤 그림).
 */
export function FurnitureStage({ itemId, w, h, r = 0, night = false, frame = 0 }: { itemId: string; w: number; h: number; r?: number; night?: boolean; frame?: number }) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  const box = { width: w, height: h, flex: "none", display: "grid", placeItems: "center", overflow: "hidden" } as const;
  if (!client) return <span style={box} aria-hidden="true" />;
  const def = furnitureById(itemId);
  const draw = (s: number) =>
    def?.ext ? facadePreview({ ...defaultExterior(), [def.ext]: itemId }, "small", s, night) : furniturePreview(itemId, s, { r, night, frame, stage: true });
  const base = draw(1);
  const fit = Math.min(w / base.w, h / base.h);
  // 칸이 2배에 조금 못 미치면(낮은 화면) 1배로 작게 두지 않고 2배 그림을 칸에 맞게 살짝 줄인다
  const n = fit >= 1.6 && fit < 2 ? 2 : Math.max(1, Math.floor(fit));
  const img = n > 1 ? draw(n) : base;
  // 칸보다 크면 비율대로 줄인다
  const k = Math.min(1, fit / n);
  const iw = Math.max(1, Math.round(img.w * k));
  const ih = Math.max(1, Math.round(img.h * k));
  return (
    <span style={box} aria-hidden="true">
      <img src={img.url} width={iw} height={ih} alt="" style={{ width: iw, height: ih, maxWidth: "none", imageRendering: "pixelated", borderRadius: def?.ext ? 0 : 4 }} />
    </span>
  );
}

/** 꾸밈 점수 호칭 배지 */
export function TitleBadge({ score }: { score: number }) {
  const t = houseTitle(score);
  return (
    <span className={styles.title} data-tier={HOUSE_TITLES.indexOf(t)} title={t.desc}>
      {t.name}
    </span>
  );
}

/** 다음 호칭까지 남은 점수 */
export function TitleProgress({ score }: { score: number }) {
  const cur = houseTitle(score);
  const next = nextTitle(score);
  if (!next) return <p className={styles.small}>가장 높은 호칭이에요. {cur.desc}.</p>;
  const pct = Math.round(((score - cur.min) / (next.min - cur.min)) * 100);
  return (
    <div className={styles.stack} style={{ gap: 4 }}>
      <div className={styles.meter} role="progressbar" aria-valuemin={cur.min} aria-valuemax={next.min} aria-valuenow={score} aria-label="다음 호칭까지">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className={styles.small}>
        다음 호칭 「{next.name}」까지 {next.min - score}점
      </p>
    </div>
  );
}

export const fmt = (n: number) => n.toLocaleString("ko-KR");

// ── 12/10 분양 창 공용 조각 (분양 사무소·포구 부동산·캠핑장 분양 창 OfficeDialog와 마리나 사무소 창 MarinaOffice가 같이 쓴다 — 창 구성·카드·값 줄을 한 곳에서) ──

/** 창 위 금색 주의 상자 (철거·빠짐 안내) */
export function SaleWarn({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.warn} role="note">
      <strong>
        <span className={styles.warnTag}>주의</span>
        {title}
      </strong>
      <p>{children}</p>
    </div>
  );
}

/** 분양 창 탭 줄 (내 집 · 이사하기 · 둘러보기 같은 모양) */
export function OfficeTabs<T extends string>({
  id,
  tabs,
  value,
  onChange,
  label,
}: {
  id: string;
  tabs: readonly (readonly [T, string])[];
  value: T;
  onChange: (t: T) => void;
  label: string;
}) {
  return (
    <div className={styles.tabs} role="tablist" aria-label={label}>
      {tabs.map(([t, name]) => (
        <button
          key={t}
          type="button"
          role="tab"
          id={`${id}-${t}`}
          aria-selected={value === t}
          aria-controls={`${id}-panel`}
          className={styles.tab}
          onClick={() => onChange(t)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** 분양 순서 (1 자리 고르기 · 2 모양 고르기 — 지금 단계만 촛불색) */
export function BuySteps({ steps, step }: { steps: readonly string[]; step: number }) {
  return (
    <ol className={styles.buySteps} aria-label="분양 순서">
      {steps.map((t, i) => (
        <li key={t} aria-current={step === i + 1 ? "step" : undefined}>
          <span>{i + 1}</span>
          {t}
        </li>
      ))}
    </ol>
  );
}

/** 그림 카드 하나 (그림 · 이름 · 아래 줄들) */
export type PicCard<K extends string | number> = { key: K; pic: ReactNode; name: ReactNode; lines: readonly ReactNode[]; ariaLabel?: string };

/**
 * 그림 카드 줄 (포구 오두막 겉모습·카라반 모델 카드 .pickGrid — 세 칸, 카드 안 줄은 subgrid로 맞춘다).
 * onChange가 있으면 고르기(radio), 없으면 보기만(터 크기별 모습처럼 list — current = 지금)
 */
export function PicCards<K extends string | number>({
  label,
  cards,
  value,
  onChange,
  disabled,
}: {
  label: string;
  cards: readonly PicCard<K>[];
  value: K | null;
  onChange?: (k: K) => void;
  disabled?: boolean;
}) {
  const span = (c: PicCard<K>) => ({ gridRow: `span ${2 + c.lines.length}` });
  return (
    <div className={styles.pickGrid} role={onChange ? "radiogroup" : "list"} aria-label={label}>
      {cards.map((c) =>
        onChange ? (
          <button
            key={c.key}
            type="button"
            role="radio"
            aria-checked={c.key === value}
            aria-label={c.ariaLabel}
            className={styles.tierCard}
            data-pick="true"
            data-current={c.key === value}
            disabled={disabled}
            onClick={() => c.key !== value && onChange(c.key)}
            style={span(c)}
          >
            {c.pic}
            <strong>{c.name}</strong>
            {c.lines.map((l, i) => (
              <span key={i} className={styles.small}>
                {l}
              </span>
            ))}
          </button>
        ) : (
          <figure key={c.key} className={styles.tierCard} data-current={c.key === value} role="listitem" aria-label={c.ariaLabel} style={{ margin: 0, ...span(c) }}>
            {c.pic}
            <strong>{c.name}</strong>
            {c.lines.map((l, i) => (
              <span key={i} className={styles.small}>
                {l}
              </span>
            ))}
          </figure>
        ),
      )}
    </div>
  );
}

/** 색 고르기 칸 (카라반 몸통·차양 색과 같은 모양 — 색 띠 + 이름) */
export function SwatchRow({
  label,
  title = label,
  swatches,
  value,
  onPick,
  disabled,
}: {
  label: string;
  /** 위에 보이는 글 (없으면 label) */
  title?: ReactNode;
  swatches: readonly { name: string; bg: string }[];
  value: number;
  onPick: (i: number) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <p className={d.label}>{title}</p>
      <div className={d.swatches} role="radiogroup" aria-label={label}>
        {swatches.map((s, i) => (
          <button key={i} type="button" role="radio" aria-checked={i === value} className={d.swatch} data-current={i === value} disabled={disabled} onClick={() => onPick(i)}>
            <span className={d.chip} style={{ background: s.bg }} aria-hidden="true" />
            <span>{s.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** 단계 미리보기 그림 높이 한도 (정수 배율을 올릴 때만 — 칸이 예전 미리보기 높이(약 132px)보다 커지지 않게) */
const STAGE_PREVIEW_IMG_H = 96;

/**
 * 12/10 분양 2단계 미리보기 (카라반 앞마당 1·2·3단계 · 마리나 요트 1·2·3단계 공용 .preview 칸):
 * 단계 그림을 왼쪽→오른쪽 같은 배율로 나란히 (실제 크기 차이 그대로 — 큰 단계가 크게), 그림 아래 단계 이름 (sub = 둘째 줄 단계 값).
 * 배율 = 칸 폭에 셋이 다 들어가는 가장 큰 정수 배 (그림 높이 한도 안). 1배로도 안 들어가면(폰) 사이를 좁히고 셋 다 같은 비율로 줄인다
 */
export function StagePreview({ label, items, style }: { label: string; items: readonly { url: string; w: number; h: number; caption: string; sub?: string }[]; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const sumW = items.reduce((n, i) => n + i.w, 0);
  const maxH = Math.max(1, ...items.map((i) => i.h));
  const PAD = 16; // .preview 좌우 안쪽
  let gap = 14;
  const fit = width > 0 ? (width - PAD - gap * (items.length - 1)) / sumW : 1;
  let k = Math.max(1, Math.min(Math.floor(fit), Math.floor(STAGE_PREVIEW_IMG_H / maxH)));
  if (fit < 1) {
    gap = 4;
    k = Math.min(1, (width - PAD - gap * (items.length - 1)) / sumW);
  }
  return (
    <div ref={ref} className={d.preview} role="img" aria-label={label} style={{ gap, minWidth: 0, width: "100%", overflow: "hidden", ...style }}>
      {items.map((i) => (
        <span key={i.caption} className={d.small}>
          <img src={i.url} width={Math.max(1, Math.round(i.w * k))} height={Math.max(1, Math.round(i.h * k))} alt="" />
          <span className={styles.small}>{i.caption}</span>
          {/* 12/10 단계 값 (요트: 낚시·가구) — 단계 이름 아래 둘째 줄 */}
          {i.sub && <span className={styles.small}>{i.sub}</span>}
        </span>
      ))}
    </div>
  );
}

/** 분양 양식 (이름 칸들 + 철거 안내 한 줄 + 분양받기 단추) */
export function SaleForm({
  children,
  warn,
  submit,
  disabled,
  onSubmit,
}: {
  children: ReactNode;
  warn?: ReactNode;
  submit: ReactNode;
  disabled?: boolean;
  onSubmit: () => void;
}) {
  return (
    <form
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {children}
      {warn && <p className={styles.warnLine}>{warn}</p>}
      <button type="submit" className={cx(ui.button, ui.primary)} disabled={disabled}>
        {submit}
      </button>
    </form>
  );
}

/** 오두막 미리보기 그림 폭 (모두 같다 — cottagePreviewUrl의 터 폭) */
const COTTAGE_PREVIEW_W = 120;
let cottageMaxH = 0;
/** 오두막 미리보기 그림 중 가장 큰 높이 (겉모습 3 × 터 크기 3 — 한 번만 센다) */
function cottagePreviewMaxH(): number {
  if (!cottageMaxH) for (const c of COTTAGE_STYLES) for (const t of PLOT_TIERS) cottageMaxH = Math.max(cottageMaxH, cottagePreviewUrl(c.id, t.id, 1).h);
  return cottageMaxH;
}

/** 오두막 그림 칸: 모든 카드가 같은 크기(가장 큰 그림 비율), 그림은 같은 배율로 아래(땅)에 맞춘다 */
function CottageBox({ img, alt = "" }: { img: { url: string; w: number; h: number } | null; alt?: string }) {
  const ratio = `${COTTAGE_PREVIEW_W} / ${img ? cottagePreviewMaxH() : 64}`;
  return (
    <span className={styles.pickBox} style={{ aspectRatio: ratio }}>
      {img && <img src={img.url} width={img.w} height={img.h} alt={alt} />}
    </span>
  );
}

/** 터 크기별로 마을에 서는 집 그림 (F2: 넓히면 집도 커지는 걸 미리 보여 준다) */
export function TierCompare({ exterior, current, cottage }: { exterior?: HouseExteriorMap; current?: PlotTierId | null; cottage?: CottageStyleId }) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  const ext = exterior ?? defaultExterior();
  return (
    <div className={cottage ? styles.pickGrid : styles.tierRow} role="list" aria-label="터 크기별 집 모습">
      {PLOT_TIERS.map((t) => {
        const img = client ? (cottage ? cottagePreviewUrl(cottage, t.id, 1) : facadePreview(ext, t.id, 1)) : null;
        return (
          <figure key={t.id} className={styles.tierCard} data-current={t.id === current} role="listitem" style={{ margin: 0, ...(cottage ? { gridRow: "span 2" } : {}) }}>
            {cottage ? (
              <CottageBox img={img} alt={`${t.name} 오두막 모습`} />
            ) : img ? (
              <img src={img.url} width={img.w} height={img.h} alt={`${t.name} 집 모습`} style={{ imageRendering: "pixelated" }} />
            ) : (
              <span style={{ width: 128, height: 104, display: "block" }} aria-hidden="true" />
            )}
            <figcaption className={styles.small}>
              {t.name} {t.w}×{t.h}칸{t.id === current ? " · 지금" : ""}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** 업그레이드로 이 크기까지 오는 길 안내 (가격은 카탈로그에서 계산) */
function tierHint(i: number): string {
  if (i === 0) {
    const up = PLOT_TIERS[1];
    return up ? `분양받은 뒤 더 큰 터로 넓힐 수 있어요 (${up.name} +${fmt(up.price)}P)` : "";
  }
  const steps = PLOT_TIERS.slice(0, i + 1).map((t) => `${fmt(t.price)}P`).join(" + ");
  return `${PLOT_TIERS[0].name}에서 업그레이드로도 넓힐 수 있어요 (${steps})`;
}

/**
 * 처음 분양할 터 크기 고르기: 세 크기를 카드로 나란히 (집 모습·방 크기·바로 사기 값).
 * 11/16 cottage = 포구 오두막 (그 겉모습 그림), costOf·hintOf = 오두막 값(1.5배·별장 2배)
 */
export function TierPicker({
  value,
  onChange,
  points,
  disabled,
  cottage,
  costOf = plotCost,
  hintOf = tierHint,
}: {
  value: PlotTierId;
  onChange: (t: PlotTierId) => void;
  points: number;
  disabled?: boolean;
  cottage?: CottageStyleId;
  costOf?: (t: PlotTierId) => number;
  hintOf?: (i: number) => string;
}) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  const ext = defaultExterior();
  return (
    <div className={cottage ? styles.pickGrid : styles.tierRow} role="radiogroup" aria-label="분양받을 터 크기">
      {PLOT_TIERS.map((t, i) => {
        const img = client ? (cottage ? cottagePreviewUrl(cottage, t.id, 1) : facadePreview(ext, t.id, 1)) : null;
        const cost = costOf(t.id);
        const short = points < cost;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={t.id === value}
            className={styles.tierCard}
            data-current={t.id === value}
            data-pick="true"
            disabled={disabled}
            onClick={() => onChange(t.id)}
            style={cottage ? { gridRow: "span 5" } : undefined}
          >
            {cottage ? (
              <CottageBox img={img} />
            ) : img ? (
              <img src={img.url} width={img.w} height={img.h} alt="" style={{ imageRendering: "pixelated" }} />
            ) : (
              <span style={{ width: 128, height: 104, display: "block" }} aria-hidden="true" />
            )}
            <strong>{t.name}</strong>
            <span className={styles.small}>
              방 {t.w}×{t.h}칸 · 물건 {t.maxItems}개{TIER_SCORE_BONUS[t.id] > 0 ? ` · 꾸밈 +${TIER_SCORE_BONUS[t.id]}점` : ""}
            </span>
            <span className={styles.points}>
              <strong>{fmt(cost)}P</strong>
              {short ? ` · ${fmt(cost - points)}P 부족해요` : ""}
            </span>
            <span className={styles.small}>{hintOf(i)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 11/16 포구 오두막 겉모습 고르기: 세 모양을 카드로 나란히 (터 크기 카드와 같은 모양) */
export function CottageStylePicker({
  value,
  onChange,
  tier,
  disabled,
}: {
  value: CottageStyleId;
  onChange: (s: CottageStyleId) => void;
  tier: PlotTierId;
  disabled?: boolean;
}) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  return (
    <PicCards
      label="오두막 겉모습"
      value={value}
      onChange={onChange}
      disabled={disabled}
      cards={COTTAGE_STYLES.map((c) => ({ key: c.id, pic: <CottageBox img={client ? cottagePreviewUrl(c.id, tier, 1) : null} />, name: c.name, lines: [c.desc] }))}
    />
  );
}
