import type { Rect } from "../entities/bubbleSpot";

// 12/6 사냥 판 말풍선이 피할 DOM 칸 (위 체력·시간 판, 안내 띠, 버튼, 산소 칩 …): 게임 캔버스 위에 떠 있는 보이는 칸을 캔버스 좌표(게임 px)로 잰다.
// 말풍선이 떠 있을 때만 불리고(SpeechBubble.place), 잰 결과는 REFRESH_MS 동안 그대로 쓴다 (폰 발열 — 매 프레임 DOM을 읽지 않는다).

const REFRESH_MS = 400;
/** 화면 넓이의 이 비율보다 큰 칸은 바탕·덮개 틀로 보고 뺀다 (판 전체를 덮는 투명 틀·조이스틱 자리) */
const BIG = 0.4;
const MEDIA = new Set(["IMG", "SVG", "BUTTON", "INPUT", "TEXTAREA", "SELECT", "VIDEO", "PROGRESS", "METER"]);

function alphaOf(c: string): number {
  if (!c || c === "transparent") return 0;
  const m = /rgba?\(([^)]*)\)/.exec(c);
  if (!m) return 1;
  const p = m[1].split(/[\s,/]+/).filter(Boolean);
  return p.length >= 4 ? parseFloat(p[3]) : 1;
}

/** 눈에 보이게 칠해진 칸인지 (글자·그림·버튼·바탕색·바탕 그림·테두리) */
function painted(el: Element, cs: CSSStyleDeclaration): boolean {
  if (MEDIA.has(el.tagName.toUpperCase())) return true;
  if (cs.backgroundImage !== "none" || alphaOf(cs.backgroundColor) > 0.05) return true;
  if (parseFloat(cs.borderTopWidth) > 0 && alphaOf(cs.borderTopColor) > 0.05) return true;
  for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent && n.textContent.trim()) return true;
  return false;
}

type Visible = Element & { checkVisibility?: (o: Record<string, boolean>) => boolean };

/** 지금 캔버스 위에 보이는 DOM 칸 (캔버스 좌표, 게임 px) */
export function measureHudBlocks(canvas: HTMLCanvasElement, gameW: number, gameH: number): Rect[] {
  if (typeof document === "undefined") return [];
  const cr = canvas.getBoundingClientRect();
  if (cr.width < 1 || cr.height < 1) return [];
  const kx = gameW / cr.width;
  const ky = gameH / cr.height;
  const big = cr.width * cr.height * BIG;
  const out: Rect[] = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (el === canvas || el.contains(canvas)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.width * r.height > big) continue;
    if (r.right <= cr.left || r.left >= cr.right || r.bottom <= cr.top || r.top >= cr.bottom) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility !== "visible" || parseFloat(cs.opacity) < 0.05) continue;
    if (!painted(el, cs)) continue;
    const v = el as Visible;
    if (v.checkVisibility && !v.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true })) continue;
    out.push({ x0: (r.left - cr.left) * kx, y0: (r.top - cr.top) * ky, x1: (r.right - cr.left) * kx, y1: (r.bottom - cr.top) * ky });
  }
  return out;
}

/** 잰 칸을 잠깐 들고 있는 그릇 (씬 하나에 하나) */
export class HudBlocks {
  private at = -Infinity;
  private rects: Rect[] = [];
  constructor(
    private readonly canvas: () => HTMLCanvasElement | null,
    private readonly size: () => { w: number; h: number },
  ) {}

  get(now: number): readonly Rect[] {
    if (now - this.at < REFRESH_MS) return this.rects;
    this.at = now;
    const c = this.canvas();
    const { w, h } = this.size();
    this.rects = c ? measureHudBlocks(c, w, h) : [];
    return this.rects;
  }
}
