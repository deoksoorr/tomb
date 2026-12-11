import * as Phaser from "phaser";
import { MAP_WIDTH, mapHeight } from "@tomb/protocol";
import { bridge } from "../bridge";
import { CAMERA_FOLLOW_OFFSET_Y, CAMERA_LERP, LS_ZOOM, ZOOM_MIN } from "../config";
import { arenaFrameZoom, frameBounds, type ArenaViewBox } from "../arena/arenaCamera";
import { approach, cameraBounds, clampZoom, defaultZoom, fitMinZoom, parseStoredZoom, pinchZoom, snapZoom, stepZoom } from "./cameraMath";

// 카메라: 캐릭터를 lerp로 따라가고 맵 경계에서 멈춘다.
//  - 휠 / camera:zoom: 0.5 단계 줌 (1.5~5), 지수 감쇠로 부드럽게. 마지막 줌은 localStorage(tomb.zoom)
//  - 우클릭 드래그: 시점 이동 (추적 해제). 캐릭터가 걷기 시작하거나 camera:recenter면 부드럽게 돌아와 다시 추적
//  - 모바일: 캔버스 위 두 손가락 핀치 줌 + 두 손가락 드래그 팬 (조이스틱은 React 오버레이가 받으므로 캔버스엔 오지 않음)
//  - 한 손가락/왼클릭 탭은 onTap(월드 좌표)로 넘긴다 (묘비 클릭)
//  - cinematic({x,y,zoom}): 모닥불 불멍 같은 연출 구도. 추적·드래그·휠·핀치를 잠시 멈추고 천천히 그 자리로 미끄러진다.
//    cinematic(null)이면 원래 줌으로 돌아가며 캐릭터를 다시 따라간다 (연출 줌은 저장하지 않는다)
//  - setAccent(k): 14번 물속·그네 연출 — 고른 줌에 k배를 살짝 곱한다 (천천히, 저장하지 않음, 연출 구도 중엔 1)
//  - 12/3 frame(box): 폰 눈싸움 선수 — 경기장이 한 화면에 들어오게 멀리 보고 카메라를 그 상자에 묶는다 (휠·핀치 줌은 쉰다, 줌은 저장하지 않음).
//    frame(null)이면 들어갈 때의 줌·맵 경계로 돌아간다
//  - 11/19 촬영 모드(bridge photo:mode): 왼클릭·한 손가락으로 끌어도 둘러보기, 탭은 받지 않는다. 줌은 저장하지 않고 끝나면 원래 줌·추적으로
// 입력은 Phaser 입력 시스템이 아닌 캔버스 DOM 포인터 이벤트로 직접 받는다 (오버레이 클릭과 섞이지 않게).

const ZOOM_TAU_MS = 70;
const RETURN_TAU_MS = 110;
const PAN_TAU_MS = 160;
const TAP_SLOP = 8;
const TAP_MS = 500;
const WHEEL_STEP = 50;
/** 연출 구도로 들어가고 나올 때의 부드러움 */
const CINE_PAN_TAU_MS = 340;
const CINE_ZOOM_TAU_MS = 300;
/** 14번 연출 확대가 들어가고 빠지는 부드러움 */
const ACCENT_TAU_MS = 520;
/** 12/10 요트 돌기: 따라가는 대상이 그림 방향 바뀜으로 순간 옮겨진 만큼 남겨 둔 카메라가 따라붙는 부드러움 */
const GLIDE_TAU_MS = 120;

type Pt = { x: number; y: number };

export class CameraRig {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  zoom: number;
  private target: number;
  detached = false;
  /** 상점 안에서는 월드 카메라 입력(휠·드래그·탭)을 받지 않는다 */
  enabled = true;
  private returning = false;
  /** Phaser 카메라가 지금 캐릭터를 따라가는 중인지 (startFollow 상태) */
  private following = false;
  /** 12/10 따라가는 부드러움 (보통 CAMERA_LERP · 달리는 요트에 탄 동안 1 — setTight) */
  private lerp = CAMERA_LERP;
  private panGoal: Pt | null = null;
  private mapH = mapHeight(0);
  /** 맵 너비 (마을 MAP_WIDTH, 11/15 캠핑장은 setMapSize로) */
  private mapW = MAP_WIDTH;
  private emitted: { detached: boolean; zoom: number } | null = null;
  private readonly touches = new Map<number, Pt>();
  private rightDrag: (Pt & { id: number; moved: boolean }) | null = null;
  private pinch: { dist: number; zoom: number; mid: Pt; panned: boolean } | null = null;
  private tap: (Pt & { id: number; t: number }) | null = null;
  private wheelAcc = 0;
  private wheelAt = 0;
  private wheelLast = 0;
  private readonly off: (() => void)[] = [];
  private readonly tmp = new Phaser.Math.Vector2();
  /** 연출 구도 (없으면 null) */
  private cine: { x: number; y: number; zoom: number } | null = null;
  /** 연출 전 줌 (나오면 돌아간다) */
  private savedZoom = 0;
  /** 연출에서 나오는 중: 줌을 천천히 되돌린다 */
  private leavingCine = false;
  /** 14번 연출 확대 배율 (지금 값·목표) */
  private accent = 1;
  private accentGoal = 1;
  /** 11/19 촬영 모드 중이면 들어갈 때의 줌 (끝나면 돌아간다), 아니면 null */
  private photo: { zoom: number } | null = null;
  /** 12/3 폰 눈싸움 경기 구도 (상자 · 들어갈 때의 줌), 아니면 null */
  private framed: { box: ArenaViewBox; zoom: number } | null = null;
  /** 12/10 미끄러져 따라붙는 중인 카메라 어긋남 (월드 px — glide) */
  private glideX = 0;
  private glideY = 0;
  /**
   * 12/11 폰 요트 탑승 줌 (setModeZoom): key = 기억 이름(localStorage tomb.zoom.<key>) · saved = 타기 전 줌(내리면 돌아간다) · min = 그동안 가장 작은 줌.
   * 그동안 + / −·핀치로 바꾼 줌은 이 모드 줌으로 기억한다
   */
  private mode: { key: string; saved: number; min: number } | null = null;
  /** 모드 줌으로 들어가거나 나오는 중 (천천히) */
  private modeEase = false;

  constructor(
    scene: Phaser.Scene,
    private readonly follow: Phaser.GameObjects.Sprite,
    private readonly canvas: HTMLCanvasElement,
    private readonly onTap: (wx: number, wy: number) => void,
    /** 11/22 마우스가 캔버스 위를 움직였다 (버튼을 누르지 않고 — 머리 위 새싹 말풍선). 캔버스를 벗어나면 null */
    private readonly onHover?: (w: { x: number; y: number } | null) => void,
  ) {
    this.cam = scene.cameras.main;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(LS_ZOOM);
    } catch {
      // 저장소를 못 쓰면 기본 줌
    }
    // 저장된 줌이 없으면 화면 크기에 맞춘 기본값 (작은 화면은 조금 넓게)
    this.zoom = this.target = stored === null ? defaultZoom(this.cam.width, this.cam.height) : parseStoredZoom(stored);
    this.cam.setZoom(this.zoom);
    this.cam.setRoundPixels(true);
    this.cam.startFollow(follow, true, this.lerp, this.lerp, 0, CAMERA_FOLLOW_OFFSET_Y);
    this.following = true;
    this.applyBounds();
    this.attach();
    this.emitState();
    // 11/22 화면 크기가 바뀌면(폰 회전·주소창) 줌·경계를 새 크기로 다시 잡고, 따라가는 중이면 캐릭터를 바로 가운데로 (game/viewportSync)
    const onResize = () => this.resized();
    scene.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.off.push(() => scene.scale.off(Phaser.Scale.Events.RESIZE, onResize));
  }

  /**
   * 11/22 화면 크기가 바뀐 직후: 줌(맵 맞춤 최소 줌 포함)·경계를 새 크기로 맞추고, 캐릭터를 따라가는 중이면 미끄러지지 않고 바로 가운데에 둔다.
   * (lerp로 따라가면 roundPixels 때문에 마지막 몇 px을 못 따라가 회전 뒤 캐릭터가 처음 들어왔을 때보다 한쪽으로 치우쳐 보였다)
   * 둘러보기 중(우클릭·두 손가락 끌기)이나 연출 구도 중에는 위치를 건드리지 않는다
   */
  resized(): void {
    if (this.camGone()) return;
    const cam = this.cam;
    if (this.framed) this.zoom = this.target = arenaFrameZoom(cam.width, cam.height, this.framed.zoom, this.framed.box);
    const eff = this.effZoom();
    if (cam.zoom !== eff) cam.setZoom(eff);
    this.applyBounds();
    if (!this.following || this.cine) return;
    cam.scrollX = cam.clampX(this.follow.x - cam.width / 2);
    cam.scrollY = cam.clampY(this.follow.y - CAMERA_FOLLOW_OFFSET_Y - cam.height / 2);
  }

  /** 라벨을 화면 1:1 픽셀로 보이게 하는 배율 */
  get labelScale(): number {
    return 1 / this.cam.zoom;
  }

  setMapHeight(h: number): void {
    this.mapH = h;
    this.applyBounds();
  }

  /** 11/15 마을이 아닌 맵(캠핑장): 너비·높이를 함께 */
  setMapSize(w: number, h: number): void {
    this.mapW = w;
    this.mapH = h;
    this.applyBounds();
  }

  /** 맵 왼쪽 위 (월드 — 보통 0,0) */
  private mapX0 = 0;
  private mapY0 = 0;
  /**
   * 12/10 요트 먼바다: 같은 장면 안에서 맵 자리를 통째로 옮긴다 (바닷가 ↔ 먼바다 — 물보라가 화면을 덮은 순간).
   * 경계를 바꾸고 따라가는 중이면 캐릭터를 바로 가운데에 (미끄러져 가지 않게). 고른 줌은 그대로
   */
  setWorld(x0: number, y0: number, w: number, h: number): void {
    this.mapX0 = x0;
    this.mapY0 = y0;
    this.mapW = w;
    this.mapH = h;
    this.resized();
  }

  /** 이 화면에서 맵 밖이 안 보이는 가장 작은 줌 */
  private fitMin(): number {
    return fitMinZoom(this.cam.width, this.cam.height, this.mapW, this.mapH, this.minZoom());
  }

  /**
   * 11/30 맵 아래 끝 밖으로 더 내려갈 수 있는 px (월드). 캠핑장 폰: 아래 끝 약초 텃밭이 화면 버튼(조이스틱·점프·상호작용)에 깔리지 않게 —
   * 그만큼 맵 밖에는 장면이 숲 띠를 깐다 (CampScene)
   */
  private padBottom = 0;
  setBottomPad(px: number): void {
    this.padBottom = Math.max(0, px);
    this.applyBounds();
  }

  /** 그릴 줌: 맵 맞춤 최소 줌 · 14번 연출 배율 (경기 구도 중엔 구도 줌 그대로) */
  private effZoom(): number {
    return this.framed ? this.zoom : Math.max(this.fitMin(), this.zoom * this.accent);
  }

  applyBounds(): void {
    if (this.framed) {
      const f = frameBounds(this.cam.width / this.cam.zoom, this.cam.height / this.cam.zoom, this.framed.box, this.mapW, this.mapH);
      this.cam.setBounds(f.x, f.y, f.w, f.h);
      return;
    }
    const b = cameraBounds(this.cam.width / this.cam.zoom, this.cam.height / this.cam.zoom, this.mapW, this.mapH + this.padBottom);
    this.cam.setBounds(b.x + this.mapX0, b.y + this.mapY0, b.w, b.h);
  }

  zoomBy(delta: number): void {
    if (this.cine || this.framed) return;
    // 11/16 맵에 맞춘 최소 줌보다 더 멀리 있던 목표면 거기서부터 한 칸
    this.target = stepZoom(Math.max(this.target, delta > 0 ? this.fitMin() : 0), delta, this.minZoom());
    this.persist();
    this.emitState();
  }

  /** 캐릭터로 돌아가 다시 따라가기 */
  recenter(): void {
    if (this.cine) return;
    if (!this.detached && !this.panGoal) return;
    this.panGoal = null;
    this.detached = false;
    this.returning = true;
    this.emitState();
  }

  /** 추적을 풀고 (x,y)로 부드럽게 이동 */
  focus(x: number, y: number): void {
    if (this.cine) this.cinematic(null);
    this.detach();
    this.panGoal = { x, y };
  }

  private detach(): void {
    this.cam.stopFollow();
    this.following = false;
    this.returning = false;
    if (!this.detached) {
      this.detached = true;
      this.emitState();
    }
  }

  /** 연출 구도로 (null이면 원래 줌·추적으로 돌아간다). cut이면 미끄러지지 않고 바로 (reduced-motion) */
  cinematic(goal: { x: number; y: number; zoom: number } | null, cut = false): void {
    const cam = this.cam;
    if (goal) {
      if (!this.cine) this.savedZoom = this.leavingCine ? this.savedZoom : this.target;
      this.cine = { x: goal.x, y: goal.y, zoom: clampZoom(goal.zoom) };
      this.leavingCine = false;
      cam.stopFollow();
      this.following = false;
      this.returning = false;
      this.panGoal = null;
      this.rightDrag = null;
      this.pinch = null;
      this.target = this.cine.zoom;
      if (cut) {
        this.zoom = this.target;
        cam.setZoom(this.zoom);
        this.applyBounds();
        cam.scrollX = cam.clampX(goal.x - cam.width / 2);
        cam.scrollY = cam.clampY(goal.y - cam.height / 2);
      }
      return;
    }
    if (!this.cine) return;
    this.cine = null;
    this.target = this.savedZoom || this.target;
    this.detached = false;
    if (cut) {
      this.zoom = this.target;
      cam.setZoom(this.zoom);
      this.applyBounds();
      this.glideX = this.glideY = 0;
      cam.startFollow(this.follow, true, this.lerp, this.lerp, 0, CAMERA_FOLLOW_OFFSET_Y);
      this.following = true;
      this.returning = false;
    } else {
      this.leavingCine = true;
      this.returning = true;
    }
    this.emitState();
  }

  /** 12/3 폰 눈싸움 경기 구도 켜기(box)·끄기(null). 끄면 들어갈 때의 줌으로 천천히 돌아간다 */
  frame(box: ArenaViewBox | null): void {
    if (this.camGone()) {
      this.framed = null;
      return;
    }
    if (box) {
      if (this.framed) return;
      this.pinch = null;
      this.framed = { box, zoom: this.target };
      this.target = arenaFrameZoom(this.cam.width, this.cam.height, this.target, box);
      this.applyBounds();
      this.emitState();
      return;
    }
    if (!this.framed) return;
    const zoom = this.framed.zoom;
    this.framed = null;
    this.pinch = null;
    this.target = zoom;
    this.applyBounds();
    this.recenter();
    this.emitState();
  }

  /** 14번: 물속·그네에서 살짝 확대 (1 = 원래대로). 매 프레임 불러도 된다 */
  setAccent(k: number): void {
    this.accentGoal = Number.isFinite(k) ? Math.max(1, Math.min(1.3, k)) : 1;
  }

  /** 11/19 촬영 모드 켜기·끄기: 끄면 들어갈 때의 줌으로 돌아가며 내 캐릭터를 다시 따라간다 */
  setPhoto(on: boolean): void {
    if (on === (this.photo !== null)) return;
    this.tap = null;
    if (on) {
      this.photo = { zoom: this.target };
      return;
    }
    const zoom = this.photo!.zoom;
    this.photo = null;
    this.rightDrag = null;
    if (!this.cine) this.target = zoom;
    this.recenter();
    this.emitState();
  }

  /**
   * 12/10 QA: 달리는 요트에 탄 동안은 카메라를 배에 바로 붙인다 (on). 프레임마다 12%씩 따라가면 연안 출항(0.8초 물길)처럼 빠른 배에서
   * 카메라가 배 뒤로 처져 폭 좁은 폰(390px)에선 배가 화면 밖으로 나가 빈 바다만 보였다 (PC는 화면이 넓어 가려지지 않았다)
   */
  /**
   * 12/10 요트 돌기: 따라가는 대상(내 캐릭터)이 걸음이 아니라 배 그림 방향이 바뀌어 (dx, dy)만큼 순간 옮겨졌다 — 카메라는 그 자리에 두었다가
   * GLIDE_TAU_MS로 따라붙는다 (돌기 한 장마다·좌우 뒤집힐 때 화면 전체가 뚝뚝 튀지 않게). 따라가는 중이 아니면 무시
   */
  glide(dx: number, dy: number): void {
    if (!this.following || this.cine || (!dx && !dy)) return;
    this.glideX = Math.max(-240, Math.min(240, this.glideX + dx));
    this.glideY = Math.max(-240, Math.min(240, this.glideY + dy));
    this.cam.followOffset.set(this.glideX, CAMERA_FOLLOW_OFFSET_Y + this.glideY);
  }

  setTight(on: boolean): void {
    const l = on ? 1 : CAMERA_LERP;
    if (l === this.lerp) return;
    this.lerp = l;
    if (this.following) this.cam.setLerp(l, l);
  }

  /** 연출 구도 중인지 */
  get inCinematic(): boolean {
    return this.cine !== null;
  }

  update(dt: number): void {
    const cam = this.cam;
    if (this.zoom !== this.target && !this.pinch) {
      const slow = this.cine !== null || this.leavingCine || this.modeEase;
      this.zoom = approach(this.zoom, this.target, dt, slow ? CINE_ZOOM_TAU_MS : ZOOM_TAU_MS);
      if (Math.abs(this.zoom - this.target) < 0.003) this.zoom = this.target;
    }
    if (this.modeEase && this.zoom === this.target) this.modeEase = false;
    const ag = this.cine ? 1 : this.accentGoal;
    if (this.accent !== ag) {
      this.accent = approach(this.accent, ag, dt, ACCENT_TAU_MS);
      if (Math.abs(this.accent - ag) < 0.002) this.accent = ag;
    }
    // 11/16 화면이 맵보다 크면(큰 모니터) 맵 밖 빈 곳이 안 보이게 그만큼 가까이 (마을·캠핑장·바닷가 모두)
    const eff = this.effZoom();
    if (cam.zoom !== eff) {
      cam.setZoom(eff);
      this.applyBounds();
    }
    if (this.glideX || this.glideY) {
      if (this.following && !this.cine) {
        this.glideX = approach(this.glideX, 0, dt, GLIDE_TAU_MS);
        this.glideY = approach(this.glideY, 0, dt, GLIDE_TAU_MS);
        if (Math.abs(this.glideX) < 0.05) this.glideX = 0;
        if (Math.abs(this.glideY) < 0.05) this.glideY = 0;
      } else this.glideX = this.glideY = 0;
      cam.followOffset.set(this.glideX, CAMERA_FOLLOW_OFFSET_Y + this.glideY);
    }

    if (this.cine) {
      const tx = cam.clampX(this.cine.x - cam.width / 2);
      const ty = cam.clampY(this.cine.y - cam.height / 2);
      cam.scrollX = approach(cam.scrollX, tx, dt, CINE_PAN_TAU_MS);
      cam.scrollY = approach(cam.scrollY, ty, dt, CINE_PAN_TAU_MS);
      return;
    }
    if (this.leavingCine && this.zoom === this.target && !this.returning) this.leavingCine = false;
    const goal = this.returning || this.panGoal !== null;
    if (goal) {
      const gx = this.returning ? this.follow.x : this.panGoal!.x;
      const gy = this.returning ? this.follow.y - CAMERA_FOLLOW_OFFSET_Y : this.panGoal!.y;
      const tx = cam.clampX(gx - cam.width / 2);
      const ty = cam.clampY(gy - cam.height / 2);
      const tau = this.leavingCine ? CINE_PAN_TAU_MS : this.returning ? RETURN_TAU_MS : PAN_TAU_MS;
      cam.scrollX = approach(cam.scrollX, tx, dt, tau);
      cam.scrollY = approach(cam.scrollY, ty, dt, tau);
      if (this.returning && Math.abs(cam.scrollX - tx) < 1 && Math.abs(cam.scrollY - ty) < 1) {
        this.returning = false;
        this.glideX = this.glideY = 0;
        cam.startFollow(this.follow, true, this.lerp, this.lerp, 0, CAMERA_FOLLOW_OFFSET_Y);
        this.following = true;
      }
    }
  }

  /**
   * 이번 프레임에 그려질 worldView. Phaser는 렌더 직전(preRender)에 추적 lerp를 적용하고 worldView를 갱신하므로
   * update 시점의 cam.worldView는 한 프레임 늦다. 컬링이 그 차이로 가장자리에서 깜빡이지 않게 같은 계산을 미리 한다.
   */
  frameView(out: Phaser.Geom.Rectangle): Phaser.Geom.Rectangle {
    const cam = this.cam;
    let sx = cam.scrollX;
    let sy = cam.scrollY;
    if (this.following) {
      sx += (this.follow.x - this.glideX - cam.width / 2 - sx) * this.lerp;
      sy += (this.follow.y - CAMERA_FOLLOW_OFFSET_Y - this.glideY - cam.height / 2 - sy) * this.lerp;
    }
    if (cam.roundPixels) {
      sx = Math.floor(sx);
      sy = Math.floor(sy);
    }
    sx = cam.clampX(sx);
    sy = cam.clampY(sy);
    const dw = Math.floor(cam.width / cam.zoom + 0.5);
    const dh = Math.floor(cam.height / cam.zoom + 0.5);
    return out.setTo(Math.floor(sx + cam.width / 2 - dw / 2 + 0.5), Math.floor(sy + cam.height / 2 - dh / 2 + 0.5), dw, dh);
  }

  /** 지금 허용하는 가장 작은 줌 (폰 요트 탑승 중이면 그 모드 값) */
  private minZoom(): number {
    return this.mode?.min ?? ZOOM_MIN;
  }

  /**
   * 12/11 운영자 「모바일에서 배 타면 시야를 최대한 넓게 다 보이게」: 모드 줌 켜기(m)·끄기(null). 매 프레임 불러도 된다.
   * 켜면 지금 줌을 기억해 두고 모드 줌(전에 그 모드에서 + / −로 고른 값이 있으면 그것)으로 천천히, 끄면 기억해 둔 줌으로 천천히 돌아간다.
   * 연출 구도·촬영·경기 구도 중엔 켜지 않는다 (끝나면 다음 프레임에 켜진다)
   */
  setModeZoom(m: { key: string; zoom: number; min: number } | null): void {
    if (!m) {
      if (!this.mode) return;
      const back = this.mode.saved;
      this.mode = null;
      if (this.cine) this.savedZoom = back;
      else if (this.photo) this.photo.zoom = back;
      else if (!this.framed) {
        this.target = back;
        this.modeEase = true;
      }
      this.emitState();
      return;
    }
    if (this.mode?.key === m.key || this.cine || this.photo || this.framed) return;
    let z = clampZoom(m.zoom, m.min);
    try {
      const raw = window.localStorage.getItem(`${LS_ZOOM}.${m.key}`);
      const n = raw === null ? NaN : Number(raw);
      if (Number.isFinite(n)) z = snapZoom(n, m.min);
    } catch {
      // 저장소를 못 쓰면 기본 모드 줌
    }
    this.mode = { key: m.key, saved: this.target, min: m.min };
    this.pinch = null;
    this.target = z;
    this.modeEase = true;
    this.emitState();
  }

  private persist(): void {
    if (this.photo) return; // 촬영 모드 줌은 저장하지 않는다
    try {
      window.localStorage.setItem(this.mode ? `${LS_ZOOM}.${this.mode.key}` : LS_ZOOM, String(this.target));
    } catch {
      // 무시
    }
  }

  private emitState(): void {
    const s = { detached: this.detached, zoom: this.target };
    if (this.emitted && this.emitted.detached === s.detached && this.emitted.zoom === s.zoom) return;
    this.emitted = s;
    bridge.emit("camera:state", s);
  }

  // ── DOM 입력 ──

  private toWorld(clientX: number, clientY: number): Pt {
    const r = this.canvas.getBoundingClientRect();
    const sx = ((clientX - r.left) * this.canvas.width) / Math.max(1, r.width);
    const sy = ((clientY - r.top) * this.canvas.height) / Math.max(1, r.height);
    this.cam.getWorldPoint(sx, sy, this.tmp);
    return { x: this.tmp.x, y: this.tmp.y };
  }

  /** 11/22 월드 좌표 → 화면(client) px (toWorld의 반대 — 말풍선 자리) */
  toClient(wx: number, wy: number): Pt {
    const r = this.canvas.getBoundingClientRect();
    const wv = this.cam.worldView;
    const sx = (wx - wv.x) * this.cam.zoom;
    const sy = (wy - wv.y) * this.cam.zoom;
    return { x: r.left + (sx * r.width) / Math.max(1, this.canvas.width), y: r.top + (sy * r.height) / Math.max(1, this.canvas.height) };
  }

  private panBy(dxScreen: number, dyScreen: number): void {
    this.detach();
    this.panGoal = null;
    const r = this.canvas.getBoundingClientRect();
    const k = this.canvas.width / Math.max(1, r.width);
    this.cam.scrollX = this.cam.clampX(this.cam.scrollX - (dxScreen * k) / this.cam.zoom);
    this.cam.scrollY = this.cam.clampY(this.cam.scrollY - (dyScreen * k) / this.cam.zoom);
  }

  /** 11/18 장면이 내려가 카메라가 지워졌는데 정리(destroy)가 못 불렸으면 (운영 오류 getWorldPoint·clampX null) 캔버스 입력을 스스로 뗀다 */
  private camGone(): boolean {
    return !(this.cam as unknown as { matrix?: { matrix?: unknown } | null }).matrix?.matrix;
  }

  private listen<K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) {
    const run = (e: Event) => {
      if (this.camGone()) {
        this.destroy();
        return;
      }
      fn(e as HTMLElementEventMap[K]);
    };
    this.canvas.addEventListener(type, run, opts);
    this.off.push(() => this.canvas.removeEventListener(type, run, opts));
  }

  private attach(): void {
    this.listen("contextmenu", (e) => e.preventDefault());
    this.listen("pointerdown", (e) => this.onDown(e));
    this.listen("pointermove", (e) => this.onMove(e));
    this.listen("pointerleave", (e) => {
      if (e.pointerType === "mouse") this.onHover?.(null);
    });
    this.listen("pointerup", (e) => this.onUp(e, false));
    this.listen("pointercancel", (e) => this.onUp(e, true));
    // 브라우저가 터치를 가져가 캡처가 풀리면(떼는 이벤트 없이) 취소로 친다 — 묵은 손가락이 남아 다음 탭이 두 손가락으로 잡히지 않게
    this.listen("lostpointercapture", (e) => this.onUp(e, true));
    // 앱 전환·탭 숨김: 잡고 있던 손가락·핀치를 모두 놓는다
    const drop = () => this.dropPointers();
    const onVis = () => {
      if (document.hidden) drop();
    };
    window.addEventListener("blur", drop);
    document.addEventListener("visibilitychange", onVis);
    this.off.push(() => {
      window.removeEventListener("blur", drop);
      document.removeEventListener("visibilitychange", onVis);
    });
    this.listen("wheel", (e) => this.onWheel(e), { passive: false });
    this.off.push(bridge.on("photo:mode", ({ on }) => this.setPhoto(on)));
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled) return;
    // 불멍 구도 중엔 우클릭 드래그를 받지 않는다 (탭은 그대로)
    if (this.cine && e.pointerType === "mouse" && e.button !== 0) return;
    if (e.pointerType === "mouse") {
      // 촬영 모드: 왼클릭으로 끌어도 둘러보기 (탭으로 걷기·묘비 열기는 없다)
      if (e.button === 2 || (e.button === 0 && this.photo && !this.cine)) {
        e.preventDefault();
        this.rightDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        this.capture(e.pointerId);
      } else if (e.button === 0) {
        this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      }
      return;
    }
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.capture(e.pointerId);
    if (this.touches.size === 1 && !this.photo) this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    if (this.touches.size === 2) this.tap = null;
    if (this.touches.size === 2 && !this.framed) {
      const [a, b] = [...this.touches.values()];
      this.pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        zoom: this.zoom,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        panned: false,
      };
    }
  }

  private onMove(e: PointerEvent): void {
    if (this.tap && this.tap.id === e.pointerId && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) > TAP_SLOP) this.tap = null;
    if (this.onHover && e.pointerType === "mouse" && !this.rightDrag && e.buttons === 0) this.onHover(this.toWorld(e.clientX, e.clientY));

    const rd = this.rightDrag;
    if (rd && rd.id === e.pointerId) {
      const dx = e.clientX - rd.x;
      const dy = e.clientY - rd.y;
      if (!rd.moved && Math.hypot(dx, dy) < 3) return;
      rd.moved = true;
      rd.x = e.clientX;
      rd.y = e.clientY;
      this.panBy(dx, dy);
      return;
    }

    const prev = this.touches.get(e.pointerId);
    if (!prev) return;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // 촬영 모드: 한 손가락으로 끌어도 둘러보기
    if (this.photo && !this.cine && this.touches.size === 1) {
      this.panBy(e.clientX - prev.x, e.clientY - prev.y);
      return;
    }
    const p = this.pinch;
    if (p && this.touches.size >= 2 && !this.cine) {
      const [a, b] = [...this.touches.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      this.zoom = this.target = pinchZoom(p.zoom, p.dist, dist, this.minZoom());
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const mdx = mid.x - p.mid.x;
      const mdy = mid.y - p.mid.y;
      if (p.panned || Math.hypot(mdx, mdy) > 6) {
        p.panned = true;
        p.mid = mid;
        this.panBy(mdx, mdy);
      }
    }
  }

  private onUp(e: PointerEvent, cancelled: boolean): void {
    if (this.rightDrag && this.rightDrag.id === e.pointerId) {
      this.rightDrag = null;
      this.release(e.pointerId);
    }
    const tap = this.tap;
    if (!cancelled && tap && tap.id === e.pointerId && performance.now() - tap.t < TAP_MS) {
      const w = this.toWorld(e.clientX, e.clientY);
      this.onTap(w.x, w.y);
    }
    if (tap?.id === e.pointerId) this.tap = null;
    if (this.touches.delete(e.pointerId)) this.release(e.pointerId);
    if (this.pinch && this.touches.size < 2) {
      this.pinch = null;
      this.target = snapZoom(this.zoom, this.minZoom());
      this.persist();
      this.emitState();
    }
  }

  /** 잡고 있던 포인터(터치·우클릭 끌기·핀치)를 모두 놓는다 */
  private dropPointers(): void {
    for (const id of this.touches.keys()) this.release(id);
    this.touches.clear();
    if (this.rightDrag) this.release(this.rightDrag.id);
    this.rightDrag = null;
    this.tap = null;
    if (this.pinch) {
      this.pinch = null;
      this.target = snapZoom(this.zoom, this.minZoom());
      this.persist();
      this.emitState();
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    if (!this.enabled || this.cine) return;
    const now = performance.now();
    // 트랙패드는 작은 delta가 연달아 오므로 모아서 한 칸씩, 너무 빠르게 넘기지 않게 80ms 간격
    if (now - this.wheelLast > 250) this.wheelAcc = 0;
    this.wheelLast = now;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    this.wheelAcc += e.deltaY * unit;
    if (Math.abs(this.wheelAcc) >= WHEEL_STEP && now - this.wheelAt > 80) {
      this.zoomBy(-Math.sign(this.wheelAcc));
      this.wheelAcc = 0;
      this.wheelAt = now;
    }
  }

  private capture(id: number): void {
    try {
      this.canvas.setPointerCapture(id);
    } catch {
      // 이미 끝난 포인터
    }
  }

  private release(id: number): void {
    try {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    } catch {
      // 무시
    }
  }

  destroy(): void {
    for (const f of this.off) f();
    this.off.length = 0;
  }
}
