import type { StoryPage } from "./story1";
import { STORY_PAGES, storyOpened, type StoryBeat, type StoryCh, type StoryRec, type StoryTidePage } from "./story";

// 12/4 이야기 2·3·4장 장면(영상) — 운영자 확인 시안 ~/Desktop/목요일작업/이야기/영상/ch2~4_pc·phone.mp4 를 게임 안 연출로.
// 대사는 lib/story STORY_PAGES 그대로 (시안의 옛 문구 말고 지금 문구), 장면(shot)마다 대사 몇 쪽씩 묶어 시각표를 만든다.
// 시각표는 t(초)만의 함수 — 눌러서 앞으로 건너뛰어도 그림이 맞는다 (프롤로그 lib/prologue와 같은 틀).
//  - 대사는 저절로 넘어간다 (글자가 다 찍히고 TALK_HOLD 뒤). 누르면 글자 먼저 채우기 → 다음 쪽
//  - 「한 시간 뒤…」 같은 시간 흐름 자막은 저절로 넘어간다 (운영자 12/2: 영상에서는 그냥 자동 진행)
//  - 장 첫 장면(start)엔 제목 카드, 장 끝 장면엔 완료 카드(받은 것 + 다음 이야기 한마디) — 카드는 [닫기]로 닫는다
// 그림은 game/story/cineStage (지금 맵과 상관없이 늘 같은 픽셀 그림), 화면은 components/overlay/StoryCine

/** 장면 (2장 포구 · 3장 캠핑장 · 4장 야근 빌딩) */
export type CineShot =
  | "title"
  | "caption"
  | "card"
  // 2장
  | "signPan"
  | "sign"
  | "fish"
  | "flat"
  | "neck"
  // 3장
  | "office"
  | "fire"
  | "grill"
  | "sky"
  | "lunch"
  // 4장
  | "tower"
  | "hall"
  | "hall5"
  | "chair"
  | "out";

/** 장면 하나에 대사 몇 쪽 (rest = 남은 쪽 전부), lead = 대사 전에 그림만 보이는 초 */
type Span = { shot: CineShot; pages: number | "rest"; lead?: number };

export const CINE_PLAN: { readonly [C in StoryCh]: Readonly<Record<string, readonly Span[]>> } = {
  2: {
    start: [{ shot: "signPan", pages: "rest", lead: 0.8 }],
    meet: [{ shot: "sign", pages: "rest", lead: 2.0 }],
    fish: [{ shot: "fish", pages: "rest", lead: 2.6 }],
    dig: [
      { shot: "caption", pages: 1 },
      { shot: "flat", pages: "rest", lead: 0.8 },
    ],
    end: [{ shot: "neck", pages: "rest", lead: 0.8 }],
  },
  3: {
    start: [{ shot: "office", pages: "rest", lead: 2.2 }],
    cook: [{ shot: "fire", pages: "rest", lead: 1.0 }],
    bbq: [{ shot: "grill", pages: "rest", lead: 1.4 }],
    star: [{ shot: "sky", pages: "rest", lead: 1.4 }],
    lunch: [{ shot: "lunch", pages: "rest", lead: 1.0 }],
  },
  4: {
    start: [{ shot: "tower", pages: "rest", lead: 2.0 }],
    doc: [{ shot: "hall", pages: "rest", lead: 1.2 }],
    ready: [{ shot: "hall5", pages: "rest", lead: 0.8 }],
    done: [
      { shot: "chair", pages: 8, lead: 0.8 },
      { shot: "out", pages: "rest", lead: 2.6 },
    ],
  },
};

/** 장 끝 장면 (완료 카드가 붙는다) */
export const CINE_LAST: Readonly<Record<StoryCh, StoryBeat>> = { 2: "end", 3: "lunch", 4: "done" };

/** 타자기 (글자/초) · 쪽 시작 뒤 글자가 나오기까지 · 다 찍힌 뒤 머무는 초 */
export const CINE_CPS = 18;
export const TALK_LEAD = 0.2;
export const TALK_HOLD = 1.9;
/** 눌러서 하던 쪽(바지락 캐기 3번)은 영상에선 저절로 — 그만큼 더 머문다 */
export const TAP_EXTRA = 1.5;
export const TITLE_DUR = 2.8;
export const CAPTION_DUR = 2.6;
/** 장면이 바뀔 때 검게 가렸다 밝아지는 반폭 (초) */
export const CINE_FADE = 0.4;
/** 대사 없이 끝나는 장면의 마지막 어둠 (초) */
export const END_FADE = 0.6;

export type CineSeg = {
  shot: CineShot;
  t0: number;
  t1: number;
  /** 이 장면(같은 shot 묶음)이 시작한 시각 — 그림은 t - s0 로 그린다 */
  s0: number;
  /** 같은 장면 안에서 몇 번째 대사 (대사 없는 앞부분은 -1) */
  si: number;
  page?: StoryPage;
  /** 대사 쪽 번호 (1부터, 화면 n/전체) */
  pn?: number;
  caption?: string;
};

export type CineCard = { ch: StoryCh; outro: StoryPage[] };

export type CinePlan = {
  ch: StoryCh;
  segs: CineSeg[];
  /** 완료 카드 (장 끝 장면이 들어 있을 때) */
  card: CineCard | null;
  /** 카드가 뜨는 때 = 대사가 끝나는 때 */
  end: number;
  talkTotal: number;
};

const chars = (lines: readonly string[]) => lines.reduce((n, l) => n + [...l].length, 0);

/** 쪽 길이 (초) */
export function talkDur(p: StoryPage): number {
  return TALK_LEAD + chars(p.lines) / CINE_CPS + TALK_HOLD + ((p.tap ?? 0) > 0 ? TAP_EXTRA : 0);
}

/** 그 장면에서 보일 쪽 (다시 읽기 live=null 이면 전부, 처음 볼 때는 이미 시작한 장의 예고는 뺀다 — lib/story storyPages와 같은 규칙) */
function beatPages(ch: StoryCh, beat: StoryBeat, live: { rec: StoryRec } | null): StoryTidePage[] {
  const all = ((STORY_PAGES[ch] as Record<string, readonly StoryTidePage[]>)[beat] ?? []) as StoryTidePage[];
  return all.filter((p) => !live || !p.teaser || !storyOpened(live.rec, p.teaser));
}

/**
 * 시각표 만들기: beats = 이번에 보여 줄 장면들 (처음 볼 때 하나, 도감 다시 읽기는 여럿 — 이야기 순서대로)
 * start가 있으면 제목 카드부터, 장 끝 장면이 있으면 완료 카드로 끝난다
 */
export function buildCine(ch: StoryCh, beats: readonly StoryBeat[], live: { rec: StoryRec } | null): CinePlan {
  const segs: CineSeg[] = [];
  let t = 0;
  let pn = 0;
  const outro: StoryPage[] = [];
  const hasCard = beats.includes(CINE_LAST[ch]);
  if (beats[0] === "start") {
    segs.push({ shot: "title", t0: 0, t1: TITLE_DUR, s0: 0, si: -1 });
    t = TITLE_DUR;
  }
  const talkPages: { beat: StoryBeat; pages: StoryTidePage[] }[] = beats.map((b) => {
    const ps = beatPages(ch, b, live);
    const keep = hasCard ? ps.filter((p) => !p.teaser && !p.outro) : ps.filter((p) => !p.outro);
    if (hasCard) outro.push(...ps.filter((p) => p.teaser || p.outro));
    return { beat: b, pages: keep };
  });
  const talkTotal = talkPages.reduce((n, x) => n + x.pages.filter((p) => !p.caption).length, 0);
  for (const { beat, pages } of talkPages) {
    const spans = CINE_PLAN[ch][beat] ?? [{ shot: "caption", pages: "rest" } as Span];
    let i = 0;
    for (const sp of spans) {
      const n = sp.pages === "rest" ? pages.length - i : Math.min(sp.pages, pages.length - i);
      if (n <= 0 && sp.pages !== "rest") continue;
      const s0 = t;
      // 장면이 바뀌면 어둠 반폭만큼 먼저 (그림은 어두울 때 바뀐다)
      if (sp.lead) {
        segs.push({ shot: sp.shot, t0: t, t1: t + sp.lead, s0, si: -1 });
        t += sp.lead;
      }
      for (let k = 0; k < n; k++) {
        const p = pages[i + k];
        if (p.caption) {
          segs.push({ shot: "caption", t0: t, t1: t + CAPTION_DUR, s0: t, si: k, caption: p.caption });
          t += CAPTION_DUR;
          continue;
        }
        pn += 1;
        const d = talkDur(p);
        segs.push({ shot: sp.shot, t0: t, t1: t + d, s0, si: k, page: p, pn });
        t += d;
      }
      i += n;
    }
  }
  if (!hasCard && segs.length) {
    // 카드 없이 끝나는 장면: 마지막 그림을 잠깐 두고 어둡게
    const last = segs[segs.length - 1];
    segs.push({ shot: last.shot, t0: t, t1: t + END_FADE, s0: last.s0, si: -1 });
    t += END_FADE;
  }
  const end = t;
  if (hasCard) segs.push({ shot: "card", t0: t, t1: Number.POSITIVE_INFINITY, s0: t, si: -1 });
  return { ch, segs, card: hasCard ? { ch, outro } : null, end, talkTotal };
}

/** 지금 장면 조각 */
export function segAt(plan: CinePlan, t: number): CineSeg {
  for (const s of plan.segs) if (t >= s.t0 && t < s.t1) return s;
  return plan.segs[plan.segs.length - 1];
}

/** 그 쪽 글자가 다 찍히는 때 */
export function typedAt(s: CineSeg): number {
  return s.page ? s.t0 + TALK_LEAD + chars(s.page.lines) / CINE_CPS : s.t0;
}

/** 지금 찍힌 글자 수 */
export function typedN(s: CineSeg, t: number): number {
  return s.page ? Math.max(0, Math.floor((t - s.t0 - TALK_LEAD) * CINE_CPS)) : 0;
}

/**
 * 누르기: 글자가 찍히는 중이면 다 찍힌 때로, 아니면 다음 조각으로. 카드(끝)에서 누르면 null = 닫기.
 * 카드 없는 장면의 끝을 넘기면 end (화면이 닫는다)
 */
export function cineTap(plan: CinePlan, t: number): number | null {
  if (t >= plan.end) return plan.card ? null : plan.end;
  const s = segAt(plan, t);
  if (s.page) {
    const done = typedAt(s);
    if (t < done - 0.02) return done;
  }
  const next = plan.segs.find((x) => x.t0 > t + 0.001);
  return next ? next.t0 : plan.end;
}

/** [건너뛰기]: 카드가 있으면 카드로, 없으면 끝으로 */
export const cineSkip = (plan: CinePlan): number => plan.end;

/** 장면이 바뀌는 때 둘레의 어둠 (0~1): 다른 그림으로 넘어가는 경계마다 CINE_FADE 반폭, 맨 처음은 밝아지기 */
export function cineBlack(plan: CinePlan, t: number): number {
  let a = t < CINE_FADE * 2 ? 1 - t / (CINE_FADE * 2) : 0;
  for (let i = 1; i < plan.segs.length; i++) {
    const p = plan.segs[i - 1],
      s = plan.segs[i];
    if (p.s0 === s.s0 && p.shot === s.shot) continue;
    if (s.shot === "card" || p.shot === "title") continue;
    if (s.shot === "caption") {
      // 자막(검은 화면)으로: 앞에서 어두워진다
      if (t >= s.t0 - CINE_FADE && t < s.t0) a = Math.max(a, 1 - (s.t0 - t) / CINE_FADE);
      continue;
    }
    if (p.shot === "caption") {
      // 자막 뒤: 천천히 밝아진다 (그새 물이 빠져 있다)
      if (t >= s.t0 && t < s.t0 + CINE_FADE * 2) a = Math.max(a, 1 - (t - s.t0) / (CINE_FADE * 2));
      continue;
    }
    const d = Math.abs(t - s.t0);
    if (d < CINE_FADE) a = Math.max(a, 1 - d / CINE_FADE);
  }
  if (segAt(plan, t).shot === "caption") a = 1;
  // 카드 없는 끝: 어둡게
  if (!plan.card && t > plan.end - END_FADE) a = Math.max(a, Math.min(1, (t - (plan.end - END_FADE)) / END_FADE));
  return a;
}

/** 지금 그려야 하는 그림 장면 (제목·자막·카드 뒤에 깔리는 것 — 제목은 첫 그림, 카드는 마지막 그림) */
export function stageShot(plan: CinePlan, t: number): { shot: CineShot; s0: number; si: number; seg: CineSeg } | null {
  const s = segAt(plan, t);
  const pick = (x: CineSeg) => ({ shot: x.shot, s0: x.s0, si: x.si, seg: x });
  if (s.shot === "title") {
    const first = plan.segs.find((x) => x.shot !== "title" && x.shot !== "caption" && x.shot !== "card");
    return first ? { shot: first.shot, s0: first.s0, si: -1, seg: s } : null;
  }
  if (s.shot === "card") {
    const last = [...plan.segs].reverse().find((x) => x.shot !== "card" && x.shot !== "caption" && x.shot !== "title");
    return last ? { shot: last.shot, s0: last.s0, si: last.si, seg: s } : null;
  }
  if (s.shot === "caption") return null;
  return pick(s);
}
