import { AVATAR_BODIES } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarFrameGrid, setAvatarEdgeGuard } from "./avatar";
import { bare, edgeTouches } from "./avatarEdgeCheck";
import { CLIP } from "./highEndKit";

// 12/12 하이엔드 코디 잘림 검사 공용 (highEndClip*.test.ts — 칸 둘레 지킴(guardItemEdge)은 끄고 그림 자체가 칸 안 1px 여백에 들어와야 한다).
// 몸 23종(12/12 하이엔드 외형 6 포함) × 앞·옆·뒤(왼쪽은 옆 거울) × 시트 28열(서기·걷기·뛰기·앉기·점프·매달리기·수영·잠수·그네·손 흔들기·환호·해먹), 칸 20×28.
//  ① 붓이 칸 밖·가장자리라 버린 칠(그림이 잘렸다)이 하나라도 있으면 실패 (작은 장식 점을 조용히 뺀 것은 시안 규칙대로 센다만 한다)
//  ② 이 코디 때문에 새로 칠했거나 색이 바뀐 불투명 칸이 칸 둘레 1px에 닿으면 실패 (수영·잠수 수면선 물빛은 장면이라 뺀다)
//  ③ 바닥 줄(y 27)은 발바닥 외곽선·그림자 자리라 외곽선(몸 선 색·반투명 테)만은 괜찮다 (avatarEdgeCheck와 같다 — 손 꾸미기 스티커 외곽선이 닿는다)
//  ④ 손 꾸미기(heldGear 그림)는 다른 손 꾸미기와 같은 규칙으로 따로 본다: 그림 칸 x 1~18 · y 3~26 (heldGear.test) + 칸 둘레 지킴을 켠 실제 프레임이
//     둘레 1px에 닿지 않는다 (guardedHits — avatarEdgeHand.test와 같다. 손 흔들기·환호 때 몸째 기우는 외형에선 지킴이 안으로 당긴다)
//  ⑤ 모자를 쓰면 몸 그림 자체가 바뀌는 외형(우산·왕관)이 있다 → 게임에 있는 모자(비니)를 쓴 프레임과 같은 칸은 몸 변화로 본다

export const COLOR = "#9fb8d8";
export const BODIES = AVATAR_BODIES.map((b) => b.id);
export const VIEWS = ["down", "side", "up"] as const;
const WATER = 0xcfe8f4;
/** 기본색(#9fb8d8)의 몸 외곽선 색 */
const LINE = 0x21242c;
const thin = (v: number) => ((v & 255) === 255 && v >>> 8 === LINE) || (v & 255) === 215 || (v & 255) === 200 || v >>> 8 === 0;

export function clipFails(look: readonly string[], opt: { head?: boolean } = {}): { fails: string[]; frames: number; softFrames: number } {
  const fails: string[] = [];
  let frames = 0;
  let softFrames = 0;
  for (const body of BODIES)
    for (const view of VIEWS)
      for (let col = 0; col < AV_COLS; col++) {
        frames++;
        const b = avatarFrameGrid(body, view, col, COLOR, []);
        const hd = opt.head ? avatarFrameGrid(body, view, col, COLOR, ["hat_beanie"]) : null;
        CLIP.drops.length = 0;
        CLIP.soft = 0;
        const g = avatarFrameGrid(body, view, col, COLOR, look);
        if (CLIP.drops.length) fails.push(`${body}/${view}/${col} 버린 칠 ${CLIP.drops.length}`);
        if (CLIP.soft) softFrames++;
        let wl = -1;
        for (let y = 0; y < AV_H && wl < 0; y++)
          for (let x = 0; x < AV_W; x++)
            if (g.get(x, y) & 255 && g.get(x, y) >>> 8 === WATER) {
              wl = y;
              break;
            }
        for (let y = 0; y < AV_H; y++)
          for (let x = 0; x < AV_W; x++) {
            if (x > 0 && x < AV_W - 1 && y > 0 && y < AV_H - 1) continue;
            const v = g.get(x, y);
            if ((v & 255) < 128 || v === b.get(x, y) || v >>> 8 === WATER || (wl >= 0 && (y === wl || y === wl + 1))) continue;
            if (y === AV_H - 1 && x > 0 && x < AV_W - 1 && thin(v)) continue;
            if (hd && hd.get(x, y) === v) continue;
            fails.push(`${body}/${view}/${col} (${x},${y})`);
          }
      }
  return { fails, frames, softFrames };
}

/** 칸 둘레 지킴을 켠 실제 게임 프레임이 둘레 1px에 닿는 칸 (avatarEdgeCheck와 같은 규칙 — 손 꾸미기·손을 든 한 벌) */
export function guardedHits(look: readonly string[]): string[] {
  setAvatarEdgeGuard(true);
  try {
    const hits: string[] = [];
    for (const body of BODIES)
      for (const view of VIEWS)
        for (let col = 0; col < AV_COLS; col++) {
          const t = edgeTouches(avatarFrameGrid(body, view, col, COLOR, look), bare(body, view, col));
          if (t.length) hits.push(`${body}/${view}/${col}: ${t.slice(0, 3).join(" ")}`);
        }
    return hits;
  } finally {
    setAvatarEdgeGuard(false);
  }
}
