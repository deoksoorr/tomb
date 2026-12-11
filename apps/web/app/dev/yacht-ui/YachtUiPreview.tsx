"use client";

import { useState, useSyncExternalStore } from "react";
import Dialog from "@/components/ui/Dialog";
import { cx } from "@/components/ui/cx";
import ui from "@/components/ui/ui.module.css";
import styles from "@/components/housing/housing.module.css";
import d from "@/components/housing/caravanDesign.module.css";
import sh from "@/components/shop/ShopDialog.module.css";
import type { Grid } from "@/game/sprites/pixel";
import { oceanCanvas } from "@/game/sea/marina/oceanTile";
import MarinaOffice from "@/components/yacht/MarinaOffice";
import { YACHT_DESIGN_LIST, YACHT_DESIGNS, YACHT_TIERS, yachtArt, yachtFurnitureArt, type YachtDesign, type YachtFurnitureId, type YachtTier } from "@/game/sea/yacht/yachtArt";
/** 판매 디자인 (옛 범선 「클래식 세일」 빼고 — 디자인이 늘면 카드도 저절로 는다) */
const DESIGNS: readonly YachtDesign[] = YACHT_DESIGN_LIST.filter((x) => x !== "sail");

// 12/9 요트 분양 창 · 선박용품점 창 시안 (게임 창 그대로: Dialog · 분양 사무소 탭·카드·터 고르기 칸 · 상점 미리보기/목록 칸)

const noop = () => () => undefined;
const params = () => new URLSearchParams(window.location.search).toString();
const pics = new Map<string, string>();
/** 그리드 여러 장 겹쳐 dataURL (1배) */
function layers(key: string, make: () => { w: number; h: number; parts: { g: Grid; x?: number; y?: number }[] }): { url: string; w: number; h: number } {
  const hit = pics.get(key);
  const m = make();
  if (hit) return { url: hit, w: m.w, h: m.h };
  const c = document.createElement("canvas");
  c.width = m.w;
  c.height = m.h;
  const ctx = c.getContext("2d")!;
  for (const p of m.parts) {
    const img = ctx.createImageData(p.g.w, p.g.h);
    for (let i = 0; i < p.g.px.length; i++) {
      const v = p.g.px[i];
      img.data[i * 4] = (v >>> 24) & 255;
      img.data[i * 4 + 1] = (v >>> 16) & 255;
      img.data[i * 4 + 2] = (v >>> 8) & 255;
      img.data[i * 4 + 3] = v & 255;
    }
    const t = document.createElement("canvas");
    t.width = p.g.w;
    t.height = p.g.h;
    t.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(t, p.x ?? 0, p.y ?? 0);
  }
  const url = c.toDataURL();
  pics.set(key, url);
  return { url, w: m.w, h: m.h };
}
/** 미리보기 물빛 배경 (먼바다 물 타일 — 은은하게 위를 밝혀서) */
let seaUrl: string | null = null;
const seaBg = () => (seaUrl ??= oceanCanvas().toDataURL());
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const HULLS: readonly [string, number][] = [
  ["기본", -1],
  ["밤바다 남색", 0x2e4a86],
  ["산호 빨강", 0xd8504a],
  ["민트", 0x8ad8c4],
  ["모래 베이지", 0xe8d4a8],
  ["흑진주", 0x2a2a34],
];
const SAILS: readonly [string, number][] = [
  ["기본", -1],
  ["금빛", 0xe8c060],
  ["산호 빨강", 0xd8504a],
  ["청록", 0x2e6a74],
  ["벚꽃", 0xf4c0d0],
];
function yachtPic(tier: YachtTier, hull: number, sail: number, up: boolean, furni: YachtFurnitureId[] = [], design: YachtDesign = DESIGNS[0]) {
  return layers(`y|${design}|${tier}|${hull}|${sail}|${up}|${furni.join(",")}`, () => {
    const a = yachtArt(tier, { design, ...(hull >= 0 ? { hull } : {}), ...(sail >= 0 ? { accent: sail } : {}), sails: up ? "up" : "furled" });
    const parts: { g: Grid; x?: number; y?: number }[] = [{ g: a.water }, { g: a.hull }];
    furni.forEach((f, i) => {
      const s = a.slots[i];
      if (!s) return;
      const fa = yachtFurnitureArt(f);
      parts.push({ g: fa.g, x: Math.round(s.x + s.w / 2 - fa.ax), y: Math.round(s.y + s.h - fa.ay) });
    });
    parts.push({ g: a.rig }, { g: a.front });
    return { w: a.w, h: a.h, parts };
  });
}

type BuyTab = "mine" | "buy" | "move" | "browse";
const BUY_TABS: readonly [BuyTab, string][] = [
  ["mine", "내 요트"],
  ["buy", "분양"],
  ["move", "칸 옮기기"],
  ["browse", "둘러보기"],
];
const TAKEN: Record<number, string> = { 2: "바다고양이", 4: "달빛선장", 8: "고등어왕", 10: "파도타기" };

function BuyWindow() {
  const [tab, setTab] = useState<BuyTab>("buy");
  const [design, setDesign] = useState(0);
  const [view, setView] = useState(0);
  const [hull, setHull] = useState(0);
  const [sail, setSail] = useState(0);
  const [berth, setBerth] = useState(5);
  // 미리보기: 고른 단계 한 척만 (◀ ▶ = 1·2·3단계)
  const tiers: readonly YachtTier[] = [1, 2, 3];
  const tier = tiers[view];
  const dz = DESIGNS[design];
  const big = yachtPic(tier, HULLS[hull][1], SAILS[sail][1], false, [], dz);
  return (
    <Dialog title="달물결 마리나" onClose={() => undefined}>
      <div className={styles.stack}>
        <p className={styles.small}>달물결 마리나에 정박 칸이 채널마다 6칸 있어요. 요트는 채널마다 한 척씩, 지금 2채널의 빈 칸을 골라 분양받고 3단계까지 키워요.</p>
        <div className={styles.warn} role="note">
          <strong>
            <span className={styles.warnTag}>주의</span>7일 동안 접속하지 않으면 요트도 칸에서 빠져요
          </strong>
          <p>요트 값은 100% 선물함으로 돌려드리고, 갑판 가구는 그대로 저장돼요.</p>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="마리나 사무소">
          {BUY_TABS.map(([t, n]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={styles.tab} onClick={() => setTab(t)}>
              {n}
            </button>
          ))}
        </div>
        <div role="tabpanel">
          <div className={d.box}>
            {/* 미리보기 칸 · 화살표 줄 · 단계 이름 · 디자인 이름 — 집 분양 창·상점 미리보기처럼 칸과 줄 사이를 띄운다 */}
            <div style={{ display: "grid", gap: 12 }}>
              <div
                className={d.preview}
                role="img"
                aria-label={`고른 디자인 ${tier}단계`}
                style={{
                  minHeight: 220,
                  paddingTop: 22,
                  paddingBottom: 14,
                  alignItems: "center",
                  background: `linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0) 45%), url(${seaBg()}) 0 0 / 256px 256px`,
                  imageRendering: "pixelated",
                }}
              >
                <img src={big.url} width={big.w * 2} height={big.h * 2} alt="" style={{ imageRendering: "pixelated", maxWidth: "100%", height: "auto" }} />
              </div>
              <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
                <div className={styles.row} style={{ justifyContent: "center", alignItems: "center", gap: 10 }}>
                  <button type="button" className={ui.button} onClick={() => setView((view + 2) % 3)} aria-label="이전 모습">
                    ◀
                  </button>
                  <span className={styles.small} style={{ minWidth: 160, textAlign: "center" }}>
                    {tier}단계 {YACHT_TIERS[tier].name}
                  </span>
                  <button type="button" className={ui.button} onClick={() => setView((view + 1) % 3)} aria-label="다음 모습">
                    ▶
                  </button>
                </div>
                <p className={d.name}>{YACHT_DESIGNS[dz].name}</p>
                <p className={styles.small} style={{ margin: 0 }}>{tier < 3 ? `다 키우면 3단계 ${YACHT_TIERS[3].name}` : "다 키운 모습"}</p>
              </div>
            </div>
            <p className={d.label} style={{ marginTop: 10 }}>디자인</p>
            {/* 디자인 수만큼 카드 (넘치면 다음 줄 — 폰은 2줄) */}
            <div className={styles.pickGrid} role="radiogroup" aria-label="요트 디자인" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(128px, 1fr))", rowGap: 8 }}>
              {DESIGNS.map((_, i) => {
                const pic = yachtPic(1, -1, -1, false, [], DESIGNS[i]);
                return (
                  <button key={i} type="button" role="radio" aria-checked={design === i} className={styles.tierCard} data-pick="true" data-current={design === i} onClick={() => setDesign(i)} style={{ gridRow: "span 3" }}>
                    <span className={d.modelPic} aria-hidden="true">
                      <img src={pic.url} width={pic.w} height={pic.h} alt="" />
                    </span>
                    <strong>{YACHT_DESIGNS[DESIGNS[i]].name}</strong>
                    <span className={styles.small}>{YACHT_DESIGNS[DESIGNS[i]].desc}</span>
                  </button>
                );
              })}
            </div>
            <p className={d.label}>선체 색</p>
            <div className={d.swatches} role="radiogroup" aria-label="선체 색">
              {HULLS.map(([n, c], i) => (
                <button key={n} type="button" role="radio" aria-checked={hull === i} className={d.swatch} data-current={hull === i} onClick={() => setHull(i)}>
                  <span className={d.chip} style={{ background: hex(c < 0 ? 0x4f9ed6 : c) }} aria-hidden="true" />
                  <span>{n}</span>
                </button>
              ))}
            </div>
            <p className={d.label}>포인트 띠 색</p>
            <div className={d.swatches} role="radiogroup" aria-label="포인트 띠 색">
              {SAILS.map(([n, c], i) => (
                <button key={n} type="button" role="radio" aria-checked={sail === i} className={d.swatch} data-current={sail === i} onClick={() => setSail(i)}>
                  <span className={d.chip} style={{ background: hex(c < 0 ? 0xf3ead6 : c) }} aria-hidden="true" />
                  <span>{n}</span>
                </button>
              ))}
            </div>
            <p className={styles.small}>디자인·색은 분양가와 상관없고, 분양받은 뒤에도 무료로 바꿀 수 있어요.</p>
          </div>
          <p className={d.label} style={{ marginTop: 14 }}>
            정박 칸 고르기
          </p>
          <div className={styles.lotGrid} role="radiogroup" aria-label="정박 칸">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
              const owner = TAKEN[n];
              return (
                <button key={n} type="button" role="radio" aria-checked={berth === n} className={styles.tierCard} data-pick={!owner || undefined} data-current={berth === n} disabled={!!owner} onClick={() => setBerth(n)}>
                  <strong className={styles.lotName}>{n}번 칸</strong>
                  <span className={styles.small}>{n <= 6 ? "서쪽 손가락" : "동쪽 손가락"} · {n % 3 === 1 ? "몸통 가까이" : n % 3 === 2 ? "가운데" : "끝 쉼터 옆"}</span>
                  {owner ? <span className={styles.lotOwner}>{owner}</span> : <span className={styles.points}><strong>50,000</strong>P</span>}
                </button>
              );
            })}
          </div>
          <div className={styles.spread} style={{ marginTop: 14 }}>
            <p className={styles.small}>
              {berth}번 칸 · {YACHT_TIERS[1].name} (탑승 3명(선장 포함) · 낚시 자리 3 · 갑판 가구 4칸)
            </p>
            <button type="button" className={cx(ui.button, ui.primary)}>
              50,000P 분양받기
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

type ShopTab = "furni" | "sailPat" | "hullPat" | "flag" | "navLight";
const SHOP_TABS: readonly [ShopTab, string][] = [
  ["furni", "갑판 가구"],
  ["sailPat", "선체 무늬"],
  ["hullPat", "갑판 바닥"],
  ["flag", "깃발"],
  ["navLight", "항해등 색"],
];
const FURNI: readonly [YachtFurnitureId, string, number][] = [
  ["rodRack", "낚싯대 거치대", 1800],
  ["grill", "선상 그릴", 2600],
  ["deckChair", "갑판 의자", 1500],
  ["hammock", "돛대 해먹", 3200],
  ["lifeRing", "구명환 장식", 900],
  ["cooler", "아이스박스", 1200],
  ["lantern", "선상 랜턴", 1400],
  ["plant", "갑판 화분", 1100],
];

function ShopWindow() {
  const [tab, setTab] = useState<ShopTab>("furni");
  const [pick, setPick] = useState<YachtFurnitureId>("grill");
  const placed: YachtFurnitureId[] = tab === "furni" ? [pick, "lifeRing", "cooler"] : [];
  const pv = yachtPic(2, -1, -1, false, placed, DESIGNS[0]);
  const item = FURNI.find((f) => f[0] === pick)!;
  const count = (t: ShopTab) => (t === "furni" ? FURNI.length : 3);
  return (
    <Dialog title="선박용품점" onClose={() => undefined} className={sh.window}>
      <div className={sh.shop}>
        <div className={sh.top}>
          <p className={sh.balance}>
            내 포인트 <strong>128,400</strong>
          </p>
          <p className={sh.topHint}>산 물건은 내 요트 갑판 가구 칸에 바로 놓을 수 있어요</p>
        </div>
        <div className={sh.tabs} role="tablist" aria-label="물건 종류">
          {SHOP_TABS.map(([k, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={sh.tab} onClick={() => setTab(k)}>
              {n}
              <span className={sh.tabCount}>{count(k)}</span>
            </button>
          ))}
        </div>
        <div role="tabpanel" className={sh.panel}>
          <section className={sh.detail} aria-label="자세히 보기">
            <div className={sh.stageBox} data-preview-box="" style={{ display: "grid", placeItems: "center" }}>
              <img src={pv.url} width={pv.w * 2} height={pv.h * 2} alt="내 요트에 놓아 본 모습" style={{ imageRendering: "pixelated", maxWidth: "100%", height: "auto" }} />
            </div>
            <div className={sh.info}>
              <p className={sh.name}>
                <span className={sh.slotTag}>{tab === "furni" ? "갑판 가구" : SHOP_TABS.find((t) => t[0] === tab)![1]}</span>
                {tab === "furni" ? item[1] : "준비 중"}
              </p>
              <p className={sh.desc}>{tab === "furni" ? "내 요트 갑판 가구 칸에 놓아요 (1단계 4칸 · 2단계 8칸 · 3단계 12칸). 친구도 앉거나 쓸 수 있어요." : "그림은 다른 작업에서 그려요 — 칸 자리만 잡아 두었어요."}</p>
              <p className={sh.meta}>미리보기 = 내 요트 ({YACHT_TIERS[2].name})</p>
              <button type="button" className={cx(ui.button, ui.primary, sh.buy)}>
                {tab === "furni" ? `${item[2].toLocaleString("ko-KR")}P 사기` : "준비 중"}
              </button>
            </div>
          </section>
          <div className={sh.listCol}>
            <ul className={sh.grid} aria-label="목록">
              {tab === "furni"
                ? FURNI.map(([id, n, p]) => {
                    const fa = yachtFurnitureArt(id);
                    const pic = layers(`f|${id}`, () => ({ w: fa.g.w, h: fa.g.h, parts: [{ g: fa.g }] }));
                    return (
                      <li key={id}>
                        <button type="button" className={sh.tile} aria-pressed={pick === id} onClick={() => setPick(id)}>
                          <span className={sh.thumb}>
                            <img src={pic.url} width={pic.w * 2} height={pic.h * 2} alt="" style={{ imageRendering: "pixelated" }} />
                          </span>
                          <span className={sh.tileName}>{n}</span>
                          <span className={sh.tilePrice}>{p.toLocaleString("ko-KR")}P</span>
                        </button>
                      </li>
                    );
                  })
                : [0, 1, 2].map((i) => (
                    <li key={i}>
                      <button type="button" className={sh.tile} aria-pressed={i === 0}>
                        <span className={sh.thumb} style={{ opacity: 0.4, fontSize: 22 }}>
                          ?
                        </span>
                        <span className={sh.tileName}>칸 {i + 1} (그림 준비 중)</span>
                        <span className={sh.tilePrice}>–</span>
                      </button>
                    </li>
                  ))}
            </ul>
          </div>
        </div>
        <p className={sh.notice} role="status" />
      </div>
    </Dialog>
  );
}

export default function YachtUiPreview() {
  const q = useSyncExternalStore(noop, params, () => null);
  if (q === null) return null;
  const view = new URLSearchParams(q).get("view");
  void YACHT_TIERS;
  // 12/9 ?view=office = 정식 마리나 사무소 창 (실제 API — 로그인한 계정, ?ch=채널). ?view=buy = 옛 시안
  const ch = Number(new URLSearchParams(q).get("ch")) || 1;
  return (
    <div style={{ minHeight: "100vh", background: "#1e1f1b" }}>
      {view === "shop" ? <ShopWindow /> : view === "office" ? <MarinaOffice channel={ch} onClose={() => undefined} /> : <BuyWindow />}
    </div>
  );
}
