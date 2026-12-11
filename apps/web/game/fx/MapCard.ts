import * as Phaser from "phaser";
import { parseConceptOverride, type MapConcept } from "@/lib/mapConcept";
import { uiScale } from "@/lib/uiScale";
import { bridge } from "../bridge";
import { makeCanvas, mix, type Color } from "../sprites/pixel";
import {
  MAP_CARD_PLACES,
  MAP_CARD_TEXT,
  MAP_CARD_TIMING,
  MAP_CARD_TIMING_SHORT,
  mapCardArt,
  mapCardFade,
  mapCardScale,
  type MapCardPlace,
  type MapCardTheme,
  type MapCardTiming,
} from "./mapCardArt";

// 12/10 맵 이름 카드 (장면 쪽). 화면이 걷힐 때 화면 위 가운데에 떴다 사라지는 판 — 그림은 mapCardArt(1배 도트).
// 판·글자를 한 장의 캔버스로 구워(글자 알파를 이진화해 도트처럼) 화면 고정 이미지 하나로 그려요.
// 크기: 카메라 줌을 반올림한 정수 배(PC 3배·폰 2배쯤)로 또렷하게, 화면보다 넓으면 줄여요. 줌은 화면 가운데 기준이라 화면 좌표를 줌으로 되돌려 놓아요.
// 시간: show() 때 scene.time.now를 적고, 장면이 매 프레임 update(time)을 불러요.

/** 그리기 순서 (라벨·말풍선 위, 물보라 SPRAY_WIPE_DEPTH 바로 위) */
export const MAP_CARD_DEPTH = 1_200_100;
/** 12/11 운영자 「맵 이름 띠 없애 줘, 전 맵 공통 — 부산스럽고 안 어울려」 — 꺼 두면 맵 입장·요트 바다 옮기기 카드 모두 안 떠요 */
export const MAP_CARDS_ON = false;

const TITLE_FONT = `bold ${MAP_CARD_TEXT.titleSize}px "Galmuri11", "Galmuri9", monospace`;
const SUB_FONT = `${MAP_CARD_TEXT.subSize}px "Galmuri9", "Galmuri11", monospace`;
const OUTLINE: Color = 0x14101a;
let seq = 0;

type Mask = { w: number; h: number; m: Uint8Array };

/** 글자 한 줄을 도트 마스크로 (pad px 여백 — 테두리 자리) */
function textMask(text: string, font: string, size: number, pad: number): Mask {
  const probe = makeCanvas(1, 1).ctx;
  probe.font = font;
  const tw = Math.ceil(probe.measureText(text).width);
  const w = tw + pad * 2;
  const h = size + 4 + pad * 2;
  const { ctx } = makeCanvas(w, h);
  ctx.font = font;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#fff";
  ctx.fillText(text, pad, pad);
  const d = ctx.getImageData(0, 0, w, h).data;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] >= 110 ? 1 : 0;
  return { w, h, m };
}

/** 마스크를 이미지 데이터에 찍는다. edge.ring이면 8방향 1px 테, 아니면 1px 아래 그림자를 먼저 */
function stamp(
  img: ImageData,
  mk: Mask,
  ox: number,
  oy: number,
  c: Color,
  edge?: { c: Color; ring: boolean },
): void {
  const W = img.width;
  const H = img.height;
  const put = (x: number, y: number, col: Color) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    img.data[i] = (col >> 16) & 255;
    img.data[i + 1] = (col >> 8) & 255;
    img.data[i + 2] = col & 255;
    img.data[i + 3] = 255;
  };
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < mk.w && y < mk.h && mk.m[y * mk.w + x] === 1;
  if (edge)
    for (let y = -1; y <= mk.h; y++)
      for (let x = -1; x <= mk.w; x++) {
        if (on(x, y)) continue;
        const hit = edge.ring
          ? on(x - 1, y) ||
            on(x + 1, y) ||
            on(x, y - 1) ||
            on(x, y + 1) ||
            on(x - 1, y - 1) ||
            on(x + 1, y - 1) ||
            on(x - 1, y + 1) ||
            on(x + 1, y + 1)
          : on(x, y - 1);
        if (hit) put(ox + x, oy + y, edge.c);
      }
  for (let y = 0; y < mk.h; y++)
    for (let x = 0; x < mk.w; x++) if (on(x, y)) put(ox + x, oy + y, c);
}

/** 판 + 글자를 한 캔버스로 (1배) */
export function bakeMapCard(
  title: string,
  sub: string,
  theme: MapCardTheme,
  concept: MapConcept = "default",
): HTMLCanvasElement {
  const PAD = 2;
  const tm = textMask(title, TITLE_FONT, MAP_CARD_TEXT.titleSize, PAD);
  const sm = textMask(sub, SUB_FONT, MAP_CARD_TEXT.subSize, PAD);
  const art = mapCardArt(
    Math.max(tm.w - PAD * 2 + 2, sm.w - PAD * 2),
    theme,
    concept,
  );
  const canvas = art.g.toCanvas();
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const T = art.theme;
  stamp(
    img,
    tm,
    Math.round(art.title.cx - (tm.w - PAD * 2) / 2) - PAD,
    art.title.y - PAD,
    T.title,
    { c: OUTLINE, ring: true },
  );
  if (sub)
    stamp(
      img,
      sm,
      Math.round(art.sub.cx - (sm.w - PAD * 2) / 2) - PAD,
      art.sub.y - PAD,
      T.sub,
      { c: mix(T.base[2], 0x000000, 0.35), ring: false },
    );
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * 카드 윗변 (화면 px): 위쪽 HUD 아래 — PC는 가운데 채널 칩 + 바닷가 물때 칩(~135px) 아래 150,
 * 폰은 두 줄 칩(메뉴·채널 / 이야기·물때 ~105px) 아래 128, 왼쪽 위 칩 묶음이 더 내려와 있으면(셋째 줄 — --tl-bottom) 그 아래.
 * 큰 모니터는 HUD가 커진 만큼(lib/uiScale) 내려요. 요트 카드(SeaYachtSail)와 같은 자리.
 * 폰에서 작은 지도를 펼쳐 두었으면 그 칸 아래 ([data-minimap-box] — components/overlay/Minimap)
 */
export const mapCardTop = (cam: Phaser.Cameras.Scene2D.Camera): number => {
  const phone = cam.width < 600;
  const z = uiScale();
  let top = (phone ? 128 : 150) * z;
  if (phone && typeof document !== "undefined") {
    const tl = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tl-bottom"));
    if (tl > 0) top = Math.max(top, (tl + 10) * z);
    // 2026-12-10 3차 QA: 폰에서 작은 지도를 펼쳐 두면 오른쪽 위 지도 칸이 카드를 가렸다 (먼바다 「먼바다」 카드 등 — 모든 맵) → 지도 칸 아래로
    const mb = document.querySelector("[data-minimap-box]")?.getBoundingClientRect();
    if (mb && mb.height > 0) top = Math.max(top, mb.bottom + 10 * z);
  }
  return Math.round(top);
};

export class MapCard {
  private readonly key = `mapcard~${++seq}`;
  private readonly img: Phaser.GameObjects.Image;
  private readonly reduced: boolean;
  private readonly top: (cam: Phaser.Cameras.Scene2D.Camera) => number;
  private cur: {
    at: number;
    timing: MapCardTiming;
    w: number;
    h: number;
    token: number;
    /** 윗변 (처음 그릴 때 한 번 재요 — HUD를 매 프레임 읽지 않게) */
    top?: number;
  } | null = null;
  private token = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    /** top = 화면 위에서 카드 윗변까지 화면 px — 없으면 mapCardTop (위쪽 HUD 아래) */
    opts: {
      reduced?: boolean;
      top?: (cam: Phaser.Cameras.Scene2D.Camera) => number;
    } = {},
  ) {
    this.reduced = !!opts.reduced;
    this.top = opts.top ?? mapCardTop;
    this.img = scene.add
      .image(0, 0, "__DEFAULT")
      .setScrollFactor(0)
      .setOrigin(0.5, 0)
      .setDepth(MAP_CARD_DEPTH)
      .setVisible(false);
  }

  /** 카드를 띄운다 (지금 시각부터). 떠 있던 카드는 바꿔 끼워요 */
  show(
    title: string,
    sub: string,
    theme: MapCardTheme,
    opts: { short?: boolean; concept?: MapConcept } = {},
  ): void {
    if (!MAP_CARDS_ON) return;
    const token = ++this.token;
    const bake = () => {
      const canvas = bakeMapCard(title, sub, theme, opts.concept ?? "default");
      this.img.setTexture("__DEFAULT");
      if (this.scene.textures.exists(this.key))
        this.scene.textures.remove(this.key);
      this.scene.textures.addCanvas(this.key, canvas);
      this.img.setTexture(this.key);
      return canvas;
    };
    const canvas = bake();
    this.cur = {
      at: this.scene.time.now,
      timing: opts.short ? MAP_CARD_TIMING_SHORT : MAP_CARD_TIMING,
      w: canvas.width,
      h: canvas.height,
      token,
    };
    // 글꼴이 아직이면 받은 뒤 다시 구워요 (그 카드가 아직 떠 있을 때만)
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (fonts && !(fonts.check(TITLE_FONT) && fonts.check(SUB_FONT)))
      void Promise.all([fonts.load(TITLE_FONT), fonts.load(SUB_FONT)])
        .then(() => {
          if (this.cur?.token === token && this.img.active) {
            const c = bake();
            this.cur.w = c.width;
            this.cur.h = c.height;
          }
        })
        .catch(() => undefined);
  }

  update(nowMs: number): void {
    const c = this.cur;
    if (!c) return;
    const f = mapCardFade((nowMs - c.at) / 1000, c.timing);
    if (f.done) {
      this.cur = null;
      this.img.setVisible(false);
      return;
    }
    const cam = this.scene.cameras.main;
    const z = cam.zoom || 1;
    const W = cam.width;
    const H = cam.height;
    const s = mapCardScale(z, c.w, W);
    const dy = this.reduced ? 0 : f.dy;
    // 화면 좌표(정수 px) → 카메라 고정 좌표 (줌은 화면 가운데 기준)
    const left = Math.round(W / 2 - (c.w * s) / 2);
    c.top ??= this.top(cam);
    const topY = Math.round(c.top - dy * s);
    const sx = left + (c.w * s) / 2;
    this.img
      .setScale(s / z)
      .setPosition(W / 2 + (sx - W / 2) / z, H / 2 + (topY - H / 2) / z)
      .setAlpha(f.alpha)
      .setVisible(f.alpha > 0.001);
  }

  /** 12/11 떠 있던 카드를 바로 내려요 (요트 출항·귀항을 되돌릴 때) */
  hide(): void {
    this.cur = null;
    if (this.img.scene) this.img.setVisible(false);
  }

  /** 떠 있는지 */
  get showing(): boolean {
    return this.cur !== null;
  }

  destroy(): void {
    this.cur = null;
    if (this.img.scene) this.img.destroy();
    const tex = this.scene.sys?.textures;
    if (tex?.exists(this.key)) tex.remove(this.key);
  }
}

// ── 12/10 맵에 들어설 때 (마을·바닷가·캠핑장) ──

/** 장면마다 카드 하나 (장면이 꺼지면 같이 지워요) */
const arrivalCards = new WeakMap<Phaser.Scene, MapCard>();

/** 지금 판 (마을·바닷가·캠핑장 모두 같은 값 — 주소 시험 값이 먼저) */
function conceptNow(): MapConcept {
  const search = typeof window === "undefined" ? "" : window.location.search;
  return parseConceptOverride(search) ?? bridge.last("map:concept")?.concept ?? "default";
}

/**
 * 첫 접속 카드는 안내·창(프롤로그·첫 방문 안내·이야기 대화, 새 이웃 꾸러미 등 화면을 덮는 것)이 닫힐 때까지 기다려요.
 * 12/10 QA: 창이 떠 있는 동안은 세지 않고, 창 없이 지난 시간이 이만큼 넘으면 띄우지 않아요 (ms) — 새 계정은 프롤로그·안내 뒤에 떠요
 */
const FREE_WAIT_MS = 30_000;
/** 첫 접속: 입장 화면이 내려가는 동안 기다렸다가 (ms) */
const FIRST_DELAY_MS = 600;
/** 창이 닫히고 이만큼 뒤에 (곧이어 다른 창이 뜨면 다시 기다려요, ms) */
const FREE_AFTER_MS = 400;
const uiBusy = (): boolean => !!bridge.last("intro:on")?.on || !!bridge.last("tutorial:on")?.on || !!bridge.last("ui:blockKeys")?.blocked;

/**
 * 맵에 들어섰다 → 그 맵 이름 카드 (첫 접속·버스에서 내린 순간·친구한테 가기·순간이동).
 * 같은 맵 안 이동(채널 바꾸기·집·상점·사냥터에서 돌아오기)에는 부르지 않아요.
 * first = 첫 접속(새로고침): 입장 화면이 내려간 뒤에, 창(안내·새 이웃 꾸러미 등)이 화면을 덮고 있으면 닫힌 뒤에
 */
export function showMapArrivalCard(
  scene: Phaser.Scene,
  place: MapCardPlace,
  opts: { reduced: boolean; first?: boolean },
): void {
  if (!MAP_CARDS_ON) return;
  /** 창 없이 지난 시간 (ms — 창이 떠 있던 동안은 빼고) · 마지막으로 창이 없어진 때 */
  let freeMs = 0;
  let freeAt = performance.now();
  const run = () => {
    const sys = scene.sys;
    if (!sys || !sys.isActive() || !sys.settings.visible) return;
    if (opts.first && uiBusy()) {
      freeMs += performance.now() - freeAt;
      return waitFree();
    }
    let card = arrivalCards.get(scene);
    if (!card) {
      const c = new MapCard(scene, { reduced: opts.reduced });
      const tick = () => c.update(scene.time.now);
      scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
        arrivalCards.delete(scene);
        c.destroy();
      });
      arrivalCards.set(scene, c);
      card = c;
    }
    const P = MAP_CARD_PLACES[place];
    card.show(P.title, P.sub, P.theme, { concept: conceptNow() });
  };
  const waitFree = () => {
    const offs: (() => void)[] = [];
    const stop = () => {
      for (const off of offs.splice(0)) off();
    };
    const check = () => {
      if (uiBusy()) return;
      stop();
      freeAt = performance.now();
      // 창이 닫히고 조금 뒤에 (곧이어 다른 창이 뜨면 run이 다시 기다려요). 창 없이 지난 시간만 센다
      if (freeMs < FREE_WAIT_MS) scene.time.delayedCall(FREE_AFTER_MS, run);
    };
    offs.push(bridge.on("intro:on", check), bridge.on("tutorial:on", check), bridge.on("ui:blockKeys", check));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  };
  if (opts.first) scene.time.delayedCall(FIRST_DELAY_MS, run);
  else run();
}
