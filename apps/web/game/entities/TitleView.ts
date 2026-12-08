import * as Phaser from "phaser";
import { fillEdgeColors } from "@/lib/nameStyle";
import {
  TITLE_STYLE,
  titleDexMark,
  titleFrame,
  titleRare,
  type TitleDef,
  type TitleFrame,
  type TitleGrade,
  type TitleRare,
  type TitleStyle,
} from "@/lib/titles";
import {
  drawPlate,
  drawTextLayer,
  MYTHIC_FLOW_MS as PLATE_MYTHIC_MS,
  MYTHIC_TEXT_MS,
  LEGEND_WING_W,
  plateBox,
  plateKey,
  RACE_WING_W,
  toneMotion,
  toneTints,
  type PlateBox,
  type PlateGrade,
} from "@/lib/titlePlate";
import { titleLook, type TitleLook } from "@/lib/titleLook";
import {
  burnBox,
  burnDef,
  burnKey,
  burnOf,
  burnMotion,
  burnSpec,
  burnTints,
  drawBurnPlate,
  type BurnTier,
} from "@/lib/burnTitle";
import {
  DEPTH_TITLE_ID,
  ensureDepthTitleName,
} from "@/components/deep/deepRaceData";
import { TEX } from "../assets/manifest";
import {
  acquireBakedPixels,
  BakedShape,
  releaseBaked,
  type BakeBounds,
} from "../sprites/bakedShape";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";

// 12/5 칭호 개편 v2 (시안 ~/Desktop/목요일작업/칭호시안/v2): 동·은·금·전설·신화 칭호는 「」 없이 칭호 판 하나 (lib/titlePlate):
//  - 갈래 = 판 테두리 전체 모양 19가지 (lib/titles titleFrame — 칼날·빌딩 스카이라인·밧줄 …), 도감 칭호는 + 빨간 책갈피
//  - 등급 = 색·꾸밈 양: 동 구릿빛 단색 · 은 재질 색 + 반짝 점 · 금 금빛 + 멈춘 반짝 둘 · 전설 분홍→보라 테 + 테를 지나가는 빛줄기 + 둘레를 도는 반짝 하나 · 신화 무지개 테·글자 + 위로 오르는 입자
//  - 희귀 휘장(등급과 따로) = 판 맨 위 날개 별, 서버에 한 사람 칭호는 다이아
//  - 성능: 판은 텍스처로 한 번 굽고 같은 칭호 모양·등급·폭이면 아바타끼리 같이 쓴다. 움직이는 판은 전설 14장 · 신화 12장을 차례로 바꿔 보이기만 한다
//    (그 차례가 처음 보일 때 굽는다). 글자 색은 ANIM_STEP_MS마다만 다시 칠한다. 움직임 줄이기면 멈춘 한 장.
//  - 이름표와 겹치지 않게 판 아래 끝이 이름표 글자 윗선 3px 위 (AvatarView — padBelow·padAbove)
//  - 셀렉트숍(TITLE_STYLE)·매니저 칭호는 예전 모양 그대로 (시안에 없는 특별 모양)
//  - 12/6 색 복원 (lib/titleLook): 실서버에 있던 칭호는 예전 글자 색(전설 무지개 · 신화 흰금 빛줄기 · 운영자 금속빛)과 판 테·휘장 색을 맞추고
//    옛 전설은 양옆 날개, 금 → 전설로 올린 9개는 금빛 모습. 주간 1위 11개는 금 테 + 무지개 글자 + 금 날개 + 금빛 빛무리 + 반짝이 둘.
//    빛무리·반짝이는 판 둘레 3~4px 안 (padAbove·padBelow에 더함 — 이름표·1위 배지·말풍선과 겹치지 않게)
// 머리 위 칭호 「…」 (이름표 바로 위). 등급이 높을수록 화려하게 (12/5 전 모양 — 지금은 셀렉트숍·운영자·매니저만):
//  - 동: 구릿빛 글자
//  - 은: 은빛 글자 + 끝에서 작게 반짝
//  - 금: 금빛 글자 + 양옆 금빛 마름모 장식 + 둘레를 도는 반짝이 둘
//  - 전설: 무지개가 흐르는 글자(글자마다 색) + 양옆 작은 날개 + 은은한 빛무리 + 반짝이
//  - 11/15 운영자(신화, 운영자 표시일 때만 — AvatarView): 위 밝고 아래 짙은 금속빛 글자 + 글자를 지나가는 흰 반짝임 + 보랏빛 「」 +
//    양옆 금줄·보랏빛 보석 + 보랏빛 빛무리 + 금·보라 반짝이
//  - 11/15 신화(서버에 한 사람 — 서버 최초·꼭대기 층 주인·이번 주 최고층): 흰금빛 글자에 넓은 빛줄기가 천천히 흐르고 + 금빛 「」 +
//    양옆 금줄·금빛 별 보석 + 따뜻한 금빛 빛무리 + 글자 둘레에서 금가루가 흩날려 내려앉는다 (운영자 보라는 없다)
//  - 11/16 매니저(관리자가 임명한 계정만): 위 연민트·아래 청록 글자 + 지나가는 크림빛 반짝임 + 민트 「」 + 양옆 민트줄·서류판(클립보드) +
//    민트 빛무리 + 민트·크림 반짝이 둘이 둘레를 돈다
// 성능: 장식은 칭호를 달 때 한 번 만들고 고쳐 쓴다. 11/16 양옆 장식(마름모·날개·보석)은 텍스처로 한 번 굽는다 (BakedShape — 매 프레임 다각형 삼각분할을 하지 않게). 움직이는 색은 ANIM_STEP_MS마다만 다시 칠하고, 그리기는 보이는 아바타만(AvatarView.sync).
// 움직임 줄이기 설정이면 멈춘 그림. 모두 밤 어둠 층 위(이름표 층)라 밤에도 그대로 밝다.
//  - 11/28 비밀 수레 「밤의 셀렉트숍」 한 벌 칭호 (lib/titles TITLE_STYLE — 등급 모양 대신, 게임에서 가장 화려하게. 시안 셀렉트숍시안/06):
//    runway 「런웨이 모델」 = 레드카펫 마키: 와인 벨벳 판 + 금 테 + 판 위·아래 전구가 세 칸씩 차례로 켜짐 + 금속 금 글자에 흰 빛줄기 + 판 모서리 카메라 플래시 + 양끝 금 별
//    powder 「파우더 데이」 = 눈 덮인 얼음판: 밤하늘 유리판 + 윗변 소복한 눈 + 아랫변 고드름 + 양끝 눈 결정 + 얼음빛 글자에 흰 빛줄기 + 둘레로 흩날리는 눈 여섯
//    판·장식은 한 번 굽고(BakedShape), 전구는 켜진 차례 세 장을 미리 구워 보이기만 바꾼다 (매 프레임 다시 굽지 않음)
//  - 11/29 2차 (시안 셀렉트숍시안/2차/06 추천안 A 셋):
//    lounge 「VIP 라운지」 = 아르데코 샴페인 판: 블랙 플럼 옻칠판 + 금 두 겹 테 + 모서리 아르데코 부채 + 판 위 작은 샹들리에(촛불 깜빡) + 양끝 샴페인 기포
//    yacht 「요트 클럽 회원」 = 로프 테 해군 판: 남색 판 + 꼬임이 흐르는 흰 로프 테 + 양끝 펄럭이는 빨강·흰·남 신호기 + 판 아래 물결·금빛 윤슬
//    vip 「셀렉트숍 VIP」 = 블랙 다이아 왕관 판: 검정 옻칠판 + 금 두 겹 테 + 금 날개 + 판 뒤로 도는 금빛 햇살 + 네 보석 왕관 + 모서리 다이아 + 보석 펜던트 (이름표도 금 도금 — VipNamePlate)
//    움직이는 조각(촛불·로프·신호기·물결·햇살)은 차례 두세 장을 미리 구워 보이기만 바꾼다 (전구와 같다)

/** 머리 위 칭호 모양 등급: 칭호 등급(신화 포함) + 운영자 전용 */
type ViewGrade = TitleGrade | "staff" | TitleStyle;

const TINT: Record<ViewGrade, number> = {
  bronze: 0xe2b07a,
  silver: 0xe8eef8,
  gold: 0xffd76a,
  legend: 0xffffff,
  mythic: 0xffffff,
  staff: 0xffffff,
  manager: 0xffffff,
  runway: 0xffffff,
  powder: 0xffffff,
  lounge: 0xffffff,
  yacht: 0xffffff,
  vip: 0xffffff,
};
/** 11/28 셀렉트숍 칭호: 글자 색 (위·아래) · 빛줄기 · 「」 · 빛줄기 한 바퀴 ms */
const SELECT_TEXT: Record<
  TitleStyle,
  {
    top: number;
    bot: number;
    hiTop: number;
    hiBot: number;
    bracket: number;
    ms: number;
  }
> = {
  runway: {
    top: 0xfff2c4,
    bot: 0xe09a28,
    hiTop: 0xffffff,
    hiBot: 0xfff2c0,
    bracket: 0xff6a7a,
    ms: 2200,
  },
  powder: {
    top: 0xffffff,
    bot: 0x7ad0ff,
    hiTop: 0xffffff,
    hiBot: 0xffffff,
    bracket: 0xbfe6ff,
    ms: 2600,
  },
  lounge: {
    top: 0xfff4d8,
    bot: 0xd8a448,
    hiTop: 0xffffff,
    hiBot: 0xfff2c0,
    bracket: 0xffe08a,
    ms: 2200,
  },
  yacht: {
    top: 0xffffff,
    bot: 0xffd060,
    hiTop: 0xffffff,
    hiBot: 0xffffff,
    bracket: 0x9ad8ff,
    ms: 2400,
  },
  vip: {
    top: 0xfffbe8,
    bot: 0xf0b030,
    hiTop: 0xffffff,
    hiBot: 0xfff6d0,
    bracket: 0xffffff,
    ms: 1800,
  },
};
/** 움직이는 판 조각: [차례 장 수, 한 장 ms] (전구 · 촛불 · 로프·신호기·물결 · 햇살) */
const PHASES: Partial<Record<ViewGrade, readonly [number, number]>> = {
  runway: [3, 160],
  lounge: [2, 180],
  yacht: [3, 220],
  vip: [4, 300],
};
/** 반짝이 수: 라운지 기포 넷 · 요트 윤슬 셋 · VIP 모서리 다이아 넷 + 도는 금빛 둘 + 왕관 보석 하나 */
const LOUNGE_BUBBLES = 4;
const YACHT_GLINTS = 3;
const VIP_SPARKS = 7;
/** 레드카펫 마키 플래시 한 바퀴(모서리 넷) — 전구가 한 칸 옮겨 켜지는 간격은 PHASES.runway */
const FLASH_MS = 2560;
/** 얼음판 둘레 흩날리는 눈 수 · 한 번 내려오는 ms */
const POWDER_SNOW = 6;
const POWDER_SNOW_MS = 2600;
const isSelectStyle = (g: ViewGrade): g is TitleStyle =>
  g === "runway" ||
  g === "powder" ||
  g === "lounge" ||
  g === "yacht" ||
  g === "vip";
/** 11/29 2차 판은 장식이 넓다 (날개·햇살·신호기·샹들리에) — 구울 영역을 넉넉히 */
const wideOrn = (g: ViewGrade) =>
  g === "lounge" || g === "yacht" || g === "vip";
/** 매니저: 연민트·청록 글자 (위·아래) · 지나가는 크림빛 반짝임 · 「」 민트 */
const MGR_TOP = 0xdcfff2;
const MGR_BOT = 0x22b89c;
const MGR_BRACKET = 0x5ff0c4;
const MGR_GLINT_MS = 2800;
/** 신화: 흰금빛 글자 (위·아래) · 흐르는 빛줄기 · 「」 금 · 금가루 */
const MYTHIC_TOP = 0xfff4c8;
const MYTHIC_BOT = 0xe8a838;
const MYTHIC_BRACKET = 0xffcf4a;
const MYTHIC_FLOW_MS = 3400;
const MYTHIC_DUST = 6;
const MYTHIC_DUST_MS = 2200;
const LEGEND_BAND = [0xff9a9a, 0xffd27a, 0xb8f58a, 0x8ad8ff, 0xc2a2ff];
const ANIM_STEP_MS = 80;
const RAINBOW_MS = 2600;
/** 운영자 칭호: 금속빛 (위·아래) · 지나가는 반짝임 · 「」 보라 */
const STAFF_TOP = 0xffeaa0;
const STAFF_BOT = 0xffa22e;
const STAFF_GLINT_TOP = 0xffffff;
const STAFF_GLINT_BOT = 0xfff0b8;
const STAFF_BRACKET = 0xb88cff;
const STAFF_GLINT_MS = 2400;

/**
 * 12/7 칭호 판(글자를 같이 구운 텍스처)은 화면 1px = 텍스처 1px로만 그려야 한다.
 * Phaser 3.90 Image는 줌이 정수일 때만 화면 꼭짓점을 반올림(camera.renderRoundPixels)해서, 폰(줌 2.5)·휠 줌처럼 소수 줌이면
 * 판이 반 픽셀 어긋난 채 가장 가까운 픽셀로 읽혀 글자 줄이 빠지거나 겹쳤다 (「밤하늘」→「빈하▄」, 「빌딩의」→「빌딩이」).
 * 이 판만 BitmapText(이름표)처럼 camera.roundPixels를 따라 왼쪽 위 꼭짓점을 반올림한다 (배율은 그대로라 1:1)
 */
function snapPlate(img: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
  type Cam = { roundPixels: boolean; renderRoundPixels: boolean };
  type Draw = (
    this: unknown,
    renderer: unknown,
    src: unknown,
    camera: Cam,
    parent?: unknown,
  ) => void;
  const o = img as unknown as { renderWebGL?: Draw };
  const draw = o.renderWebGL;
  if (!draw) return img;
  o.renderWebGL = function (renderer, src, camera, parent) {
    const keep = camera.renderRoundPixels;
    camera.renderRoundPixels = camera.roundPixels;
    try {
      draw.call(this, renderer, src, camera, parent);
    } finally {
      camera.renderRoundPixels = keep;
    }
  };
  return img;
}

export class TitleView {
  readonly text: Phaser.GameObjects.BitmapText;
  private grade: ViewGrade = "bronze";
  private sparks: Phaser.GameObjects.Image[] = [];
  private orn: BakedShape | null = null;
  /** 구운 장식의 키 (등급·글자 폭·높이가 바뀔 때만 다시 고른다) */
  private ornW = -1;
  private ornH = -1;
  private ornGrade: ViewGrade | null = null;
  private halo: Phaser.GameObjects.Image | null = null;
  /** 11/28 레드카펫 마키: 켜진 전구 차례별로 미리 구운 세 장 (보이기만 바꾼다) */
  private bulbs: BakedShape[] = [];
  private bulbKey = "";
  private readonly edges: number[] = [];
  private step = -1;
  /** 12/5 v2 칭호 판 (동~신화, 셀렉트숍 아닌 것) */
  private v2: {
    frame: TitleFrame;
    grade: PlateGrade;
    dex: boolean;
    rare: TitleRare | null;
    ink: number;
    box: PlateBox & { top: number };
    mid: number;
    look: TitleLook;
    burn?: BurnTier;
  } | null = null;
  private plate: Phaser.GameObjects.Image | null = null;
  /** 빌린 판 텍스처 (차례별 — 처음 보일 때 굽는다) */
  private plateKeys = new Map<
    string,
    { key: string; ox: number; oy: number; w: number; h: number }
  >();
  private plateShown = "";
  /** 12/5 글자 칸 윗변 − BitmapText 윗변 (줄, 배율 1 — 글자 yOffset). 판 높이 계산(padBelow·padAbove)에 쓴다 */
  private cellOff = -1;
  /** 지금 보이는 칭호 id (늦게 온 깊이 칭호 이름이 다른 칭호를 덮지 않게) */
  private shownId = "";

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: GlyphAtlas,
    private depth: number,
    private readonly reduced: boolean,
  ) {
    this.text = scene.add
      .bitmapText(0, 0, FONT_KEY, "", FONT_PX)
      .setOrigin(0.5, 1)
      .setDepth(depth);
  }

  /** 칭호 바꾸기 (같으면 그대로). 12/5 동~신화는 v2 칭호 판, 셀렉트숍·매니저는 예전 모양 */
  set(t: TitleDef): void {
    // 12/7 평생 소각 칭호: 불타는 판 (lib/burnTitle)
    const bn = burnOf(t.id);
    if (bn) {
      this.setBurn(bn.tier);
      return;
    }
    // 12/5 심해 깊이 1위 「지난주 심해 ○○m」: 이름의 기록을 아직 모르면 한 번 읽고 다시 그린다 (정의 이름이 그 자리에서 바뀐다)
    this.shownId = t.id;
    // 12/6 칭호 모습 (lib/titleLook — 옛 칭호 색·날개 복원 · 주간 1위 화려하게)
    if (t.id === DEPTH_TITLE_ID)
      void ensureDepthTitleName().then(
        () =>
          this.shownId === t.id &&
          this.text.active &&
          this.applyV2(
            t.name,
            t.grade as PlateGrade,
            titleFrame(t),
            titleDexMark(t),
            titleRare(t),
            titleLook(t),
          ),
      );
    const style = TITLE_STYLE[t.id];
    if (style || t.grade === "manager") {
      this.apply(`「${t.name}」`, style ?? t.grade);
      return;
    }
    this.applyV2(
      t.name,
      t.grade,
      titleFrame(t),
      titleDexMark(t),
      titleRare(t),
      titleLook(t),
    );
  }

  /**
   * 12/7 평생 소각 칭호: 불타는 판 (lib/burnTitle — set()이 소각 칭호면 부른다).
   * 판·불·글자는 한 텍스처로 굽고 차례 장만 바꿔 보인다 (v2 판과 같은 자리 잡기 — 화면 1px = 텍스처 1px, snapPlate)
   */
  private setBurn(tier: number): void {
    const d = burnDef(tier);
    if (!d) return;
    this.shownId = d.id;
    const halo = burnSpec(d.tier).halo;
    const look: TitleLook = {
      plate: "mythic",
      text: "mythic",
      flow: false,
      crestTint: false,
      wings: false,
      fx: { halo, sparks: "none", nSparks: 0, sparkTints: [] },
      fxUp: 0,
      fxDown: 0,
      now: false,
    };
    this.applyV2(d.name, "mythic", "hunt", false, null, look, d.tier);
  }

  /** 12/5 v2 칭호 판 (글자 + 판 텍스처 + 전설·신화 빛무리·반짝이) */
  private applyV2(
    label: string,
    grade: PlateGrade,
    frame: TitleFrame,
    dex: boolean,
    rare: TitleRare | null,
    look: TitleLook,
    burn?: BurnTier,
  ): void {
    const v = this.v2;
    if (
      v &&
      v.burn === burn &&
      label === this.text.text &&
      v.grade === grade &&
      v.frame === frame &&
      v.dex === dex &&
      v.rare === rare &&
      v.look.plate === look.plate &&
      v.look.text === look.text &&
      v.look.flow === look.flow &&
      v.look.crestTint === look.crestTint &&
      v.look.wings === look.wings
    )
      return;
    // 예전 모양 장식은 치운다
    this.orn?.destroy();
    this.orn = null;
    this.ornGrade = null;
    this.clearBulbs();
    this.releasePlates();
    this.atlas.ensure(label);
    this.text.setText(label);
    this.text.setTint(0xffffff);
    this.grade = grade;
    this.step = -1;
    const ink = this.atlas.measure(label);
    // 판 가운데 줄 = 이 글자들 잉크 위·아래 줄의 가운데 (시안 (i0 + i1) // 2 — 글자 칸 윗변 기준)
    const [i0, i1] = this.atlas.inkSpan(label);
    this.v2 = {
      frame,
      grade,
      dex,
      rare,
      ink,
      box: burn ? burnBox(burn, ink) : plateBox(frame, ink, dex, rare),
      mid: Math.floor((i0 + i1) / 2),
      look,
      burn,
    };
    if (this.text.text.length) {
      const [tl, tr, bl, br] = toneTints(look.text, 1, 0, true)[0];
      this.text.setCharacterTint(0, -1, false, tl, tr, bl, br);
    }
    // 반짝이·빛무리 (lib/titleLook): 신화 = 판 안에서 오르는 무지개 입자 · 전설 = 둘레를 도는 반짝 · 옛 신화 = 금가루 · 주간 1위 = 둘레를 도는 반짝 둘
    const fx = look.fx;
    const nSparks = fx.nSparks;
    while (this.sparks.length > nSparks) this.sparks.pop()!.destroy();
    while (this.sparks.length < nSparks)
      this.sparks.push(
        this.scene.add
          .image(0, 0, TEX.spark)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(this.depth + 0.01)
          .setVisible(false),
      );
    this.sparks.forEach((sp, i) => {
      if (sp.texture.key !== TEX.spark) sp.setTexture(TEX.spark);
      sp.setTint(
        fx.sparkTints[i % Math.max(1, fx.sparkTints.length)] ?? 0xffffff,
      );
    });
    const wantHalo = fx.halo !== 0;
    if (wantHalo && !this.halo)
      this.halo = this.scene.add
        .image(0, 0, TEX.glow)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(this.depth - 0.02)
        .setVisible(false);
    if (!wantHalo && this.halo) {
      this.halo.destroy();
      this.halo = null;
    }
    this.halo?.setTint(fx.halo);
    this.plate ??= snapPlate(
      this.scene.add
        .image(0, 0, "__WHITE")
        .setDepth(this.depth - 0.01)
        .setVisible(false),
    );
  }

  /** 빌린 판 텍스처를 모두 돌려준다 */
  private releasePlates(): void {
    for (const k of this.plateKeys.keys()) releaseBaked(this.scene, k);
    this.plateKeys.clear();
    this.plateShown = "";
  }

  /** v2 판을 치운다 (예전 모양으로 바뀔 때) */
  private clearV2(): void {
    if (!this.v2 && !this.plate) return;
    this.v2 = null;
    this.releasePlates();
    this.plate?.destroy();
    this.plate = null;
  }

  private apply(label: string, grade: ViewGrade): void {
    if (label === this.text.text && grade === this.grade && !this.v2) return;
    this.clearV2();
    this.atlas.ensure(label);
    this.text.setText(label);
    if (this.text.text.length) this.text.setCharacterTint(0, -1);
    this.grade = grade;
    this.text.setTint(TINT[grade]);
    this.step = -1;
    // 장식: 등급에 맞게 만들거나 치운다
    const nSparks =
      grade === "silver"
        ? 1
        : grade === "gold" ||
            grade === "staff" ||
            grade === "manager" ||
            grade === "runway"
          ? 2
          : grade === "legend"
            ? 3
            : grade === "mythic"
              ? MYTHIC_DUST
              : grade === "powder"
                ? POWDER_SNOW
                : grade === "lounge"
                  ? LOUNGE_BUBBLES
                  : grade === "yacht"
                    ? YACHT_GLINTS
                    : grade === "vip"
                      ? VIP_SPARKS
                      : 0;
    while (this.sparks.length > nSparks) this.sparks.pop()!.destroy();
    while (this.sparks.length < nSparks)
      this.sparks.push(
        this.scene.add
          .image(0, 0, TEX.spark)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(this.depth + 0.01)
          .setVisible(false),
      );
    // 운영자 반짝이는 금·보라 번갈아 (다른 등급은 흰빛)
    // 신화 금가루는 진한 금·밝은 금 번갈아
    // 매니저 반짝이는 민트·크림 번갈아
    this.sparks.forEach((sp, i) =>
      grade === "staff"
        ? sp.setTint(i % 2 ? 0xc9a2ff : 0xffe08a)
        : grade === "mythic"
          ? sp.setTint(i % 2 ? 0xffc24a : 0xfff0b0)
          : grade === "manager"
            ? sp.setTint(i % 2 ? 0x6ff4cc : 0xfff4d8)
            : grade === "powder"
              ? sp.setTint(i % 2 ? 0xcfe8ff : 0xffffff)
              : grade === "runway"
                ? sp.setTint(i ? 0xfff6e0 : 0xffffff)
                : grade === "lounge"
                  ? sp.setTint(0xfff6d0)
                  : grade === "yacht"
                    ? sp.setTint(i % 2 ? 0xffffff : 0xffe08a)
                    : grade === "vip"
                      ? sp.setTint(
                          i < 4 ? 0xe8f6ff : i < 6 ? 0xfff0b0 : 0xffffff,
                        )
                      : sp.clearTint(),
    );
    // 레드카펫 마키 둘째 반짝이는 플래시 빛무리 (spark 대신 glow 그림)
    if (grade === "runway" && this.sparks[1])
      this.sparks[1].setTexture(TEX.glow);
    else
      for (const sp of this.sparks)
        if (sp.texture.key !== TEX.spark) sp.setTexture(TEX.spark);
    const wantOrn =
      grade === "gold" ||
      grade === "legend" ||
      grade === "staff" ||
      grade === "mythic" ||
      grade === "manager" ||
      isSelectStyle(grade);
    if (wantOrn && !this.orn) {
      this.orn = new BakedShape(this.scene, this.depth - 0.01);
      this.ornGrade = null;
    }
    if (!wantOrn && this.orn) {
      this.orn.destroy();
      this.orn = null;
    }
    if (!PHASES[grade]) this.clearBulbs();
    const wantHalo =
      grade === "legend" ||
      grade === "staff" ||
      grade === "mythic" ||
      grade === "manager" ||
      isSelectStyle(grade);
    if (wantHalo && !this.halo)
      this.halo = this.scene.add
        .image(0, 0, TEX.glow)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(this.depth - 0.02)
        .setVisible(false);
    if (!wantHalo && this.halo) {
      this.halo.destroy();
      this.halo = null;
    }
    this.halo?.setTint(
      grade === "staff"
        ? 0xa070ff
        : grade === "mythic"
          ? 0xffb838
          : grade === "manager"
            ? 0x30d8a8
            : grade === "runway"
              ? 0xff6a5a
              : grade === "powder"
                ? 0x6ac8ff
                : grade === "lounge"
                  ? 0xffc870
                  : grade === "yacht"
                    ? 0x6ac0ff
                    : grade === "vip"
                      ? 0xffd060
                      : 0xfff0c0,
    );
  }

  private clearBulbs(): void {
    for (const b of this.bulbs) b.destroy();
    this.bulbs = [];
    this.bulbKey = "";
  }

  /** 11/21 폰 사냥 HUD: 이름표와 함께 피해 숫자 위로 올린다 (장식·반짝이·후광도 같은 순서 그대로) */
  setDepth(d: number): void {
    if (d === this.depth) return;
    this.depth = d;
    this.text.setDepth(d);
    for (const sp of this.sparks) sp.setDepth(d + 0.01);
    this.orn?.img.setDepth(d - 0.01);
    for (const b of this.bulbs) b.img.setDepth(d + this.phaseDepth());
    this.halo?.setDepth(d - 0.02);
    this.plate?.setDepth(d - 0.01);
  }

  get height(): number {
    return this.text.height;
  }

  /** 12/5 v2 칭호 판인지 (이름표와의 간격을 판 아래 끝 기준으로 — AvatarView) */
  get isPlate(): boolean {
    return this.v2 !== null;
  }

  /** 글자 잉크 높이 (화면 px) */
  private inkPx(): number {
    const pad = this.atlas.inkPad;
    const sy = this.text.scaleY || 1;
    return Math.max(
      1,
      Math.round(this.text.height / sy) - pad.top - pad.bottom,
    );
  }

  /** 12/5 글자 잉크 아래 끝에서 판 아래 끝까지 (화면 px — 갈래마다 다르다: 흙더미·고드름·책갈피 …). 예전 모양은 padY */
  get padBelow(): number {
    const v = this.v2;
    if (!v) return this.padY;
    // 판 아래 끝(외곽선 줄 포함) − 잉크 아래 끝 (AvatarView가 보는 잉크 아래 끝 = 글자 칸 아래 − inkPad.bottom)
    const hp = this.inkPx() + this.atlas.inkPad.top + this.atlas.inkPad.bottom;
    return (
      Math.max(
        0,
        this.cellOff + v.mid + v.box.y1 + 1 - (hp - this.atlas.inkPad.bottom),
      ) + v.look.fxDown
    );
  }

  /** 12/5 글자 잉크 위 끝에서 판 맨 위(지붕·김·희귀 휘장 포함)까지 (화면 px). 예전 모양은 padY */
  get padAbove(): number {
    const v = this.v2;
    // 잉크 위 끝(AvatarView가 보는 글자 칸 위 + inkPad.top) − 판 맨 위
    return v
      ? Math.max(
          0,
          this.atlas.inkPad.top - (this.cellOff + v.mid + v.box.top),
        ) + v.look.fxUp
      : this.padY;
  }

  /** 겹침 풀기용 폭 (월드) */
  spanWidth(sc: number): number {
    const v = this.v2;
    // 12/6 주간 1위·옛 전설 판은 양옆 날개만큼 넓다
    return v
      ? Math.max(
          this.text.width,
          (v.box.x1 -
            v.box.x0 +
            1 +
            (v.look.plate === "race"
              ? 2 * RACE_WING_W + 4
              : v.look.wings
                ? 2 * LEGEND_WING_W + 4
                : 0)) *
            sc,
        )
      : this.text.width + 8 * sc;
  }

  /** 글자 위아래로 장식이 차지하는 높이 (화면 px): 금 등급 테두리판 줄 — 이름표·배지와의 간격에 더한다 */
  get padY(): number {
    return this.grade === "gold"
      ? 3
      : this.grade === "runway"
        ? 6
        : this.grade === "powder" || this.grade === "lounge"
          ? 7
          : this.grade === "yacht"
            ? 8
            : this.grade === "vip"
              ? 10
              : 0;
  }

  /** 움직이는 조각의 depth (VIP 햇살은 판 뒤, 나머지는 판 위) */
  private phaseDepth(): number {
    return this.grade === "vip" ? -0.015 : -0.005;
  }

  /** 글자 아래 가운데를 (x, bottom)에 놓고 장식을 맞춘다 (보이는 아바타만 매 프레임) */
  place(
    x: number,
    bottom: number,
    sc: number,
    vis: boolean,
    alpha: number,
    now: number,
  ): void {
    const t = this.text;
    // 12/5 v2 판: 글자 자리를 화면 정수 픽셀에 맞춘다. 폰 줌 3.5에서는 자리가 화면 x.5 px에 떨어져 글자(꼭짓점 반올림)와 판(같은 반올림)이
    //  부동소수 오차로 서로 다른 쪽으로 반올림돼 글자가 판보다 1px 위·아래로 어긋났다 (새싹 그림과 같은 방법 — AvatarView placeSprout)
    if (this.v2) {
      const cam = this.scene.cameras.main;
      const z = cam.zoom;
      if (z > 0) {
        const wv = cam.worldView;
        x = Math.round((x - wv.x) * z) / z + wv.x;
        bottom = Math.round((bottom - wv.y) * z) / z + wv.y;
      }
    }

    if (t.scaleX !== sc) t.setScale(sc);
    t.setPosition(x, bottom).setAlpha(alpha).setVisible(vis);
    const w = t.width;
    const h = t.height;
    // 보이는 글자 높이와 그 가운데 (글자 칸 위아래 빈 줄을 뺀다 — GlyphAtlas inkPad)
    const pad = this.atlas.inkPad;
    const inkH = Math.max(sc, h - (pad.top + pad.bottom) * sc);
    const midY = bottom - pad.bottom * sc - inkH / 2;

    // 12/5 v2 칭호 판: 판 텍스처(차례) + 글자 색 + 빛무리 + 반짝이. 판 가운데 줄 = 이 글자들 잉크 가운데 줄 (글자 칸 윗변 + mid)
    if (this.v2) {
      // 글자 칸 윗변은 Phaser가 놓는 자리 그대로 (글자 y = yOffset(−PAD) − 표시 기준점) — BitmapText 높이(줄 높이)로 어림하면 한 줄 어긋난다
      const ch = t.getTextBounds(false).characters[0];
      if (ch) this.cellOff = Math.round(ch.y - t.displayOriginY + h / sc);
      const cellTop = bottom - h + this.cellOff * sc;
      this.placeV2(x, cellTop + this.v2.mid * sc, sc, vis, alpha, now);
      return;
    }

    // 전설: 무지개가 글자를 따라 흐른다 (정해진 간격마다만 다시 칠한다)
    if (this.grade === "legend" && vis) {
      const step = this.reduced ? 0 : Math.floor(now / ANIM_STEP_MS);
      if (step !== this.step) {
        this.step = step;
        const n = t.text.length;
        const e = fillEdgeColors(
          this.edges,
          LEGEND_BAND,
          n,
          this.reduced ? 0 : now / RAINBOW_MS,
          0.7,
        );
        for (let i = 0; i < n; i++)
          t.setCharacterTint(i, 1, false, e[i], e[i + 1], e[i], e[i + 1]);
      }
    }
    // 운영자: 금속빛 글자에 흰 반짝임이 왼쪽에서 오른쪽으로 지나간다 (움직임 줄이기면 반짝임 없이)
    if (this.grade === "staff" && vis) {
      const step = this.reduced ? 0 : Math.floor(now / ANIM_STEP_MS);
      if (step !== this.step) {
        this.step = step;
        const n = t.text.length;
        const g = this.reduced
          ? -99
          : ((now % STAFF_GLINT_MS) / STAFF_GLINT_MS) * (n + 6) - 3;
        for (let i = 0; i < n; i++) {
          if (i === 0 || i === n - 1) {
            t.setCharacterTint(
              i,
              1,
              false,
              STAFF_BRACKET,
              STAFF_BRACKET,
              STAFF_BRACKET,
              STAFF_BRACKET,
            );
            continue;
          }
          const d = Math.abs(i - g);
          const top = d < 0.8 ? STAFF_GLINT_TOP : STAFF_TOP;
          const bot =
            d < 0.8 ? STAFF_GLINT_BOT : d < 1.6 ? 0xffd27a : STAFF_BOT;
          t.setCharacterTint(i, 1, false, top, top, bot, bot);
        }
      }
    }

    // 매니저: 민트 글자에 크림빛 반짝임이 천천히 지나간다 (움직임 줄이기면 반짝임 없이)
    if (this.grade === "manager" && vis) {
      const step = this.reduced ? 0 : Math.floor(now / ANIM_STEP_MS);
      if (step !== this.step) {
        this.step = step;
        const n = t.text.length;
        const g = this.reduced
          ? -99
          : ((now % MGR_GLINT_MS) / MGR_GLINT_MS) * (n + 6) - 3;
        for (let i = 0; i < n; i++) {
          if (i === 0 || i === n - 1) {
            t.setCharacterTint(
              i,
              1,
              false,
              MGR_BRACKET,
              MGR_BRACKET,
              MGR_BRACKET,
              MGR_BRACKET,
            );
            continue;
          }
          const d = Math.abs(i - g);
          const top = d < 0.8 ? 0xffffff : MGR_TOP;
          const bot = d < 0.8 ? 0xfff2cc : d < 1.6 ? 0x7ae8c8 : MGR_BOT;
          t.setCharacterTint(i, 1, false, top, top, bot, bot);
        }
      }
    }

    // 신화: 흰금빛 글자를 넓은 빛줄기가 천천히 지나간다 (움직임 줄이기면 멈춘 금빛)
    if (this.grade === "mythic" && vis) {
      const step = this.reduced ? 0 : Math.floor(now / ANIM_STEP_MS);
      if (step !== this.step) {
        this.step = step;
        const n = t.text.length;
        const band = this.reduced
          ? -99
          : ((now % MYTHIC_FLOW_MS) / MYTHIC_FLOW_MS) * (n + 8) - 4;
        for (let i = 0; i < n; i++) {
          if (i === 0 || i === n - 1) {
            t.setCharacterTint(
              i,
              1,
              false,
              MYTHIC_BRACKET,
              MYTHIC_BRACKET,
              MYTHIC_BRACKET,
              MYTHIC_BRACKET,
            );
            continue;
          }
          const d = Math.abs(i - band);
          const top = d < 1.2 ? 0xffffff : d < 2.4 ? 0xfffae6 : MYTHIC_TOP;
          const bot = d < 1.2 ? 0xfff2c0 : d < 2.4 ? 0xf6cc6a : MYTHIC_BOT;
          t.setCharacterTint(i, 1, false, top, top, bot, bot);
        }
      }
    }

    // 11/28 셀렉트숍: 금속빛 글자에 흰 빛줄기가 지나간다 (「」는 따로 색, 움직임 줄이기면 빛줄기 없이)
    if (isSelectStyle(this.grade) && vis) {
      const step = this.reduced ? 0 : Math.floor(now / ANIM_STEP_MS);
      if (step !== this.step) {
        this.step = step;
        const c = SELECT_TEXT[this.grade];
        const n = t.text.length;
        const g = this.reduced ? -99 : ((now % c.ms) / c.ms) * (n + 8) - 4;
        for (let i = 0; i < n; i++) {
          if (i === 0 || i === n - 1) {
            t.setCharacterTint(
              i,
              1,
              false,
              c.bracket,
              c.bracket,
              c.bracket,
              c.bracket,
            );
            continue;
          }
          const d = Math.abs(i - g);
          const top =
            d < 1.2 ? c.hiTop : d < 2.4 ? mixRgb(c.hiTop, c.top, 0.5) : c.top;
          const bot =
            d < 1.2 ? c.hiBot : d < 2.4 ? mixRgb(c.hiBot, c.bot, 0.5) : c.bot;
          t.setCharacterTint(i, 1, false, top, top, bot, bot);
        }
      }
    }

    if (this.orn) {
      if (vis) {
        // 화면 px 단위로 굽는다 (글자 폭·높이가 같으면 줌과 상관없이 같은 텍스처)
        const wp = Math.round(w / sc);
        const hp = Math.round(inkH / sc);
        const grade = this.grade;
        if (wp !== this.ornW || hp !== this.ornH || grade !== this.ornGrade) {
          this.ornW = wp;
          this.ornH = hp;
          this.ornGrade = grade;
          this.orn.show(
            `to|${grade}|${wp}|${hp}`,
            ornamentBounds(wp, hp, wideOrn(grade)),
            (g) => drawOrnaments(g, grade, wp, hp, 1),
          );
        }
        this.orn.place(x, midY, sc, alpha);
      }
      this.orn.setVisible(vis);
    }

    // 11/28 레드카펫 마키 전구: 켜진 차례 세 장을 한 번 구워 두고 지금 차례만 보인다 (11/29 2차 촛불·로프·햇살도 같은 방법)
    const phases = PHASES[this.grade];
    if (phases) {
      const [np, ms] = phases;
      const grade = this.grade;
      const wp = Math.round(w / sc);
      const hp = Math.round(inkH / sc);
      const key = `${grade}|${wp}|${hp}`;
      if (key !== this.bulbKey) {
        this.clearBulbs();
        this.bulbKey = key;
        for (let p = 0; p < np; p++) {
          const b = new BakedShape(this.scene, this.depth + this.phaseDepth());
          b.show(
            `to|${grade}Phase|${wp}|${hp}|${p}`,
            ornamentBounds(wp, hp, wideOrn(grade)),
            (g) => drawPhase(g, grade, wp, hp, p),
          );
          this.bulbs.push(b);
        }
      }
      const ph = this.reduced ? 0 : Math.floor(now / ms) % np;
      this.bulbs.forEach((b, p) => {
        if (vis && p === ph) b.place(x, midY, sc, alpha);
        b.setVisible(vis && p === ph);
      });
    }

    if (this.halo) {
      const breathe = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now / 1100);
      const staff = this.grade === "staff";
      const mythic = this.grade === "mythic";
      const sel = isSelectStyle(this.grade);
      this.halo
        .setPosition(x, midY)
        .setDisplaySize(
          w +
            (staff
              ? 30
              : mythic
                ? 34
                : this.grade === "vip"
                  ? 64
                  : sel
                    ? 46
                    : 40) *
              sc,
          inkH +
            (staff
              ? 14
              : mythic
                ? 16
                : this.grade === "vip"
                  ? 34
                  : sel
                    ? 24
                    : 18) *
              sc,
        )
        .setAlpha(
          alpha *
            (staff
              ? 0.22 + 0.2 * breathe
              : mythic
                ? 0.24 + 0.18 * breathe
                : this.grade === "vip"
                  ? 0.3 + 0.16 * breathe
                  : sel
                    ? 0.2 + 0.14 * breathe
                    : 0.18 + 0.16 * breathe),
        )
        .setVisible(vis);
    }

    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!vis) {
        if (s.visible) s.setVisible(false);
        continue;
      }
      let px: number;
      let py: number;
      let a: number;
      if (this.grade === "runway") {
        // 레드카펫 마키: 판 네 모서리에서 차례로 카메라 플래시 (둘째 = 그 자리 빛무리). 움직임 줄이기면 한 모서리에 은은히
        const hw = w / 2 + 7 * sc;
        const hh = inkH / 2 + 5 * sc;
        const corner = this.reduced ? 0 : Math.floor(now / (FLASH_MS / 4)) % 4;
        const k = this.reduced ? 0.5 : (now % (FLASH_MS / 4)) / 300;
        const [cxs, cys] = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ][corner];
        px = x + cxs * (hw + 3 * sc);
        py = midY + cys * (hh + 3 * sc);
        a = k < 1 ? 1 - k * 0.7 : 0;
        if (i === 0)
          s.setPosition(Math.round(px), Math.round(py))
            .setScale(sc * (1.1 + 0.5 * a))
            .setAlpha(alpha * a)
            .setVisible(a > 0);
        else
          s.setPosition(Math.round(px), Math.round(py))
            .setDisplaySize(16 * sc, 16 * sc)
            .setAlpha(alpha * a * 0.6)
            .setVisible(a > 0);
        continue;
      }
      if (this.grade === "powder") {
        // 눈 덮인 얼음판: 판 둘레로 눈 여섯이 천천히 흩날려 내려온다
        const n = this.sparks.length;
        const u = this.reduced
          ? (i + 0.5) / n
          : (now / POWDER_SNOW_MS + i / n) % 1;
        px =
          x +
          (((i * 0.37) % 1) - 0.5) * (w + 40 * sc) +
          (this.reduced ? 0 : Math.sin(now / 500 + i) * 3 * sc);
        py = midY - 16 * sc + u * 34 * sc;
        a = this.reduced ? 0.6 : Math.sin(u * Math.PI);
        s.setPosition(Math.round(px), Math.round(py))
          .setScale(sc * (0.45 + 0.25 * a))
          .setAlpha(alpha * a)
          .setVisible(a > 0.02);
        continue;
      }
      if (this.grade === "lounge") {
        // VIP 라운지: 판 양끝 금 받침에서 샴페인 기포가 보글보글 올라간다 (양쪽 둘씩)
        const side = i < 2 ? -1 : 1;
        const u = this.reduced
          ? 0.4 + (i % 2) * 0.3
          : (now / 1400 + (i % 2) / 2 + (side > 0 ? 0.25 : 0)) % 1;
        px =
          x +
          side * (w / 2 + 14 * sc) +
          (this.reduced ? 0 : Math.sin(now / 300 + i * 2) * 1.3 * sc);
        py = midY + (6 - u * 16) * sc;
        a = this.reduced ? 0.7 : Math.sin(u * Math.PI);
        s.setPosition(Math.round(px), Math.round(py))
          .setScale(sc * (0.3 + 0.2 * a))
          .setAlpha(alpha * a)
          .setVisible(a > 0.02);
        continue;
      }
      if (this.grade === "yacht") {
        // 요트 클럽 회원: 판 아래 물결 위에서 금빛·흰 윤슬이 번갈아 반짝
        const cyc = 1800;
        const t0 = this.reduced ? i * 600 : now + i * 600;
        const k = (t0 % cyc) / cyc;
        const n = Math.floor(t0 / cyc);
        px =
          x + (((((i * 0.41 + n * 0.37) % 1) + 1) % 1) - 0.5) * (w + 14 * sc);
        py = midY + inkH / 2 + 9 * sc;
        a = this.reduced ? 0.6 : Math.sin(k * Math.PI);
        s.setPosition(Math.round(px), Math.round(py))
          .setScale(sc * (0.4 + 0.4 * a))
          .setAlpha(alpha * a)
          .setVisible(a > 0.02);
        continue;
      }
      if (this.grade === "vip") {
        // 셀렉트숍 VIP: 모서리 다이아 넷이 차례로 반짝 · 금빛 둘이 판 둘레를 돈다 · 왕관 보석 넷을 반짝이 하나가 차례로
        const hw = w / 2 + 9 * sc;
        const hh = inkH / 2 + 6 * sc;
        if (i < 4) {
          const k = this.reduced
            ? i === 0
              ? 0.3
              : 1
            : ((now + i * 500) % 2000) / 500;
          const cx = i === 0 || i === 3 ? -1 : 1;
          const cy = i < 2 ? -1 : 1;
          px = x + cx * (hw + 3 * sc);
          py = midY + cy * (hh + 3 * sc);
          a = k < 1 ? 1 - k * 0.5 : 0;
          s.setPosition(Math.round(px), Math.round(py))
            .setScale(sc * (0.8 + 0.6 * a))
            .setAlpha(alpha * a)
            .setVisible(a > 0.02);
          continue;
        }
        if (i < 6) {
          const ang = (this.reduced ? 0 : now / 1500) + (i - 4) * Math.PI;
          px = x + Math.cos(ang) * (hw + 10 * sc);
          py = midY + Math.sin(ang) * (hh + 5 * sc);
          a = this.reduced ? 0.8 : 0.6 + 0.4 * Math.sin(now / 240 + i);
        } else {
          const gi = this.reduced ? 0 : Math.floor(now / 450) % 4;
          px = x + [-4, -1, 2, 5][gi] * sc;
          py = midY - hh - 6 * sc;
          a = 0.9;
        }
        s.setPosition(Math.round(px), Math.round(py))
          .setScale(sc * (0.6 + 0.4 * a))
          .setAlpha(alpha * a)
          .setVisible(true);
        continue;
      }
      if (this.grade === "mythic") {
        // 금가루: 글자 위쪽 여기저기서 생겨 천천히 흩날리며 내려앉는다 (가루마다 자리·때가 다르다)
        const n = this.sparks.length;
        const t0 = this.reduced ? i / n : now / MYTHIC_DUST_MS + i / n;
        const u = t0 - Math.floor(t0);
        const cyc = Math.floor(t0);
        const rx = (((i * 0.37 + cyc * 0.61) % 1) + 1) % 1;
        px =
          x -
          w / 2 -
          4 * sc +
          rx * (w + 8 * sc) +
          Math.sin(now / 520 + i) * 2 * sc;
        py = bottom - h - 2 * sc + u * (h + 8 * sc);
        a = this.reduced ? 0.6 : Math.sin(u * Math.PI) * 0.9;
        s.setPosition(Math.round(px), Math.round(py))
          .setScale(sc * (0.35 + 0.3 * a))
          .setAlpha(alpha * a)
          .setVisible(true);
        continue;
      } else if (this.grade === "silver") {
        // 끝에서 가끔 반짝
        const u = this.reduced ? 0.5 : (now % 1800) / 1800;
        px = x + w / 2 - 2 * sc;
        py = bottom - h + 2 * sc;
        a = this.reduced ? 0.7 : u < 0.3 ? Math.sin((u / 0.3) * Math.PI) : 0;
      } else {
        // 둘레를 천천히 돈다 (타원)
        const ang =
          (this.reduced ? 0 : now / 1400) +
          (i * Math.PI * 2) / this.sparks.length;
        px =
          x +
          Math.cos(ang) *
            (w / 2 +
              (this.grade === "staff"
                ? 12
                : this.grade === "manager"
                  ? 15
                  : 6) *
                sc);
        py = midY + Math.sin(ang) * (h / 2 + 1 * sc);
        a = this.reduced ? 0.8 : 0.55 + 0.45 * Math.sin(now / 260 + i * 2);
      }
      s.setPosition(Math.round(px), Math.round(py))
        .setScale(sc * (0.6 + 0.4 * a))
        .setAlpha(alpha * a)
        .setVisible(true);
    }
  }

  /** 12/5 v2 판 자리 잡기 (원점 = 글자 잉크 가운데) */
  private placeV2(
    x: number,
    midY: number,
    sc: number,
    vis: boolean,
    alpha: number,
    now: number,
  ): void {
    const v = this.v2!;
    const t = this.text;
    const still = this.reduced;
    // 글자는 판 텍스처에 같이 구워 있다 — BitmapText는 자리·크기 재기에만 쓰고 그리지 않는다
    if (t.visible) t.setVisible(false);
    const img = this.plate;
    if (img) {
      if (vis) {
        const look = v.look;
        const burn = v.burn;
        const motion = burn ? burnMotion(burn) : toneMotion(look.text);
        const phases = still ? 1 : motion.phases;
        const p =
          phases > 1 ? Math.floor(now / (motion.ms / phases)) % phases : 0;
        // 12/5 글자도 판과 한 텍스처로 굽는다 (같은 칭호 이름·모양·등급이면 아바타끼리 같이 쓴다)
        const label = this.text.text;
        if (burn) {
          // 12/7 소각 칭호 시안: 불타는 판 차례 장 (처음 보일 때 굽고 같은 칭호끼리 같이 쓴다)
          const k = `${burnKey(burn, v.ink, p)}|${label}`;
          let e = this.plateKeys.get(k);
          if (!e) {
            const atlas = this.atlas;
            e = acquireBakedPixels(this.scene, k, () => {
              const d = drawBurnPlate({
                tier: burn,
                ink: v.ink,
                u: p / motion.phases,
                still,
              });
              drawTextLayer(
                d.canvas,
                atlas.glyphMasks(label),
                burnTints(burn, label.length, p / motion.phases, still),
              );
              return {
                w: d.canvas.w,
                h: d.canvas.h,
                ox: d.canvas.ox,
                oy: d.canvas.oy,
                data: d.canvas.bytes(),
              };
            });
            this.plateKeys.set(k, e);
          }
          this.showPlate(img, k, e, x, midY, sc, alpha);
        } else {
          const lk = look.now
            ? ""
            : `|${look.text}|${look.flow ? 1 : 0}|${look.crestTint ? 1 : 0}|${look.wings ? 1 : 0}`;
          const k = `${plateKey({ ...v, grade: look.plate }, still && phases === 1 && motion.phases > 1 ? -1 : p)}${lk}|${label}`;
          let e = this.plateKeys.get(k);
          if (!e) {
            // 같은 판을 다른 아바타가 이미 구웠으면 빌리고, 처음이면 지금 굽는다
            const isStill = still || motion.phases === 1;
            const tp =
              (motion.ms * Math.max(0, p)) / Math.max(1, motion.phases);
            const pr = {
              frame: v.frame,
              grade: look.plate,
              flow: look.flow,
              crestTint: look.crestTint,
              wings: look.wings,
              ink: v.ink,
              dex: v.dex,
              rare: v.rare,
              t: tp,
              still: isStill,
            };
            const atlas = this.atlas;
            e = acquireBakedPixels(this.scene, k, () => {
              const d = drawPlate({ ...pr, pad: 2 });
              // 글자 색: 전설 빛줄기는 판 빛줄기와 같은 한 바퀴(2.8초), 신화 무지개는 판 흐름 한 바퀴(2.4초)에 맞춰 한 바퀴
              const n = label.length;
              const tt =
                look.now && v.grade === "mythic"
                  ? (tp * MYTHIC_TEXT_MS) / PLATE_MYTHIC_MS
                  : tp;
              drawTextLayer(
                d.canvas,
                atlas.glyphMasks(label),
                toneTints(look.text, n, tt, isStill),
              );
              return {
                w: d.canvas.w,
                h: d.canvas.h,
                ox: d.canvas.ox,
                oy: d.canvas.oy,
                data: d.canvas.bytes(),
              };
            });
            this.plateKeys.set(k, e);
          }
          this.showPlate(img, k, e, x, midY, sc, alpha);
        }
      }
      if (img.visible !== vis) img.setVisible(vis);
    }
    const b = v.box;
    const lk = v.look;
    if (this.halo) {
      // 12/6 빛무리는 판 위·아래로 fxUp·fxDown 안에서만 (옆으로는 넉넉히 — 이름표·1위 배지·말풍선과 겹치지 않게)
      const breathe = still ? 1 : 0.75 + 0.25 * Math.sin(now / 900);
      const race = lk.fx.sparks === "race";
      const hy = Math.min(lk.fxUp, lk.fxDown);
      this.halo
        .setPosition(x, midY + ((b.top + b.y1) / 2) * sc)
        .setDisplaySize(
          (b.x1 - b.x0 + (race ? 64 : 24)) * sc,
          (b.y1 - b.top + 2 * hy) * sc,
        )
        .setAlpha(alpha * (race ? 0.5 : v.burn ? (v.burn >= 4 ? 0.55 : 0.35) : 0.2) * breathe)
        .setVisible(vis);
    }
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!vis || still) {
        if (s.visible) s.setVisible(false);
        continue;
      }
      const [lx, ly, a, k] = this.lookSpark(i, lk, b, now);
      s.setPosition(Math.round(x + lx * sc), Math.round(midY + ly * sc))
        .setScale(sc * k)
        .setAlpha(alpha * a)
        .setVisible(a > 0.02);
    }
  }

  /** 구운 판 한 장을 보인다 (글자 잉크 가운데 = (x, midY)) */
  private showPlate(
    img: Phaser.GameObjects.Image,
    k: string,
    e: { key: string; ox: number; oy: number },
    x: number,
    midY: number,
    sc: number,
    alpha: number,
  ): void {
    if (this.plateShown !== k) {
      this.plateShown = k;
      img.setTexture(e.key);
    }
    if (img.scaleX !== sc) img.setScale(sc);
    // 12/5 글자와 같은 픽셀에: Phaser는 Image 자리를 월드 좌표에서 먼저 내림(Math.floor)하고 BitmapText는 화면 꼭짓점만 반올림한다 →
    //  판을 소수 월드 자리에 두면 줌 3~3.5에서 판이 글자보다 1~3 화면 px 위로 밀려 글자가 판 아랫테에 걸쳤다.
    //  자리는 정수 월드로 두고 남는 소수만큼을 기준점(display origin)으로 옮겨 글자와 똑같이 화면에서만 반올림되게
    const fx = Math.floor(x);
    const fy = Math.floor(midY);
    img
      .setPosition(fx, fy)
      .setDisplayOrigin(e.ox - (x - fx) / sc, e.oy - (midY - fy) / sc)
      .setAlpha(alpha);
  }

  /**
   * 12/6 반짝이 하나의 자리 (판 원점 기준 화면 px) · 세기 · 크기. 모두 판 둘레(box, 희귀 휘장 포함) 위·안에 중심을 둬서
   * 반짝이 그림(5px, 크기 ≤ 1)이 판 밖으로 나가도 3px 안 (= look.fxUp·fxDown — 칭호 자리에 더해 둔다)
   */
  private lookSpark(
    i: number,
    lk: TitleLook,
    b: PlateBox & { top: number },
    now: number,
  ): [number, number, number, number] {
    const fx = lk.fx;
    const bw = b.x1 - b.x0;
    const bh = b.y1 - b.y0;
    const around = (u: number): [number, number] => {
      const d = (((u % 1) + 1) % 1) * 2 * (bw + bh);
      return d < bw
        ? [b.x0 + d, b.y1]
        : d < bw + bh
          ? [b.x1, b.y1 - (d - bw)]
          : d < 2 * bw + bh
            ? [b.x1 - (d - bw - bh), b.y0]
            : [b.x0, b.y0 + (d - 2 * bw - bh)];
    };
    if (fx.sparks === "race") {
      // 주간 1위: 판 둘레를 마주 보고 도는 반짝 둘 (조금 빠르게, 깜빡이며)
      const [px, py] = around(now / 2400 + i / 2);
      return [px, py, 0.75 + 0.25 * Math.sin(now / 200 + i * 3), 1];
    }
    if (fx.sparks === "rise") {
      // 신화: 판 아래 끝에서 생겨 위 끝까지 오르며 사라지는 무지개 입자
      const q = now / 2400 + i / 5;
      const u = q - Math.floor(q);
      const r = (((i * 0.41 + Math.floor(q) * 0.29) % 1) + 1) % 1;
      return [
        b.x0 + r * bw,
        b.y1 - u * (b.y1 - b.top),
        Math.sin(u * Math.PI) * 0.9,
        1,
      ];
    }
    if (fx.sparks === "dust") {
      // 옛 신화 금가루: 판 안 위에서 생겨 아래로 내려앉는다
      const n = fx.nSparks;
      const q = now / 2200 + i / n;
      const u = q - Math.floor(q);
      const r = (((i * 0.37 + Math.floor(q) * 0.61) % 1) + 1) % 1;
      return [
        b.x0 + 3 + r * (bw - 6),
        b.y0 + 1 + u * (bh - 2),
        Math.sin(u * Math.PI) * 0.85,
        0.45 + 0.3 * Math.sin(u * Math.PI),
      ];
    }
    // orbit (전설): 판 둘레를 한 바퀴 도는 반짝
    const [px, py] = around(now / 3200 + i / Math.max(1, fx.nSparks));
    return [px, py, 0.8, 1];
  }

  setVisible(v: boolean): void {
    if (v) return; // 다음 place가 켠다
    this.plate?.setVisible(false);
    this.text.setVisible(false);
    this.orn?.setVisible(false);
    for (const b of this.bulbs) b.setVisible(false);
    this.halo?.setVisible(false);
    for (const s of this.sparks) s.setVisible(false);
  }

  destroy(): void {
    this.clearV2();
    this.text.destroy();
    this.orn?.destroy();
    this.orn = null;
    this.clearBulbs();
    this.halo?.destroy();
    this.halo = null;
    for (const s of this.sparks) s.destroy();
    this.sparks = [];
  }
}

/** 장식을 구울 영역 (화면 px, drawOrnaments와 같은 원점). 양옆 날개·보석·서류판과 금 등급 띠까지 넉넉히 (11/29 2차 판은 더 넓게 — 날개·햇살·신호기·샹들리에) */
function ornamentBounds(w: number, h: number, wide = false): BakeBounds {
  const half = Math.round(w / 2 + 2);
  const X = half + (wide ? 40 : 28);
  const Y = Math.ceil(h / 2) + (wide ? 26 : 14);
  return { x: -X, y: -Y, w: 2 * X, h: 2 * Y };
}

/** 장식 (원점 = 글자 가운데). 금: 금빛 테두리판(위아래 금줄) + 양옆 금빛 마름모, 전설: 양옆 날개, 운영자: 양옆 금줄 + 보랏빛 보석 */
function drawOrnaments(
  g: Phaser.GameObjects.Graphics,
  grade: ViewGrade,
  w: number,
  h: number,
  sc: number,
): void {
  const u = sc;
  const half = Math.round(w / 2 + 2 * u);
  if (grade === "runway") return drawRunwayPlate(g, w, h);
  if (grade === "powder") return drawPowderPlate(g, w, h);
  if (grade === "lounge") return drawLoungePlate(g, w, h);
  if (grade === "yacht") return drawYachtPlate(g, w, h);
  if (grade === "vip") return drawVipPlate(g, w, h);
  if (grade === "manager") {
    // 글자 쪽에서 바깥으로: 민트줄 두 가닥 → 서류판(청록 테 · 크림 종이 · 민트 글줄 · 위쪽 클립)
    for (const s of [-1, 1]) {
      const x0 = s * half;
      const len = 4 * u;
      const xa = s < 0 ? x0 - len : x0;
      g.fillStyle(0x0a0b10, 0.85).fillRect(xa - u, -2 * u, len + 2 * u, 4 * u);
      g.fillStyle(0xc8fff0, 1).fillRect(xa, -u, len, u);
      g.fillStyle(0x22b89c, 1).fillRect(xa, 0, len, u);
      const cx = x0 + s * (len + 4 * u);
      g.fillStyle(0x0a0b10, 0.9).fillRect(cx - 4 * u, -5 * u, 8 * u, 10 * u);
      g.fillStyle(0x1aa890, 1).fillRect(cx - 3 * u, -4 * u, 6 * u, 8 * u);
      g.fillStyle(0xfffaf0, 1).fillRect(cx - 2 * u, -3 * u, 4 * u, 6 * u);
      g.fillStyle(0x5fdcb8, 1)
        .fillRect(cx - 2 * u, -u, 3 * u, u)
        .fillRect(cx - 2 * u, u, 4 * u, u);
      g.fillStyle(0xd8f4ea, 1).fillRect(cx + u, -3 * u, u, u);
      g.fillStyle(0x0a0b10, 0.9).fillRect(cx - 2 * u, -6 * u, 4 * u, 2 * u);
      g.fillStyle(0x9af0dc, 1).fillRect(cx - u, -6 * u, 2 * u, 2 * u);
    }
    return;
  }
  if (grade === "mythic") {
    // 글자 쪽에서 바깥으로: 금줄 세 가닥(가운데 길게) → 금테 두른 금빛 네모 별(가운데 흰빛) → 위아래 작은 금가루 점
    for (const s of [-1, 1]) {
      const x0 = s * half;
      const len = 6 * u;
      const xa = s < 0 ? x0 - len : x0;
      g.fillStyle(0x0a0b10, 0.85).fillRect(xa - u, -3 * u, len + 2 * u, 6 * u);
      g.fillStyle(0xfff4c8, 1).fillRect(xa, -2 * u, len, u);
      g.fillStyle(0xffd04a, 1).fillRect(
        s < 0 ? xa - u : xa,
        -0.5 * u,
        len + u,
        u,
      );
      g.fillStyle(0xd08a28, 1).fillRect(xa, u, len, u);
      const cx = x0 + s * (len + 4.5 * u);
      const star = (r: number, k: number) => [
        { x: cx, y: -r },
        { x: cx + k, y: -k },
        { x: cx + r, y: 0 },
        { x: cx + k, y: k },
        { x: cx, y: r },
        { x: cx - k, y: k },
        { x: cx - r, y: 0 },
        { x: cx - k, y: -k },
      ];
      g.fillStyle(0x0a0b10, 0.9).fillPoints(star(7 * u, 2.5 * u), true);
      g.fillStyle(0xffd36a, 1).fillPoints(star(6 * u, 1.8 * u), true);
      g.fillStyle(0xfff3c0, 1).fillPoints(star(3.5 * u, 1.1 * u), true);
      g.fillStyle(0xffffff, 1).fillRect(cx - 0.5 * u, -0.5 * u, u, u);
      for (const dy of [-5, 5]) {
        const dx = cx + s * 5 * u;
        g.fillStyle(0x0a0b10, 0.8).fillRect(dx - u, dy * u - u, 2 * u, 2 * u);
        g.fillStyle(0xffe08a, 1).fillRect(dx - 0.5 * u, dy * u - 0.5 * u, u, u);
      }
    }
    return;
  }
  if (grade === "staff") {
    // 글자 쪽에서 바깥으로: 금줄 두 가닥(위 밝게) → 금테 두른 보랏빛 마름모 보석(가운데 흰 반짝) → 끝 금 구슬
    for (const s of [-1, 1]) {
      const x0 = s * half;
      const len = 5 * u;
      const xa = s < 0 ? x0 - len : x0;
      g.fillStyle(0x0a0b10, 0.85).fillRect(xa - u, -2 * u, len + 2 * u, 4 * u);
      g.fillStyle(0xfff2bd, 1).fillRect(xa, -u, len, u);
      g.fillStyle(0xd9962e, 1).fillRect(xa, 0, len, u);
      const cx = x0 + s * (len + 4 * u);
      const diamond = (r: number) => [
        { x: cx, y: -r },
        { x: cx + r, y: 0 },
        { x: cx, y: r },
        { x: cx - r, y: 0 },
      ];
      g.fillStyle(0x0a0b10, 0.9).fillPoints(diamond(6 * u), true);
      g.fillStyle(0xffd36a, 1).fillPoints(diamond(5 * u), true);
      g.fillStyle(0x6a3cc0, 1).fillPoints(diamond(3.5 * u), true);
      g.fillStyle(0xb98cff, 1).fillPoints(diamond(2.5 * u), true);
      g.fillStyle(0xf6ecff, 1).fillRect(cx - u, -u, u, u);
      const bx = cx + s * 7 * u;
      g.fillStyle(0x0a0b10, 0.85).fillRect(
        bx - 1.5 * u,
        -1.5 * u,
        3 * u,
        3 * u,
      );
      g.fillStyle(0xffe08a, 1).fillRect(bx - 0.5 * u, -0.5 * u, u, u);
    }
    return;
  }
  if (grade === "gold") {
    // 판: 어두운 금빛 바탕 + 위아래 금줄 (주간 1위 배지처럼 네모 테두리·왕관이 아니라 띠 모양)
    const ph = Math.round(h / 2 + 2 * u);
    g.fillStyle(0x2a1d08, 0.72).fillRect(-half, -ph, half * 2, ph * 2);
    g.fillStyle(0x0a0b10, 0.8)
      .fillRect(-half, -ph - 2 * u, half * 2, u)
      .fillRect(-half, ph + u, half * 2, u);
    g.fillStyle(0xffd76a, 1)
      .fillRect(-half, -ph - u, half * 2, u)
      .fillRect(-half, ph, half * 2, u);
    for (const s of [-1, 1]) {
      const cx = s * (half + 4 * u);
      const diamond = (r: number) => [
        { x: cx, y: -r },
        { x: cx + r, y: 0 },
        { x: cx, y: r },
        { x: cx - r, y: 0 },
      ];
      g.fillStyle(0x0a0b10, 0.9).fillPoints(diamond(6 * u), true);
      g.fillStyle(0xffd76a, 1).fillPoints(diamond(5 * u), true);
      g.fillStyle(0xfff6c8, 1).fillRect(cx - u, -2 * u, u, 2 * u);
    }
    return;
  }
  // 전설: 바깥쪽 위로 비스듬히 펼친 깃털 네 장 (어두운 외곽 + 흰빛·금빛 깃)
  for (const s of [-1, 1]) {
    const x0 = s * half;
    const feathers: [number, number, number, number][] = [
      [0, -2, 13, 0xffffff],
      [1, 1, 11, 0xfff3c8],
      [2, 4, 8, 0xffe08a],
      [3, 7, 5, 0xffc06a],
    ];
    for (const [k, dy, len, col] of feathers) {
      const xa = x0 + s * k * u;
      const xb = x0 + s * (k + len) * u;
      const ya = dy * u;
      const yb = ya - len * 0.45 * u;
      const quad = (grow: number) => [
        { x: xa, y: ya - grow },
        { x: xb + s * grow, y: yb - grow },
        { x: xb + s * grow, y: yb + 2 * u + grow },
        { x: xa, y: ya + 2 * u + grow },
      ];
      g.fillStyle(0x0a0b10, 0.85).fillPoints(quad(u), true);
      g.fillStyle(col, 1).fillPoints(quad(0), true);
    }
  }
}

// ── 11/28 비밀 수레 「밤의 셀렉트숍」 칭호 판 (화면 px, 원점 = 글자 가운데 — 시안 검사스크립트/코디/titles.py와 같은 그림) ──
const px1 = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  c: number,
  a = 1,
) => g.fillStyle(c, a).fillRect(x, y, 1, 1);
function mixRgb(a: number, b: number, t: number): number {
  const ch = (s: number) =>
    Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** 레드카펫 마키: 와인 벨벳 판 + 금 테 + 양끝 금 별 (전구는 drawRunwayBulbs) */
function drawRunwayPlate(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  const hw = Math.floor(w / 2) + 7;
  const hh = Math.floor(h / 2) + 5;
  const [x0, x1, y0, y1] = [-hw, hw, -hh, hh];
  g.fillStyle(0x0a0b10, 0.9).fillRect(x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 5);
  for (let y = y0; y <= y1; y++) {
    const u = (y - y0) / Math.max(1, y1 - y0);
    g.fillStyle(mixRgb(0x7a1430, 0x2e0612, u), 0.93).fillRect(
      x0,
      y,
      x1 - x0 + 1,
      1,
    );
    if (u > 0.2 && u < 0.8)
      for (let x = x0; x <= x1; x++)
        if ((x + y * 3 + 900) % 9 === 0)
          px1(
            g,
            x,
            y,
            mixRgb(mixRgb(0x7a1430, 0x2e0612, u), 0x9a2440, 0.5),
            0.93,
          );
  }
  g.fillStyle(0xffe08a, 1).fillRect(x0 - 1, y0 - 1, x1 - x0 + 3, 1);
  g.fillStyle(0xc88a20, 1).fillRect(x0 - 1, y1 + 1, x1 - x0 + 3, 1);
  g.fillStyle(0xffd060, 1).fillRect(x0 - 1, y0 - 1, 1, y1 - y0 + 3);
  g.fillStyle(0xb07818, 1).fillRect(x1 + 1, y0 - 1, 1, y1 - y0 + 3);
  // 꺼진 전구 (금 테 위 짙은 금 점 — 켜진 전구는 위에 덧그린다)
  for (const [bx, by] of runwayBulbs(w, h)) px1(g, bx, by, 0x8a5a18);
  // 양끝 금 별
  for (const s of [-1, 1]) {
    const ex = s * (hw + 7);
    for (const [r, c] of [
      [5, 0x0a0b10],
      [4, 0xffd060],
      [2, 0xfff6c8],
    ] as const) {
      g.fillStyle(c, 1)
        .fillRect(ex - r, 0, 2 * r + 1, 1)
        .fillRect(ex, -r, 1, 2 * r + 1);
      const q = r >> 1;
      for (let k = -q; k <= q; k++) {
        px1(g, ex + k, k, c);
        px1(g, ex + k, -k, c);
      }
    }
    px1(g, ex, 0, 0xffffff);
  }
}
/** 전구 자리 (위 줄 왼→오른, 아래 줄 오른→왼 — 차례로 켜지면 판 둘레를 도는 것처럼) */
function runwayBulbs(w: number, h: number): [number, number][] {
  const hw = Math.floor(w / 2) + 7;
  const hh = Math.floor(h / 2) + 5;
  const out: [number, number][] = [];
  for (let x = -hw + 1; x < hw; x += 4) out.push([x, -hh - 1]);
  for (let x = hw - 1; x > -hw; x -= 4) out.push([x, hh + 1]);
  return out;
}
/** 켜진 전구 (phase = 세 칸마다 하나가 켜지는 차례) */
function drawRunwayBulbs(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  phase: number,
): void {
  runwayBulbs(w, h).forEach(([bx, by], i) => {
    if ((i + phase) % 3) return;
    g.fillStyle(0xffd060, 0.8)
      .fillRect(bx - 1, by, 3, 1)
      .fillRect(bx, by - 1, 1, 3);
    px1(g, bx, by, 0xfffbe8);
  });
}
/** 눈 덮인 얼음판: 밤하늘 유리판 + 윗변 소복한 눈 + 아랫변 고드름 + 양끝 눈 결정 */
const FLAKE = [
  "....a....",
  ".a..a..a.",
  "..a.a.a..",
  "...aba...",
  "aaabcbaaa",
  "...aba...",
  "..a.a.a..",
  ".a..a..a.",
  "....a....",
] as const;
function drawPowderPlate(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  const hw = Math.floor(w / 2) + 6;
  const hh = Math.floor(h / 2) + 4;
  const [x0, x1, y0, y1] = [-hw, hw, -hh, hh];
  g.fillStyle(0x0a0b10, 0.9).fillRect(x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 5);
  for (let y = y0; y <= y1; y++)
    g.fillStyle(
      mixRgb(0x24487a, 0x0c1a38, (y - y0) / Math.max(1, y1 - y0)),
      0.92,
    ).fillRect(x0, y, x1 - x0 + 1, 1);
  g.fillStyle(0x9ac8f0, 1).fillRect(x0 - 1, y1 + 1, x1 - x0 + 3, 1);
  g.fillStyle(0xd8eeff, 1).fillRect(x0 - 1, y0, 1, y1 - y0 + 2);
  g.fillStyle(0x7aa8d8, 1).fillRect(x1 + 1, y0, 1, y1 - y0 + 2);
  // 윗변 소복한 눈 (봉긋봉긋, 위 테두리 짙게)
  for (let x = x0 - 2; x <= x1 + 2; x++) {
    const hgt =
      2 +
      (Math.sin(x * 0.9) > 0.2 ? 1 : 0) +
      (Math.sin(x * 0.37 + 1) > 0.6 ? 1 : 0);
    g.fillStyle(0xffffff, 1).fillRect(x, y0 - hgt + 2, 1, hgt - 1);
    px1(g, x, y0 - hgt + 1, 0xe4f2ff);
    px1(g, x, y0 - hgt, 0x0a1830, 0.82);
  }
  // 아랫변 고드름
  let i = 0;
  for (let x = x0 + 2; x < x1 - 1; x += 5, i++) {
    const ln = 2 + ((i * 7) % 3);
    g.fillStyle(0xdff4ff, 1).fillRect(x, y1 + 2, 1, ln - 1);
    px1(g, x, y1 + 1 + ln, 0xffffff);
    px1(g, x - 1, y1 + 2, 0x0a1830, 0.7);
    px1(g, x + 1, y1 + 2, 0x0a1830, 0.7);
    px1(g, x, y1 + 2 + ln, 0x0a1830, 0.7);
  }
  // 양끝 눈 결정 (짙은 테 먼저)
  for (const s of [-1, 1]) {
    const fx = s * (hw + 9);
    const on = new Set<string>();
    FLAKE.forEach((r, y) =>
      [...r].forEach((ch, x) => ch !== "." && on.add(`${x},${y}`)),
    );
    for (const k of on) {
      const [x, y] = k.split(",").map(Number);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (!on.has(`${x + dx},${y + dy}`))
          px1(g, fx + x + dx - 4, y + dy - 4, 0x0a1830, 0.88);
    }
    FLAKE.forEach((r, y) =>
      [...r].forEach(
        (ch, x) =>
          ch !== "." &&
          px1(
            g,
            fx + x - 4,
            y - 4,
            ch === "a" ? 0xbfe6ff : ch === "b" ? 0xe8f6ff : 0xffffff,
          ),
      ),
    );
  }
}

// ── 11/29 2차 판 (시안 셀렉트숍시안/2차/검사스크립트/titles2.py와 같은 그림 — 화면 px, 원점 = 글자 가운데) ──
const INK0 = 0x0a0b10;
/** 움직이는 조각 한 장: runway 전구 · lounge 촛불 · yacht 로프 꼬임·신호기·물결 · vip 판 뒤 햇살 */
function drawPhase(
  g: Phaser.GameObjects.Graphics,
  grade: ViewGrade,
  w: number,
  h: number,
  p: number,
): void {
  if (grade === "runway") return drawRunwayBulbs(g, w, h, p);
  if (grade === "lounge") return drawLoungeFlames(g, w, h, p);
  if (grade === "yacht") return drawYachtMotion(g, w, h, p);
  if (grade === "vip") return drawVipRays(g, w, h, p);
}
/** 아르데코 부채 (판 모서리): 계단식 금 살 */
function decoFan(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  sx: number,
  sy: number,
): void {
  for (let k = 0; k < 4; k++)
    for (let q = 0; q < 4 - k; q++)
      px1(g, x + sx * q, y + sy * k, (q + k) % 2 === 0 ? 0xffe08a : 0xb07818);
}
const loungeBox = (w: number, h: number) => {
  const hw = Math.floor(w / 2) + 8;
  const hh = Math.floor(h / 2) + 5;
  return { hw, hh, x0: -hw, x1: hw, y0: -hh, y1: hh };
};
/** VIP 라운지: 블랙 플럼 옻칠판 + 금 두 겹 테 + 모서리 아르데코 부채 + 판 위 작은 샹들리에(촛불은 drawLoungeFlames) + 양끝 샴페인 받침 */
function drawLoungePlate(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  const { hw, x0, x1, y0, y1 } = loungeBox(w, h);
  g.fillStyle(INK0, 0.92).fillRect(x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 5);
  for (let y = y0; y <= y1; y++) {
    const u = (y - y0) / Math.max(1, y1 - y0);
    const c = mixRgb(0x3a2442, 0x140a18, u);
    g.fillStyle(c, 0.95).fillRect(x0, y, x1 - x0 + 1, 1);
    if (u > 0.15 && u < 0.85)
      for (let x = x0; x <= x1; x++)
        if ((((x - y) % 7) + 7) % 7 === 0)
          px1(g, x, y, mixRgb(c, 0x4a3054, 0.45), 0.95);
  }
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    px1(g, x, y0 - 1, x % 4 ? 0xffe08a : 0xfff6c8);
    px1(g, x, y1 + 1, 0xc88a20);
  }
  g.fillStyle(0xffd060, 1).fillRect(x0 - 1, y0 - 1, 1, y1 - y0 + 3);
  g.fillStyle(0xb07818, 1).fillRect(x1 + 1, y0 - 1, 1, y1 - y0 + 3);
  g.fillStyle(0xf2d7a0, 0.6).fillRect(x0 + 2, y0 + 1, x1 - x0 - 3, 1);
  g.fillStyle(0xb89060, 0.6).fillRect(x0 + 2, y1 - 1, x1 - x0 - 3, 1);
  decoFan(g, x0 + 1, y0 + 2, 1, 1);
  decoFan(g, x1 - 1, y0 + 2, -1, 1);
  decoFan(g, x0 + 1, y1 - 2, 1, -1);
  decoFan(g, x1 - 1, y1 - 2, -1, -1);
  // 판 위 작은 샹들리에: 금 팔 + 초 셋 + 크리스탈 한 알 (불꽃은 drawLoungeFlames)
  const sy = y0 - 6;
  for (let x = -4; x <= 4; x++) px1(g, x, sy + 4, INK0, 0.8);
  for (let x = -3; x <= 3; x++) px1(g, x, sy + 3, 0xffd060);
  for (const x of [-3, 0, 3]) {
    px1(g, x, sy + 2, 0xfff8ee);
    px1(g, x - 1, sy + 2, INK0, 0.6);
  }
  px1(g, 0, sy + 5, 0xdff4ff);
  px1(g, 0, sy + 6, 0xffffff);
  px1(g, 0, sy - 1, 0xb07818);
  px1(g, 0, sy - 2, 0xb07818);
  // 양끝 금 잔 받침 (기포가 여기서 올라온다 — TitleView 반짝이)
  for (const s of [-1, 1]) {
    const bx = s * (hw + 6);
    g.fillStyle(INK0, 0.8).fillRect(bx - 2, 7, 5, 3);
    g.fillStyle(0xffd060, 1).fillRect(bx - 1, 7, 3, 1);
    px1(g, bx, 8, 0xb07818);
  }
}
/** 촛불 셋 깜빡 (두 장) */
function drawLoungeFlames(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  p: number,
): void {
  const { y0 } = loungeBox(w, h);
  const sy = y0 - 6;
  for (const x of [-3, 0, 3]) {
    const lit = (p + (x === 0 ? 1 : 0)) % 2 === 0;
    px1(g, x, sy, INK0, 0.6);
    px1(g, x, sy + 1, lit ? 0xfffbe0 : 0xffd86a);
    g.fillStyle(0xffe8a0, lit ? 0.35 : 0.2).fillRect(x - 1, sy, 3, 3);
  }
}
const yachtBox = (w: number, h: number) => {
  const hw = Math.floor(w / 2) + 7;
  const hh = Math.floor(h / 2) + 5;
  return { hw, hh, x0: -hw, x1: hw, y0: -hh, y1: hh };
};
/** 요트 클럽 회원: 남색 판 + 양끝 신호기 깃대 (로프 테·깃발·물결은 drawYachtMotion) */
function drawYachtPlate(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  const { hw, x0, x1, y0, y1 } = yachtBox(w, h);
  g.fillStyle(INK0, 0.9).fillRect(x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 5);
  for (let y = y0; y <= y1; y++)
    g.fillStyle(
      mixRgb(0x1e3a78, 0x0a1838, (y - y0) / Math.max(1, y1 - y0)),
      0.94,
    ).fillRect(x0, y, x1 - x0 + 1, 1);
  for (const s of [-1, 1]) {
    const px = s * (hw + 5);
    g.fillStyle(0xd8b050, 1).fillRect(px, -7, 1, 13);
    g.fillStyle(INK0, 0.6).fillRect(px + s, -7, 1, 13);
    px1(g, px, -8, 0xfff2a8);
  }
}
/** 로프 꼬임(세 칸마다 그늘이 흐른다) + 펄럭이는 삼각 신호기 + 판 아래 물결 (세 장) */
function drawYachtMotion(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  p: number,
): void {
  const { hw, x0, x1, y0, y1 } = yachtBox(w, h);
  let i = 0;
  const rope = (x: number, y: number) =>
    px1(g, x, y, (i++ + p) % 3 ? 0xffffff : 0xc8bca0);
  for (let x = x0 - 1; x <= x1 + 1; x++) rope(x, y0 - 1);
  for (let y = y0; y <= y1 + 1; y++) rope(x1 + 1, y);
  for (let x = x1; x >= x0 - 1; x--) rope(x, y1 + 1);
  for (let y = y1; y >= y0; y--) rope(x0 - 1, y);
  const wav = Math.sin((p / 3) * Math.PI * 2);
  for (const s of [-1, 1]) {
    const px = s * (hw + 5);
    [0xe03a3a, 0xffffff, 0x2a4a9a].forEach((col, k) => {
      const ln = 5 - k;
      for (let q = 0; q < ln; q++) {
        const yy = -6 + k * 2 + Math.round((wav * q) / 4);
        px1(g, px + s * (q + 1), yy, col);
        px1(
          g,
          px + s * (q + 1),
          yy + 1,
          q < ln - 1 ? col : INK0,
          q < ln - 1 ? 1 : 0.55,
        );
      }
    });
  }
  for (let x = x0 - 4; x <= x1 + 4; x++) {
    const y = y1 + 4 + Math.round(Math.sin(x / 3 + p * 2.1));
    px1(g, x, y, 0x9ad8ff, 0.8);
    px1(g, x, y + 1, 0x3a8ac0, 0.65);
  }
}
const vipBox = (w: number, h: number) => {
  const hw = Math.floor(w / 2) + 9;
  const hh = Math.floor(h / 2) + 6;
  return { hw, hh, x0: -hw, x1: hw, y0: -hh, y1: hh };
};
const VIP_GEMS = [0xff4a6a, 0x4a8aff, 0x3ad08a, 0xe8f6ff] as const;
const VIP_CROWN = [
  "..a...a...a..",
  ".aWa.aWa.aWa.",
  ".aaa.aaa.aaa.",
  "aaaaaaaaaaaaa",
  "a11a22aa33a44",
  "a11a22aa33a44",
  "aaaaaaaaaaaaa",
] as const;
/** 셀렉트숍 VIP: 금 날개 + 검정 옻칠판 + 금 두 겹 테 + 위 네 보석 왕관 + 아래 보석 펜던트 셋 (햇살은 drawVipRays — 판 뒤) */
function drawVipPlate(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  const { hw, x0, x1, y0, y1 } = vipBox(w, h);
  // 금 날개 (2칸 굵기 깃 넷, 끝 흰 반짝)
  for (const s of [-1, 1]) {
    (
      [
        [-6, 12],
        [-3, 15],
        [0, 13],
        [3, 9],
      ] as const
    ).forEach(([dy, ln], k) => {
      const slope = dy < 1 ? 0.4 : -0.08;
      for (let q = 0; q < ln; q++) {
        const x = s * (hw + 3 + q);
        const y = dy - Math.round(q * slope);
        px1(g, x, y - 1, INK0, 0.86);
        px1(g, x, y + 2, INK0, 0.86);
        px1(g, x, y, q % 4 === 0 ? 0xfff6c8 : 0xffd060);
        px1(g, x, y + 1, k % 2 === 0 ? 0xe0a030 : 0xc88a20);
      }
      const ex = s * (hw + 3 + ln);
      const ey = dy - Math.round(ln * slope);
      px1(g, ex, ey, 0xffffff);
      px1(g, ex, ey + 1, 0xfff6c8);
    });
  }
  g.fillStyle(INK0, 0.95).fillRect(x0 - 3, y0 - 3, x1 - x0 + 7, y1 - y0 + 7);
  for (let y = y0; y <= y1; y++)
    g.fillStyle(
      mixRgb(0x2c2632, 0x08070c, (y - y0) / Math.max(1, y1 - y0)),
      0.97,
    ).fillRect(x0, y, x1 - x0 + 1, 1);
  for (let x = x0 - 2; x <= x1 + 2; x++) {
    px1(g, x, y0 - 2, x % 3 === 0 ? 0xfff6c8 : 0xffe08a);
    px1(g, x, y0 - 1, 0xc88a20);
    px1(g, x, y1 + 1, 0xffd060);
    px1(g, x, y1 + 2, x % 3 ? 0xa06a14 : 0xffd060);
  }
  g.fillStyle(0xffe08a, 1).fillRect(x0 - 2, y0 - 2, 1, y1 - y0 + 5);
  g.fillStyle(0xc88a20, 1).fillRect(x0 - 1, y0 - 2, 1, y1 - y0 + 5);
  g.fillStyle(0xc88a20, 1).fillRect(x1 + 1, y0 - 2, 1, y1 - y0 + 5);
  g.fillStyle(0xa06a14, 1).fillRect(x1 + 2, y0 - 2, 1, y1 - y0 + 5);
  g.fillStyle(0xd8a040, 0.66).fillRect(x0 + 2, y0 + 1, x1 - x0 - 3, 1);
  g.fillStyle(0x8a5a14, 0.66).fillRect(x0 + 2, y1 - 1, x1 - x0 - 3, 1);
  // 왕관 (짙은 테 먼저)
  const ox = -6;
  const oy = y0 - 10;
  const at = (xx: number, yy: number) => (VIP_CROWN[yy]?.[xx] ?? ".") !== ".";
  VIP_CROWN.forEach((r, yy) =>
    [...r].forEach((ch, xx) => {
      if (ch === ".") return;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, -1],
        [0, 1],
      ] as const)
        if (!at(xx + dx, yy + dy))
          px1(g, ox + xx + dx, oy + yy + dy, INK0, 0.86);
    }),
  );
  VIP_CROWN.forEach((r, yy) =>
    [...r].forEach((ch, xx) => {
      if (ch === ".") return;
      const c =
        ch === "W"
          ? 0xffffff
          : ch === "a"
            ? yy === 3
              ? 0xfff2a8
              : yy >= 4
                ? 0xe0a030
                : 0xffd060
            : VIP_GEMS[Number(ch) - 1];
      px1(g, ox + xx, oy + yy, c);
    }),
  );
  // 아래 보석 펜던트 셋 (금 사슬 + 2×2 보석)
  [-Math.floor(hw / 2), 0, Math.floor(hw / 2)].forEach((dx, n) => {
    for (let k = 0; k < 3; k++)
      px1(g, dx, y1 + 3 + k, k % 2 === 0 ? 0xffd060 : 0xb07818);
    g.fillStyle(INK0, 0.8).fillRect(dx - 1, y1 + 6, 4, 3);
    g.fillStyle(VIP_GEMS[(n + 1) % 4], 1).fillRect(dx, y1 + 6, 2, 2);
    px1(g, dx, y1 + 6, 0xffffff);
  });
}
/** 판 뒤 금빛 햇살 열두 줄기 (네 장 — 7.5°씩 돌아 30°마다 같은 그림이라 이어진다) */
function drawVipRays(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  p: number,
): void {
  const { hw, hh } = vipBox(w, h);
  const reach = hw + 22;
  for (let k = 0; k < 12; k++) {
    const ang = (k * Math.PI) / 6 + (p * Math.PI) / 24;
    for (let r = hh; r < reach; r++) {
      const f = 1 - (r - hh) / (reach - hh);
      for (const wd of [0, 0.07])
        px1(
          g,
          Math.round(Math.cos(ang + wd) * r),
          Math.round(Math.sin(ang + wd) * r * 0.42),
          k % 2 ? 0xffd870 : 0xfff2c0,
          0.55 * f,
        );
    }
  }
}
