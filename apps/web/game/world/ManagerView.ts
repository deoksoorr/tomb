import * as Phaser from "phaser";
import { ensureAvatarTexture } from "../assets/manifest";
import { DEPTH } from "../config";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { markCharTint } from "./charTint";
import type { Lighting } from "./Lighting";
import { RESIDENT_LABEL } from "./life/Residents";
import { managerColliders, MANAGER_NAME, VILLAGE_MANAGER } from "./managerLayout";
import { bakeBoard, bakeManager, MANAGER_COLOR } from "./PrologueWorld";
import { imageBox, type SnowNpc } from "./snowNpc";

// 12/3 광장 큰 모닥불 옆 「마을 관리인」 (Phaser): 프롤로그·이야기의 그 관리인 그림 그대로 (키다리 유령 + 남색 모자·금띠·명찰·완장 — PrologueWorld bakeManager)에
// 클립보드를 들고 서 있다. 평소엔 아래(손님 쪽)를 보고, 말 걸면 그 사람 쪽으로 돌아봤다가 잠시 뒤 다시 아래를 본다 (4방향 그림 모두 같은 시트).
// 숨쉬기 두 장 (움직임 줄이기면 한 장). 이름표는 바닷가·캠핑장 말 거는 주민처럼 연한 초록. 몸 충돌은 managerLayout (걷기 격자와 같은 상자).
// 맵 컨셉(기본·겨울·크리스마스)과 상관없이 같은 차림 (프롤로그 관리인도 늘 같은 차림 — 눈 덮인 묘역에서도). 프롤로그가 도는 동안은 숨는다 (같은 사람이 둘 보이지 않게).
// 말 걸기 E는 layout(portal:manager) → WorldScene → bridge story:manager → components/overlay/StoryTalk

const BREATH_MS = 650;
/** 아바타 시트 줄 (아래·왼쪽·오른쪽·위) — 관리인 텍스처 프레임 = 줄 × 28 + 칸 */
const ROW = { down: 0, left: 1, right: 2, up: 3 } as const;
type Row = (typeof ROW)[keyof typeof ROW];
const COLS = 28;
/** 말 건 사람 쪽을 보고 있는 시간 */
const TURN_MS = 7_000;
/**
 * 클립보드 자리 (발 기준, 그림 아래 가운데 원점): 옆모습은 프롤로그와 같이 앞으로 들고(±9),
 * 앞모습은 왼손(화면 오른쪽)에 내려 들고, 뒷모습은 가슴 앞에 든 것이라 안 보인다 (옆으로 삐져나오면 종이 앞면이 보여 어색했다)
 */
const BOARD: Readonly<Record<Row, { dx: number; dy: number; show: boolean }>> = {
  0: { dx: 7, dy: -4, show: true },
  1: { dx: -9, dy: -5, show: true },
  2: { dx: 9, dy: -5, show: true },
  3: { dx: 0, dy: -5, show: false },
};
/** 이름표: 머리(모자 끝) 위 2px */
const LABEL_GAP = 27;

export type ManagerViewDeps = {
  scene: Phaser.Scene;
  atlas: GlyphAtlas;
  reduced: boolean;
  /** 정적 충돌 그룹 (WorldMap.colliders) — 발밑 몸통 (managerLayout, 걷기 격자와 같은 상자) */
  colliders: Phaser.Physics.Arcade.StaticGroup;
};

export class ManagerView {
  private readonly img: Phaser.GameObjects.Image;
  private readonly board: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.BitmapText;
  private readonly zones: Phaser.GameObjects.Zone[] = [];
  private readonly key: string;
  private row: Row = ROW.down;
  private turnUntil = 0;
  private frame = -1;
  private hidden = false;
  private snowList: SnowNpc[] | null = null;

  constructor(private readonly d: ManagerViewDeps) {
    const s = d.scene;
    const M = VILLAGE_MANAGER;
    this.key = bakeManager(s, ensureAvatarTexture(s, MANAGER_COLOR, [], "tall"));
    this.img = markCharTint(s.add.image(M.x, M.y, this.key, 0).setOrigin(0.5, 27 / 28).setDepth(M.y));
    this.board = markCharTint(s.add.image(M.x, M.y, bakeBoard(s)).setOrigin(0.5, 1));
    for (const r of managerColliders()) {
      const z = s.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
      s.physics.add.existing(z, true);
      d.colliders.add(z);
      this.zones.push(z);
    }
    d.atlas.ensure(MANAGER_NAME);
    this.label = s.add
      .bitmapText(M.x, M.y - LABEL_GAP, FONT_KEY, MANAGER_NAME, FONT_PX)
      .setOrigin(0.5, 1)
      .setTint(RESIDENT_LABEL)
      .setDepth(DEPTH.labels - 1);
    this.placeBoard();
  }

  private placeBoard(): void {
    const b = BOARD[this.row];
    const M = VILLAGE_MANAGER;
    this.board.setPosition(M.x + b.dx, M.y + b.dy).setDepth(M.y + 1).setVisible(b.show && !this.hidden);
  }

  /** 말 건 사람 쪽으로 돌아본다 (잠시 뒤 다시 아래) */
  faceTo(px: number, py: number, now: number): void {
    const dx = px - VILLAGE_MANAGER.x;
    const dy = py - VILLAGE_MANAGER.y;
    this.row = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? ROW.left : ROW.right) : dy < 0 ? ROW.up : ROW.down;
    this.turnUntil = now + TURN_MS;
    this.frame = -1;
    this.placeBoard();
  }

  /** 프롤로그가 도는 동안 숨긴다 (프롤로그 관리인과 둘이 보이지 않게) */
  setHidden(h: boolean): void {
    if (h === this.hidden) return;
    this.hidden = h;
    this.img.setVisible(!h);
    this.board.setVisible(!h && BOARD[this.row].show);
    this.label.setVisible(!h);
  }

  /** 1/zoom 배율 글씨 */
  scaleLabels(s: number): void {
    if (this.label.scaleX !== s) this.label.setScale(s);
  }

  /** 매 프레임: 숨쉬기 (움직임 줄이기면 한 장), 돌아본 시간이 지나면 다시 아래 */
  update(now: number): void {
    if (this.row !== ROW.down && now >= this.turnUntil) {
      this.row = ROW.down;
      this.frame = -1;
      this.placeBoard();
    }
    const f = this.row * COLS + (this.d.reduced ? 0 : Math.floor(now / BREATH_MS) % 2);
    if (f === this.frame) return;
    this.frame = f;
    this.img.setFrame(f);
  }

  /** 밤: 다른 사람 캐릭터와 같은 옅은 빛 (WorldScene 남의 아바타 26px·0.5) — 모닥불 빛 밖이라 어둠에 묻히지 않게 */
  addLights(lit: Lighting): void {
    if (!this.hidden) lit.add(VILLAGE_MANAGER.x, VILLAGE_MANAGER.y - 8, 26, 0.5);
  }

  /** 눈싸움: 관리인도 맞는다 (그림 한 장 NPC — 머리에 눈·움찔·가끔 한마디) */
  snowNpcs(): readonly SnowNpc[] {
    return (this.snowList ??= [{ voice: "person", box: (out) => !this.hidden && imageBox(this.img, out), img: () => this.img }]);
  }

  destroy(): void {
    this.img.destroy();
    this.board.destroy();
    this.label.destroy();
    for (const z of this.zones) z.destroy();
  }
}
