import type { YachtDesignId, YachtTierId } from "./catalog";
import { YACHT_DECK_CELLS } from "./deckCells";
import { YACHT_DECK_FIT, YACHT_FURN_EXTENT } from "./deckFit";
import { yachtShopRow, type YachtShopKind, type YachtShopRow } from "./shopCatalog";
import type { DeckPlaced } from "./types";

// 12/9 선박용품점 규칙 (서버·화면 공용 — 그림 모듈은 부르지 않는다).
//  - 산 것은 계정의 「요트 보관함」(lib/yacht/bag)에 남는다: 가구는 개수(갑판에 놓는 만큼), 나머지(깃발·무늬·이름판·조명·뱃고동·물살)는 한 번 사면 계속.
//  - 장착(gear)은 요트 기록에 같이 남아 마리나·같이 탄 사람 화면에 보인다 (PublicYacht.gear). 비어 있는 칸 = 기본(free) 것, 선체 무늬는 「없음」.
//  - 상점에 뜨는 것: source shop 늘, season 그 달에만 (christmas 12월 · winter 12~2월, 한국 시간). drop(먼바다 2차)·free(기본)는 안 판다.
//  - 갑판 배치: 6px 격자 칸(deckCells)에 가구 차지 칸이 모두 들어가야 한다. 1칸 가구 = 가로 2칸, 2칸 가구 = 가로 4칸(앞·뒤) 또는 2×2칸(옆).
//    막힌 칸(낚시 자리·키·통로·타는 곳·계단)·윗층/아래층 걸치기·겹치기·상한(디자인×단계)·가진 개수 넘기·단계 모자람(자쿠지 2단계부터)은 안 된다.

/** 요트에 끼우는 칸 (가구·도장 빼고) */
export const YACHT_GEAR_SLOTS = ["flag", "decal", "plate", "navLight", "deckLight", "underLight", "horn", "wake"] as const;
export type YachtGearSlot = (typeof YACHT_GEAR_SLOTS)[number];
/** 장착 (없는 칸 = 기본) */
export type YachtGear = Partial<Record<YachtGearSlot, string>>;

export const YACHT_GEAR_SLOT_NAME: Record<YachtGearSlot, string> = {
  flag: "깃발",
  decal: "선체 무늬",
  plate: "이름판",
  navLight: "항해등",
  deckLight: "갑판 조명",
  underLight: "수중등",
  horn: "뱃고동",
  wake: "엔진 물살",
};

/** 기본 장착 (처음부터 가진 free 것 — 선체 무늬는 없음) */
export const YACHT_GEAR_DEFAULT: Record<YachtGearSlot, string | null> = {
  flag: "yg_moon",
  decal: null,
  plate: "yn_white",
  navLight: "yl_nav_classic",
  deckLight: "yl_deck_warm",
  underLight: "yl_under_aqua",
  horn: "yh_basic",
  wake: "yw_basic",
};

export const isGearSlot = (k: unknown): k is YachtGearSlot => typeof k === "string" && (YACHT_GEAR_SLOTS as readonly string[]).includes(k);
/** 상점 종류 → 장착 칸 (가구·도장은 null) */
export const gearSlotOf = (kind: YachtShopKind): YachtGearSlot | null => (isGearSlot(kind) ? kind : null);
/** 지금 끼운 것 (없으면 기본, 무늬는 null) */
export const gearOf = (g: YachtGear | null | undefined, slot: YachtGearSlot): string | null => g?.[slot] ?? YACHT_GEAR_DEFAULT[slot];

/** 저장된 장착을 믿을 수 있는 모양으로 (모르는 칸·다른 종류 id는 버린다) */
export function cleanGear(raw: unknown): YachtGear {
  const out: YachtGear = {};
  if (!raw || typeof raw !== "object") return out;
  for (const s of YACHT_GEAR_SLOTS) {
    const v = (raw as Record<string, unknown>)[s];
    if (typeof v !== "string") continue;
    const row = yachtShopRow(v);
    if (row && row.kind === s && v !== YACHT_GEAR_DEFAULT[s]) out[s] = v;
  }
  return out;
}

// ── 판매 ──

/** 한국 시간 달 (0 = 1월) */
export const kstMonth = (now: number) => new Date(now + 9 * 3_600_000).getUTCMonth();
/** 계절 한정이 지금 그 철인지 (christmas 12월 · winter 12~2월) */
export function yachtSeasonOn(season: YachtShopRow["season"], now: number): boolean {
  const m = kstMonth(now);
  if (season === "christmas") return m === 11;
  if (season === "winter") return m === 11 || m === 0 || m === 1;
  return false;
}
/** 상점에서 지금 살 수 있는 것인지 (가격이 있는 shop·season만) */
export function yachtOnSale(row: YachtShopRow, now: number): boolean {
  if (row.price <= 0) return false;
  if (row.source === "shop") return true;
  if (row.source === "season") return yachtSeasonOn(row.season, now);
  return false;
}
/** 상점 목록에 보일지: 파는 것 + 기본(free) + 이미 가진 것. 드롭 한정은 가졌을 때만, 철 지난 계절 것도 가졌을 때만 */
export function yachtListed(row: YachtShopRow, now: number, owned: number): boolean {
  if (row.kind === "paint") return row.source !== "drop" || owned > 0;
  return row.source === "free" || owned > 0 || yachtOnSale(row, now);
}

// ── 보관함 ──

/** 가구 한 종류 최대 개수 (상한 28칸을 다 같은 것으로 채워도 남게) */
export const YACHT_FURN_MAX = 10;
export type YachtBag = Record<string, number>;
/** 가진 개수 (기본 free 것은 1) */
export function yachtOwned(bag: YachtBag | null | undefined, id: string): number {
  const row = yachtShopRow(id);
  if (!row) return 0;
  if (row.source === "free") return 1;
  return Math.max(0, Math.floor(bag?.[id] ?? 0));
}
/**
 * 12/10 채널마다 한 척: 이 배에 쓸 수 있는 보관함 = 계정 보관함 − 내 다른 배 갑판에 놓인 것 (away). 가구 하나는 한 배에만.
 * 기본(free) 가구는 보관함에 없고 배마다 1개라 그대로
 */
export function yachtBagFor(bag: YachtBag, away: Readonly<Record<string, number>> | undefined): YachtBag {
  if (!away) return bag;
  const out: YachtBag = {};
  for (const [k, n] of Object.entries(bag)) if (n - (away[k] ?? 0) > 0) out[k] = n - (away[k] ?? 0);
  return out;
}
/** 한 종류를 몇 개까지 가질 수 있나 */
export const yachtOwnMax = (row: YachtShopRow) => (row.kind === "furniture" ? YACHT_FURN_MAX : 1);

// ── 갑판 배치 ──

export const DECK_CELL_PX = 6;
const UID_RE = /^[a-z0-9]{1,8}$/;

/** 그 요트에 가구를 놓을 수 있는 칸: "c.r" → lift (0 = 갑판, 그 밖 = 윗층 높이) */
const cellCache = new Map<string, Map<string, number>>();
export function deckCellMap(design: YachtDesignId, tier: YachtTierId): Map<string, number> {
  const key = `${design}${tier}`;
  let m = cellCache.get(key);
  if (m) return m;
  m = new Map();
  for (const t of YACHT_DECK_CELLS[design][tier].cells.split(" ")) {
    const [c, r, l] = t.split(".").map(Number);
    m.set(`${c}.${r}`, l || 0);
  }
  cellCache.set(key, m);
  return m;
}

/** 4방향 가구인가 */
export const deckSpins = (row: Pick<YachtShopRow, "dirs">) => row.dirs === 4;
/** 돌리기 값이 맞는지 (4방향은 0..3, 나머지는 0) */
export const validDeckRotation = (row: Pick<YachtShopRow, "dirs">, r: number) => Number.isInteger(r) && r >= 0 && r <= (deckSpins(row) ? 3 : 0);
/** 다음 돌리기 (4방향만 — 나머지는 그대로 0) */
export const nextDeckRotation = (row: Pick<YachtShopRow, "dirs">, r: number) => (deckSpins(row) ? (r + 1) % 4 : 0);
/** 차지 칸 (격자 칸 수): 1칸 가구 2×1, 2칸 가구 앞·뒤 4×1 · 옆 2×2 */
export function deckFootprint(row: Pick<YachtShopRow, "slots" | "dirs">, r: number): { w: number; h: number } {
  if ((row.slots ?? 1) === 1) return { w: 2, h: 1 };
  return deckSpins(row) && r % 2 === 1 ? { w: 2, h: 2 } : { w: 4, h: 1 };
}
/** 그 자리에 놓으면 차지하는 칸 키들 */
export function deckFootCells(row: Pick<YachtShopRow, "slots" | "dirs">, x: number, y: number, r: number): string[] {
  const { w, h } = deckFootprint(row, r);
  const out: string[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push(`${x + i}.${y + j}`);
  return out;
}

export type DeckIssue = { code: string; message: string; u?: string };

/** 가구 하나를 (다른 가구들 사이에) 놓을 수 있는지 — 안 되면 까닭 (편집 화면이 칸마다 부른다) */
export function deckSpotIssue(
  design: YachtDesignId,
  tier: YachtTierId,
  row: YachtShopRow,
  x: number,
  y: number,
  r: number,
  taken: ReadonlyMap<string, string>,
  selfU?: string,
): string | null {
  if (row.kind !== "furniture") return "갑판 가구만 놓을 수 있어요.";
  if (row.minTier && tier < row.minTier) return `${row.name}은(는) ${row.minTier}단계 요트부터 놓을 수 있어요.`;
  if (!validDeckRotation(row, r)) return "방향이 올바르지 않아요.";
  const cells = deckCellMap(design, tier);
  let lift: number | null = null;
  for (const k of deckFootCells(row, x, y, r)) {
    const l = cells.get(k);
    if (l === undefined) return "거기엔 놓을 수 없어요 (낚시 자리·키·통로·배 밖).";
    if (lift !== null && l !== lift) return "윗층과 아래층에 걸쳐 놓을 수 없어요.";
    lift = l;
    const who = taken.get(k);
    if (who !== undefined && who !== selfU) return "다른 가구와 겹쳐요.";
  }
  return deckFitIssue(design, tier, row, x, y, r);
}

const fitCache = new Map<string, { rows: Map<number, [number, number]>; px: Map<string, [number, number]> }>();
function fitOf(design: YachtDesignId, tier: YachtTierId) {
  const key = `${design}${tier}`;
  let f = fitCache.get(key);
  if (f) return f;
  const raw = YACHT_DECK_FIT[design][tier];
  f = { rows: new Map(), px: new Map() };
  for (const t of raw.rows.split(" ")) {
    const [y, a, b] = t.split(".").map(Number);
    f.rows.set(y, [a, b]);
  }
  for (const t of raw.px.split(" ")) {
    const [c, r, x, y] = t.split(".").map(Number);
    f.px.set(`${c}.${r}`, [x, y]);
  }
  fitCache.set(key, f);
  return f;
}

/** 가구 그림(그 방향 실제 픽셀 가로 범위)이 발 줄의 선체 밖(고물·뱃머리 너머)으로 나가면 까닭 — 칸 점유와 따로 그림 범위로 본다 */
export function deckFitIssue(design: YachtDesignId, tier: YachtTierId, row: Pick<YachtShopRow, "id" | "slots" | "dirs">, x: number, y: number, r: number): string | null {
  const f = fitOf(design, tier);
  const c0 = f.px.get(`${x}.${y}`);
  const ext = YACHT_FURN_EXTENT[row.id]?.[deckSpins(row) ? r & 3 : 0];
  if (!c0 || !ext) return null;
  const { w, h } = deckFootprint(row, r);
  const fx = c0[0] + (w * DECK_CELL_PX) / 2;
  const fy = c0[1] + h * DECK_CELL_PX - 1;
  const hr = f.rows.get(fy);
  if (!hr || fx - ext[0] < hr[0] || fx + ext[1] > hr[1]) return "가구가 배 밖으로 삐져나와요. 안쪽으로 놓아 주세요.";
  return null;
}

/** 놓인 가구들의 칸 점유표 (자리 잃은 가구는 빠진다) */
export function deckTaken(design: YachtDesignId, tier: YachtTierId, deck: readonly DeckPlaced[], skipU?: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const p of deck) {
    if (p.u === skipU) continue;
    const row = yachtShopRow(p.i);
    if (!row || row.kind !== "furniture") continue;
    for (const k of deckFootCells(row, p.x, p.y, p.r)) if (!m.has(k)) m.set(k, p.u);
  }
  return m;
}

/** 지금 요트 격자에서 자리를 잃은 가구 (단계·디자인이 바뀌어 칸이 없어졌거나 겹침) — 그림·편집에서 빼고, 저장하면 보관함으로 */
export function deckStrays(design: YachtDesignId, tier: YachtTierId, deck: readonly DeckPlaced[]): Set<string> {
  const out = new Set<string>();
  const taken = new Map<string, string>();
  for (const p of deck) {
    const row = yachtShopRow(p.i);
    if (!row || deckSpotIssue(design, tier, row, p.x, p.y, p.r, taken)) {
      out.add(p.u);
      continue;
    }
    for (const k of deckFootCells(row, p.x, p.y, p.r)) taken.set(k, p.u);
  }
  return out;
}

/** 놓은 가구 수 상한 (디자인 × 단계 — catalog YACHT_FURNITURE_CAP과 같다) */
export const deckCap = (design: YachtDesignId, tier: YachtTierId) => YACHT_DECK_CELLS[design][tier].cap;

/** 갑판 전체 검사 (서버 저장 전). bag = 요트 보관함 */
export function checkDeck(design: YachtDesignId, tier: YachtTierId, deck: readonly DeckPlaced[], bag: YachtBag): DeckIssue | null {
  const cap = deckCap(design, tier);
  if (deck.length > cap) return { code: "DECK_FULL", message: `지금 요트에는 가구를 ${cap}개까지 놓을 수 있어요.` };
  const used = new Map<string, number>();
  const seen = new Set<string>();
  const taken = new Map<string, string>();
  for (const p of deck) {
    if (!UID_RE.test(p.u) || seen.has(p.u)) return { code: "INVALID_INPUT", message: "배치가 올바르지 않아요.", u: p.u };
    seen.add(p.u);
    const row = yachtShopRow(p.i);
    if (!row || row.kind !== "furniture") return { code: "INVALID_INPUT", message: "갑판 가구가 아닌 것이 섞였어요.", u: p.u };
    const n = (used.get(p.i) ?? 0) + 1;
    used.set(p.i, n);
    if (n > yachtOwned(bag, p.i)) return { code: "NOT_OWNED", message: `${row.name}을(를) 가진 개수보다 많이 놓았어요.`, u: p.u };
    const why = deckSpotIssue(design, tier, row, p.x, p.y, p.r, taken);
    if (why) return { code: "BAD_SPOT", message: `${row.name}: ${why}`, u: p.u };
    for (const k of deckFootCells(row, p.x, p.y, p.r)) taken.set(k, p.u);
  }
  return null;
}

/** 보관함에 남은(갑판에 안 놓은) 개수 */
export function deckLeft(bag: YachtBag, deck: readonly DeckPlaced[], id: string): number {
  return yachtOwned(bag, id) - deck.filter((p) => p.i === id).length;
}

/** 새 배치 id (집 배치 id와 같은 모양) */
export function newDeckU(deck: readonly DeckPlaced[]): string {
  const have = new Set(deck.map((p) => p.u));
  for (let i = 0; ; i++) {
    const u = Math.floor(Math.random() * 36 ** 6)
      .toString(36)
      .padStart(6, "0")
      .slice(0, 8);
    if (!have.has(u) || i > 50) return have.has(u) ? `${u.slice(0, 5)}${i}` : u;
  }
}
