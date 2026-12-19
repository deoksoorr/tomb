import * as Phaser from "phaser";
import { NAME_THEMES } from "@tomb/protocol";
import { fillEdgeColors, flameColor, LEAF_COUNT, leafAt, mixColor, nameColorSpec, namePlateSpec, NY_DUST_COUNT, nyDustAt, waveFlow, type NameColorSpec, type NamePlateSpec } from "@/lib/nameStyle";
import { addCanvasTexture, TEX } from "../assets/manifest";
import { BakedShape, type BakeBounds } from "../sprites/bakedShape";
import { NAME_BELL_H, NAME_BELL_HOOK, NAME_BELL_TILTS, NAME_BELL_W, NAME_LEAF_H, NAME_LEAF_W, nameBellGrid, nameLeafGrid } from "../sprites/nameStyleIcons";
import { LABEL_ME, LABEL_OTHER } from "../config";
import { powerSaveOn } from "@/lib/deviceSettings";
import { reducedMotion } from "@/lib/motion";
import { bakeNameTheme, NAME_THEME_ART, NAME_THEME_FONT_PX, NAME_THEME_PLATE_H, NAME_THEME_TOP, nameThemeExtents, nameThemeFrameAt, nameThemeNight, nameThemeTopLift } from "../sprites/nameThemeArt";

// 닉네임 꾸미기 (머리 위 이름표): 이름 글자 색(단색·그라데이션·움직이는 이름)과 이름표 바탕판.
// 이름표는 비트맵 글꼴(GlyphAtlas — 흰 글자 + 어두운 외곽선)이라 색은 tint로 입힌다:
//  - 단색: 이름표 전체 tint
//  - 그라데이션·무지개·불꽃: 글자마다 네 귀퉁이 tint (setCharacterTint — 글자 i의 왼쪽 = 경계 색 i, 오른쪽 = 경계 색 i+1 → 이름 전체가 한 띠)
//    Phaser는 글자 색 객체를 한 번 만든 뒤 고쳐 쓰므로, 움직이는 이름도 매 프레임 새 객체를 만들지 않는다 (경계 색 배열도 고쳐 쓴다)
//  - 빛 테두리·불꽃: 이름표 뒤 빛 무리 한 장 (가산 섞기), 별가루: 반짝이 3개를 돌려 쓴다
//  - 바탕판: 11/16 텍스처로 한 번 굽는다 (BakedShape — 이름표 글자 크기(화면 px)·종류가 같으면 아바타끼리 나눠 쓰고, 줌이 바뀌어도 다시 굽지 않는다.
//    Graphics로 두면 둥근 판·꼬리를 매 프레임 다시 삼각분할해 사람이 많은 채널에서 무거웠다)
// 성능: 움직이는 색은 ANIM_STEP_MS마다만 다시 칠하고, sync는 보이는 아바타만 부른다(화면 밖이면 멈춘다).
// 움직임 줄이기 설정이면 멈춘 그림(그라데이션·고정 빛·고정 반짝이).
// 11/15 수집 의뢰: 나뭇잎 이름 글자 = 그라데이션 + 작은 잎 3장을 돌려 쓰며 떨어뜨린다(이미지 위치만),
//  물결 이름표 = 바탕판은 그대로 두고 윤슬·물마루만 얇은 Graphics 한 장에 ANIM_STEP_MS마다 다시 그린다 (텍스처를 새로 만들지 않는다).
// 이름표와 장식은 모두 밤 어둠 층 위(DEPTH.labels)라 밤에도 색이 그대로 보인다.
// 내 이름표: 산 색이 있으면 그 색을 쓰고, 내 것이라는 표시는 이름표 아래 작은 촛불빛 삼각형으로 한다 (색이 없으면 예전처럼 촛불빛 글자).

/** 움직이는 이름 색을 다시 칠하는 간격 (ms) */
const ANIM_STEP_MS = 80;
/** 흐르는 무지개 한 바퀴 (ms) */
const RAINBOW_MS = 3200;
/** 별가루 반짝이 수와 한 번 반짝이는 길이 */
const SPARKS = 3;
const SPARK_MS = 1300;

/** 바탕판 여백 (화면 px): 옆·위·아래 */
const PAD_X = 3;
const PAD_Y = 1;
/** 물결 이름표는 양옆을 조금 더 넓게 (글자 옆으로 흐르는 물결이 보이게) */
const WAVE_PAD = 2;
/** 새해 복 이름표: 양옆 복 매듭 자리만큼 판 밖 여백 */
const NY_PAD = 1;
/** 11/20 새해 계획표 이름표: 왼쪽 체크 칸 셋 + 빨간 여백선 자리만큼 판을 왼쪽으로 넓힌다 (화면 px) */
const PLANNER_PAD = 9;
/** 11/20 서리 앉은 이름: 글자 윗머리를 서리 하양 쪽으로 섞는 정도 (위 두 귀퉁이 tint) */
const FROST_TOP = 0.78;
/** 11/19 이름표 옆 금종(세트 덤) 자리 (금종 폭 + 간격, 화면 px) */
const BELL_PAD = NAME_BELL_W + 1;
/** 금종이 딸랑 흔들리는 주기·길이 (ms) */
const BELL_RING_EVERY = 3600;
const BELL_RING_MS = 1000;

export class NameStyleView {
  private colorId: string | null = null;
  private plateId: string | null = null;
  /** 11/19 「산타 견습 요정」 한 벌 덤 금종 (이름표 옆에 매달린 그림 + 도는 반짝 한 점 + 밤 빛) */
  private bell = false;
  private bellImg: Phaser.GameObjects.Image | null = null;
  private bellSpark: Phaser.GameObjects.Image | null = null;
  private bellGlow: Phaser.GameObjects.Image | null = null;
  private color: NameColorSpec | null = null;
  private plateSpec: NamePlateSpec | null = null;
  private plate: BakedShape | null = null;
  /** 구운 바탕판의 글자 칸 크기 (화면 px, 바뀔 때만 다시 고른다. -1 = 다시) */
  private plateW = -1;
  private plateH = -1;
  private plateKey = "";
  private halo: Phaser.GameObjects.Image | null = null;
  private sparks: Phaser.GameObjects.Image[] = [];
  /** 나뭇잎 이름 글자의 떨어지는 잎 */
  private leaves: Phaser.GameObjects.Image[] = [];
  /** 물결 이름표의 흐르는 윤슬 (바탕판 위·글자 아래) */
  private ripple: Phaser.GameObjects.Graphics | null = null;
  private rippleStep = -1;
  /** 새해 복 이름표의 떠오르는 금가루 (위치만 바꾼다) */
  private dust: Phaser.GameObjects.Image[] = [];
  private marker: Phaser.GameObjects.Graphics | null = null;
  private markerSc = 0;
  /** 글자 경계 색 (고쳐 쓴다) */
  private readonly edges: number[] = [];
  /** 마지막으로 칠한 움직임 단계 (-1 = 다시 칠해야 함) */
  private step = -1;
  /** 12/17 이름표 테마 (이름 글자 칸): 판·장식·글자를 통째로 구운 그림 한 장 (비트맵 이름 글자는 숨긴다) */
  private themeImg: Phaser.GameObjects.Image | null = null;
  private themeKey = "";
  private themeFrames = 1;
  /** 구운 판 폭 (화면 px, 장식 빼고) */
  private themePlateW = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly label: Phaser.GameObjects.BitmapText,
    private readonly isMe: boolean,
    private readonly reduced: boolean,
  ) {}

  /** 착용한 닉네임 꾸미기 (모르는 id는 없는 것으로). 바뀐 것만 다시 만든다. bell = 11/19 이름표 옆 금종 (세트 덤) */
  set(colorId: string | null, plateId: string | null, bell = false): void {
    const color = nameColorSpec(colorId);
    const base = namePlateSpec(plateId);
    const ring = !!base && bell;
    const plate = base && ring ? { ...base, bell: true } : base;
    const cid = color ? colorId : null;
    const pid = plate ? plateId : null;
    if (cid === this.colorId && pid === this.plateId && ring === this.bell) return;
    if (ring !== this.bell) {
      this.bell = ring;
      this.plateId = null;
      if (ring) {
        addCanvasTexture(this.scene, BELL_TEX, { canvas: nameBellGrid().toCanvas(), frameW: NAME_BELL_W, frameH: NAME_BELL_H });
        const d = this.label.depth;
        this.bellGlow = this.scene.add.image(0, 0, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffcf5a).setDepth(d - 0.015).setVisible(false);
        this.bellImg = this.scene.add.image(0, 0, BELL_TEX, 2).setOrigin(0, 0).setDepth(d + 0.005).setVisible(false);
        this.bellSpark = this.scene.add.image(0, 0, TEX.spark).setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff2b0).setDepth(d + 0.01).setVisible(false);
      } else this.dropBell();
    }
    if (cid !== this.colorId) {
      this.colorId = cid;
      this.color = color;
      this.rebuildColorFx();
      this.paint(0);
    }
    if (pid !== this.plateId) {
      this.plateId = pid;
      this.plateSpec = plate;
      this.plateKey = "";
      this.plateW = -1;
      if (plate && !this.plate) this.plate = new BakedShape(this.scene, this.label.depth - 0.01);
      if (!plate) {
        this.plate?.destroy();
        this.plate = null;
      }
      const wantRipple = plate?.kind === "wave";
      if (wantRipple && !this.ripple) this.ripple = this.scene.add.graphics().setDepth(this.label.depth - 0.005).setVisible(false);
      if (!wantRipple && this.ripple) {
        this.ripple.destroy();
        this.ripple = null;
      }
      this.rippleStep = -1;
      const wantDust = plate?.kind === "newyear";
      if (wantDust && !this.dust.length)
        for (let i = 0; i < NY_DUST_COUNT; i++)
          this.dust.push(this.scene.add.image(0, 0, TEX.spark).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd25a).setDepth(this.label.depth + 0.01).setVisible(false));
      if (!wantDust && this.dust.length) {
        for (const s of this.dust) s.destroy();
        this.dust = [];
      }
    }
  }

  /** 꾸미기가 하나도 없는지 (AvatarView가 이 객체를 버린다) */
  get empty(): boolean {
    return this.colorId === null && this.plateId === null;
  }

  /** 이름 글자가 바뀌었다 (글자 수가 달라지면 경계 색도 다시) */
  textChanged(): void {
    this.step = -1;
    this.paint(0);
  }

  /** 12/17 이름표 테마를 끼웠는지 (AvatarView가 비트맵 이름 글자를 투명하게 둔다) */
  get hidesLabel(): boolean {
    return this.color?.kind === "theme";
  }

  /** 바탕판이 보이는지 */
  private get plateOn(): boolean {
    return this.plateSpec !== null;
  }

  /** 이름표 옆에 붙는 표시(친구 하트·도감 별)가 바탕판 밖으로 비켜설 거리 (월드 단위) */
  sidePad(sc: number): number {
    const tc = this.color;
    if (tc?.kind === "theme") {
      const ex = nameThemeExtents(NAME_THEME_ART[tc.theme]);
      return Math.max(0, (this.themePlateW / 2 + ex.side) * sc - this.label.width / 2);
    }
    if (!this.plateOn) return 0;
    return (PAD_X + 1 + (this.plateSpec?.kind === "ribbon" ? 4 : this.plateSpec?.kind === "wave" ? WAVE_PAD : this.plateSpec?.kind === "newyear" ? NY_PAD + 7 : this.plateSpec?.kind === "holly" ? 4 : this.plateSpec?.kind === "planner" ? PLANNER_PAD : 0) + (this.bell ? BELL_PAD : 0)) * sc;
  }

  /** 이름표 위에 얹는 것(1위 배지·말풍선)을 올릴 높이 (월드 단위) */
  topLift(sc: number): number {
    const tc = this.color;
    if (tc?.kind === "theme") {
      return nameThemeTopLift(NAME_THEME_ART[tc.theme], this.label.height, sc);
    }
    return this.plateOn ? (PAD_Y + 1 + (this.plateSpec?.kind === "cloud" || this.plateSpec?.kind === "tomb" || this.plateSpec?.kind === "wave" || this.plateSpec?.kind === "newyear" ? 1 : this.plateSpec?.kind === "card" || this.plateSpec?.kind === "holly" ? 2 : this.plateSpec?.kind === "wrap" ? (this.bell ? 4 : 3) : this.plateSpec?.kind === "planner" ? 2 : 0)) * sc : 0;
  }

  /** 빛 무리·반짝이·내 표시를 꾸미기에 맞춰 만들거나 치운다 */
  private rebuildColorFx(): void {
    const c = this.color;
    const fx = c?.kind === "fx" ? c.fx : null;
    const wantHalo = fx === "glow" || fx === "flame" || fx === "frost";
    if (wantHalo && !this.halo) this.halo = this.scene.add.image(0, 0, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(this.label.depth - 0.02).setVisible(false);
    if (!wantHalo && this.halo) {
      this.halo.destroy();
      this.halo = null;
    }
    if (fx === "stars" && !this.sparks.length)
      for (let i = 0; i < SPARKS; i++)
        this.sparks.push(this.scene.add.image(0, 0, TEX.spark).setBlendMode(Phaser.BlendModes.ADD).setDepth(this.label.depth + 0.01).setVisible(false));
    if (fx !== "stars" && this.sparks.length) {
      for (const s of this.sparks) s.destroy();
      this.sparks = [];
    }
    if (fx === "leaves" && !this.leaves.length) {
      addCanvasTexture(this.scene, LEAF_TEX, { canvas: nameLeafGrid().toCanvas(), frameW: NAME_LEAF_W, frameH: NAME_LEAF_H });
      for (let i = 0; i < LEAF_COUNT; i++) this.leaves.push(this.scene.add.image(0, 0, LEAF_TEX, i % 2).setDepth(this.label.depth + 0.01).setVisible(false));
    }
    if (fx !== "leaves" && this.leaves.length) {
      for (const s of this.leaves) s.destroy();
      this.leaves = [];
    }
    const wantMarker = this.isMe && c !== null;
    if (wantMarker && !this.marker) {
      this.marker = this.scene.add.graphics().setDepth(this.label.depth + 0.01).setVisible(false);
      this.markerSc = 0;
    }
    if (!wantMarker && this.marker) {
      this.marker.destroy();
      this.marker = null;
    }
    this.step = -1;
  }

  /** 글자 색을 칠한다 (now = 움직이는 이름의 시각) */
  private paint(now: number): void {
    const l = this.label;
    const c = this.color;
    const n = l.text.length;
    // 글자마다 색 지우기 (단색·꾸미기 없음은 이름표 전체 tint만)
    // 빛 테두리 글자: 한 색이면 이름표 전체 tint, 11/20 여러 색(블루라이트 이름)이면 아래 그라데이션처럼 글자마다
    if (!c || c.kind === "solid" || (c.kind === "fx" && c.fx === "glow" && c.stops.length < 2)) {
      if (n) l.setCharacterTint(0, -1);
      l.setTint(!c ? (this.isMe ? LABEL_ME : LABEL_OTHER) : c.kind === "solid" ? c.color : c.stops[0]);
      return;
    }
    if (!n) return;
    if (c.kind === "fx" && c.fx === "flame") {
      const t = this.reduced ? 0 : now;
      for (let i = 0; i < n; i++) {
        const top = flameColor(i, t, true);
        const bottom = flameColor(i, t, false);
        l.setCharacterTint(i, 1, false, top, top, bottom, bottom);
      }
      return;
    }
    const e =
      c.kind === "fx" && c.fx === "rainbow"
        ? // 흐르는 띠는 꾸미기 색 그대로 (상점 무지개 = 파스텔 무지개, 12/3 요리 물결 이름 = 바다 빛깔)
          fillEdgeColors(this.edges, c.stops, n, this.reduced ? 0 : now / RAINBOW_MS, 0.6)
        : fillEdgeColors(this.edges, c.stops, n);
    // 11/20 서리 앉은 이름: 글자 윗머리(위 두 귀퉁이)는 하얀 서리 쪽으로, 아래는 얼음빛 그라데이션 그대로
    if (c.kind === "fx" && c.fx === "frost") {
      for (let i = 0; i < n; i++) l.setCharacterTint(i, 1, false, mixColor(e[i], 0xffffff, FROST_TOP), mixColor(e[i + 1], 0xffffff, FROST_TOP), e[i], e[i + 1]);
      return;
    }
    for (let i = 0; i < n; i++) l.setCharacterTint(i, 1, false, e[i], e[i + 1], e[i], e[i + 1]);
  }

  /** 이름표에 맞춘다 (보이는 아바타만 매 프레임). sc = 이름표 배율, alpha = 실내 들어가며 흐려지는 정도 */
  sync(now: number, sc: number, vis: boolean, alpha: number): void {
    const l = this.label;
    const c = this.color;
    const on = vis && l.visible && l.text !== "";
    // 움직이는 색: 정해진 간격마다만 다시 칠한다
    const moving = !this.reduced && c?.kind === "fx" && (c.fx === "rainbow" || c.fx === "flame");
    if (moving && on) {
      const step = Math.floor(now / ANIM_STEP_MS);
      if (step !== this.step) {
        this.step = step;
        this.paint(now);
      }
    } else if (this.step === -1) {
      this.step = 0;
      this.paint(0);
    }

    const w = l.width;
    const h = l.height;
    const cx = l.x;
    const bottom = l.y;

    this.syncTheme(now, sc, on, alpha, cx, bottom - h / 2);

    if (this.plate) {
      const show = on && this.plateOn;
      if (show) {
        // 화면 px 단위로 굽는다 (글자 칸 크기가 같으면 줌과 상관없이 같은 텍스처)
        const wp = Math.round(w / sc);
        const hp = Math.round(h / sc);
        if (wp !== this.plateW || hp !== this.plateH) {
          this.plateW = wp;
          this.plateH = hp;
          const spec = this.plateSpec!;
          this.plate.show(`np|${this.plateId}|${wp}|${hp}`, plateBounds(spec, wp, hp), (g) => drawPlate(g, spec, wp, hp, 1));
        }
        this.plate.place(cx, bottom, sc, alpha);
      }
      this.plate.setVisible(show);
    }

    if (this.bellImg) this.syncBell(now, sc, on && this.plateOn, alpha, cx + w / 2, bottom - h);

    if (this.ripple) {
      const show = on && this.plateOn;
      if (show) {
        // 움직임 줄이기면 한 번만 (멈춘 물결)
        const step = this.reduced ? 0 : Math.floor(now / ANIM_STEP_MS);
        // 바탕판(구운 텍스처)과 같은 화면 px 단위로 그리고 배율만 sc (줌이 바뀌어도 판과 어긋나지 않게)
        const wp = Math.round(w / sc);
        const hp = Math.round(h / sc);
        const key = `${wp}|${hp}`;
        if (step !== this.rippleStep || key !== this.plateKey) {
          this.rippleStep = step;
          this.plateKey = key;
          drawWaveRipple(this.ripple.clear(), this.plateSpec!, wp, hp, 1, this.reduced ? 0.3 : waveFlow(step * ANIM_STEP_MS));
        }
        if (this.ripple.scaleX !== sc) this.ripple.setScale(sc);
        this.ripple.setPosition(cx, bottom).setAlpha(alpha);
      }
      this.ripple.setVisible(show);
    }

    // 새해 복 이름표 금가루: 판 둘레에서 둥실 떠올라 사라진다 (움직임 줄이기면 양 끝 위에 하나씩 멈춰 있다)
    for (let i = 0; i < this.dust.length; i++) {
      const s = this.dust[i];
      if (!on || !this.plateOn) {
        if (s.visible) s.setVisible(false);
        continue;
      }
      const p = this.reduced ? { x: i % 2 ? 0.5 : -0.5, y: 0.9, a: i < 2 ? 0.8 : 0 } : nyDustAt(i, now);
      s.setPosition(Math.round(cx + p.x * (w + 8 * sc)), Math.round(bottom - p.y * (h + 2 * sc)))
        .setScale(sc * (0.5 + 0.5 * p.a))
        .setAlpha(alpha * p.a)
        .setVisible(p.a > 0.02);
    }

    for (let i = 0; i < this.leaves.length; i++) {
      const s = this.leaves[i];
      if (!on) {
        if (s.visible) s.setVisible(false);
        continue;
      }
      // 잎마다 이름표 위쪽에서 팔랑팔랑 떨어진다 (움직임 줄이기면 양 끝에 하나씩 멈춰 있다)
      const p = this.reduced ? { x: i === 0 ? -0.5 : 0.5, y: i === 0 ? 0.1 : 0.9, rot: i ? 0.4 : -0.3, flip: 1, a: i < 2 ? 0.9 : 0 } : leafAt(i, now);
      s.setPosition(Math.round(cx + p.x * (w + 6 * sc)), Math.round(bottom - h * 1.15 + p.y * h))
        .setRotation(p.rot)
        .setScale(sc * (0.35 + 0.65 * Math.abs(p.flip)) * (p.flip < 0 ? -1 : 1), sc)
        .setAlpha(alpha * p.a)
        .setVisible(p.a > 0.02);
    }

    if (this.halo && c?.kind === "fx") {
      // 서리 앉은 이름은 옅은 빛 무리가 천천히 (시안: 옅은 푸른 번짐)
      const breathe = this.reduced ? 0.5 : c.fx === "flame" ? 0.5 + 0.5 * Math.sin(now / 130) * Math.sin(now / 370) : c.fx === "frost" ? 0.3 + 0.2 * Math.sin(now / 1400) : 0.5 + 0.5 * Math.sin(now / 900);
      this.halo
        .setTint(c.halo ?? 0xffffff)
        .setPosition(cx, bottom - h / 2)
        .setDisplaySize(w + 14 * sc, h + 10 * sc)
        .setAlpha(alpha * (c.fx === "flame" ? 0.22 + 0.16 * breathe : 0.2 + 0.25 * breathe))
        .setVisible(on);
    }

    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!on) {
        if (s.visible) s.setVisible(false);
        continue;
      }
      // 반짝이마다 차례로 이름표 둘레 아무 데서나 반짝 (움직임 줄이기면 세 귀퉁이에 고정)
      let px: number;
      let py: number;
      let a: number;
      if (this.reduced) {
        px = i === 0 ? -0.5 : i === 1 ? 0.5 : 0.15;
        py = i === 2 ? 1 : 0;
        a = 0.8;
      } else {
        const t = now + (i * SPARK_MS) / SPARKS;
        const k = Math.floor(t / SPARK_MS);
        const u = (t % SPARK_MS) / SPARK_MS;
        px = hash01(k, i) - 0.5;
        py = hash01(k, i + 7);
        a = Math.sin(Math.PI * u);
      }
      s.setPosition(Math.round(cx + px * (w + 4 * sc)), Math.round(bottom - h * 0.15 - py * h * 0.9))
        .setScale(sc * (this.reduced ? 1 : 0.7 + 0.5 * a))
        .setAlpha(alpha * a)
        .setVisible(true);
    }

    if (this.marker) {
      if (on && sc !== this.markerSc) {
        this.markerSc = sc;
        // 아래를 가리키는 작은 삼각형 (어두운 테두리 + 촛불빛)
        this.marker
          .clear()
          .fillStyle(0x0a0b10, 0.9)
          .fillTriangle(-3 * sc, 0, 3 * sc, 0, 0, 3 * sc)
          .fillStyle(LABEL_ME, 1)
          .fillTriangle(-2 * sc, 0, 2 * sc, 0, 0, 2 * sc);
      }
      this.marker
        .setPosition(Math.round(cx), bottom + (this.plateOn ? PAD_Y + 1 : 0) * sc)
        .setAlpha(alpha)
        .setVisible(on);
    }
  }

  /**
   * 12/17 이름표 테마: 이름 글자마다 한 번 구운 그림(움직이면 프레임 8장)을 프레임만 넘긴다.
   * 같은 테마·같은 이름·같은 멈춤 여부면 아바타끼리 텍스처를 나눠 쓴다 (참조 수가 0이 되면 지운다). midY = 이름 글자 칸 가운데 (월드)
   */
  private syncTheme(now: number, sc: number, on: boolean, alpha: number, cx: number, midY: number): void {
    const c = this.color;
    if (c?.kind !== "theme") {
      if (this.themeImg) this.dropTheme();
      return;
    }
    if (!on) {
      this.themeImg?.setVisible(false);
      return;
    }
    // 폰 발열 「낮음」(절전)·움직임 줄이기면 멈춘 그림 (입자·흐르는 빛·광택 없음)
    const still = this.reduced || reducedMotion() || powerSaveOn();
    // 밤이면 판 둘레 빛·글자 빛을 조금 더 밝게 구운 그림 (금종 밤 빛과 같은 isNight)
    const night = isNight(now);
    const key = `nth|${c.theme}|${still ? 1 : 0}|${night ? 1 : 0}|${this.label.text}`;
    if (key !== this.themeKey) {
      const old = this.themeKey;
      const baked = acquireThemeTex(this.scene, key, c.theme, this.label.text, still, night);
      this.themeKey = key;
      this.themeFrames = baked.frames;
      this.themePlateW = baked.plateW;
      if (!this.themeImg) this.themeImg = this.scene.add.image(0, 0, key, 0).setDepth(this.label.depth + 0.004);
      else this.themeImg.setTexture(key, 0);
      this.themeImg.setOrigin(0.5, (NAME_THEME_TOP + NAME_THEME_PLATE_H) / baked.frameH);
      if (old) releaseThemeTex(this.scene, old);
    }
    const img = this.themeImg!;
    const f = still ? 0 : nameThemeFrameAt(now, this.themeFrames);
    if (String(img.frame.name) !== String(f)) img.setFrame(f);
    if (img.scaleX !== sc) img.setScale(sc);
    img.setPosition(Math.round(cx), Math.round(midY + (NAME_THEME_PLATE_H / 2) * sc)).setAlpha(alpha).setVisible(true);
  }

  private dropTheme(): void {
    this.themeImg?.destroy();
    this.themeImg = null;
    if (this.themeKey) releaseThemeTex(this.scene, this.themeKey);
    this.themeKey = "";
  }

  setVisible(v: boolean): void {
    if (v) return; // 다음 sync가 켠다
    this.themeImg?.setVisible(false);
    this.plate?.setVisible(false);
    this.halo?.setVisible(false);
    this.marker?.setVisible(false);
    this.ripple?.setVisible(false);
    for (const s of this.dust) s.setVisible(false);
    for (const s of this.sparks) s.setVisible(false);
    for (const s of this.leaves) s.setVisible(false);
    this.bellImg?.setVisible(false);
    this.bellSpark?.setVisible(false);
    this.bellGlow?.setVisible(false);
  }

  /**
   * 11/19 금종: 이름표 바탕판 오른쪽 위 귀퉁이 옆에 매단다 (rightX = 글자 칸 오른쪽, topY = 글자 칸 위, 월드 단위).
   * 몇 초마다 고리를 축으로 좌우로 딸랑(픽셀 기울기 칸을 바꾼다 — 번지지 않게), 반짝 한 점이 금종 둘레를 돈다, 밤엔 은은한 빛
   */
  private syncBell(now: number, sc: number, show: boolean, alpha: number, rightX: number, topY: number): void {
    const img = this.bellImg!;
    const spark = this.bellSpark!;
    const glow = this.bellGlow!;
    if (!show) {
      img.setVisible(false);
      spark.setVisible(false);
      glow.setVisible(false);
      return;
    }
    // 바탕판 오른쪽 테두리 바깥 한 칸 띄워서, 고리가 바탕판 윗변 높이에 오게
    const edge = rightX + (PAD_X + 1) * sc;
    const x = Math.round(edge + sc);
    const plateTop = topY - PAD_Y * sc;
    const y = Math.round(plateTop - NAME_BELL_HOOK[1] * sc);
    let tilt = 0;
    if (!this.reduced) {
      const u = (now % BELL_RING_EVERY) / BELL_RING_MS;
      if (u < 1) tilt = Math.round(2.4 * Math.sin(u * Math.PI * 3) * (1 - u));
    }
    const frame = NAME_BELL_TILTS.indexOf(Math.max(-2, Math.min(2, tilt)) as (typeof NAME_BELL_TILTS)[number]);
    if (String(img.frame.name) !== String(frame)) img.setFrame(frame);
    img.setPosition(x, y).setScale(sc).setAlpha(alpha).setVisible(true);
    // 금종 몸 가운데 (월드)
    const bx = x + (NAME_BELL_HOOK[0] + 0.5) * sc;
    const by = y + 10 * sc;
    // 반짝 한 점: 금종 둘레를 천천히 돈다 (앞쪽 반원에서 밝게)
    const a = this.reduced ? -0.6 : now / 650;
    const front = Math.sin(a);
    const tw = this.reduced ? 0.9 : 0.55 + 0.45 * Math.max(0, Math.sin(now / 170));
    spark
      .setPosition(Math.round(bx + Math.cos(a) * 6 * sc), Math.round(by + front * 3 * sc - sc))
      .setScale(sc * (0.55 + 0.25 * tw))
      .setAlpha(alpha * tw * (front > -0.2 ? 1 : 0.35))
      .setVisible(true);
    // 밤: 은은한 금빛 번짐 (숨 쉬듯)
    const night = isNight(now);
    glow.setVisible(night);
    if (night) glow.setPosition(bx, by).setDisplaySize(26 * sc, 26 * sc).setAlpha(alpha * (this.reduced ? 0.35 : 0.3 + 0.1 * Math.sin(now / 600)));
  }

  private dropBell(): void {
    this.bellImg?.destroy();
    this.bellImg = null;
    this.bellSpark?.destroy();
    this.bellSpark = null;
    this.bellGlow?.destroy();
    this.bellGlow = null;
  }

  /** 꾸미기를 모두 걷고 원래 이름표 색으로 */
  destroy(): void {
    if (this.label.active) {
      if (this.label.text.length) this.label.setCharacterTint(0, -1);
      this.label.setTint(this.isMe ? LABEL_ME : LABEL_OTHER);
    }
    this.dropTheme();
    this.plate?.destroy();
    this.plate = null;
    this.halo?.destroy();
    this.halo = null;
    this.marker?.destroy();
    this.marker = null;
    for (const s of this.sparks) s.destroy();
    this.sparks = [];
    this.ripple?.destroy();
    this.ripple = null;
    for (const s of this.dust) s.destroy();
    this.dust = [];
    for (const s of this.leaves) s.destroy();
    this.leaves = [];
    this.dropBell();
    this.bell = false;
  }
}

/** 12/17 이름표 테마 텍스처 참조 수 (같은 테마·이름·멈춤 = 한 장) */
const themeRefs = new Map<string, { n: number; frames: number; frameH: number; plateW: number }>();
function acquireThemeTex(scene: Phaser.Scene, key: string, theme: keyof typeof NAME_THEME_ART, name: string, still: boolean, night: boolean): { frames: number; frameH: number; plateW: number } {
  let r = themeRefs.get(key);
  if (!r || !scene.textures.exists(key)) {
    const row = THEME_GRADE[theme];
    const b = bakeNameTheme(name, NAME_THEME_ART[theme], {
      font: `${NAME_THEME_FONT_PX}px "Galmuri11", "Galmuri9", monospace`,
      legend: row === "legend",
      rare: row !== "fine",
      still,
      night,
      make: () => document.createElement("canvas"),
    });
    if (scene.textures.exists(key)) scene.textures.remove(key);
    addCanvasTexture(scene, key, { canvas: b.canvas, frameW: b.frameW, frameH: b.frameH });
    r = { n: r?.n ?? 0, frames: b.frames, frameH: b.frameH, plateW: b.tw + 14 };
    themeRefs.set(key, r);
  }
  r.n++;
  return r;
}
function releaseThemeTex(scene: Phaser.Scene, key: string): void {
  const r = themeRefs.get(key);
  if (!r) return;
  if (--r.n > 0) return;
  themeRefs.delete(key);
  if (scene.textures.exists(key)) scene.textures.remove(key);
}
const THEME_GRADE = Object.fromEntries(NAME_THEMES.map((r) => [r.theme, r.grade])) as Record<string, "fine" | "rare" | "legend">;

/** 나뭇잎 이름 글자의 잎 텍스처 (nameStyleIcons nameLeafGrid, 처음 쓸 때 한 번) */
const LEAF_TEX = "ns-leaf";
/** 11/19 금종 텍스처 (nameStyleIcons nameBellGrid, 기울기 다섯 칸) */
const BELL_TEX = "ns-bell";

/** 밤인지 (상점·가방 미리보기와 같은 판단) */
const isNight = nameThemeNight;

/** 결정적 [0,1) (반짝이 자리) */
function hash01(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * 물결 이름표의 움직이는 층 (원점·단위는 drawPlate와 같다). flow = 0~1 흐름 단계:
 *  물마루(판 위로 솟은 밝은 물결 머리 + 물거품 점)가 오른쪽으로, 윤슬 두 줄(위 줄 오른쪽 · 아래 줄 왼쪽으로 느리게)이 흐른다
 */
export function drawWaveRipple(g: Phaser.GameObjects.Graphics, p: NamePlateSpec, w: number, h: number, sc: number, flow: number): void {
  const u = sc;
  const padX = PAD_X + WAVE_PAD;
  const L = Math.round(-w / 2 - padX * sc);
  const R = Math.round(w / 2 + padX * sc);
  const T = Math.round(-h - PAD_Y * sc);
  const B = Math.round(PAD_Y * sc);
  const H = B - T;
  const snap = (x: number) => L + Math.round((x - L) / u) * u;
  /** [x, x + len)를 [lo, hi) 안으로 잘라 칠한다 */
  const dash = (x: number, y: number, len: number, c: number, a: number, lo = L + u, hi = R - u) => {
    const x0 = Math.max(lo, snap(x));
    const x1 = Math.min(hi, snap(x + len));
    if (x1 > x0) g.fillStyle(c, a).fillRect(x0, y, x1 - x0, u);
  };
  // 물마루: 간격 8u마다 둥근 물결 머리가 판 위로 솟아 오른쪽으로 흐른다 (테두리 색으로 한 겹 두른 뒤 밝은 물빛 + 물거품 점)
  const per = 8 * u;
  const s0 = flow * per;
  for (let x = L - per + s0; x < R + per; x += per) {
    dash(x - u, T - 2 * u, 5 * u, p.edge, 1, L, R);
    dash(x, T - 3 * u, 3 * u, p.edge, 1, L, R);
    dash(x, T - 2 * u, 3 * u, p.light, 1, L, R);
    dash(x + u, T - 3 * u, u, p.dots[0], 1, L, R);
    // 물마루 사이 골은 밝은 띠를 끊어 물결 모양이 나게
    dash(x + 4 * u, T, 2 * u, p.fill, 1);
  }
  // 윤슬: 양옆 여백(글자 밖)에서 위 줄은 오른쪽, 아래 줄은 왼쪽으로 흐른다
  const yA = T + 2 * u;
  const yB = T + Math.max(3 * u, Math.round((H * 0.72) / u) * u);
  const perB = 6 * u;
  const sB = (1 - flow) * perB;
  for (let x = L - per + s0 + 3 * u; x < R; x += per) dash(x, yA, 2 * u, p.dots[1], 0.75);
  for (let x = L - perB + sB; x < R; x += perB) dash(x, yB, 2 * u, p.dots[1], 0.55);
  // 물거품 점 (아래 테두리)
  for (let x = L - perB + sB + 3 * u; x < R; x += perB * 2) dash(x, B - u, u, p.dots[0], 0.8);
}

/**
 * 바탕판 그리기 (원점 = 이름표 아래 가운데, 단위 = 화면 1px × sc). 이름표 글자 칸(w×h)을 PAD만큼 둘러싼다.
 * 픽셀 느낌이 나게 sc 단위로만 그린다
 */
/** 바탕판을 구울 영역 (화면 px, drawPlate와 같은 원점). 꼬리·복 매듭·구름 봉우리까지 넉넉히 */
export function plateBounds(p: NamePlateSpec, w: number, h: number): BakeBounds {
  const padX = PAD_X + (p.kind === "wave" ? WAVE_PAD : p.kind === "newyear" ? NY_PAD : 0);
  const L = Math.round(-w / 2 - padX - (p.kind === "planner" ? PLANNER_PAD : 0)) - 8;
  const R = Math.round(w / 2 + padX) + 8;
  const T = Math.round(-h - PAD_Y) - Math.ceil(h / 2) - 4;
  const B = Math.round(PAD_Y) + 4;
  return { x: L, y: T, w: R - L, h: B - T };
}

export function drawPlate(g: Phaser.GameObjects.Graphics, p: NamePlateSpec, w: number, h: number, sc: number): void {
  const padX = PAD_X + (p.kind === "wave" ? WAVE_PAD : p.kind === "newyear" ? NY_PAD : 0);
  // 11/20 새해 계획표 이름표는 왼쪽만 체크 칸 자리만큼 넓다 (글자는 그대로 가운데)
  const L = Math.round(-w / 2 - (padX + (p.kind === "planner" ? PLANNER_PAD : 0)) * sc);
  const R = Math.round(w / 2 + padX * sc);
  const T = Math.round(-h - PAD_Y * sc);
  const B = Math.round(PAD_Y * sc);
  const W = R - L;
  const H = B - T;
  const u = sc;
  switch (p.kind) {
    case "wood": {
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(p.light, p.alpha).fillRect(L, T, W, u);
      // 나뭇결
      g.fillStyle(p.edge, 0.35).fillRect(L + 2 * u, T + Math.round(H * 0.62), Math.max(u, W * 0.3), u);
      g.fillStyle(p.dots[0], 1).fillRect(L + u, T + u, u, u).fillRect(R - 2 * u, T + u, u, u);
      break;
    }
    case "ribbon": {
      // 갈라진 꼬리 (양옆)
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? L : R;
        g.fillStyle(p.edge, 1).fillPoints(
          [
            { x: x0, y: T + u },
            { x: x0 + s * 5 * u, y: T + u },
            { x: x0 + s * 3 * u, y: T + H / 2 },
            { x: x0 + s * 5 * u, y: B - u },
            { x: x0, y: B - u },
          ],
          true,
        );
      }
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(p.light, p.alpha).fillRect(L, T, W, u);
      break;
    }
    case "cloud": {
      const r = Math.max(2 * u, Math.round(H / 2));
      const bumps = Math.max(2, Math.round(W / (7 * u)));
      // 테두리 (한 겹 크게) → 바탕
      for (const [col, a, grow] of [
        [p.edge, 1, u],
        [p.fill, p.alpha, 0],
      ] as const) {
        g.fillStyle(col, a).fillRoundedRect(L - grow, T - grow, W + 2 * grow, H + 2 * grow, r + grow);
        for (let i = 0; i < bumps; i++) {
          const bx = L + r + ((W - 2 * r) * (i + 0.5)) / bumps;
          g.fillCircle(bx, T + u, r * 0.7 + grow);
        }
      }
      g.fillStyle(p.light, 0.9).fillRect(L + r, T, W - 2 * r, u);
      break;
    }
    case "wreath": {
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, T - u, W + 2 * u, H + 2 * u, 3 * u);
      g.fillStyle(p.fill, p.alpha).fillRoundedRect(L, T, W, H, 2 * u);
      // 둘레의 작은 꽃 (위·아래 줄, 번갈아 색)
      const step = 6 * u;
      let k = 0;
      for (let x = L + 2 * u; x <= R - 2 * u; x += step, k++) {
        g.fillStyle(p.dots[k % p.dots.length], 1).fillRect(Math.round(x), T - u, 2 * u, 2 * u);
        g.fillStyle(p.dots[(k + 1) % p.dots.length], 1).fillRect(Math.round(x + step / 2), B - u, 2 * u, 2 * u);
      }
      break;
    }
    case "tomb": {
      const top = T - u;
      const rad = Math.min(5 * u, H / 2);
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, top - u, W + 2 * u, B - top + 2 * u, { tl: rad + u, tr: rad + u, bl: u, br: u });
      g.fillStyle(p.fill, p.alpha).fillRoundedRect(L, top, W, B - top, { tl: rad, tr: rad, bl: 0, br: 0 });
      g.fillStyle(p.light, p.alpha).fillRect(L + rad, top, W - 2 * rad, u);
      // 밑동 이끼
      g.fillStyle(p.dots[0], 1).fillRect(L, B - u, 3 * u, u).fillRect(R - 4 * u, B - u, 2 * u, u);
      break;
    }
    case "wave": {
      // 11/15 물결 이름표: 둥근 물빛 판, 아래쪽은 깊은 물, 위 테두리는 밝은 물마루 띠 (흐르는 윤슬은 drawWaveRipple)
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, T - u, W + 2 * u, H + 2 * u, 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRoundedRect(L, T, W, H, u);
      const deep = T + Math.round((H * 0.62) / u) * u;
      g.fillStyle(p.edge, 0.38).fillRect(L + u, deep, W - 2 * u, B - deep - u);
      g.fillStyle(p.light, 0.9).fillRect(L + u, T, W - 2 * u, u);
      break;
    }
    case "newyear": {
      // 11/15 새해 복 이름표: 금테 두른 다홍 판 + 위 밝은 띠 + 아래 금실 줄, 양옆 밖으로 복 매듭(마름모 금 매듭 + 다홍 술)
      g.fillStyle(0x4a0a10, 1).fillRect(L - 2 * u, T - 2 * u, W + 4 * u, H + 4 * u);
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(p.light, p.alpha).fillRect(L, T, W, u);
      g.fillStyle(p.edge, 0.55).fillRect(L + u, B - 2 * u, W - 2 * u, u);
      // 귀퉁이 금 구름무늬 점
      g.fillStyle(p.dots[0], 1).fillRect(L + u, T + u, u, u).fillRect(R - 2 * u, T + u, u, u);
      for (const s of [-1, 1]) {
        const kx = s < 0 ? L - 4 * u : R + 3 * u;
        const ky = T + Math.round(H / 2 / u) * u - u;
        // 매듭 고리 (판에 잇는 끈) → 마름모 매듭 → 술
        g.fillStyle(p.edge, 1).fillRect(s < 0 ? kx + u : R + u, ky, 2 * u, u);
        g.fillStyle(0x4a0a10, 1).fillRect(kx - u, ky - 2 * u, 3 * u, 5 * u).fillRect(kx - 2 * u, ky - u, 5 * u, 3 * u);
        g.fillStyle(p.dots[0], 1).fillRect(kx, ky - u, u, 3 * u).fillRect(kx - u, ky, 3 * u, u);
        g.fillStyle(0xfff2b0, 1).fillRect(kx, ky, u, u);
        g.fillStyle(p.dots[1], 1).fillRect(kx, ky + 2 * u, u, 3 * u);
        g.fillStyle(p.edge, 1).fillRect(kx, ky + 5 * u, u, u);
      }
      break;
    }
    case "knit": {
      // 11/17 니트 이름표: 와인빛 털실 판 + 위아래 크림 골지 단 + 꽈배기 무늬 (밝은 V 땀이 세로로)
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, T - u, W + 2 * u, H + 2 * u, 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      for (let x = L + 3 * u; x < R - 2 * u; x += 6 * u)
        for (let y = T + 2 * u; y < B - 2 * u; y += 2 * u) {
          g.fillStyle(p.dots[1], 0.55).fillRect(x, y, u, u).fillRect(x + 2 * u, y, u, u);
          g.fillStyle(p.dots[1], 0.35).fillRect(x + u, y + u, u, u);
        }
      // 골지 단 (밝은·어두운 번갈아)
      for (let x = L; x < R; x += 2 * u) {
        g.fillStyle(p.dots[0], 1).fillRect(x, T - u, u, 2 * u).fillRect(x, B - u, u, 2 * u);
        g.fillStyle(p.dots[0], 0.7).fillRect(x + u, T - u, u, 2 * u).fillRect(x + u, B - u, u, 2 * u);
      }
      break;
    }
    case "card": {
      // 11/17 사원증 이름표: 은빛 테 남색 카드 + 위 파란 띠 + 줄을 거는 은빛 집게
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, T - u, W + 2 * u, H + 2 * u, 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRoundedRect(L, T, W, H, u);
      g.fillStyle(p.light, 1).fillRect(L, T, W, u);
      for (let x = L + 2 * u; x < R - 2 * u; x += 3 * u) g.fillStyle(p.dots[1], 0.7).fillRect(x, T, u, u);
      const mx = Math.round((L + R) / 2 / u) * u;
      g.fillStyle(p.dots[0], 1).fillRect(mx - 2 * u, T - 3 * u, 4 * u, 2 * u);
      g.fillStyle(0x2a3040, 1).fillRect(mx - u, T - 2 * u, 2 * u, u);
      // 오른쪽 아래 바코드
      for (let i = 0; i < 4; i++) g.fillStyle(p.dots[1], 0.5).fillRect(R - (3 + i) * u - (i % 2) * u, B - 2 * u, u, u);
      break;
    }
    case "beach": {
      // 11/17 모래사장 이름표: 모래 판 + 위 물거품 띠 + 오른쪽 아래 불가사리 · 왼쪽 아래 분홍 조개 · 모래알
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, T - u, W + 2 * u, H + 2 * u, 3 * u);
      g.fillStyle(p.fill, p.alpha).fillRoundedRect(L, T, W, H, 2 * u);
      g.fillStyle(p.dots[2], 1).fillRect(L + u, T, W - 2 * u, u);
      for (let x = L + 2 * u; x < R - 2 * u; x += 4 * u) g.fillStyle(0xffffff, 0.95).fillRect(x, T - u, 2 * u, u);
      for (let x = L + 3 * u, k = 0; x < R - 3 * u; x += 5 * u, k++) g.fillStyle(p.edge, 0.35).fillRect(x, T + Math.round(H * (k % 2 ? 0.75 : 0.45) / u) * u, u, u);
      // 불가사리 (+ 모양 + 가운데 밝게)
      const sx = R - 2 * u;
      const sy = B - u;
      g.fillStyle(p.dots[0], 1).fillRect(sx - u, sy, 3 * u, u).fillRect(sx, sy - u, u, 3 * u);
      g.fillStyle(0xffd0a0, 1).fillRect(sx, sy, u, u);
      // 조개
      g.fillStyle(p.dots[1], 1).fillRect(L, B - 2 * u, 3 * u, u).fillRect(L + u, B - u, u, u);
      g.fillStyle(0xfff0f4, 1).fillRect(L + u, B - 2 * u, u, u);
      break;
    }
    case "holly": {
      // 12월 크리스마스 호랑가시 이름표: 금테 상록 판 + 위를 덮은 눈(군데군데 흘러내린 눈) + 위 양 귀퉁이 호랑가시 잎 둘·빨간 열매 셋
      const [berry, leaf, snow] = p.dots;
      g.fillStyle(p.edge, 1).fillRoundedRect(L - u, T - u, W + 2 * u, H + 2 * u, 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRoundedRect(L, T, W, H, u);
      g.fillStyle(p.light, p.alpha).fillRect(L, B - 2 * u, W, u);
      g.fillStyle(snow, 1).fillRoundedRect(L - u, T - 2 * u, W + 2 * u, 2 * u, u);
      for (let x = L + 3 * u, k = 0; x < R - 3 * u; x += 5 * u, k++) g.fillStyle(snow, 1).fillRect(x, T, u, (k % 2 ? 2 : 1) * u);
      for (const s of [-1, 1]) {
        const cx0 = s < 0 ? L + u : R - 2 * u;
        const cy0 = T - u;
        // 잎 (뾰족한 끝 + 가운데 잎맥)
        g.fillStyle(leaf, 1).fillRect(cx0 - 4 * u, cy0, 3 * u, 2 * u).fillRect(cx0 + 2 * u, cy0, 3 * u, 2 * u);
        g.fillStyle(leaf, 1).fillRect(cx0 - 5 * u, cy0 + u, u, u).fillRect(cx0 + 5 * u, cy0 + u, u, u);
        g.fillStyle(0x2a6a30, 1).fillRect(cx0 - 3 * u, cy0 + u, 2 * u, u).fillRect(cx0 + 2 * u, cy0 + u, 2 * u, u);
        // 열매 셋
        g.fillStyle(berry, 1).fillRect(cx0 - u, cy0 - u, 2 * u, 2 * u).fillRect(cx0 + u, cy0, u, u).fillRect(cx0, cy0 + u, u, u);
        g.fillStyle(0xffb0b0, 1).fillRect(cx0 - u, cy0 - u, u, u);
      }
      break;
    }
    case "wrap": {
      // 11/19 선물 포장 이름표: 빨강·초록 사선 줄무늬 포장지 + 가운데 금 리본 띠 + 위에 금 리본 매듭 (코디 기획안 시안)
      const [green, gold, goldHi] = p.dots;
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(green, p.alpha);
      for (let j = 0; j * u < H; j++) for (let i = 0; i * u < W; i++) if (Math.floor((i + j) / 2) % 3 === 0) g.fillRect(L + i * u, T + j * u, u, u);
      g.fillStyle(p.light, 0.55).fillRect(L, T, W, u);
      const mx = Math.round((L + R) / 2 / u) * u;
      g.fillStyle(gold, 1).fillRect(mx - u, T, 2 * u, H);
      g.fillStyle(goldHi, 1).fillRect(mx - u, T, u, H);
      // 리본 매듭: 양쪽 고리 + 가운데 매듭 (어두운 테 → 금 → 밝은 금)
      g.fillStyle(p.edge, 1).fillRect(mx - 5 * u, T - 4 * u, 4 * u, 3 * u).fillRect(mx + u, T - 4 * u, 4 * u, 3 * u).fillRect(mx - 2 * u, T - 3 * u, 4 * u, 3 * u);
      g.fillStyle(gold, 1).fillRect(mx - 4 * u, T - 3 * u, 2 * u, u).fillRect(mx + 2 * u, T - 3 * u, 2 * u, u).fillRect(mx - u, T - 2 * u, 2 * u, u);
      g.fillStyle(goldHi, 1).fillRect(mx - 4 * u, T - 3 * u, u, u).fillRect(mx - u, T - 2 * u, u, u);
      break;
    }
    case "envelope": {
      // 11/20 편지봉투 이름표: 분홍 편지지 판 + 위 덮개 V선(옅게) + 아래 가운데 하트 봉인 (코디 기획안 시안)
      const [seal, sealHi] = p.dots;
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(p.light, p.alpha).fillRect(L, T, W, u);
      const mx = Math.round((L + R) / 2 / u) * u;
      const half = Math.max(u, mx - L);
      const dip = Math.max(2, Math.round((H * 0.55) / u));
      g.fillStyle(p.edge, 0.6);
      for (let x = L; x < R; x += u) g.fillRect(x, T + Math.round((1 - Math.abs(x + u / 2 - mx) / half) * dip) * u, u, u);
      // 하트 봉인 (판 아래 가운데)
      g.fillStyle(seal, 1)
        .fillRect(mx - 2 * u, B - 4 * u, 2 * u, u)
        .fillRect(mx + u, B - 4 * u, 2 * u, u)
        .fillRect(mx - 2 * u, B - 3 * u, 5 * u, u)
        .fillRect(mx - u, B - 2 * u, 3 * u, u)
        .fillRect(mx, B - u, u, u);
      g.fillStyle(sealHi, 1).fillRect(mx - 2 * u, B - 4 * u, u, u);
      break;
    }
    case "planner": {
      // 11/20 새해 계획표 이름표 (코디 기획안 시안): 크림 종이 + 옅은 줄 + 빨간 여백선 + 왼쪽 체크 칸 셋(✓ ✓ 빈칸) + 위 스프링 고리
      const [rule, check, margin, ring] = p.dots;
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(p.light, 0.8).fillRect(L, T, W, u);
      const mx = L + (PLANNER_PAD + 1) * u;
      for (let y = T + 3 * u; y < B - u; y += 3 * u) g.fillStyle(rule, 0.9).fillRect(mx + 2 * u, y, R - mx - 3 * u, u);
      g.fillStyle(margin, 1).fillRect(mx, T, u, H);
      // 체크 칸 셋 (칸 높이에 들어가는 만큼) — 앞의 둘은 초록 체크, 셋째 칸은 늘 비어 있다
      for (let i = 0, by = T + u; i < 3 && by + 3 * u <= B; i++, by += 4 * u) {
        const bx = L + 2 * u;
        g.fillStyle(p.edge, 1).fillRect(bx, by, 3 * u, 3 * u);
        g.fillStyle(0xffffff, 1).fillRect(bx + u, by + u, u, u);
        if (i < 2)
          g.fillStyle(check, 1)
            .fillRect(bx + u, by + u, u, u)
            .fillRect(bx + 2 * u, by + 2 * u, u, u)
            .fillRect(bx + 3 * u, by + u, u, u)
            .fillRect(bx + 4 * u, by, u, u)
            .fillRect(bx + 5 * u, by - u, u, u);
      }
      // 스프링 고리 (위 테두리에 4칸마다)
      for (let x = L + 2 * u; x < R - u; x += 4 * u) g.fillStyle(ring, 1).fillRect(x, T - 2 * u, u, 2 * u);
      break;
    }
    case "star": {
      g.fillStyle(p.edge, 1).fillRect(L - u, T - u, W + 2 * u, H + 2 * u);
      g.fillStyle(p.fill, p.alpha).fillRect(L, T, W, H);
      g.fillStyle(p.light, p.alpha).fillRect(L, T, W, u);
      // 귀퉁이 별 (십자 모양)
      const star = (x: number, y: number, c: number) => {
        g.fillStyle(c, 1).fillRect(x, y, u, u);
        g.fillStyle(c, 0.6).fillRect(x - u, y, u, u).fillRect(x + u, y, u, u).fillRect(x, y - u, u, u).fillRect(x, y + u, u, u);
      };
      star(L, T, p.dots[0]);
      star(R - u, B - u, p.dots[0]);
      star(R - 2 * u, T + u, p.dots[1]);
      break;
    }
  }
}
