import * as Phaser from "phaser";
import type { ArenaLike } from "../../chairman/arena";
import { ART_X0, ART_Y0, BODY_FOOT, DESK_H, ensureTrenchTextures, FLOOR_MIN_H, FLOOR_Y0, KYUL_FOOT, KYUL_LAMP, KYUL_X, TRENCH_H, TRENCH_W, TTX } from "./trenchArt";

// 12/5 해구의 결재권자 바닥 (사냥터 Arena 대신 HuntScene이 쓴다 — 회장님 독대 ChairArena·유람선 ShipArena와 같은 자리).
// 위 가운데 붉은 벽판 앞 결재 책상에 거대 아귀 임원(보스)이 앉아 있고, 그 아래 넓은 해구 바닥에서 싸운다.
// 카메라: 보스가 늘 화면 위쪽(약 40%)에 있게 위로는 굴러가지 않는다. 걷는 곳 아래 끝은 화면 높이에 맞춘다 (fitCamera —
// 화면이 낮아 바닥이 FLOOR_MIN_H보다 좁아지면 그때만 아래로 굴러간다). 폰은 위 HUD·아래 조이스틱 몫만큼 판을 더 내린다.

type Pt = { x: number; y: number };
const PAD_X = 12;
const DEPTH_FLOOR = -1000;
/** 보스 몸·책상은 걷는 곳(y ≥ FLOOR_Y0)보다 늘 뒤 — 캐릭터·몬스터는 y로 깊이를 정한다 */
const DEPTH_BODY = KYUL_FOOT - 30;
const DEPTH_DESK = KYUL_FOOT;
const DEPTH_LIGHT = 1e5;

/** 폰 판 (일반 사냥터 폰 HUD와 같은 기준 — RunHud·DeepOverlay (max-width: 560px), (max-height: 520px)) */
export const trenchPhone = (w: number, h: number) => w <= 560 || h <= 520;

/** 위·아래 HUD가 가리는 몫 (화면 px): PC는 위 보스 체력 막대·아래 스킬 칸, 폰은 위 판(체력·시간·상자·순위 칩)·아래 조이스틱 */
export function trenchCamPad(w: number, h: number): [number, number] {
  // 낮은 가로 화면: 위 판은 왼쪽 위·순위 칩은 오른쪽 위에 붙어 보스(가운데 위)를 가리지 않는다 → 위 몫은 거의 없다
  // 낮은 가로 화면(폰 가로): 위로 굴러가지 않게 판 위 끝을 조금 더 보여 줘서 보스 얼굴이 우두머리 막대 아래에 오게 하고,
  // 아래 몫은 두지 않는다 (바닥 아래 줄은 단축 칸 밑으로 지나간다 — 일반 사냥터 폰과 같다). 그래야 카메라가 거의 굴러가지 않는다
  if (h <= 520) return [16, 0];
  if (trenchPhone(w, h)) return [104, Math.round(Math.min(h * 0.22, 200))];
  return [60, 30];
}

export class TrenchArena implements ArenaLike {
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly body: Phaser.GameObjects.Image;
  private readonly desk: Phaser.GameObjects.Image;
  private readonly lamp: Phaser.GameObjects.Image;
  private readonly lampGlow: Phaser.GameObjects.Image;
  private readonly lampGlow2: Phaser.GameObjects.Image;
  private readonly aura: Phaser.GameObjects.Image;
  private readonly cup: Phaser.GameObjects.Image;
  private readonly orbs: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; ph: number }[] = [];
  private readonly bits: { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; vr: number }[] = [];
  /** 걷는 곳 아래 끝 (fitCamera가 화면에 맞춘다) */
  private y1 = TRENCH_H;
  private open = false;
  private ot = false;
  private rage = false;
  private hurtT = 0;
  private gone = false;
  private t = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {
    ensureTrenchTextures(scene);
    const s = scene;
    s.cameras.main.setBackgroundColor(0x05040a);
    this.keep(s.add.image(ART_X0, ART_Y0, TTX.floor).setOrigin(0, 0).setDepth(DEPTH_FLOOR));
    // 생물발광 구슬 (바닥 가장자리 — 천천히 숨 쉬듯 빛난다)
    const orbAt: Pt[] = [
      { x: -18, y: 150 },
      { x: 6, y: 268 },
      { x: -30, y: 350 },
      { x: TRENCH_W + 18, y: 140 },
      { x: TRENCH_W - 4, y: 262 },
      { x: TRENCH_W + 34, y: 340 },
      { x: 70, y: 400 },
      { x: TRENCH_W - 90, y: 410 },
    ];
    orbAt.forEach((p, i) => {
      const glow = this.keep(s.add.image(p.x, p.y, TTX.glow).setScale(1.6).setTint(0x30e0f0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.4).setDepth(DEPTH_FLOOR + 2));
      const img = this.keep(s.add.image(p.x, p.y, TTX.orb).setDepth(DEPTH_FLOOR + 3));
      this.orbs.push({ img, glow, ph: i * 1.7 });
    });
    // 보스 (뒤에서 붉게 이글거리는 빛 → 몸 → 책상 → 이마 초롱)
    this.aura = this.keep(s.add.image(KYUL_X, 48, TTX.glow).setScale(4.2, 3).setTint(0xff2a1a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(DEPTH_BODY - 1));
    this.body = this.keep(s.add.image(KYUL_X, BODY_FOOT, TTX.body("idle")).setOrigin(0.5, 1).setDepth(DEPTH_BODY));
    this.desk = this.keep(s.add.image(KYUL_X, KYUL_FOOT, TTX.desk).setOrigin(0.5, 1).setDepth(DEPTH_DESK));
    this.cup = this.keep(s.add.image(KYUL_X + 30, KYUL_FOOT - DESK_H + 12, TTX.cup).setOrigin(0.5, 1).setDepth(DEPTH_DESK + 1).setVisible(false));
    this.lampGlow2 = this.keep(s.add.image(KYUL_LAMP.x, KYUL_LAMP.y, TTX.glow).setScale(2.4).setTint(0xffc040).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDepth(DEPTH_DESK + 2));
    this.lampGlow = this.keep(s.add.image(KYUL_LAMP.x, KYUL_LAMP.y, TTX.glow).setScale(0.7).setTint(0xfff0b0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9).setDepth(DEPTH_DESK + 3));
    this.lamp = this.keep(s.add.image(KYUL_LAMP.x, KYUL_LAMP.y, TTX.lamp).setDepth(DEPTH_DESK + 4));
    // 떠다니는 서류 조각 (천천히 돌며 내려앉는다)
    for (let i = 0; i < (reduced ? 10 : 28); i++) {
      const x = ART_X0 + Math.random() * (TRENCH_W - ART_X0 * 2);
      const y = Math.random() * TRENCH_H;
      const img = this.keep(s.add.image(x, y, TTX.paperBit).setDepth(DEPTH_LIGHT - 40).setAlpha(0.55 + Math.random() * 0.3));
      this.bits.push({ img, x, y, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 5, vr: (Math.random() - 0.5) * 1.6 });
    }
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  // ── 보스 그림 ──

  /** 입을 크게 벌린다 (기술 쓰는 중·말하는 중) */
  setOpen(open: boolean): void {
    this.open = open;
    this.refresh();
  }
  /** 야근 모드 (다크서클·커피) · 분노 (3단계 — 붉은 눈·뒤가 이글거림) */
  setMode(ot: boolean, rage: boolean): void {
    this.ot = ot;
    this.rage = rage;
    this.cup.setVisible(ot);
    this.refresh();
  }
  private refresh(): void {
    const v = this.ot ? (this.open ? "otOpen" : "ot") : this.rage ? (this.open ? "rageOpen" : "rage") : this.open ? "open" : "idle";
    this.body.setTexture(TTX.body(v));
  }
  /** 맞았다 (잠깐 하얗게) */
  hurt(): void {
    if (this.hurtT > -0.06) return;
    this.hurtT = 0.07;
    this.body.setTint(0xffb0a8);
  }
  /** 쓰러짐 (처치 — 책상 뒤로 가라앉는다) */
  down(): void {
    this.gone = true;
    this.scene.tweens.add({ targets: [this.body, this.lamp, this.lampGlow, this.lampGlow2, this.aura], y: "+=40", alpha: 0, duration: 1600, ease: "Quad.easeIn" });
  }

  // ── 바닥 ──

  /** 걷는 곳 (지금 화면에 맞춘 아래 끝까지) */
  get floor(): { x0: number; x1: number; y0: number; y1: number } {
    return { x0: PAD_X, x1: TRENCH_W - PAD_X, y0: FLOOR_Y0, y1: this.y1 };
  }

  /**
   * 카메라 맞추기 (HuntScene.applyZoom 뒤에 부른다): 보스 벽판이 위 HUD 바로 밑에 오게 위 끝을 고정하고, 걷는 곳 아래 끝은 화면 아래 HUD 위까지.
   * 화면이 낮아 바닥이 FLOOR_MIN_H보다 좁으면 그만큼 아래로 굴러가게 둔다. 판보다 넓은 화면은 가운데
   */
  fitCamera(cam: Phaser.Cameras.Scene2D.Camera, z: number, padTop: number, padBottom: number): void {
    const vw = cam.width / z;
    const vh = cam.height / z;
    const pt = padTop / z;
    const pb = padBottom / z;
    const top = -pt - 8;
    const visBottom = top + vh - pb;
    // 낮은 가로 화면(폰 가로)은 바닥을 조금 좁게 잡아 보스 얼굴이 화면 밖으로 굴러가지 않게
    const minH = cam.height <= 520 ? 70 : FLOOR_MIN_H;
    this.y1 = Math.round(Phaser.Math.Clamp(visBottom - 6, FLOOR_Y0 + minH, TRENCH_H));
    const h = Math.max(vh, this.y1 + 10 + pb - top);
    cam.setBounds(vw > TRENCH_W ? (TRENCH_W - vw) / 2 : 0, top, Math.max(TRENCH_W, vw), h);
    cam.setFollowOffset(0, (pt - pb) / 2);
  }

  get start(): Pt {
    // 판 시작 자리: 보스 아래 넓은 바닥 가운데 (화면 높이에 맞춰 바닥 끝이 정해지기 전에 읽혀서 — 가장 낮은 바닥에서도 안쪽인 높이로)
    return { x: KYUL_X, y: FLOOR_Y0 + 70 };
  }

  private clamp(p: Pt, r: number): void {
    const f = this.floor;
    p.x = Phaser.Math.Clamp(p.x, f.x0 + r, f.x1 - r);
    p.y = Phaser.Math.Clamp(p.y, f.y0 + r, f.y1);
  }
  collide(p: Pt, r: number): void {
    this.clamp(p, r);
  }
  place(x: number, y: number, r: number): Pt {
    const p = { x, y };
    this.clamp(p, r);
    return p;
  }

  /** 부하가 나오는 곳: 책상 양옆 서류 더미 아래 · 양옆 가장자리 */
  edgePoint(px: number, _py: number, r = 10): Pt {
    const f = this.floor;
    const pts: Pt[] = [
      { x: KYUL_X - 76, y: f.y0 + 6 },
      { x: KYUL_X + 76, y: f.y0 + 6 },
      { x: f.x0 + r + 4, y: f.y0 + 20 + Math.random() * (f.y1 - f.y0 - 30) },
      { x: f.x1 - r - 4, y: f.y0 + 20 + Math.random() * (f.y1 - f.y0 - 30) },
    ];
    const far = pts.filter((p) => Math.abs(p.x - px) > 60);
    const pool = far.length ? far : pts;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  steer(_x: number, _y: number, mx: number, my: number): Pt {
    return { x: mx, y: my };
  }
  speedMul(): number {
    return 1;
  }
  shotWind(): number {
    return 0;
  }
  playerVelocity(wx: number, wy: number): Pt {
    return { x: wx, y: wy };
  }

  update(now: number, dt: number): void {
    const t = (this.t += dt);
    for (const o of this.orbs) {
      const k = 0.5 + 0.5 * Math.sin(t * 1.3 + o.ph);
      o.glow.setAlpha(0.22 + 0.3 * k).setScale(1.4 + 0.4 * k);
    }
    // 초롱: 살짝 흔들리며 깜빡
    const bob = this.reduced ? 0 : Math.sin(t * 2.2) * 1.2;
    const flick = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 3.1);
    if (!this.gone) {
      this.lamp.setPosition(KYUL_LAMP.x + bob * 0.6, KYUL_LAMP.y + bob);
      this.lampGlow.setPosition(this.lamp.x, this.lamp.y).setAlpha(0.8 * flick);
      this.lampGlow2.setPosition(this.lamp.x, this.lamp.y).setAlpha((this.rage ? 0.5 : 0.32) * flick).setTint(this.rage ? 0xff6030 : 0xffc040);
      this.aura.setAlpha(this.rage ? 0.22 + 0.12 * Math.sin(t * 4) : this.ot ? 0.08 : 0);
      // 숨 쉬기 (몸이 아주 조금 오르내린다)
      this.body.setY(BODY_FOOT + (this.reduced ? 0 : Math.round(Math.sin(t * 1.6) * 0.8)));
    }
    if (this.hurtT > -0.06) {
      const was = this.hurtT;
      this.hurtT -= dt;
      if (was > 0 && this.hurtT <= 0) this.body.clearTint();
    }
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt * (this.reduced ? 0.3 : 1);
      if (b.y > TRENCH_H + 40) {
        b.y = ART_Y0 + 20;
        b.x = ART_X0 + Math.random() * (TRENCH_W - ART_X0 * 2);
      }
      b.img.setPosition(b.x + Math.sin(now / 900 + b.vr * 5) * 3, b.y).setRotation(b.img.rotation + b.vr * dt);
    }
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }
}
