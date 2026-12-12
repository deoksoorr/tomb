import type { MapId } from "@tomb/protocol";
import { ridesHidden } from "./statuePlazaLayout";

// 11/25 운영자 「길치 이슈」: 지도에 장소 이름표 (순수 계산 — DOM 없이 테스트해요).
// 어떤 장소에 무슨 이름을 붙일지(MAP_LABELS)와, 지도 크기에 맞춰 이름표끼리 겹치지 않게 자리를 고르는 일(placeLabels).
// 그림·사람 점은 components/overlay/Minimap이 캔버스에 그리고, 이름표는 그 위에 글자로 얹어요.
// 골목 붕어빵 수레는 비밀이라 여기에 넣지 않아요 (장소 목록에도 없어요).

/** 이름표 갈래: 다른 맵으로 가는 정류장 · 상점·상인 · 가 볼 곳 */
export type LabelGroup = "bus" | "shop" | "place";
/** 이름표 하나: 글자 · 갈래 · 앞 순위(작을수록 먼저 자리를 잡아요) · snow = 겨울·크리스마스 판 글자 (그 판에서 모습이 바뀌는 곳) */
/**
 * corner = 작은 지도(화면 구석)에도 다는 이름표면 그 글자 (작은 지도는 정류장 + 이것만 — 12/10 운영자 「미니맵에도 마리나라고 표시」).
 * cornerShort = 폰 작은 지도(폭 200px 아래)처럼 좁을 때 글자 (긴 이름이 걷는 곳을 피할 자리가 없을 때)
 */
export type MapLabel = { text: string; group: LabelGroup; pri: number; snow?: string; corner?: string; cornerShort?: string };

/** 좁은 작은 지도 (폰 — 이 폭 아래면 cornerShort) */
export const CORNER_NARROW_PX = 200;

/** 지금 판에 맞는 이름표 글자 (snowy = 겨울·크리스마스 판, corner = 작은 지도, narrow = 폰 작은 지도) */
export function labelText(l: MapLabel, snowy: boolean, corner = false, narrow = false): string {
  if (corner && l.corner) return narrow && l.cornerShort ? l.cornerShort : l.corner;
  return snowy && l.snow ? l.snow : l.text;
}

/** 작은 지도에도 다는 이름표 (다른 맵으로 가는 정류장 + corner 글자가 있는 곳) */
export function onCorner(l: MapLabel): boolean {
  return l.group === "bus" || !!l.corner;
}

export const LABEL_GROUP_NAME: Record<LabelGroup, string> = { bus: "다른 맵으로", shop: "상점·상인", place: "가 볼 곳" };

/** 맵마다 이름표를 붙이는 장소 (키 = 그 맵 미니맵 주요 장소 id). 없는 장소는 그림만 */
export const MAP_LABELS: Record<MapId, Readonly<Record<string, MapLabel>>> = {
  village: {
    busCamp: { text: "캠핑장행", group: "bus", pri: 0 },
    busSea: { text: "바닷가행", group: "bus", pri: 0 },
    shop: { text: "유령 잡화점", group: "shop", pri: 1 },
    board: { text: "의뢰 게시판", group: "place", pri: 1 },
    hunt: { text: "사냥터", group: "place", pri: 1 },
    housing: { text: "분양 사무소", group: "place", pri: 1 },
    tower: { text: "야근 빌딩", group: "place", pri: 2 },
    fishmonger: { text: "어부 영감", group: "shop", pri: 2 },
    collector: { text: "수집가 유령", group: "shop", pri: 2 },
    season: { text: "계절 보따리상", group: "shop", pri: 2 },
    furnStall: { text: "가구 보따리상", group: "shop", pri: 2 },
    mungnyang: { text: "분양사 보리", group: "shop", pri: 2 },
    office: { text: "총무팀 문대리", group: "shop", pri: 3 },
    zoo: { text: "동물원", group: "place", pri: 3 },
    fire: { text: "큰 모닥불", group: "place", pri: 3 },
    fish: { text: "낚시 잔교", group: "place", pri: 4 },
    dock: { text: "나루터", group: "place", pri: 4 },
    arena: { text: "눈싸움장", group: "place", pri: 2 },
    // 12/7 동상 광장이 켜져 있으면 관람차 대신 동상 광장 (layout LANDMARKS와 같은 스위치 — statuePlazaLayout)
    ...(ridesHidden() ? { statue: { text: "동상 광장", group: "place", pri: 3 } as MapLabel } : { ferris: { text: "관람차", group: "place", pri: 4 } as MapLabel }),
    haunt: { text: "귀신의집", group: "place", pri: 4 },
    wish: { text: "소원 분수", group: "place", pri: 4 },
    lighthouse: { text: "판교의 등대", group: "place", pri: 4 },
    balloon: { text: "열기구", group: "place", pri: 5 },
    bumper: { text: "범퍼카장", group: "place", pri: 5 },
    shrine: { text: "옛 묘역 입구", group: "place", pri: 5 },
  },
  // 11/26 폭포 계곡 개편 → 큰 지도 이름표 개편: 분양 NPC는 서 있는 자리에 「이름·무엇을 분양」, 집터는 구역 이름 (붕어빵 수레 자리는 넣지 않는다).
  // 작은 지도는 정류장만 — 순위는 큰 지도(폰 좁은 판)에서 자리가 모자랄 때 무엇부터 남길지
  camp: {
    bus: { text: "마을행", group: "bus", pri: 0 },
    office: { text: "관리소·매점", group: "shop", pri: 1 },
    falls: { text: "아스라 폭포", group: "place", pri: 1 },
    fishing: { text: "윤슬 낚시터", group: "place", pri: 1 },
    trader: { text: "낚시터 사장님", group: "shop", pri: 1 },
    // 12/12 하이엔드 코디 「트레일 부티크」 (산들 실장 — 부스 자리)
    boutique: { text: "아웃도어", group: "shop", pri: 2 },
    fire: { text: "캠프파이어 존", group: "place", pri: 1 },
    keeper: { text: "언젠가 씨·카라반 분양", group: "shop", pri: 2 },
    pension: { text: "소슬댁·펜션 분양", group: "shop", pri: 2 },
    rural: { text: "촌캉스·순이 할머니", group: "shop", pri: 2 },
    rafts: { text: "좌대 1~6", group: "place", pri: 2 },
    caravans: { text: "카라반 자리", group: "place", pri: 2 },
    vending: { text: "자판기", group: "shop", pri: 2 },
    tramp: { text: "트램펄린", group: "place", pri: 2 },
    slide: { text: "워터 슬라이드", snow: "눈썰매", group: "place", pri: 2 },
    pensionArea: { text: "소슬 펜션", group: "place", pri: 3 },
    rowboat: { text: "나룻배 선착장", group: "place", pri: 3 },
    footbath: { text: "계곡 족욕탕", group: "place", pri: 3 },
    rocks: { text: "폭포 낚시 바위", group: "place", pri: 3 },
    bbq: { text: "바베큐", group: "shop", pri: 4 },
    board: { text: "의뢰판", group: "place", pri: 4 },
    pool: { text: "달그늘 소", group: "place", pri: 4 },
    stream: { text: "옛길 계곡", group: "place", pri: 5 },
  },
  sea: {
    bus: { text: "마을행", group: "bus", pri: 0 },
    seaBuyer: { text: "해녀 할망", group: "shop", pri: 1 },
    aquaOcto: { text: "수족관 문어", group: "shop", pri: 2 },
    realty: { text: "포구 부동산", group: "shop", pri: 1 },
    // 음료 자판기는 매점 바로 옆이라 이름표 하나로 (따로 달면 서로 바뀌어 보여요)
    kiosk: { text: "매점·자판기", group: "shop", pri: 1 },
    snackVend: { text: "과자 자판기", group: "shop", pri: 3 },
    cottages: { text: "별장", group: "place", pri: 2 },
    pier: { text: "선착장", group: "place", pri: 2 },
    lighthouse: { text: "방파제 등대", group: "place", pri: 2 },
    bonfire: { text: "모닥불", group: "place", pri: 3 },
    rocks: { text: "갯바위", group: "place", pri: 4 },
    seaFarm: { text: "달물결 양식장", group: "place", pri: 2, corner: "양식장" },
    // 12/10 운영자 「잠수 정류장도 표현해 줘야 할 것 같은데, 사냥터니까」 — 심해 사냥터 입구 (게임 안 간판 이름 그대로, 작은 지도에도)
    diveStop: { text: "잠수 정류장", group: "place", pri: 1, corner: "잠수 정류장", cornerShort: "잠수" },
    // 12/10 운영자 「미니맵에도 마리나라고 표시해 줘야지」 → 작은 지도에도 「마리나」 (양식장도 「양식장」 — corner)
    marina: { text: "달물결 마리나", group: "place", pri: 2, corner: "마리나" },
    marinaShop: { text: "선박용품점", group: "shop", pri: 3 },
    // 12/12 하이엔드 코디 「마리나 부티크」 (디자이너 마레 — 부스 자리)
    boutique: { text: "서프숍", group: "shop", pri: 4 },
    // 12/10 바베큐 그릴 셋 (요리하는 곳 — seaMinimap SEA_LANDMARKS bbqW·bbqP·bbqK)
    bbqW: { text: "바베큐 그릴", group: "shop", pri: 4 },
    bbqP: { text: "바베큐 그릴", group: "shop", pri: 4 },
    bbqK: { text: "바베큐 그릴", group: "shop", pri: 4 },
  },
};

export type Rect = { x: number; y: number; w: number; h: number };
/** 자리를 고를 이름표: 장소 점(x, y — 화면 px) · 이름표 크기 · 장소 그림 반폭(g) · 앞 순위 */
/** hard = 그 그림은 어떤 이름표도 덮지 않는다 (다른 맵으로 가는 정류장) · on = 그림 없는 구역 이름 (그 자리 가운데에 먼저 얹어요, g = 0) */
export type LabelItem = { id: string; x: number; y: number; w: number; h: number; g: number; pri: number; hard?: boolean; on?: boolean };
/** 고른 자리 (이름표 왼쪽 위, 화면 px) */
export type PlacedLabel = { id: string; left: number; top: number };

/** 마지막 빈자리 찾기에서 장소 점과 이름표 사이 최대 거리 (화면 px) */
const NEAR_MAX = 24;

const hit = (a: Rect, b: Rect, pad: number) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/** 대충 글자 폭 (픽셀 글꼴 갈무리: 한글 1em, 나머지 0.6em) — 캔버스로 잴 수 없을 때 */
export function estimateTextWidth(text: string, size: number): number {
  let w = 0;
  for (const ch of text) w += /[ㄱ-힣]/.test(ch) ? size : ch === " " ? size * 0.5 : size * 0.6;
  return Math.ceil(w);
}

/**
 * 이름표 자리 고르기: 앞 순위부터 장소 점의 위·아래·오른쪽·왼쪽·대각선 가운데 지도 안이고 먼저 놓인 이름표·막힌 칸(obstacles)·
 * 다른 장소 그림(이름표 없는 그림 softIcons 포함)과 안 겹치는 첫 자리. 그런 자리가 없으면 이름표 없는 그림(망원경 등)부터,
 * 그래도 없으면 다른 장소 그림까지 덮는 자리 (정류장 그림은 끝까지 안 덮어요). 이름표끼리 겹치면 그 이름표는 빼요.
 */
export function placeLabels(items: readonly LabelItem[], W: number, H: number, obstacles: readonly Rect[] = [], pad = 2, softIcons: readonly Rect[] = []): PlacedLabel[] {
  const sorted = [...items].sort((a, b) => a.pri - b.pri);
  // 구역 이름표(on)는 그림이 없으니 피할 것도 없다
  const icons = [...items.filter((it) => !it.on).map((it) => ({ id: it.id, hard: !!it.hard, r: { x: it.x - it.g, y: it.y - it.g, w: it.g * 2, h: it.g * 2 } })), ...softIcons.map((r) => ({ id: "", hard: false, r }))];
  const placed: Rect[] = [...obstacles];
  const out: PlacedLabel[] = [];
  for (const it of sorted) {
    const { x, y, w, h, g } = it;
    const clampX = (l: number) => Math.max(1, Math.min(W - w - 1, l));
    // 11/25 정류장 딱지는 고리와 균형 있게: 가운데 위(밀리지 않을 때) → 지도 가장자리면 반대쪽 옆에 세로 가운데 → 가운데 아래
    const centeredFits = x - w / 2 >= 1 && x + w / 2 <= W - 1;
    const busFirst: [number, number][] = it.hard
      ? [
          ...(centeredFits && y - g - h - 1 >= 0 ? [[x - w / 2, y - g - h - 1] as [number, number]] : []),
          x < W / 2 ? ([x + g + 3, y - h / 2] as [number, number]) : ([x - g - 3 - w, y - h / 2] as [number, number]),
          ...(centeredFits ? [[x - w / 2, y + g + 1] as [number, number]] : []),
        ]
      : [];
    const cands: [number, number][] = [
      ...busFirst,
      // 11/26 구역 이름: 그 자리 가운데 → 조금 위·아래
      ...(it.on ? ([[clampX(x - w / 2), y - h / 2], [clampX(x - w / 2), y - h - 1], [clampX(x - w / 2), y + 1]] as [number, number][]) : []),
      [clampX(x - w / 2), y - g - h - 1],
      [clampX(x - w / 2), y + g + 1],
      [x + g + 2, y - h / 2],
      [x - g - 2 - w, y - h / 2],
      [x + g, y - g - h],
      [x - g - w, y - g - h],
      [x + g, y + g],
      [x - g - w, y + g],
      // 붐비는 곳: 한 칸 더 떨어진 자리 (그림을 덮느니 조금 멀리)
      [x + g + 2, y - h * 1.5 - 1],
      [x + g + 2, y + h * 0.5 + 1],
      [x - g - 2 - w, y - h * 1.5 - 1],
      [x - g - 2 - w, y + h * 0.5 + 1],
    ];
    // 피하는 그림: 2 = 모든 그림, 1 = 이름표 있는 장소 그림만 (망원경 같은 건 덮어도), 0 = 정류장만
    const avoids = (ic: (typeof icons)[number], level: number) => ic.hard || (level === 2 ? true : level === 1 ? ic.id !== "" : false);
    const fits = (r: Rect, level: number) =>
      r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H && !placed.some((p) => hit(p, r, pad)) && !icons.some((ic) => ic.id !== it.id && avoids(ic, level) && hit(ic.r, r, 0));
    let got: Rect | null = null;
    // 정류장 딱지는 균형 자리(busFirst)를 먼저 — 작은 그림을 조금 덮더라도 고리 가운데 위·옆에 붙인다
    for (const [l, t] of busFirst) {
      const r = { x: Math.round(l), y: Math.round(t), w, h };
      if (fits(r, 0)) {
        got = r;
        break;
      }
    }
    for (const level of got ? [] : [2, 1, 0]) {
      for (const [l, t] of cands) {
        const r = { x: Math.round(l), y: Math.round(t), w, h };
        if (fits(r, level)) {
          got = r;
          break;
        }
      }
      if (got) break;
    }
    // 11/26 그래도 자리가 없으면 (폰 큰 지도의 붐비는 캠핑장 놀이터·펜션 입구) 장소 점에서 가까운 빈자리를 4px 간격으로 찾는다 —
    // 이름표 있는 그림·자기 그림은 덮지 않고, 점에서 이름표 가장자리까지 NEAR_MAX px 안에서만 (멀면 어느 장소 이름인지 헷갈려요)
    if (!got) {
      let best = Infinity;
      const own = icons.find((ic) => ic.id === it.id);
      for (let dy = -NEAR_MAX - h; dy <= NEAR_MAX + h; dy += 4)
        for (let dx = -NEAR_MAX - w; dx <= NEAR_MAX + w; dx += 4) {
          const r = { x: Math.round(x - w / 2 + dx), y: Math.round(y - h / 2 + dy), w, h };
          const ex = Math.max(r.x - x, 0, x - (r.x + r.w));
          const ey = Math.max(r.y - y, 0, y - (r.y + r.h));
          const d = Math.hypot(ex, ey);
          if (d > NEAR_MAX || d >= best || (own && hit(own.r, r, 0)) || !fits(r, 1)) continue;
          best = d;
          got = r;
        }
    }
    if (!got) continue;
    placed.push(got);
    out.push({ id: it.id, left: got.x, top: got.y });
  }
  return out;
}
