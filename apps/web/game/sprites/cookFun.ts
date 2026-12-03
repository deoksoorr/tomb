import { SNOWBALL_INTERVAL_MS } from "@tomb/protocol";
import { fnOf, type ActiveBuff } from "@/lib/cooking/rules";
import { AV_H } from "./avatarCore";
import { Grid, type Color } from "./pixel";

// 12/3 요리 2차 「재미」 꾸미기 버프 (점프 높이·「뿅」은 1차 CookFxView). 순수 데이터·계산 (Phaser 없음) — 그리는 쪽과 잘림 시험이 같은 값을 본다.
//  - noShadow: 발밑 그림자 없애기 (점프 그림자 이미지는 AvatarView가 안 만들고, 시트에 구운 발밑 그림자 줄은 stripBakedShadow로 지운 변형 시트)
//  - bigSnowball: 그 사람이 던진 눈덩이를 모두의 화면에서 2배로 (SnowFight가 던진 사람의 버프를 본다 — 맞음 판정은 그대로)
//  - sitSteam: 앉아 있는 동안 머리 양옆에서 김이 모락모락 (1차 김 그림 ckSteam·ckPuff를 다시 쓴다, 한 사람에 SIT_STEAM_N장)
//  - bubbleHeart·bubbleIce·bubbleFire: 말풍선 테 색 + 네 귀퉁이·위 가운데 작은 장식 (말풍선 상자 안에서만 — 겹침 풀기·화면 밖 밀기가 그대로 맞다)

/** 화면이 그릴 줄 아는 「재미」 버프 (버프 id의 뒷부분) */
export const CK_FUN_KEYS = ["jump", "ppyong", "noShadow", "bigSnowball", "sitSteam", "bubbleHeart", "bubbleIce", "bubbleFire"] as const;
export type CkFunKey = (typeof CK_FUN_KEYS)[number];
export const isCkFunKey = (k: string | null | undefined): k is CkFunKey => !!k && (CK_FUN_KEYS as readonly string[]).includes(k);

// ── 그림자 없애기 ──

/** 발밑 그림자 픽셀 (avatarCore: 바닥 줄 x 5..14에 검정 알파 40·80 — 외곽선·꾸미기 칠은 이 값이 아니다) */
const SHADOW_PX = new Set([Grid.rgba(0x000000, 40), Grid.rgba(0x000000, 80)]);

/**
 * 시트(또는 한 프레임) 그리드에서 구운 발밑 그림자만 지운다. 지운 픽셀 수.
 * cellH = 칸 높이 (발바닥 줄 = 칸 맨 아래 줄 — 12/3 대두·금빛 테두리 변형 시트는 칸이 AV_H + ckSheetPad().top)
 */
export function stripBakedShadow(g: Grid, cellH: number = AV_H): number {
  let n = 0;
  for (let y = cellH - 1; y < g.h; y += cellH)
    for (let x = 0; x < g.w; x++) {
      const i = y * g.w + x;
      if (SHADOW_PX.has(g.px[i])) {
        g.px[i] = 0;
        n++;
      }
    }
  return n;
}

// ── 큰 눈덩이 · 눈싸움 쿨타임 ──

/** 던진 사람의 재미 버프 → 눈덩이 그림 배율 */
export const bigSnowballScale = (fun: string | null | undefined): number => (fun === "bigSnowball" ? 2 : 1);

/** 내 던지기 간격 (ms): 기능 버프 「눈싸움 던지기 쿨타임 −30%」가 걸려 있으면 그만큼 짧게 (서버 SNOWBALL_SERVER_INTERVAL_MS 이상) */
export function snowCooldownMs(buffs: readonly ActiveBuff[] | null | undefined, now: number): number {
  const cut = buffs?.length ? (fnOf(buffs, now).snowCd ?? 0) : 0;
  return Math.round(SNOWBALL_INTERVAL_MS * (1 - cut));
}

// ── 앉으면 김 ──

export const SIT_STEAM_N = 4;
/** 김 한 줄기가 피어올라 사라지는 시간 */
export const SIT_STEAM_MS = 1800;
export type SteamArt = "ckSteam" | "ckPuff";
/** 김 한 장: dx = 머리 가운데에서 가로 (px, 배율 전), dy = 머리 꼭대기에서 아래로 (그림 아래 끝 — 원점 (0.5, 1)), a = 투명도 */
export type SteamPuff = { art: SteamArt; frame: number; dx: number; dy: number; a: number };
export const newSteamPuff = (): SteamPuff => ({ art: "ckSteam", frame: 0, dx: 0, dy: 0, a: 0 });
/** 김 그림 크기 (cookFxArt CK_ART와 같다 — 시험이 맞춰 본다) */
export const STEAM_ART_SIZE: Readonly<Record<SteamArt, { w: number; h: number; frames: number }>> = { ckSteam: { w: 5, h: 9, frames: 3 }, ckPuff: { w: 7, h: 7, frames: 2 } };

/**
 * 김 i (0..SIT_STEAM_N-1)의 자리 (t = ms). 머리 양옆 어깨께에서 피어올라 머리 꼭대기 위로 조금 올라가며 사라진다 (이름표 아래에서 끝난다).
 * side = 옆모습이면 보는 쪽 (+1 오른쪽 · −1 왼쪽 · 0 앞뒤) — 옆모습은 김이 등 쪽으로 조금 비켜선다. 움직임 줄이기면 두 장만 멈춘 그림.
 * a = 0이면 숨긴다. out을 고쳐 돌려준다 (매 프레임 새 객체 없음)
 */
export function sitSteamAt(i: number, t: number, side: number, reduced: boolean, out: SteamPuff): SteamPuff {
  const s = i % 2 ? 1 : -1;
  const art: SteamArt = i < 2 ? "ckSteam" : "ckPuff";
  out.art = art;
  // 옆모습이면 등 쪽 김만 1px 더 뒤로 (얼굴 쪽 김을 얼굴로 당기지 않는다)
  const back = side !== 0 && s === -side ? 1 : 0;
  if (reduced) {
    out.frame = 0;
    out.a = i < 2 ? 0.75 : 0;
    out.dx = s * (6 + back);
    out.dy = 6;
    return out;
  }
  const ph = (t / SIT_STEAM_MS + i / SIT_STEAM_N) % 1;
  out.frame = Math.floor(t / 300 + i) % STEAM_ART_SIZE[art].frames;
  out.dx = Math.round(s * (6 + back + (i >> 1) + ph * 1.5) + Math.sin(t / 500 + i * 1.7) * 0.6);
  out.dy = Math.round(11 - ph * 9);
  out.a = Math.min(1, 1.6 * Math.sin(ph * Math.PI)) * 0.9;
  return out;
}

// ── 말풍선 테 ──

export type BubbleDeco = "heart" | "ice" | "fire";
export const bubbleDecoOf = (fun: string | null | undefined): BubbleDeco | null =>
  fun === "bubbleHeart" ? "heart" : fun === "bubbleIce" ? "ice" : fun === "bubbleFire" ? "fire" : null;

/** 장식 그림 1px = 말풍선 BUBBLE_DECO_PX px (말풍선 1px = 화면 1px — 1:1이면 폰에서 너무 작아 이모티콘처럼 키운다) */
export const BUBBLE_DECO_PX = 2;
/** 장식이 붙으면 말풍선 상자를 양옆·위로 넓히는 여백 (말풍선 px) — 귀퉁이 장식이 이 안에 들어온다 */
export const BUBBLE_DECO_PAD = 8;
/** 장식이 붙으면 글자 둘레 여백을 이만큼 더 (말풍선 px) — 귀퉁이 장식이 글자를 덮지 않게 */
export const BUBBLE_DECO_INNER = 2;
/** 말풍선 글자 여백 (SpeechBubble PAD_X·PAD_Y와 같다) + 테 1px → 장식 없는 글자 칸은 테 안쪽 (6, 4)부터 */
export const BUBBLE_TEXT_X = 6;
export const BUBBLE_TEXT_Y = 4;
/** 말풍선 꼬리 높이 (SpeechBubble TAIL) */
export const BUBBLE_TAIL = 3;
/** 위 가운데 장식은 말풍선이 이만큼 넓을 때만 (말풍선 px — 좁으면 귀퉁이 장식과 붙는다) */
const CENTER_MIN_W = 36;

type Pal = Record<string, Color>;
/** 장식 한 가지: 그림 프레임들 (문자 그림 — 팔레트에 없는 글자는 투명), ax·ay = 테 모서리(또는 위 가운데)에 맞출 그림 안 점 */
type PieceArt = { w: number; h: number; ax: number; ay: number; frames: readonly (readonly string[])[] };
export type BubbleDecoSpec = { border: Color; pal: Pal; corner: PieceArt; small: PieceArt; /** 프레임 넘김 간격 (ms, 한 장이면 무시) */ frameMs: number };

export const BUBBLE_DECOS: Readonly<Record<BubbleDeco, BubbleDecoSpec>> = {
  // 하트 테: 분홍 테 + 위 귀퉁이 하트 (빛 한 점) + 위 가운데·아래 귀퉁이 작은 하트
  heart: {
    border: 0xff8ab4,
    pal: { o: 0x5a1830, P: 0xff5a8e, L: 0xff9ab8, W: 0xffffff },
    corner: { w: 7, h: 6, ax: 3, ay: 3, frames: [[".oo.oo.", "oWLoPPo", "oLPPPPo", ".oPPPo.", "..oPo..", "...o..."]] },
    small: { w: 5, h: 5, ax: 2, ay: 2, frames: [[".o.o.", "oLoPo", "oPPPo", ".oPo.", "..o.."]] },
    frameMs: 0,
  },
  // 얼음 테: 하늘빛 테 + 위 귀퉁이 얼음 결정 (빛이 가끔 반짝) + 작은 눈꽃
  ice: {
    border: 0x9ad8ff,
    pal: { o: 0x1c3a5c, W: 0xffffff, B: 0xa8e4ff, D: 0x5ab0e8 },
    corner: {
      w: 7,
      h: 7,
      ax: 3,
      ay: 4,
      frames: [
        ["...o...", "..oWo..", ".oWBBo.", "oWBBBDo", ".oBBDo.", "..oDo..", "...o..."],
        ["...o...", "..oBo..", ".oBBWo.", "oBBWBDo", ".oBBDo.", "..oDo..", "...o..."],
      ],
    },
    small: { w: 5, h: 5, ax: 2, ay: 2, frames: [["..o..", ".oWo.", "oWBWo", ".oWo.", "..o.."]] },
    frameMs: 700,
  },
  // 불꽃 테: 주황 테 + 위 귀퉁이 불꽃 (두 장 일렁임) + 작은 불씨
  fire: {
    border: 0xffa040,
    pal: { o: 0x5a1c0a, R: 0xff6a2a, Y: 0xffcc40, W: 0xfff2b0 },
    corner: {
      w: 7,
      h: 6,
      ax: 3,
      ay: 4,
      frames: [
        ["...o...", "..oYo..", ".oYWYo.", ".oRYRo.", "oRRYRRo", "oRRRRRo"],
        ["....o..", "...oYo.", "..oYWo.", ".oRYYo.", "oRRYRRo", "oRRRRRo"],
      ],
    },
    small: {
      w: 5,
      h: 5,
      ax: 2,
      ay: 3,
      frames: [
        ["..o..", ".oYo.", "oYWYo", "oRYRo", ".oRo."],
        [".o...", ".oYo.", "oYWYo", "oRYRo", ".oRo."],
      ],
    },
    frameMs: 180,
  },
};

/** 장식 그림 → 그리드 (프레임을 가로로) */
export function bubblePieceGrid(kind: BubbleDeco, piece: "corner" | "small"): Grid {
  const spec = BUBBLE_DECOS[kind];
  const a = spec[piece];
  const g = new Grid(a.w * a.frames.length, a.h);
  a.frames.forEach((rows, f) =>
    rows.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        const c = spec.pal[ch];
        if (c !== undefined) g.set(f * a.w + x, y, c);
      }),
    ),
  );
  return g;
}

/** 장식 한 장의 자리 (말풍선 테 왼쪽 위 = (0,0), 1 = 말풍선 1px — 그림은 BUBBLE_DECO_PX배로 그린다). on = false면 숨긴다 */
export type BubblePiece = { piece: "corner" | "small"; x: number; y: number; flip: boolean; on: boolean };
export const BUBBLE_PIECES = 5;
export const newBubblePieces = (): BubblePiece[] => Array.from({ length: BUBBLE_PIECES }, () => ({ piece: "small" as const, x: 0, y: 0, flip: false, on: false }));

/**
 * 테 W×H (꼬리 뺀 말풍선 몸, 말풍선 px)에 장식 5장을 놓는다: 위 두 귀퉁이 큰 장식 · 위 가운데 작은 장식 (넓을 때만) ·
 * 아래 두 귀퉁이 작은 장식 (테 아래로는 그림 1px만 — 꼬리 끝보다 위, 그 아래 이름표와 겹치지 않는다).
 * 오른쪽은 왼쪽 그림을 뒤집는다. out을 고쳐 돌려준다
 */
export function bubblePieces(kind: BubbleDeco, w: number, h: number, out: BubblePiece[]): BubblePiece[] {
  const { corner: c, small: m } = BUBBLE_DECOS[kind];
  const S = BUBBLE_DECO_PX;
  const set = (i: number, piece: "corner" | "small", x: number, y: number, flip: boolean, on = true) => {
    const p = out[i];
    p.piece = piece;
    p.x = x;
    p.y = y;
    p.flip = flip;
    p.on = on;
  };
  set(0, "corner", -c.ax * S, -c.ay * S, false);
  set(1, "corner", w - (c.w - c.ax) * S, -c.ay * S, true);
  set(2, "small", Math.round(w / 2 - (m.w * S) / 2), -m.ay * S, false, w >= CENTER_MIN_W);
  set(3, "small", -m.ax * S, h - (m.h - 1) * S, false);
  set(4, "small", w - (m.w - m.ax) * S, h - (m.h - 1) * S, true);
  return out;
}

/** 장식 그림이 차지하는 크기 (말풍선 px) */
export const bubblePieceSize = (kind: BubbleDeco, piece: "corner" | "small"): { w: number; h: number } => ({ w: BUBBLE_DECOS[kind][piece].w * BUBBLE_DECO_PX, h: BUBBLE_DECOS[kind][piece].h * BUBBLE_DECO_PX });
/** 지금 보일 프레임 (움직임 줄이기면 첫 장) */
export function bubbleFrame(kind: BubbleDeco, piece: "corner" | "small", now: number, reduced: boolean): number {
  const spec = BUBBLE_DECOS[kind];
  const n = spec[piece].frames.length;
  if (n < 2 || reduced || !spec.frameMs) return 0;
  // 얼음 반짝임은 가끔만 (네 번에 한 번), 불꽃은 계속 일렁인다
  const k = Math.floor(now / spec.frameMs);
  return kind === "ice" ? (k % 4 === 3 ? 1 : 0) : k % n;
}
