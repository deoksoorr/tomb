import { Grid, type Color } from "./pixel";

// 12/12 오라 본체 크기 맞추기 (운영자 「원만 너무 뚱뚱해 — 컴팩트하게 줄이되 효과는 퍼져 나가게」):
//  발밑 원·고리·후광 같은 오라 본체는 가로 = 몸 폭 + 양쪽 AURA_PAD (몸 크기별), 입자·물결·빛 줄기는 본체에서 바깥으로 퍼지며 사라진다.
//  몸 폭은 몸 그림(서 있는 장)에서 앞·옆·뒤 중 가장 넓은 칸 수 (우산·상자처럼 위가 넓은 몸도 후광·햇살 구멍이 덮지 않게) — auraFit.test가 시트 그림과 맞는지 본다 (새 몸을 넣으면 여기에 한 줄)

/** 몸 id → 몸 폭 (px) */
export const AURA_BODY_W: Readonly<Record<string, number>> = {
  hood: 14,
  cat: 15,
  bun: 15,
  sheet: 16,
  tall: 14,
  round: 14,
  suit: 13,
  box: 18,
  umbrella: 20,
  catmask: 18,
  cup: 19,
  tube: 20,
  king: 20,
  reaper: 14,
  collector: 19,
  vendor: 19,
  boutique: 17,
  // 12/12 하이엔드 외형 6종 (서핑보드·지느러미·다리·스틱·꼬리·뿔까지)
  otter: 19,
  penguin: 20,
  octo: 19,
  bear: 18,
  raccoon: 20,
  deer: 18,
};
/** 모르는 몸(새 몸 · 미리보기) */
export const AURA_BODY_W_DEFAULT = 15;
/** 본체가 몸 양옆으로 나오는 여유 (운영자 기준 3~4px) */
export const AURA_PAD = 3.5;

export function auraBodyW(body: string | null | undefined): number {
  return (body && AURA_BODY_W[body]) || AURA_BODY_W_DEFAULT;
}

/** 오라 본체 가로 (px): 몸 폭 + 양쪽 여유. scale = 바베큐로 커진 배율, wide = 타는 펫까지 감쌀 때 */
export function auraCoreW(bodyW: number | undefined, scale = 1, wide = 1): number {
  return ((bodyW ?? AURA_BODY_W_DEFAULT) * scale + AURA_PAD * 2) * wide;
}

/**
 * 12/12 발밑 고리·바닥 빛 줄 (오라 그리기 입력 headY 기준). 타는 펫에 올라타면 오라 몸 자리(headY)는 탄 사람 발바닥이고
 * 고리·바닥 빛만 aura.lift만큼 아래 탈것 발(땅)에 놓는다 — 크기는 서 있을 때 그대로 (운영자 「펫에 타면 오라가 확대되고 좌우로 늘어진다」)
 */
export function auraFloorY(f: { headY: number; aura?: { lift?: number } }): number {
  return f.headY + (f.aura?.lift ?? 0);
}

/**
 * 퍼지는 물결 고리 시트 (back = 위쪽 반 → 몸 뒤, front = 아래쪽 반 → 발 앞, full = 고리 전체 → 몸 뒤에 한 장으로). 크기를 키우는 대신 장마다 반지름을 키워 구워 둔다
 * (픽셀 그림을 늘이고 줄이면 가는 선이 끊겨 보인다). 프레임 = 색 c × steps + 단계 s: 가로 반지름 rx0 → rx1, 세로는 가로의 ratio.
 * cols = 색마다 (테두리 자리 0..1 → [바탕, 밝은 마디]). 밖으로 갈수록 선이 가늘어진다 (그리는 쪽에서 alpha로 한 번 더 흐린다)
 */
export function rippleHalves(half: "back" | "front" | "full", w: number, steps: number, rx0: number, rx1: number, ratio: number, cols: readonly ((ang: number) => readonly [Color, Color])[]): Grid {
  const ry1 = rx1 * ratio;
  const hh = half === "full" ? (Math.ceil(ry1) + 1) * 2 : Math.ceil(ry1) + 1;
  const g = new Grid(w * steps * cols.length, hh);
  const cx = w / 2;
  for (let c = 0; c < cols.length; c++)
    for (let s = 0; s < steps; s++) {
      const u = steps > 1 ? s / (steps - 1) : 0;
      const rx = rx0 + (rx1 - rx0) * u;
      const ry = rx * ratio;
      const ox = (c * steps + s) * w;
      const thick = 1.6 - 0.7 * u;
      for (let y = 0; y < hh; y++)
        for (let x = 0; x < w; x++) {
          // 가상 판: 타원 가운데 줄 = back 판의 맨 아래 / front 판의 맨 위 / full 판의 가운데
          const dy = half === "back" ? y + 0.5 - hh : half === "full" ? y + 0.5 - hh / 2 : y + 0.5;
          const dx = x + 0.5 - cx;
          const d = Math.hypot(dx / rx, dy / ry);
          // 테두리까지의 거리 (px 어림)
          const e = Math.abs(d - 1) * Math.min(rx, ry * 2.2);
          if (e > thick) continue;
          const k = 1 - e / thick;
          // 테두리에 빛 마디 넷 (색은 테두리 자리마다 — 무지개·금은처럼 섞인 색도)
          const ang = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
          const [lo, hi] = cols[c](ang);
          const bead = (ang * 4 + u * 0.5) % 1 < 0.22;
          g.set(ox + x, y, bead || k > 0.7 ? hi : lo, Math.round(255 * k * (bead ? 1 : 0.8)));
        }
    }
  return g;
}
