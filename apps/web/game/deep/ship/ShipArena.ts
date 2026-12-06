import * as Phaser from "phaser";
import type { ArenaLike } from "../../chairman/arena";
import { ensureShipPropTextures, shipLayout, type ShipSolid } from "./shipProps";
import { ensureShipTextures, SHIP_DOOR, SHIP_GIMMICKS, SHIP_H, SHIP_TABLES, SHIP_TEX, SHIP_TOP, SHIP_VALVES, SHIP_W } from "./shipArt";

// 12/5 침몰한 회사 유람선 바닥 (사냥터 Arena 대신 HuntScene이 쓴다 — 회장님 독대 ChairArena와 같은 자리).
// 층마다 그림이 바뀌고(setFloor), 물이 아래부터 차오른다(setWater 0..1 — 물빛 층은 바닥 위·캐릭터 아래, 물결 선은 캐릭터 위).
// 걷는 곳은 위 벽(SHIP_TOP) 아래 판 전체. 문은 위 벽 가운데(열리면 들어가면 다음 층 — ShipRun이 본다), 밸브는 층마다 바닥에.

type Pt = { x: number; y: number };
const PAD_X = 12;
/**
 * 아래 끝: HuntScene이 나·몬스터를 H − WALL − 2(= 628)까지만 내려 보낸다 (moveMon·걷기 clamp).
 * 12/6 예전엔 여기만 SHIP_H − 6(634)이라, 아래 가장자리(y 632)에 나온 몬스터가 바닥 소품 밑 칸에 끼었다 —
 * moveMon이 628로 올리면 소품 막는 상자와 겹쳐 다시 아래로 밀리고, 그 칸은 길찾기에서 막힌 칸이라 「아래로」만 고르며 판 내내 제자리(1층 (708,632) 사원증 유령 → 웨이브가 안 끝나 물에 빠짐)
 */
const PAD_B = 12;
const DEPTH_FLOOR = -1000;
/** 층마다 판 가장자리 바닥색 (덧칠용 — 갑판 나무 · 객실 카펫 · 기관실 철판, 물빛 겹친 뒤 색) */
const BLEED = [0x3a3024, 0x26162a, 0x1c2028] as const;
const DEPTH_WATER = 1e5 - 4;
/** 길찾기 칸 (8px — 가로 줄·소품 둘레를 돌아가게) */
const FC = 8;
const FCOLS = Math.ceil(SHIP_W / FC);
const FROWS = Math.ceil(SHIP_H / FC);
const DEPTH_LIGHT = 1e5;

const DIRS4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const DIRS8 = [...DIRS4, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export class ShipArena implements ArenaLike {
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly floorImg: Phaser.GameObjects.Image;
  /** 판 둘레 덧칠 (카메라 위치가 픽셀 사이에 걸리면 화면 맨 끝 한 줄이 판 밖 바탕으로 비쳤다 — 1915px 폭 등) */
  private readonly bleed: Phaser.GameObjects.Rectangle;
  private readonly door: Phaser.GameObjects.Image;
  private readonly doorGlow: Phaser.GameObjects.Image;
  private readonly valve: Phaser.GameObjects.Image;
  private readonly valveGlow: Phaser.GameObjects.Image;
  private readonly tables: Phaser.GameObjects.Image[] = [];
  private readonly beams: Phaser.GameObjects.TileSprite[] = [];
  private readonly motes: { img: Phaser.GameObjects.Image; x: number; y: number; vy: number; ph: number }[] = [];
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly surf: Phaser.GameObjects.Graphics;
  /** 12/5 층 기믹 그림 (보관실 문 · 새는 관 · 감전된 정수기 — 층마다 다시) */
  private gims: Phaser.GameObjects.Image[] = [];
  /** 12/6 층 장식 (가로 줄·소품 — shipProps) 과 막는 상자 */
  private decor: Phaser.GameObjects.Image[] = [];
  private solids: readonly ShipSolid[] = [];
  private readonly blocked = new Uint8Array(FCOLS * FROWS);
  private readonly dist = new Int16Array(FCOLS * FROWS);
  private flowTarget = -1;
  private flowAt = 0;
  /** 물속 어둠 (화면 가장자리 — 카메라에 붙어 있다) */
  private readonly shade: Phaser.GameObjects.Image;
  private vaultDoor: Phaser.GameObjects.Image | null = null;
  private level = 0;
  private f = 0;
  private glowOn = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {
    ensureShipTextures(scene);
    const s = scene;
    this.bleed = this.keep(s.add.rectangle(-8, -8, SHIP_W + 16, SHIP_H + 16, BLEED[0]).setOrigin(0, 0).setDepth(DEPTH_FLOOR - 1));
    this.floorImg = this.keep(s.add.image(0, 0, SHIP_TEX.floor(0)).setOrigin(0, 0).setDepth(DEPTH_FLOOR));
    // 판 밖 (넓은 화면에서 판 옆으로 보이는 곳): 아주 짙은 바닷물
    s.cameras.main.setBackgroundColor(0x040c18);
    this.door = this.keep(s.add.image(SHIP_DOOR.x, SHIP_DOOR.y, SHIP_TEX.doorShut).setOrigin(0.5, 1).setDepth(DEPTH_FLOOR + 2));
    this.doorGlow = this.keep(s.add.image(SHIP_DOOR.x, SHIP_DOOR.y - 20, SHIP_TEX.glow).setScale(2.2, 1.6).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_FLOOR + 3).setAlpha(0));
    this.valveGlow = this.keep(s.add.image(0, 0, SHIP_TEX.glow).setScale(1.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_FLOOR + 4).setAlpha(0));
    this.valve = this.keep(s.add.image(0, 0, SHIP_TEX.valve).setDepth(DEPTH_FLOOR + 5));
    for (const t of SHIP_TABLES) this.tables.push(this.keep(s.add.image(t.x, t.y, SHIP_TEX.table).setOrigin(0.5, 1).setDepth(t.y - 2).setVisible(false)));
    // 물 겹은 캐릭터 위 (차오른 물에 잠긴 몬스터·캐릭터가 청록으로 물든다 — 시안 ship)
    this.water = this.keep(s.add.graphics().setDepth(DEPTH_WATER));
    this.surf = this.keep(s.add.graphics().setDepth(DEPTH_LIGHT - 2));
    // 위에서 비스듬히 내려오는 빛줄기 셋 (움직임 줄이기면 멈춰 있다)
    for (const [x, a] of [[40, 0.16], [170, 0.2], [310, 0.15], [440, 0.18], [580, 0.16], [700, 0.2], [840, 0.15]] as const) {
      const b = s.add.tileSprite(x, 0, 64, SHIP_H, SHIP_TEX.beam).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(a).setDepth(DEPTH_LIGHT);
      this.beams.push(this.keep(b));
    }
    // 떠다니는 부유물 (작은 점 — 천천히 위로)
    for (let i = 0; i < (reduced ? 30 : 90); i++) {
      const x = Math.random() * SHIP_W;
      const y = SHIP_TOP + Math.random() * (SHIP_H - SHIP_TOP);
      const img = this.keep(s.add.image(x, y, SHIP_TEX.mote).setDepth(DEPTH_LIGHT + 1).setAlpha(0.6));
      this.motes.push({ img, x, y, vy: 3 + Math.random() * 6, ph: Math.random() * 6 });
    }
    for (let f = 0; f < 3; f++) ensureShipPropTextures(s, f);
    if (!s.textures.exists("deep-ship-shade")) {
      const cv = document.createElement("canvas");
      cv.width = 256;
      cv.height = 160;
      const c = cv.getContext("2d")!;
      const g = c.createRadialGradient(128, 80, 30, 128, 80, 150);
      g.addColorStop(0, "rgba(2,8,20,0)");
      g.addColorStop(0.55, "rgba(2,8,20,0.26)");
      g.addColorStop(1, "rgba(2,6,16,0.72)");
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 160);
      s.textures.addCanvas("deep-ship-shade", cv);
    }
    this.shade = this.keep(s.add.image(0, 0, "deep-ship-shade").setScrollFactor(0).setDepth(DEPTH_LIGHT + 5));
    this.setFloor(0);
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  /** 층 바꾸기 (0 갑판 · 1 객실 · 2 기관실) */
  setFloor(f: number): void {
    this.f = f;
    this.floorImg.setTexture(SHIP_TEX.floor(f));
    this.bleed.setFillStyle(BLEED[f] ?? BLEED[0]);
    const v = SHIP_VALVES[f];
    this.valve.setPosition(v.x, v.y).setRotation(0);
    this.valveGlow.setPosition(v.x, v.y).setAlpha(0);
    for (const t of this.tables) t.setVisible(f === 2);
    // 12/6 층 장식: 가로 줄(난간·복도 벽·기계 줄)과 소품 — 깊이는 발 y (캐릭터와 앞뒤)
    for (const d of this.decor) d.destroy();
    this.decor = [];
    const lay = shipLayout(f);
    for (const r of lay.rows) this.decor.push(this.scene.add.image(r.x0, r.y, r.key).setOrigin(0, 1).setDepth(r.y - 1));
    for (const p of lay.props) this.decor.push(this.scene.add.image(p.x, p.y, p.key).setOrigin(0.5, 1).setDepth(p.y - 1).setFlipX(((p.x * 7 + p.y) & 3) === 0 && p.kind !== "exitSign" && p.kind !== "standBanner"));
    this.solids = lay.solids;
    this.blocked.fill(0);
    for (let cy = 0; cy < FROWS; cy++)
      for (let cx = 0; cx < FCOLS; cx++) {
        const x = cx * FC + FC / 2;
        const y = cy * FC + FC / 2;
        if (y < SHIP_TOP + 10 || y > SHIP_H - PAD_B || this.solids.some((b) => x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6)) this.blocked[cy * FCOLS + cx] = 1;
      }
    this.flowTarget = -1;
    for (const g of this.gims) g.destroy();
    this.gims = [];
    const gm = SHIP_GIMMICKS[f];
    const s = this.scene;
    this.vaultDoor = this.keepGim(s.add.image(gm.vault, SHIP_TOP, SHIP_TEX.vaultShut).setOrigin(0.5, 1).setDepth(DEPTH_FLOOR + 2));
    for (const x of gm.pipes) this.keepGim(s.add.image(x, SHIP_TOP - 4, SHIP_TEX.pipe).setOrigin(0.5, 1).setDepth(DEPTH_FLOOR + 2));
    for (const c of gm.coolers) this.keepGim(s.add.image(c.x, c.y, SHIP_TEX.cooler).setOrigin(0.5, 1).setDepth(c.y));
    this.setDoor(false);
    this.setValve(false);
    this.level = 0;
  }

  private keepGim(o: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
    this.gims.push(o);
    return o;
  }

  /** 「성과급 보관실」 문 열림 */
  setVault(open: boolean): void {
    this.vaultDoor?.setTexture(open ? SHIP_TEX.vaultOpen : SHIP_TEX.vaultShut);
  }

  setDoor(open: boolean): void {
    this.door.setTexture(open ? SHIP_TEX.doorOpen : SHIP_TEX.doorShut);
    this.doorGlow.setAlpha(open ? 0.55 : 0);
  }

  /** 밸브가 돌릴 수 있게 빛난다 */
  setValve(glow: boolean): void {
    this.glowOn = glow;
    if (!glow) this.valveGlow.setAlpha(0);
  }

  /** 밸브 돌리는 중 (0..1 — 바퀴가 돈다) */
  spinValve(t: number): void {
    this.valve.setRotation(t * Math.PI * 4);
  }

  get valveAt(): Pt {
    return SHIP_VALVES[this.f];
  }

  /** 물 높이 0..1 */
  setWater(level: number): void {
    this.level = Math.max(0, Math.min(1, level));
  }

  /** 물 표면 y (월드) */
  get waterY(): number {
    return SHIP_H - this.level * (SHIP_H - SHIP_TOP + 4);
  }

  get start(): Pt {
    return { x: SHIP_W / 2, y: SHIP_H - 40 };
  }

  private clamp(p: Pt, r: number): void {
    p.x = Phaser.Math.Clamp(p.x, PAD_X + r, SHIP_W - PAD_X - r);
    p.y = Phaser.Math.Clamp(p.y, SHIP_TOP + 8 + r, SHIP_H - PAD_B);
  }

  collide(p: Pt, r: number): void {
    this.clamp(p, r);
    // 12/6 장식 막는 상자 밖으로 (발 상자 r × r/2 — 가장 얕은 쪽으로 밀어낸다)
    const ry = Math.max(2, r * 0.5);
    for (let pass = 0; pass < 2; pass++)
      for (const b of this.solids) {
        const ox = Math.min(p.x + r - b.x, b.x + b.w - (p.x - r));
        const oy = Math.min(p.y + ry - b.y, b.y + b.h - (p.y - ry));
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) p.x += p.x < b.x + b.w / 2 ? -ox : ox;
        else p.y += p.y < b.y + b.h / 2 ? -oy : oy;
      }
    this.clamp(p, r);
  }

  place(x: number, y: number, r: number): Pt {
    const p = { x, y };
    this.collide(p, r);
    return p;
  }

  /** 막힌 칸인가 (길찾기 격자) */
  private blockedAt(x: number, y: number): boolean {
    const cx = Math.floor(x / FC);
    const cy = Math.floor(y / FC);
    if (cx < 0 || cy < 0 || cx >= FCOLS || cy >= FROWS) return true;
    return this.blocked[cy * FCOLS + cx] === 1;
  }

  /** 나(목표)에게서 칸마다 걸음 수 (목표 칸이 바뀌고 0.15초 지나면 다시) */
  private flow(tx: number, ty: number): void {
    const cx = Phaser.Math.Clamp(Math.floor(tx / FC), 0, FCOLS - 1);
    const cy = Phaser.Math.Clamp(Math.floor(ty / FC), 0, FROWS - 1);
    const t = cy * FCOLS + cx;
    const now = performance.now();
    if (t === this.flowTarget || now - this.flowAt < 150) return;
    this.flowTarget = t;
    this.flowAt = now;
    const d = this.dist.fill(-1);
    const q = new Int32Array(FCOLS * FROWS);
    let qh = 0;
    let qt = 0;
    d[t] = 0;
    q[qt++] = t;
    while (qh < qt) {
      const c = q[qh++];
      const x = c % FCOLS;
      const y = (c / FCOLS) | 0;
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= FCOLS || ny >= FROWS) continue;
        const n = ny * FCOLS + nx;
        if (d[n] >= 0 || this.blocked[n]) continue;
        d[n] = d[c] + 1;
        q[qt++] = n;
      }
    }
  }

  /** 몬스터가 나오는 곳: 12/6 판이 커져서 — 나를 둘러싼 조금 먼 곳(화면 가장자리쯤, 170~260px), 안 되면 양옆 가장자리·아래 구석 중 먼 곳 */
  edgePoint(px: number, py: number, r = 10): Pt {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 170 + Math.random() * 90;
      const p = { x: px + Math.cos(a) * d, y: py + Math.sin(a) * d * 0.7 };
      this.collide(p, r);
      if (Math.hypot(p.x - px, p.y - py) > 140) return p;
    }
    const pts: Pt[] = [
      { x: PAD_X + r + 4, y: SHIP_TOP + 30 + Math.random() * (SHIP_H - SHIP_TOP - 60) },
      { x: SHIP_W - PAD_X - r - 4, y: SHIP_TOP + 30 + Math.random() * (SHIP_H - SHIP_TOP - 60) },
      { x: 40 + Math.random() * 120, y: SHIP_H - PAD_B - 2 },
      { x: SHIP_W - 160 + Math.random() * 120, y: SHIP_H - PAD_B - 2 },
      { x: 60 + Math.random() * (SHIP_W - 120), y: SHIP_TOP + 18 },
    ];
    const far = pts.filter((p) => Math.hypot(p.x - px, p.y - py) > 120);
    const pool = far.length ? far : pts;
    const p = pool[Math.floor(Math.random() * pool.length)];
    this.collide(p, r);
    return p;
  }

  /** 12/6 곧장 못 가면 (가로 줄·소품에 막히면) 트인 길로 돌아간다 */
  steer(x: number, y: number, mx: number, my: number, tx: number, ty: number): Pt {
    if (!this.solids.length) return { x: mx, y: my };
    const L = Math.hypot(tx - x, ty - y);
    let clear = true;
    for (let k = 6; k < L; k += 6) {
      if (this.blockedAt(x + ((tx - x) * k) / L, y + ((ty - y) * k) / L)) {
        clear = false;
        break;
      }
    }
    if (clear) return { x: mx, y: my };
    this.flow(tx, ty);
    const cx = Math.floor(x / FC);
    const cy = Math.floor(y / FC);
    let best = -1;
    let bd = 1e9;
    for (const [dx, dy] of DIRS8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= FCOLS || ny >= FROWS) continue;
      const n = ny * FCOLS + nx;
      const v = this.dist[n];
      if (v < 0) continue;
      // 대각선은 양옆 칸이 둘 다 트여 있어야 (모서리를 깎지 않게)
      if (dx && dy && (this.blocked[cy * FCOLS + nx] || this.blocked[ny * FCOLS + cx])) continue;
      if (v < bd) {
        bd = v;
        best = n;
      }
    }
    if (best < 0) return { x: mx, y: my };
    const gx = (best % FCOLS) * FC + FC / 2 - x;
    const gy = ((best / FCOLS) | 0) * FC + FC / 2 - y;
    const g = Math.hypot(gx, gy) || 1;
    const sp = Math.hypot(mx, my) || 1;
    return { x: (gx / g) * sp, y: (gy / g) * sp };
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
    const t = now / 1000;
    const cam = this.scene.cameras.main;
    this.shade.setPosition(cam.width / 2, cam.height / 2).setDisplaySize(cam.width / cam.zoom + 8, cam.height / cam.zoom + 8);
    if (!this.reduced) {
      for (const b of this.beams) b.tilePositionX -= dt * 6;
      this.beams.forEach((b, i) => b.setAlpha(0.14 + 0.06 * Math.sin(t * 0.5 + i * 2)));
    }
    for (const m of this.motes) {
      m.y -= m.vy * dt * (this.reduced ? 0.3 : 1);
      if (m.y < SHIP_TOP - 10) m.y = SHIP_H + 4;
      m.img.setPosition(m.x + Math.sin(t + m.ph) * 4, m.y);
    }
    if (this.glowOn) this.valveGlow.setAlpha(0.45 + 0.35 * Math.sin(t * 6));
    // 물: 표면 아래는 푸른 물빛(캐릭터 아래), 표면은 출렁이는 밝은 선(캐릭터 위)
    const g = this.water.clear();
    const s = this.surf.clear();
    if (this.level <= 0.001) return;
    const y0 = this.waterY;
    // 청록 물 겹 (아래로 갈수록 짙게)
    g.fillStyle(0x1e6a6e, 0.34);
    g.fillRect(0, y0, SHIP_W, SHIP_H - y0);
    for (let k = 1; k <= 4; k++) {
      const yy = y0 + k * 18;
      if (yy >= SHIP_H) break;
      g.fillStyle(0x0a3438, 0.06);
      g.fillRect(0, yy, SHIP_W, SHIP_H - yy);
    }
    // 물속 거품 (위로 올라간다)
    g.fillStyle(0xd8f8ff, 0.55);
    for (let i = 0; i < 70; i++) {
      const bx = (i * 97 + 13) % SHIP_W;
      const span = Math.max(8, SHIP_H - y0);
      const by = SHIP_H - ((t * (8 + (i % 5) * 3) + i * 37) % span);
      if (by > y0 + 2) g.fillRect(bx + Math.round(Math.sin(t * 2 + i) * 2), by, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
    }
    s.lineStyle(1, 0xbff0f0, 0.75);
    s.beginPath();
    for (let x = 0; x <= SHIP_W; x += 8) {
      const yy = y0 + Math.sin(x / 22 + t * 2.4) * 1.6;
      if (x === 0) s.moveTo(x, yy);
      else s.lineTo(x, yy);
    }
    s.strokePath();
    s.fillStyle(0xe8ffff, 0.5);
    for (let i = 0; i < 12; i++) {
      const x = (i * 53 + t * 18) % SHIP_W;
      s.fillRect(x, y0 + Math.sin(x / 22 + t * 2.4) * 1.6 - 1, 3, 1);
    }
  }

  destroy(): void {
    for (const d of this.decor) d.destroy();
    this.decor = [];
    for (const g of this.gims) g.destroy();
    this.gims = [];
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }
}
