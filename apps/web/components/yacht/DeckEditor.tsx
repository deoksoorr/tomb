"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { composeDressed, dressYacht, placeFurn, type DressFurn, type Dressed } from "@/game/sea/yacht/yachtDress";
import { errorMessage } from "@/lib/api";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { isPatrolBerth } from "@tomb/protocol";
import { currentMapConcept } from "@/lib/mapConceptClient";
import { type YachtGear, deckCap, deckFootprint, deckLeft, deckSpotIssue, deckStrays, deckTaken, newDeckU, nextDeckRotation, yachtBagFor, yachtOwned } from "@/lib/yacht/gear";
import { YACHT_SHOP, yachtShopRow } from "@/lib/yacht/shopCatalog";
import { yachtShopApi } from "@/lib/yacht/shopClient";
import type { YachtShopStatus } from "@/lib/yacht/shopService";
import type { DeckPlaced } from "@/lib/yacht/types";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import FurnDye from "./FurnDye";
import { useYachtChannel } from "./useYachtChannel";
import styles from "./yachtShop.module.css";
import { yachtShopThumb } from "./yachtShopThumb";

// 12/9 갑판 꾸미기 (집 가구 배치처럼): 내 요트 갑판 격자(6px 칸)에 보관함 가구를 놓고·돌리고·옮기고·뺀다.
// 낚시 자리·키·통로·타는 곳·계단·깃대 앞 칸(빨강)엔 못 놓고, 윗층 칸(lift)은 윗층끼리만. 상한 = 디자인×단계 (lib/yacht/gear — 서버도 같은 검사).
// 여는 곳: 배 위 [꾸미기] (bridge "yacht:deck:open") · 선박용품점 [갑판 꾸미기]. 저장하면 마리나·같이 탄 사람에게 바로 보인다.

const G = 6;
/** 칸 이유 이름 (막힌 칸에 마우스를 올리면) */
const WHY: Record<string, string> = { fish: "낚시 자리", helm: "키", walk: "통로", board: "타는 곳", stair: "계단", flag: "깃대 앞" };

type Hold = { id: string; r: number; u?: string };

export default function DeckEditor({ onClose }: { onClose: () => void }) {
  const [st, setSt] = useState<YachtShopStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deck, setDeck] = useState<DeckPlaced[]>([]);
  const [dirty, setDirty] = useState(false);
  const [hold, setHold] = useState<Hold | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<{ c: number; r: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  useBridgeValue("map:concept");
  const concept = currentMapConcept();

  // 12/10 채널마다 한 척 — 지금 채널의 내 배 갑판
  const ch = useYachtChannel();
  // 12/13 운영자 어업지도단속선 갑판 (배 위 [꾸미기] — 선장이 탄 배가 10번 칸이면)
  const aboard = useBridgeValue("yacht:state");
  const patrol = !!aboard?.own && isPatrolBerth(aboard.b);
  const load = useCallback(() => {
    yachtShopApi.status(ch, patrol).then(
      (s) => {
        setSt(s);
        setDeck(s.yacht?.deck ?? []);
        setDirty(false);
        setError(null);
      },
      (e: unknown) => setError(errorMessage(e)),
    );
  }, [ch, patrol]);
  useEffect(() => load(), [load]);

  const y = st?.yacht ?? null;
  // 12/10 내 다른 배 갑판에 놓인 가구는 빼고 (가구 하나는 한 배에만 — 서버 checkDeck과 같게)
  const bag = useMemo(() => yachtBagFor(st?.bag ?? {}, st?.away), [st]);
  // 가구 없는 요트 그림 (요트가 바뀔 때만 다시)
  const gearKey = JSON.stringify(y?.gear ?? {});
  const tier = y?.tier;
  const design = y?.design;
  const hull = y?.hull;
  const accent = y?.accent;
  const base: Dressed | null = useMemo(
    () => (tier && design ? dressYacht({ tier, design, hull, accent, deck: [], gear: JSON.parse(gearKey) as YachtGear }, { concept }) : null),
    [tier, design, hull, accent, gearKey, concept],
  );
  const cells = useMemo(() => new Map((base?.art.deckGrid?.cells ?? []).map((c) => [`${c.c}.${c.r}`, c])), [base]);
  const freeCells = useMemo(() => new Map([...cells].filter(([, c]) => !c.blocked).map(([k, c]) => [k, { x: c.x, y: c.y, lift: c.lift }])), [cells]);
  const strays = useMemo(() => (y ? deckStrays(y.design, y.tier, deck) : new Set<string>()), [y, deck]);
  const placed = deck.filter((p) => !strays.has(p.u) && p.u !== hold?.u);
  const placedKey = JSON.stringify(placed);
  const furn: DressFurn[] = useMemo(() => {
    if (!base) return [];
    return (JSON.parse(placedKey) as DeckPlaced[]).map((p) => placeFurn(base.art, freeCells, p, concept)).filter((f): f is DressFurn => !!f);
  }, [base, freeCells, placedKey, concept]);
  const cap = y ? deckCap(y.design, y.tier) : 0;
  const count = placed.length;

  // 마우스 칸 → 놓을 자리 (2칸 가구는 가리킨 칸을 가운데쯤으로)
  const ghost = useMemo(() => {
    if (!y || !hold || !hover) return null;
    const row = yachtShopRow(hold.id);
    if (!row) return null;
    const { w, h } = deckFootprint(row, hold.r);
    const x = hover.c - Math.floor((w - 1) / 2);
    const yy = hover.r - (h - 1);
    const taken = deckTaken(y.design, y.tier, placed);
    let why = deckSpotIssue(y.design, y.tier, row, x, yy, hold.r, taken);
    if (!why && !hold.u && count >= cap) why = `가구는 ${cap}개까지 놓을 수 있어요.`;
    return { row, x, y: yy, w, h, why };
  }, [y, hold, hover, placed, count, cap]);

  // ── 그리기 ──
  const view = useMemo(() => {
    if (!base) return null;
    const a = base.art;
    const minY = Math.min(...(a.deckGrid?.cells ?? []).map((c) => c.y), a.hullBox.y);
    const y0 = Math.max(0, minY - 30);
    return { x0: 0, y0, w: a.w, h: a.h - y0 };
  }, [base]);
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !base || !view) return;
    const s = 3;
    cv.width = view.w * s;
    cv.height = view.h * s;
    const ctx = cv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#2a78b0";
    ctx.fillRect(0, 0, cv.width, cv.height);
    let gh: DressFurn | null = null;
    if (ghost && !ghost.why) gh = placeFurn(base.art, freeCells, { u: "ghost", i: ghost.row.id, x: ghost.x, y: ghost.y, r: hold?.r ?? 0 }, concept);
    const img = composeDressed({ ...base, furn });
    ctx.drawImage(img.toCanvas(), 0, -view.y0 * s, img.w * s, img.h * s);
    if (gh) {
      ctx.globalAlpha = 0.7;
      ctx.drawImage(gh.g.toCanvas(), gh.x * s, (gh.y - view.y0) * s, gh.g.w * s, gh.g.h * s);
      ctx.globalAlpha = 1;
    }
    // 칸 표시 (빈 칸 초록 테 · 막힌 칸 빨강 · 가구가 있는 칸은 안 그림)
    const taken = y ? deckTaken(y.design, y.tier, placed) : new Map<string, string>();
    for (const c of cells.values()) {
      const k = `${c.c}.${c.r}`;
      const px = c.x * s;
      const py = (c.y - view.y0) * s;
      if (c.blocked) {
        ctx.fillStyle = "rgba(232,72,58,0.28)";
        ctx.fillRect(px + 1, py + 1, G * s - 2, G * s - 2);
      } else if (!taken.has(k)) {
        ctx.strokeStyle = c.lift ? "rgba(140,220,255,0.75)" : "rgba(150,255,170,0.6)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 1.5, py + 1.5, G * s - 3, G * s - 3);
      }
    }
    // 놓을 자리
    if (ghost) {
      ctx.fillStyle = ghost.why ? "rgba(255,80,60,0.45)" : "rgba(120,255,150,0.35)";
      for (let j = 0; j < ghost.h; j++)
        for (let i = 0; i < ghost.w; i++) {
          const c = cells.get(`${ghost.x + i}.${ghost.y + j}`);
          if (c) ctx.fillRect(c.x * s, (c.y - view.y0) * s, G * s, G * s);
        }
    }
    // 고른 가구
    const f = furn.find((q) => q.u === sel);
    if (f) {
      ctx.strokeStyle = "#ffd65a";
      ctx.lineWidth = 2;
      ctx.strokeRect(f.box.x * s + 1, (f.box.y - view.y0) * s + 1, f.box.w * s - 2, f.box.h * s - 2);
    }
  }, [base, view, furn, ghost, cells, freeCells, sel, hold, y, placed, concept]);

  // ── 마우스·손가락 ──
  function cellAt(ev: React.PointerEvent): { c: number; r: number; k: string } | null {
    const cv = cvRef.current;
    if (!cv || !view) return null;
    const rc = cv.getBoundingClientRect();
    const ax = ((ev.clientX - rc.left) / rc.width) * view.w;
    const ay = ((ev.clientY - rc.top) / rc.height) * view.h + view.y0;
    let best: { c: number; r: number; k: string; lift: number } | null = null;
    for (const c of cells.values())
      if (ax >= c.x && ax < c.x + G && ay >= c.y && ay < c.y + G && (!best || c.lift > best.lift)) best = { c: c.c, r: c.r, k: `${c.c}.${c.r}`, lift: c.lift };
    return best;
  }
  function furnAt(ev: React.PointerEvent): string | null {
    const cv = cvRef.current;
    if (!cv || !view) return null;
    const rc = cv.getBoundingClientRect();
    const ax = Math.floor(((ev.clientX - rc.left) / rc.width) * view.w);
    const ay = Math.floor(((ev.clientY - rc.top) / rc.height) * view.h + view.y0);
    for (const f of [...furn].reverse()) if ((f.g.get(ax - f.x, ay - f.y) & 255) > 100) return f.u;
    const c = cellAt(ev);
    return c && y ? (deckTaken(y.design, y.tier, placed).get(c.k) ?? null) : null;
  }

  function onMove(ev: React.PointerEvent) {
    const c = cellAt(ev);
    setHover(c ? { c: c.c, r: c.r } : null);
  }
  function onDown(ev: React.PointerEvent) {
    const c = cellAt(ev);
    if (hold) {
      if (c) setHover({ c: c.c, r: c.r });
      // 손가락은 누른 자리에 바로 (마우스는 이미 hover)
      const row = yachtShopRow(hold.id);
      if (!row || !c || !y) return;
      const { w, h } = deckFootprint(row, hold.r);
      const x = c.c - Math.floor((w - 1) / 2);
      const yy = c.r - (h - 1);
      const why = deckSpotIssue(y.design, y.tier, row, x, yy, hold.r, deckTaken(y.design, y.tier, placed)) ?? (!hold.u && count >= cap ? `가구는 ${cap}개까지 놓을 수 있어요.` : null);
      if (why) {
        setNotice(why);
        return;
      }
      const u = hold.u ?? newDeckU(deck);
      const prevC = deck.find((p) => p.u === u)?.c;
      setDeck((d) => [...d.filter((p) => p.u !== u), { u, i: hold.id, x, y: yy, r: hold.r, ...(prevC ? { c: prevC } : {}) }]);
      setDirty(true);
      setHold(null);
      setSel(u);
      setNotice(null);
      return;
    }
    const u = furnAt(ev);
    setSel(u);
    if (!u && c) {
      const cell = cells.get(c.k);
      if (cell?.blocked && cell.why) setNotice(`${WHY[cell.why] ?? "막힌 칸"}이라 가구를 놓을 수 없어요.`);
    }
  }

  const selP = deck.find((p) => p.u === sel) ?? null;
  const selRow = selP ? yachtShopRow(selP.i) : undefined;
  function rotate() {
    if (hold) {
      const row = yachtShopRow(hold.id);
      if (row) setHold({ ...hold, r: nextDeckRotation(row, hold.r) });
      return;
    }
    if (!selP || !selRow || !y) return;
    const r = nextDeckRotation(selRow, selP.r);
    const why = deckSpotIssue(y.design, y.tier, selRow, selP.x, selP.y, r, deckTaken(y.design, y.tier, placed, selP.u));
    if (why) return setNotice(`돌릴 수 없어요: ${why}`);
    setDeck((d) => d.map((p) => (p.u === selP.u ? { ...p, r } : p)));
    setDirty(true);
  }
  function remove() {
    if (!selP) return;
    setDeck((d) => d.filter((p) => p.u !== selP.u));
    setSel(null);
    setDirty(true);
  }
  function pickUp() {
    if (!selP) return;
    setHold({ id: selP.i, r: selP.r, u: selP.u });
    setSel(null);
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "r" || e.key === "R") rotate();
      else if (e.key === "Delete" || e.key === "Backspace") remove();
      else if (e.key === "Escape" && hold) {
        e.stopPropagation();
        setHold(null);
      }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  });

  async function save() {
    if (!y) return;
    setSaving(true);
    setNotice(null);
    try {
      const keep = deck.filter((p) => !strays.has(p.u));
      const res = await yachtShopApi.saveDeck(y.ch, keep, y.updatedAt, patrol);
      setSt(res);
      setDeck(res.yacht?.deck ?? []);
      setDirty(false);
      setNotice("갑판을 저장했어요. 마리나에 바로 보여요.");
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const furnRows = YACHT_SHOP.filter((r) => r.kind === "furniture" && yachtOwned(bag, r.id) > 0);
  return (
    <Dialog title="갑판 꾸미기" onClose={onClose} className={styles.deckWindow} onEscape={hold ? () => setHold(null) : undefined}>
      <div className={styles.deck}>
        {error && <p className={ui.error}>{error}</p>}
        {st && !y && <p className={styles.noYacht}>요트를 먼저 분양받아요. 마리나 사무소에서 분양받을 수 있어요.</p>}
        {y && (
          <>
            <div className={styles.deckTop}>
              <span className={styles.deckCount}>
                놓은 가구 <strong>{count}</strong> / {cap}
              </span>
              <span className={styles.deckHint}>초록 칸에 놓아요 · 빨강은 낚시 자리·키·통로·타는 곳·깃대 앞 · 파랑 테는 윗층 · R 돌리기 · Del 빼기</span>
            </div>
            <div className={styles.deckStage} onPointerLeave={() => setHover(null)}>
              <canvas ref={cvRef} className={styles.deckCanvas} style={view ? { width: `min(100%, calc(44dvh * ${(view.w / view.h).toFixed(3)}))` } : undefined} onPointerMove={onMove} onPointerDown={onDown} role="img" aria-label="내 요트 갑판 격자 — 칸을 눌러 가구를 놓아요" />
            </div>
            {strays.size > 0 && <p className={styles.deckWarn}>요트가 바뀌어 자리를 잃은 가구 {strays.size}개는 저장하면 보관함으로 돌아가요.</p>}
            <div className={styles.deckBar}>
              {hold ? (
                <>
                  <span>
                    {yachtShopRow(hold.id)?.name} 놓을 칸을 눌러요{ghost?.why ? ` — ${ghost.why}` : ""}
                  </span>
                  {yachtShopRow(hold.id)?.dirs === 4 && (
                    <button type="button" className={ui.button} onClick={rotate}>
                      ↻ 돌리기
                    </button>
                  )}
                  <button type="button" className={ui.button} onClick={() => setHold(null)}>
                    그만 놓기
                  </button>
                </>
              ) : selP && selRow ? (
                <>
                  <span>{selRow.name}</span>
                  {selRow.dirs === 4 && (
                    <button type="button" className={ui.button} onClick={rotate}>
                      ↻ 돌리기
                    </button>
                  )}
                  <button type="button" className={ui.button} onClick={pickUp}>
                    옮기기
                  </button>
                  <button type="button" className={ui.button} onClick={remove}>
                    빼기
                  </button>
                  {selRow.dye &&
                    !patrol &&
                    (!dirty && y.deck.some((p) => p.u === selP.u) ? (
                      <FurnDye
                        placed={selP}
                        ch={y.ch}
                        onChanged={(s) => {
                          if (!s) return load();
                          setSt(s);
                          setDeck(s.yacht?.deck ?? []);
                        }}
                      />
                    ) : (
                      <span className={styles.deckHint}>저장한 뒤 천을 염색할 수 있어요</span>
                    ))}
                </>
              ) : (
                <span className={styles.deckHint}>아래 보관함에서 가구를 고르거나, 놓은 가구를 눌러 돌리기·옮기기·빼기</span>
              )}
            </div>
            {furnRows.length === 0 ? (
              <p className={styles.deckHint}>보관함에 갑판 가구가 없어요. 마리나 선박용품점에서 사면 여기 보여요.</p>
            ) : (
              <ul className={styles.bag} aria-label="요트 보관함 갑판 가구">
                {furnRows.map((r) => {
                  const left = deckLeft(bag, deck, r.id);
                  const t = yachtShopThumb(r.id);
                  const k = Math.max(1, Math.min(2, Math.floor(36 / Math.max(t.w, t.h))));
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        className={styles.bagItem}
                        aria-pressed={hold?.id === r.id && !hold.u}
                        disabled={left <= 0 || (r.minTier ?? 1) > y.tier}
                        title={r.minTier && r.minTier > y.tier ? `${r.minTier}단계 요트부터 놓을 수 있어요` : r.desc}
                        onClick={() => {
                          setHold({ id: r.id, r: 0 });
                          setSel(null);
                          setNotice(null);
                        }}
                      >
                        <span className={styles.bagThumb}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={t.url} width={t.w * k} height={t.h * k} alt="" style={{ imageRendering: "pixelated" }} />
                        </span>
                        <span>{r.name}</span>
                        <span className={styles.deckHint}>{(r.minTier ?? 1) > y.tier ? `${r.minTier}단계부터` : `남은 ${left}개`}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className={cx(styles.deckHint)} role="status" style={{ color: "var(--candle)", minHeight: "1.4em", margin: 0 }}>
              {notice}
            </p>
            <div className={styles.deckFoot}>
              <button
                type="button"
                className={ui.button}
                disabled={saving || !dirty}
                onClick={() => {
                  setDeck(y.deck);
                  setDirty(false);
                  setHold(null);
                  setSel(null);
                }}
              >
                되돌리기
              </button>
              <button type="button" className={cx(ui.button, ui.primary)} disabled={saving || (!dirty && strays.size === 0)} onClick={save}>
                {saving ? "저장하는 중…" : "저장"}
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
